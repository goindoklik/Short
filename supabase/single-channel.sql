-- Enforce one YouTube channel per signed-in user.
-- Safe to run when each user currently has at most one row in public.channels.
create unique index if not exists channels_one_per_user_idx
on public.channels(user_id);
