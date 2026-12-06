-- Opening cash (every plan): the change put in the cash drawer at the start of a day.
--   cash_floats   one row per outlet a day: id = '<outletId>|<YYYY-MM-DD>',
--                 data = { date, amount, outletId, by, at }.
-- Not sales and not an expense: it only tells how much cash should be in the drawer.
-- Who: same as expenses (owner reads always; 'expenses' permission reads and writes, own outlets).

create table if not exists public.cash_floats (
  rid text not null references public.restaurants(id) on delete cascade,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (rid, id)
);
alter table public.cash_floats enable row level security;
grant all on public.cash_floats to anon, authenticated, service_role;

create policy "owner or expenses reads" on public.cash_floats for select to authenticated
  using ((private.is_owner(rid) or private.has_perm(rid, 'expenses')) and private.my_outlet(rid, data->>'outletId'));
create policy "expenses adds" on public.cash_floats for insert to authenticated
  with check (private.has_perm(rid, 'expenses') and private.my_outlet(rid, data->>'outletId'));
create policy "expenses edits" on public.cash_floats for update to authenticated
  using (private.has_perm(rid, 'expenses') and private.my_outlet(rid, data->>'outletId'))
  with check (private.has_perm(rid, 'expenses') and private.my_outlet(rid, data->>'outletId'));
create policy "expenses removes" on public.cash_floats for delete to authenticated
  using (private.has_perm(rid, 'expenses') and private.my_outlet(rid, data->>'outletId'));

create index if not exists cash_floats_rid_updated on public.cash_floats (rid, updated_at desc);

alter publication supabase_realtime add table public.cash_floats;
