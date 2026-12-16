-- =====================================================================
-- TRUEREVO Support — Initial schema (Milestone 1)
-- Support CRM: contacts, tickets, messages, SLA, notifications, audit.
-- Idempotent where practical so it can be re-run safely during setup.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
do $$ begin
  create type app_role as enum ('admin', 'agent');
exception when duplicate_object then null; end $$;

do $$ begin
  create type ticket_status as enum ('new', 'open', 'pending', 'resolved', 'closed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type ticket_priority as enum ('low', 'medium', 'high', 'urgent');
exception when duplicate_object then null; end $$;

do $$ begin
  create type ticket_channel as enum ('email', 'whatsapp');
exception when duplicate_object then null; end $$;

do $$ begin
  create type message_direction as enum ('inbound', 'outbound');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- profiles  (admin + agent accounts, 1:1 with auth.users)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text,
  email       text,
  role        app_role not null default 'agent',
  avatar_url  text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

-- Role lookup used by RLS policies. SECURITY DEFINER so it can read
-- profiles without tripping RLS (prevents recursive policy evaluation).
create or replace function public.current_app_role()
returns app_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_app_role() = 'admin', false);
$$;

-- Auto-create a profile whenever a new auth user is created.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', new.email))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- contacts  (auto-built list of everyone who writes in)
-- ---------------------------------------------------------------------
create table if not exists public.contacts (
  id          uuid primary key default gen_random_uuid(),
  full_name   text,
  email       text unique,
  phone       text,
  company     text,
  avatar_url  text,
  metadata    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists trg_contacts_updated on public.contacts;
create trigger trg_contacts_updated before update on public.contacts
  for each row execute function public.set_updated_at();

create index if not exists idx_contacts_email on public.contacts (email);

-- ---------------------------------------------------------------------
-- tickets
-- ---------------------------------------------------------------------
create table if not exists public.tickets (
  id                        uuid primary key default gen_random_uuid(),
  ticket_number             bigint generated always as identity,
  subject                   text,
  contact_id                uuid references public.contacts (id) on delete set null,
  assignee_id               uuid references public.profiles (id) on delete set null,
  status                    ticket_status not null default 'new',
  priority                  ticket_priority not null default 'low',
  channel                   ticket_channel not null default 'email',
  gmail_thread_id           text,
  gmail_last_message_id     text,
  first_response_due_at     timestamptz,
  resolution_due_at         timestamptz,
  first_responded_at        timestamptz,
  resolved_at               timestamptz,
  closed_at                 timestamptz,
  reopened_at               timestamptz,
  is_first_response_breached boolean not null default false,
  is_resolution_breached     boolean not null default false,
  last_customer_msg_at      timestamptz,
  last_agent_msg_at         timestamptz,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

drop trigger if exists trg_tickets_updated on public.tickets;
create trigger trg_tickets_updated before update on public.tickets
  for each row execute function public.set_updated_at();

create unique index if not exists idx_tickets_number on public.tickets (ticket_number);
create index if not exists idx_tickets_status on public.tickets (status);
create index if not exists idx_tickets_assignee on public.tickets (assignee_id);
create index if not exists idx_tickets_contact on public.tickets (contact_id);
create index if not exists idx_tickets_gmail_thread on public.tickets (gmail_thread_id);
create index if not exists idx_tickets_first_response_due on public.tickets (first_response_due_at);

-- ---------------------------------------------------------------------
-- messages  (each email/reply/internal note in a ticket)
-- ---------------------------------------------------------------------
create table if not exists public.messages (
  id                uuid primary key default gen_random_uuid(),
  ticket_id         uuid not null references public.tickets (id) on delete cascade,
  direction         message_direction not null,
  author_profile_id uuid references public.profiles (id) on delete set null,
  from_email        text,
  to_email          text,
  cc                text,
  body_html         text,
  body_text         text,
  attachments       jsonb not null default '[]'::jsonb,
  gmail_message_id  text,
  gmail_thread_id   text,
  is_internal_note  boolean not null default false,
  sent_at           timestamptz,
  created_at        timestamptz not null default now()
);

create index if not exists idx_messages_ticket on public.messages (ticket_id);
create index if not exists idx_messages_gmail_message on public.messages (gmail_message_id);
create index if not exists idx_messages_created on public.messages (created_at);

-- ---------------------------------------------------------------------
-- sla_policies  (per-priority deadlines, in minutes of business time)
-- ---------------------------------------------------------------------
create table if not exists public.sla_policies (
  id                     uuid primary key default gen_random_uuid(),
  name                   text not null,
  priority               ticket_priority not null unique,
  first_response_minutes integer not null,
  resolution_minutes     integer not null,
  is_active              boolean not null default true,
  created_at             timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- business_hours  (SLA clock pauses outside these)
-- ---------------------------------------------------------------------
create table if not exists public.business_hours (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default 'Default',
  timezone    text not null default 'Asia/Kolkata',
  workdays    jsonb not null default '["mon","tue","wed","thu","fri"]'::jsonb,
  start_time  time not null default '09:00',
  end_time    time not null default '18:00',
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- notifications
-- ---------------------------------------------------------------------
create table if not exists public.notifications (
  id                    uuid primary key default gen_random_uuid(),
  recipient_profile_id  uuid not null references public.profiles (id) on delete cascade,
  ticket_id             uuid references public.tickets (id) on delete cascade,
  type                  text not null,
  title                 text,
  body                  text,
  is_read               boolean not null default false,
  created_at            timestamptz not null default now()
);

create index if not exists idx_notifications_recipient on public.notifications (recipient_profile_id, is_read);

-- ---------------------------------------------------------------------
-- ticket_events  (audit trail)
-- ---------------------------------------------------------------------
create table if not exists public.ticket_events (
  id                uuid primary key default gen_random_uuid(),
  ticket_id         uuid not null references public.tickets (id) on delete cascade,
  actor_profile_id  uuid references public.profiles (id) on delete set null,
  event_type        text not null,  -- status_change | assignment | reopen | reply | note | created
  detail            jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now()
);

create index if not exists idx_ticket_events_ticket on public.ticket_events (ticket_id);

-- =====================================================================
-- Row Level Security
-- Note: the backend ingestion service uses the service_role key, which
-- bypasses RLS entirely. These policies govern the browser (anon/auth).
-- =====================================================================
alter table public.profiles       enable row level security;
alter table public.contacts       enable row level security;
alter table public.tickets        enable row level security;
alter table public.messages       enable row level security;
alter table public.sla_policies   enable row level security;
alter table public.business_hours enable row level security;
alter table public.notifications  enable row level security;
alter table public.ticket_events  enable row level security;

-- profiles
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated using (true);

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles
  for insert to authenticated with check (public.is_admin());

drop policy if exists profiles_delete on public.profiles;
create policy profiles_delete on public.profiles
  for delete to authenticated using (public.is_admin());

-- contacts  (all staff read/write; only admin deletes)
drop policy if exists contacts_select on public.contacts;
create policy contacts_select on public.contacts
  for select to authenticated using (true);
drop policy if exists contacts_write on public.contacts;
create policy contacts_write on public.contacts
  for all to authenticated using (true) with check (true);

-- tickets  (all staff read/write; only admin deletes)
drop policy if exists tickets_select on public.tickets;
create policy tickets_select on public.tickets
  for select to authenticated using (true);
drop policy if exists tickets_insert on public.tickets;
create policy tickets_insert on public.tickets
  for insert to authenticated with check (true);
drop policy if exists tickets_update on public.tickets;
create policy tickets_update on public.tickets
  for update to authenticated using (true) with check (true);
drop policy if exists tickets_delete on public.tickets;
create policy tickets_delete on public.tickets
  for delete to authenticated using (public.is_admin());

-- messages
drop policy if exists messages_select on public.messages;
create policy messages_select on public.messages
  for select to authenticated using (true);
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages
  for insert to authenticated with check (true);
drop policy if exists messages_modify on public.messages;
create policy messages_modify on public.messages
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists messages_delete on public.messages;
create policy messages_delete on public.messages
  for delete to authenticated using (public.is_admin());

-- sla_policies / business_hours  (staff read; admin writes)
drop policy if exists sla_select on public.sla_policies;
create policy sla_select on public.sla_policies
  for select to authenticated using (true);
drop policy if exists sla_write on public.sla_policies;
create policy sla_write on public.sla_policies
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists bh_select on public.business_hours;
create policy bh_select on public.business_hours
  for select to authenticated using (true);
drop policy if exists bh_write on public.business_hours;
create policy bh_write on public.business_hours
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- notifications  (recipients see/modify their own; admin sees all)
drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications
  for select to authenticated
  using (recipient_profile_id = auth.uid() or public.is_admin());
drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications
  for update to authenticated
  using (recipient_profile_id = auth.uid() or public.is_admin())
  with check (recipient_profile_id = auth.uid() or public.is_admin());
drop policy if exists notifications_insert on public.notifications;
create policy notifications_insert on public.notifications
  for insert to authenticated with check (true);

-- ticket_events
drop policy if exists ticket_events_select on public.ticket_events;
create policy ticket_events_select on public.ticket_events
  for select to authenticated using (true);
drop policy if exists ticket_events_insert on public.ticket_events;
create policy ticket_events_insert on public.ticket_events
  for insert to authenticated with check (true);

-- =====================================================================
-- Seeds
-- =====================================================================
-- Flat SLA: every ticket must get a first reply within 24h (1440 min),
-- and be resolved within 72h (4320 min), regardless of priority.
-- Priority remains on tickets as a visibility/sort label only.
insert into public.sla_policies (name, priority, first_response_minutes, resolution_minutes)
values
  ('Low',    'low',    1440, 4320),
  ('Medium', 'medium', 1440, 4320),
  ('High',   'high',   1440, 4320),
  ('Urgent', 'urgent', 1440, 4320)
on conflict (priority) do nothing;

insert into public.business_hours (name, timezone, start_time, end_time)
select 'Default', 'Asia/Kolkata', '09:00', '18:00'
where not exists (select 1 from public.business_hours);
