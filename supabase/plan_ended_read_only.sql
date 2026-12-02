-- Plan ended (or paused): the team can still READ their old data; writes stay blocked.
-- Reads use is_team_read (owner or active staff member, plan or not); every insert/update/delete
-- policy keeps private.is_team (which needs an active plan), so nothing new can be saved.

create or replace function private.is_team_read(r text)
returns boolean language sql stable set search_path to ''
as $$ select private.is_owner(r) or private.is_staff(r) $$;

alter policy "select (team or guest)" on public.categories using (((private.is_guest() AND private.is_active(rid)) OR private.is_team_read(rid)));
alter policy "team reads" on public.coupons using ((private.is_team_read(rid) AND private.my_outlets(rid, (data -> 'outletIds'::text))));
alter policy "select (team or guest)" on public.dining_tables using (((private.is_guest() AND private.is_active(rid)) OR (private.is_team_read(rid) AND private.my_outlet(rid, (data ->> 'outletId'::text)))));
alter policy "team reads" on public.feedback using ((private.is_team_read(rid) AND private.my_outlet(rid, (data ->> 'outletId'::text))));
alter policy "team reads" on public.guests using ((private.is_team_read(rid) AND private.my_outlet(rid, (data ->> 'outletId'::text))));
alter policy "team reads" on public.members using (private.is_team_read(rid));
alter policy "select (team or guest)" on public.menu_items using (((private.is_guest() AND private.is_active(rid)) OR private.is_team_read(rid)));
alter policy "select (team or guest)" on public.orders using (((private.is_guest() AND ((guest_uid = ( SELECT auth.uid() AS uid)) OR (( SELECT auth.uid() AS uid) = ANY (party_uids)))) OR (private.is_team_read(rid) AND private.my_outlet(rid, (data ->> 'outletId'::text)))));
alter policy "select (team or guest)" on public.outlets using (((private.is_guest() AND private.is_active(rid)) OR private.is_team_read(rid)));
alter policy "own or outlet team reads" on public.pay_intents using (((created_by = ( SELECT auth.uid() AS uid)) OR (private.is_team_read(rid) AND private.my_outlet(rid, outlet_id))));
alter policy "team reads" on public.stock_items using ((private.is_team_read(rid) AND private.my_outlet(rid, (data ->> 'outletId'::text))));
alter policy "select (team or guest)" on public.waiter_calls using (((private.is_guest() AND (guest_uid = ( SELECT auth.uid() AS uid))) OR (private.is_team_read(rid) AND private.my_outlet(rid, (data ->> 'outletId'::text)))));
