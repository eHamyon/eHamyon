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
