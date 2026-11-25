-- =============================================================
-- PORTFOLIO – skema Supabase
-- Jalankan seluruh file ini di Supabase > SQL Editor (aman dijalankan ulang).
-- Semua nama memakai awalan "portfolio_", jadi bisa dipasang di project
-- Supabase yang sama dengan website lain (mis. tajen85) tanpa bentrok.
--
-- Isi:
--   * portfolio_admins           : daftar email admin (dikelola dari SQL Editor)
--   * portfolio_content          : seluruh konten website (1 baris JSON)
--   * portfolio_content_history  : riwayat versi konten (otomatis, untuk dipulihkan)
--   * portfolio_messages         : pesan dari formulir kontak
--   * bucket storage "portfolio-media" : gambar & file yang diunggah admin
-- =============================================================

-- ---------- Admin ----------
create table if not exists public.portfolio_admins (
  email text primary key,
  created_at timestamptz not null default now()
);
alter table public.portfolio_admins enable row level security;
-- Tanpa policy: tabel ini tidak bisa dibaca/ditulis lewat API.

create or replace function public.portfolio_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.portfolio_admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
grant execute on function public.portfolio_is_admin() to anon, authenticated;

-- ---------- Konten ----------
create table if not exists public.portfolio_content (
  id int primary key default 1 check (id = 1),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table public.portfolio_content enable row level security;

drop policy if exists "portfolio content public read" on public.portfolio_content;
create policy "portfolio content public read" on public.portfolio_content
  for select using (true);
drop policy if exists "portfolio content admin insert" on public.portfolio_content;
create policy "portfolio content admin insert" on public.portfolio_content
  for insert to authenticated with check (public.portfolio_is_admin());
drop policy if exists "portfolio content admin update" on public.portfolio_content;
create policy "portfolio content admin update" on public.portfolio_content
  for update to authenticated using (public.portfolio_is_admin()) with check (public.portfolio_is_admin());

-- ---------- Riwayat versi ----------
create table if not exists public.portfolio_content_history (
  id bigint generated always as identity primary key,
  data jsonb not null,
  saved_at timestamptz not null default now(),
  saved_by text
);
alter table public.portfolio_content_history enable row level security;
drop policy if exists "portfolio history admin read" on public.portfolio_content_history;
create policy "portfolio history admin read" on public.portfolio_content_history
  for select to authenticated using (public.portfolio_is_admin());

create or replace function public.portfolio_keep_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.portfolio_content_history (data, saved_at, saved_by)
  values (old.data, old.updated_at, old.updated_by);
  -- simpan 50 versi terakhir saja
  delete from public.portfolio_content_history
  where id in (select id from public.portfolio_content_history order by id desc offset 50);
  return new;
end;
$$;
drop trigger if exists portfolio_content_history on public.portfolio_content;
create trigger portfolio_content_history
  before update on public.portfolio_content
  for each row execute function public.portfolio_keep_history();

-- ---------- Pesan kontak ----------
create table if not exists public.portfolio_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  email text not null check (char_length(email) between 5 and 200),
  subject text check (subject is null or char_length(subject) <= 200),
  message text not null check (char_length(message) between 10 and 3000),
  status text not null default 'new' check (status in ('new', 'read', 'replied', 'archived')),
  reply text,
  replied_at timestamptz,
  fingerprint text,
  created_at timestamptz not null default now()
);
create index if not exists portfolio_messages_created_idx on public.portfolio_messages (created_at desc);
alter table public.portfolio_messages enable row level security;
drop policy if exists "portfolio messages admin all" on public.portfolio_messages;
create policy "portfolio messages admin all" on public.portfolio_messages
  for all to authenticated using (public.portfolio_is_admin()) with check (public.portfolio_is_admin());

-- Pengunjung mengirim pesan lewat fungsi ini (bukan insert langsung), dengan batas kiriman.
create or replace function public.portfolio_submit_message(
  p_name text, p_email text, p_subject text, p_message text, p_fingerprint text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id uuid;
begin
  if p_email !~* '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'invalid_email';
  end if;
  if p_fingerprint is not null and (
    select count(*) from public.portfolio_messages
    where fingerprint = p_fingerprint and created_at > now() - interval '10 minutes'
  ) >= 3 then
    raise exception 'rate_limited';
  end if;
  if (select count(*) from public.portfolio_messages where created_at > now() - interval '1 hour') >= 40 then
    raise exception 'rate_limited';
  end if;
  insert into public.portfolio_messages (name, email, subject, message, fingerprint)
  values (trim(p_name), trim(p_email), nullif(trim(coalesce(p_subject, '')), ''), trim(p_message), p_fingerprint)
  returning id into new_id;
  return new_id;
end;
$$;
grant execute on function public.portfolio_submit_message(text, text, text, text, text) to anon, authenticated;

-- ---------- Storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio-media', 'portfolio-media', true, 15728640,
        array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml', 'application/pdf'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "portfolio media admin insert" on storage.objects;
create policy "portfolio media admin insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'portfolio-media' and public.portfolio_is_admin());
drop policy if exists "portfolio media admin update" on storage.objects;
create policy "portfolio media admin update" on storage.objects for update to authenticated
  using (bucket_id = 'portfolio-media' and public.portfolio_is_admin());
drop policy if exists "portfolio media admin delete" on storage.objects;
create policy "portfolio media admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'portfolio-media' and public.portfolio_is_admin());

-- ---------- Izin API ----------
-- Project Supabase baru tidak otomatis memberi izin tabel ke API.
-- Izin ini hanya "membuka pintu"; siapa boleh baca/tulis tetap diatur RLS di atas.
grant usage on schema public to anon, authenticated;
grant select on public.portfolio_content to anon, authenticated;
grant insert, update on public.portfolio_content to authenticated;
grant select on public.portfolio_content_history to authenticated;
grant select, update, delete on public.portfolio_messages to authenticated;

-- =============================================================
-- SETELAH MENJALANKAN FILE INI:
--   1. Authentication > Users > Add user > isi email + kata sandi admin
--      (centang "Auto Confirm User").
--   2. Daftarkan email itu sebagai admin:
--        insert into public.portfolio_admins (email) values ('email-anda@gmail.com');
--   3. Authentication > URL Configuration:
--        Site URL       : https://portfolio-willy-self.vercel.app
--        Redirect URLs  : https://portfolio-willy-self.vercel.app/admin/**
--      (dipakai link "Lupa kata sandi" di email)
-- =============================================================
