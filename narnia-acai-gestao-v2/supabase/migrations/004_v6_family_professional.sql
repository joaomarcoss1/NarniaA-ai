-- Nárnia Açaí Gestão v6
-- Segurança familiar, venda atômica, estoque idempotente, despesas e configurações.

create extension if not exists pgcrypto;

alter table public.products add column if not exists barcode text;
alter table public.products add column if not exists notes text;
alter table public.sales add column if not exists customer_phone text;
alter table public.sales add column if not exists delivery_fee numeric(14,2) not null default 0 check (delivery_fee >= 0);
alter table public.sales add column if not exists amount_received numeric(14,2);
alter table public.sales add column if not exists change_amount numeric(14,2) not null default 0 check (change_amount >= 0);
alter table public.expenses add column if not exists supplier text;

create table if not exists public.auth_login_attempts (
  id uuid primary key default gen_random_uuid(),
  normalized_name text,
  user_id uuid references public.app_users(id) on delete set null,
  ip_address text not null,
  success boolean not null default false,
  attempted_at timestamptz not null default now()
);

create table if not exists public.product_price_history (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  previous_cost numeric(14,2),
  new_cost numeric(14,2),
  previous_price numeric(14,2),
  new_price numeric(14,2),
  reason text,
  changed_by uuid references public.app_users(id) on delete set null,
  changed_at timestamptz not null default now()
);

alter table public.auth_login_attempts enable row level security;
alter table public.product_price_history enable row level security;

create index if not exists auth_login_attempts_ip_date_idx on public.auth_login_attempts(ip_address, attempted_at desc);
create index if not exists auth_login_attempts_name_date_idx on public.auth_login_attempts(normalized_name, attempted_at desc);
create index if not exists product_price_history_product_date_idx on public.product_price_history(product_id, changed_at desc);
create index if not exists sale_items_sale_id_idx on public.sale_items(sale_id);
create index if not exists sale_items_product_id_idx on public.sale_items(product_id);
create index if not exists sales_status_sold_at_idx on public.sales(status, sold_at desc);
create index if not exists sales_location_sold_at_idx on public.sales(stock_location_id, sold_at desc);
create index if not exists expenses_status_date_idx on public.expenses(status, expense_date desc);
create index if not exists expenses_category_date_idx on public.expenses(category, expense_date desc);
create index if not exists stock_movements_product_date_idx on public.stock_movements(product_id, created_at desc);
create index if not exists stock_movements_location_date_idx on public.stock_movements(stock_location_id, created_at desc);
create index if not exists audit_logs_user_date_idx on public.audit_logs(user_id, created_at desc);

insert into public.app_settings(setting_key, setting_value)
values (
  'application',
  '{
    "company":{"name":"Nárnia Açaí","phone":"","address":"","document":"","receipt_message":"Obrigado pela preferência! 💜"},
    "operation":{"timezone":"America/Fortaleza","currency":"BRL","operator_discount_limit":10,"default_delivery_fee":0,"default_min_stock":0},
    "security":{"session_hours":12,"max_login_attempts":5,"lock_minutes":15}
  }'::jsonb
)
on conflict (setting_key) do nothing;

create or replace function public.sync_alert(p_location uuid, p_product uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  q numeric;
  m numeric;
  product_active boolean;
  location_active boolean;
begin
  select sl.quantity, coalesce(sl.min_quantity, p.default_min_stock), p.is_active, l.is_active
    into q, m, product_active, location_active
  from public.stock_levels sl
  join public.products p on p.id = sl.product_id
  join public.stock_locations l on l.id = sl.stock_location_id
  where sl.stock_location_id = p_location and sl.product_id = p_product;

  if not found or not product_active or not location_active or coalesce(m, 0) <= 0 then
    update public.low_stock_alerts
       set status = 'resolved', resolved_at = now(), updated_at = now()
     where stock_location_id = p_location and product_id = p_product and status = 'open';
    return;
  end if;

  if q <= m then
    insert into public.low_stock_alerts(stock_location_id, product_id, current_quantity, min_quantity, status)
    values(p_location, p_product, q, m, 'open')
    on conflict (stock_location_id, product_id) where status = 'open'
    do update set current_quantity = excluded.current_quantity,
                  min_quantity = excluded.min_quantity,
                  updated_at = now();
  else
    update public.low_stock_alerts
       set status = 'resolved', resolved_at = now(), updated_at = now()
     where stock_location_id = p_location and product_id = p_product and status = 'open';
  end if;
end $$;

create or replace function public.stock_entry_v2(
  p_location_id uuid,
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
  level_row public.stock_levels%rowtype;
  movement_id uuid;
  existing uuid;
begin
  if p_quantity <= 0 then raise exception 'Quantidade inválida'; end if;
  if not exists(select 1 from public.stock_locations where id = p_location_id and is_active) then raise exception 'Estoque inativo'; end if;
  if not exists(select 1 from public.products where id = p_product_id and is_active) then raise exception 'Produto inativo'; end if;

  if nullif(trim(coalesce(p_idempotency_key, '')), '') is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key, 0));
    select result_id into existing from public.operation_idempotency where idempotency_key = p_idempotency_key;
    if existing is not null then return existing; end if;
  end if;

  insert into public.stock_levels(stock_location_id, product_id, quantity)
  values(p_location_id, p_product_id, 0)
  on conflict do nothing;

  select * into level_row from public.stock_levels
   where stock_location_id = p_location_id and product_id = p_product_id
   for update;

  update public.stock_levels set quantity = quantity + p_quantity where id = level_row.id;
  insert into public.stock_movements(
    stock_location_id, product_id, movement_type, quantity, quantity_before,
    quantity_after, description, created_by
  ) values (
    p_location_id, p_product_id, 'entry', p_quantity, level_row.quantity,
    level_row.quantity + p_quantity, nullif(trim(coalesce(p_description, '')), ''), p_user_id
  ) returning id into movement_id;

  perform public.sync_alert(p_location_id, p_product_id);
  insert into public.audit_logs(user_id, action, entity_type, entity_id, new_data)
  values(p_user_id, 'stock_entry', 'stock_movement', movement_id,
         jsonb_build_object('quantity', p_quantity, 'location_id', p_location_id, 'product_id', p_product_id));

  if nullif(trim(coalesce(p_idempotency_key, '')), '') is not null then
    insert into public.operation_idempotency(idempotency_key, operation_type, result_id)
    values(p_idempotency_key, 'stock_entry', movement_id)
    on conflict (idempotency_key) do nothing;
  end if;
  return movement_id;
end $$;

create or replace function public.adjust_stock_v2(
  p_location_id uuid,
  p_product_id uuid,
  p_quantity numeric,
  p_movement_type text,
  p_direction text,
  p_description text,
  p_user_id uuid,
  p_idempotency_key text
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  level_row public.stock_levels%rowtype;
  movement_id uuid;
  existing uuid;
  signed_quantity numeric;
  new_quantity numeric;
begin
  if p_quantity <= 0 then raise exception 'Quantidade inválida'; end if;
  if p_movement_type not in ('adjustment', 'loss', 'damage', 'expiration') then raise exception 'Tipo de ajuste inválido'; end if;
  if p_direction not in ('add', 'remove') then raise exception 'Direção do ajuste inválida'; end if;
  if p_movement_type in ('loss', 'damage', 'expiration') and p_direction <> 'remove' then
    raise exception 'Perdas, avarias e vencimentos somente podem reduzir o estoque';
  end if;
  if length(trim(coalesce(p_description, ''))) < 3 then raise exception 'Informe o motivo do ajuste'; end if;
  if not exists(select 1 from public.stock_locations where id = p_location_id and is_active) then raise exception 'Estoque inativo'; end if;
  if not exists(select 1 from public.products where id = p_product_id and is_active) then raise exception 'Produto inativo'; end if;

  if nullif(trim(coalesce(p_idempotency_key, '')), '') is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key, 0));
    select result_id into existing from public.operation_idempotency where idempotency_key = p_idempotency_key;
    if existing is not null then return existing; end if;
  end if;

  signed_quantity := case when p_direction = 'remove' then -p_quantity else p_quantity end;
  insert into public.stock_levels(stock_location_id, product_id, quantity)
  values(p_location_id, p_product_id, 0) on conflict do nothing;
  select * into level_row from public.stock_levels
   where stock_location_id = p_location_id and product_id = p_product_id for update;
  new_quantity := level_row.quantity + signed_quantity;
  if new_quantity < 0 then raise exception 'Estoque insuficiente para este ajuste'; end if;

  update public.stock_levels set quantity = new_quantity where id = level_row.id;
  insert into public.stock_movements(
    stock_location_id, product_id, movement_type, quantity, quantity_before,
    quantity_after, description, created_by
  ) values (
    p_location_id, p_product_id, p_movement_type, signed_quantity, level_row.quantity,
    new_quantity, p_description, p_user_id
  ) returning id into movement_id;

  perform public.sync_alert(p_location_id, p_product_id);
  insert into public.audit_logs(user_id, action, entity_type, entity_id, new_data)
  values(p_user_id, p_movement_type, 'stock_movement', movement_id,
         jsonb_build_object('quantity', signed_quantity, 'description', p_description));

  if nullif(trim(coalesce(p_idempotency_key, '')), '') is not null then
    insert into public.operation_idempotency(idempotency_key, operation_type, result_id)
    values(p_idempotency_key, 'stock_adjustment', movement_id)
    on conflict (idempotency_key) do nothing;
  end if;
  return movement_id;
end $$;

create or replace function public.register_sale_v3(
  p_location_id uuid,
  p_items jsonb,
  p_payment_method text,
  p_discount numeric,
  p_notes text,
  p_customer_name text,
  p_customer_phone text,
  p_fulfillment_type text,
  p_delivery_address text,
  p_delivery_fee numeric,
  p_amount_received numeric,
  p_user_id uuid,
  p_idempotency_key text
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  sale_id uuid;
  item jsonb;
  level_row public.stock_levels%rowtype;
  product_row public.products%rowtype;
  gross numeric := 0;
  subtotal numeric;
  qty numeric;
  price numeric;
  net numeric;
  user_role public.app_role;
  operator_limit numeric := 10;
  max_discount numeric;
  item_count integer;
  distinct_count integer;
begin
  if nullif(trim(coalesce(p_idempotency_key, '')), '') is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key, 0));
    select id into sale_id from public.sales where idempotency_key = p_idempotency_key;
    if sale_id is not null then return sale_id; end if;
  end if;
  if p_payment_method not in ('pix','cash','debit','credit','other') then raise exception 'Forma de pagamento inválida'; end if;
  if p_fulfillment_type not in ('pickup','delivery') then raise exception 'Modalidade inválida'; end if;
  if p_fulfillment_type = 'delivery' and length(trim(coalesce(p_delivery_address, ''))) < 5 then raise exception 'Informe o endereço para entrega'; end if;
  if coalesce(p_delivery_fee, 0) < 0 then raise exception 'Taxa de entrega inválida'; end if;
  if not exists(select 1 from public.stock_locations where id = p_location_id and is_active) then raise exception 'Estoque inativo'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Adicione ao menos um produto'; end if;

  select count(*), count(distinct (value->>'product_id'))
    into item_count, distinct_count
  from jsonb_array_elements(p_items);
  if item_count <> distinct_count then raise exception 'O mesmo produto foi enviado mais de uma vez'; end if;

  select role into user_role from public.app_users where id = p_user_id and is_active;
  if not found then raise exception 'Usuário inativo'; end if;
  select coalesce((setting_value #>> '{operation,operator_discount_limit}')::numeric, 10)
    into operator_limit from public.app_settings where setting_key = 'application';

  for item in select * from jsonb_array_elements(p_items) loop
    qty := (item->>'quantity')::numeric;
    if qty <= 0 then raise exception 'Quantidade inválida'; end if;
    select * into product_row from public.products
     where id = (item->>'product_id')::uuid and is_active;
    if not found then raise exception 'Produto inativo'; end if;
    price := product_row.sale_price;
    insert into public.stock_levels(stock_location_id, product_id, quantity)
    values(p_location_id, product_row.id, 0) on conflict do nothing;
    select * into level_row from public.stock_levels
     where stock_location_id = p_location_id and product_id = product_row.id for update;
    if level_row.quantity < qty then raise exception 'Estoque insuficiente para %', product_row.name; end if;
    gross := gross + (qty * price);
  end loop;

  max_discount := case when user_role = 'admin' then gross else round(gross * operator_limit / 100, 2) end;
  if coalesce(p_discount, 0) < 0 or coalesce(p_discount, 0) > max_discount then
    raise exception 'Desconto acima do limite permitido';
  end if;
  net := gross - coalesce(p_discount, 0) + coalesce(p_delivery_fee, 0);
  if net < 0 then raise exception 'Total da venda inválido'; end if;
  if p_payment_method = 'cash' and p_amount_received is not null and p_amount_received < net then
    raise exception 'O valor recebido é menor que o total';
  end if;

  insert into public.sales(
    stock_location_id, gross_amount, discount_amount, delivery_fee, net_amount,
    payment_method, notes, customer_name, customer_phone, fulfillment_type,
    delivery_address, amount_received, change_amount, created_by, idempotency_key
  ) values (
    p_location_id, gross, coalesce(p_discount,0), coalesce(p_delivery_fee,0), net,
    p_payment_method, nullif(trim(coalesce(p_notes,'')),''), nullif(trim(coalesce(p_customer_name,'')),''),
    nullif(trim(coalesce(p_customer_phone,'')),''), p_fulfillment_type,
    case when p_fulfillment_type='delivery' then nullif(trim(p_delivery_address),'') else null end,
    p_amount_received,
    case when p_payment_method='cash' and p_amount_received is not null then greatest(p_amount_received-net,0) else 0 end,
    p_user_id, p_idempotency_key
  ) returning id into sale_id;

  for item in select * from jsonb_array_elements(p_items) loop
    qty := (item->>'quantity')::numeric;
    select * into product_row from public.products where id = (item->>'product_id')::uuid;
    price := product_row.sale_price;
    select * into level_row from public.stock_levels
     where stock_location_id = p_location_id and product_id = product_row.id for update;
    subtotal := qty * price;
    insert into public.sale_items(sale_id, product_id, quantity, unit_price, unit_cost_snapshot, subtotal, total_cost, gross_profit)
    values(sale_id, product_row.id, qty, price, product_row.current_cost, subtotal,
           qty * product_row.current_cost, subtotal - (qty * product_row.current_cost));
    update public.stock_levels set quantity = quantity - qty where id = level_row.id;
    insert into public.stock_movements(
      stock_location_id, product_id, movement_type, quantity, quantity_before,
      quantity_after, reference_type, reference_id, created_by
    ) values (
      p_location_id, product_row.id, 'sale', -qty, level_row.quantity,
      level_row.quantity - qty, 'sale', sale_id, p_user_id
    );
    perform public.sync_alert(p_location_id, product_row.id);
  end loop;

  insert into public.audit_logs(user_id, action, entity_type, entity_id, new_data)
  values(p_user_id, 'create', 'sale', sale_id,
         jsonb_build_object('gross_amount', gross, 'discount_amount', coalesce(p_discount,0), 'delivery_fee', coalesce(p_delivery_fee,0), 'net_amount', net));
  return sale_id;
end $$;

create or replace function public.transfer_stock(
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
  source_level public.stock_levels%rowtype;
  target_level public.stock_levels%rowtype;
  group_id uuid := gen_random_uuid();
  existing uuid;
begin
  if p_source_location_id = p_target_location_id then raise exception 'Origem e destino devem ser diferentes'; end if;
  if p_quantity <= 0 then raise exception 'Quantidade inválida'; end if;
  if not exists(select 1 from public.stock_locations where id=p_source_location_id and is_active) then raise exception 'Estoque de origem inativo'; end if;
  if not exists(select 1 from public.stock_locations where id=p_target_location_id and is_active) then raise exception 'Estoque de destino inativo'; end if;
  if not exists(select 1 from public.products where id=p_product_id and is_active) then raise exception 'Produto inativo'; end if;

  if nullif(trim(coalesce(p_idempotency_key, '')), '') is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key, 0));
    select result_id into existing from public.operation_idempotency where idempotency_key=p_idempotency_key;
    if existing is not null then return existing; end if;
  end if;

  insert into public.stock_levels(stock_location_id,product_id,quantity)
  values(p_source_location_id,p_product_id,0),(p_target_location_id,p_product_id,0)
  on conflict do nothing;

  -- Ordem fixa dos locks evita deadlock entre transferências simultâneas.
  perform 1 from public.stock_levels
   where product_id=p_product_id and stock_location_id in (p_source_location_id,p_target_location_id)
   order by stock_location_id for update;

  select * into source_level from public.stock_levels
   where stock_location_id=p_source_location_id and product_id=p_product_id;
  select * into target_level from public.stock_levels
   where stock_location_id=p_target_location_id and product_id=p_product_id;
  if source_level.quantity < p_quantity then raise exception 'Estoque insuficiente para transferência'; end if;

  update public.stock_levels set quantity=quantity-p_quantity where id=source_level.id;
  update public.stock_levels set quantity=quantity+p_quantity where id=target_level.id;
  insert into public.stock_movements(stock_location_id,product_id,movement_type,quantity,quantity_before,quantity_after,description,transfer_group_id,created_by)
  values
    (p_source_location_id,p_product_id,'transfer_out',-p_quantity,source_level.quantity,source_level.quantity-p_quantity,nullif(trim(coalesce(p_description,'')),''),group_id,p_user_id),
    (p_target_location_id,p_product_id,'transfer_in',p_quantity,target_level.quantity,target_level.quantity+p_quantity,nullif(trim(coalesce(p_description,'')),''),group_id,p_user_id);
  perform public.sync_alert(p_source_location_id,p_product_id);
  perform public.sync_alert(p_target_location_id,p_product_id);
  insert into public.audit_logs(user_id,action,entity_type,entity_id,new_data)
  values(p_user_id,'transfer','stock_movement',group_id,jsonb_build_object('quantity',p_quantity,'source',p_source_location_id,'target',p_target_location_id));
  if nullif(trim(coalesce(p_idempotency_key, '')), '') is not null then
    insert into public.operation_idempotency(idempotency_key,operation_type,result_id)
    values(p_idempotency_key,'stock_transfer',group_id);
  end if;
  return group_id;
end $$;

create or replace function public.cancel_expense_v1(p_expense_id uuid, p_reason text, p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  expense_row public.expenses%rowtype;
begin
  select * into expense_row from public.expenses where id = p_expense_id for update;
  if not found then raise exception 'Despesa não encontrada'; end if;
  if expense_row.status = 'cancelled' then return p_expense_id; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Motivo do cancelamento inválido'; end if;
  update public.expenses set status='cancelled', cancelled_at=now(), cancelled_by=p_user_id, cancellation_reason=p_reason where id=p_expense_id;
  insert into public.audit_logs(user_id,action,entity_type,entity_id,old_data,new_data)
  values(p_user_id,'cancel','expense',p_expense_id,to_jsonb(expense_row),jsonb_build_object('status','cancelled','reason',p_reason));
  return p_expense_id;
end $$;

revoke all on function public.stock_entry_v2(uuid,uuid,numeric,text,uuid,text) from public;
revoke all on function public.adjust_stock_v2(uuid,uuid,numeric,text,text,text,uuid,text) from public;
revoke all on function public.register_sale_v3(uuid,jsonb,text,numeric,text,text,text,text,text,numeric,numeric,uuid,text) from public;
revoke all on function public.cancel_expense_v1(uuid,text,uuid) from public;
revoke all on function public.transfer_stock(uuid,uuid,uuid,numeric,text,uuid,text) from public;

grant execute on function public.stock_entry_v2(uuid,uuid,numeric,text,uuid,text) to service_role;
grant execute on function public.adjust_stock_v2(uuid,uuid,numeric,text,text,text,uuid,text) to service_role;
grant execute on function public.register_sale_v3(uuid,jsonb,text,numeric,text,text,text,text,text,numeric,numeric,uuid,text) to service_role;
grant execute on function public.cancel_expense_v1(uuid,text,uuid) to service_role;
grant execute on function public.transfer_stock(uuid,uuid,uuid,numeric,text,uuid,text) to service_role;
grant execute on function public.cancel_sale(uuid,text,uuid) to service_role;

-- Limpeza manual recomendada mensalmente; estas exclusões são seguras e mantêm tabelas pequenas.
delete from public.auth_login_attempts where attempted_at < now() - interval '30 days';
delete from public.operation_idempotency where created_at < now() - interval '90 days';
delete from public.app_sessions where expires_at < now() - interval '30 days';

select public.sync_all_alerts();

create or replace function public.dashboard_summary_v2()
returns jsonb
language sql
security definer
set search_path = public, pg_temp
as $$
with bounds as (
  select
    date_trunc('day', now() at time zone 'America/Fortaleza') at time zone 'America/Fortaleza' as day_start,
    (date_trunc('day', now() at time zone 'America/Fortaleza') + interval '1 day') at time zone 'America/Fortaleza' as day_end
), sales_today as (
  select count(*)::int sales_count,
         coalesce(sum(net_amount),0) revenue,
         coalesce(avg(net_amount),0) ticket,
         coalesce(sum(discount_amount),0) discounts
  from public.sales, bounds
  where status='completed' and sold_at>=day_start and sold_at<day_end
), costs_today as (
  select coalesce(sum(si.total_cost),0) cost
  from public.sale_items si join public.sales s on s.id=si.sale_id, bounds
  where s.status='completed' and s.sold_at>=day_start and s.sold_at<day_end
), expenses_today as (
  select coalesce(sum(amount),0) expenses
  from public.expenses, bounds
  where status='active' and expense_date>=day_start and expense_date<day_end
), daily as (
  select to_char(days.day,'DD/MM') label,
         coalesce(sum(s.net_amount),0) value
  from generate_series((current_date - 6)::date,current_date::date,interval '1 day') days(day)
  left join public.sales s on s.status='completed'
    and (s.sold_at at time zone 'America/Fortaleza')::date=days.day::date
  group by days.day order by days.day
), payments as (
  select payment_method label, coalesce(sum(net_amount),0) value
  from public.sales, bounds
  where status='completed' and sold_at>=day_start and sold_at<day_end
  group by payment_method
), top_products as (
  select p.name label, coalesce(sum(si.quantity),0) quantity, coalesce(sum(si.subtotal),0) revenue
  from public.sale_items si
  join public.sales s on s.id=si.sale_id and s.status='completed'
  join public.products p on p.id=si.product_id
  where s.sold_at>=now()-interval '30 days'
  group by p.id,p.name order by quantity desc limit 5
)
select jsonb_build_object(
  'sales_count',st.sales_count,
  'revenue',st.revenue,
  'ticket',st.ticket,
  'discounts',st.discounts,
  'expenses',et.expenses,
  'cost',ct.cost,
  'profit',st.revenue-ct.cost-et.expenses,
  'stock_quantity',(select coalesce(sum(sl.quantity),0) from public.stock_levels sl join public.products p on p.id=sl.product_id and p.is_active join public.stock_locations l on l.id=sl.stock_location_id and l.is_active),
  'low_stock',(select count(*) from public.low_stock_alerts where status='open'),
  'daily_sales',(select coalesce(jsonb_agg(to_jsonb(daily)),'[]'::jsonb) from daily),
  'payments',(select coalesce(jsonb_agg(to_jsonb(payments)),'[]'::jsonb) from payments),
  'top_products',(select coalesce(jsonb_agg(to_jsonb(top_products)),'[]'::jsonb) from top_products)
) from sales_today st,costs_today ct,expenses_today et;
$$;

revoke all on function public.dashboard_summary_v2() from public;
grant execute on function public.dashboard_summary_v2() to service_role;
