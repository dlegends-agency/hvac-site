-- Run AFTER schema-bookings.sql (and so after schema-myleads.sql, schema-projects.sql and schema-bidprep.sql).
-- Supabase: SQL Editor > New query > paste > Run. Safe to re-run. Existing records are kept.
-- The last part of the job: In progress and Closed, with a completion report and before / after photos.
--   1. Two new lead stages after Accepted / Converted: In progress and Closed. The stage list reads, for every lead, permit and bid:
--        New -> Contacted -> Replied -> Proposal sent -> (bids: Bid submitted) -> Won -> In progress -> Closed        (or Lost)
--      Everything up to Won already moves by itself (schema-bookings.sql). From here on it moves by itself too:
--        the first "before" photo is added            -> the job is In progress
--        the job is closed with a report and photos   -> the job is Completed and the lead is Closed
--   2. project_media: the before and after photos and the report file of a job, private to the business that owns it.
--   3. close_project(): the ONLY way a job becomes Completed. It needs a written report, at least one "before" and one "after" photo.
--      A direct change of the status to Completed is refused by a trigger, so a job cannot be closed without the proof.
--   4. A private Storage bucket, project-media (10 MB a file: JPEG, PNG, WebP or PDF). Only the owner of the business sees or adds files in its folder.
-- Nothing here changes a lead that is already Won, Converted or Lost.

-- 1. Stages ------------------------------------------------------------------------------------------------
alter table public.lead_pipeline drop constraint if exists lead_pipeline_stage_check;
alter table public.lead_pipeline add constraint lead_pipeline_stage_check
  check (stage in ('saved', 'new', 'contacted', 'follow_up', 'interested', 'quoted', 'submitted', 'won', 'converted', 'in_progress', 'closed', 'lost'));

create or replace function public.stage_status(p text)
returns text
language sql
immutable
as $$
  select case p
    when 'saved' then 'new' when 'new' then 'new'
    when 'contacted' then 'contacted' when 'follow_up' then 'contacted' when 'interested' then 'contacted'
    when 'quoted' then 'contacted' when 'submitted' then 'contacted'
    when 'won' then 'won' when 'converted' then 'won' when 'in_progress' then 'won' when 'closed' then 'won'
    when 'lost' then 'lost'
  end;
$$;

create or replace function public.stage_label(p text)
returns text
language sql
immutable
as $$
  select case p
    when 'saved' then 'New' when 'new' then 'New' when 'contacted' then 'Contacted' when 'follow_up' then 'Follow-up'
    when 'interested' then 'Replied' when 'quoted' then 'Proposal sent' when 'submitted' then 'Bid submitted'
    when 'won' then 'Won' when 'converted' then 'Won (project created)' when 'in_progress' then 'In progress' when 'closed' then 'Closed'
    when 'lost' then 'Lost'
    else p
  end;
$$;

-- 2. Photos and the report file ----------------------------------------------------------------------------------
alter table public.projects add column if not exists completion_summary text check (char_length(completion_summary) <= 4000);
alter table public.projects add column if not exists completed_on date;

create table if not exists public.project_media (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.projects (id) on delete cascade,
  listing_id   uuid not null references public.listings (id) on delete cascade,
  phase        text not null check (phase in ('before', 'after', 'report')),
  storage_path text not null unique check (char_length(storage_path) <= 400),
  file_name    text check (char_length(file_name) <= 200),
  content_type text check (char_length(content_type) <= 100),
  size_bytes   int check (size_bytes >= 0),
  caption      text check (char_length(caption) <= 300),
  created_at   timestamptz not null default now()
);
create index if not exists project_media_project_idx on public.project_media (project_id, phase, created_at);
alter table public.project_media enable row level security;
revoke all on public.project_media from anon, authenticated;
grant select on public.project_media to authenticated;
drop policy if exists "Owners read own project media" on public.project_media;
create policy "Owners read own project media" on public.project_media for select to authenticated using (public.owns_listing(listing_id));

-- The only way to add a file: the path must sit in this business's and this job's folder, and the job must be open.
create or replace function public.add_project_media(p_project uuid, p_phase text, p_path text, p_name text, p_type text, p_size int, p_caption text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare p public.projects%rowtype; v_id uuid;
begin
  select * into p from public.projects where id = p_project;
  if not found or not public.owns_listing(p.listing_id) then raise exception 'Project not found'; end if;
  if p_phase not in ('before', 'after', 'report') then raise exception 'Invalid photo type'; end if;
  if p.status in ('completed', 'lost_cancelled') then raise exception 'This job is closed. Reopen it to add files.'; end if;
  if p_path is null or left(p_path, length(p.listing_id::text || '/' || p.id::text || '/')) <> p.listing_id::text || '/' || p.id::text || '/' then
    raise exception 'Invalid file location';
  end if;
  if (select count(*) from public.project_media m where m.project_id = p_project) >= 60 then raise exception 'A job can hold up to 60 files'; end if;
  insert into public.project_media (project_id, listing_id, phase, storage_path, file_name, content_type, size_bytes, caption)
  values (p_project, p.listing_id, p_phase, p_path, left(p_name, 200), left(p_type, 100), p_size, nullif(left(btrim(coalesce(p_caption, '')), 300), ''))
  returning id into v_id;
  perform public.log_project(p_project, 'document', 'Added ' || case p_phase when 'before' then 'a before photo' when 'after' then 'an after photo' else 'the report file' end);
  -- Work has started: the first "before" photo moves an awarded job to In progress by itself.
  if p_phase = 'before' and p.status = 'awarded' then
    update public.projects set status = 'in_progress' where id = p_project;
  end if;
  return v_id;
end;
$$;

-- Removes the row and returns the file path; the browser then deletes the file itself.
create or replace function public.remove_project_media(p_media uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare m public.project_media%rowtype; v_status text;
begin
  select * into m from public.project_media where id = p_media;
  if not found or not public.owns_listing(m.listing_id) then raise exception 'File not found'; end if;
  select status into v_status from public.projects where id = m.project_id;
  if v_status = 'completed' then raise exception 'This job is closed. Reopen it to remove files.'; end if;
  delete from public.project_media where id = p_media;
  return m.storage_path;
end;
$$;

-- 3. Closing a job -----------------------------------------------------------------------------------------------
create or replace function public.close_project(p_project uuid, p_summary text, p_completed_on date default current_date)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare p public.projects%rowtype; v_before int; v_after int;
begin
  select * into p from public.projects where id = p_project for update;
  if not found or not public.owns_listing(p.listing_id) then raise exception 'Project not found'; end if;
  if p.status = 'completed' then return; end if;
  if p.status not in ('awarded', 'in_progress') then raise exception 'Only an awarded or in-progress job can be closed'; end if;
  if char_length(btrim(coalesce(p_summary, ''))) < 20 then raise exception 'Write the completion report first (at least a sentence or two)'; end if;
  select count(*) filter (where phase = 'before'), count(*) filter (where phase = 'after') into v_before, v_after from public.project_media where project_id = p_project;
  if v_before < 1 then raise exception 'Add at least one before photo'; end if;
  if v_after < 1 then raise exception 'Add at least one after photo'; end if;
  perform set_config('app.closing_project', '1', true);
  update public.projects
     set status = 'completed', completion_summary = left(btrim(p_summary), 4000), completed_on = coalesce(p_completed_on, current_date)
   where id = p_project;
  perform set_config('app.closing_project', '', true);
  perform public.log_project(p_project, 'status', 'Closed out with a report, ' || v_before || ' before and ' || v_after || ' after photos');
end;
$$;

-- A job cannot be marked Completed by any other route.
create or replace function public.trg_projects_closeout_guard()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' and coalesce(current_setting('app.closing_project', true), '') <> '1' then
    raise exception 'Close the job from its Close-out tab: it needs a report and before and after photos';
  end if;
  return new;
end;
$$;
drop trigger if exists projects_closeout_guard on public.projects;
create trigger projects_closeout_guard before update of status on public.projects for each row execute function public.trg_projects_closeout_guard();

-- The lead behind the job follows it, forward only (a reopened job takes a Closed lead back to In progress).
create or replace function public.trg_project_to_pipeline()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.lead_item_id is null or new.lead_kind is null or new.status is not distinct from old.status then return null; end if;
  if new.status = 'in_progress' then
    update public.lead_pipeline set stage = 'in_progress', updated_at = now()
     where listing_id = new.listing_id and kind = new.lead_kind and item_id = new.lead_item_id and stage in ('won', 'converted', 'closed');
  elsif new.status = 'completed' then
    update public.lead_pipeline set stage = 'closed', updated_at = now()
     where listing_id = new.listing_id and kind = new.lead_kind and item_id = new.lead_item_id and stage in ('won', 'converted', 'in_progress');
  end if;
  return null;
end;
$$;
drop trigger if exists projects_to_pipeline on public.projects;
create trigger projects_to_pipeline after update of status on public.projects for each row execute function public.trg_project_to_pipeline();

revoke all on function public.add_project_media(uuid, text, text, text, text, int, text) from public, anon;
revoke all on function public.remove_project_media(uuid) from public, anon;
revoke all on function public.close_project(uuid, text, date) from public, anon;
revoke all on function public.trg_projects_closeout_guard() from public, anon, authenticated;
revoke all on function public.trg_project_to_pipeline() from public, anon, authenticated;
grant execute on function public.add_project_media(uuid, text, text, text, text, int, text) to authenticated;
grant execute on function public.remove_project_media(uuid) to authenticated;
grant execute on function public.close_project(uuid, text, date) to authenticated;

-- 4. The private bucket ------------------------------------------------------------------------------------------
do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise notice 'Supabase Storage was not found: the project-media bucket was not created.';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('project-media', 'project-media', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
  on conflict (id) do update
    set public = false, file_size_limit = 10485760, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

  drop policy if exists "Owners add project media" on storage.objects;
  create policy "Owners add project media" on storage.objects for insert to authenticated
    with check (bucket_id = 'project-media'
      and exists (select 1 from public.listing_owners o where o.user_id = auth.uid() and o.listing_id::text = (storage.foldername(name))[1]));

  drop policy if exists "Owners see project media" on storage.objects;
  create policy "Owners see project media" on storage.objects for select to authenticated
    using (bucket_id = 'project-media'
      and exists (select 1 from public.listing_owners o where o.user_id = auth.uid() and o.listing_id::text = (storage.foldername(name))[1]));

  drop policy if exists "Owners delete project media" on storage.objects;
  create policy "Owners delete project media" on storage.objects for delete to authenticated
    using (bucket_id = 'project-media'
      and exists (select 1 from public.listing_owners o where o.user_id = auth.uid() and o.listing_id::text = (storage.foldername(name))[1]));
end
$$;
