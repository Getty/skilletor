// Per-scope lock file (spec §6.2): what skilletor installed, with output hashes.
//
//   { "skills/perl-moo": {
//       "source": "shared", "version": "git:ab12cd3",
//       "files": { "skills/perl-moo/SKILL.md": "sha256:…" } },
//     "rules/k8s": { …, "files": {}, "skipped": "renders-empty" },
//     "hermes:skills/greet": { …, "files": {}, "detached": true } }
//
// Serialized deterministically (sorted keys) so a no-op run produces identical
// bytes and never rewrites the file. A lock without entries is not written: the
// file is deleted, so a scope with nothing installed leaves none behind (spec §6.4).
import { readFileSync, rmSync } from "node:fs";
import { atomicWrite, parseJson } from "./fsutil.ts";

export interface LockEntry {
  source: string;
  version: string;
  /** Install-relative path -> content hash. */
  files: Record<string, string>;
  /** Declared but not applicable in this scope: owns no files (spec §5, §6.2). */
  skipped?: SkipReason;
  /** A section of a file assembled from several items (Codex rules in skilletor-rules.md,
   *  spec §14.8): `files` maps that file to the section's hash; the engine, not apply,
   *  writes it. */
  block?: boolean;
  /** The bundle entries (`bundle:perl@shared`) that declared the item, when bundles did
   *  (spec §15.5): lets `status` name them offline, and keeps the item while a bundle
   *  cannot be expanded (spec §15.4). Absent for explicit and wildcard items. */
  via?: string[];
  /** Left by a sync that failed after writing (spec §6.2, k71): the entry owns the files
   *  it lists, but the item may not match its source yet. `check` asks for a sync; the next
   *  complete apply of the item drops the marker. */
  partial?: boolean;
  /** The user made this copy their own (`skilletor detach`, spec §6.3, k311): the entry owns no
   *  files – those on disk are the user's – and a sync passes the copy by, writing nothing and
   *  reporting nothing, while it is declared; when it is not, the entry goes silently.
   *  `skilletor discard` takes the copy back. */
  detached?: boolean;
}

export type SkipReason = "renders-empty";

export type Lock = Record<string, LockEntry>;

export class LockError extends Error {
  override name = "LockError";
}

export function readLock(path: string): Lock {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw new LockError(`${path}: cannot read lock (${(err as Error).message})`);
  }
  try {
    const value = parseJson(text);
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("expected an object");
    }
    // Entries are records, but their fields stay lenient for historical and future lock formats.
    // k145: `via` is matched against bundle labels exactly; a hand-edited string would match
    // by substring (`String.includes`), so anything but an array of strings is refused.
    // `files` is the ownership boundary, though: every reader and serializer needs its complete,
    // string-valued map. Refuse corruption rather than reinterpreting or dropping ownership.
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
        throw new Error(`${key}: expected an object`);
      }
      const record = entry as Record<string, unknown>;
      const via = record.via;
      if (via !== undefined && !(Array.isArray(via) && via.every((v) => typeof v === "string"))) {
        throw new Error(`${key}: "via" must be an array of strings`);
      }
      const files = record.files;
      if (!Object.hasOwn(record, "files") || files === null || typeof files !== "object" || Array.isArray(files)) {
        throw new Error(`${key}: "files" must be an object`);
      }
      if (!Object.values(files).every((hash) => typeof hash === "string")) {
        throw new Error(`${key}: "files" values must be strings`);
      }
    }
    return value as Lock;
  } catch (err) {
    throw new LockError(`${path}: invalid lock JSON (${(err as Error).message})`);
  }
}

/** Serialize with sorted keys at every level for stable output. */
export function serializeLock(lock: Lock): string {
  const out: Lock = {};
  for (const key of Object.keys(lock).sort()) {
    const entry = lock[key]!;
    const files: Record<string, string> = {};
    for (const f of Object.keys(entry.files).sort()) files[f] = entry.files[f]!;
    out[key] = { source: entry.source, version: entry.version, files };
    if (entry.skipped) out[key].skipped = entry.skipped;
    if (entry.block) out[key].block = true;
    if (entry.via?.length) out[key].via = [...entry.via];
    if (entry.partial) out[key].partial = true;
    if (entry.detached) out[key].detached = true;
  }
  return JSON.stringify(out, null, 2) + "\n";
}

/** Write the lock; one without entries deletes the file instead, never `{}` (spec §6.4). */
export function writeLock(path: string, lock: Lock): void {
  if (Object.keys(lock).length === 0) rmSync(path, { force: true });
  else atomicWrite(path, serializeLock(lock));
}
