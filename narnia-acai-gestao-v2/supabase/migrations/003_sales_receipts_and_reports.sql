-- Customer and fulfilment details used by professional receipts.
alter table sales add column if not exists customer_name text;
alter table sales add column if not exists fulfillment_type text not null default 'pickup'
  check (fulfillment_type in ('pickup','delivery'));
alter table sales add column if not exists delivery_address text;

create index if not exists sales_fulfillment_type_idx on sales(fulfillment_type);
