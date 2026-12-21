# ADR-005 — Phase 2 Field-Level Encryption Plan (Gated)

Status: **Proposed — gated, NOT in effect.** This ADR is the plan for
Phase 2. Nothing in it is built, applied, or live. The trigger is
ADR-004's gate: field-level encryption ships **before any public app
store release beyond closed beta**, and not before. Until that trigger
is met, the ADR-004 baseline stands and the honesty constraint below
stands with it.

Supersedes the *mechanism* of ADR-003 (Vault/pgsodium), not its
decision: server-managed envelope encryption, no user-held recovery
phrase, no permanent-loss failure mode. The guarantee ADR-003 chose
is unchanged; the way Supabase delivers it has moved since ADR-003
was written, and this ADR records the revisit ADR-004 asked for
("evaluate Supabase Vault/pgsodium, pgcrypto, application-level
encryption, or an external KMS based on real operational requirements
at that point").

## 1. What changed since ADR-003 (Dec 2026 revisit)

Supabase now lists **pgsodium as pending deprecation** and does not
recommend its Transparent Column Encryption for new work, citing
operational complexity and misconfiguration risk
(supabase.com/docs/guides/database/extensions/pgsodium). Supabase
**Vault is unaffected** — it is a separate extension, self-contained,
and its public API (`vault.secrets`, `vault.decrypted_secrets`) is
stable. The recommended column-encryption route on Supabase in
Dec 2026 is: **Vault for the key, pgcrypto for the column** (or
application-layer encryption). ADR-003's pgsodium route is therefore
rejected — not because the design was wrong, but because the
platform withdrew the primitive it stood on. (ADR-003's Sprint 0
history is consistent with this: the pgsodium/pgcrypto signature
issues that burned implementation cycles in Milestone 0 were an early
sign of the same operational fragility.)

## 2. Decision

Entry text is encrypted at rest with **server-managed envelope
encryption: per-user Data Encryption Keys (DEKs), wrapped by a
Key Encryption Key (KEK) held in Supabase Vault, applied with
pgcrypto inside SECURITY DEFINER functions**. No key material ever
reaches the client; no user-held recovery phrase; account recovery
(password reset, new device) still restores access to entries.

Concretely:

- **KEK** — one per key version, a random 32-byte key generated
  inside the database and stored with `vault.create_secret` under a
  versioned name (`lighthouse_entry_kek_v1`). It is never returned to
  any caller in plaintext; it is read only inside SECURITY DEFINER
  functions via the `vault.decrypted_secrets` view. Vault's root key
  lives in Supabase's backend, not in the database, so a database
  dump on its own contains only ciphertext.
- **DEK** — one per user, a random 32-byte key, stored in
  `user_encryption_keys.dek_cipher` wrapped with the current KEK
  (`pgp_sym_encrypt`, AES-256). Provisioned lazily on first encrypted
  write by `provision_user_dek()`. The DEK plaintext exists only
  transiently inside a SECURITY DEFINER function call.
- **Data** — `entries.text_cipher bytea` (nullable) plus
  `entries.encryption_version smallint NOT NULL DEFAULT 0`
  (0 = plaintext legacy, 1 = encrypted v1). The `text` column is NOT
  dropped in the migration; the cutover plan (§5) empties it row by
  row and a later migration removes it once no client reads it.
- **Functions** — `encrypt_entry_text(text) → bytea` and
  `decrypt_entry_text(bytea) → text`, both SECURITY DEFINER, both
  resolving the *caller's* DEK via `auth.uid()`. They are the only
  path to plaintext besides the legacy `text` column, and they are
  granted to `authenticated` only. `user_encryption_keys` has RLS
  enabled with **no** policies for `authenticated`/`anon` — direct
  reads of wrapped DEKs are denied outright.
- **Client** — `src/lib/entryEncryption.ts` is the single seam
  (gated OFF today). Write: `encryptEntryForStorage` → RPC →
  ciphertext. Read: `decryptEntryFromStorage` → RPC → plaintext.
  The client never holds a key. The gate fails closed: enabled
  without the server functions, it throws instead of writing
  plaintext labelled as encrypted.

## 3. Alternatives considered

- **pgsodium / Transparent Column Encryption (ADR-003's original
  mechanism).** Rejected: pending deprecation, not recommended for
  new work by Supabase. Reusing it would build the product's central
  trust claim on a primitive the platform is withdrawing.
- **Application-layer encryption in the Expo client.** Rejected:
  the key would have to live in the app (extractable) or be fetched
  per session (then the client holds it anyway). It also buys
  nothing over the RPC route while Lighthouse has no backend service
  of its own — the RPC route keeps keys server-side with the stack
  that already exists.
- **Application-layer encryption in an Edge Function.** Viable, and
  the honest alternative if Lighthouse grows a backend service for
  other reasons (e.g. the Play RTDN webhook for subscriptions).
  Not chosen now: it adds a runtime to operate for a job Postgres
  already does. Revisit if an Edge Function layer exists by Phase 2.
- **External KMS (AWS/GCP).** Rejected for Phase 2: real money, real
  operations, and no requirement it serves that Vault + pgcrypto
  does not. The envelope design keeps the KEK replaceable — moving
  it to a KMS later is a rotation event, not a redesign.
- **User-held recovery phrase / zero-knowledge (ADR-003's rejected
  alternative).** Rejection stands: a lost phrase is permanent,
  total loss of everything someone wrote about themselves — the exact
  catastrophic failure mode the Charter refuses. May be revisited as
  an opt-in "Advanced Privacy" mode, never as the default.

## 4. Key rotation

- **KEK rotation** (scheduled, e.g. yearly, or on suspicion of
  compromise): create `lighthouse_entry_kek_v2` in Vault, record it
  in `encryption_key_versions`, re-wrap every DEK with the new KEK
  (a `rewrap_dek` batch job — DEK plaintext is decrypted with the
  old KEK and re-encrypted with the new one inside a SECURITY
  DEFINER function). **Entries are NOT re-encrypted**: the DEK
  itself does not change, only its wrapping. This is the point of
  the envelope. Old KEK is retired (recorded in
  `encryption_key_versions.retired_at`) only after every DEK is
  re-wrapped and verified.
- **DEK rotation** (per user, on demand — e.g. after a support-led
  recovery): provision a new DEK for the user and re-encrypt that
  user's entries (version stays 1, `key_version` on the row notes
  the DEK generation). This is the expensive rotation and is not
  scheduled; it happens when there is a reason.
- **Audit logging** — `encryption_audit_log` records key-lifecycle
  events only: `dek_provisioned`, `kek_rotated`, `dek_rewrapped`,
  `backfill_batch` (with counts). Never entry ids, never content,
  never plaintext. Append-only: RLS enabled, no UPDATE/DELETE
  policies, inserts only from SECURITY DEFINER functions.

## 5. Rollout (dual-write, then cutover)

1. **Apply the migration** (file:
   `app/supabase/migrations/20261221000000_phase2_field_level_encryption.sql`).
   It is additive only: new columns, new tables, new functions. The
   app keeps writing plaintext (version 0). The file carries a guard
   that raises an error unless deliberately removed — applying it is
   a conscious act, not a `db push` accident.
2. **Flip the client gate** (`ENTRY_ENCRYPTION_ENABLED`) in a
   release, after the migration is verified on the live project.
   New writes go through `encrypt_entry_text`: `text_cipher` +
   version 1, with `text` written as `''` (the column is NOT NULL).
   Reads handle both versions.
3. **Backfill** legacy rows server-side (service role, batched,
   audit-logged per batch): encrypt each version-0 `text`, set
   `text_cipher` + version 1, set `text` to `''`. Verify by
   decrypting a sample and comparing.
4. **Update `get_remember_entry`** (and any other RPC reading
   `entries.text`) to a version that decrypts version-1 rows via
   `decrypt_entry_text` and still reads version-0 rows as-is, until
   the backfill completes.
5. **Verify, then claim.** Decrypt round-trip on a sample of real
   rows; confirm no version-0 rows remain; confirm a database dump
   contains no plaintext entry text. Only then does the privacy
   policy line change — and the in-app copy with it.
6. **Later migration** drops the `text` column once no client reads
   it. Not part of Phase 2.

## 6. Backup policy (the ADR-003 open line item, closed here)

- **Database backups** (PITR + pg_dump of the public schema) contain
  ciphertext only once the cutover completes — safe to store, safe
  to restore to the same project.
- **Vault secrets are NOT in pg_dump.** Restoring to a *different*
  project does not restore the ability to decrypt: the new project
  gets a new root key, and old secrets only decrypt once the old
  root key is copied over via the Management API — which works only
  while the old project is active. This matters concretely for
  Lighthouse: the live project was already recreated once (Dec
  2026, old project paused and unpausable). **Before cutover, the
  restore procedure must be rehearsed on a staging project**:
  dump, restore elsewhere, copy the root key, verify a decrypt.
  If the rehearsal fails, cutover does not proceed.
- **KEK inventory** is recorded in `encryption_key_versions`
  (name, version, created/retired timestamps) — the restore runbook
  starts there, not from memory.

## 7. Honesty constraint (ADR-004, restated — it still binds)

No user-facing copy, store listing, or privacy policy may claim
field-level or zero-knowledge protection until §5 step 5 is
complete and verified. The privacy policy (`app/privacy.tsx`)
already states the current position honestly ("Entry content is not
currently protected by additional field-level encryption beyond
these measures") — that sentence changes only in the same release
as the verified cutover, never before. The client gate
(`ENTRY_ENCRYPTION_ENABLED = false`) and the migration guard exist
to make an accidental claim impossible, not just unlikely.

## 8. Open items (for the Phase 2 build, not for this ADR)

- Exact KEK rotation cadence (yearly is the working assumption).
- The backfill batch job's implementation (Edge Function vs
  one-off SQL run from an operator machine).
- The `get_remember_entry` v2 RPC (see §5 step 4).
- Whether the widget payload (device-local SharedPreferences) needs
  any change: it holds the last Remember entry text in plaintext
  on the device. That is device-local storage, not server storage —
  it is outside this ADR's scope, but the privacy policy must not
  be read as covering it. Flagged, not decided.
