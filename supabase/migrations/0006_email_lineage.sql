-- Email lineage: one ticket can span several Gmail threads (Freshdesk often starts a
-- new thread), linked by the Freshdesk ticket number; order numbers found in the mail.
alter table public.tickets add column if not exists external_ref text;
alter table public.tickets add column if not exists order_numbers text[] not null default '{}';
create index if not exists tickets_external_ref on public.tickets (org_id, external_ref);
create index if not exists messages_gmail_thread on public.messages (gmail_thread_id);
