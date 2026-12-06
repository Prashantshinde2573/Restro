-- Khata (Growth plan, or as an add-on): regular guests who pay later.
--   khata_accounts  one row per guest account, per outlet: data = { name, phone, note?, outletId, by, createdAt, closed? }
--   khata_entries   bills put on a khata (id 'b-<orderId>', one per order) and money paid in:
--                   data = { accountId, kind: 'bill'|'payment', amount, date, at, mode?, orderId?, orderNo?, note?, by, outletId }
-- Who: the owner, and anyone who can take payments ('charge'), in their own outlets.
-- (Plans are checked in the app, like every other feature.)

create table if not exists public.khata_accounts (
  rid text not null references public.restaurants(id) on delete cascade,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (rid, id)
);
create table if not exists public.khata_entries (
  rid text not null references public.restaurants(id) on delete cascade,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (rid, id)
);
alter table public.khata_accounts enable row level security;
alter table public.khata_entries enable row level security;
grant all on public.khata_accounts to authenticated, service_role;
grant all on public.khata_entries to authenticated, service_role;

do $$
declare t text;
begin
  foreach t in array array['khata_accounts', 'khata_entries'] loop
    execute format($p$create policy "khata reads" on public.%I for select to authenticated
      using ((private.is_owner(rid) or private.has_perm(rid, 'charge')) and private.my_outlet(rid, data->>'outletId'))$p$, t);
    execute format($p$create policy "khata adds" on public.%I for insert to authenticated
      with check (private.has_perm(rid, 'charge') and private.my_outlet(rid, data->>'outletId'))$p$, t);
    execute format($p$create policy "khata edits" on public.%I for update to authenticated
      using (private.has_perm(rid, 'charge') and private.my_outlet(rid, data->>'outletId'))
      with check (private.has_perm(rid, 'charge') and private.my_outlet(rid, data->>'outletId'))$p$, t);
    execute format($p$create policy "khata removes" on public.%I for delete to authenticated
      using (private.has_perm(rid, 'charge') and private.my_outlet(rid, data->>'outletId'))$p$, t);
    execute format('create index if not exists %I on public.%I (rid, updated_at desc)', t || '_rid_updated', t);
    execute format('alter publication supabase_realtime add table public.%I', t);
  end loop;
end $$;
