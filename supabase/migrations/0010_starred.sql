-- Freshdesk's star on a ticket ("important"), shared by the whole team.
alter table public.tickets add column if not exists starred boolean not null default false;
