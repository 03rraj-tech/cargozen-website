-- CargoZen public registration inbox.
-- Only the Supabase Edge Function (using the service-role key) may write submissions.
create table if not exists public.form_submissions (
  id uuid primary key default gen_random_uuid(),
  form_type text not null check (form_type in ('customer','transporter')),
  payload jsonb not null,
  status text not null default 'new' check (status in ('new','reviewing','contacted','closed')),
  created_at timestamptz not null default now()
);

alter table public.form_submissions enable row level security;
revoke all on table public.form_submissions from anon, authenticated;
grant all on table public.form_submissions to service_role;

comment on table public.form_submissions is
'CargoZen customer and transport partner public form submissions. Review in Supabase Table Editor; never expose service-role credentials in a browser.';
