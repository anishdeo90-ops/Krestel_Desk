# Kestrel Desk

A helpdesk for support teams, built to replace Freshdesk. Customer emails become tickets, agents reply from the app, and every reply lands back in the customer's own email thread.

Built with Next.js 15 (App Router), React 19 and Supabase (Postgres with row-level security). Email runs through Gmail via Composio. Orders come from Shopify.

## Features

- **Email ticketing.** The support Gmail inbox is checked every 2 minutes:
  - A new email becomes a ticket.
  - Replies are added to their ticket in order.
  - Quoted history is split off, so each message shows on its own.
- **Replies** go out from the support address inside the customer's Gmail thread. The reply box has:
  - Cc and Bcc
  - one attachment per email (up to 10 MB)
  - canned responses with placeholders such as `{{contact.first_name}}`
  - a default reply that is filled in when Reply opens
- **Forward** sends a conversation to someone else (for example a courier) without copying the customer.
- **Dashboard** counts tickets the way Freshdesk does: Unresolved, Overdue, Due today, Open, On hold and Unassigned. It also has today's trend and agent workload.
- **Ticket list:**
  - Freshdesk-style filters: several choices for agents, groups, status, priority, type, source, tags and companies, plus date filters for created, closed, resolved and both due times.
  - Sorting, CSV export and bulk actions.
- **Ticket page:**
  - the list on the left, with previous and next buttons
  - Star, Reply, Note, Forward and Close
  - tags
  - SLA due times
  - a contact panel with the customer's recent tickets
  - a live **Shopify orders** panel
- **Automatic type.** New tickets get a type guessed from their words (`lib/ticket-type-guess.ts`). Agents can change it.
- **Automation:**
  - the first agent to reply is assigned the ticket
  - a customer reply reopens a resolved ticket
  - SLA deadlines follow the ticket's priority
- **Knowledge base**, **AI agents** with a public chat page, contacts and companies.
- **Multiple organizations.** Each organization's data is kept apart by row-level security.
- **Audit log.** Every change made through the API is recorded.
- **Installable app.** It's a PWA, with an Install button inside the app.

## Setup

1. Install Node.js 22 or newer, then run:
   ```
   npm install
   ```
2. Create a Supabase project and run the SQL files in `supabase/migrations/` in order (`0001` → `0011`).
3. Create a `.env` file in the project folder. **Never commit it.** It needs these settings:

   | Variable | What it is |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase project URL and public key |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase server key (server only) |
   | `COMPOSIO_API_KEY`, `COMPOSIO_USER_ID` | Composio account |
   | `COMPOSIO_GMAIL_CONNECTED_ACCOUNT_ID`, `COMPOSIO_GMAIL_ACCOUNT_EMAIL` | The connected support Gmail inbox |
   | `INGEST_SECRET` | Secret for triggering an inbox check by hand (`/api/ingest`) |
   | `FRESHDESK_DOMAIN`, `FRESHDESK_API_KEY` | Optional. Only needed to import from Freshdesk |

   Shopify is connected inside the app, in **Settings → Shopify**. The credentials are stored on the server.
4. Start the app:
   ```
   npm run dev      # development, http://localhost:3005
   npm run build && npm start   # production
   ```

## Checks

```
npm run typecheck
npm test
```

## Project layout

```
app/(app)/      pages: dashboard, tickets, contacts, companies, kb, ai, settings
app/api/        one route per action (all writes are validated and audited)
components/     shared UI (kit, shell, forms, records)
lib/            ticket rules, email ingest, Gmail/Composio, Shopify, AI engine
supabase/       database migrations
```

## Hosting

The production copy runs on an office Mac mini with `npm run build && npm start` on port 3005. It's published to the internet through an ngrok tunnel.

To deploy, copy the changed files to the Mac, build there, then restart the server.
