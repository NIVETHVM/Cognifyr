-- ============================================================
-- AI Support Ticket System — Schema (Express + PostgreSQL)
-- Run against any Postgres instance (Neon, Render, Railway, local, etc.)
-- ============================================================

create extension if not exists "uuid-ossp";

create table users (
  id uuid primary key default uuid_generate_v4(),
  full_name text not null,
  email text not null unique,
  password_hash text not null,
  role text not null check (role in ('customer','agent','admin')) default 'customer',
  customer_type text check (customer_type in ('free','paid','vip','enterprise')) default 'free',
  created_at timestamptz default now()
);

create table tickets (
  id uuid primary key default uuid_generate_v4(),
  customer_id uuid not null references users(id) on delete cascade,
  title text not null,
  description text not null,
  status text not null check (status in ('Open','In Progress','Waiting for Customer','Resolved','Closed')) default 'Open',
  priority text check (priority in ('Low','Medium','High','Critical')) default 'Medium',
  category text check (category in ('Billing','Technical','Account','Refund','Feature Request','Security','Other')) default 'Other',
  product_module text,
  assigned_agent_id uuid references users(id),
  sla_due_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table ticket_messages (
  id uuid primary key default uuid_generate_v4(),
  ticket_id uuid not null references tickets(id) on delete cascade,
  sender_id uuid not null references users(id),
  message text not null,
  is_internal_note boolean default false,
  created_at timestamptz default now()
);

create table ticket_assignments (
  id uuid primary key default uuid_generate_v4(),
  ticket_id uuid not null references tickets(id) on delete cascade,
  agent_id uuid not null references users(id),
  assigned_by uuid not null references users(id),
  assigned_at timestamptz default now()
);

create table ai_recommendations (
  id uuid primary key default uuid_generate_v4(),
  ticket_id uuid not null references tickets(id) on delete cascade,
  suggested_priority text,
  suggested_category text,
  summary text,
  suggested_reply text,
  next_action text,
  reasoning text,
  confidence numeric,
  status text check (status in ('pending','accepted','rejected','overridden')) default 'pending',
  reviewed_by uuid references users(id),
  created_at timestamptz default now()
);

create table admin_ai_rules (
  id uuid primary key default uuid_generate_v4(),
  rule_type text not null check (rule_type in (
    'business_impact','customer_type','urgent_keyword','sla',
    'product_module','sentiment','revenue_impact','security_compliance'
  )),
  condition text not null,
  resulting_priority text check (resulting_priority in ('Low','Medium','High','Critical')),
  weight int default 1,
  is_active boolean default true,
  created_by uuid references users(id),
  created_at timestamptz default now()
);

create table activity_logs (
  id uuid primary key default uuid_generate_v4(),
  actor_id uuid references users(id),
  ticket_id uuid references tickets(id) on delete cascade,
  action text not null,
  details jsonb,
  created_at timestamptz default now()
);

create index idx_tickets_customer on tickets(customer_id);
create index idx_tickets_agent on tickets(assigned_agent_id);
create index idx_messages_ticket on ticket_messages(ticket_id);
create index idx_ai_rec_ticket on ai_recommendations(ticket_id);
