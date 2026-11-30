-- Festival posters: the super admin uploads greeting designs for a festival (or a custom
-- occasion); each eligible restaurant gets one design with its own name, logo, phone and
-- address added on the owner's phone. Designs are shuffled between restaurants of the same city.
-- 8 days after the festival (custom: after its last day) the images are deleted from storage by
-- the nightly job; a small text record stays so the owner still sees which posters they got.
--
-- Only our server (service role) reads and writes these tables: row level security is on with no
-- policies, and signed-in users have no grants. Nothing existing is changed.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('posters', 'posters', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create table if not exists public.poster_occasions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('festival', 'custom')),
  festival text,                                   -- key in lib/posters.ts FESTIVALS (festival kind)
  title text not null check (char_length(title) between 1 and 60),
  greeting text not null default '' check (char_length(greeting) <= 80),
  event_date date not null,                        -- the festival day / the custom send date
  show_from date not null,                         -- owners see it from this day
  last_day date not null,                          -- the last day it is shown; images go 8 days later
  audience text not null default 'all' check (audience in ('all', 'city', 'pick')),
  city text not null default '',
  rids text[] not null default '{}',
  cleared_at timestamptz,                          -- images deleted (only the text record is left)
  created_at timestamptz not null default now(),
  check (show_from <= last_day)
);

create table if not exists public.poster_designs (
  id uuid primary key default gen_random_uuid(),
  occasion_id uuid not null references public.poster_occasions(id) on delete cascade,
  no int not null,
  post_path text not null,                         -- 1080×1080 (in the posters bucket)
  status_path text,                                -- 1080×1920, optional
  created_at timestamptz not null default now(),
  unique (occasion_id, no)
);

-- Per restaurant: posters on / off / by plan, and the poster-only details the super admin edited
-- (null = take them from the restaurant's setup).
create table if not exists public.poster_access (
  rid text primary key references public.restaurants(id) on delete cascade,
  mode text not null default 'auto' check (mode in ('auto', 'on', 'off')),
  name text check (name is null or char_length(name) <= 60),
  phone text check (phone is null or char_length(phone) <= 30),
  address text check (address is null or char_length(address) <= 120),
  logo text check (logo is null or char_length(logo) <= 500),
  updated_at timestamptz not null default now()
);

-- Which design each restaurant got (fixed once made), the offer it added, and when it was
-- downloaded. Kept after the images are deleted: this is the owner's "Past posters" list.
create table if not exists public.poster_deliveries (
  occasion_id uuid not null references public.poster_occasions(id) on delete cascade,
  rid text not null references public.restaurants(id) on delete cascade,
  design_no int not null,
  offer jsonb,
  delivered_at timestamptz not null default now(),
  downloaded_at timestamptz,
  primary key (occasion_id, rid)
);
create index if not exists poster_deliveries_rid on public.poster_deliveries (rid);
create index if not exists poster_designs_occasion on public.poster_designs (occasion_id);

alter table public.poster_occasions enable row level security;
alter table public.poster_designs enable row level security;
alter table public.poster_access enable row level security;
alter table public.poster_deliveries enable row level security;
revoke all on public.poster_occasions, public.poster_designs, public.poster_access, public.poster_deliveries from anon, authenticated;
