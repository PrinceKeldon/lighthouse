-- Phase 2 — Field-level encryption (ADR-005).
--
-- DO NOT APPLY. This migration is gated: it may only be applied as
-- part of the Phase 2 rollout, before any public app store release
-- beyond closed beta (ADR-004's trigger), and only after the restore
-- rehearsal in ADR-005 §6 has passed on a staging project.
--
-- The guard block in §0 enforces this: the file raises an error
-- unless the guard is deliberately removed by the operator applying
-- it. Removing the guard is the act of deciding Phase 2 is go.
--
-- Design (ADR-005): server-managed envelope encryption. Per-user
-- Data Encryption Keys (DEKs), wrapped by a Key Encryption Key (KEK)
-- held in Supabase Vault, applied with pgcrypto inside SECURITY
-- DEFINER functions. This REVISES ADR-003's mechanism: Supabase now
-- lists pgsodium as pending deprecation and does not recommend its
-- Transparent Column Encryption for new work — Vault + pgcrypto is
-- the recommended route as of Dec 2026.
--
-- Additive only: new columns, new tables, new functions. The `text`
-- column is NOT dropped here. The app keeps writing plaintext
-- (version 0) until the client gate (ENTRY_ENCRYPTION_ENABLED in
-- src/lib/entryEncryption.ts) is flipped in a later release, then
-- dual-writes, then backfills (ADR-005 §5). Applying this file alone
-- changes no user-visible behaviour and encrypts nothing by itself.

-- ─────────────────────────────────────────────
-- §0. Gate — remove deliberately to apply.
-- ─────────────────────────────────────────────
do $$
begin
  raise exception
    'Phase 2 gate: this migration must not be applied until ADR-004''s trigger is met (before any public release beyond closed beta) and the restore rehearsal in ADR-005 §6 has passed. Remove this guard block deliberately when that is true.';
end $$;

-- ─────────────────────────────────────────────
-- §1. Extensions.
--    pgcrypto: column encryption primitives.
--    supabase_vault: the KEK store. Enable in the dashboard
--    (Database → Extensions) first if this statement fails; it is a
--    no-op when Vault is already enabled.
-- ─────────────────────────────────────────────
create extension if not exists pgcrypto;
create extension if not exists "supabase_vault" cascade;

-- ─────────────────────────────────────────────
-- §2. Key Encryption Key (KEK), versioned, in Vault.
--    Generated inside the database (never leaves Supabase's backend
--    in plaintext) and stored with vault.create_secret. The name is
--    versioned so rotation (§5) is a new secret, not an overwrite.
-- ─────────────────────────────────────────────
do $$
declare
  kek_name text := 'lighthouse_entry_kek_v1';
  kek_value text;
begin
  if not exists (
    select 1 from vault.decrypted_secrets where name = kek_name
  ) then
    kek_value := encode(gen_random_bytes(32), 'base64');
    perform vault.create_secret(
      kek_value,
      kek_name,
      'Lighthouse entry-text KEK v1 — wraps per-user DEKs. Never read outside SECURITY DEFINER functions.'
    );
  end if;
end $$;

-- KEK inventory — the restore runbook starts here, not from memory.
create table if not exists public.encryption_key_versions (
  version integer primary key,
  kek_name text not null unique,
  created_at timestamptz not null default now(),
  retired_at timestamptz,
  notes text
);

insert into public.encryption_key_versions (version, kek_name, notes)
values (1, 'lighthouse_entry_kek_v1', 'Initial KEK (ADR-005).')
on conflict (version) do nothing;

alter table public.encryption_key_versions enable row level security;
-- No policies for anon/authenticated: the inventory is operator
-- knowledge, readable only via the dashboard / service role.

-- ─────────────────────────────────────────────
-- §3. Per-user Data Encryption Keys (DEKs), wrapped by the KEK.
--    dek_cipher = pgp_sym_encrypt(DEK, KEK). The DEK plaintext exists
--    only transiently inside SECURITY DEFINER functions.
--    RLS enabled with NO policies: direct access is denied outright,
--    even to the owning user — only the functions in §6 touch it.
-- ─────────────────────────────────────────────
create table if not exists public.user_encryption_keys (
  user_id uuid primary key references auth.users(id) on delete cascade,
  dek_cipher bytea not null,
  key_version integer not null default 1 references public.encryption_key_versions(version),
  created_at timestamptz not null default now(),
  rotated_at timestamptz
);

alter table public.user_encryption_keys enable row level security;

revoke all on table public.user_encryption_keys from anon, authenticated;

-- ─────────────────────────────────────────────
-- §4. Entries — additive columns only.
--    text_cipher: pgp_sym_encrypted entry text (version 1 rows).
--    encryption_version: 0 = plaintext legacy (ADR-004 baseline),
--    1 = field-level encrypted. The `text` column stays until the
--    backfill completes and a later migration removes it.
-- ─────────────────────────────────────────────
alter table public.entries
  add column if not exists text_cipher bytea,
  add column if not exists encryption_version smallint not null default 0;

-- ─────────────────────────────────────────────
-- §5. Audit log — key-lifecycle events only.
--    Actions: dek_provisioned, kek_rotated, dek_rewrapped,
--    backfill_batch (with row counts). NEVER entry ids, NEVER
--    content, NEVER plaintext. Append-only: no UPDATE/DELETE
--    policies, inserts only from SECURITY DEFINER functions.
-- ─────────────────────────────────────────────
create table if not exists public.encryption_audit_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  action text not null,
  key_version integer,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.encryption_audit_log enable row level security;

revoke all on table public.encryption_audit_log from anon, authenticated;

-- ─────────────────────────────────────────────
-- §6. SECURITY DEFINER helpers — the only path to a DEK or to
--    plaintext besides the legacy `text` column. Each resolves the
--    CALLER's key via auth.uid(); a caller can never ask for another
--    user's DEK, because the lookup is keyed on auth.uid(), not on a
--    parameter.
-- ─────────────────────────────────────────────

-- Read the current KEK from Vault (inside the function only — the
-- value is never returned to a caller).
create or replace function public.lighthouse_current_kek()
returns text
language plpgsql
security definer
set search_path = public, vault
as $$
declare
  kek_name text;
  kek_value text;
begin
  select k.kek_name into kek_name
  from public.encryption_key_versions k
  where k.retired_at is null
  order by k.version desc
  limit 1;

  if kek_name is null then
    raise exception 'No active entry-text KEK (ADR-005).';
  end if;

  select s.decrypted_secret into kek_value
  from vault.decrypted_secrets s
  where s.name = kek_name;

  if kek_value is null then
    raise exception 'Entry-text KEK % is missing from Vault.', kek_name;
  end if;

  return kek_value;
end;
$$;

revoke execute on function public.lighthouse_current_kek() from public;

-- Provision the caller's DEK if missing (lazy, on first encrypted
-- write). Idempotent: a second call is a no-op.
create or replace function public.provision_user_dek()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  kek text;
  dek text;
  current_version integer;
begin
  if exists (
    select 1 from public.user_encryption_keys where user_id = auth.uid()
  ) then
    return;
  end if;

  kek := public.lighthouse_current_kek();
  dek := encode(gen_random_bytes(32), 'base64');

  select version into current_version
  from public.encryption_key_versions
  where retired_at is null
  order by version desc
  limit 1;

  insert into public.user_encryption_keys (user_id, dek_cipher, key_version)
  values (
    auth.uid(),
    pgp_sym_encrypt(dek, kek),
    current_version
  );

  insert into public.encryption_audit_log (user_id, action, key_version, detail)
  values (auth.uid(), 'dek_provisioned', current_version, '{"source": "provision_user_dek"}'::jsonb);
end;
$$;

revoke execute on function public.provision_user_dek() from public;
grant execute on function public.provision_user_dek() to authenticated;

-- Encrypt entry text with the caller's DEK. Provisions the DEK first
-- if the caller has none. pgp_sym_encrypt derives a fresh random
-- session key per call (AES-256), so no nonce management is needed
-- at this layer.
create or replace function public.encrypt_entry_text(p_text text)
returns bytea
language plpgsql
security definer
set search_path = public
as $$
declare
  kek text;
  dek text;
begin
  perform public.provision_user_dek();

  kek := public.lighthouse_current_kek();

  select pgp_sym_decrypt(u.dek_cipher, kek) into dek
  from public.user_encryption_keys u
  where u.user_id = auth.uid();

  if dek is null then
    raise exception 'No DEK for caller (ADR-005).';
  end if;

  return pgp_sym_encrypt(p_text, dek);
end;
$$;

revoke execute on function public.encrypt_entry_text(text) from public;
grant execute on function public.encrypt_entry_text(text) to authenticated;

-- Decrypt entry ciphertext with the caller's DEK.
create or replace function public.decrypt_entry_text(p_cipher bytea)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  kek text;
  dek text;
begin
  kek := public.lighthouse_current_kek();

  select pgp_sym_decrypt(u.dek_cipher, kek) into dek
  from public.user_encryption_keys u
  where u.user_id = auth.uid();

  if dek is null then
    raise exception 'No DEK for caller (ADR-005).';
  end if;

  return pgp_sym_decrypt(p_cipher, dek);
end;
$$;

revoke execute on function public.decrypt_entry_text(bytea) from public;
grant execute on function public.decrypt_entry_text(bytea) to authenticated;

-- ─────────────────────────────────────────────
-- §7. What this migration deliberately does NOT do.
--    - It does not backfill or re-encrypt any existing row.
--    - It does not change get_remember_entry (a v2 that decrypts
--      version-1 rows is part of the cutover, ADR-005 §5 step 4).
--    - It does not drop, rename or empty entries.text.
--    - It does not change any RLS policy on entries/strengths/
--      subscriptions.
--    Applying it alone changes no user-visible behaviour.
-- ─────────────────────────────────────────────
