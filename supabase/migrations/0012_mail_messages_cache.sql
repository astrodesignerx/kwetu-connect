-- Mail message header cache for instant /mail loads without blocking on live IMAP.
-- Synced by the 5-minute mail-watch cron and live IMAP reads. Apply after review.
create table public.mail_folder_cache (
  mailbox_id uuid primary key references public.staff_mailboxes(id) on delete cascade,
  boxes jsonb not null default '[]'::jsonb,
  inbox_path text not null default 'INBOX',
  unread_count integer not null default 0,
  inbox_total integer not null default 0,
  uid_validity text,
  highest_uid integer not null default 0,
  synced_at timestamptz not null default now()
);

create table public.mail_messages_cache (
  mailbox_id uuid not null references public.staff_mailboxes(id) on delete cascade,
  folder text not null check (char_length(folder) between 1 and 200),
  uid integer not null check (uid >= 1),
  from_name text not null default '',
  from_address text not null default '',
  to_json jsonb not null default '[]'::jsonb,
  cc_json jsonb not null default '[]'::jsonb,
  subject text not null default '(no subject)',
  snippet text not null default '',
  sent_at timestamptz,
  seen boolean not null default false,
  flagged boolean not null default false,
  answered boolean not null default false,
  has_attachments boolean not null default false,
  message_id text,
  updated_at timestamptz not null default now(),
  primary key (mailbox_id, folder, uid)
);

create index mail_messages_cache_folder_uid on public.mail_messages_cache (mailbox_id, folder, uid desc);
create index mail_messages_cache_flagged on public.mail_messages_cache (mailbox_id, flagged) where flagged = true;

alter table public.mail_folder_cache enable row level security;
alter table public.mail_messages_cache enable row level security;
revoke all on public.mail_folder_cache, public.mail_messages_cache from anon, authenticated;
grant all on public.mail_folder_cache, public.mail_messages_cache to service_role;
