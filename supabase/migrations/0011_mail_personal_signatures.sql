-- File only. Apply after review. Allows each staff member answering a shared mailbox to keep their own
-- email signature (name, role, WhatsApp) while falling back to the mailbox signature when left blank.
create table public.mail_member_signatures (
  mailbox_id uuid not null references public.staff_mailboxes(id) on delete cascade,
  staff_email text not null references public.staff(email) on delete cascade,
  signature text not null default '' check (char_length(signature) <= 2000),
  updated_at timestamptz not null default now(),
  primary key (mailbox_id, staff_email)
);
alter table public.mail_member_signatures enable row level security;
revoke all on public.mail_member_signatures from anon, authenticated;
grant all on public.mail_member_signatures to service_role;
