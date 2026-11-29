-- Atomic GLOBAL UTC daily ceilings across all authenticated users.
-- Does not enable providers, edit secrets, or prove provider billing status.
create table if not exists public.hq_free_tier_usage_daily (
  usage_day date not null,
  usage_kind text not null check (usage_kind in ('text','image')),
  request_count integer not null default 0 check (request_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (usage_day,usage_kind)
);
alter table public.hq_free_tier_usage_daily enable row level security;
revoke all on table public.hq_free_tier_usage_daily from public,anon,authenticated;
grant select, insert, update on table public.hq_free_tier_usage_daily to service_role;

create or replace function public.consume_hq_free_tier_daily_limit(p_limit_key text)
returns table(allowed boolean,limit_key text,request_limit integer,remaining integer,reset_at timestamptz)
language plpgsql security invoker set search_path = ''
as $$
declare
  v_limit integer;
  v_day date := (now() at time zone 'UTC')::date;
  v_count integer;
  v_reset timestamptz := (((now() at time zone 'UTC')::date + 1)::timestamp at time zone 'UTC');
begin
  v_limit := case p_limit_key when 'text' then 30 when 'image' then 10 else null end;
  if v_limit is null then raise exception 'invalid_free_tier_limit_key'; end if;
  insert into public.hq_free_tier_usage_daily as daily_usage(usage_day,usage_kind,request_count,updated_at)
  values(v_day,p_limit_key,1,now())
  on conflict(usage_day,usage_kind)
  do update set request_count=daily_usage.request_count+1,updated_at=now()
  where daily_usage.request_count < v_limit
  returning request_count into v_count;
  if v_count is not null then
    return query select true,p_limit_key,v_limit,greatest(v_limit-v_count,0),v_reset;
  else
    select daily_usage.request_count into v_count from public.hq_free_tier_usage_daily as daily_usage
    where daily_usage.usage_day=v_day and daily_usage.usage_kind=p_limit_key;
    if v_count is null then raise exception 'free_tier_counter_unavailable'; end if;
    return query select false,p_limit_key,v_limit,0,v_reset;
  end if;
end;
$$;
revoke all on function public.consume_hq_free_tier_daily_limit(text) from public,anon,authenticated;
grant execute on function public.consume_hq_free_tier_daily_limit(text) to service_role;
