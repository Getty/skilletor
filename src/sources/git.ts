// Git source backend (spec §4.4).
//
// resolve(): shallow clone/fetch into a URL/ref-specific cache, hard reset to ref.
//   The unpinned source retains its legacy URL-only cache; explicit refs never share it.
// check():   a SHA pin against the locked commit, without the remote when they match;
//            otherwise the commit the ref names per `git ls-remote` – the ref `git fetch`
//            would take, an annotated tag peeled – vs the locked commit.
// Git runs via execFile (no shell), with GIT_TERMINAL_PROMPT=0 so a hook never
// blocks on a credential prompt. The address and the ref follow `--` wherever git takes
// them, so it never reads one as an option (k85; `--`, unlike `--end-of-options`, predates
// git 2.24); only a SHA pin – hex, never an option – also reaches rev-parse and reset.
// When the remote is unreachable but a cache exists, resolve reuses it and reports a
// warning; without a cache – a repo without a commit is none – or with one that holds another
// commit than a SHA pin, it errors. A reused cache's checkout is its HEAD commit's, exactly (k92).
// The lock files a git killed midway leaves in a cache, `sweepGitCache` clears – the engine
// calls it only while it holds the sync lock, under which every resolve runs (spec §6.5).
// A cache a killed run was creating, resolve completes before it fetches (k90); in a cache,
// git never looks for a repository above it, nor takes one an exported GIT_DIR names (k91).
// What a run killed inside `reset --hard` left in the checkout, no served cache keeps (k92).
import { execFile, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readdirSync, rmSync, type Dirent } from "node:fs";
import { join, resolve as resolvePath } from "node:path";
import { gitEnv } from "../gitenv.ts";
import type { Source, SourceLocation } from "./types.ts";

export interface GitSourceOptions {
  url: string;
  ref?: string;
  cacheRoot: string;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 60_000;

/** The stops a process can catch (`STOPS` in state.ts, spec §6.5). */
const STOPS: readonly string[] = ["SIGTERM", "SIGINT", "SIGHUP"];

/** Windows: the `git` on PATH is Git for Windows' wrapper, which runs the real git as a child of
 *  its own, tied to it by nothing (git-wrapper.c: CreateProcess, inherited handles, a wait).
 *  execFile's timeout ends only the wrapper and settles at once: the real git ran on, its
 *  connection open, and a freed `check` slot let a ninth one start (k302). There a time limit
 *  ends the whole tree instead (`endTree`), here and in `add`'s probe (probe.ts, k308). The
 *  git calls elsewhere (engine.ts, gitignore.ts, hooks.ts) stay synchronous, without it: they
 *  read local repositories, never the network, so a git left behind ends on its own. */
export const END_TREE = process.platform === "win32";

/** How long a run whose tree was ended waits for git's output pipes to close before it gives
 *  up on them (`endTree`). */
const END_TREE_GRACE_MS = 2_000;

/** Git for Windows installs with core.autocrlf=true: a cache checked out there carried CRLF,
 *  every installed file differed from the same source on Linux, and a project synced on both
 *  reported updates on each switch. There the cache holds the repository's bytes, as git gives
 *  them on Linux and macOS, where nothing is added. core.longpaths: without it git stops at
 *  260 characters, which a source's deep tree under ~/.claude/skilletor/cache reaches. */
const CHECKOUT_AS_IS = process.platform === "win32"
  ? ["-c", "core.autocrlf=false", "-c", "core.eol=lf", "-c", "core.longpaths=true"]
  : [];

/** The name of a git source's cache dir under the cache root (spec §4.4): 16 hex digits of the
 *  sha256 of its identity – the URL alone when unpinned, else the JSON array `[url, ref]`. */
export function gitCacheName(url: string, ref?: string): string {
  const identity = ref ? JSON.stringify([url, ref]) : url;
  return createHash("sha256").update(identity).digest("hex").slice(0, 16);
}

/** The fetch refspec `git remote add` gives `origin`. */
const ORIGIN_REFSPEC = "+refs/heads/*:refs/remotes/origin/*";

/** The cache is not served: it holds another commit than the SHA pin asks for, or a checkout
 *  that cannot be brought back to its commit. */
class CacheRejected extends Error {}

/** Ends a git run whose time limit ran out with every process it started, so its connection is
 *  closed by the time the run fails (k302). `killTree` ends the tree while its root still lives
 *  to name it (Windows: `taskkill /T`); should it fail, the root at least is killed. The run
 *  settles once git's output pipes close – the last process holding them is gone – or after
 *  `graceMs`, when they are given up, so a process that escaped the kill cannot hold it. A run
 *  without pipes (the probe's) settles when the root exits.
 *  Parameters so a test can drive it where there is no taskkill. */
export function endTree(
  child: ChildProcess,
  killTree: (pid: number) => Promise<void> = taskkillTree,
  graceMs = END_TREE_GRACE_MS,
): void {
  if (child.pid === undefined) return; // never started: its run settles with the spawn error
  killTree(child.pid).catch(() => {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }).finally(() => {
    setTimeout(() => { child.stdout?.destroy(); child.stderr?.destroy(); }, graceMs).unref();
  });
}

/** `taskkill /T /F`: ends the process and every process below it. By its full path, never
 *  one PATH or the working directory offers. */
function taskkillTree(pid: number): Promise<void> {
  const taskkill = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "taskkill.exe");
  return new Promise((done, fail) => {
    execFile(taskkill, ["/PID", String(pid), "/T", "/F"], { windowsHide: true, timeout: END_TREE_GRACE_MS },
      (err) => (err ? fail(err) : done()));
  });
}

export class GitSource implements Source {
  private readonly opts: GitSourceOptions;

  constructor(opts: GitSourceOptions) {
    this.opts = opts;
  }

  private cacheDir(): string {
    return join(this.opts.cacheRoot, gitCacheName(this.opts.url, this.opts.ref));
  }

  private run(cwd: string, args: string[], timeoutMs?: number, env: Record<string, string> = {}): Promise<string> {
    const limit = timeoutMs ?? this.opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    return new Promise((resolvePromise, reject) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const child = execFile(
        "git",
        [...CHECKOUT_AS_IS, ...args],
        {
          cwd: cwd || undefined,
          ...(END_TREE ? {} : { timeout: limit }),
          // In a cache, git takes its `.git` or no repository (k90): one a killed `git init` left
          // unfinished is none to git, which would look further up – `~/.claude` may be a repo.
          // Never one an exported GIT_DIR or GIT_WORK_TREE names (k91).
          env: gitEnv({ ...(cwd ? { GIT_CEILING_DIRECTORIES: resolvePath(cwd, "..") } : {}), ...env }),
          maxBuffer: 32 * 1024 * 1024,
          windowsHide: true,
        },
        (err, stdout, stderr) => {
          clearTimeout(timer);
          // A git ended by a stop, not by our timeout's kill, is this process's stop too (k293): a
          // stop sent to the whole process group reaches git as well, and a git that died first
          // failed the fetch – the sync ended with a warning and 0, not by the signal. Raised here,
          // it ends this process as the stop itself would, its lock given up first (spec §6.5).
          if (err?.signal && !err.killed && STOPS.includes(err.signal) && process.platform !== "win32") {
            process.kill(process.pid, err.signal);
          }
          // Trimmed: git's stderr, and Node's "Command failed: …" when git wrote none, end in a
          // newline, which a report would show escaped as a stray `\n` (k87).
          if (err) reject(new Error(`git ${args.join(" ")}: ${stderr.toString().trim() || err.message.trim()}`));
          else resolvePromise(stdout.toString());
        },
      );
      if (END_TREE && limit > 0) timer = setTimeout(() => endTree(child), limit); // 0: none, as for execFile
    });
  }

  private isRepo(dir: string): boolean {
    return existsSync(join(dir, ".git"));
  }

  async resolve(): Promise<SourceLocation> {
    const dir = this.cacheDir();
    const ref = this.opts.ref;
    try {
      if (!this.isRepo(dir)) {
        mkdirSync(dir, { recursive: true });
        await this.run(dir, ["init", "-q"]);
        await this.run(dir, ["remote", "add", "--", "origin", this.opts.url]);
      } else {
        await this.repair(dir);
      }

      let resetTarget = "FETCH_HEAD";
      if (ref && isCommitish(ref)) {
        try {
          await this.run(dir, ["fetch", "--depth", "1", "--", "origin", ref]);
        } catch {
          await this.run(dir, ["fetch", "origin"]);
          resetTarget = ref;
        }
      } else {
        await this.run(dir, ["fetch", "--depth", "1", "--", "origin", ref ?? "HEAD"]);
      }
      await this.run(dir, ["reset", "--hard", resetTarget]);
      // reset --hard leaves every file its index does not track: what a killed reset wrote for a
      // commit upstream has dropped since would stay in every checkout after (k92).
      await this.run(dir, ["clean", "-ffdxq"]);

      return { dir, version: await this.version(dir) };
    } catch (err) {
      if (this.isRepo(dir)) {
        try {
          const version = await this.version(dir);
          await this.restore(dir);
          return { dir, version, warning: `git fetch failed for ${this.opts.url}, using cache (${(err as Error).message})` };
        } catch (cacheError) {
          // A repo without a commit is no cache; only a refused pin or checkout is worth naming.
          if (cacheError instanceof CacheRejected) {
            throw new Error(`git source ${this.opts.url} failed: ${(err as Error).message}; ` +
              `cache rejected (${cacheError.message})`);
          }
        }
      }
      throw new Error(`git source ${this.opts.url} failed: ${(err as Error).message}`);
    }
  }

  /**
   * Make a cache a run killed while creating it left fit to fetch into, keeping what it holds
   * (k90): a `.git` `git init` never finished is finished – a no-op on a whole repo – and a repo
   * without `origin` gets it. An `origin` naming another address is pointed at the source's, one
   * without a fetch refspec – `remote add` killed between its two config writes, whose fallback
   * `git fetch origin` would take only the remote's HEAD – gets `remote add`'s (k92); a failure
   * there fails the fetch. A whole cache costs one config read and no write.
   */
  private async repair(dir: string): Promise<void> {
    const origin = await this.run(dir, ["config", "--local", "-z", "--get-regexp", "^remote\\.origin\\.(url|fetch)$"])
      .then(configEntries, () => new Map<string, string>());
    const url = origin.get("remote.origin.url");
    if (url === undefined) {
      await this.run(dir, ["init", "-q"]);
      await this.run(dir, ["remote", "add", "--", "origin", this.opts.url]);
      return;
    }
    if (url !== this.opts.url) await this.run(dir, ["remote", "set-url", "--", "origin", this.opts.url]);
    if (!origin.has("remote.origin.fetch")) await this.run(dir, ["config", "--local", "remote.origin.fetch", ORIGIN_REFSPEC]);
  }

  /**
   * Bring the checkout of a cache about to be served offline back to exactly its HEAD commit,
   * without the network (k92). `reset --hard` writes the checkout, then the index, then moves
   * HEAD: a run killed inside it leaves the new commit's files – changed, deleted, added, even
   * ignored ones – under the old commit's HEAD, and so its version. A clean checkout costs one
   * `git status` and no write (it takes no optional lock to refresh the index); any other is
   * reset to HEAD and cleaned of every file HEAD does not track, or rejected when it cannot be.
   */
  private async restore(dir: string): Promise<void> {
    const status = ["status", "--porcelain", "--ignored", "--untracked-files=normal"];
    const clean = await this.run(dir, status, undefined, { GIT_OPTIONAL_LOCKS: "0" }).then((out) => out === "", () => false);
    if (clean) return;
    try {
      await this.run(dir, ["reset", "--hard", "HEAD"]);
      await this.run(dir, ["clean", "-ffdxq"]);
    } catch (err) {
      throw new CacheRejected(`its checkout cannot be brought back to HEAD: ${(err as Error).message}`);
    }
  }

  private async version(dir: string): Promise<string> {
    const ref = this.opts.ref;
    if (ref && isCommitish(ref)) {
      // Validate even on fallback: a repo's existence is no proof it holds this pin.
      const head = (await this.run(dir, ["rev-parse", "--verify", "HEAD^{commit}"])).trim();
      // What the pin names in this cache; "" for nothing: ambiguous, absent, or a tag or
      // branch named like a SHA prefix (a date) that the fetch resolved by name.
      const pin = await this.run(dir, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`])
        .then((out) => out.trim(), () => "");
      // A prefix of HEAD must resolve to HEAD unambiguously. Any other ref counts as such a
      // name unless it names another commit here – or is a full SHA, which git fetch only
      // ever reads as an object id.
      const byName = ref.length < 40 && (pin === "" || pin === head);
      const held = head.startsWith(ref.toLowerCase()) ? pin === head : byName;
      if (!held) throw new CacheRejected(`cached commit ${head} does not match requested pin ${ref}`);
    }
    const sha = (await this.run(dir, ["rev-parse", "--short", "HEAD"])).trim();
    return `git:${sha}`;
  }

  async check(cachedVersion: string | undefined): Promise<boolean> {
    if (!cachedVersion) return true;
    const ref = this.opts.ref;
    const cached = cachedVersion.replace(/^git:/, "").toLowerCase();
    // A SHA pin the lock already holds never moves: decided without the remote.
    if (ref && isCommitish(ref) && samePrefix(cached, ref.toLowerCase())) return false;

    // The commit the ref names upstream. Nothing – a SHA pin the lock does not hold, or a
    // ref that is gone – counts as changed; a tag named like a SHA (a date) compares by name.
    // ls-remote lists every ref ending in `/<pattern>`, a tag's peeled line only when asked
    // for; these patterns cover each name in REF_RULES, and remoteCommit picks among them.
    const name = ref ?? "HEAD";
    const patterns = [name, `${name}/HEAD`].flatMap((p) => [p, `${p}^{}`]);
    const out = await this.run("", ["ls-remote", "--", this.opts.url, ...patterns], this.opts.timeoutMs);
    const remote = remoteCommit(out, name);
    return !(cached.length > 0 && remote.startsWith(cached));
  }
}

/** git's order for a short ref name (`ref_rev_parse_rules`): the ref `git fetch` takes. */
const REF_RULES: ((ref: string) => string)[] = [
  (r) => r, (r) => `refs/${r}`, (r) => `refs/tags/${r}`, (r) => `refs/heads/${r}`,
  (r) => `refs/remotes/${r}`, (r) => `refs/remotes/${r}/HEAD`,
];

/**
 * The commit `ref` names in `git ls-remote` output: of the refs listed, the one git ranks
 * first, through its peeled `^{}` line when it is a tag object. "" when none is listed.
 */
function remoteCommit(lsRemote: string, ref: string): string {
  const shas = new Map<string, string>();
  for (const line of lsRemote.split("\n")) {
    const [sha, name] = line.split("\t");
    if (sha && name) shas.set(name, sha.toLowerCase());
  }
  for (const rule of REF_RULES) {
    const name = rule(ref);
    const sha = shas.get(`${name}^{}`) ?? shas.get(name);
    if (sha) return sha;
  }
  return "";
}

/** The name `cacheDir` gives a cache: 16 hex digits of a sha256 (url caches share the scheme). */
const CACHE_NAME = /^[0-9a-f]{16}$/;

/**
 * The lock files, relative to `.git`, git takes for what resolve runs: `remote` (config),
 * `fetch` (shallow, packed-refs; reftable's table list), `reset` (index, HEAD, ORIG_HEAD) –
 * besides the ref locks under `refs/`, which `refLocks` finds.
 */
const LOCK_FILES = [
  "index.lock", "shallow.lock", "config.lock", "HEAD.lock", "ORIG_HEAD.lock", "packed-refs.lock",
  join("reftable", "tables.list.lock"),
];

/**
 * How old a lock file must be to count as a dead git's: the sync lock's stale age (spec §6.5).
 * No resolve runs while the sweep does, but git can run outside the sync lock: the
 * `maintenance run --auto --detach` each fetch starts, a git child that outlived its killed run.
 */
const STALE_LOCK_MS = 5 * 60_000;

/**
 * Remove the lock files a git killed midway left in the git caches of `cacheRoot` – git never
 * removes another process's lock, so each later fetch or reset of that cache would fail. A git
 * cache is a dir named like `cacheDir`'s with a real `.git` directory; only the names in
 * LOCK_FILES and `*.lock` files under `.git/refs` go, each once older than STALE_LOCK_MS.
 * Only safe while no resolve can run – the caller holds the sync lock (spec §6.5). Never
 * throws: whatever cannot be cleared now is tried again by the next run.
 */
export function sweepGitCache(cacheRoot: string): void {
  let names: string[];
  try {
    names = readdirSync(cacheRoot);
  } catch {
    return; // no cache yet, or none readable: nothing to sweep
  }
  const now = Date.now();
  for (const name of names) {
    if (!CACHE_NAME.test(name)) continue;
    const gitDir = join(cacheRoot, name, ".git");
    try {
      if (!lstatSync(gitDir).isDirectory()) continue; // a symlink or a gitfile: not one git init made
    } catch {
      continue;
    }
    for (const path of [...LOCK_FILES.map((f) => join(gitDir, f)), ...refLocks(join(gitDir, "refs"))]) {
      try {
        const st = lstatSync(path);
        if (st.isFile() && now - st.mtimeMs > STALE_LOCK_MS) rmSync(path, { force: true });
      } catch {
        // absent, or left for the next run
      }
    }
  }
}

/**
 * Every `*.lock` file under `dir` (a `.git/refs`), never through a symlink. A ref name cannot
 * end in `.lock` (git check-ref-format), so each is a ref lock. One readdir per directory: the
 * loose refs a cache holds – a few after a shallow fetch, every branch and tag after the full
 * fetch a SHA pin falls back to – never the object store.
 */
function refLocks(dir: string): string[] {
  let entries: Dirent[];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const e of entries) {
    const path = join(dir, e.name);
    if (e.isDirectory()) out.push(...refLocks(path));
    else if (e.isFile() && e.name.endsWith(".lock")) out.push(path);
  }
  return out;
}

/** `git config -z` output – `key\nvalue\0` per entry, a key alone for one without a value – as key → last value. */
function configEntries(out: string): Map<string, string> {
  const entries = new Map<string, string>();
  for (const entry of out.split("\0")) {
    if (entry === "") continue;
    const nl = entry.indexOf("\n");
    entries.set(nl < 0 ? entry : entry.slice(0, nl), nl < 0 ? "" : entry.slice(nl + 1));
  }
  return entries;
}

/** A full or abbreviated commit SHA. */
function isCommitish(ref: string): boolean {
  return /^[0-9a-f]{7,40}$/i.test(ref);
}

/** Do two (lowercase) SHAs, either abbreviated, name the same commit? */
function samePrefix(a: string, b: string): boolean {
  return a.length > 0 && b.length > 0 && (a.startsWith(b) || b.startsWith(a));
}
