-- Nárnia Açaí Gestão v6.1
-- Edição e exclusão lógica de vendas/despesas e definição direta do saldo físico.
-- Migration incremental: preserve todos os dados existentes.

alter table public.sales add column if not exists is_deleted boolean not null default false;
alter table public.sales add column if not exists deleted_at timestamptz;
alter table public.sales add column if not exists deleted_by uuid references public.app_users(id) on delete set null;
alter table public.sales add column if not exists deletion_reason text;

alter table public.expenses add column if not exists is_deleted boolean not null default false;
alter table public.expenses add column if not exists deleted_at timestamptz;
alter table public.expenses add column if not exists deleted_by uuid references public.app_users(id) on delete set null;
alter table public.expenses add column if not exists deletion_reason text;

create index if not exists sales_deleted_sold_at_idx
  on public.sales(is_deleted, sold_at desc);
create index if not exists expenses_deleted_date_idx
  on public.expenses(is_deleted, expense_date desc);

create or replace function public.set_stock_balance_v1(
  p_stock_level_id uuid,
  p_new_quantity numeric,
  p_reason text,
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
  difference numeric;
begin
  if p_new_quantity < 0 then
    raise exception 'O saldo não pode ser negativo';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Informe o motivo da alteração do saldo';
  end if;
  if not exists(
    select 1 from public.app_users
    where id = p_user_id and is_active and role = 'admin'
  ) then
    raise exception 'Somente administradores podem definir o saldo diretamente';
  end if;

  if nullif(trim(coalesce(p_idempotency_key, '')), '') is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key, 0));
    select result_id into existing
    from public.operation_idempotency
    where idempotency_key = p_idempotency_key;
    if existing is not null then return existing; end if;
  end if;

  select * into level_row
  from public.stock_levels
  where id = p_stock_level_id
  for update;
  if not found then raise exception 'Saldo de estoque não encontrado'; end if;

  if not exists(select 1 from public.products where id = level_row.product_id and is_active) then
    raise exception 'Produto inativo';
  end if;
  if not exists(select 1 from public.stock_locations where id = level_row.stock_location_id and is_active) then
    raise exception 'Estoque inativo';
  end if;

  difference := p_new_quantity - level_row.quantity;
  if difference = 0 then
    raise exception 'O novo saldo é igual ao saldo atual';
  end if;

  update public.stock_levels
  set quantity = p_new_quantity, updated_at = now()
  where id = level_row.id;

  insert into public.stock_movements(
    stock_location_id, product_id, movement_type, quantity,
    quantity_before, quantity_after, description, created_by
  ) values (
    level_row.stock_location_id, level_row.product_id, 'inventory_count', difference,
    level_row.quantity, p_new_quantity, trim(p_reason), p_user_id
  ) returning id into movement_id;

  perform public.sync_alert(level_row.stock_location_id, level_row.product_id);

  insert into public.audit_logs(user_id, action, entity_type, entity_id, old_data, new_data)
  values(
    p_user_id,
    'set_balance',
    'stock_level',
    level_row.id,
    jsonb_build_object('quantity', level_row.quantity),
    jsonb_build_object('quantity', p_new_quantity, 'difference', difference, 'reason', trim(p_reason))
  );

  if nullif(trim(coalesce(p_idempotency_key, '')), '') is not null then
    insert into public.operation_idempotency(idempotency_key, operation_type, result_id)
    values(p_idempotency_key, 'set_stock_balance', movement_id)
    on conflict (idempotency_key) do nothing;
  end if;

  return movement_id;
end $$;

create or replace function public.update_sale_v1(
  p_sale_id uuid,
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
  p_sold_at timestamptz,
  p_reason text,
  p_user_id uuid,
  p_idempotency_key text
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  sale_row public.sales%rowtype;
  old_item record;
  item jsonb;
  product_row public.products%rowtype;
  level_row public.stock_levels%rowtype;
  old_items jsonb;
  old_snapshot jsonb;
  new_snapshot jsonb;
  existing uuid;
  item_count integer;
  distinct_count integer;
  qty numeric;
  price numeric;
  subtotal numeric;
  gross numeric := 0;
  net numeric;
begin
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Informe o motivo da edição';
  end if;
  if not exists(
    select 1 from public.app_users
    where id = p_user_id and is_active and role = 'admin'
  ) then
    raise exception 'Somente administradores podem editar vendas';
  end if;

  if nullif(trim(coalesce(p_idempotency_key, '')), '') is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key, 0));
    select result_id into existing
    from public.operation_idempotency
    where idempotency_key = p_idempotency_key;
    if existing is not null then return existing; end if;
  end if;

  select * into sale_row
  from public.sales
  where id = p_sale_id
  for update;
  if not found then raise exception 'Venda não encontrada'; end if;
  if sale_row.is_deleted then raise exception 'Uma venda excluída não pode ser editada'; end if;
  if sale_row.status <> 'completed' then raise exception 'Somente vendas concluídas podem ser editadas'; end if;

  if p_payment_method not in ('pix','cash','debit','credit','other') then
    raise exception 'Forma de pagamento inválida';
  end if;
  if p_fulfillment_type not in ('pickup','delivery') then
    raise exception 'Modalidade inválida';
  end if;
  if p_fulfillment_type = 'delivery' and length(trim(coalesce(p_delivery_address, ''))) < 5 then
    raise exception 'Informe o endereço para entrega';
  end if;
  if coalesce(p_delivery_fee, 0) < 0 then raise exception 'Taxa de entrega inválida'; end if;
  if not exists(select 1 from public.stock_locations where id = p_location_id and is_active) then
    raise exception 'Estoque inativo';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Adicione ao menos um produto';
  end if;

  select count(*), count(distinct (value->>'product_id'))
  into item_count, distinct_count
  from jsonb_array_elements(p_items);
  if item_count <> distinct_count then
    raise exception 'O mesmo produto foi enviado mais de uma vez';
  end if;

  -- Valida todos os novos itens e cria previamente os saldos necessários.
  for item in select * from jsonb_array_elements(p_items) loop
    qty := (item->>'quantity')::numeric;
    price := (item->>'unit_price')::numeric;
    if qty <= 0 or price < 0 then raise exception 'Item inválido'; end if;

    select * into product_row
    from public.products
    where id = (item->>'product_id')::uuid and is_active;
    if not found then raise exception 'Produto inativo'; end if;

    gross := gross + (qty * price);
    insert into public.stock_levels(stock_location_id, product_id, quantity)
    values(p_location_id, product_row.id, 0)
    on conflict do nothing;
  end loop;

  if coalesce(p_discount, 0) < 0 or coalesce(p_discount, 0) > gross then
    raise exception 'Desconto inválido';
  end if;
  net := gross - coalesce(p_discount, 0) + coalesce(p_delivery_fee, 0);
  if net < 0 then raise exception 'Total da venda inválido'; end if;
  if p_payment_method = 'cash' and p_amount_received is not null and p_amount_received < net then
    raise exception 'O valor recebido é menor que o total';
  end if;

  select coalesce(jsonb_agg(to_jsonb(si) order by si.created_at), '[]'::jsonb)
  into old_items
  from public.sale_items si
  where si.sale_id = p_sale_id;
  old_snapshot := to_jsonb(sale_row) || jsonb_build_object('items', old_items);

  -- Lock determinístico de todos os saldos envolvidos evita concorrência e deadlocks.
  perform sl.id
  from public.stock_levels sl
  where (
    sl.stock_location_id = sale_row.stock_location_id
    and sl.product_id in (select product_id from public.sale_items where sale_id = p_sale_id)
  ) or (
    sl.stock_location_id = p_location_id
    and sl.product_id in (
      select (value->>'product_id')::uuid from jsonb_array_elements(p_items)
    )
  )
  order by sl.stock_location_id, sl.product_id
  for update;

  -- Devolve ao estoque todos os itens da versão anterior da venda.
  for old_item in select * from public.sale_items where sale_id = p_sale_id loop
    select * into level_row
    from public.stock_levels
    where stock_location_id = sale_row.stock_location_id
      and product_id = old_item.product_id;

    update public.stock_levels
    set quantity = quantity + old_item.quantity, updated_at = now()
    where id = level_row.id;

    insert into public.stock_movements(
      stock_location_id, product_id, movement_type, quantity,
      quantity_before, quantity_after, description,
      reference_type, reference_id, created_by
    ) values (
      sale_row.stock_location_id, old_item.product_id, 'sale_edit_reversal', old_item.quantity,
      level_row.quantity, level_row.quantity + old_item.quantity,
      'Edição de venda: ' || trim(p_reason), 'sale', p_sale_id, p_user_id
    );

    perform public.sync_alert(sale_row.stock_location_id, old_item.product_id);
  end loop;

  delete from public.sale_items where sale_id = p_sale_id;

  -- Registra os novos itens e baixa o estoque conforme a versão editada.
  for item in select * from jsonb_array_elements(p_items) loop
    qty := (item->>'quantity')::numeric;
    price := (item->>'unit_price')::numeric;

    select * into product_row
    from public.products
    where id = (item->>'product_id')::uuid and is_active;

    select * into level_row
    from public.stock_levels
    where stock_location_id = p_location_id and product_id = product_row.id;

    if level_row.quantity < qty then
      raise exception 'Estoque insuficiente para %', product_row.name;
    end if;

    subtotal := qty * price;
    insert into public.sale_items(
      sale_id, product_id, quantity, unit_price, unit_cost_snapshot,
      subtotal, total_cost, gross_profit
    ) values (
      p_sale_id, product_row.id, qty, price, product_row.current_cost,
      subtotal, qty * product_row.current_cost,
      subtotal - (qty * product_row.current_cost)
    );

    update public.stock_levels
    set quantity = quantity - qty, updated_at = now()
    where id = level_row.id;

    insert into public.stock_movements(
      stock_location_id, product_id, movement_type, quantity,
      quantity_before, quantity_after, description,
      reference_type, reference_id, created_by
    ) values (
      p_location_id, product_row.id, 'sale_edit', -qty,
      level_row.quantity, level_row.quantity - qty,
      'Edição de venda: ' || trim(p_reason), 'sale', p_sale_id, p_user_id
    );

    perform public.sync_alert(p_location_id, product_row.id);
  end loop;

  update public.sales
  set stock_location_id = p_location_id,
      gross_amount = gross,
      discount_amount = coalesce(p_discount, 0),
      delivery_fee = coalesce(p_delivery_fee, 0),
      net_amount = net,
      payment_method = p_payment_method,
      notes = nullif(trim(coalesce(p_notes, '')), ''),
      customer_name = nullif(trim(coalesce(p_customer_name, '')), ''),
      customer_phone = nullif(trim(coalesce(p_customer_phone, '')), ''),
      fulfillment_type = p_fulfillment_type,
      delivery_address = case
        when p_fulfillment_type = 'delivery' then nullif(trim(p_delivery_address), '')
        else null
      end,
      amount_received = case when p_payment_method = 'cash' then p_amount_received else null end,
      change_amount = case
        when p_payment_method = 'cash' and p_amount_received is not null
          then greatest(p_amount_received - net, 0)
        else 0
      end,
      sold_at = coalesce(p_sold_at, sold_at),
      updated_at = now()
  where id = p_sale_id;

  select to_jsonb(s) || jsonb_build_object(
    'items', (
      select coalesce(jsonb_agg(to_jsonb(si) order by si.created_at), '[]'::jsonb)
      from public.sale_items si where si.sale_id = p_sale_id
    ),
    'edit_reason', trim(p_reason)
  )
  into new_snapshot
  from public.sales s
  where s.id = p_sale_id;

  insert into public.audit_logs(user_id, action, entity_type, entity_id, old_data, new_data)
  values(p_user_id, 'update', 'sale', p_sale_id, old_snapshot, new_snapshot);

  if nullif(trim(coalesce(p_idempotency_key, '')), '') is not null then
    insert into public.operation_idempotency(idempotency_key, operation_type, result_id)
    values(p_idempotency_key, 'update_sale', p_sale_id)
    on conflict (idempotency_key) do nothing;
  end if;

  return p_sale_id;
end $$;

create or replace function public.delete_sale_v1(
  p_sale_id uuid,
  p_reason text,
  p_user_id uuid,
  p_idempotency_key text
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  sale_row public.sales%rowtype;
  item record;
  level_row public.stock_levels%rowtype;
  existing uuid;
begin
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Informe o motivo da exclusão';
  end if;
  if not exists(
    select 1 from public.app_users
    where id = p_user_id and is_active and role = 'admin'
  ) then
    raise exception 'Somente administradores podem excluir vendas';
  end if;

  if nullif(trim(coalesce(p_idempotency_key, '')), '') is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key, 0));
    select result_id into existing
    from public.operation_idempotency
    where idempotency_key = p_idempotency_key;
    if existing is not null then return existing; end if;
  end if;

  select * into sale_row
  from public.sales
  where id = p_sale_id
  for update;
  if not found then raise exception 'Venda não encontrada'; end if;
  if sale_row.is_deleted then return p_sale_id; end if;

  -- Venda concluída ainda está com o estoque baixado; devolve antes de excluir.
  if sale_row.status = 'completed' then
    perform sl.id
    from public.stock_levels sl
    where sl.stock_location_id = sale_row.stock_location_id
      and sl.product_id in (select product_id from public.sale_items where sale_id = p_sale_id)
    order by sl.product_id
    for update;

    for item in select * from public.sale_items where sale_id = p_sale_id loop
      select * into level_row
      from public.stock_levels
      where stock_location_id = sale_row.stock_location_id
        and product_id = item.product_id;

      update public.stock_levels
      set quantity = quantity + item.quantity, updated_at = now()
      where id = level_row.id;

      insert into public.stock_movements(
        stock_location_id, product_id, movement_type, quantity,
        quantity_before, quantity_after, description,
        reference_type, reference_id, created_by
      ) values (
        sale_row.stock_location_id, item.product_id, 'sale_delete_reversal', item.quantity,
        level_row.quantity, level_row.quantity + item.quantity,
        'Venda excluída: ' || trim(p_reason), 'sale', p_sale_id, p_user_id
      );

      perform public.sync_alert(sale_row.stock_location_id, item.product_id);
    end loop;
  end if;

  update public.sales
  set status = 'cancelled',
      is_deleted = true,
      deleted_at = now(),
      deleted_by = p_user_id,
      deletion_reason = trim(p_reason),
      cancelled_at = coalesce(cancelled_at, now()),
      cancelled_by = coalesce(cancelled_by, p_user_id),
      cancellation_reason = coalesce(cancellation_reason, 'Lançamento excluído: ' || trim(p_reason)),
      updated_at = now()
  where id = p_sale_id;

  insert into public.audit_logs(user_id, action, entity_type, entity_id, old_data, new_data)
  values(
    p_user_id,
    'delete',
    'sale',
    p_sale_id,
    to_jsonb(sale_row),
    jsonb_build_object('is_deleted', true, 'reason', trim(p_reason))
  );

  if nullif(trim(coalesce(p_idempotency_key, '')), '') is not null then
    insert into public.operation_idempotency(idempotency_key, operation_type, result_id)
    values(p_idempotency_key, 'delete_sale', p_sale_id)
    on conflict (idempotency_key) do nothing;
  end if;

  return p_sale_id;
end $$;

create or replace function public.delete_expense_v1(
  p_expense_id uuid,
  p_reason text,
  p_user_id uuid
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  expense_row public.expenses%rowtype;
begin
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Informe o motivo da exclusão';
  end if;
  if not exists(
    select 1 from public.app_users
    where id = p_user_id and is_active and role = 'admin'
  ) then
    raise exception 'Somente administradores podem excluir despesas';
  end if;

  select * into expense_row
  from public.expenses
  where id = p_expense_id
  for update;
  if not found then raise exception 'Despesa não encontrada'; end if;
  if expense_row.is_deleted then return p_expense_id; end if;

  update public.expenses
  set status = 'cancelled',
      is_deleted = true,
      deleted_at = now(),
      deleted_by = p_user_id,
      deletion_reason = trim(p_reason),
      cancelled_at = coalesce(cancelled_at, now()),
      cancelled_by = coalesce(cancelled_by, p_user_id),
      cancellation_reason = coalesce(cancellation_reason, 'Lançamento excluído: ' || trim(p_reason)),
      updated_at = now()
  where id = p_expense_id;

  insert into public.audit_logs(user_id, action, entity_type, entity_id, old_data, new_data)
  values(
    p_user_id,
    'delete',
    'expense',
    p_expense_id,
    to_jsonb(expense_row),
    jsonb_build_object('is_deleted', true, 'reason', trim(p_reason))
  );

  return p_expense_id;
end $$;

revoke all on function public.set_stock_balance_v1(uuid,numeric,text,uuid,text) from public;
revoke all on function public.update_sale_v1(uuid,uuid,jsonb,text,numeric,text,text,text,text,text,numeric,numeric,timestamptz,text,uuid,text) from public;
revoke all on function public.delete_sale_v1(uuid,text,uuid,text) from public;
revoke all on function public.delete_expense_v1(uuid,text,uuid) from public;

grant execute on function public.set_stock_balance_v1(uuid,numeric,text,uuid,text) to service_role;
grant execute on function public.update_sale_v1(uuid,uuid,jsonb,text,numeric,text,text,text,text,text,numeric,numeric,timestamptz,text,uuid,text) to service_role;
grant execute on function public.delete_sale_v1(uuid,text,uuid,text) to service_role;
grant execute on function public.delete_expense_v1(uuid,text,uuid) to service_role;
