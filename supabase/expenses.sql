-- Expenses (every plan): daily spends and monthly bills, for the month's profit & loss.
--
--   expenses   one row per expense: data = { kind: 'daily'|'monthly', date?, month, amount,
--              category, mode, note?, outletId, by, createdAt }.
--
-- Who:
--   * read:   the owner (even after the plan ends, to see old months) and anyone with the
--             'expenses' permission (a sub admin has every permission), only their outlets.
--   * write:  the same people while the plan is active (has_perm checks the plan), their outlets.

create table if not exists public.expenses (
  rid text not null references public.restaurants(id) on delete cascade,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (rid, id)
);
alter table public.expenses enable row level security;
grant all on public.expenses to anon, authenticated, service_role;

create policy "owner or expenses reads" on public.expenses for select to authenticated
  using ((private.is_owner(rid) or private.has_perm(rid, 'expenses')) and private.my_outlet(rid, data->>'outletId'));
create policy "expenses adds" on public.expenses for insert to authenticated
  with check (private.has_perm(rid, 'expenses') and private.my_outlet(rid, data->>'outletId'));
create policy "expenses edits" on public.expenses for update to authenticated
  using (private.has_perm(rid, 'expenses') and private.my_outlet(rid, data->>'outletId'))
  with check (private.has_perm(rid, 'expenses') and private.my_outlet(rid, data->>'outletId'));
create policy "expenses removes" on public.expenses for delete to authenticated
  using (private.has_perm(rid, 'expenses') and private.my_outlet(rid, data->>'outletId'));

create index if not exists expenses_rid_updated on public.expenses (rid, updated_at desc);
create index if not exists expenses_rid_month on public.expenses (rid, (data->>'month'));

alter publication supabase_realtime add table public.expenses;
