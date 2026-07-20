create extension if not exists pgcrypto;

create type app_role as enum ('admin','operator');
create type sale_status as enum ('completed','cancelled');
create type expense_status as enum ('active','cancelled');
create type alert_status as enum ('open','resolved');

create table app_users(
 id uuid primary key default gen_random_uuid(), display_name text not null,
 normalized_name text not null unique, role app_role not null default 'operator',
 is_active boolean not null default true, pin_hash text, last_login_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 created_by uuid references app_users(id)
);
create table app_sessions(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references app_users(id),
 token_hash text not null unique, expires_at timestamptz not null, created_at timestamptz not null default now(),
 last_seen_at timestamptz default now(), user_agent text, ip_address inet, revoked_at timestamptz
);
create table stock_locations(
 id uuid primary key default gen_random_uuid(), name text not null unique, description text, address text,
 is_active boolean not null default true, created_by uuid references app_users(id), created_at timestamptz default now(), updated_at timestamptz default now()
);
create table products(
 id uuid primary key default gen_random_uuid(), name text not null, flavor text, category text, size_label text,
 unit text not null default 'unit', internal_code text unique default ('PRD-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8))),
 current_cost numeric(14,2) not null check(current_cost>=0), sale_price numeric(14,2) not null check(sale_price>=0),
 default_min_stock numeric(14,3) not null default 0 check(default_min_stock>=0), image_url text, is_active boolean not null default true,
 created_by uuid references app_users(id), created_at timestamptz default now(), updated_at timestamptz default now()
);
create table stock_levels(
 id uuid primary key default gen_random_uuid(), stock_location_id uuid not null references stock_locations(id),
 product_id uuid not null references products(id), quantity numeric(14,3) not null default 0 check(quantity>=0),
 min_quantity numeric(14,3), updated_at timestamptz default now(), unique(stock_location_id,product_id)
);
create table sales(
 id uuid primary key default gen_random_uuid(), stock_location_id uuid not null references stock_locations(id),
 status sale_status not null default 'completed', gross_amount numeric(14,2) not null, discount_amount numeric(14,2) not null default 0,
 net_amount numeric(14,2) not null, payment_method text not null, notes text, sold_at timestamptz not null default now(),
 created_by uuid not null references app_users(id), created_at timestamptz default now(), updated_at timestamptz default now(),
 cancelled_at timestamptz, cancelled_by uuid references app_users(id), cancellation_reason text, idempotency_key text unique
);
create table sale_items(
 id uuid primary key default gen_random_uuid(), sale_id uuid not null references sales(id), product_id uuid not null references products(id),
 quantity numeric(14,3) not null check(quantity>0), unit_price numeric(14,2) not null check(unit_price>=0),
 unit_cost_snapshot numeric(14,2) not null check(unit_cost_snapshot>=0), subtotal numeric(14,2) not null,
 total_cost numeric(14,2) not null, gross_profit numeric(14,2) not null, created_at timestamptz default now()
);
create table stock_movements(
 id uuid primary key default gen_random_uuid(), stock_location_id uuid not null references stock_locations(id),
 product_id uuid not null references products(id), movement_type text not null, quantity numeric(14,3) not null,
 quantity_before numeric(14,3) not null, quantity_after numeric(14,3) not null, unit_cost numeric(14,2),
 description text, reference_type text, reference_id uuid, transfer_group_id uuid, created_by uuid not null references app_users(id), created_at timestamptz default now()
);
create table expenses(
 id uuid primary key default gen_random_uuid(), stock_location_id uuid references stock_locations(id), description text not null,
 category text not null default 'Outros', amount numeric(14,2) not null check(amount>0), payment_method text, expense_date timestamptz not null default now(),
 notes text, receipt_url text, status expense_status not null default 'active', created_by uuid not null references app_users(id),
 created_at timestamptz default now(), updated_at timestamptz default now(), cancelled_at timestamptz,
 cancelled_by uuid references app_users(id), cancellation_reason text
);
create table low_stock_alerts(
 id uuid primary key default gen_random_uuid(), stock_location_id uuid not null references stock_locations(id), product_id uuid not null references products(id),
 current_quantity numeric(14,3) not null, min_quantity numeric(14,3) not null, status alert_status not null default 'open',
 opened_at timestamptz default now(), resolved_at timestamptz, updated_at timestamptz default now()
);
create unique index one_open_alert on low_stock_alerts(stock_location_id,product_id) where status='open';
create table audit_logs(
 id uuid primary key default gen_random_uuid(), user_id uuid references app_users(id), action text not null, entity_type text not null,
 entity_id uuid, old_data jsonb, new_data jsonb, ip_address inet, user_agent text, created_at timestamptz default now()
);
create table app_settings(id uuid primary key default gen_random_uuid(),setting_key text unique not null,setting_value jsonb not null,updated_by uuid references app_users(id),updated_at timestamptz default now());

create index sales_sold_at_idx on sales(sold_at); create index expenses_date_idx on expenses(expense_date);
create index movements_created_idx on stock_movements(created_at); create index stock_product_idx on stock_levels(product_id);
create index alerts_status_idx on low_stock_alerts(status); create index sessions_hash_idx on app_sessions(token_hash);

create or replace function sync_alert(p_location uuid,p_product uuid) returns void language plpgsql as $$
declare q numeric; m numeric;
begin
 select sl.quantity,coalesce(sl.min_quantity,p.default_min_stock) into q,m from stock_levels sl join products p on p.id=sl.product_id where sl.stock_location_id=p_location and sl.product_id=p_product;
 if q<=m then
   insert into low_stock_alerts(stock_location_id,product_id,current_quantity,min_quantity,status)
   values(p_location,p_product,q,m,'open')
   on conflict (stock_location_id,product_id) where status='open'
   do update set current_quantity=excluded.current_quantity,min_quantity=excluded.min_quantity,updated_at=now();
 else
   update low_stock_alerts set status='resolved',resolved_at=now(),updated_at=now() where stock_location_id=p_location and product_id=p_product and status='open';
 end if;
end $$;

create or replace function stock_entry(p_location_id uuid,p_product_id uuid,p_quantity numeric,p_description text,p_user_id uuid)
returns uuid language plpgsql security definer as $$
declare lvl stock_levels%rowtype; mid uuid;
begin
 if p_quantity<=0 then raise exception 'Quantidade inválida'; end if;
 insert into stock_levels(stock_location_id,product_id,quantity) values(p_location_id,p_product_id,0) on conflict do nothing;
 select * into lvl from stock_levels where stock_location_id=p_location_id and product_id=p_product_id for update;
 update stock_levels set quantity=quantity+p_quantity,updated_at=now() where id=lvl.id;
 insert into stock_movements(stock_location_id,product_id,movement_type,quantity,quantity_before,quantity_after,description,created_by)
 values(p_location_id,p_product_id,'entry',p_quantity,lvl.quantity,lvl.quantity+p_quantity,p_description,p_user_id) returning id into mid;
 perform sync_alert(p_location_id,p_product_id);
 insert into audit_logs(user_id,action,entity_type,entity_id,new_data) values(p_user_id,'stock_entry','stock_movement',mid,jsonb_build_object('quantity',p_quantity));
 return mid;
end $$;

create or replace function register_sale(p_location_id uuid,p_items jsonb,p_payment_method text,p_discount numeric,p_notes text,p_user_id uuid,p_idempotency_key text)
returns uuid language plpgsql security definer as $$
declare sid uuid; item jsonb; lvl stock_levels%rowtype; prod products%rowtype; gross numeric:=0; sub numeric; qty numeric; price numeric;
begin
 if p_idempotency_key is not null then select id into sid from sales where idempotency_key=p_idempotency_key; if sid is not null then return sid; end if; end if;
 if not exists(select 1 from stock_locations where id=p_location_id and is_active) then raise exception 'Estoque inativo'; end if;
 for item in select * from jsonb_array_elements(p_items) loop
   qty:=(item->>'quantity')::numeric; price:=(item->>'unit_price')::numeric;
   if qty<=0 or price<0 then raise exception 'Item inválido'; end if;
   select * into prod from products where id=(item->>'product_id')::uuid and is_active;
   if not found then raise exception 'Produto inativo'; end if;
   insert into stock_levels(stock_location_id,product_id,quantity) values(p_location_id,prod.id,0) on conflict do nothing;
   select * into lvl from stock_levels where stock_location_id=p_location_id and product_id=prod.id for update;
   if lvl.quantity<qty then raise exception 'Estoque insuficiente para %',prod.name; end if;
   gross:=gross+(qty*price);
 end loop;
 if p_discount<0 or p_discount>gross then raise exception 'Desconto inválido'; end if;
 insert into sales(stock_location_id,gross_amount,discount_amount,net_amount,payment_method,notes,created_by,idempotency_key)
 values(p_location_id,gross,p_discount,gross-p_discount,p_payment_method,p_notes,p_user_id,p_idempotency_key) returning id into sid;
 for item in select * from jsonb_array_elements(p_items) loop
   qty:=(item->>'quantity')::numeric; price:=(item->>'unit_price')::numeric;
   select * into prod from products where id=(item->>'product_id')::uuid;
   select * into lvl from stock_levels where stock_location_id=p_location_id and product_id=prod.id for update;
   sub:=qty*price;
   insert into sale_items(sale_id,product_id,quantity,unit_price,unit_cost_snapshot,subtotal,total_cost,gross_profit)
   values(sid,prod.id,qty,price,prod.current_cost,sub,qty*prod.current_cost,sub-(qty*prod.current_cost));
   update stock_levels set quantity=quantity-qty,updated_at=now() where id=lvl.id;
   insert into stock_movements(stock_location_id,product_id,movement_type,quantity,quantity_before,quantity_after,reference_type,reference_id,created_by)
   values(p_location_id,prod.id,'sale',-qty,lvl.quantity,lvl.quantity-qty,'sale',sid,p_user_id);
   perform sync_alert(p_location_id,prod.id);
 end loop;
 insert into audit_logs(user_id,action,entity_type,entity_id,new_data) values(p_user_id,'create','sale',sid,jsonb_build_object('net_amount',gross-p_discount));
 return sid;
end $$;

create or replace function dashboard_summary() returns jsonb language sql security definer as $$
with s as (
 select coalesce(sum(net_amount),0) revenue from sales where status='completed' and sold_at>=date_trunc('day',now() at time zone 'America/Fortaleza') at time zone 'America/Fortaleza'
), c as (
 select coalesce(sum(si.total_cost),0) cost from sale_items si join sales s on s.id=si.sale_id where s.status='completed' and s.sold_at>=date_trunc('day',now() at time zone 'America/Fortaleza') at time zone 'America/Fortaleza'
), e as (
 select coalesce(sum(amount),0) expenses from expenses where status='active' and expense_date>=date_trunc('day',now() at time zone 'America/Fortaleza') at time zone 'America/Fortaleza'
)
select jsonb_build_object('revenue',s.revenue,'expenses',e.expenses,'cost',c.cost,'profit',s.revenue-c.cost-e.expenses,
 'stock_quantity',(select coalesce(sum(quantity),0) from stock_levels),
 'low_stock',(select count(*) from low_stock_alerts where status='open')) from s,c,e $$;

alter table app_users enable row level security; alter table app_sessions enable row level security; alter table stock_locations enable row level security;
alter table products enable row level security; alter table stock_levels enable row level security; alter table stock_movements enable row level security;
alter table sales enable row level security; alter table sale_items enable row level security; alter table expenses enable row level security;
alter table low_stock_alerts enable row level security; alter table audit_logs enable row level security; alter table app_settings enable row level security;
-- Sem políticas públicas: o app acessa exclusivamente pelo servidor com service role.
