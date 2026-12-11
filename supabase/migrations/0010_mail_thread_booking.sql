-- File only. Apply after review. Allows staff to tag a specific booking/advert to a conversation
-- or dismiss an auto-detected booking (empty string). Mail runs safely without this migration.
alter table public.mail_thread_meta
  add column booking_reference text check (booking_reference is null or char_length(booking_reference) <= 64),
  add column booking_tagged_by text references public.staff(email) on delete set null,
  add column booking_tagged_at timestamptz;
