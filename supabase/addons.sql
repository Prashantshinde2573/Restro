-- Add-ons: a feature of a higher plan sold on its own (e.g. Khata for a Starter restaurant).
--   restaurants.addons            features turned on for this restaurant on top of its plan.
--                                 Only the super admin (admin_update_restaurant) or a paid plan order
--                                 (svc_apply_plan_order) changes it; owners can't write restaurants.
--   platform_settings.addon_prices { "<feature>": <rupees a month> } set by the super admin.
--   plan_orders.kind              'plan' (plan + its add-ons, extends the plan) or 'addon' (one add-on
--                                 for the rest of the running plan, doesn't change the end date).
--   plan_orders.addons            plan: the add-ons the restaurant keeps after this payment;
--                                 addon: the add-on bought.

alter table public.restaurants add column if not exists addons text[] not null default '{}';
alter table public.platform_settings add column if not exists addon_prices jsonb not null default '{}'::jsonb;
alter table public.plan_orders add column if not exists kind text not null default 'plan';
alter table public.plan_orders add column if not exists addons text[] not null default '{}';
alter table public.plan_orders add column if not exists addons_price numeric not null default 0;
do $$ begin
  alter table public.plan_orders add constraint plan_orders_kind check (kind in ('plan', 'addon'));
exception when duplicate_object then null; end $$;

create or replace function public.admin_update_restaurant(r text, patch jsonb)
 returns void language plpgsql security definer set search_path to ''
as $function$
begin
  if not private.is_platform_admin() then raise exception 'Not allowed'; end if;
  update public.restaurants set
    plan = coalesce(patch->>'plan', plan),
    renews_at = coalesce((patch->>'renewsAt')::timestamptz, renews_at),
    grace_until = case
      when patch ? 'graceUntil' then (patch->>'graceUntil')::timestamptz
      when (patch->>'renewsAt')::timestamptz > now() then null
      else grace_until end,
    status = coalesce(patch->>'status', status),
    name = coalesce(nullif(patch->>'name',''), name),
    owner = coalesce(patch->>'owner', owner),
    phone = coalesce(patch->>'phone', phone),
    city = coalesce(patch->>'city', city),
    notes = coalesce(patch->>'notes', notes),
    allow_gateway = coalesce((patch->>'allowGateway')::boolean, allow_gateway),
    allow_wa_api = coalesce((patch->>'allowWaApi')::boolean, allow_wa_api),
    addons = case when jsonb_typeof(patch->'addons') = 'array'
      then coalesce((select array_agg(distinct x order by x) from jsonb_array_elements_text(patch->'addons') x where x ~ '^[A-Za-z]{2,30}$'), '{}')
      else addons end
  where id = r;
  if not found then raise exception 'Restaurant not found'; end if;
end $function$;

create or replace function public.admin_restaurants()
 returns jsonb language plpgsql stable security definer set search_path to ''
as $function$
begin
  if not private.is_platform_admin() then raise exception 'Not allowed'; end if;
  return coalesce((select jsonb_agg(x order by x->>'createdAt' desc) from (
    select jsonb_build_object(
      'id', r.id, 'name', r.name, 'owner', r.owner, 'ownerEmail', r.owner_email, 'phone', r.phone, 'city', r.city,
      'notes', r.notes, 'plan', r.plan, 'logo', r.logo, 'renewsAt', r.renews_at, 'graceUntil', r.grace_until, 'trialUntil', r.trial_until, 'status', r.status, 'createdAt', r.created_at,
      'allowGateway', r.allow_gateway, 'allowWaApi', r.allow_wa_api, 'addons', to_jsonb(r.addons),
      'gatewayOn', exists (select 1 from public.pay_gateways g where g.rid = r.id and g.active),
      'waOn', exists (select 1 from public.wa_accounts w where w.rid = r.id and w.active),
      'outlets', (select count(*) from public.outlets o where o.rid = r.id),
      'members', (select count(*) from public.members m where m.rid = r.id),
      'menuItems', (select count(*) from public.menu_items m where m.rid = r.id),
      'orders30', (select count(*) from public.orders o where o.rid = r.id and o.updated_at > now() - interval '30 days'),
      'lastOrderAt', (select max(o.updated_at) from public.orders o where o.rid = r.id)
    ) x from public.restaurants r) s), '[]'::jsonb);
end $function$;

create or replace function public.svc_apply_plan_order(p_order uuid, p_payment text, p_paid_paise bigint)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare o record; r record; v_from timestamptz; v_to timestamptz; c record;
begin
  select * into o from public.plan_orders where id = p_order for update;
  if not found then raise exception 'No such plan order'; end if;
  if o.status = 'paid' then
    return jsonb_build_object('ok', true, 'already', true, 'rid', o.rid, 'renewsTo', o.renews_to, 'kind', o.kind);
  end if;
  if p_paid_paise is distinct from round(o.amount * 100)::bigint then
    update public.plan_orders set error = 'amount mismatch: paid ' || coalesce(p_paid_paise::text, 'null') where id = p_order;
    raise exception 'Paid amount does not match the order';
  end if;
  select * into r from public.restaurants where id = o.rid for update;
  if not found then raise exception 'Restaurant not found'; end if;

  if o.kind = 'addon' then
    -- one add-on for the rest of the running plan: the end date stays
    v_to := r.renews_at;
    update public.restaurants
       set addons = (select coalesce(array_agg(distinct x order by x), '{}') from unnest(r.addons || o.addons) x)
     where id = o.rid;
  else
    -- a running paid plan continues from its end date; a trial or an ended plan starts today
    v_from := case when r.trial_until is not null or r.renews_at < now() then now() else r.renews_at end;
    v_to := v_from + make_interval(months => o.months);
    update public.restaurants
       set plan = o.plan, renews_at = v_to, trial_until = null, grace_until = null, addons = o.addons
     where id = o.rid;
  end if;

  if o.coupon is not null then
    select * into c from public.plan_coupons where code = o.coupon for update;
    if found then
      update public.plan_coupons set uses = uses + 1 where code = o.coupon;
      insert into public.plan_coupon_uses (code, rid, plan, months, list_price, off, event)
      values (o.coupon, o.rid, o.plan, greatest(o.months, 1), o.list_price, o.off, case when r.trial_until is not null then 'new' else 'renew' end);
    end if;
  end if;
  insert into public.plan_events (rid, restaurant_name, by_uid, kind, plan, renews_at, months, list_price, coupon, off, amount, gst, method, ref, note)
  values (o.rid, r.name, o.created_by, 'payment', o.plan, v_to, o.months, o.list_price, o.coupon, o.off, o.amount - o.gst, o.gst,
          case when o.amount > 0 then 'online' else 'coupon' end, p_payment,
          left(case when o.kind = 'addon' then 'Add-on: ' || array_to_string(o.addons, ', ')
                    when r.trial_until is not null then 'Free trial → paid plan'
                    else 'Renewal' end
               || case when o.kind = 'plan' and cardinality(o.addons) > 0 then ' + add-ons: ' || array_to_string(o.addons, ', ') else '' end
               || case when o.amount > 0 then ' · paid online' else ' · free with coupon' end, 200));
  update public.plan_orders set status = 'paid', rp_payment_id = p_payment, paid_at = now(), renews_to = v_to, error = null where id = p_order;
  return jsonb_build_object('ok', true, 'rid', o.rid, 'renewsTo', v_to, 'plan', o.plan, 'kind', o.kind);
end $function$;
