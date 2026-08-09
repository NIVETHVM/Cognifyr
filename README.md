# AI-Powered Support Ticket Management System

Full-stack support ticket platform with role-based access (Customer / Agent / Admin) and an AI triage layer that classifies, prioritizes, summarizes, and drafts replies for incoming tickets, grounded in admin-defined business rules.

## Tech stack

- **Frontend:** React 19 + TypeScript + Vite, React Router
- **Backend:** Node.js + Express, hand-written REST API
- **Database:** PostgreSQL (works with Neon, Render, Railway, Supabase, or local Postgres)
- **Auth:** JWT + bcrypt, implemented directly in Express (no third-party auth service)
- **AI:** Gemini (Google AI API), called server-side from Express so the key never reaches the browser
- **Hosting:** Vercel/Netlify (frontend) + Render/Railway/Fly.io (backend) + Neon/Render (Postgres)

## Architecture

```
React SPA  --(fetch, JWT in Authorization header)-->  Express REST API  -->  PostgreSQL
                                                              |
                                                              +-- POST /api/ai/tickets/:id/analyze
                                                                    |
                                                                    +- loads ticket + admin_ai_rules from DB
                                                                    +- calls Gemini with rules injected into the prompt
                                                                    +- parses structured JSON response
                                                                    +- writes a new row to ai_recommendations
```

Every AI run is stored as a **new row**, never overwritten, so recommendation history and reviewer decisions (accept/reject/override) are auditable via `activity_logs`.

## Project structure

```
/                     React frontend (Vite)
  src/lib/api.ts       typed fetch client for the Express API
  src/context/         JWT-based auth context
  src/pages/           Dashboard, TicketList, TicketDetail, NewTicket, AdminRules

/server                Express backend
  src/index.js         app entry
  src/db.js            Postgres connection pool
  src/middleware/auth.js   JWT verification + role guard middleware
  src/routes/          auth, tickets, ai, adminRules, users
  schema.sql           Postgres schema (run this first)
```

## Setup

### 1. Provision Postgres
Any Postgres works — easiest is a free instance on [Neon](https://neon.tech) or [Render](https://render.com). Copy the connection string.

### 2. Apply the schema
```bash
psql "$DATABASE_URL" -f server/schema.sql
```

### 3. Configure and run the backend
```bash
cd server
cp .env.example .env
# fill in DATABASE_URL, a random JWT_SECRET, and GEMINI_API_KEY
npm install
npm run dev
# server listens on http://localhost:4000
```

### 4. Configure and run the frontend
```bash
cd ..
cp .env.example .env
# VITE_API_URL=http://localhost:4000 (or your deployed backend URL)
npm install
npm run dev
```

### 5. Promote a user to agent/admin
New signups default to `customer`. Manually update the `role` column in the `users` table for test accounts:
```sql
update users set role = 'agent' where email = 'agent@example.com';
update users set role = 'admin' where email = 'admin@example.com';
```

### 6. Deploy
- **Backend:** push `server/` to Render/Railway/Fly.io as a Node web service. Set `DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY` as environment variables there.
- **Frontend:** push the repo root to Vercel/Netlify. Set `VITE_API_URL` to your deployed backend's public URL.

## Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `DATABASE_URL` | server `.env` | Postgres connection string |
| `JWT_SECRET` | server `.env` | Signs/verifies auth tokens — use a long random string |
| `GEMINI_API_KEY` | server `.env` | Gemini API key, server-side only, never exposed to the browser |
| `PORT` | server `.env` | Express port (default 4000) |
| `VITE_API_URL` | frontend `.env` | Public URL of the deployed Express backend |

## Core logic notes

- **Access control** is enforced in Express route handlers (`assertOwnershipOrStaff` in `server/src/routes/tickets.js`), backed by JWT-derived `req.user`. Every ticket, message, and activity-log route checks ownership/role before returning data — verified with a live test: a second customer gets a `403` and an empty list when attempting to access another customer's ticket, even by guessing the ticket ID directly.
- **Ticket status transitions** are validated centrally (`VALID_TRANSITIONS` map in `server/src/routes/tickets.js`), not scattered across UI buttons — invalid transitions return `400` from the API itself.
- **AI prioritization** is rules-first: active `admin_ai_rules` rows are loaded from Postgres and serialized into the LLM's system prompt as hard constraints; the model is instructed to cite the matching rule in its `reasoning` field.
- **Human-in-the-loop**: AI output is always `pending` until an agent/admin accepts, rejects, or overrides it via dedicated endpoints; every decision is logged to `activity_logs`.
- **Internal notes** are filtered server-side — the `GET /api/tickets/:id/messages` handler only includes `is_internal_note = true` rows when the requester is staff, so a customer can never receive them even via a malformed request.

## Testing performed

The full flow was run end-to-end against a live Postgres instance and Express server during development: signup/login for customer/agent/admin roles, ticket creation, cross-customer access denial (403 + empty list), internal-note visibility filtering, valid and invalid status transitions, admin rule creation, and dashboard metrics aggregation. All passed as expected.

## Limitations

- No email notifications on ticket updates.
- No SLA countdown automation yet (`sla_due_at` column exists but nothing computes/enforces it).
- Single AI provider (Gemini), no fallback if the API is down.
- No refresh-token rotation — JWTs are long-lived (7 days) for simplicity.

## Future improvements

- WebSocket or polling-based real-time ticket updates.
- SLA breach alerts and auto-escalation.
- Sentiment trend analytics per customer.
- Refresh tokens + shorter-lived access tokens.
