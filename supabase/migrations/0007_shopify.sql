-- One Shopify store per organization. Holds an app secret, so: RLS on and no policies;
-- only the server (service role) reads it, and the API never returns the secret or token.
create table if not exists public.shopify_settings (
  org_id           uuid primary key references public.organizations (id) on delete cascade,
  shop_domain      text not null check (shop_domain ~ '^[a-z0-9][a-z0-9-]*\.myshopify\.com$'),
  client_id        text not null,
  client_secret    text not null,
  access_token     text,
  token_expires_at timestamptz,
  updated_at       timestamptz not null default now()
);
alter table public.shopify_settings enable row level security;
