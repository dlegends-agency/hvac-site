-- Admins can delete customer requests (for example test entries). Run AFTER schema.sql. Supabase: SQL Editor > New query > paste > Run.
-- Safe to re-run. Deleting a request also removes what hangs off it: which businesses got it (and their unlock of it), alert emails,
-- messages, its flow log, and any "My Leads" entry a business saved for it. Payments stay in Stripe. This cannot be undone.

grant delete on public.leads to authenticated;
drop policy if exists "Admins can delete leads" on public.leads;
create policy "Admins can delete leads" on public.leads for delete to authenticated using (public.is_admin());

-- lead_pipeline points at a request by id without a foreign key, so it is cleaned up here.
create or replace function public.clean_deleted_lead()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if to_regclass('public.lead_pipeline') is not null then
    delete from public.lead_pipeline where kind = 'lead' and item_id = old.id;
  end if;
  return null;
end;
$$;
revoke all on function public.clean_deleted_lead() from public, anon, authenticated;
drop trigger if exists leads_clean_after_delete on public.leads;
create trigger leads_clean_after_delete after delete on public.leads for each row execute function public.clean_deleted_lead();
