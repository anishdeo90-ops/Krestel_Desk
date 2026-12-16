-- Organizations: every login belongs to one organization and sees only that
-- organization's data. Enforced in the database with RESTRICTIVE row-level
-- policies, which are ANDed with the existing ones.

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.profiles add column if not exists org_id uuid references public.organizations (id) on delete cascade;

-- Existing data and logins become the first organization.
do $$
declare first_org uuid;
begin
  select id into first_org from public.organizations order by created_at limit 1;
  if first_org is null then
    insert into public.organizations (name) values ('TRUEREVO') returning id into first_org;
  end if;
  update public.profiles set org_id = first_org where org_id is null;
end $$;

create or replace function public.current_org()
returns uuid language sql stable security definer set search_path = public
as $$ select org_id from public.profiles where id = auth.uid() $$;

-- org_id on every top-level table, filled for existing rows, defaulting to the signed-in user's org.
do $$
declare t text; first_org uuid;
begin
  select id into first_org from public.organizations order by created_at limit 1;
  foreach t in array array['contacts','tickets','companies','articles','groups','ticket_types','sla_policies',
                           'business_hours','audit_log','ai_agents','gmail_sync_state']
  loop
    execute format('alter table public.%I add column if not exists org_id uuid references public.organizations (id) on delete cascade', t);
    execute format('update public.%I set org_id = %L where org_id is null', t, first_org);
    execute format('alter table public.%I alter column org_id set default public.current_org()', t);
    execute format('alter table public.%I alter column org_id set not null', t);
    execute format('create index if not exists %I on public.%I (org_id)', 'idx_' || t || '_org', t);
    execute format('drop policy if exists %I on public.%I', t || '_org', t);
    execute format('create policy %I on public.%I as restrictive for all to authenticated using (org_id = public.current_org()) with check (org_id = public.current_org())', t || '_org', t);
  end loop;
end $$;
alter table public.gmail_sync_state alter column org_id drop default;

-- Child rows follow their parent (the parent's own policy filters the subquery).
drop policy if exists messages_org on public.messages;
create policy messages_org on public.messages as restrictive for all to authenticated
  using (exists (select 1 from public.tickets t where t.id = ticket_id)) with check (exists (select 1 from public.tickets t where t.id = ticket_id));
drop policy if exists ticket_events_org on public.ticket_events;
create policy ticket_events_org on public.ticket_events as restrictive for all to authenticated
  using (exists (select 1 from public.tickets t where t.id = ticket_id)) with check (exists (select 1 from public.tickets t where t.id = ticket_id));
do $$
declare t text;
begin
  foreach t in array array['ai_knowledge','ai_workflows','ai_conversations']
  loop
    execute format('drop policy if exists %I on public.%I', t || '_org', t);
    execute format('create policy %I on public.%I as restrictive for all to authenticated using (exists (select 1 from public.ai_agents a where a.id = agent_id)) with check (exists (select 1 from public.ai_agents a where a.id = agent_id))', t || '_org', t);
  end loop;
end $$;
drop policy if exists ai_messages_org on public.ai_messages;
create policy ai_messages_org on public.ai_messages as restrictive for all to authenticated
  using (exists (select 1 from public.ai_conversations c where c.id = conversation_id)) with check (exists (select 1 from public.ai_conversations c where c.id = conversation_id));

-- People: you see and manage only your organization's team (and always yourself).
drop policy if exists profiles_org on public.profiles;
create policy profiles_org on public.profiles as restrictive for all to authenticated
  using (org_id = public.current_org() or id = auth.uid()) with check (org_id = public.current_org());
drop policy if exists notifications_org on public.notifications;
create policy notifications_org on public.notifications as restrictive for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = recipient_profile_id and p.org_id = public.current_org()))
  with check (exists (select 1 from public.profiles p where p.id = recipient_profile_id and p.org_id = public.current_org()));

-- Names and emails are unique per organization, not globally.
alter table public.contacts drop constraint if exists contacts_email_key;
create unique index if not exists idx_contacts_org_email on public.contacts (org_id, email);
drop index if exists public.idx_companies_name;
create unique index if not exists idx_companies_org_name on public.companies (org_id, lower(name));
drop index if exists public.idx_groups_name;
create unique index if not exists idx_groups_org_name on public.groups (org_id, lower(name));
drop index if exists public.idx_ticket_types_name;
create unique index if not exists idx_ticket_types_org_name on public.ticket_types (org_id, lower(name));
alter table public.sla_policies drop constraint if exists sla_policies_priority_key;
create unique index if not exists idx_sla_org_priority on public.sla_policies (org_id, priority);

-- Starter templates are shared by every organization: read-only to everyone.
drop policy if exists article_templates_admin on public.article_templates;
drop policy if exists ai_workflow_templates_admin on public.ai_workflow_templates;

-- Organizations: members see their own; creators see the ones they set up. Created via the server only.
alter table public.organizations enable row level security;
drop policy if exists organizations_select on public.organizations;
create policy organizations_select on public.organizations for select to authenticated
  using (id = public.current_org() or created_by = auth.uid());

-- New logins join the organization named in their sign-up metadata (set by the server).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, org_id)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', new.email), (new.raw_user_meta_data->>'org_id')::uuid)
  on conflict (id) do nothing;
  return new;
end;
$$;
