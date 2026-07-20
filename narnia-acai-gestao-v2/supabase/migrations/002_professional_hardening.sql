-- Nárnia Açaí Gestão
-- Migration incremental corrigida
-- Execute somente após a migration inicial (001_initial.sql).
-- Este arquivo é idempotente e pode ser reaplicado com segurança.

begin;

create extension if not exists pgcrypto;

-- ============================================================
-- CONTROLE DE IDEMPOTÊNCIA
-- ============================================================

create table if not exists public.operation_idempotency (
  idempotency_key text primary key,
  operation_type text not null,
  result_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists operation_idempotency_created_at_idx
  on public.operation_idempotency (created_at);

-- ============================================================
-- UPDATED_AT AUTOMÁTICO
-- ============================================================

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare
  table_name text;
  trigger_name text;
begin
  foreach table_name in array array[
    'app_users',
    'stock_locations',
    'products',
    'stock_levels',
    'sales',
    'expenses',
    'low_stock_alerts',
    'app_settings'
  ]
  loop
    if to_regclass(format('public.%I', table_name)) is not null then
      trigger_name := 'touch_' || table_name;

      execute format(
        'drop trigger if exists %I on public.%I',
        trigger_name,
        table_name
      );

      execute format(
        'create trigger %I
         before update on public.%I
         for each row
         execute function public.touch_updated_at()',
        trigger_name,
        table_name
      );
    end if;
  end loop;
end;
$$;

-- ============================================================
-- CRIAÇÃO AUTOMÁTICA DOS SALDOS DE ESTOQUE
-- ============================================================

-- Função comum: pode ser chamada diretamente com SELECT/PERFORM.
create or replace function public.populate_stock_levels()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.stock_levels (
    stock_location_id,
    product_id,
    quantity
  )
  select
    location.id,
    product.id,
    0
  from public.stock_locations as location
  cross join public.products as product
  where location.is_active = true
    and product.is_active = true
  on conflict (stock_location_id, product_id) do nothing;
end;
$$;

-- Função de trigger: não deve ser chamada diretamente.
create or replace function public.ensure_stock_levels_trigger()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.populate_stock_levels();
  return null;
end;
$$;

drop trigger if exists ensure_product_stock_levels
  on public.products;

create trigger ensure_product_stock_levels
after insert or update of is_active
on public.products
for each statement
execute function public.ensure_stock_levels_trigger();

drop trigger if exists ensure_location_stock_levels
  on public.stock_locations;

create trigger ensure_location_stock_levels
after insert or update of is_active
on public.stock_locations
for each statement
execute function public.ensure_stock_levels_trigger();

-- Cria as combinações de estoque ainda inexistentes.
select public.populate_stock_levels();

-- ============================================================
-- SINCRONIZAÇÃO DOS ALERTAS
-- ============================================================

create or replace function public.sync_all_alerts()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  stock_row record;
begin
  for stock_row in
    select
      stock_location_id,
      product_id
    from public.stock_levels
  loop
    perform public.sync_alert(
      stock_row.stock_location_id,
      stock_row.product_id
    );
  end loop;
end;
$$;

select public.sync_all_alerts();

-- ============================================================
-- TRANSFERÊNCIA ENTRE ESTOQUES
-- ============================================================

create or replace function public.transfer_stock(
  p_source_location_id uuid,
  p_target_location_id uuid,
  p_product_id uuid,
  p_quantity numeric,
  p_description text,
  p_user_id uuid,
  p_idempotency_key text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  source_level public.stock_levels%rowtype;
  target_level public.stock_levels%rowtype;
  transfer_id uuid := gen_random_uuid();
  existing_result uuid;
begin
  if p_source_location_id is null
     or p_target_location_id is null
     or p_product_id is null
     or p_user_id is null then
    raise exception 'Parâmetros obrigatórios não informados';
  end if;

  if p_source_location_id = p_target_location_id then
    raise exception 'Origem e destino devem ser diferentes';
  end if;

  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Quantidade inválida';
  end if;

  if p_idempotency_key is not null then
    select result_id
      into existing_result
    from public.operation_idempotency
    where idempotency_key = p_idempotency_key;

    if existing_result is not null then
      return existing_result;
    end if;
  end if;

  -- Garante os registros antes do bloqueio.
  insert into public.stock_levels (
    stock_location_id,
    product_id,
    quantity
  )
  values
    (p_source_location_id, p_product_id, 0),
    (p_target_location_id, p_product_id, 0)
  on conflict (stock_location_id, product_id) do nothing;

  -- Bloqueia sempre em ordem determinística para reduzir deadlocks.
  if p_source_location_id::text < p_target_location_id::text then
    select *
      into source_level
    from public.stock_levels
    where stock_location_id = p_source_location_id
      and product_id = p_product_id
    for update;

    select *
      into target_level
    from public.stock_levels
    where stock_location_id = p_target_location_id
      and product_id = p_product_id
    for update;
  else
    select *
      into target_level
    from public.stock_levels
    where stock_location_id = p_target_location_id
      and product_id = p_product_id
    for update;

    select *
      into source_level
    from public.stock_levels
    where stock_location_id = p_source_location_id
      and product_id = p_product_id
    for update;
  end if;

  if source_level.quantity < p_quantity then
    raise exception 'Estoque insuficiente para transferência';
  end if;

  update public.stock_levels
  set quantity = quantity - p_quantity
  where id = source_level.id;

  update public.stock_levels
  set quantity = quantity + p_quantity
  where id = target_level.id;

  insert into public.stock_movements (
    stock_location_id,
    product_id,
    movement_type,
    quantity,
    quantity_before,
    quantity_after,
    description,
    transfer_group_id,
    created_by
  )
  values
    (
      p_source_location_id,
      p_product_id,
      'transfer_out',
      -p_quantity,
      source_level.quantity,
      source_level.quantity - p_quantity,
      nullif(trim(p_description), ''),
      transfer_id,
      p_user_id
    ),
    (
      p_target_location_id,
      p_product_id,
      'transfer_in',
      p_quantity,
      target_level.quantity,
      target_level.quantity + p_quantity,
      nullif(trim(p_description), ''),
      transfer_id,
      p_user_id
    );

  perform public.sync_alert(p_source_location_id, p_product_id);
  perform public.sync_alert(p_target_location_id, p_product_id);

  insert into public.audit_logs (
    user_id,
    action,
    entity_type,
    entity_id,
    new_data
  )
  values (
    p_user_id,
    'transfer',
    'stock_movement',
    transfer_id,
    jsonb_build_object(
      'quantity', p_quantity,
      'product_id', p_product_id,
      'source_location_id', p_source_location_id,
      'target_location_id', p_target_location_id,
      'description', nullif(trim(p_description), '')
    )
  );

  if p_idempotency_key is not null then
    insert into public.operation_idempotency (
      idempotency_key,
      operation_type,
      result_id
    )
    values (
      p_idempotency_key,
      'stock_transfer',
      transfer_id
    )
    on conflict (idempotency_key) do nothing;
  end if;

  return transfer_id;
end;
$$;

-- ============================================================
-- AJUSTES, PERDAS, AVARIAS E VENCIMENTOS
-- ============================================================

create or replace function public.adjust_stock(
  p_location_id uuid,
  p_product_id uuid,
  p_quantity numeric,
  p_movement_type text,
  p_description text,
  p_user_id uuid,
  p_idempotency_key text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  level_row public.stock_levels%rowtype;
  movement_id uuid;
  resulting_quantity numeric;
  existing_result uuid;
begin
  if p_location_id is null
     or p_product_id is null
     or p_user_id is null then
    raise exception 'Parâmetros obrigatórios não informados';
  end if;

  if p_quantity is null or p_quantity = 0 then
    raise exception 'Quantidade inválida';
  end if;

  if p_movement_type not in (
    'adjustment',
    'loss',
    'damage',
    'expiration'
  ) then
    raise exception 'Tipo de ajuste inválido';
  end if;

  -- Perdas, avarias e vencimentos sempre retiram estoque.
  if p_movement_type in ('loss', 'damage', 'expiration')
     and p_quantity > 0 then
    p_quantity := -p_quantity;
  end if;

  if p_idempotency_key is not null then
    select result_id
      into existing_result
    from public.operation_idempotency
    where idempotency_key = p_idempotency_key;

    if existing_result is not null then
      return existing_result;
    end if;
  end if;

  insert into public.stock_levels (
    stock_location_id,
    product_id,
    quantity
  )
  values (
    p_location_id,
    p_product_id,
    0
  )
  on conflict (stock_location_id, product_id) do nothing;

  select *
    into level_row
  from public.stock_levels
  where stock_location_id = p_location_id
    and product_id = p_product_id
  for update;

  resulting_quantity := level_row.quantity + p_quantity;

  if resulting_quantity < 0 then
    raise exception 'Estoque insuficiente para este ajuste';
  end if;

  update public.stock_levels
  set quantity = resulting_quantity
  where id = level_row.id;

  insert into public.stock_movements (
    stock_location_id,
    product_id,
    movement_type,
    quantity,
    quantity_before,
    quantity_after,
    description,
    created_by
  )
  values (
    p_location_id,
    p_product_id,
    p_movement_type,
    p_quantity,
    level_row.quantity,
    resulting_quantity,
    nullif(trim(p_description), ''),
    p_user_id
  )
  returning id into movement_id;

  perform public.sync_alert(p_location_id, p_product_id);

  insert into public.audit_logs (
    user_id,
    action,
    entity_type,
    entity_id,
    new_data
  )
  values (
    p_user_id,
    p_movement_type,
    'stock_movement',
    movement_id,
    jsonb_build_object(
      'quantity', p_quantity,
      'location_id', p_location_id,
      'product_id', p_product_id,
      'description', nullif(trim(p_description), '')
    )
  );

  if p_idempotency_key is not null then
    insert into public.operation_idempotency (
      idempotency_key,
      operation_type,
      result_id
    )
    values (
      p_idempotency_key,
      'stock_adjustment',
      movement_id
    )
    on conflict (idempotency_key) do nothing;
  end if;

  return movement_id;
end;
$$;

-- ============================================================
-- CANCELAMENTO DE VENDA COM ESTORNO
-- ============================================================

create or replace function public.cancel_sale(
  p_sale_id uuid,
  p_reason text,
  p_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  sale_row public.sales%rowtype;
  item_row record;
  level_row public.stock_levels%rowtype;
begin
  if p_sale_id is null or p_user_id is null then
    raise exception 'Parâmetros obrigatórios não informados';
  end if;

  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Motivo do cancelamento inválido';
  end if;

  select *
    into sale_row
  from public.sales
  where id = p_sale_id
  for update;

  if not found then
    raise exception 'Venda não encontrada';
  end if;

  if sale_row.status = 'cancelled' then
    return p_sale_id;
  end if;

  for item_row in
    select *
    from public.sale_items
    where sale_id = p_sale_id
    order by product_id
  loop
    insert into public.stock_levels (
      stock_location_id,
      product_id,
      quantity
    )
    values (
      sale_row.stock_location_id,
      item_row.product_id,
      0
    )
    on conflict (stock_location_id, product_id) do nothing;

    select *
      into level_row
    from public.stock_levels
    where stock_location_id = sale_row.stock_location_id
      and product_id = item_row.product_id
    for update;

    update public.stock_levels
    set quantity = quantity + item_row.quantity
    where id = level_row.id;

    insert into public.stock_movements (
      stock_location_id,
      product_id,
      movement_type,
      quantity,
      quantity_before,
      quantity_after,
      description,
      reference_type,
      reference_id,
      created_by
    )
    values (
      sale_row.stock_location_id,
      item_row.product_id,
      'sale_reversal',
      item_row.quantity,
      level_row.quantity,
      level_row.quantity + item_row.quantity,
      trim(p_reason),
      'sale',
      p_sale_id,
      p_user_id
    );

    perform public.sync_alert(
      sale_row.stock_location_id,
      item_row.product_id
    );
  end loop;

  update public.sales
  set
    status = 'cancelled',
    cancelled_at = now(),
    cancelled_by = p_user_id,
    cancellation_reason = trim(p_reason)
  where id = p_sale_id;

  insert into public.audit_logs (
    user_id,
    action,
    entity_type,
    entity_id,
    old_data,
    new_data
  )
  values (
    p_user_id,
    'cancel',
    'sale',
    p_sale_id,
    jsonb_build_object('status', sale_row.status),
    jsonb_build_object(
      'status', 'cancelled',
      'reason', trim(p_reason)
    )
  );

  return p_sale_id;
end;
$$;

-- ============================================================
-- ENDURECIMENTO DAS FUNÇÕES SECURITY DEFINER
-- ============================================================

do $$
begin
  if to_regprocedure('public.sync_alert(uuid,uuid)') is not null then
    execute 'alter function public.sync_alert(uuid,uuid)
             set search_path = public, pg_temp';
  end if;

  if to_regprocedure('public.stock_entry(uuid,uuid,numeric,text,uuid)') is not null then
    execute 'alter function public.stock_entry(uuid,uuid,numeric,text,uuid)
             set search_path = public, pg_temp';
  end if;

  if to_regprocedure('public.register_sale(uuid,jsonb,text,numeric,text,uuid,text)') is not null then
    execute 'alter function public.register_sale(uuid,jsonb,text,numeric,text,uuid,text)
             set search_path = public, pg_temp';
  end if;

  if to_regprocedure('public.dashboard_summary()') is not null then
    execute 'alter function public.dashboard_summary()
             set search_path = public, pg_temp';
  end if;
end;
$$;

-- Remove execução pública das rotinas administrativas.
revoke all
on function public.transfer_stock(uuid,uuid,uuid,numeric,text,uuid,text)
from public;

revoke all
on function public.adjust_stock(uuid,uuid,numeric,text,text,uuid,text)
from public;

revoke all
on function public.cancel_sale(uuid,text,uuid)
from public;

revoke all
on function public.populate_stock_levels()
from public;

revoke all
on function public.sync_all_alerts()
from public;

-- Permissões para uso por backend/service role.
grant execute
on function public.transfer_stock(uuid,uuid,uuid,numeric,text,uuid,text)
to service_role;

grant execute
on function public.adjust_stock(uuid,uuid,numeric,text,text,uuid,text)
to service_role;

grant execute
on function public.cancel_sale(uuid,text,uuid)
to service_role;

grant execute
on function public.populate_stock_levels()
to service_role;

grant execute
on function public.sync_all_alerts()
to service_role;

commit;