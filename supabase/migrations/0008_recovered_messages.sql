-- A customer email that never reached Gmail (sent to Freshdesk directly), rebuilt from the quote in the team's reply.
alter table public.messages add column if not exists recovered boolean not null default false;
