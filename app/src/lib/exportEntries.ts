// Export as a trust signal (S6) — "your memories belong to you".
//
// One-tap, FREE export of the user's own entries via the system share
// sheet: plain text, Markdown and PDF. Free, not paywalled — the brief
// for this item is explicit, and COMPETITIVE_RESEARCH_2026-12-19.md §2
// S6 recommends moving export out of Plus for exactly this reason.
// That conflicts with doc 14 and ADR-002, which both list export as a
// Plus feature; the conflict is recorded in docs/18-export-s6.md and
// the brief wins here. No tier check anywhere in this file.
//
// Privacy (ADR-004 honesty rule, Charter principle 4):
// - The file is built on this phone from entries the signed-in user
//   already owns, and leaves the device ONLY through the share sheet
//   the user picks — nothing is uploaded anywhere by the export
//   itself. The copy in Content.ts says exactly that, and nothing
//   stronger: until Phase 2 field-level encryption ships, entries
//   are plaintext on the server, so this file must never be described
//   as encrypted or as something Lighthouse itself cannot read.
// - The read path is RLS-scoped to the signed-in user
//   (.eq('user_id', user.id)), the same as every other entry read
//   in the app — other users' entries can never appear here.
// - The temporary file lives in the app's cache directory under a
//   fixed name per format. It is NOT deleted right after sharing:
//   on Android the share target reads the file after the share
//   intent returns, so deleting immediately could hand the
//   receiving app a dead file. The fixed name means the next export
//   overwrites it, so nothing accumulates, and the cache directory
//   is system-managed anyway.
//
// Honesty rules for the export itself:
// - ALL of the user's entries, in date order (oldest first), with
//   the strength name(s) attached to each entry, in the user's local
//   time. The read is paginated so Supabase's 1000-row page size
//   can never silently truncate a long journal.
// - A failed read THROWS — it must never be mistaken for an empty
//   journal. The useEntries hook returns [] on error, which is
//   right for a screen that can show nothing, and wrong here, where
//   "nothing to export" would be a lie about a failed network call.
//   That is why the fetch lives here, not in the hook.
// - No celebration, no streak language, no badge: the caller shows
//   nothing on success. One tap, share sheet, done.
//
// expo-file-system v19 (SDK 54) note: the package-root legacy
// functions (writeAsStringAsync etc.) are deprecated AND throw at
// runtime in v19. This file uses the v19 API — File, Directory,
// Paths — verified against the installed type definitions.

import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { supabase } from '../api/supabase';
import { getContent } from './locale';

export type ExportFormat = 'text' | 'markdown' | 'pdf';

export type ExportEntry = {
  text: string;
  created_at: string;
  strength_tags: string[];
};

export type ExportStrength = { id: string; name: string };

export type ExportResult =
  | { ok: true }
  | { ok: false; reason: 'no-entries' | 'sharing-unavailable' };

// Supabase's default page size. The loop below keeps reading until a
// short page arrives, so a journal longer than one page exports in
// full — never a silent sample.
const EXPORT_PAGE_SIZE = 1000;

// --- Fetch (own entries only, RLS-scoped) ---

/**
 * Every entry the signed-in user wrote, oldest first. Throws on any
 * read failure — see the header comment: a failed read is not an
 * empty journal.
 */
export async function fetchEntriesForExport(): Promise<ExportEntry[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('User not authenticated');

  const entries: ExportEntry[] = [];
  let offset = 0;
  for (;;) {
    const { data, error } = await supabase
      .from('entries')
      .select('text, created_at, strength_tags')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true })
      .range(offset, offset + EXPORT_PAGE_SIZE - 1);

    if (error) throw error;
    const page = (data || []) as ExportEntry[];
    entries.push(...page);
    if (page.length < EXPORT_PAGE_SIZE) break;
    offset += EXPORT_PAGE_SIZE;
  }
  return entries;
}

async function fetchStrengthsForExport(): Promise<ExportStrength[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('User not authenticated');

  const { data, error } = await supabase
    .from('strengths')
    .select('id, name')
    .eq('user_id', user.id);

  if (error) throw error;
  return (data || []) as ExportStrength[];
}

/** How many entries the user has — for the honest empty state in Settings. Returns null when the count itself cannot be read (caller shows the buttons anyway and lets the export attempt report the real failure). */
export async function countOwnEntries(): Promise<number | null> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { count, error } = await supabase
      .from('entries')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id);

    if (error) return null;
    return count ?? 0;
  } catch {
    return null;
  }
}

// --- Formatting (pure — no I/O, no Supabase) ---

function formatLocalDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatLocalDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${formatLocalDate(iso)}, ${date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

function strengthNamesFor(
  entry: ExportEntry,
  strengthsById: Map<string, string>,
): string[] {
  const names: string[] = [];
  for (const tagId of entry.strength_tags || []) {
    const name = strengthsById.get(tagId);
    // A tag whose strength no longer exists is left out rather than
    // invented — the entry's own words are what matters, and a
    // strength name the user cannot recognise would be wrong.
    if (name) names.push(name);
  }
  return names;
}

function exportHeader(entryCount: number, exportedAt: Date): string {
  // Localised (S7): the file's own header follows the active
  // locale. The date inside comes from formatLocalDate, which
  // already follows the device locale.
  const content = getContent();
  return content.settings.export.exportedLine(entryCount, formatLocalDate(exportedAt.toISOString()));
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatEntriesAsText(
  entries: ExportEntry[],
  strengths: ExportStrength[],
  exportedAt: Date = new Date(),
): string {
  const strengthsById = new Map(strengths.map((s) => [s.id, s.name]));
  const lines: string[] = [getContent().settings.export.fileTitle, exportHeader(entries.length, exportedAt), ''];
  for (const entry of entries) {
    const names = strengthNamesFor(entry, strengthsById);
    lines.push(
      names.length > 0
        ? `${formatLocalDateTime(entry.created_at)} — ${names.join(', ')}`
        : formatLocalDateTime(entry.created_at),
    );
    lines.push(entry.text);
    lines.push('', '— — —', '');
  }
  return lines.join('\n').trimEnd() + '\n';
}

export function formatEntriesAsMarkdown(
  entries: ExportEntry[],
  strengths: ExportStrength[],
  exportedAt: Date = new Date(),
): string {
  const strengthsById = new Map(strengths.map((s) => [s.id, s.name]));
  const lines: string[] = [`# ${getContent().settings.export.fileTitle}`, '', exportHeader(entries.length, exportedAt), ''];
  for (const entry of entries) {
    const names = strengthNamesFor(entry, strengthsById);
    lines.push(
      names.length > 0
        ? `## ${formatLocalDateTime(entry.created_at)} — ${names.join(', ')}`
        : `## ${formatLocalDateTime(entry.created_at)}`,
    );
    lines.push('');
    lines.push(entry.text);
    lines.push('');
  }
  return lines.join('\n').trimEnd() + '\n';
}

export function formatEntriesAsHtml(
  entries: ExportEntry[],
  strengths: ExportStrength[],
  exportedAt: Date = new Date(),
): string {
  const strengthsById = new Map(strengths.map((s) => [s.id, s.name]));
  const articles = entries
    .map((entry) => {
      const names = strengthNamesFor(entry, strengthsById);
      const heading =
        names.length > 0
          ? `${escapeHtml(formatLocalDateTime(entry.created_at))} — ${escapeHtml(names.join(', '))}`
          : escapeHtml(formatLocalDateTime(entry.created_at));
      return `<article><h2>${heading}</h2><p>${escapeHtml(entry.text)}</p></article>`;
    })
    .join('\n');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body { font-family: Georgia, serif; color: #222; line-height: 1.5; margin: 48px; }
h1 { font-size: 22px; margin-bottom: 4px; }
.header { color: #666; font-size: 13px; margin-bottom: 32px; }
article { margin-bottom: 28px; page-break-inside: avoid; }
h2 { font-size: 14px; color: #555; margin-bottom: 6px; }
p { white-space: pre-wrap; margin: 0; }
</style></head><body><h1>${escapeHtml(getContent().settings.export.fileTitle)}</h1><p class="header">${escapeHtml(exportHeader(entries.length, exportedAt))}</p>${articles}</body></html>`;
}

// --- Share ---

const FORMAT_FILE: Record<ExportFormat, { name: string; mimeType: string; uti: string }> = {
  text: { name: 'lighthouse-entries.txt', mimeType: 'text/plain', uti: 'public.plain-text' },
  markdown: { name: 'lighthouse-entries.md', mimeType: 'text/markdown', uti: 'net.daringfireball.markdown' },
  pdf: { name: 'lighthouse-entries.pdf', mimeType: 'application/pdf', uti: 'com.adobe.pdf' },
};

/**
 * One-tap export: fetch the user's own entries, build the file for
 * the chosen format, and open the system share sheet on it. Returns
 * { ok: false } for the two honest non-errors (nothing written yet,
 * sharing not available on this device); throws on a real failure
 * (read error, write error, share error) so the caller can report it
 * instead of pretending the export happened.
 */
export async function exportEntries(format: ExportFormat): Promise<ExportResult> {
  const entries = await fetchEntriesForExport();
  if (entries.length === 0) return { ok: false, reason: 'no-entries' };

  if (!(await Sharing.isAvailableAsync())) {
    return { ok: false, reason: 'sharing-unavailable' };
  }

  const strengths = await fetchStrengthsForExport();
  const meta = FORMAT_FILE[format];

  let uri: string;
  if (format === 'pdf') {
    // expo-print renders the HTML to a PDF in the app's cache
    // directory. No native config was needed beyond the package.
    const { uri: pdfUri } = await Print.printToFileAsync({
      html: formatEntriesAsHtml(entries, strengths),
    });
    uri = pdfUri;
  } else {
    const content =
      format === 'markdown'
        ? formatEntriesAsMarkdown(entries, strengths)
        : formatEntriesAsText(entries, strengths);
    // Fixed name per format in the cache directory; a previous
    // export of the same format is overwritten, so nothing
    // accumulates. See the header comment for why the file is left
    // in place after sharing instead of deleted immediately.
    const file = new File(Paths.cache, meta.name);
    if (file.exists) file.delete();
    file.write(content);
    uri = file.uri;
  }

  await Sharing.shareAsync(uri, {
    mimeType: meta.mimeType,
    dialogTitle: 'Share your entries',
    UTI: meta.uti,
  });
  return { ok: true };
}
