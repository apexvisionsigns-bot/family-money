-- UPDATE for an EXISTING database: adds transfers + loans.
-- Supabase > SQL Editor > New query > paste all > Run (run it once)

-- 1. TRANSFERS (money moved between your own bank accounts) -----------
create table public.transfers (
  id uuid primary key default gen_random_uuid(),
  from_account uuid not null references public.accounts(id) on delete restrict,
  to_account uuid not null references public.accounts(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  note text,
  tx_date date not null default current_date,
  created_by uuid default auth.uid(),
  created_at timestamptz default now(),
  check (from_account <> to_account)
);
create index on public.transfers (tx_date);

alter table public.transfers enable row level security;
create policy "transfers read" on public.transfers for select
  using (public.my_role() in ('admin','member','viewer'));
create policy "transfers write" on public.transfers for insert
  with check (public.my_role() in ('admin','member'));
create policy "transfers edit" on public.transfers for update
  using (public.my_role() in ('admin','member'));
create policy "transfers delete" on public.transfers for delete
  using (public.my_role() = 'admin');

-- balances now include transfers (same columns, new maths)
create or replace view public.account_balances with (security_invoker = true) as
select a.id, a.name, a.opening_balance,
  a.opening_balance
  + coalesce((select sum(case when t.kind = 'income' then t.amount else -t.amount end)
              from public.transactions t where t.account_id = a.id), 0)
  + coalesce((select sum(x.amount) from public.transfers x where x.to_account = a.id), 0)
  - coalesce((select sum(x.amount) from public.transfers x where x.from_account = a.id), 0)
  as balance
from public.accounts a;

-- 2. LOANS (things you have to pay back, with due dates) --------------
create table public.loans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  lender text,
  total_amount numeric(14,2) not null check (total_amount > 0),
  paid_amount numeric(14,2) not null default 0,
  installment numeric(14,2) not null check (installment > 0),
  next_due date not null,
  created_by uuid default auth.uid(),
  created_at timestamptz default now()
);

alter table public.loans enable row level security;
create policy "loans all" on public.loans for all
  using (public.my_role() in ('admin','member'))
  with check (public.my_role() in ('admin','member'));
