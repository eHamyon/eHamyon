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
