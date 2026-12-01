-- Admin > Logs / Overview: the list behind each "request flow health" number. Run AFTER schema-flow.sql.
-- Supabase: SQL Editor > New query > paste > Run. Safe to re-run. Each list uses the same rule as its count in admin_flow_health().

create or replace function public.admin_flow_list(p_kind text)
returns table (lead_id uuid, happened_at timestamptz, customer text, issue text, city text, state text, postal_code text,
               listing_id uuid, business text, detail text)
language sql stable security definer set search_path = public as $$
  select * from (
    -- requests received in the last 7 days
    select l.id, l.created_at, btrim(l.first_name || ' ' || l.last_name), l.issue, l.city, l.state, l.postal_code,
           null::uuid, null::text,
           (select count(*) || ' business(es) received it' from public.lead_assignments a where a.lead_id = l.id)
      from public.leads l where p_kind = 'requests' and l.status <> 'spam' and l.created_at > now() - interval '7 days'
    union all
    select l.id, l.created_at, btrim(l.first_name || ' ' || l.last_name), l.issue, l.city, l.state, l.postal_code, null, null, null
      from public.leads l where p_kind = 'unmatched' and l.status <> 'spam' and l.created_at < now() - interval '10 minutes'
       and not exists (select 1 from public.lead_assignments a where a.lead_id = l.id)
    union all
    select l.id, n.created_at, btrim(l.first_name || ' ' || l.last_name), l.issue, l.city, l.state, l.postal_code, b.id, b.business_name,
           coalesce(n.last_error, 'Not sent yet') || ' (' || n.attempts || ' attempts)'
      from public.lead_notifications n join public.leads l on l.id = n.lead_id join public.listings b on b.id = n.listing_id
     where n.sent_at is null and ((p_kind = 'alerts_failed' and n.last_error is not null)
        or (p_kind = 'alerts_waiting' and n.created_at < now() - interval '30 minutes'))
    union all
    select l.id, a.unlocked_at, btrim(l.first_name || ' ' || l.last_name), l.issue, l.city, l.state, l.postal_code, b.id, b.business_name,
           case when p_kind = 'unlocks' then '$' || to_char(coalesce(a.unlock_cents, 0) / 100.0, 'FM999990.00') || ' paid, ' || a.contractor_status
                else nullif(concat_ws(' · ', b.phone, b.email), '') end
      from public.lead_assignments a join public.leads l on l.id = a.lead_id join public.listings b on b.id = a.listing_id
     where (p_kind = 'not_contacted' and a.unlocked_at < now() - interval '48 hours' and a.contractor_status = 'new')
        or (p_kind = 'unlocks' and a.unlocked_at > now() - interval '30 days')
  ) x(lead_id, happened_at, customer, issue, city, state, postal_code, listing_id, business, detail)
  where public.is_admin()
  order by happened_at desc
  limit 200
$$;
revoke all on function public.admin_flow_list(text) from public, anon;
grant execute on function public.admin_flow_list(text) to authenticated;
