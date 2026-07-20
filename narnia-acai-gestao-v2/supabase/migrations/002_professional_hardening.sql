-- Incremental hardening and operational features.
-- Safe to apply after 001_initial.sql.

create table if not exists operation_idempotency (
  idempotency_key text primary key,
  operation_type text not null,
  result_id uuid,
  created_at timestamptz not null default now()
);

create or replace function touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['app_users','stock_locations','products','stock_levels','sales','expenses','low_stock_alerts','app_settings']
  loop
    execute format('drop trigger if exists %I on %I', 'touch_'||t, t);
    execute format('create trigger %I before update on %I for each row execute function touch_updated_at()', 'touch_'||t, t);
  end loop;
end $$;

create or replace function ensure_stock_levels()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into stock_levels(stock_location_id, product_id, quantity)
  select l.id, p.id, 0
  from stock_locations l
  cross join products p
  where l.is_active and p.is_active
  on conflict (stock_location_id, product_id) do nothing;
  return null;
end $$;

drop trigger if exists ensure_product_stock_levels on products;
create trigger ensure_product_stock_levels after insert or update of is_active on products
for each statement execute function ensure_stock_levels();

drop trigger if exists ensure_location_stock_levels on stock_locations;
create trigger ensure_location_stock_levels after insert or update of is_active on stock_locations
for each statement execute function ensure_stock_levels();

select ensure_stock_levels();

create or replace function sync_all_alerts()
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare row record;
begin
  for row in select stock_location_id, product_id from stock_levels loop
    perform sync_alert(row.stock_location_id, row.product_id);
  end loop;
end $$;
select sync_all_alerts();

create or replace function transfer_stock(
  p_source_location_id uuid,
  p_target_location_id uuid,
  p_product_id uuid,
  p_quantity numeric,
  p_description text,
  p_user_id uuid,
  p_idempotency_key text
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  source_level stock_levels%rowtype;
  target_level stock_levels%rowtype;
  group_id uuid := gen_random_uuid();
  existing uuid;
begin
  if p_source_location_id = p_target_location_id then raise exception 'Origem e destino devem ser diferentes'; end if;
  if p_quantity <= 0 then raise exception 'Quantidade inválida'; end if;

  if p_idempotency_key is not null then
    select result_id into existing from operation_idempotency where idempotency_key = p_idempotency_key;
    if existing is not null then return existing; end if;
  end if;

  insert into stock_levels(stock_location_id,product_id,quantity)
  values(p_source_location_id,p_product_id,0),(p_target_location_id,p_product_id,0)
  on conflict do nothing;

  select * into source_level from stock_levels
  where stock_location_id=p_source_location_id and product_id=p_product_id for update;
  select * into target_level from stock_levels
  where stock_location_id=p_target_location_id and product_id=p_product_id for update;

  if source_level.quantity < p_quantity then raise exception 'Estoque insuficiente para transferência'; end if;

  update stock_levels set quantity=quantity-p_quantity where id=source_level.id;
  update stock_levels set quantity=quantity+p_quantity where id=target_level.id;

  insert into stock_movements(stock_location_id,product_id,movement_type,quantity,quantity_before,quantity_after,description,transfer_group_id,created_by)
  values
  (p_source_location_id,p_product_id,'transfer_out',-p_quantity,source_level.quantity,source_level.quantity-p_quantity,p_description,group_id,p_user_id),
  (p_target_location_id,p_product_id,'transfer_in',p_quantity,target_level.quantity,target_level.quantity+p_quantity,p_description,group_id,p_user_id);

  perform sync_alert(p_source_location_id,p_product_id);
  perform sync_alert(p_target_location_id,p_product_id);

  insert into audit_logs(user_id,action,entity_type,entity_id,new_data)
  values(p_user_id,'transfer','stock_movement',group_id,jsonb_build_object('quantity',p_quantity,'source',p_source_location_id,'target',p_target_location_id));

  if p_idempotency_key is not null then
    insert into operation_idempotency(idempotency_key,operation_type,result_id)
    values(p_idempotency_key,'stock_transfer',group_id) on conflict do nothing;
  end if;
  return group_id;
end $$;

create or replace function adjust_stock(
  p_location_id uuid,
  p_product_id uuid,
  p_quantity numeric,
  p_movement_type text,
  p_description text,
  p_user_id uuid,
  p_idempotency_key text
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  level_row stock_levels%rowtype;
  movement_id uuid;
  new_quantity numeric;
  existing uuid;
begin
  if p_quantity = 0 then raise exception 'Quantidade inválida'; end if;
  if p_movement_type not in ('adjustment','loss','damage','expiration') then raise exception 'Tipo de ajuste inválido'; end if;

  if p_idempotency_key is not null then
    select result_id into existing from operation_idempotency where idempotency_key = p_idempotency_key;
    if existing is not null then return existing; end if;
  end if;

  insert into stock_levels(stock_location_id,product_id,quantity) values(p_location_id,p_product_id,0) on conflict do nothing;
  select * into level_row from stock_levels where stock_location_id=p_location_id and product_id=p_product_id for update;
  new_quantity := level_row.quantity + p_quantity;
  if new_quantity < 0 then raise exception 'Estoque insuficiente para este ajuste'; end if;

  update stock_levels set quantity=new_quantity where id=level_row.id;
  insert into stock_movements(stock_location_id,product_id,movement_type,quantity,quantity_before,quantity_after,description,created_by)
  values(p_location_id,p_product_id,p_movement_type,p_quantity,level_row.quantity,new_quantity,p_description,p_user_id)
  returning id into movement_id;

  perform sync_alert(p_location_id,p_product_id);
  insert into audit_logs(user_id,action,entity_type,entity_id,new_data)
  values(p_user_id,p_movement_type,'stock_movement',movement_id,jsonb_build_object('quantity',p_quantity,'description',p_description));

  if p_idempotency_key is not null then
    insert into operation_idempotency(idempotency_key,operation_type,result_id)
    values(p_idempotency_key,'stock_adjustment',movement_id) on conflict do nothing;
  end if;
  return movement_id;
end $$;

create or replace function cancel_sale(p_sale_id uuid,p_reason text,p_user_id uuid)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  sale_row sales%rowtype;
  item record;
  level_row stock_levels%rowtype;
begin
  select * into sale_row from sales where id=p_sale_id for update;
  if not found then raise exception 'Venda não encontrada'; end if;
  if sale_row.status='cancelled' then return p_sale_id; end if;
  if length(trim(coalesce(p_reason,''))) < 3 then raise exception 'Motivo do cancelamento inválido'; end if;

  for item in select * from sale_items where sale_id=p_sale_id loop
    select * into level_row from stock_levels
    where stock_location_id=sale_row.stock_location_id and product_id=item.product_id for update;
    update stock_levels set quantity=quantity+item.quantity where id=level_row.id;
    insert into stock_movements(stock_location_id,product_id,movement_type,quantity,quantity_before,quantity_after,description,reference_type,reference_id,created_by)
    values(sale_row.stock_location_id,item.product_id,'sale_reversal',item.quantity,level_row.quantity,level_row.quantity+item.quantity,p_reason,'sale',p_sale_id,p_user_id);
    perform sync_alert(sale_row.stock_location_id,item.product_id);
  end loop;

  update sales set status='cancelled',cancelled_at=now(),cancelled_by=p_user_id,cancellation_reason=p_reason where id=p_sale_id;
  insert into audit_logs(user_id,action,entity_type,entity_id,old_data,new_data)
  values(p_user_id,'cancel','sale',p_sale_id,jsonb_build_object('status','completed'),jsonb_build_object('status','cancelled','reason',p_reason));
  return p_sale_id;
end $$;

-- Harden existing SECURITY DEFINER functions.
alter function sync_alert(uuid,uuid) set search_path = public, pg_temp;
alter function stock_entry(uuid,uuid,numeric,text,uuid) set search_path = public, pg_temp;
alter function register_sale(uuid,jsonb,text,numeric,text,uuid,text) set search_path = public, pg_temp;
alter function dashboard_summary() set search_path = public, pg_temp;

revoke all on function transfer_stock(uuid,uuid,uuid,numeric,text,uuid,text) from public;
revoke all on function adjust_stock(uuid,uuid,numeric,text,text,uuid,text) from public;
revoke all on function cancel_sale(uuid,text,uuid) from public;
