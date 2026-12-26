create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  username text not null unique check (username ~ '^[a-z0-9._-]{3,30}$'),
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles add column if not exists email text;
update public.profiles p set email = u.email
  from auth.users u where p.id = u.id and p.email is null and u.email is not null;
create unique index if not exists profiles_username_ci on public.profiles (lower(username));
create unique index if not exists profiles_email_ci on public.profiles (lower(email)) where email is not null;

create table if not exists public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  balance bigint not null default 0 check (balance >= 0),
  color text not null default '#116B4B',
  icon text not null default 'cash' check (icon in ('cash', 'bank', 'savings')),
  created_at timestamptz not null default now()
);
create index if not exists wallets_user_id_idx on public.wallets(user_id);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  type text not null check (type in ('income', 'expense')),
  custom boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, name, type)
);
create index if not exists categories_user_id_idx on public.categories(user_id);

create table if not exists public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  person text not null check (length(trim(person)) between 1 and 120),
  amount bigint not null check (amount > 0),
  remaining bigint not null check (remaining >= 0 and remaining <= amount),
  type text not null check (type in ('borrowed', 'lent')),
  wallet_id uuid not null references public.wallets(id) on delete restrict,
  date timestamptz not null default now(),
  due_date timestamptz,
  description text,
  status text not null default 'active' check (status in ('active', 'completed')),
  created_at timestamptz not null default now()
);
create index if not exists debts_user_id_idx on public.debts(user_id);

create table if not exists public.debt_repayments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  debt_id uuid not null references public.debts(id) on delete cascade,
  amount bigint not null check (amount > 0),
  date timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists debt_repayments_user_id_idx on public.debt_repayments(user_id);
create index if not exists debt_repayments_debt_id_idx on public.debt_repayments(debt_id);

create table if not exists public.recurring_incomes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  amount bigint not null check (amount > 0),
  wallet_id uuid not null references public.wallets(id) on delete restrict,
  category text not null,
  recurrence text not null check (recurrence in ('daily', 'weekly', 'monthly')),
  next_date timestamptz not null,
  last_processed timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists recurring_incomes_due_idx on public.recurring_incomes(user_id, active, next_date);

create table if not exists public.recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  amount bigint not null check (amount > 0),
  category text not null,
  recurrence text not null check (recurrence in ('daily', 'weekly', 'monthly')),
  next_date timestamptz not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists recurring_expenses_user_id_idx on public.recurring_expenses(user_id);

create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  month text not null check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  amount bigint not null check (amount >= 0),
  threshold_80 boolean not null default true,
  threshold_100 boolean not null default true,
  threshold_over boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, month)
);
create index if not exists budgets_user_id_idx on public.budgets(user_id);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 150),
  message text not null default '',
  type text not null check (type in ('budget', 'wallet', 'reminder', 'debt')),
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_id_idx on public.notifications(user_id, created_at desc);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  wallet_id uuid not null references public.wallets(id) on delete restrict,
  amount bigint not null check (amount > 0),
  type text not null check (type in ('income', 'expense')),
  category text not null,
  custom_category text,
  description text,
  date timestamptz not null default now(),
  transfer_pair_id uuid,
  debt_id uuid references public.debts(id) on delete cascade,
  debt_action text check (debt_action is null or debt_action in ('created', 'repaid')),
  recurring_income_id uuid references public.recurring_incomes(id) on delete set null,
  recurrence_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists transactions_user_date_idx on public.transactions(user_id, date desc);
create index if not exists transactions_wallet_id_idx on public.transactions(wallet_id);
create unique index if not exists transactions_recurring_occurrence_unique
  on public.transactions(recurring_income_id, recurrence_at)
  where recurring_income_id is not null and recurrence_at is not null;

create table if not exists public.username_login_limits (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null default now(),
  attempts integer not null default 0
);
create index if not exists username_login_limits_window_idx on public.username_login_limits(window_started_at);
alter table public.username_login_limits enable row level security;
revoke all on public.username_login_limits from public, anon, authenticated;

create or replace function public.consume_username_login_limit(p_key_hash text, p_reset boolean default false)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_attempts integer;
begin
  if p_key_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid rate-limit key.'; end if;
  delete from public.username_login_limits
    where window_started_at < now() - interval '1 day';
  if p_reset then
    delete from public.username_login_limits where key_hash = p_key_hash;
    return true;
  end if;
  insert into public.username_login_limits (key_hash, window_started_at, attempts)
  values (p_key_hash, now(), 1)
  on conflict (key_hash) do update set
    window_started_at = case
      when now() - public.username_login_limits.window_started_at >= interval '10 minutes' then now()
      else public.username_login_limits.window_started_at
    end,
    attempts = case
      when now() - public.username_login_limits.window_started_at >= interval '10 minutes' then 1
      else public.username_login_limits.attempts + 1
    end
  returning attempts into v_attempts;
  return v_attempts <= 10;
end;
$$;

do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'wallets', 'categories', 'transactions', 'debts', 'debt_repayments',
    'recurring_incomes', 'recurring_expenses', 'budgets', 'notifications'
  ]
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    exception
      when duplicate_object then null;
    end;
  end loop;
end;
$$;

alter table public.profiles enable row level security;
alter table public.wallets enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.debts enable row level security;
alter table public.debt_repayments enable row level security;
alter table public.recurring_incomes enable row level security;
alter table public.recurring_expenses enable row level security;
alter table public.budgets enable row level security;
alter table public.notifications enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select to authenticated using (id = auth.uid());
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "wallets_select_own" on public.wallets;
create policy "wallets_select_own" on public.wallets for select to authenticated using (user_id = auth.uid());
drop policy if exists "wallets_insert_zero_balance_own" on public.wallets;
create policy "wallets_insert_zero_balance_own" on public.wallets for insert to authenticated with check (user_id = auth.uid() and balance = 0);
drop policy if exists "wallets_update_own" on public.wallets;
create policy "wallets_update_own" on public.wallets for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "wallets_delete_own" on public.wallets;
create policy "wallets_delete_own" on public.wallets for delete to authenticated using (user_id = auth.uid());

drop policy if exists "categories_select_own" on public.categories;
create policy "categories_select_own" on public.categories for select to authenticated using (user_id = auth.uid());
drop policy if exists "categories_insert_custom_own" on public.categories;
create policy "categories_insert_custom_own" on public.categories for insert to authenticated with check (user_id = auth.uid() and custom);
drop policy if exists "categories_delete_custom_own" on public.categories;
create policy "categories_delete_custom_own" on public.categories for delete to authenticated using (user_id = auth.uid() and custom);

drop policy if exists "transactions_select_own" on public.transactions;
create policy "transactions_select_own" on public.transactions for select to authenticated using (user_id = auth.uid());
drop policy if exists "debts_select_own" on public.debts;
create policy "debts_select_own" on public.debts for select to authenticated using (user_id = auth.uid());
drop policy if exists "debt_repayments_select_own" on public.debt_repayments;
create policy "debt_repayments_select_own" on public.debt_repayments for select to authenticated using (user_id = auth.uid());

drop policy if exists "recurring_incomes_all_own" on public.recurring_incomes;
create policy "recurring_incomes_all_own" on public.recurring_incomes for all to authenticated
  using (
    user_id = auth.uid()
    and exists (
      select 1 from public.wallets w
      where w.id = recurring_incomes.wallet_id and w.user_id = auth.uid()
    )
  )
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.wallets w
      where w.id = recurring_incomes.wallet_id and w.user_id = auth.uid()
    )
  );
drop policy if exists "recurring_expenses_all_own" on public.recurring_expenses;
create policy "recurring_expenses_all_own" on public.recurring_expenses for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "budgets_all_own" on public.budgets;
create policy "budgets_all_own" on public.budgets for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "notifications_all_own" on public.notifications;
create policy "notifications_all_own" on public.notifications for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.profiles, public.wallets, public.categories, public.transactions, public.debts,
  public.debt_repayments, public.recurring_incomes, public.recurring_expenses, public.budgets,
  public.notifications from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, updated_at) on public.profiles to authenticated;
grant select, insert, delete on public.wallets to authenticated;
grant update (name, color, icon) on public.wallets to authenticated;
grant select, insert, delete on public.categories to authenticated;
grant select on public.transactions, public.debts, public.debt_repayments to authenticated;
grant select, insert, update, delete on public.recurring_incomes, public.recurring_expenses,
  public.budgets, public.notifications to authenticated;

create or replace function public.handle_new_ehamyon_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_username text := lower(trim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  v_full_name text := trim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
begin
  if new.email is null then
    raise exception 'An email address is required to create an eHamyon account.';
  end if;
  if v_username = '' then
    v_username := 'user_' || substr(replace(new.id::text, '-', ''), 1, 20);
  end if;
  if v_username !~ '^[a-z0-9._-]{3,30}$' then
    raise exception 'Username must be 3-30 lowercase Latin letters, digits, dot, underscore or hyphen.';
  end if;

  insert into public.profiles (id, full_name, username, email)
  values (new.id, coalesce(nullif(v_full_name, ''), v_username), v_username, lower(new.email));

  insert into public.wallets (user_id, name, balance, color, icon)
  values
    (new.id, 'Naqd pul', 0, '#116B4B', 'cash'),
    (new.id, 'Bank karta', 0, '#4F7893', 'bank'),
    (new.id, 'Jamg‘arma', 0, '#C39B49', 'savings');

  insert into public.categories (user_id, name, type, custom)
  values
    (new.id, 'Food', 'expense', false),
    (new.id, 'Transport', 'expense', false),
    (new.id, 'Education', 'expense', false),
    (new.id, 'Shopping', 'expense', false),
    (new.id, 'Health', 'expense', false),
    (new.id, 'Housing', 'expense', false),
    (new.id, 'Entertainment', 'expense', false),
    (new.id, 'Salary', 'income', false),
    (new.id, 'Gifts', 'income', false),
    (new.id, 'Other', 'expense', false);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_ehamyon on auth.users;
create trigger on_auth_user_created_ehamyon
  after insert on auth.users
  for each row execute function public.handle_new_ehamyon_user();

create or replace function public.create_wallet(p_name text, p_balance bigint, p_color text, p_icon text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required.'; end if;
  if p_balance < 0 then raise exception 'Wallet balance cannot be negative.'; end if;
  if p_icon not in ('cash', 'bank', 'savings') then raise exception 'Invalid wallet icon.'; end if;
  insert into public.wallets (user_id, name, balance, color, icon)
  values (v_user_id, trim(p_name), p_balance, p_color, p_icon)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.save_finance_transaction(
  p_id uuid, p_wallet_id uuid, p_amount bigint, p_type text, p_category text,
  p_custom_category text, p_date timestamptz, p_description text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_old public.transactions%rowtype;
  v_balance bigint;
begin
  if v_user_id is null then raise exception 'Authentication required.'; end if;
  if p_amount <= 0 or p_type not in ('income', 'expense') then raise exception 'Invalid transaction.'; end if;

  select * into v_old from public.transactions where id = p_id and user_id = v_user_id for update;
  if found then
    if v_old.transfer_pair_id is not null or v_old.debt_id is not null then
      raise exception 'Transfer and debt transactions must be changed from their own feature.';
    end if;
    update public.wallets
      set balance = balance + case when v_old.type = 'income' then -v_old.amount else v_old.amount end
      where id = v_old.wallet_id and user_id = v_user_id;
  elsif exists (select 1 from public.transactions where id = p_id) then
    raise exception 'Transaction id is already in use.';
  end if;

  select balance into v_balance from public.wallets
    where id = p_wallet_id and user_id = v_user_id for update;
  if not found then raise exception 'Wallet not found.'; end if;
  if p_type = 'expense' and v_balance < p_amount then raise exception 'Insufficient wallet balance.'; end if;
  update public.wallets set balance = v_balance + case when p_type = 'income' then p_amount else -p_amount end
    where id = p_wallet_id and user_id = v_user_id;

  if v_old.id is not null then
    update public.transactions set wallet_id = p_wallet_id, amount = p_amount, type = p_type,
      category = p_category, custom_category = p_custom_category, date = p_date, description = p_description
      where id = p_id and user_id = v_user_id;
  else
    insert into public.transactions (id, user_id, wallet_id, amount, type, category, custom_category, date, description)
    values (p_id, v_user_id, p_wallet_id, p_amount, p_type, p_category, p_custom_category, p_date, p_description);
  end if;
end;
$$;

create or replace function public.delete_finance_transaction(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_tx public.transactions%rowtype;
  v_pair_tx public.transactions%rowtype;
begin
  if v_user_id is null then raise exception 'Authentication required.'; end if;
  select * into v_tx from public.transactions where id = p_id and user_id = v_user_id for update;
  if not found then raise exception 'Transaction not found.'; end if;
  if v_tx.debt_id is not null then raise exception 'Delete a debt from the debt manager.'; end if;

  if v_tx.transfer_pair_id is not null then
    for v_pair_tx in select * from public.transactions
      where transfer_pair_id = v_tx.transfer_pair_id and user_id = v_user_id for update
    loop
      update public.wallets set balance = balance + case when v_pair_tx.type = 'income' then -v_pair_tx.amount else v_pair_tx.amount end
        where id = v_pair_tx.wallet_id and user_id = v_user_id;
    end loop;
    delete from public.transactions where transfer_pair_id = v_tx.transfer_pair_id and user_id = v_user_id;
  else
    update public.wallets set balance = balance + case when v_tx.type = 'income' then -v_tx.amount else v_tx.amount end
      where id = v_tx.wallet_id and user_id = v_user_id;
    delete from public.transactions where id = p_id and user_id = v_user_id;
  end if;
end;
$$;

create or replace function public.transfer_between_wallets(p_source_wallet_id uuid, p_destination_wallet_id uuid, p_amount bigint)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_source_balance bigint;
  v_destination_balance bigint;
  v_pair_id uuid := gen_random_uuid();
  v_now timestamptz := now();
  v_source_name text;
  v_destination_name text;
begin
  if v_user_id is null then raise exception 'Authentication required.'; end if;
  if p_source_wallet_id = p_destination_wallet_id then raise exception 'Choose two different wallets.'; end if;
  if p_amount <= 0 then raise exception 'Amount must be greater than zero.'; end if;
  perform id from public.wallets where user_id = v_user_id
    and id in (p_source_wallet_id, p_destination_wallet_id) order by id for update;
  select balance, name into v_source_balance, v_source_name from public.wallets where id = p_source_wallet_id and user_id = v_user_id;
  select balance, name into v_destination_balance, v_destination_name from public.wallets where id = p_destination_wallet_id and user_id = v_user_id;
  if v_source_balance is null or v_destination_balance is null then raise exception 'Wallet not found.'; end if;
  if v_source_balance < p_amount then raise exception 'Insufficient wallet balance.'; end if;

  update public.wallets set balance = balance - p_amount where id = p_source_wallet_id and user_id = v_user_id;
  update public.wallets set balance = balance + p_amount where id = p_destination_wallet_id and user_id = v_user_id;
  insert into public.transactions (user_id, wallet_id, amount, type, category, description, date, transfer_pair_id)
  values
    (v_user_id, p_source_wallet_id, p_amount, 'expense', 'Transfer', 'To ' || v_destination_name, v_now, v_pair_id),
    (v_user_id, p_destination_wallet_id, p_amount, 'income', 'Transfer', 'From ' || v_source_name, v_now, v_pair_id);
  return v_pair_id;
end;
$$;

create or replace function public.create_finance_debt(
  p_person text, p_amount bigint, p_type text, p_wallet_id uuid,
  p_date timestamptz, p_due_date timestamptz, p_description text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_balance bigint;
  v_debt_id uuid := gen_random_uuid();
begin
  if v_user_id is null then raise exception 'Authentication required.'; end if;
  if p_amount <= 0 or p_type not in ('borrowed', 'lent') then raise exception 'Invalid debt.'; end if;
  select balance into v_balance from public.wallets where id = p_wallet_id and user_id = v_user_id for update;
  if not found then raise exception 'Wallet not found.'; end if;
  if p_type = 'lent' and v_balance < p_amount then raise exception 'Insufficient wallet balance.'; end if;
  update public.wallets set balance = balance + case when p_type = 'borrowed' then p_amount else -p_amount end
    where id = p_wallet_id and user_id = v_user_id;
  insert into public.debts (id, user_id, person, amount, remaining, type, wallet_id, date, due_date, description)
  values (v_debt_id, v_user_id, trim(p_person), p_amount, p_amount, p_type, p_wallet_id, p_date, p_due_date, p_description);
  insert into public.transactions (user_id, wallet_id, amount, type, category, description, date, debt_id, debt_action)
  values (v_user_id, p_wallet_id, p_amount, 'income', 'Debt', trim(p_person) || ' — ' || p_type, p_date, v_debt_id, 'created');
  return v_debt_id;
end;
$$;

create or replace function public.repay_finance_debt(p_debt_id uuid, p_amount bigint)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_debt public.debts%rowtype;
  v_balance bigint;
  v_remaining bigint;
  v_now timestamptz := now();
begin
  if v_user_id is null then raise exception 'Authentication required.'; end if;
  if p_amount <= 0 then raise exception 'Amount must be greater than zero.'; end if;
  select * into v_debt from public.debts where id = p_debt_id and user_id = v_user_id for update;
  if not found then raise exception 'Debt not found.'; end if;
  if p_amount > v_debt.remaining then raise exception 'Repayment exceeds remaining debt.'; end if;
  select balance into v_balance from public.wallets where id = v_debt.wallet_id and user_id = v_user_id for update;
  if v_debt.type = 'borrowed' and v_balance < p_amount then raise exception 'Insufficient wallet balance.'; end if;
  v_remaining := v_debt.remaining - p_amount;
  update public.wallets set balance = balance + case when v_debt.type = 'borrowed' then -p_amount else p_amount end
    where id = v_debt.wallet_id and user_id = v_user_id;
  update public.debts set remaining = v_remaining, status = case when v_remaining = 0 then 'completed' else 'active' end
    where id = p_debt_id and user_id = v_user_id;
  insert into public.debt_repayments (user_id, debt_id, amount, date)
  values (v_user_id, p_debt_id, p_amount, v_now);
  insert into public.transactions (user_id, wallet_id, amount, type, category, description, date, debt_id, debt_action)
  values (
    v_user_id, v_debt.wallet_id, p_amount,
    case when v_debt.type = 'borrowed' then 'expense' else 'income' end,
    'Debt', trim(v_debt.person) || ' — repayment', v_now, p_debt_id, 'repaid'
  );
end;
$$;

create or replace function public.delete_finance_debt(p_debt_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_debt public.debts%rowtype;
  v_repaid bigint;
begin
  if v_user_id is null then raise exception 'Authentication required.'; end if;
  select * into v_debt from public.debts where id = p_debt_id and user_id = v_user_id for update;
  if not found then raise exception 'Debt not found.'; end if;
  select coalesce(sum(amount), 0) into v_repaid from public.debt_repayments
    where debt_id = p_debt_id and user_id = v_user_id;
  update public.wallets
    set balance = balance + case when v_debt.type = 'borrowed' then -v_debt.amount + v_repaid else v_debt.amount - v_repaid end
    where id = v_debt.wallet_id and user_id = v_user_id;
  delete from public.debts where id = p_debt_id and user_id = v_user_id;
end;
$$;

create or replace function public.process_due_recurring_income()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_item public.recurring_incomes%rowtype;
  v_occurrence timestamptz;
  v_inserted integer;
begin
  if v_user_id is null then raise exception 'Authentication required.'; end if;
  for v_item in select * from public.recurring_incomes
    where user_id = v_user_id and active and next_date <= now()
    order by next_date for update
  loop
    v_occurrence := v_item.next_date;
    while v_occurrence <= now() loop
      insert into public.transactions (
        user_id, wallet_id, amount, type, category, description, date, recurring_income_id, recurrence_at
      ) values (
        v_user_id, v_item.wallet_id, v_item.amount, 'income', v_item.category,
        v_item.name, v_occurrence, v_item.id, v_occurrence
      ) on conflict (recurring_income_id, recurrence_at)
        where recurring_income_id is not null and recurrence_at is not null do nothing;
      get diagnostics v_inserted = row_count;
      if v_inserted = 1 then
        update public.wallets set balance = balance + v_item.amount
          where id = v_item.wallet_id and user_id = v_user_id;
        update public.recurring_incomes set last_processed = v_occurrence
          where id = v_item.id and user_id = v_user_id;
      end if;
      v_occurrence := case v_item.recurrence
        when 'daily' then v_occurrence + interval '1 day'
        when 'weekly' then v_occurrence + interval '1 week'
        else v_occurrence + interval '1 month'
      end;
    end loop;
    update public.recurring_incomes set next_date = v_occurrence
      where id = v_item.id and user_id = v_user_id;
  end loop;
end;
$$;

revoke all on function public.handle_new_ehamyon_user() from public, anon, authenticated;
revoke all on function public.consume_username_login_limit(text, boolean) from public, anon, authenticated;
revoke all on function public.create_wallet(text, bigint, text, text) from public, anon;
revoke all on function public.save_finance_transaction(uuid, uuid, bigint, text, text, text, timestamptz, text) from public, anon;
revoke all on function public.delete_finance_transaction(uuid) from public, anon;
revoke all on function public.transfer_between_wallets(uuid, uuid, bigint) from public, anon;
revoke all on function public.create_finance_debt(text, bigint, text, uuid, timestamptz, timestamptz, text) from public, anon;
revoke all on function public.repay_finance_debt(uuid, bigint) from public, anon;
revoke all on function public.delete_finance_debt(uuid) from public, anon;
revoke all on function public.process_due_recurring_income() from public, anon;
grant execute on function public.create_wallet(text, bigint, text, text) to authenticated;
grant execute on function public.consume_username_login_limit(text, boolean) to service_role;
grant execute on function public.save_finance_transaction(uuid, uuid, bigint, text, text, text, timestamptz, text) to authenticated;
grant execute on function public.delete_finance_transaction(uuid) to authenticated;
grant execute on function public.transfer_between_wallets(uuid, uuid, bigint) to authenticated;
grant execute on function public.create_finance_debt(text, bigint, text, uuid, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.repay_finance_debt(uuid, bigint) to authenticated;
grant execute on function public.delete_finance_debt(uuid) to authenticated;
grant execute on function public.process_due_recurring_income() to authenticated;
