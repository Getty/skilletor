// Instance state under ~/.claude/skilletor/ (spec §4.3, §6.5). The root is
// injectable. Nothing here uses CLAUDE_PLUGIN_DATA, so the CLI runs identically
// without Claude Code.
import { randomBytes } from "node:crypto";
// readFileSync is called through the module object so a test can count the reads (k250,
// test/helpers/reads.ts): on Bun a named import of a builtin never follows a patched property.
import fs, {
  existsSync, lstatSync, mkdirSync, readdirSync, renameSync, rmdirSync, rmSync, statSync, utimesSync,
  writeFileSync,
} from "node:fs";
import type { Stats } from "node:fs";
import { constants, hostname } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { atomicWrite, realOrResolved } from "./fsutil.ts";

/** What trust is stored for (spec §4.3): the backend in use – its kind and its effective
 *  address (a `local` path as an absolute real path). */
export interface TrustedBackend {
  kind: "git" | "url" | "local";
  address: string;
}

/** A backend to check: `user` origin is trusted as is, `project` origin needs an entry. */
export interface TrustCheck extends TrustedBackend {
  origin: "user" | "project";
}

/** The version of a source a sync read, and the backend it read it through (spec §14.3,
 *  k80): kind, address and – git only – the ref, which picks the cache (k69); and the `path`
 *  it scanned that tree with, when the source has one (k126). */
export interface SourceRead extends TrustedBackend {
  ref?: string;
  path?: string[];
  version: string;
}

/** Timings of `withLock` (spec §6.5); only tests set them. */
export interface WithLockOptions {
  /** How long to wait for another holder before failing (default 5 s). */
  timeoutMs?: number;
  /** A lock whose owner record was not refreshed for this long is stale (default 300 s). */
  staleMs?: number;
  /** How often a holder refreshes its owner record (default 10 s, at most a third of `staleMs`). */
  refreshMs?: number;
  /** How long an owner-less lock dir counts as a run between its mkdir and its owner write
   *  (default 2 s). */
  graceMs?: number;
  pollMs?: number;
  /** Test seam: awaited after a lock was judged stale, before it is broken. */
  beforeBreak?: () => Promise<void>;
  /** Test seam: called after this run made the lock dir, before it writes its owner record. */
  afterMkdir?: () => void;
}

/** `withLock` gave up waiting for another holder of the lock (spec §6.5). */
export class SyncLockTimeoutError extends Error {
  override name = "SyncLockTimeoutError";
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errCode = (err: unknown) => (err as NodeJS.ErrnoException).code;

/** Sessions `session-cwd.json` keeps (a Hermes gateway runs for days). */
const SESSION_CWDS = 256;

const LOCK = "sync.lock";
/** What a lock leaves beside it: a broken lock's tombstone, a released lock on its way out. */
const LEFTOVER = `${LOCK}.`;

/** The stops a process can catch (spec §6.5, k251): a harness cancelling a hook – Claude Code
 *  sends SIGTERM to the hook's process group, SIGKILL 1.5 s later – Ctrl+C, a closed terminal. */
const STOPS = ["SIGTERM", "SIGINT", "SIGHUP"] as const;
type Stop = (typeof STOPS)[number];
/** The release of each sync lock this process takes or holds. */
const held = new Set<() => void>();
/** The listener added per stop signal while this process takes or holds a lock. */
const listening = new Map<Stop, () => void>();

/** Assign a state key as data, including Object.prototype's setter name `__proto__`. */
function setOwn<T>(record: Record<string, T>, key: string, value: T): void {
  Object.defineProperty(record, key, { value, writable: true, enumerable: true, configurable: true });
}

/** Last-check and pending-report keys are project paths (or legacy non-path labels in tests).
 * Canonicalize absolute Windows keys so 8.3 aliases agree; POSIX keeps persisted raw spellings. */
function projectStateKey(key: string): string {
  return process.platform === "win32" && isAbsolute(key) ? realOrResolved(key) : key;
}

/** Drop the keys of scopes that are gone (k254) from a file keyed by lock path, but `keep`'s:
 *  a key that is no absolute path – it names a checkout only from a cwd long changed – or whose
 *  lock's directory, the scope's `.claude`, no longer exists. The directory, not the lock: a sync
 *  that installed nothing leaves no lock, and its record still holds. A file keyed by another
 *  path names its directory with `dirOf` (last-check.json: the project dir itself, k255). True
 *  when one was dropped. */
function dropGoneScopes(all: Record<string, unknown>, keep: string, dirOf: (key: string) => string = dirname): boolean {
  let dropped = false;
  for (const key of Object.keys(all)) {
    if (key === keep || (isAbsolute(key) && existsSync(dirOf(key)))) continue;
    delete all[key];
    dropped = true;
  }
  return dropped;
}

/** What a waiter saw of a lock it judged stale: the stat of its owner record, or of the dir
 *  itself when it has none. */
interface StaleLock {
  ownerless: boolean;
  ino: number;
  mtimeMs: number;
}

export class State {
  private readonly root: string;
  /** One run's view of the files (k250): a check, which only reads, or the holder of the sync
   *  lock, the one writer of the records a sync keeps, parses each file once. */
  private readonly readOnce: boolean;
  /** What a `readOnce` state parsed, by file name. A write drops the file, so the next read
   *  parses what was written; `withLock` empties it as it takes the lock and as it gives it up. */
  private readonly view = new Map<string, Record<string, unknown>>();

  constructor(root: string, opts: { readOnce?: boolean } = {}) {
    this.root = root;
    this.readOnce = opts.readOnce ?? false;
    mkdirSync(root, { recursive: true });
  }

  private path(name: string): string {
    return join(this.root, name);
  }

  /** A state file as an object; anything unreadable or no object reads as an empty one. A
   *  `readOnce` state hands out the object it parsed first: what a caller changes of it, it writes. */
  private readJson(name: string): Record<string, unknown> {
    const seen = this.view.get(name);
    if (seen) return seen;
    let value: Record<string, unknown> = {};
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(this.path(name), "utf8"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) value = parsed as Record<string, unknown>;
    } catch {
      // unreadable: empty
    }
    if (this.readOnce) this.view.set(name, value);
    return value;
  }

  private writeJson(name: string, value: unknown): void {
    this.view.delete(name);
    atomicWrite(this.path(name), JSON.stringify(value, null, 2) + "\n");
  }

  // ---- trust ----------------------------------------------------------------

  /** Trust source `name` for exactly this backend; replaces an earlier entry of the name. */
  trust(name: string, backend: TrustedBackend): void {
    const trust = this.readJson("trust.json");
    trust[name] = { kind: backend.kind, address: backend.address };
    this.writeJson("trust.json", trust);
  }

  /** Is source `name` trusted with this backend? An entry written before k66 is the URL
   *  alone: it counts for a git or url backend at exactly that URL, never for a local one. */
  isTrusted(name: string, backend: TrustCheck): boolean {
    if (backend.origin === "user") return true;
    const entry = this.readJson("trust.json")[name];
    if (typeof entry === "string") return backend.kind !== "local" && entry === backend.address;
    if (entry === null || typeof entry !== "object") return false;
    const e = entry as Record<string, unknown>;
    return e.kind === backend.kind && e.address === backend.address;
  }

  // ---- last-check -----------------------------------------------------------

  isDue(scopeKey: string, intervalSeconds: number): boolean {
    scopeKey = projectStateKey(scopeKey);
    const last = this.readJson("last-check.json")[scopeKey];
    if (typeof last !== "number") return true;
    return Date.now() - last >= intervalSeconds * 1000;
  }

  /** Mark a check now, dropping the marks of projects that are gone (k255): a key that is no
   *  absolute path, or whose directory – the project dir itself, `.claude` or not – no longer
   *  exists. The file is written anyway; `isDue` only reads it, and `clearChecked` follows a mark. */
  markChecked(scopeKey: string): void {
    scopeKey = projectStateKey(scopeKey);
    const checks = this.readJson("last-check.json");
    dropGoneScopes(checks, scopeKey, (dir) => dir);
    checks[scopeKey] = Date.now();
    this.writeJson("last-check.json", checks);
  }

  /** Drop a mark: the next check is due at once. */
  clearChecked(scopeKey: string): void {
    scopeKey = projectStateKey(scopeKey);
    const checks = this.readJson("last-check.json");
    if (!(scopeKey in checks)) return;
    delete checks[scopeKey];
    this.writeJson("last-check.json", checks);
  }

  // ---- unreached ------------------------------------------------------------

  /** The drift the last sync of a scope (keyed by its lock path) left in place although
   *  every source it needed was at hand (spec §14.3, k70): `check` does not count it again. */
  unreached(scopeKey: string): string[] {
    const ids = this.readJson("unreached.json")[scopeKey];
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
  }

  /** Replace a scope's unreached drift, dropping the records of scopes that are gone (k255, as
   *  `putSourcesRead`); the file is written only when it changes. */
  putUnreached(scopeKey: string, ids: string[]): void {
    const all = this.readJson("unreached.json");
    const next = [...new Set(ids)].sort();
    const dropped = dropGoneScopes(all, scopeKey);
    if (!dropped && JSON.stringify(all[scopeKey] ?? []) === JSON.stringify(next)) return;
    if (next.length > 0) all[scopeKey] = next;
    else delete all[scopeKey];
    this.writeJson("unreached.json", all);
  }

  // ---- sources read ---------------------------------------------------------

  /** What the last sync of a scope (keyed by its lock path) read of each source (spec §14.3,
   *  k80): `check` compares a source with it. A malformed entry counts as none. */
  sourcesRead(scopeKey: string): Record<string, SourceRead> {
    const record = this.readJson("sources-read.json")[scopeKey];
    const out: Record<string, SourceRead> = {};
    if (record === null || typeof record !== "object" || Array.isArray(record)) return out;
    for (const [name, value] of Object.entries(record as Record<string, unknown>)) {
      if (value === null || typeof value !== "object") continue;
      const v = value as Record<string, unknown>;
      if ((v.kind !== "git" && v.kind !== "url" && v.kind !== "local") || typeof v.address !== "string" ||
        typeof v.version !== "string" || (v.ref !== undefined && typeof v.ref !== "string") ||
        (v.path !== undefined && !(Array.isArray(v.path) && v.path.every((x) => typeof x === "string")))) continue;
      out[name] = { kind: v.kind, address: v.address, version: v.version };
      if (typeof v.ref === "string") out[name].ref = v.ref;
      if (v.path !== undefined) out[name].path = v.path as string[];
    }
    return out;
  }

  /** Replace a scope's record of sources read, dropping the records of scopes that are gone
   *  (k254); the file is written only when it changes. */
  putSourcesRead(scopeKey: string, record: Record<string, SourceRead>): void {
    const all = this.readJson("sources-read.json");
    const next: Record<string, SourceRead> = {};
    for (const name of Object.keys(record).sort()) {
      const r = record[name]!;
      next[name] = { kind: r.kind, address: r.address, version: r.version };
      if (r.ref !== undefined) next[name].ref = r.ref;
      if (r.path !== undefined) next[name].path = r.path;
    }
    const dropped = dropGoneScopes(all, scopeKey);
    if (!dropped && JSON.stringify(all[scopeKey] ?? {}) === JSON.stringify(next)) return;
    if (Object.keys(next).length > 0) all[scopeKey] = next;
    else delete all[scopeKey];
    this.writeJson("sources-read.json", all);
  }

  // ---- render inputs --------------------------------------------------------

  /** The hash of what the last sync of a scope (keyed by its lock path) rendered its items
   *  with (spec §14.3, k76): `check` compares the scope's current inputs with it. A malformed
   *  entry counts as none. */
  renderInputs(scopeKey: string): string | undefined {
    const hash = this.readJson("render-inputs.json")[scopeKey];
    return typeof hash === "string" ? hash : undefined;
  }

  /** Replace a scope's render-inputs hash, or drop it (undefined), dropping the records of
   *  scopes that are gone (k255, as `putSourcesRead`); the file is written only when it changes. */
  putRenderInputs(scopeKey: string, hash: string | undefined): void {
    const all = this.readJson("render-inputs.json");
    const dropped = dropGoneScopes(all, scopeKey);
    if (!dropped && all[scopeKey] === hash) return;
    if (hash === undefined) delete all[scopeKey];
    else all[scopeKey] = hash;
    this.writeJson("render-inputs.json", all);
  }

  // ---- held -----------------------------------------------------------------

  /** The items the last sync of a scope (keyed by its lock path) held for their local edits
   *  (spec §6.3, k309), each with the mark of what it was reported with – its render's hash, or
   *  the removal it waits for. A report whose mark differs is new: the hooks announce it (spec §8);
   *  `check` counts no drift of these keys. A malformed entry counts as none. */
  held(scopeKey: string): Record<string, string> {
    const record = this.readJson("held.json")[scopeKey];
    const out: Record<string, string> = {};
    if (record === null || typeof record !== "object" || Array.isArray(record)) return out;
    for (const [key, mark] of Object.entries(record as Record<string, unknown>)) if (typeof mark === "string") setOwn(out, key, mark);
    return out;
  }

  /** Replace a scope's held items, dropping the records of scopes that are gone (k255, as
   *  `putSourcesRead`); the file is written only when it changes. */
  putHeld(scopeKey: string, marks: Record<string, string>): void {
    const all = this.readJson("held.json");
    const next: Record<string, string> = {};
    for (const key of Object.keys(marks).sort()) setOwn(next, key, marks[key]!);
    const dropped = dropGoneScopes(all, scopeKey);
    if (!dropped && JSON.stringify(all[scopeKey] ?? {}) === JSON.stringify(next)) return;
    if (Object.keys(next).length > 0) setOwn(all, scopeKey, next);
    else delete all[scopeKey];
    this.writeJson("held.json", all);
  }

  // ---- Hermes home ----------------------------------------------------------

  /** The Hermes home the user scope's `hermes:` entries live under, when it is not the
   *  default (spec §16.2): what a run without `$HERMES_HOME` serves. A malformed record
   *  counts as none. */
  hermesHome(): string | undefined {
    const home = this.readJson("hermes-home.json").home;
    return typeof home === "string" && home !== "" ? home : undefined;
  }

  /** Record the Hermes home, or drop the record (undefined: the default home, or Hermes no
   *  target); the file is written only when it changes. */
  putHermesHome(home: string | undefined): void {
    if (this.hermesHome() === home) return;
    this.view.delete("hermes-home.json"); // written or removed: read again
    if (home === undefined) rmSync(this.path("hermes-home.json"), { force: true });
    else this.writeJson("hermes-home.json", { home });
  }

  // ---- pending report -------------------------------------------------------

  /** Store a project's report for its next prompt, dropping the reports of projects that are
   *  gone (k257, as `markChecked`): a key that is no absolute path, or whose directory no longer
   *  exists. The key put stays. */
  putPendingReport(projectKey: string, report: unknown): void {
    projectKey = projectStateKey(projectKey);
    const pending = this.readJson("pending-report.json");
    dropGoneScopes(pending, projectKey, (dir) => dir);
    setOwn(pending, projectKey, report);
    this.writeJson("pending-report.json", pending);
  }

  takePendingReport(projectKey: string): unknown {
    projectKey = projectStateKey(projectKey);
    const pending = this.readJson("pending-report.json");
    if (!Object.hasOwn(pending, projectKey)) return undefined;
    const report = pending[projectKey];
    delete pending[projectKey];
    this.writeJson("pending-report.json", pending);
    return report;
  }

  // ---- session cwd ----------------------------------------------------------

  /** Where a Codex or Hermes session's hook last looked (spec §8, k149): the cwd of its last
   *  SessionStart or prompt. A malformed entry counts as none. */
  sessionCwd(sessionId: string): string | undefined {
    const all = this.readJson("session-cwd.json");
    const entry = Object.hasOwn(all, sessionId) ? all[sessionId] : undefined;
    const cwd = entry !== null && typeof entry === "object" ? (entry as Record<string, unknown>).cwd : undefined;
    return typeof cwd === "string" ? cwd : undefined;
  }

  /** Record a session's cwd; the file is written only when it changes, and keeps the
   *  `SESSION_CWDS` sessions recorded last – one that lost its entry is looked at once more. */
  putSessionCwd(sessionId: string, cwd: string): void {
    if (this.sessionCwd(sessionId) === cwd) return;
    const all = this.readJson("session-cwd.json");
    const at = (id: string) => {
      const entry = all[id];
      const t = entry !== null && typeof entry === "object" ? (entry as Record<string, unknown>).at : undefined;
      return typeof t === "number" ? t : 0;
    };
    const others = Object.keys(all).filter((id) => id !== sessionId).sort((a, b) => at(b) - at(a));
    for (const id of others.slice(SESSION_CWDS - 1)) delete all[id];
    setOwn(all, sessionId, { cwd, at: Date.now() });
    this.writeJson("session-cwd.json", all);
  }

  // ---- mutex ----------------------------------------------------------------

  /**
   * Run `fn` holding `sync.lock/` (spec §6.5). The dir is made with mkdir, the owner record in
   * it (`owner.json`: pid, host, token, refresh interval) is created exclusively: of two runs
   * that each made the dir (one broke the other's as owner-less), the one that creates the
   * record holds the lock. While `fn` runs, a timer refreshes the record's mtime. A record not
   * refreshed for `staleMs` – or for two of its refreshes when its pid on this host is gone –
   * marks a lock a dead run left; an owner-less dir older than `graceMs`, one that died before
   * writing its record. A stale lock is renamed to a tombstone named after what the waiter saw,
   * so of two waiters that judged it stale only one moves it. A stop the process can catch –
   * SIGTERM, SIGINT, SIGHUP – releases the lock before it ends the process (k251).
   */
  async withLock<T>(fn: () => Promise<T> | T, opts: WithLockOptions = {}): Promise<T> {
    const timeoutMs = opts.timeoutMs ?? 5_000;
    const staleMs = opts.staleMs ?? 300_000;
    const refreshMs = Math.max(1, opts.refreshMs ?? Math.min(10_000, Math.floor(staleMs / 3)));
    const graceMs = opts.graceMs ?? 2_000;
    const pollMs = opts.pollMs ?? 25;
    const lockDir = this.path(LOCK);
    const ownerFile = join(lockDir, "owner.json");
    const token = randomBytes(8).toString("hex");
    const deadline = Date.now() + timeoutMs;

    // Listening from before the owner record is written, so a stop that comes once it is finds
    // the listener (k251); until then, the release gives nothing up – the token check.
    const unhold = releaseOnStop(() => this.release(lockDir, ownerFile, token));
    try {
      for (;;) {
        if (acquire(lockDir, ownerFile, token, refreshMs, opts.afterMkdir)) break;
        const stale = judge(lockDir, ownerFile, staleMs, graceMs);
        if (stale) {
          if (opts.beforeBreak) await opts.beforeBreak();
          if (this.breakLock(lockDir, ownerFile, stale)) continue;
        }
        if (Date.now() >= deadline) {
          throw new SyncLockTimeoutError(`timed out acquiring sync lock at ${lockDir}`);
        }
        await delay(pollMs);
      }

      this.view.clear(); // what was read before the lock is not what holds under it
      const heartbeat = setInterval(() => touch(ownerFile), refreshMs);
      heartbeat.unref(); // never what keeps the process alive
      try {
        this.sweepLeftovers(staleMs);
        return await fn();
      } finally {
        clearInterval(heartbeat);
        this.release(lockDir, ownerFile, token);
        this.view.clear(); // nor what was read under it once another run may write
      }
    } finally {
      unhold();
    }
  }

  /** Break a lock judged stale; true when it is gone, so taking it is worth a try at once. */
  private breakLock(lockDir: string, ownerFile: string, stale: StaleLock): boolean {
    if (stale.ownerless) {
      // rmdir removes an empty dir only; should its run still write the record, the exclusive
      // create in `acquire` decides who holds the lock.
      try {
        rmdirSync(lockDir);
        return true;
      } catch (err) {
        if (errCode(err) === "ENOENT") return true;
        if (existsSync(ownerFile)) return false; // its run wrote the record meanwhile: live
        // Neither empty nor owned – no run made that: moved aside like a stale lock.
      }
    }
    // A second waiter that judged the same lock stale renames onto the same tombstone and
    // fails, since it is not empty: it cannot move the lock that replaced the stale one. The
    // tombstone stays until it is older than the stale age; its mtime is the break's.
    const tomb = this.path(`${LEFTOVER}broken-${stale.ino}-${Math.floor(stale.mtimeMs)}`);
    touch(lockDir);
    try {
      renameSync(lockDir, tomb);
      return true;
    } catch (err) {
      const code = errCode(err);
      if (code === "ENOENT") return true;
      if (code === "ENOTEMPTY" || code === "EEXIST") return false; // another waiter broke it
      // Windows answers EPERM both for that and for a dir another process holds open; either
      // way this waiter cannot move it, and a live holder keeps refreshing it.
      if (code === "EPERM" && process.platform === "win32") return false;
      throw err;
    }
  }

  /** Give the lock up – only this run's own: one broken while this run stalled past the stale
   *  age is another run's by now. Renamed away first, so no waiter sees it half removed. */
  private release(lockDir: string, ownerFile: string, token: string): void {
    try {
      if ((JSON.parse(fs.readFileSync(ownerFile, "utf8")) as { token?: unknown }).token !== token) return;
    } catch {
      return;
    }
    const gone = this.path(`${LEFTOVER}released-${token}`);
    try {
      renameSync(lockDir, gone);
    } catch {
      return; // gone already, or it cannot move: without refreshes it goes stale
    }
    try {
      rmSync(gone, { recursive: true, force: true });
    } catch {
      // a leftover: the next holder sweeps it
    }
  }

  /** Remove what earlier locks left beside `sync.lock/` once it is older than the stale age:
   *  no waiter can still act on having judged that lock stale. Silent; the next holder retries. */
  private sweepLeftovers(staleMs: number): void {
    let names: string[];
    try {
      names = readdirSync(this.root);
    } catch {
      return;
    }
    for (const name of names) {
      if (!name.startsWith(LEFTOVER)) continue;
      const p = this.path(name);
      try {
        if (Date.now() - lstatSync(p).mtimeMs > staleMs) rmSync(p, { recursive: true, force: true });
      } catch {
        // swept by another run first, or it cannot go yet
      }
    }
  }
}

/** Try to take `sync.lock/`: mkdir, then create the owner record exclusively. A run whose dir
 *  was broken as owner-less before it wrote the record loses to whichever run creates one
 *  first (EEXIST), or finds the dir gone (ENOENT). */
function acquire(lockDir: string, ownerFile: string, token: string, refreshMs: number, afterMkdir?: () => void): boolean {
  try {
    mkdirSync(lockDir); // atomic: fails if it exists
  } catch (err) {
    if (errCode(err) === "EEXIST") return false;
    throw err;
  }
  afterMkdir?.();
  const record = { pid: process.pid, host: hostname(), token, at: Date.now(), refreshMs };
  try {
    writeFileSync(ownerFile, JSON.stringify(record), { flag: "wx" });
  } catch (err) {
    const code = errCode(err);
    if (code === "EEXIST" || code === "ENOENT") return false;
    try {
      rmSync(ownerFile, { force: true });
      rmdirSync(lockDir);
    } catch {
      // not ours to clear any more
    }
    throw err;
  }
  touch(ownerFile);
  return true;
}

/** Hold `release` until the function returned is called (k251). While this process takes or
 *  holds a lock, a stop that would end it – one no listener of its own handles; not on Windows,
 *  where a process is ended without a signal it can catch – gives every lock it holds up first.
 *  A stop can never release a lock it was only waiting for (each release checks its token), nor
 *  a SIGKILL any: the next run breaks a lock a dead owner left (`deadOwner`). */
function releaseOnStop(release: () => void): () => void {
  held.add(release);
  if (held.size === 1 && process.platform !== "win32") {
    for (const signal of STOPS) {
      if (process.listenerCount(signal) > 0) continue; // the program's own stop, not ours to end
      const listener = () => stopped(signal);
      listening.set(signal, listener);
      process.on(signal, listener);
    }
  }
  return () => {
    held.delete(release);
    if (held.size === 0) unlisten();
  };
}

function unlisten(): void {
  for (const [signal, listener] of listening) process.removeListener(signal, listener);
  listening.clear();
}

/** A stop while this process takes or holds a lock: every lock it holds given up, then the end
 *  the signal would have brought – by the signal itself, its default action back; by its
 *  conventional status should a listener added since keep the process alive, which must not run
 *  on without its lock. */
function stopped(signal: Stop): void {
  for (const release of held) release();
  held.clear();
  unlisten();
  process.kill(process.pid, signal);
  process.exit(128 + constants.signals[signal]);
}

/** Is the lock stale? What the waiter saw of it when it is, else undefined. */
function judge(lockDir: string, ownerFile: string, staleMs: number, graceMs: number): StaleLock | undefined {
  let owner: Stats;
  try {
    owner = statSync(ownerFile);
  } catch {
    let dir: Stats;
    try {
      dir = statSync(lockDir);
    } catch {
      return undefined; // released meanwhile: the next attempt takes it
    }
    if (Date.now() - dir.mtimeMs <= graceMs) return undefined;
    return { ownerless: true, ino: dir.ino, mtimeMs: dir.mtimeMs };
  }
  const age = Date.now() - owner.mtimeMs;
  if (age <= staleMs && !deadOwner(ownerFile, age)) return undefined;
  return { ownerless: false, ino: owner.ino, mtimeMs: owner.mtimeMs };
}

/** Did the lock's owner die? Only for a record of this host whose pid is gone and that missed
 *  two of its own refreshes: a live holder in another pid namespace keeps refreshing. */
function deadOwner(ownerFile: string, age: number): boolean {
  let record: unknown;
  try {
    record = JSON.parse(fs.readFileSync(ownerFile, "utf8"));
  } catch {
    return false;
  }
  if (record === null || typeof record !== "object") return false;
  const { pid, host, refreshMs } = record as Record<string, unknown>;
  if (host !== hostname() || typeof pid !== "number" || !Number.isInteger(pid) || pid <= 0) return false;
  if (typeof refreshMs !== "number" || !(refreshMs > 0) || age <= 2 * refreshMs) return false;
  try {
    process.kill(pid, 0); // signal 0 sends nothing: it only asks whether the pid exists
    return false;
  } catch (err) {
    return errCode(err) === "ESRCH"; // EPERM: alive, another user's
  }
}

/** Stamp `path` with this run's clock (a network file system would stamp the server's). */
function touch(path: string): void {
  try {
    const now = new Date();
    utimesSync(path, now, now);
  } catch {
    // gone: released, or broken while this run stalled
  }
}
