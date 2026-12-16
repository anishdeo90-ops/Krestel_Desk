-- =====================================================================
-- Kestrel Desk — full app schema (additive; safe to re-run)
-- Builds on TRUEREVO 0001/0002 and Kestrel 0003 (companies, articles).
-- =====================================================================

-- More ticket sources than email/whatsapp
alter type ticket_channel add value if not exists 'portal';
alter type ticket_channel add value if not exists 'chat';
alter type ticket_channel add value if not exists 'phone';

-- ---------------------------------------------------------------- groups
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);
create unique index if not exists idx_groups_name on public.groups (lower(name));
insert into public.groups (name) values ('Billing'), ('Technical'), ('General') on conflict do nothing;

-- ---------------------------------------------------------- ticket types
create table if not exists public.ticket_types (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);
create unique index if not exists idx_ticket_types_name on public.ticket_types (lower(name));
insert into public.ticket_types (name) values ('Question'), ('Incident'), ('Problem'), ('Feature request'), ('Refund') on conflict do nothing;

alter table public.tickets add column if not exists group_id uuid references public.groups (id) on delete set null;
alter table public.tickets add column if not exists type_id uuid references public.ticket_types (id) on delete set null;
alter table public.tickets add column if not exists created_by uuid references public.profiles (id) on delete set null;
create index if not exists idx_tickets_group on public.tickets (group_id);
create index if not exists idx_tickets_created on public.tickets (created_at desc);

-- ------------------------------------------------------------- audit log
-- Every change made through the Kestrel API: who, what, before -> after.
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  entity text not null,          -- ticket | contact | company | article | ai_agent | ...
  entity_id text not null,
  action text not null,          -- create | update | delete | reply | note | import | ...
  actor_id uuid references public.profiles (id) on delete set null,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_audit_entity on public.audit_log (entity, entity_id, created_at desc);
create index if not exists idx_audit_created on public.audit_log (created_at desc);

-- ---------------------------------------------------- article templates
create table if not exists public.article_templates (
  id uuid primary key default gen_random_uuid(),
  title text not null unique,
  folder text,
  body text not null,
  sort int not null default 0
);
insert into public.article_templates (title, folder, body, sort) values
 ('Resetting your password', 'Account', 'Open the sign-in page and choose "Forgot password". Enter the email on your account and we will send a reset link that works for 30 minutes. If the email does not arrive, check your spam folder or ask us to resend it.', 1),
 ('Updating your profile details', 'Account', 'Go to Settings → Profile. You can change your name, photo, time zone and notification preferences there. Changes save as soon as you leave each field.', 2),
 ('Replacing the logo on your account', 'Account', 'Admins can upload a new logo under Settings → Branding. Use a PNG or SVG at least 256px wide. The new logo appears on your portal and outgoing emails within a few minutes.', 3),
 ('Ways to reach our team', 'Getting started', 'Email us, use the chat on our site, or call during working hours. For anything urgent, mention "urgent" in the subject so it is prioritised.', 4),
 ('Our emails are landing in spam', 'Troubleshooting', 'Add our sending address to your contacts or safe-sender list. If you use a company mail server, ask your IT team to allow our domain. Marking one message as "not spam" also helps future ones arrive in the inbox.', 5)
on conflict (title) do nothing;

alter table public.articles add column if not exists template_id uuid references public.article_templates (id) on delete set null;

-- -------------------------------------------------------------- AI agents
create table if not exists public.ai_agents (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  active boolean not null default false,
  context text not null default '' check (char_length(context) <= 500),
  instructions text not null default '' check (char_length(instructions) <= 500),
  config jsonb not null default '{"languages":["English"],"tone":"Friendly","length":"Short","fallback":"I''m not sure about that one yet. Could you rephrase, or ask for a person?","handoffAfter":2,"handoffMsg":"Let me bring in someone from our team. They''ll reply here and by email.","displayName":"Ava","avatar":"🦉"}'::jsonb,
  channels jsonb not null default '{"web":false}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists trg_ai_agents_updated on public.ai_agents;
create trigger trg_ai_agents_updated before update on public.ai_agents for each row execute function public.set_updated_at();

create table if not exists public.ai_knowledge (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.ai_agents (id) on delete cascade,
  kind text not null check (kind in ('url', 'file', 'qa', 'article')),
  title text not null,            -- url / file name / question / article title
  content text not null default '', -- fetched page text / file text / answer
  url text,
  article_id uuid references public.articles (id) on delete cascade,
  storage_path text,
  size_bytes bigint,
  status text not null default 'ready' check (status in ('ready', 'stored', 'error')),
  error text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_ai_knowledge_agent on public.ai_knowledge (agent_id, kind);
create unique index if not exists idx_ai_knowledge_article on public.ai_knowledge (agent_id, article_id) where article_id is not null;

create table if not exists public.ai_workflow_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text not null,
  trigger text not null,
  steps jsonb not null,
  sort int not null default 0
);
insert into public.ai_workflow_templates (name, description, trigger, steps, sort) values
 ('Order status', 'When a customer asks where their order is', 'Customer asks where their order or delivery is',
  '[{"type":"collect","text":"What is your order number?"},{"type":"api","text":"Fetch tracking from the shipping provider"},{"type":"respond","text":"Here is the latest on your delivery."}]', 1),
 ('Cancel subscription', 'When a customer wants to stop their plan', 'Customer wants to cancel their subscription or plan',
  '[{"type":"collect","text":"Could you tell us why you are leaving?"},{"type":"respond","text":"Your plan will end at the close of this billing period."}]', 2),
 ('Update shipping address', 'When a customer needs to change where an order goes', 'Customer needs to change their delivery address',
  '[{"type":"collect","text":"What is the order number and the new address?"},{"type":"cond","text":"Has the order already shipped?"},{"type":"respond","text":"Done — your address is updated."}]', 3),
 ('Reset password', 'When a customer cannot sign in', 'Customer forgot their password or cannot sign in',
  '[{"type":"respond","text":"Use \"Forgot password\" on the sign-in page. The link lasts 30 minutes."}]', 4),
 ('Invoice copy', 'When a customer needs an invoice resent', 'Customer needs a copy of an invoice or receipt',
  '[{"type":"collect","text":"Which month is the invoice for?"},{"type":"api","text":"Look up the invoice in billing"},{"type":"respond","text":"Your invoice is on its way to your email."}]', 5),
 ('Talk to a person', 'When a customer asks for a human', 'Customer asks to speak with a human or agent',
  '[{"type":"handoff","text":"Connecting you with our team."}]', 6)
on conflict (name) do nothing;

create table if not exists public.ai_workflows (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.ai_agents (id) on delete cascade,
  template_id uuid references public.ai_workflow_templates (id) on delete set null,
  name text not null,
  description text not null default '',
  status text not null default 'draft' check (status in ('draft', 'live')),
  trigger text not null default '',
  steps jsonb not null default '[]'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_ai_workflows_agent on public.ai_workflows (agent_id);
drop trigger if exists trg_ai_workflows_updated on public.ai_workflows;
create trigger trg_ai_workflows_updated before update on public.ai_workflows for each row execute function public.set_updated_at();

create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.ai_agents (id) on delete cascade,
  channel text not null default 'test' check (channel in ('test', 'web')),
  visitor_name text,
  visitor_email text,
  misses int not null default 0,
  handed_over boolean not null default false,
  ticket_id uuid references public.tickets (id) on delete set null,
  started_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_ai_conv_agent on public.ai_conversations (agent_id, created_at desc);

create table if not exists public.ai_messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  role text not null check (role in ('user', 'bot', 'system')),
  body text not null,
  source jsonb,                   -- what produced a bot answer: {kind, id, title}
  created_at timestamptz not null default now()
);
create index if not exists idx_ai_messages_conv on public.ai_messages (conversation_id, id);

-- ------------------------------------------------------------------ RLS
do $$
declare t text;
begin
  foreach t in array array['groups','ticket_types','audit_log','article_templates','ai_agents','ai_knowledge',
                           'ai_workflow_templates','ai_workflows','ai_conversations','ai_messages']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using (true)', t || '_select', t);
  end loop;
  -- staff can write these
  foreach t in array array['ai_agents','ai_knowledge','ai_workflows','ai_conversations','ai_messages']
  loop
    execute format('drop policy if exists %I on public.%I', t || '_write', t);
    execute format('create policy %I on public.%I for all to authenticated using (true) with check (true)', t || '_write', t);
  end loop;
  -- admins manage lookups
  foreach t in array array['groups','ticket_types','article_templates','ai_workflow_templates']
  loop
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t || '_admin', t);
  end loop;
end $$;

-- audit log: anyone signed in can append; nobody edits history
drop policy if exists audit_log_insert on public.audit_log;
create policy audit_log_insert on public.audit_log for insert to authenticated with check (actor_id = auth.uid());

-- ------------------------------------------------- file storage bucket
insert into storage.buckets (id, name, public, file_size_limit)
values ('knowledge', 'knowledge', false, 10485760)
on conflict (id) do nothing;
