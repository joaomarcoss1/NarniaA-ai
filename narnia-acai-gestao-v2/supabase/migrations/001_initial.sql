create extension if not exists pgcrypto;

-- ENUMS --------------------------------------------------------

do $$
begin
    create type app_role as enum ('admin','operator');
exception
    when duplicate_object then null;
end $$;

do $$
begin
    create type sale_status as enum ('completed','cancelled');
exception
    when duplicate_object then null;
end $$;

do $$
begin
    create type expense_status as enum ('active','cancelled');
exception
    when duplicate_object then null;
end $$;

do $$
begin
    create type alert_status as enum ('open','resolved');
exception
    when duplicate_object then null;
end $$;

-- TABELAS ------------------------------------------------------

create table if not exists app_users(
 id uuid primary key default gen_random_uuid(),
 display_name text not null,
 normalized_name text not null unique,
 role app_role not null default 'operator',
 is_active boolean not null default true,
 pin_hash text,
 last_login_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 created_by uuid references app_users(id)
);

create table if not exists app_sessions(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references app_users(id),
 token_hash text not null unique,
 expires_at timestamptz not null,
 created_at timestamptz not null default now(),
 last_seen_at timestamptz default now(),
 user_agent text,
 ip_address inet,
 revoked_at timestamptz
);

create table if not exists stock_locations(
 id uuid primary key default gen_random_uuid(),
 name text not null unique,
 description text,
 address text,
 is_active boolean not null default true,
 created_by uuid references app_users(id),
 created_at timestamptz default now(),
 updated_at timestamptz default now()
);

create table if not exists products(
 id uuid primary key default gen_random_uuid(),
 name text not null,
 flavor text,
 category text,
 size_label text,
 unit text not null default 'unit',
 internal_code text unique default ('PRD-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8))),
 current_cost numeric(14,2) not null check(current_cost>=0),
 sale_price numeric(14,2) not null check(sale_price>=0),
 default_min_stock numeric(14,3) not null default 0 check(default_min_stock>=0),
 image_url text,
 is_active boolean not null default true,
 created_by uuid references app_users(id),
 created_at timestamptz default now(),
 updated_at timestamptz default now()
);

create table if not exists stock_levels(
 id uuid primary key default gen_random_uuid(),
 stock_location_id uuid not null references stock_locations(id),
 product_id uuid not null references products(id),
 quantity numeric(14,3) not null default 0 check(quantity>=0),
 min_quantity numeric(14,3),
 updated_at timestamptz default now(),
 unique(stock_location_id,product_id)
);

create table if not exists sales(
 id uuid primary key default gen_random_uuid(),
 stock_location_id uuid not null references stock_locations(id),
 status sale_status not null default 'completed',
 gross_amount numeric(14,2) not null,
 discount_amount numeric(14,2) not null default 0,
 net_amount numeric(14,2) not null,
 payment_method text not null,
 notes text,
 sold_at timestamptz not null default now(),
 created_by uuid not null references app_users(id),
 created_at timestamptz default now(),
 updated_at timestamptz default now(),
 cancelled_at timestamptz,
 cancelled_by uuid references app_users(id),
 cancellation_reason text,
 idempotency_key text unique
);

create table if not exists sale_items(
 id uuid primary key default gen_random_uuid(),
 sale_id uuid not null references sales(id),
 product_id uuid not null references products(id),
 quantity numeric(14,3) not null check(quantity>0),
 unit_price numeric(14,2) not null check(unit_price>=0),
 unit_cost_snapshot numeric(14,2) not null check(unit_cost_snapshot>=0),
 subtotal numeric(14,2) not null,
 total_cost numeric(14,2) not null,
 gross_profit numeric(14,2) not null,
 created_at timestamptz default now()
);

create table if not exists stock_movements(
 id uuid primary key default gen_random_uuid(),
 stock_location_id uuid not null references stock_locations(id),
 product_id uuid not null references products(id),
 movement_type text not null,
 quantity numeric(14,3) not null,
 quantity_before numeric(14,3) not null,
 quantity_after numeric(14,3) not null,
 unit_cost numeric(14,2),
 description text,
 reference_type text,
 reference_id uuid,
 transfer_group_id uuid,
 created_by uuid not null references app_users(id),
 created_at timestamptz default now()
);

create table if not exists expenses(
 id uuid primary key default gen_random_uuid(),
 stock_location_id uuid references stock_locations(id),
 description text not null,
 category text not null default 'Outros',
 amount numeric(14,2) not null check(amount>0),
 payment_method text,
 expense_date timestamptz not null default now(),
 notes text,
 receipt_url text,
 status expense_status not null default 'active',
 created_by uuid not null references app_users(id),
 created_at timestamptz default now(),
 updated_at timestamptz default now(),
 cancelled_at timestamptz,
 cancelled_by uuid references app_users(id),
 cancellation_reason text
);

create table if not exists low_stock_alerts(
 id uuid primary key default gen_random_uuid(),
 stock_location_id uuid not null references stock_locations(id),
 product_id uuid not null references products(id),
 current_quantity numeric(14,3) not null,
 min_quantity numeric(14,3) not null,
 status alert_status not null default 'open',
 opened_at timestamptz default now(),
 resolved_at timestamptz,
 updated_at timestamptz default now()
);

create table if not exists audit_logs(
 id uuid primary key default gen_random_uuid(),
 user_id uuid references app_users(id),
 action text not null,
 entity_type text not null,
 entity_id uuid,
 old_data jsonb,
 new_data jsonb,
 ip_address inet,
 user_agent text,
 created_at timestamptz default now()
);

create table if not exists app_settings(
 id uuid primary key default gen_random_uuid(),
 setting_key text unique not null,
 setting_value jsonb not null,
 updated_by uuid references app_users(id),
 updated_at timestamptz default now()
);

-- ÍNDICES ------------------------------------------------------

create unique index if not exists one_open_alert
on low_stock_alerts(stock_location_id,product_id)
where status='open';

create index if not exists sales_sold_at_idx
on sales(sold_at);

create index if not exists expenses_date_idx
on expenses(expense_date);

create index if not exists movements_created_idx
on stock_movements(created_at);

create index if not exists stock_product_idx
on stock_levels(product_id);

create index if not exists alerts_status_idx
on low_stock_alerts(status);

create index if not exists sessions_hash_idx
on app_sessions(token_hash);