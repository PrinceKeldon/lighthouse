// Field-level encryption — client seam (trust track, Phase 2).
//
// GATE: OFF. ENTRY_ENCRYPTION_ENABLED is false and the encryption
// migration (app/supabase/migrations/
// 20261221000000_phase2_field_level_encryption.sql) is NOT applied to
// any project. Today every function here is a pass-through: entries
// are stored and read exactly as before, as plaintext, under the
// ADR-004 baseline (Auth + RLS + TLS + managed encryption at rest).
// Nothing in this module changes that, and no user-facing copy may
// claim otherwise — the honesty constraint (ADR-004) stands until
// field-level encryption ships AND is verified.
//
// Why this module exists while the gate is off: the read/write paths
// in useEntries need exactly one place where "encrypt on write,
// decrypt on read" happens. When Phase 2 lands (see
// docs/decisions/ADR-005-phase2-encryption-plan.md), the change is
// confined to this file plus the server functions — no screen, hook
// or query changes. The integration points are:
//
//   Write: useEntries.createEntry — replace the plaintext `text` in
//     the insert with encryptEntryForStorage(text), and store the
//     returned version alongside it.
//   Read: useEntries.getEntriesForStrength / getRecentEntries /
//     getRememberEntry / getEntriesForPatterns — pass each returned
//     row through decryptEntryFromStorage(value, version).
//
// Why the client does NOT encrypt here: the keys must never reach
// the client. Encryption happens server-side, inside SECURITY DEFINER
// functions (encrypt_entry_text / decrypt_entry_text) that hold the
// caller's per-user DEK. The client only ever sends plaintext over
// TLS to those functions and receives ciphertext/plaintext back — the
// same trust boundary as the rest of the Supabase API. A client-side
// key would be extractable from the app binary and would make the
// "server-managed" guarantee in ADR-003 a fiction.
//
// Fail-closed: if the gate is ever flipped on without the server
// functions in place, encryptEntryForStorage throws instead of
// silently writing plaintext labelled as encrypted. A save that
// fails loudly is recoverable; a save that lies about encryption
// is a trust bug.

export type EncryptionVersion = 0 | 1;

export type StoredEntryText = {
  /** What goes into the entries row (plaintext while version is 0,
   *  ciphertext afterwards). */
  value: string;
  /** 0 = plaintext (ADR-004 baseline), 1 = field-level encrypted. */
  version: EncryptionVersion;
};

/** The Phase 2 gate. Default OFF. Flipping this to true is a
 *  deliberate, reviewed act tied to the migration being applied and
 *  verified — it is not an environment toggle to try casually. (An
 *  env override is intentionally NOT provided: a gate this
 *  consequential must not flip because a .env file changed.) */
export const ENTRY_ENCRYPTION_ENABLED = false;

export function isEntryEncryptionEnabled(): boolean {
  return ENTRY_ENCRYPTION_ENABLED;
}

export class EncryptionNotReadyError extends Error {
  constructor() {
    super(
      'Entry encryption is enabled in config but the server-side encryption functions are not available. ' +
        'Refusing to store the entry rather than writing it unencrypted.',
    );
    this.name = 'EncryptionNotReadyError';
  }
}

/** Prepare entry text for storage. While the gate is off this returns
 *  the text unchanged with version 0 — today's behaviour, byte for
 *  byte. When the gate is on, the implementation calls the
 *  encrypt_entry_text RPC (see ADR-005 §4) and returns its ciphertext
 *  with version 1; if that RPC is unavailable it throws
 *  EncryptionNotReadyError instead of falling back to plaintext. */
export function encryptEntryForStorage(text: string): StoredEntryText {
  if (!ENTRY_ENCRYPTION_ENABLED) {
    return { value: text, version: 0 };
  }
  // Phase 2 rollout step: replace this throw with the
  // encrypt_entry_text RPC call. The throw is the guard that makes
  // the gate fail closed (see the module header).
  throw new EncryptionNotReadyError();
}

/** Recover entry text for display. Version 0 is plaintext and passes
 *  through. Version 1 is ciphertext: while the gate is off, ciphertext
 *  must not exist, so encountering it is a data-integrity error and
 *  throws rather than showing ciphertext (or nothing) to the user.
 *  When the gate is on, the implementation calls the
 *  decrypt_entry_text RPC (see ADR-005 §4). */
export function decryptEntryFromStorage(
  value: string,
  version: EncryptionVersion,
): string {
  if (version === 0) {
    return value;
  }
  if (!ENTRY_ENCRYPTION_ENABLED) {
    throw new Error(
      'Stored entry claims field-level encryption (version 1) but entry encryption is not enabled. ' +
        'Refusing to display it rather than showing ciphertext.',
    );
  }
  // Phase 2 rollout step: replace this throw with the
  // decrypt_entry_text RPC call (see ADR-005 §4).
  throw new EncryptionNotReadyError();
}
