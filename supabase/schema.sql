-- ============================================================================
-- AurumLedger: Gold & Customer Ledger Management Schema for Supabase
-- Run this complete script in your Supabase Dashboard -> SQL Editor.
-- Safe to re-run on an existing database: adds new columns if missing.
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Customers Table
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(trim(full_name)) > 0),
  nic_number text not null unique check (char_length(trim(nic_number)) > 0),
  nic_normalized text not null unique check (char_length(trim(nic_normalized)) > 0),
  phone text not null check (char_length(trim(phone)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Transactions Table
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  transaction_type text not null check (transaction_type in ('gold_given', 'gold_received')),
  item_name text not null default '',
  weight_grams numeric(12, 4) not null default 0 check (weight_grams >= 0),
  weight_tola numeric(12, 4) not null default 0 check (weight_tola >= 0),
  purity text not null default '22K' check (char_length(trim(purity)) > 0),
  amount_rs numeric(14, 2) not null default 0 check (amount_rs >= 0),
  interest_rate numeric(6, 2) not null default 0 check (interest_rate >= 0),
  transaction_date date not null default current_date,
  notes text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Safe migration if transactions table was created earlier without item_name / amount_rs / interest_rate
alter table public.transactions add column if not exists item_name text not null default '';
alter table public.transactions add column if not exists amount_rs numeric(14, 2) not null default 0;
alter table public.transactions add column if not exists interest_rate numeric(6, 2) not null default 0;
alter table public.transactions drop constraint if exists transactions_weight_grams_check;
alter table public.transactions add constraint transactions_weight_grams_check check (weight_grams >= 0);
alter table public.transactions drop constraint if exists transactions_weight_tola_check;
alter table public.transactions add constraint transactions_weight_tola_check check (weight_tola >= 0);

-- 3. Performance Indexes for Fast CNIC / NIC Search & Chronological Ledger
create index if not exists idx_customers_nic_normalized
  on public.customers (nic_normalized);

create index if not exists idx_transactions_customer_id
  on public.transactions (customer_id);

create index if not exists idx_transactions_date
  on public.transactions (transaction_date desc, created_at desc);

-- 4. Automatic updated_at Trigger
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_customers_updated_at on public.customers;
create trigger set_customers_updated_at
  before update on public.customers
  for each row
  execute function public.handle_updated_at();

drop trigger if exists set_transactions_updated_at on public.transactions;
create trigger set_transactions_updated_at
  before update on public.transactions
  for each row
  execute function public.handle_updated_at();

-- 5. Strict Row Level Security (RLS)
-- Only authenticated admin users signed in via Supabase Auth can access data.
alter table public.customers enable row level security;
alter table public.transactions enable row level security;

revoke all on public.customers from anon;
revoke all on public.transactions from anon;

grant select, insert, update, delete on public.customers to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;

drop policy if exists "Authenticated admins can read customers" on public.customers;
drop policy if exists "Authenticated admins can insert customers" on public.customers;
drop policy if exists "Authenticated admins can update customers" on public.customers;
drop policy if exists "Authenticated admins can delete customers" on public.customers;

drop policy if exists "Authenticated admins can read transactions" on public.transactions;
drop policy if exists "Authenticated admins can insert transactions" on public.transactions;
drop policy if exists "Authenticated admins can update transactions" on public.transactions;
drop policy if exists "Authenticated admins can delete transactions" on public.transactions;

create policy "Authenticated admins can read customers"
  on public.customers for select
  to authenticated
  using (auth.uid() is not null);

create policy "Authenticated admins can insert customers"
  on public.customers for insert
  to authenticated
  with check (auth.uid() is not null);

create policy "Authenticated admins can update customers"
  on public.customers for update
  to authenticated
  using (auth.uid() is not null)
  with check (auth.uid() is not null);

create policy "Authenticated admins can delete customers"
  on public.customers for delete
  to authenticated
  using (auth.uid() is not null);

create policy "Authenticated admins can read transactions"
  on public.transactions for select
  to authenticated
  using (auth.uid() is not null);

create policy "Authenticated admins can insert transactions"
  on public.transactions for insert
  to authenticated
  with check (auth.uid() is not null);

create policy "Authenticated admins can update transactions"
  on public.transactions for update
  to authenticated
  using (auth.uid() is not null)
  with check (auth.uid() is not null);

create policy "Authenticated admins can delete transactions"
  on public.transactions for delete
  to authenticated
  using (auth.uid() is not null);
