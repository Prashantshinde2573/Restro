-- Reports by email: owner settings + the token pg_cron uses to call /api/cron/reports every 15 minutes.
create table if not exists public.report_settings (
  rid text primary key references public.restaurants(id) on delete cascade,
  email text, daily_on boolean not null default false, daily_time text not null default '00:00',
  monthly_on boolean not null default false, last_daily text, last_monthly text,
  updated_at timestamptz not null default now()
);
alter table public.report_settings enable row level security;
revoke all on public.report_settings from anon, authenticated;
create table if not exists public.cron_tokens (name text primary key, token text not null default gen_random_uuid()::text || gen_random_uuid()::text);
alter table public.cron_tokens enable row level security;
revoke all on public.cron_tokens from anon, authenticated;
insert into public.cron_tokens(name) values ('reports') on conflict do nothing;
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('restropi-reports', '*/15 * * * *', $$
  select net.http_get(url := 'https://restropi.com/api/cron/reports',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select token from public.cron_tokens where name = 'reports')),
    timeout_milliseconds := 60000)
$$);
