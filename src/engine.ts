// The engine: wire config, sources, catalog, render, apply, lock, state and
// report into sync / check / status (spec §6.1, §6.6, §7). Never throws through
// to process exit without a message: a config error touches nothing, a fetch
// error falls back to the cache with a warning, a template error leaves the item
// as it was.
import { execFileSync } from "node:child_process";
// userInfo is called through the module object so a test can fault it (k161, test/engine.test.ts):
// on Bun a named import of a builtin never follows a patched property.
import os, { hostname, platform } from "node:os";
import { existsSync, readFileSync, realpathSync, rmSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve as resolvePath, sep } from "node:path";
import {
  HARNESSES, ITEM_TYPES, loadConfig, nameKey, pathList, PLUGIN_MANIFEST, pluginItemsRoot, WILDCARD, type BackendKind, type BundleItem, type Harness, type ItemType, type LoadedConfig, type Origin,
  type ResolvedSource, type ScopeConfig, type WildcardItem,
} from "./config.ts";
import {
  BundleError, entryMiss, expandBundle, matchEntry, matchesPattern, sameIdentity, type Chain,
} from "./bundles.ts";
import {
  defaultHermesHome, defaultMarkers, detectHarnesses, detectProjectHarnesses, isPluginKey, lockKey, parseLockKey, placeOutput, pluginKey, receivers, rootOf, rootOfKey, selectTargets, servedVia, supports,
  targetGaps, allRoots, isBlockType, lacksLocalPrefix, LAYOUTS, type HarnessMarkers, type RootContext, type TargetSelection,
} from "./targets.ts";
import {
  codexHookTrusted, inspectAgentsMd, parseRulesFile, pointerLines, projectDocLimit, rulesFileText, RULES_FILE, withBlock,
  type Inspection, type Section,
} from "./agentsmd.ts";
import { atomicWrite, claudeConfigDirOf, hashBuffer, sameFile, samePath, toPosix } from "./fsutil.ts";
import { gitEnv } from "./gitenv.ts";
import { convertForTarget } from "./convert.ts";
import { expandHome, LocalSource } from "./sources/local.ts";
import { gitCacheName, GitSource, sweepGitCache } from "./sources/git.ts";
import { sweepUrlCache, urlCacheName, UrlSource } from "./sources/url.ts";
import type { Source, SourceLocation } from "./sources/types.ts";
import { scan, type Catalog, type CatalogItem } from "./catalog.ts";
import { build, executables, rendersEmpty, type RenderContext } from "./render.ts";
import { apply, heldEdits, holds, isValidItemName, localEdits, renderVsDisk, wouldHold, type LocalEdit, type PlanItem } from "./apply.ts";
import { unifiedDiff } from "./unidiff.ts";
import { readLock, writeLock, type Lock, type LockEntry, type SkipReason } from "./lock.ts";
import { State, type SourceRead } from "./state.ts";
import {
  blockEntries, CODEX_ENTRIES, gitTracked, hasBlock, isGitWorkTree, LOCAL_ENTRIES, PROJECT_CLAUDE_ENTRIES, SKILL_GITIGNORE,
  skillGitignorePath, updateGitignore, updateWorktreeInclude, withSkillGitignore, WORKTREE_INCLUDE,
} from "./gitignore.ts";
import { skillsWarning, missingSkills, skillRoots, type SkillsMissing } from "./agent-skills.ts";
import { planClaudeSettings, type SettingsPlan } from "./claudesettings.ts";
import {
  emptyScopeReport, keyToTypeName, type DetachCopy, type DiscardCopy, type HeldItem, type ItemChange, type ScopeReport, type SyncReport,
  type TrustRequest,
} from "./report.ts";

export interface EngineContext {
  home: string;
  projectDir?: string;
  stateRoot: string;
  cacheRoot?: string;
  host?: { name: string; os: string };
  user?: { name: string; home: string };
  /** Per-source network timeout (the SessionStart hook uses 5 s). */
  timeoutMs?: number;
  /** How long a run waits for another holder of `sync.lock/` (spec §6.5; default 5 s). */
  lockTimeoutMs?: number;
  /** Harness detection markers (spec §14.1); default from `home` and `$CODEX_HOME`. Hermes
   *  has none: it is a target only when `targets` names it (spec §16.2). */
  markers?: HarnessMarkers;
  /** `$CODEX_HOME` (spec §14.2): root of user-scope Codex agents and markers; default from the env. */
  codexHome?: string;
  /** `$HERMES_HOME` (spec §16.2): root of user-scope Hermes skills; default from the env,
   *  else the home the last user-scope sync recorded, else Hermes' default home. */
  hermesHome?: string;
  /** Does a user-scope root lie inside a git work tree (spec §6.4)? Default: ask git. */
  isGitWorkTree?: (dir: string) => boolean;
  /** Which of `paths` (relative to the target root `dir`) does git track (spec §6.4)?
   *  Default: one `git ls-files`; outside a work tree, or when git fails, none. */
  gitTracked?: (dir: string, paths: string[]) => string[];
  /** `CLAUDE_PLUGIN_ROOT` (spec §6.8): the running plugin's install, which names the
   *  marketplace skilletor is installed from; default from the env. */
  pluginRoot?: string;
  /** `CLAUDE_CONFIG_DIR` (k142): Claude Code's config dir, where its plugin state lives; default
   *  from the env, else `<home>/.claude`. Only that state is read from it (spec §6.8). */
  claudeConfigDir?: string;
  /** Epoch ms (the hooks, spec §8): a scope whose sources are not resolved by then does not
   *  reach its apply – the sync stops there before the scope's primary writes; earlier scopes may
   *  already have completed. What follows that point is local, reducing the chance that a caller
   *  killed at a later timeout stops it midway. */
  deadline?: number;
}

export interface SyncOptions {
  scope?: "user" | "project" | "all";
  force?: boolean;
  /** Sync only when a local check (`check`'s `local`), made once the sync lock is held, still
   *  finds a difference; else nothing runs and the report has no scopes. The checkout-move hook
   *  (spec §8): Claude Code fires two for one `cd`, and the one that waited out the other's
   *  sync finds nothing left to do. */
  ifChanged?: boolean;
}

export interface CheckOptions extends SyncOptions {
  /** Compare each scope's lock with its config only (the checkout-move hook, spec §8): no
   *  source is asked whether it moved – no fetch, no `ls-remote`, no request. */
  local?: boolean;
}

type ScopeName = "user" | "project";

export function cacheRootOf(ctx: EngineContext): string {
  return ctx.cacheRoot ?? join(ctx.stateRoot, "cache");
}

/** The scope's `.claude` directory: config, lock and the claude target root. */
export function targetDirOf(ctx: EngineContext, scope: ScopeName): string {
  return scope === "user" ? claudeConfigDirOf(ctx.home, ctx.claudeConfigDir) : join(ctx.projectDir!, ".claude");
}

/** The directory every target root of a scope lives under: `~` or the project root. */
function baseOf(ctx: EngineContext, scope: ScopeName): string {
  return scope === "user" ? ctx.home : ctx.projectDir!;
}

/**
 * The project dir, unless it is the home dir itself (a session started in `~`, or `~`
 * a git checkout): then there is no project scope (spec §6.1) – its config, lock and
 * target dir would be the user scope's.
 */
export function projectDirOf(ctx: EngineContext): string | undefined {
  if (!ctx.projectDir || samePath(ctx.projectDir, ctx.home)) return undefined;
  return ctx.projectDir;
}

/** True when a project dir was given but it is the home dir (no project scope). */
export function projectIsHome(ctx: EngineContext): boolean {
  return Boolean(ctx.projectDir) && projectDirOf(ctx) === undefined;
}

/** `ctx` with the project scope dropped when the project dir is the home dir. */
function scoped(ctx: EngineContext): EngineContext {
  return projectIsHome(ctx) ? { ...ctx, projectDir: undefined } : ctx;
}

/** The CLAUDE.md files Claude Code reads for a scope (spec §14.8). */
function claudeMemoryFiles(ctx: EngineContext, scope: ScopeName): string[] {
  const base = baseOf(ctx, scope);
  return scope === "user" ? [join(claudeConfigDirOf(ctx.home, ctx.claudeConfigDir), "CLAUDE.md")] : [join(base, "CLAUDE.md"), join(base, ".claude", "CLAUDE.md")];
}

/** `$CODEX_HOME`, injected or from the environment; empty means unset. */
function codexHomeOf(ctx: EngineContext): string | undefined {
  return (ctx.codexHome ?? process.env.CODEX_HOME) || undefined;
}

/** Hermes' default home for this machine (`~/.hermes`; `%LOCALAPPDATA%\hermes` on Windows). */
function hermesDefaultOf(ctx: EngineContext): string {
  return defaultHermesHome(ctx.home);
}

/** The Hermes home the user scope's `hermes:` entries were last synced under (spec §16.2):
 *  the recorded one, else the default. Never throws. */
function recordedHermesHome(ctx: EngineContext): string {
  try {
    return new State(ctx.stateRoot).hermesHome() ?? hermesDefaultOf(ctx);
  } catch {
    return hermesDefaultOf(ctx); // the state dir cannot be read
  }
}

/**
 * The Hermes home this run serves (spec §16.2): `$HERMES_HOME`, injected or from the
 * environment – the plugin passes the session's –, else the recorded one, else Hermes' default.
 * So a run no Hermes started (a Claude Code session) sees the same home, and with it the
 * same targets and root, as the Hermes session before it.
 */
function hermesHomeOf(ctx: EngineContext): string {
  const given = ctx.hermesHome ?? process.env.HERMES_HOME;
  return given ? resolvePath(expandHome(given, ctx.home)) : recordedHermesHome(ctx);
}

/** Where a scope's roots live (spec §14.2, §16.2). */
function rootContextOf(ctx: EngineContext, scope: ScopeName): RootContext {
  const rc: RootContext = { base: baseOf(ctx, scope), scope, claudeDir: claudeConfigDirOf(ctx.home, ctx.claudeConfigDir), codexHome: codexHomeOf(ctx), hermesHome: hermesHomeOf(ctx) };
  if (scope === "project") {
    const root = pluginRootOf(ctx.projectDir!);
    if (root !== undefined) rc.pluginRoot = root;
  }
  return rc;
}

/** The project's plugin items root (k286), or undefined without a usable plugin manifest: then
 *  `plugin:` lock entries have no root and are kept untouched (config load refuses a declared
 *  one). */
function pluginRootOf(projectDir: string): string | undefined {
  try {
    return pluginItemsRoot(projectDir);
  } catch {
    return undefined;
  }
}

/** Active targets per scope (spec §14.1, k229); throws a TargetError when none apply.
 * `includeProject` is false for a user-only operation, which must not read project evidence. */
export function targetsOf(ctx: EngineContext, config: LoadedConfig, includeProject = true): TargetSelection {
  const markers = ctx.markers ?? defaultMarkers(ctx.home, codexHomeOf(ctx), ctx.claudeConfigDir || process.env.CLAUDE_CONFIG_DIR || undefined);
  const configured: { user?: Harness[]; project?: Harness[]; projectEvidence?: Harness[] } = {
    user: config.user.targets,
    project: config.project?.targets,
  };
  const projectDir = projectDirOf(ctx);
  if (includeProject && projectDir && config.project && config.project.targets === undefined) {
    const targetDir = targetDirOf(ctx, "project");
    const lockPath = join(targetDir, "skilletor.lock.json");
    const inUse = existsSync(join(targetDir, "skilletor.json")) || existsSync(join(targetDir, "skilletor.local.json")) || existsSync(lockPath);
    if (inUse) configured.projectEvidence = detectProjectHarnesses(projectDir, readLock(lockPath));
  }
  return selectTargets(configured, detectHarnesses(markers), markers);
}

/**
 * For a run Hermes started (spec §16.4): while `hermes` is no machine target – it is never
 * detected, so until the user config's `targets` names it – the line that says how to opt in,
 * naming the targets in use plus `hermes`. Undefined when Hermes is a target, or when the
 * config or the targets cannot be read (that error is reported on its own). Never throws.
 */
export function hermesOptInHint(ctx: EngineContext): string | undefined {
  let machine: Harness[];
  try {
    machine = targetsOf(ctx, loadConfig({ home: ctx.home, claudeConfigDir: ctx.claudeConfigDir, projectDir: projectDirOf(ctx) }), false).user;
  } catch {
    return undefined;
  }
  if (machine.includes("hermes")) return undefined;
  const wanted = [...machine, "hermes"].map((h) => `"${h}"`).join(", ");
  return `Hermes gets no skills: "hermes" is not in "targets"; to opt in, set "targets": [${wanted}] in ~/.claude/skilletor.json`;
}

/** Load config and select targets; either failure is one message, nothing touched. */
function loadWithTargets(
  ctx: EngineContext, includeProject = true,
): { config: LoadedConfig; targets: TargetSelection } | { error: string } {
  try {
    const config = loadConfig({ home: ctx.home, claudeConfigDir: ctx.claudeConfigDir, projectDir: ctx.projectDir });
    return { config, targets: targetsOf(ctx, config, includeProject) };
  } catch (err) {
    return { error: (err as Error).message };
  }
}

/**
 * The backend a source is built from – the one value both the trust check and backend
 * construction consume, so they cannot disagree (spec §3, §4.3).
 */
export interface ResolvedBackend {
  kind: BackendKind;
  /** git/url: as configured. local: absolute and normalized – the real path when the
   *  directory exists. */
  address: string;
  /** The config file the chosen field came from. */
  origin: Origin;
  /** git only: the ref to check out (not part of the identity). */
  ref?: string;
  /** Where the source's skills lie, for the scan of what the backend resolves to (spec §4.1,
   *  k126); absent: the source layout. Not part of the identity either – it picks no cache
   *  and binds no trust. */
  path?: string[];
}

/** A `local` field as an absolute path: the real path when it is an existing directory. */
function localDir(path: string, home: string): { path: string; exists: boolean } {
  const abs = resolvePath(expandHome(path, home));
  try {
    if (statSync(abs).isDirectory()) return { path: realpathSync(abs), exists: true };
  } catch {
    // missing or unreadable: not there
  }
  return { path: abs, exists: false };
}

/**
 * Choose a source's backend (spec §3, author mode): `local` if that directory exists, else
 * `git`, else `url`; a `local` alone whose directory is missing stays `local` (resolving
 * it errors). The origin is the chosen field's; a field without one counts as `project`.
 * Whichever is chosen, the source's `path` goes with it (k126).
 */
export function resolveBackend(src: ResolvedSource, home: string): ResolvedBackend {
  const b = chosenBackend(src, home);
  if (src.path !== undefined) b.path = pathList(src.path);
  return b;
}

function chosenBackend(src: ResolvedSource, home: string): ResolvedBackend {
  const origin = (kind: BackendKind): Origin => src.origins[kind] ?? "project";
  const local = src.local === undefined ? undefined : localDir(src.local, home);
  if (local?.exists) return { kind: "local", address: local.path, origin: origin("local") };
  if (src.git !== undefined) {
    const b: ResolvedBackend = { kind: "git", address: src.git, origin: origin("git") };
    if (src.ref !== undefined) b.ref = src.ref;
    return b;
  }
  if (src.url !== undefined) return { kind: "url", address: src.url, origin: origin("url") };
  if (local) return { kind: "local", address: local.path, origin: origin("local") };
  throw new Error(`source ${src.name} has no backend`);
}

/** The backend object for a resolved backend – nothing else is consulted. */
export function makeBackend(backend: ResolvedBackend, cacheRoot: string, timeoutMs?: number): Source {
  switch (backend.kind) {
    case "local":
      return new LocalSource(backend.address); // missing dir -> resolve errors
    case "git":
      return new GitSource({ url: backend.address, ref: backend.ref, cacheRoot, timeoutMs });
    case "url":
      return new UrlSource({ url: backend.address, cacheRoot, timeoutMs });
  }
}

/** Resolve a backend. */
type Resolver = (backend: ResolvedBackend) => Promise<SourceLocation>;

/**
 * A sync's resolver (spec §6.1, k83): each backend is resolved once per run, and every source
 * name that uses it – in either scope – gets that one result. Names with one git URL and ref
 * share one cache dir (§4.4), and a sync resolves in parallel: two gits must never work one
 * cache at once. The key is the backend identity, which names one cache; nothing else goes
 * into a resolve – a `url` cache's If-None-Match is the version it keeps with its tree
 * (k82), so a 304 answers the tree every sharer reads. Made per run under the sync lock,
 * never kept: a later run fetches again.
 */
function runResolver(cacheRoot: string, timeoutMs?: number): Resolver {
  const runs = new Map<string, Promise<SourceLocation>>();
  return (backend) => {
    const key = backendKey(backend);
    let run = runs.get(key);
    if (!run) {
      run = makeBackend(backend, cacheRoot, timeoutMs).resolve();
      runs.set(key, run);
    }
    return run;
  };
}

/** A backend's identity – kind, address, ref: the one remote (and cache) it names. */
function backendKey(backend: ResolvedBackend): string {
  return JSON.stringify([backend.kind, backend.address, backend.ref ?? null]);
}

/** The sources a scope resolves against (spec §3): the user config's alone for the user
 *  scope, the merged map for the project scope. */
export function sourcesOf(config: LoadedConfig, scope: ScopeName): Map<string, ResolvedSource> {
  return scope === "user" ? config.userSources : config.sources;
}

/** A trust request for source `name`, naming the backend that would be used (spec §4.3). */
export function trustRequestOf(name: string, backend: ResolvedBackend): TrustRequest {
  return { name, kind: backend.kind, url: backend.address };
}

/** Every source a scope references, through explicit entries, wildcards or bundles. */
export function scopeSources(scopeCfg: ScopeConfig): string[] {
  return [...new Set([...scopeCfg.install, ...scopeCfg.wildcards, ...scopeCfg.bundles].map((i) => i.source))];
}

/** How a bundle entry is named in reports, `status` and the lock's `via`: `bundle:perl@shared`. */
export function bundleLabel(b: { name: string; source: string }): string {
  return `bundle:${b.name}@${b.source}`;
}

const TYPE_DIR: Record<ItemType, string> = { skill: "skills", agent: "agents", rule: "rules" };

function sourceVersion(lock: Lock, sourceName: string): string | undefined {
  for (const entry of Object.values(lock)) if (entry.source === sourceName) return entry.version;
  return undefined;
}

/** A record entry for what a sync read of a source through `backend` (spec §14.3, k80). */
function sourceRead(backend: ResolvedBackend, version: string): SourceRead {
  const read: SourceRead = { kind: backend.kind, address: backend.address, version };
  if (backend.ref !== undefined) read.ref = backend.ref;
  if (backend.path !== undefined) read.path = backend.path;
  return read;
}

/**
 * The version `check` compares a source with (spec §14.3, k80): the one the last sync read, so
 * a source with nothing in the lock, or with entries kept at an older version, is not
 * "changed" every session. A version read through another backend (kind, address, ref)
 * proves nothing for this one: none, so the source counts as changed. Nor does one read with
 * another `path` (k126): the same tree offered other items, so a changed `path` is one sync,
 * like a changed `ref`. With no record – no sync since k80, or the last one failed – the
 * lock's, as before.
 */
function checkedVersion(read: SourceRead | undefined, backend: ResolvedBackend, lock: Lock, name: string): string | undefined {
  if (!read) return sourceVersion(lock, name);
  const same = read.kind === backend.kind && read.address === backend.address && read.ref === backend.ref &&
    JSON.stringify(read.path ?? null) === JSON.stringify(backend.path ?? null);
  return same ? read.version : undefined;
}

/** Entries of the user `~/.claude` block: the lock, the state dir when it lies under
 *  `~/.claude`, and the agent and rule patterns (spec §6.4). Never `skilletor.json`. */
function userClaudeEntries(claudeDir: string, stateRoot: string): string[] {
  const rel = relative(claudeDir, stateRoot);
  const under = rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
  return ["skilletor.lock.json", ...(under ? [rel.split(sep).join("/") + "/"] : []), ...LOCAL_ENTRIES];
}

/** The project's `origin` – of the repository found from `dir`, never an exported GIT_DIR's (k91). */
function gitRemote(dir: string): string {
  try {
    return execFileSync("git", ["-C", dir, "remote", "get-url", "origin"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
      env: gitEnv(),
    }).trim();
  } catch {
    return "";
  }
}

/**
 * The render inputs of a scope that come from neither the source nor the lock key (spec §5,
 * §14.3, k76): the config's vars (user < project < local) and, in the project scope, the
 * project with its git remote. Every item of the scope renders with them, and `check` counts
 * a change to them. The rest of the context is not among them: source defaults and bundle vars
 * move with the source's version; `harness` is the targets test's; `scope` and `item` are
 * fixed by the lock key; `target.dir` derives from the lock's base and `$CODEX_HOME` – the
 * environment of whichever harness ran the hook; `host` and `user` name the machine (a home
 * shared across hosts would sync at every switch). Reads the project's git config only.
 */
interface RenderInputs {
  vars: Record<string, unknown>;
  project?: { dir: string; name: string; git_remote: string };
}

function renderInputsOf(ctx: EngineContext, scope: ScopeName, scopeCfg: ScopeConfig): RenderInputs {
  if (scope !== "project") return { vars: scopeCfg.vars };
  const dir = ctx.projectDir!;
  return { vars: scopeCfg.vars, project: { dir, name: basename(dir), git_remote: gitRemote(dir) } };
}

/** `value` as JSON with every object's keys sorted: key order in a config file is no change. */
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return `{${Object.keys(obj).sort().filter((k) => obj[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/**
 * What a sync makes of unchanged sources and inputs, hashed with the inputs (k107): a release
 * that changes it bumps it, so each scope's record from an earlier version differs once and
 * `check` asks for one sync, which re-renders and records it. 2: a skill's files carry their
 * source's executable bit (k99). Without it, what an earlier version installed would wait for
 * a source to move.
 */
const RENDER_FORMAT = 2;

function renderInputsHash(inputs: RenderInputs): string {
  return hashBuffer(Buffer.from(canonicalJson({ format: RENDER_FORMAT, ...inputs }), "utf8"));
}

/** The sources a scope renders items from: those it declares, and those its lock holds
 *  entries of. None: no vars can make anything of it stale, and none are recorded (k76). */
function renderSources(scopeCfg: ScopeConfig, lock: Lock): string[] {
  return [...new Set([...scopeSources(scopeCfg), ...Object.values(lock).map((e) => e.source)])];
}

/** An item's `vars`: source defaults < bundle vars (bundle items only) < user < project < local
 *  (spec §5, §15.3). */
function itemVars(
  inputs: RenderInputs, sourceVars: Record<string, unknown>, bundleVars: Record<string, unknown> = {},
): Record<string, unknown> {
  return { ...sourceVars, ...bundleVars, ...inputs.vars };
}

function makeContext(
  ctx: EngineContext,
  inputs: RenderInputs,
  scope: ScopeName,
  harness: Harness,
  targetDir: string,
  item: { type: ItemType; name: string; source: string },
  sourceVars: Record<string, unknown>,
  bundleVars: Record<string, unknown> = {},
): RenderContext {
  return {
    vars: itemVars(inputs, sourceVars, bundleVars),
    project: inputs.project,
    scope,
    harness,
    target: { dir: targetDir },
    host: ctx.host ?? { name: hostname(), os: platform() },
    user: ctx.user ?? { name: os.userInfo().username, home: ctx.home },
    item: { name: item.name, type: item.type, source: item.source },
  };
}

/**
 * The configured source that serves a bundle entry of another source (spec §15.6): the one
 * whose `git`/`url` identity is `url`, among the scope's sources (`sourcesOf`: the user
 * scope sees the user config's alone, the project scope the merged map). Config names do
 * not matter; with several matches the first in config order serves.
 */
export function servingSource(config: LoadedConfig, scope: ScopeName, url: string): string | undefined {
  for (const src of sourcesOf(config, scope).values()) {
    const id = src.git ?? src.url;
    if (id !== undefined && sameIdentity(id, url)) return src.name;
  }
  return undefined;
}

/**
 * Bundle vars for one item from every chain it was reached through (spec §15.3): a key
 * every setting chain agrees on applies; a key set to different values applies from no
 * chain, and `conflict` gets the key and the bundles (labels) that set it.
 */
function mergeChainVars(
  chains: Chain[], source: string, conflict: (key: string, setters: string[]) => void,
): Record<string, unknown> {
  const values = new Map<string, { value: unknown; setter: string }[]>();
  for (const c of chains) {
    for (const [key, value] of Object.entries(c.vars)) {
      const setter = bundleLabel({ name: c.setters[key]!, source });
      values.set(key, [...(values.get(key) ?? []), { value, setter }]);
    }
  }
  const out: Record<string, unknown> = {};
  for (const [key, list] of values) {
    if (new Set(list.map((v) => JSON.stringify(v.value))).size === 1) {
      out[key] = list[0]!.value;
    } else {
      conflict(key, [...new Set(list.map((v) => v.setter))]);
    }
  }
  return out;
}

// ---- sync -------------------------------------------------------------------

/**
 * Run `fn` holding `sync.lock/` (spec §6.5), the one mutex over the locks, the target dirs
 * and the source cache: every resolve – a sync's, `available`'s, `install`'s – and every read
 * of a resolved tree runs under it. It waits for another holder up to the lock timeout, then
 * throws a `SyncLockTimeoutError`. Before `fn` it sweeps what a run that failed or died left in
 * the cache – a url update's trees, a killed git's lock files: while this run holds the lock,
 * no other can be inside a resolve.
 */
export function withSyncLock<T>(ctx: EngineContext, fn: (state: State) => Promise<T>): Promise<T> {
  const state = new State(ctx.stateRoot, { readOnce: true });
  return state.withLock(() => {
    const cacheRoot = cacheRootOf(ctx);
    sweepUrlCache(cacheRoot);
    sweepGitCache(cacheRoot);
    return fn(state);
  }, { timeoutMs: ctx.lockTimeoutMs });
}

export async function sync(ctx: EngineContext, opts: SyncOptions = {}): Promise<SyncReport> {
  return withSyncLock(ctx, async (state) => {
    if (opts.ifChanged) {
      const chk = await check(ctx, { scope: opts.scope, local: true });
      if (!chk.changed && !chk.error) return { scopes: [] }; // a config error: the sync reports it
    }
    return syncInner(scoped(ctx), opts, state);
  });
}

async function syncInner(ctx: EngineContext, opts: SyncOptions, state: State): Promise<SyncReport> {
  const loaded = loadWithTargets(ctx, opts.scope !== "user");
  if ("error" in loaded) return { scopes: [], error: loaded.error };
  const { config, targets } = loaded;
  const sel = opts.scope ?? "all";
  const report: SyncReport = { scopes: [] };
  const resolveSource = runResolver(cacheRootOf(ctx), ctx.timeoutMs);
  const noCopy: NoCopy[] = []; // what an active harness got no copy of, named once per run
  if (sel === "user" || sel === "all") {
    report.scopes.push(await syncScope(ctx, config, config.user, "user", targets.user, opts, state, resolveSource, noCopy));
    // The record lives while Hermes is a target (spec §16.2); its entries went with it – but for
    // those held for their local edits (k309), which still live under the recorded home.
    const userLock = readLock(join(targetDirOf(ctx, "user"), "skilletor.lock.json"));
    if (!targets.user.includes("hermes") && !Object.keys(userLock).some((key) => parseLockKey(key).harness === "hermes")) {
      state.putHermesHome(undefined);
    }
  }
  if ((sel === "project" || sel === "all") && config.project) {
    if (targets.projectUnresolved) {
      const rep = emptyScopeReport("project");
      rep.warnings.push(...targets.warnings);
      report.scopes.push(rep);
    } else {
      const rep = await syncScope(ctx, config, config.project, "project", targets.project, opts, state, resolveSource, noCopy);
      rep.warnings.unshift(...targets.warnings);
      report.scopes.push(rep);
    }
  }
  const trust = hookTrustWarning(ctx, targets);
  if (trust) report.warnings = [trust];
  const notes = runNotes(noCopy);
  if (notes.length) report.notes = notes;
  return report;
}

/** A declared item an active harness gets no copy of (spec §16.3): the harness has no place
 *  for the type, or reads another harness's copy in this scope. */
interface NoCopy {
  harness: Harness;
  type: ItemType;
  scope: ScopeName;
  /** The harness whose copy serves this one; absent: no counterpart. */
  via?: Harness;
}

const HARNESS_LABEL: Record<Harness, string> = { claude: "Claude Code", codex: "Codex", hermes: "Hermes" };

/** Why a harness has no place for the types it lacks, in a note's words. */
const NO_COUNTERPART: Partial<Record<Harness, string>> = { hermes: "Hermes has no agent files and no rules directory" };

/** Where a harness reads the copy of another, in a note's words. */
const SERVED_FROM: Partial<Record<Harness, string>> = { codex: ".agents/skills" };

/**
 * The run's notes (spec §16.3): one line per harness for the types it has no counterpart of,
 * one per harness and scope for what another harness's copy serves, each with a count per type.
 */
function runNotes(noCopy: NoCopy[]): string[] {
  const groups = new Map<string, { first: NoCopy; counts: Map<ItemType, number> }>();
  for (const n of noCopy) {
    const id = n.via === undefined ? n.harness : `${n.harness} ${n.scope} ${n.via}`;
    const g = groups.get(id) ?? { first: n, counts: new Map<ItemType, number>() };
    g.counts.set(n.type, (g.counts.get(n.type) ?? 0) + 1);
    groups.set(id, g);
  }
  return [...groups.values()].map(({ first, counts }) => {
    const label = HARNESS_LABEL[first.harness];
    const what = (["skill", "agent", "rule"] as const).filter((t) => counts.has(t)).map((t) => `${counts.get(t)} ${t}(s)`).join(" and ");
    if (first.via === undefined) {
      return `${what} not installed for ${label} (${NO_COUNTERPART[first.harness] ?? `${label} has no counterpart`})`;
    }
    return `${what} not installed for ${label} in the ${first.scope} scope ` +
      `(${label} reads the ${HARNESS_LABEL[first.via]} copy in ${SERVED_FROM[first.via] ?? "its own root"})`;
  });
}

/**
 * Codex skips plugin hooks the user has not trusted, silently (spec §14.8): when Codex
 * is a machine target and its config.toml has no trusted SessionStart hook for
 * skilletor, one warning for the run.
 */
function hookTrustWarning(ctx: EngineContext, targets: TargetSelection): string | undefined {
  if (!targets.user.includes("codex")) return undefined;
  const codexHome = codexHomeOf(ctx) || join(ctx.home, ".codex");
  if (codexHookTrusted(codexHome)) return undefined;
  return `Codex has not trusted skilletor's SessionStart hook (no trusted_hash for it in ${join(codexHome, "config.toml")}); ` +
    "until you trust it with /hooks in Codex, Codex sessions get no syncs and no rules";
}

/**
 * Sync one scope. A sync that stops with an error may have changed the lock – a partial
 * entry (spec §6.2, k71) – so the scope's records no longer hold: they are cleared, and
 * `check` counts every drift and the render inputs again until a sync finishes (spec §14.3).
 */
async function syncScope(
  ctx: EngineContext,
  config: LoadedConfig,
  scopeCfg: ScopeConfig,
  scope: ScopeName,
  harnesses: Harness[],
  opts: SyncOptions,
  state: State,
  resolveSource: Resolver,
  noCopy: NoCopy[],
): Promise<ScopeReport> {
  try {
    return await syncScopeRun(ctx, config, scopeCfg, scope, harnesses, opts, state, resolveSource, noCopy);
  } catch (err) {
    try {
      const lockPath = join(targetDirOf(ctx, scope), "skilletor.lock.json");
      state.putUnreached(lockPath, []);
      state.putSourcesRead(lockPath, {}); // `check` compares with the lock again (k80)
      state.putRenderInputs(lockPath, undefined); // what it rendered with is unknown (k76)
    } catch {
      // the state dir cannot be written: the error that stopped the sync is the one reported
    }
    throw err;
  }
}

async function syncScopeRun(
  ctx: EngineContext,
  config: LoadedConfig,
  scopeCfg: ScopeConfig,
  scope: ScopeName,
  harnesses: Harness[],
  opts: SyncOptions,
  state: State,
  resolveSource: Resolver,
  noCopy: NoCopy[],
  /** `resolveItems` (k143): collect what the scope resolves to here, then stop before anything
   *  is built or written – the report holds the warnings and trust requests up to that point. */
  collect?: ScopeResolution,
  /** `diffItems` (k309): build the plan, hand it over here, then stop before anything is written. */
  preview?: (p: PlanPreview) => void,
): Promise<ScopeReport> {
  const rep = emptyScopeReport(scope);
  const targetDir = targetDirOf(ctx, scope);
  const base = baseOf(ctx, scope);
  const rc = rootContextOf(ctx, scope);
  // Hermes no target: its entries go as an inactive target's, from the home they were synced under.
  if (scope === "user" && !harnesses.includes("hermes")) rc.hermesHome = recordedHermesHome(ctx);
  const lockPath = join(targetDir, "skilletor.lock.json");
  if (scope === "user" && !collect && !preview) {
    moveHermesHome(ctx, state, targetDir, rc, harnesses, rep.warnings, !opts.force && (scopeCfg.keepLocalEdits ?? []).includes("hermes"));
  }
  const oldLock = readLock(lockPath);
  const gitignoreOn = scopeCfg.gitignore !== false;
  // Read once, when the first item renders: every item renders with the same, and the record
  // below keeps what they rendered with (k76).
  let inputs: RenderInputs | undefined;
  const inputsOf = (): RenderInputs => (inputs ??= renderInputsOf(ctx, scope, scopeCfg));

  // Resolve every needed source in parallel (skip untrusted, warn on failure). The trust
  // check and the fetch use the one resolved backend (spec §3, §4.3); names that share a
  // backend share the run's one resolve of it (k83). What each name comes to – its warning, its
  // trust request, its place in `resolved` – is taken in the order of `names`, the order one
  // resolve after the other gives, never the order the resolves complete in (k165).
  const needed = scopeSources(scopeCfg);
  const sources = sourcesOf(config, scope);
  const resolved = new Map<string, { dir: string; version: string; backend: ResolvedBackend } | null>();
  const resolveAll = async (names: string[]) => {
    const outcomes = await Promise.all(
      [...new Set(names)].filter((n) => !resolved.has(n)).map(async (name) => {
        const src = sources.get(name);
        if (!src) return { name, value: null, warning: `unknown source: ${name}` };
        try {
          const backend = resolveBackend(src, ctx.home);
          if (!state.isTrusted(name, backend)) return { name, value: null, trust: trustRequestOf(name, backend) };
          const loc = await resolveSource(backend);
          return { name, value: { dir: loc.dir, version: loc.version, backend }, warning: loc.warning };
        } catch (err) {
          return { name, value: null, warning: `source ${name}: ${(err as Error).message}` };
        }
      }),
    );
    for (const o of outcomes) {
      // A shared resolve's warning (a fetch that fell back to the cache) is named once; the
      // others carry the source's name.
      if (o.warning && !rep.warnings.includes(o.warning)) rep.warnings.push(o.warning);
      if (o.trust) rep.trustRequests.push(o.trust);
      resolved.set(o.name, o.value);
    }
  };
  await resolveAll(needed);

  // Build each declared item; keep (don't delete) items whose source is unavailable.
  const plan: PlanItem[] = [];
  // Entries this version cannot place (unknown harness prefix) are never touched.
  const keep: string[] = Object.keys(oldLock).filter((key) => rootOfKey(rc, key) === undefined);
  const catalogs = new Map<string, Catalog | null>();
  const keyInfo = new Map<string, ItemChange>();

  /** The source's catalog, or null (warned once) when it is unresolved or unscannable. */
  const catalogOf = (source: string): Catalog | null => {
    if (catalogs.has(source)) return catalogs.get(source)!;
    const r = resolved.get(source);
    let cat: Catalog | null = null;
    if (r) {
      try {
        cat = scan(r.dir, r.backend.path);
      } catch (err) {
        rep.warnings.push(`source ${source}: ${(err as Error).message}`);
      }
    }
    catalogs.set(source, cat);
    return cat;
  };
  /** The active harnesses that get a copy of this type (spec §14.2, §16.2). */
  const harnessesFor = (type: ItemType) => receivers(harnesses, type, scope);
  /** Keep the item's lock entries, for every active target, untouched. */
  const keepIfLocked = (target: string, type: ItemType, into?: "plugin") => {
    if (into) {
      if (pluginKey(target) in oldLock) keep.push(pluginKey(target));
      return;
    }
    for (const h of harnessesFor(type)) {
      const key = lockKey(h, target);
      if (key in oldLock) keep.push(key);
    }
  };

  type Declared = { type: ItemType; name: string; source: string; target: string; into?: "plugin" };
  /** What a declared item is built from, or undefined – warned, an installed copy kept – when
   *  its source is unavailable, or the item is missing from it or carries an error. */
  const lookup = (item: Declared): { r: { dir: string; version: string }; cat: Catalog; catItem: CatalogItem } | undefined => {
    const r = resolved.get(item.source);
    const cat = catalogOf(item.source);
    if (!r || !cat) {
      keepIfLocked(item.target, item.type, item.into);
      return undefined;
    }
    const catItem = cat.items.find((ci) => ci.type === item.type && ci.name === item.name);
    if (!catItem) {
      rep.warnings.push(`item not found in source ${item.source}: ${item.type} ${item.name}`);
      keepIfLocked(item.target, item.type, item.into);
      return undefined;
    }
    if (catItem.error !== undefined) {
      // An error of the item itself (spec §4.1, k100): it is not built, what it installed stays.
      rep.warnings.push(`${item.type} ${item.name}@${item.source}: ${catItem.error}; an installed copy stays`);
      keepIfLocked(item.target, item.type, item.into);
      return undefined;
    }
    return { r, cat, catItem };
  };

  const buildItem = (
    item: Declared,
    extra: { bundleVars?: Record<string, unknown>; via?: string[]; declaredBy?: string[] } = {},
  ) => {
    if (collect) {
      // Resolve only: what would be built, for every target alike – no harness decides it.
      const found = lookup(item);
      if (!found) return;
      const ri: ResolvedItem = {
        type: item.type, name: item.name, source: item.source, declaredBy: extra.declaredBy ?? [],
        sourceDir: found.r.dir, item: found.catItem, vars: itemVars(inputsOf(), found.cat.meta.vars ?? {}, extra.bundleVars),
      };
      if (extra.via?.length) ri.via = extra.via;
      collect.items.push(ri);
      return;
    }
    if (item.into === "plugin") {
      buildPluginItem(item);
      return;
    }
    const targets = harnessesFor(item.type);
    for (const h of harnesses) {
      if (targets.includes(h)) continue;
      const via = servedVia(harnesses, h, item.type, scope);
      noCopy.push(via === undefined ? { harness: h, type: item.type, scope } : { harness: h, type: item.type, scope, via });
    }
    if (targets.length === 0) return;
    for (const h of targets) {
      const key = lockKey(h, item.target);
      keyInfo.set(key, { key, type: item.type, name: item.name, source: item.source });
    }
    const found = lookup(item);
    if (!found) return;
    const { r, cat, catItem } = found;
    // Rendered once per target, with that target's harness and root (spec §14.3).
    for (const h of targets) {
      const key = lockKey(h, item.target);
      const root = rootOf(rc, h, item.type)!;
      let output: Map<string, Buffer>;
      let executable: Set<string>;
      try {
        output = build(
          catItem, r.dir, () => makeContext(ctx, inputsOf(), scope, h, root, item, cat.meta.vars ?? {}, extra.bundleVars),
        );
        // A skill's scripts keep their source's executable bit (k99); an agent or rule is one
        // Markdown file its harness reads, never runs.
        executable = item.type === "skill" ? executables(catItem, r.dir) : new Set();
      } catch (err) {
        const where = harnesses.length > 1 ? ` (${h})` : "";
        rep.warnings.push(`template error in ${item.type} ${item.name}${where}: ${(err as Error).message}`);
        if (key in oldLock) keep.push(key);
        continue;
      }
      const planItem: PlanItem = { key, type: item.type, name: item.name, source: item.source, version: r.version, output };
      if (extra.via?.length) planItem.via = extra.via;
      if (isBlockType(h, item.type)) planItem.inBlock = true;
      // Main template renders empty: not applicable here (spec §5).
      if (rendersEmpty(catItem, output)) {
        planItem.output = new Map();
        planItem.skipped = "renders-empty";
      } else {
        // Per-target output mapping (spec §14.7): a Codex agent becomes TOML. A
        // conversion error leaves the target's copy as it was, like a template error.
        try {
          const conv = convertForTarget(h, item.type, item.name, output);
          for (const w of conv.warnings) rep.warnings.push(`${item.type} ${item.name} (${h}): ${w}`);
          planItem.output = conv.output;
          if (conv.skipped) planItem.skipped = "renders-empty";
        } catch (err) {
          rep.warnings.push(`${item.type} ${item.name} (${h}): ${(err as Error).message}`);
          if (key in oldLock) keep.push(key);
          continue;
        }
      }
      if (!planItem.skipped) {
        // Layout names (spec §6.3, §6.4): `.local.` agents and rules claiming their plain
        // path; a skill carries its own `.gitignore` while the scope's switch is on.
        const placed = placeOutput(h, item.type, planItem.output);
        planItem.output = placed.output;
        if (placed.claims.length) planItem.claims = placed.claims;
        // A conflict blocks the whole item: this file never lands in a foreign skill dir.
        if (item.type === "skill" && gitignoreOn) {
          planItem.output = withSkillGitignore(planItem.output, item.name);
          executable.delete(skillGitignorePath(item.name)); // skilletor's own, not the source's
        }
        if (executable.size > 0) planItem.executable = executable;
      }
      plan.push(planItem);
    }
  };

  /**
   * A skill installed into the project's plugin skills directory (k286): one copy whatever the
   * targets, a file of the repository – rendered once, with no harness conversion, no `.local.`
   * names and no skill `.gitignore`. Its template sees `harness` "claude" (the plugin manifest
   * it lands by is Claude Code's) and the plugin items root as `target.dir`.
   */
  const buildPluginItem = (item: Declared) => {
    const key = pluginKey(item.target);
    keyInfo.set(key, { key, type: item.type, name: item.name, source: item.source });
    const root = rc.pluginRoot;
    if (root === undefined) {
      // Config load refused a missing manifest; it went away since.
      rep.warnings.push(`skill ${item.name}@${item.source}: no plugin manifest (${PLUGIN_MANIFEST}); an installed copy stays`);
      if (key in oldLock) keep.push(key);
      return;
    }
    const found = lookup(item);
    if (!found) return;
    const { r, cat, catItem } = found;
    let output: Map<string, Buffer>;
    let executable: Set<string>;
    try {
      output = build(catItem, r.dir, () => makeContext(ctx, inputsOf(), scope, "claude", root, item, cat.meta.vars ?? {}));
      executable = executables(catItem, r.dir);
    } catch (err) {
      rep.warnings.push(`template error in ${item.type} ${item.name} (plugin): ${(err as Error).message}`);
      if (key in oldLock) keep.push(key);
      return;
    }
    // A fresh checkout holds the committed copy without the lock (which is not committed):
    // files that are exactly the render are adopted, not conflicts.
    const planItem: PlanItem = { key, type: item.type, name: item.name, source: item.source, version: r.version, output, adoptIdentical: true };
    if (rendersEmpty(catItem, output)) {
      planItem.output = new Map();
      planItem.skipped = "renders-empty";
    } else if (executable.size > 0) {
      planItem.executable = executable;
    }
    plan.push(planItem);
  };

  // Expand wildcards and bundles (spec §3, §6.1, §15.2) into offers per target, its name
  // ignoring case (k135: one directory on macOS and Windows, so one name everywhere). An
  // unresolvable source (or a bundle that cannot be expanded) offers what it installed
  // before, so those items are kept and still count for collisions.
  interface Offer {
    /** The item's name as offered: one target may hold several spellings (k135). */
    name: string;
    /** The declaring entry as shown in warnings: `*@shared`, `bundle:perl@shared`. */
    from: string;
    source: string;
    live: boolean;
    /** Bundle offers: the label recorded in the lock's `via`. */
    via?: string;
    /** Live bundle offers: the chains the item was reached through. */
    chains?: Chain[];
  }
  const offers = new Map<string, { type: ItemType; offers: Offer[] }>();
  const targetKey = (type: ItemType, name: string) => `${TYPE_DIR[type]}/${nameKey(name)}`;
  const offer = (type: ItemType, name: string, o: Omit<Offer, "name">) => {
    const key = targetKey(type, name);
    const entry = offers.get(key) ?? { type, offers: [] };
    if (!entry.offers.some((x) => x.from === o.from && x.name === name)) entry.offers.push({ ...o, name });
    offers.set(key, entry);
  };
  /** Lock entries of this scope, per item (any target), as type + name. */
  const lockedItems = Object.entries(oldLock).map(([key, entry]) => ({ ...keyToTypeName(key), entry }));
  for (const w of scopeCfg.wildcards) {
    const cat = catalogOf(w.source);
    if (cat) {
      const hits = cat.items.filter((ci) => ci.type === w.type && matchesPattern(w.pattern, ci.name));
      // A bare `*` may legitimately match nothing (a source without rules): silent (spec §3).
      if (hits.length === 0 && w.pattern !== WILDCARD) rep.warnings.push(`${w.type} wildcard ${w.raw} matches nothing in source ${w.source}`);
      for (const ci of hits) offer(w.type, ci.name, { from: w.raw, source: w.source, live: true });
    } else {
      for (const l of lockedItems) {
        if (l.entry.source === w.source && l.type === w.type && matchesPattern(w.pattern, l.name)) {
          offer(l.type, l.name, { from: w.raw, source: w.source, live: false });
        }
      }
    }
  }
  // Bundles: expand against their own source first; entries of other sources (spec
  // §15.6) are served by a configured source with the same identity, resolved next.
  const expansions = scopeCfg.bundles.map((b) => {
    const label = bundleLabel(b);
    const cat = catalogOf(b.source);
    let expanded: ReturnType<typeof expandBundle> | undefined;
    if (cat) {
      try {
        expanded = expandBundle(cat, b.name);
      } catch (err) {
        if (!(err instanceof BundleError)) throw err;
        rep.warnings.push(`${label}: ${err.message}; its installed items are kept`);
      }
    }
    const foreign = (expanded?.foreign ?? []).map((f) => ({ f, served: servingSource(config, scope, f.url) }));
    return { b, label, expanded, foreign };
  });
  await resolveAll(expansions.flatMap((x) => x.foreign.flatMap((y) => (y.served ? [y.served] : []))));

  for (const { b, label, expanded, foreign } of expansions) {
    /** Keep what the bundle installed (from `from`, when given) while it cannot offer it live. */
    const keepFromLock = (match: (l: (typeof lockedItems)[number]) => boolean) => {
      for (const l of lockedItems) {
        if (l.entry.via?.includes(label) && match(l)) offer(l.type, l.name, { from: label, source: l.entry.source, live: false, via: label });
      }
    };
    if (!expanded) {
      keepFromLock(() => true);
      continue;
    }
    for (const w of expanded.warnings) rep.warnings.push(`bundle ${w.bundle}@${b.source}: ${w.message}`);
    for (const m of expanded.items) {
      offer(m.type, m.name, { from: label, source: b.source, live: true, via: label, chains: m.chains });
    }
    const missing: string[] = []; // identities already warned about for this bundle
    for (const { f, served } of foreign) {
      const cat = served ? catalogOf(served) : null;
      if (!served) {
        if (!missing.some((u) => sameIdentity(u, f.url))) {
          missing.push(f.url);
          rep.warnings.push(`bundle ${b.name}@${b.source} needs ${f.spec} (${f.url}): run skilletor install ${label}`);
        }
      }
      if (!cat) {
        // Missing, untrusted or unresolvable: installed copies stay (spec §15.6).
        keepFromLock((l) => l.type === f.type && l.entry.source !== b.source && matchesPattern(f.name, l.name) &&
          (!served || l.entry.source === served));
        continue;
      }
      const hits = matchEntry(cat, f.type, f.name);
      const miss = entryMiss(f.type, f.name, hits.length);
      if (miss) rep.warnings.push(`bundle ${f.chain.path.at(-1)}@${b.source}: ${miss.replace(/ in the source$/, "")} in ${served}`);
      for (const ci of hits) {
        offer(ci.type, ci.name, { from: label, source: served!, live: true, via: label, chains: [f.chain] });
      }
    }
  }
  // Explicit entries win over every offer; they get no bundle vars (spec §15.3), but the
  // lock records the same-source bundles that also yield them, for `uninstall` hints.
  const explicit = new Map<string, { source: string; raw: string }>();
  for (const item of scopeCfg.install) {
    explicit.set(targetKey(item.type, item.name), { source: item.source, raw: item.raw });
    const via = (offers.get(targetKey(item.type, item.name))?.offers ?? [])
      .flatMap((x) => (x.via && x.source === item.source && x.name === item.name ? [x.via] : []));
    buildItem(item, { via, declaredBy: [item.raw] });
  }
  // Bundle var conflicts (spec §15.3), reported once per key and pair of bundles.
  const varConflicts = new Map<string, string[]>();
  for (const [key, o] of offers) {
    const claim = explicit.get(key);
    if (claim) {
      for (const x of o.offers) {
        if (x.source !== claim.source) {
          rep.warnings.push(`${o.type} "${x.name}" from ${x.from} ignored: explicitly declared as ${claim.raw}`);
        }
      }
      continue;
    }
    const names = [...new Set(o.offers.map((x) => x.name))];
    if (new Set(o.offers.map((x) => x.source)).size > 1) {
      const from = [...new Set(o.offers.map((x) => x.from))];
      rep.warnings.push(`${o.type} ${names.map((n) => `"${n}"`).join(" and ")} offered by ${from.join(" and ")}; skipped`);
      for (const name of names) keepIfLocked(`${TYPE_DIR[o.type]}/${name}`, o.type);
      continue;
    }
    // One source: installed once, however many of its wildcards and bundles yield it. (Two
    // spellings from one source are its catalog's error, k135: each warns on its own.)
    const source = o.offers[0]!.source;
    for (const name of names) {
      const mine = o.offers.filter((x) => x.name === name);
      const target = `${TYPE_DIR[o.type]}/${name}`;
      const live = mine.filter((x) => x.live);
      if (live.length === 0) {
        keepIfLocked(target, o.type);
        continue;
      }
      if (!isValidItemName(name)) {
        rep.warnings.push(`${o.type} "${name}" from ${live[0]!.from} skipped: invalid item name`);
        continue;
      }
      const via = mine.flatMap((x) => (x.via ? [x.via] : []));
      const chains = live.flatMap((x) => x.chains ?? []);
      const bundleVars = mergeChainVars(chains, source, (key, setters) => {
        const k = `"${key}": ${setters.join(" and ")}`;
        varConflicts.set(k, [...(varConflicts.get(k) ?? []), `${o.type} ${name}`]);
      });
      buildItem({ type: o.type, name, source, target }, { bundleVars, via, declaredBy: [...new Set(live.map((x) => x.from))] });
    }
  }
  for (const [k, items] of varConflicts) {
    rep.warnings.push(`bundle vars conflict on ${k} set different values; neither applies to ${items.join(", ")}`);
  }
  if (collect) {
    collectSources(collect, ctx, sources, resolved, catalogs, rep);
    return rep;
  }
  /** Does a lock key keep its local edits (k309)? A harness's key whose harness the scope's
   *  `keepLocalEdits` names; a plugin item (k286), a file of the repository, never. */
  const keepsEdits = (key: string): boolean => {
    const h = parseLockKey(key).harness;
    return !isPluginKey(key) && h !== undefined && (scopeCfg.keepLocalEdits ?? []).includes(h);
  };
  if (preview) {
    preview({ plan, oldLock, keep, keepsEdits, rootOf: (key) => rootOfKey(rc, key) ?? targetDir, explicit: scopeCfg.install });
    return rep;
  }
  // Past its deadline (spec §8): this scope's apply does not begin. Earlier scopes may already
  // have completed; from here on the scope's remaining work is local.
  if (ctx.deadline !== undefined && Date.now() > ctx.deadline) {
    throw new Error(`sync stopped before applying the ${scope} scope: its sources took too long`);
  }

  /** A path for the report: relative to the scope base when under it, else absolute. */
  const labelOf = (abs: string): string => {
    const rel = relative(base, abs);
    return rel.startsWith("..") || isAbsolute(rel) ? abs : toPosix(rel);
  };

  const result = apply(plan, {
    targetDir, force: opts.force, keep, rootOf: (key) => rootOfKey(rc, key) ?? targetDir, keepLocalEdits: keepsEdits,
  });

  // Codex rules (spec §14.8): the rules file and the AGENTS.md pointer, from the new lock.
  const rules = Object.values(oldLock).some((e) => e.block) || plan.some((p) => p.inBlock) ||
      existsSync(join(rootOf(rc, "codex", "rule")!, RULES_FILE))
    ? syncCodexRules({ ctx, scope, harnesses, rc, oldLock, plan, lockPath, labelOf, warnings: rep.warnings })
    : { overwritten: [], exists: false, written: false };

  {
    // One block of fixed entries per target root (spec §6.4, §14.3): `.claude/.gitignore`
    // always, a Codex root's while it holds managed agents or the rules file, none in
    // `.agents` (skills carry their own; an earlier version's block there goes). User
    // roots get a block only inside a git work tree; project roots only while the project
    // scope is in use – a project config file, or lock entries left – else a block found
    // there goes (every sync runs the project scope of whatever directory it starts in).
    const newLock = readLock(lockPath);
    const inUse = scope === "user" || projectInUse(targetDir, newLock);
    const codexRoot = rootOf(rc, "codex", "rule")!;
    const inWorkTree = (dir: string): boolean => {
      try {
        return (ctx.isGitWorkTree ?? isGitWorkTree)(dir);
      } catch {
        return false;
      }
    };
    const holdsManaged = (rootDir: string): boolean => Object.entries(newLock).some(
      ([key, e]) => !e.block && Object.keys(e.files).length > 0 && rootOfKey(rc, key) === rootDir,
    );
    for (const rootDir of allRoots(rc)) {
      let entries: string[] = []; // none: a block found there is removed
      if (inUse && rootDir === targetDir) {
        entries = scope === "project" ? PROJECT_CLAUDE_ENTRIES : userClaudeEntries(targetDir, ctx.stateRoot);
      } else if (inUse && rootDir === codexRoot && (rules.exists || holdsManaged(rootDir))) {
        entries = CODEX_ENTRIES;
      }
      // Ask git only when there is a block to write (the hook path stays fast).
      const enabled = gitignoreOn && entries.length > 0 && (scope === "project" || inWorkTree(rootDir));
      const change = updateGitignore({ dir: rootDir, entries, enabled });
      if (change === "created" || change === "changed") {
        (rep.gitignoreUpdated ??= []).push(scopeLabel(scope, base, join(rootDir, ".gitignore")));
      }
    }
    // The project's `.worktreeinclude` (spec §6.4, k124): what Claude Code copies into a
    // worktree it creates; written while the project is in use, like its `.gitignore` block.
    // A file skilletor cannot write never stops the sync.
    if (scope === "project") {
      try {
        const change = updateWorktreeInclude({ dir: base, entries: worktreeIncludeEntries(rc), enabled: gitignoreOn && inUse });
        if (change === "created" || change === "changed") {
          (rep.gitignoreUpdated ??= []).push(scopeLabel(scope, base, join(base, WORKTREE_INCLUDE)));
        }
      } catch (err) {
        rep.warnings.push(`${WORKTREE_INCLUDE} not updated: ${(err as Error).message}`);
      }
    }
  }

  // The plugin requirement in the committed `.claude/settings.json` (spec §6.8): add-only,
  // and a file skilletor cannot read, parse or write never stops the sync.
  const finalLock = readLock(lockPath);
  const settings = claudeSettingsPlan(ctx, config, scope, harnesses, finalLock);
  if (settings) {
    const label = scopeLabel(scope, base, settingsFileOf(ctx));
    rep.warnings.push(...settings.warnings);
    if (settings.warnings.length) rep.settingsSkipped = settings.warnings;
    if (settings.next !== undefined) {
      try {
        atomicWrite(settingsFileOf(ctx), settings.next);
        rep.settingsUpdated = { path: label, enabled: settings.enabled, declared: settings.declared };
      } catch (err) {
        rep.warnings.push(`${label} not updated: ${(err as Error).message}`);
      }
    }
  }

  // Managed paths git still tracks (spec §6.4): only what this run wrote or adopted, and
  // git is asked only when there is some (the hook path stays fast).
  if (gitignoreOn) {
    // A plugin item is a file of the repository (k286): committed, never asked about.
    const written: Written[] = result.written.filter((w) => !isPluginKey(w.key)).map((w) => ({
      root: rootOfKey(rc, w.key) ?? targetDir, key: w.key, path: w.path,
    }));
    if (rules.written) written.push({ root: rootOf(rc, "codex", "rule")!, path: RULES_FILE });
    rep.warnings.push(...trackedWarnings(ctx, scope, base, written));
  }

  const toChange = (key: string): ItemChange =>
    keyInfo.get(key) ?? { key, ...keyToTypeName(key), source: oldLock[key]?.source ?? "?" };
  rep.added = result.added.map(toChange);
  rep.updated = result.updated.map(toChange);
  rep.removed = result.removed.map(toChange);
  rep.unchanged = result.unchanged.map(toChange);
  if (result.adopted.length) rep.adopted = result.adopted.map(toChange);
  rep.skipped = result.skipped.map(toChange);
  // Claude paths stay relative to `.claude` as before; other roots are named (`.agents/…`).
  // A root outside the base (a CODEX_HOME elsewhere) is shown absolute.
  const shown = (c: { key: string; path: string }) => {
    const root = rootOfKey(rc, c.key) ?? targetDir;
    return { path: root === targetDir ? c.path : labelOf(join(root, c.path)) };
  };
  rep.conflicts = result.conflicts.map(({ key, path, ...how }) => ({ ...shown({ key, path }), ...how }));
  rep.overwritten = [...result.overwritten.map(shown), ...rules.overwritten.map((path) => ({ path }))];
  for (const l of result.leftInPlace) {
    rep.warnings.push(`${shown(l).path} is a symbolic link: files of ${l.key} behind it left in place (never deleted through a link)`);
  }
  // Held for their local edits (k309): reported each sync, announced to the hooks when first seen
  // or when what the item renders to moved since it was reported (its mark).
  const marks = state.held(lockPath);
  const heldNow: Record<string, string> = {};
  for (const h of result.held) {
    const output = plan.find((p) => p.key === h.key)?.output;
    const mark = h.removal ? `removal:${h.removal}` : renderMark(output ?? new Map());
    heldNow[h.key] = mark;
    const harness = parseLockKey(h.key).harness!;
    const item: HeldItem = {
      ...toChange(h.key), target: harness, paths: h.paths.map((e) => ({ path: shown({ key: h.key, path: e.path }).path, change: e.change })),
      sourceMoved: h.sourceMoved,
    };
    if (h.removal) item.removal = h.removal;
    if (h.missing) item.missing = true;
    if (marks[h.key] !== mark) item.announce = true;
    (rep.held ??= []).push(item);
  }
  // Drift counts as tried only by a sync that read the sources it needs (k70, below).
  const reachable = (name: string) => Boolean(resolved.get(name)) && catalogs.get(name) !== null;
  const untrusted = new Set(rep.trustRequests.map((t) => t.name));
  const allRead = [...resolved.keys()].every((name) => reachable(name) || untrusted.has(name));
  // One this sync did not reach (its source unreadable) keeps its mark: no announcement anew later.
  // But when every source was read (a template error, an item its source lacks) and its edits are
  // gone (k322), the mark goes: `check` asked for this sync because of them, and not for another.
  const planned = new Set(plan.map((p) => p.key));
  for (const [key, mark] of Object.entries(marks)) {
    if (!(key in heldNow) && !planned.has(key) && finalLock[key] && !result.removed.includes(key) &&
      !(allRead && reachable(finalLock[key].source) && !stillEdited(ctx, scope, harnesses, key, finalLock[key]))) heldNow[key] = mark;
  }
  state.putHeld(lockPath, heldNow);

  // Skills check (spec §6.7): every agent the lock holds now, from its installed file.
  const skills = skillsOf(ctx, scope, finalLock);
  for (const b of skills) rep.warnings.push(skillsWarning(parseLockKey(b.key).name, b.harness, b.missing));
  if (skills.length) rep.skillsMissing = skills;

  // What this sync left in place although every source it needed was read – an item its
  // source lacks, a lasting conflict, a template error, a wildcard matching nothing – is not
  // counted by `check` again; the next sync, for whatever reason it runs, tries it anew.
  // Drift kept by a source that could not be resolved, scanned or trusted stays open (spec
  // §14.3, k70). (A source served from its cache was read: what it lacks comes with a move.)
  const served = new Map(expansions.map((x) => [x.label, x.foreign.flatMap((f) => (f.served ? [f.served] : []))]));
  state.putUnreached(lockPath, scopeDrift(ctx, config, scope, harnesses, finalLock, served)
    .filter((d) => d.sources.every(reachable)).map((d) => d.id));
  // What this sync read of each source, and through which backend (spec §14.3, k80): `check`
  // compares the source with it. A source it tried but could not read keeps what an earlier
  // sync read – drift it keeps stays open above; a source no longer needed leaves the record.
  const before = state.sourcesRead(lockPath);
  const read: Record<string, SourceRead> = {};
  for (const [name, r] of resolved) {
    if (r && reachable(name)) read[name] = sourceRead(r.backend, r.version);
    else if (before[name]) read[name] = before[name];
  }
  state.putSourcesRead(lockPath, read);
  // What this sync rendered with (spec §14.3, k76): `check` compares the scope's inputs with
  // it. A source it could not read left its items as they were, so the earlier record stays
  // and a change stays open, like drift that source keeps; an untrusted source waits for
  // trust, not for a sync. A scope that renders nothing has nothing a var could make stale.
  if (renderSources(scopeCfg, finalLock).length === 0) {
    state.putRenderInputs(lockPath, undefined);
  } else if (allRead) {
    state.putRenderInputs(lockPath, renderInputsHash(inputsOf()));
  }
  return rep;
}

type StatusScope = StatusReport["scopes"][number];

/** A scope's installed items with local edits on a target its `keepLocalEdits` names (k309), as the
 *  lock and the disk say now: `held`, those a sync would hold, short of edits that match the new
 *  render; `extraFiles`, those whose only edits are files the lock does not know (k310). */
function heldOf(ctx: EngineContext, scope: ScopeName, scopeCfg: ScopeConfig, lock: Lock): Pick<StatusScope, "held" | "extraFiles"> {
  const keeps = scopeCfg.keepLocalEdits ?? [];
  if (keeps.length === 0) return {};
  const rc = rootContextOf(ctx, scope);
  const targetDir = targetDirOf(ctx, scope);
  const base = baseOf(ctx, scope);
  const held: NonNullable<StatusScope["held"]> = [];
  const extraFiles: NonNullable<StatusScope["extraFiles"]> = [];
  for (const [key, entry] of Object.entries(lock)) {
    const h = parseLockKey(key).harness;
    if (isPluginKey(key) || h === undefined || !keeps.includes(h) || entry.skipped || entry.block || entry.detached) continue;
    const root = rootOfKey(rc, key) ?? targetDir;
    const edits = localEdits(key, root, entry);
    // Every file of the lock gone: missing, as the sync report calls it (k311).
    const missing = edits.length > 0 && Object.keys(entry.files).every((f) => edits.some((e) => e.path === f && e.change === "deleted"));
    if (holds(edits)) {
      held.push({ key, ...(missing ? { missing: true as const } : {}), paths: edits.map((e) => ({ path: shownPath(base, targetDir, root, e.path), change: e.change })) });
    }
    else if (edits.length > 0) extraFiles.push({ key, paths: edits.map((e) => shownPath(base, targetDir, root, e.path)) });
  }
  return { ...(held.length ? { held } : {}), ...(extraFiles.length ? { extraFiles } : {}) };
}

/** A path of an item for a report: Claude paths relative to `.claude`, other roots named relative to
 *  the scope base (`.agents/…`), absolute outside it. */
function shownPath(base: string, targetDir: string, root: string, path: string): string {
  if (root === targetDir) return path;
  const rel = relative(base, join(root, path));
  return rel.startsWith("..") || isAbsolute(rel) ? join(root, path) : toPosix(rel);
}

/** What a held item's announcement is keyed on (k309): the hash of what it renders to. */
function renderMark(output: Map<string, Buffer>): string {
  const lines = [...output].map(([rel, buf]) => `${rel}\0${hashBuffer(buf)}`).sort();
  return hashBuffer(Buffer.from(lines.join("\n"), "utf8"));
}

/** A scope's plan, built but not applied (k309, `diffItems`). */
interface PlanPreview {
  plan: PlanItem[];
  oldLock: Lock;
  /** Lock keys the sync would keep untouched (an unreachable source's). */
  keep: string[];
  keepsEdits: (key: string) => boolean;
  rootOf: (key: string) => string;
  /** The scope's explicit entries: declared, whether or not anything was built of them. */
  explicit: { type: ItemType; name: string }[];
}

/** The project's committed Claude Code settings file (spec §6.8). */
function settingsFileOf(ctx: EngineContext): string {
  return join(targetDirOf(ctx, "project"), "settings.json");
}

/**
 * What a sync adds to the project's `.claude/settings.json` (spec §6.8), or undefined when the
 * file is not skilletor's to touch: the user scope, a project without a committed
 * `skilletor.json` (a `skilletor.local.json` is this machine's alone), Claude Code no target
 * of the project, or `"claudeSettings": false`. A proposed write must preserve implicit targets.
 * `lock` owns the files currently on disk (the new lock after apply, not the pre-sync lock).
 * Reads only local files; never throws.
 */
function claudeSettingsPlan(
  ctx: EngineContext, config: LoadedConfig, scope: ScopeName, harnesses: Harness[], lock: Lock,
): SettingsPlan | undefined {
  if (scope !== "project" || config.project?.claudeSettings === false || !harnesses.includes("claude")) return undefined;
  if (!existsSync(join(targetDirOf(ctx, scope), "skilletor.json"))) return undefined;
  const file = settingsFileOf(ctx);
  const label = scopeLabel(scope, ctx.projectDir!, file);
  try {
    const plan = planClaudeSettings({
      file, label, projectDir: ctx.projectDir!, claudeDir: claudeConfigDirOf(ctx.home, ctx.claudeConfigDir),
      pluginRoot: ctx.pluginRoot ?? (process.env.CLAUDE_PLUGIN_ROOT || undefined),
    });
    if (plan.next !== undefined && config.project?.targets === undefined) {
      const machine = targetsOf(ctx, config, false).user;
      const projected = selectTargets({
        user: machine, projectEvidence: detectProjectHarnesses(ctx.projectDir!, lock, plan.next),
      }, []);
      if (projected.projectUnresolved || projected.project.join(",") !== harnesses.join(",")) {
        return { enabled: [], declared: [], warnings: [...plan.warnings,
          `${label} not updated: the plugin requirement would change implicitly selected project targets; ` +
          'set "targets" in the project\'s .claude/skilletor.json or .claude/skilletor.local.json, then sync',
        ] };
      }
    }
    return plan;
  } catch (err) {
    return { enabled: [], declared: [], warnings: [`${label} not updated: ${(err as Error).message}`] };
  }
}

/** Is the project scope in use (spec §6.4): a project config file exists, or the lock
 *  (in the project's `.claude`, `targetDir`) holds entries? */
function projectInUse(targetDir: string, lock: Lock): boolean {
  return Object.keys(lock).length > 0 ||
    existsSync(join(targetDir, "skilletor.json")) || existsSync(join(targetDir, "skilletor.local.json"));
}

/**
 * The `.worktreeinclude` block of a project (spec §6.4, k124): fixed entries, anchored at the
 * project root – every project root a harness's items go to, whether or not this machine
 * targets it: a skills root as a whole (each installed skill directory ignores itself), the
 * `.local.` agents and rules, the Codex rules file – and the lock and the local config, so a
 * sync in the worktree finds the copied files its own. Like the `.gitignore` blocks they do
 * not follow items, local config or targets, so the committed file does not either.
 */
function worktreeIncludeEntries(rc: RootContext): string[] {
  const at = (abs: string, suffix = ""): string => `/${toPosix(relative(rc.base, abs))}${suffix}`;
  const claude = join(rc.base, ".claude");
  const out = new Set([at(join(claude, "skilletor.lock.json")), at(join(claude, "skilletor.local.json"))]);
  for (const h of HARNESSES) {
    for (const type of ITEM_TYPES) {
      const root = rootOf(rc, h, type);
      if (root === undefined) continue;
      if (isBlockType(h, type)) out.add(at(join(root, RULES_FILE)));
      else if (type === "skill") out.add(at(join(root, "skills"), "/"));
      else if (LAYOUTS[h].localTypes?.includes(type)) out.add(at(join(root, `${type}s`), "/**/.local.*"));
    }
  }
  return [...out].sort();
}

/** A path for the commit hint and the tracked warning (spec §6.4): relative to the
 *  project, `~/…` in the user scope (the hook context names no scope), absolute outside
 *  the scope's base. */
function scopeLabel(scope: ScopeName, base: string, abs: string): string {
  const rel = relative(base, abs);
  if (rel.startsWith("..") || isAbsolute(rel)) return abs;
  const shown = rel.split(sep).join("/");
  return scope === "user" ? `~/${shown}` : shown;
}

/** A path this sync wrote or adopted, under its target root; `key` is the item's, absent
 *  for the Codex rules file (one file shared by every Codex rule). */
interface Written {
  root: string;
  key?: string;
  path: string;
}

/**
 * The tracked-file warnings (spec §6.4): of the written and adopted paths, the ones git
 * tracks – one warning per item (the rules file: one for the file) with the command that
 * untracks it. One tracked test per root, none without written paths; a failing test
 * counts as nothing tracked. The command runs from the project root in the project scope;
 * in the user scope it names the root (`git -C ~/.claude …`), so it works from anywhere.
 */
function trackedWarnings(ctx: EngineContext, scope: ScopeName, base: string, written: Written[]): string[] {
  const byRoot = new Map<string, Written[]>();
  for (const w of written) byRoot.set(w.root, [...(byRoot.get(w.root) ?? []), w]);
  const test = ctx.gitTracked ?? gitTracked;
  const out: string[] = [];
  for (const [root, list] of byRoot) {
    let tracked: Set<string>;
    try {
      tracked = new Set(test(root, [...new Set(list.map((w) => w.path))]));
    } catch {
      continue;
    }
    const items = new Map<string, { key?: string; paths: string[] }>(); // item (or file) -> its tracked paths
    for (const w of list) {
      if (!tracked.has(w.path)) continue;
      const id = w.key ?? w.path;
      const item = items.get(id) ?? { key: w.key, paths: [] };
      item.paths.push(w.path);
      items.set(id, item);
    }
    for (const { key, paths } of items.values()) {
      // A skill is untracked as its directory; an agent or rule (or the rules file) by its file.
      const k = key === undefined ? undefined : parseLockKey(key);
      const skill = k?.type === "skill";
      const targets = skill ? [k!.target] : paths;
      const r = skill ? " -r" : "";
      const cmd = scope === "project"
        ? `git rm${r} --cached ${targets.map((p) => shellWord(scopeLabel(scope, base, join(root, p)))).join(" ")}`
        : `git -C ${shellWord(scopeLabel(scope, base, root))} rm${r} --cached ${targets.map(shellWord).join(" ")}`;
      const label = key ?? scopeLabel(scope, base, join(root, paths[0]!));
      out.push(`${label} is tracked by git although skilletor manages it — untrack it: ${cmd}`);
    }
  }
  return out;
}

/** `s` as one shell word: as is when plain, else single-quoted; a leading `~/` stays
 *  unquoted so the shell still expands it. */
function shellWord(s: string): string {
  if (s.startsWith("~/")) return "~/" + shellWord(s.slice(2));
  return /^[\w./@%+=:,-]+$/.test(s) ? s : `'${s.replace(/'/g, "'\\''")}'`;
}

/** Installed Claude agents of a scope's lock whose declared `skills:` do not resolve
 *  (spec §6.7). Reads only the disk; a file that cannot be parsed is skipped. */
function skillsOf(ctx: EngineContext, scope: ScopeName, lock: Lock, only?: Set<string>): SkillsMissing[] {
  const rc = rootContextOf(ctx, scope);
  const roots = { home: ctx.home, claudeConfigDir: claudeConfigDirOf(ctx.home, ctx.claudeConfigDir), projectDir: scope === "project" ? ctx.projectDir : undefined };
  let skillDirs: string[] | undefined;
  const out: SkillsMissing[] = [];
  for (const [key, entry] of Object.entries(lock)) {
    const k = parseLockKey(key);
    if (k.harness !== "claude" || k.type !== "agent" || entry.skipped || entry.block || (only && !only.has(key))) continue;
    const root = rootOfKey(rc, key);
    const file = Object.keys(entry.files)[0];
    if (!root || !file) continue;
    skillDirs ??= skillRoots(scope, roots);
    const missing = missingSkills(join(root, file), skillDirs);
    if (missing?.length) out.push({ key, harness: k.harness, missing });
  }
  return out;
}

/**
 * Rebuild a scope's Codex rules file from the new lock, then its AGENTS.md pointer
 * (spec §14.8). Planned rules take their rendered section; kept ones (source
 * unreachable) their text from the file – or, for an entry of the first design
 * (#41, keyed `AGENTS.md`), from the old rules block in AGENTS.md, and the entry is
 * rewritten under the new file name. A pointer refusal is a warning and touches
 * neither the rules file nor the lock. Returns the overwritten local changes
 * (`<file>#rules/<name>`), whether the rules file exists now, and whether this run
 * wrote it.
 */
function syncCodexRules(a: {
  ctx: EngineContext;
  scope: ScopeName;
  harnesses: Harness[];
  rc: RootContext;
  oldLock: Lock;
  plan: PlanItem[];
  lockPath: string;
  labelOf: (abs: string) => string;
  warnings: string[];
}): { overwritten: string[]; exists: boolean; written: boolean } {
  const { ctx, scope, rc, oldLock, labelOf, warnings } = a;
  const rulesFile = join(rootOf(rc, "codex", "rule")!, RULES_FILE);
  const rulesLabel = labelOf(rulesFile);
  const agentsFile = join(scope === "user" ? rootOf(rc, "codex", "rule")! : rc.base, "AGENTS.md");
  const agentsLabel = labelOf(agentsFile);
  const LEGACY = "AGENTS.md"; // the files key of a first-design entry

  let fileText: string | null = null;
  try {
    fileText = readFileSync(rulesFile, "utf8");
  } catch {
    // missing (or unreadable: rewritten below)
  }
  const current = fileText === null ? new Map<string, { source: string; text: string }>() : parseRulesFile(fileText);
  const agents = inspectAgentsMd(agentsFile);
  const legacy = agents.ok ? agents.parsed?.sections : undefined;
  const planned = new Map(
    a.plan.filter((p) => p.inBlock && !p.skipped).map((p) => [p.key, p.output.get(RULES_FILE)!.toString("utf8")]),
  );

  const newLock = readLock(a.lockPath);
  let lockMigrated = false;
  const sections: Section[] = [];
  const overwritten: string[] = [];
  for (const [key, entry] of Object.entries(newLock)) {
    if (!entry.block || entry.skipped) continue;
    const name = parseLockKey(key).name;
    const prevHash = oldLock[key]?.skipped ? undefined : oldLock[key]?.files[RULES_FILE];
    const onDisk = current.get(name) ?? (oldLock[key]?.files[LEGACY] !== undefined ? legacy?.get(name) : undefined);
    if (entry.files[LEGACY] !== undefined && entry.files[RULES_FILE] === undefined) {
      entry.files = { [RULES_FILE]: entry.files[LEGACY]! }; // kept first-design entry: same section, new file
      lockMigrated = true;
    }
    const text = planned.get(key) ?? onDisk?.text;
    if (text === undefined) continue;
    // Edited or deleted by hand; a first-design entry (no hash for this file) moves silently.
    if (prevHash !== undefined && (!onDisk || hashBuffer(Buffer.from(onDisk.text, "utf8")) !== prevHash)) {
      overwritten.push(`${rulesLabel}#rules/${name}`);
    }
    sections.push({ name, source: entry.source, text });
  }
  if (lockMigrated) writeLock(a.lockPath, newLock);
  sections.sort((x, y) => (x.name < y.name ? -1 : x.name > y.name ? 1 : 0));

  const next = rulesFileText(scope, sections);
  let exists = fileText !== null;
  let written = false;
  try {
    if (next !== fileText) {
      if (next === null) rmSync(rulesFile, { force: true });
      else atomicWrite(rulesFile, next);
      written = next !== null;
    }
    exists = next !== null;
  } catch (err) {
    warnings.push(`${rulesLabel}: cannot write the Codex rules file (${(err as Error).message})`);
  }

  // The pointer: present exactly when the rules file is.
  const want = exists;
  let state: Inspection = agents;
  // Claude Code reads CLAUDE.md: when that is this AGENTS.md, Claude would be sent to the Codex rules.
  const memory = want && a.harnesses.includes("claude")
    ? claudeMemoryFiles(ctx, scope).find((f) => sameFile(f, agentsFile))
    : undefined;
  if (state.ok && memory) state = { ok: false, reason: `is the same file as ${labelOf(memory)} (Claude Code would read it)` };
  if (!state.ok) {
    const why = state.reason;
    if (want || state.reason.startsWith("malformed")) {
      warnings.push(`${agentsLabel}${why.startsWith("is ") ? " " : ": "}${why}; pointer to the Codex rules not written`);
    }
    return { overwritten, exists, written };
  }
  const shownRules = scope === "user" ? rulesFile : `.codex/${RULES_FILE}`;
  const agentsNext = withBlock(state.text, want ? pointerLines(scope, shownRules) : null);
  if (agentsNext !== state.text) {
    if (agentsNext === null) rmSync(agentsFile, { force: true });
    else atomicWrite(agentsFile, agentsNext);
  }
  if (want) {
    const override = join(dirname(agentsFile), "AGENTS.override.md");
    if (existsSync(override)) {
      warnings.push(`${labelOf(override)} exists; Codex reads it instead of AGENTS.md, so the pointer to the skilletor rules is not seen`);
    }
    if (scope === "project" && agentsNext !== null) {
      const limit = projectDocLimit(codexHomeOf(ctx) || join(ctx.home, ".codex"));
      const bytes = Buffer.byteLength(agentsNext, "utf8");
      if (bytes > limit) {
        warnings.push(
          `${agentsLabel} is ${bytes} bytes; Codex reads at most ${limit} bytes of project instructions ` +
            "(project_doc_max_bytes), so the pointer to the rules at its end may be cut off",
        );
      }
    }
  }
  return { overwritten, exists, written };
}

/**
 * The Codex rules files a hook injects (spec §14.8): the user scope's, then the project's –
 * or `only` one scope's – each when it exists and Codex is a target of that scope. When
 * the config or the targets cannot be loaded, every existing file (the last good
 * state). Reads no source and never throws.
 */
export function codexRulesFiles(given: EngineContext, only?: ScopeName): string[] {
  const ctx = scoped(given);
  const loaded = loadWithTargets(ctx);
  const out: string[] = [];
  const scopes: ScopeName[] = ctx.projectDir ? ["user", "project"] : ["user"];
  for (const scope of scopes) {
    if (only !== undefined && scope !== only) continue;
    if (!("error" in loaded) && !loaded.targets[scope].includes("codex")) continue;
    const file = join(rootOf(rootContextOf(ctx, scope), "codex", "rule")!, RULES_FILE);
    if (existsSync(file)) out.push(file);
  }
  return out;
}

// ---- resolve ----------------------------------------------------------------

/** One item a scope resolves to (k143): what a sync would build it from, never built. */
export interface ResolvedItem {
  type: ItemType;
  name: string;
  source: string;
  /** The entries that declare it, as written: an explicit entry alone (`perl-moo@shared`), or
   *  the wildcards and bundles yielding it (`*@shared`, `bundle:perl@shared`). */
  declaredBy: string[];
  /** The bundles recorded in its lock entry's `via` (spec §15.5). Absent when none. */
  via?: string[];
  /** The resolved source tree the item lies in: a `local` directory or a cache dir. */
  sourceDir: string;
  /** The catalog item: its files, relative to `sourceDir`, and where it lies. */
  item: CatalogItem;
  /** Its `vars`: source defaults < bundle vars < user < project < local (spec §5, §15.3). */
  vars: Record<string, unknown>;
}

/** A source a scope needed, and what became of it (k143). */
export interface ResolvedSourceInfo {
  name: string;
  /** `unknown`: no source of that name; `untrusted`: not fetched (spec §4.3); `failed`: its
   *  resolve or scan failed (a warning says why). */
  state: "resolved" | "untrusted" | "failed" | "unknown";
  backend?: ResolvedBackend;
  /** git/url: the cache dir's name under the cache root (spec §4.4), resolved or not. */
  cache?: string;
  /** Resolved: the tree and its version. */
  dir?: string;
  version?: string;
}

/** What `resolveItems` collects for one scope. */
export interface ScopeResolution {
  items: ResolvedItem[];
  sources: ResolvedSourceInfo[];
}

export interface ResolveReport {
  scopes: ({ scope: ScopeName; warnings: string[]; trustRequests: TrustRequest[] } & ScopeResolution)[];
  /** Config error: nothing was resolved. */
  error?: string;
}

/**
 * What each scope resolves to (k143): a sync's own steps 1–3 (spec §6.1) – config, trust,
 * every needed source resolved into its cache, wildcards and bundles expanded with the overlap
 * rules – stopped before anything is built: no render, no write to a target, the lock or the
 * state's records. It holds the sync lock, as every resolve does (spec §6.5). Its items are
 * the same for every target; a harness only decides where a copy goes.
 */
export async function resolveItems(given: EngineContext, opts: SyncOptions = {}): Promise<ResolveReport> {
  return withSyncLock(given, async (state) => {
    const ctx = scoped(given);
    const loaded = loadWithTargets(ctx, opts.scope !== "user");
    if ("error" in loaded) return { scopes: [], error: loaded.error };
    const { config, targets } = loaded;
    const sel = opts.scope ?? "all";
    const resolveSource = runResolver(cacheRootOf(ctx), ctx.timeoutMs);
    const scopes: [ScopeName, ScopeConfig][] = [];
    if (sel === "user" || sel === "all") scopes.push(["user", config.user]);
    if ((sel === "project" || sel === "all") && config.project) scopes.push(["project", config.project]);
    const out: ResolveReport = { scopes: [] };
    for (const [scope, scopeCfg] of scopes) {
      const collect: ScopeResolution = { items: [], sources: [] };
      const rep = await syncScopeRun(ctx, config, scopeCfg, scope, targets[scope], {}, state, resolveSource, [], collect);
      if (scope === "project") rep.warnings.unshift(...targets.warnings);
      out.scopes.push({ scope, warnings: rep.warnings, trustRequests: rep.trustRequests, ...collect });
    }
    return out;
  });
}

// ---- diff --------------------------------------------------------------------

export interface DiffReport {
  /** Each copy of the item with local edits (k309) – held, or with files only the disk has (k310) –
   *  per scope and target: a unified diff of its current render (`a/`) against its files on disk
   *  (`b/`), paths relative to the item. */
  items: { key: string; scope: ScopeName; diff: string }[];
  warnings: string[];
  /** No item of that name is declared or installed in the scopes looked at. */
  unknown?: true;
  /** Config error: nothing was looked at. */
  error?: string;
}

/**
 * `skilletor diff` (k309): for each copy of an item with local edits on a target `keepLocalEdits`
 * names – held, or with files only the disk has (k310) – the render the sync would write against
 * the files on disk. A sync's own steps up to the plan – config, trust, sources, render – under
 * the sync lock; nothing is written, neither a target, the lock nor a record of the state. A copy
 * without local edits prints nothing; a held copy no longer declared, or rendering empty now, has
 * no render to compare with and gets a warning.
 */
export async function diffItems(given: EngineContext, want: { type?: ItemType; name: string }, opts: SyncOptions = {}): Promise<DiffReport> {
  return withSyncLock(given, async (state) => {
    const ctx = scoped(given);
    const loaded = loadWithTargets(ctx, opts.scope !== "user");
    if ("error" in loaded) return { items: [], warnings: [], error: loaded.error };
    const { config, targets } = loaded;
    const sel = opts.scope ?? "all";
    const resolveSource = runResolver(cacheRootOf(ctx), ctx.timeoutMs);
    const scopes: [ScopeName, ScopeConfig][] = [];
    if (sel === "user" || sel === "all") scopes.push(["user", config.user]);
    if ((sel === "project" || sel === "all") && config.project && !targets.projectUnresolved) scopes.push(["project", config.project]);
    const out: DiffReport = { items: [], warnings: [] };
    const name = nameKey(want.name);
    const matches = (type: ItemType, n: string) => (want.type === undefined || want.type === type) && nameKey(n) === name;
    let known = false;
    for (const [scope, scopeCfg] of scopes) {
      let p: PlanPreview | undefined;
      const rep = await syncScopeRun(ctx, config, scopeCfg, scope, targets[scope], {}, state, resolveSource, [], undefined, (x) => {
        p = x;
      });
      out.warnings.push(...rep.warnings);
      if (!p) continue;
      const planned = new Map(p.plan.map((it) => [it.key, it]));
      const keys = new Set<string>();
      for (const it of p.plan) if (matches(it.type, it.name)) keys.add(it.key);
      for (const key of Object.keys(p.oldLock)) {
        const k = parseLockKey(key);
        if (!planned.has(key) && matches(k.type, itemNameOf(k))) keys.add(key);
      }
      if (keys.size > 0 || p.explicit.some((i) => matches(i.type, i.name))) known = true;
      const targetDir = targetDirOf(ctx, scope);
      const base = baseOf(ctx, scope);
      for (const key of [...keys].sort()) {
        const entry = p.oldLock[key];
        // A race-partial entry (k310) is shown too: a sync holds it and points here (k311).
        if (!entry || entry.skipped || entry.block || entry.detached || !p.keepsEdits(key)) continue;
        const root = p.rootOf(key);
        const it = planned.get(key);
        const own = parseLockKey(key).target;
        // A file item's file is not at its key's path (`agents/.local.foo.md`, spec §6.4).
        const dir = shownPath(base, targetDir, root, parseLockKey(key).type === "skill" ? own : Object.keys(entry.files)[0] ?? own);
        if (!it || it.skipped) {
          if (!holds(localEdits(key, root, entry))) continue; // the sync removes it; files only the disk has stay
          out.warnings.push(`${key} (${scope} scope) is held (local edits) but ${it ? "renders empty now" : "no longer declared"}: ` +
            `no render to compare ${dir} with`);
          continue;
        }
        if (heldEdits(key, root, entry, it.output).length === 0) continue;
        const rel = (path: string) => (path.startsWith(`${own}/`) ? path.slice(own.length + 1) : basename(path));
        const parts = [`# ${key} (${scope} scope): a/ is the current render, b/ the files in ${dir}\n`];
        for (const d of renderVsDisk(key, root, entry, it.output)) parts.push(fileDiff(rel(d.path), d.render, d.disk));
        out.items.push({ key, scope, diff: parts.join("") });
      }
    }
    if (!known) out.unknown = true;
    return out;
  });
}

/** An item's name as its lock key holds it: a file item's without its extension. */
function itemNameOf(k: { type: ItemType; name: string }): string {
  return k.type === "skill" ? k.name : k.name.replace(/\.md$/, "");
}

// ---- discard and detach (k311) ----------------------------------------------------------------

/** `discard` and `detach`: `--scope` and `--target`, the one target whose copy they act on. */
export interface ItemOptions extends SyncOptions {
  target?: Harness;
}

export interface DiscardReport {
  /** Each copy of the item looked at, per scope (user first) and sorted by key. */
  copies: DiscardCopy[];
  warnings: string[];
  /** No item of that name is declared or installed in the scopes looked at. */
  unknown?: true;
  /** Config error: nothing was looked at. */
  error?: string;
}

export interface DetachReport {
  copies: DetachCopy[];
  warnings: string[];
  unknown?: true;
  error?: string;
}

/** The scopes `discard`, `detach` and `diff` look at: the user scope, the project scope unless
 *  its targets are unresolved. */
function itemScopes(config: LoadedConfig, targets: TargetSelection, scope: SyncOptions["scope"]): [ScopeName, ScopeConfig][] {
  const sel = scope ?? "all";
  const out: [ScopeName, ScopeConfig][] = [];
  if (sel === "user" || sel === "all") out.push(["user", config.user]);
  if ((sel === "project" || sel === "all") && config.project && !targets.projectUnresolved) out.push(["project", config.project]);
  return out;
}

/** A user-scope Hermes copy while the Hermes home differs from the one the lock's entries were
 *  synced under (spec §16.2): its files are under the old home; the next sync moves it. */
function hermesHomeMoved(ctx: EngineContext, targets: TargetSelection, scope: ScopeName, key: string): boolean {
  return scope === "user" && parseLockKey(key).harness === "hermes" && targets.user.includes("hermes") &&
    !samePath(hermesHomeOf(ctx), recordedHermesHome(ctx));
}

/**
 * `skilletor discard` (k311, spec §6.3): each copy of an item with local edits a sync holds – on a
 * target `keepLocalEdits` names: edited, missing, no longer declared, rendering empty, raced – and
 * each detached copy gets what `sync --force` would make of it, and only those copies: the render
 * over it, a missing one installed anew, one no longer declared (or rendering empty) removed with
 * its edits. Files the render lacks stay and are named. The hold ends (its held.json mark goes); a
 * detached copy is skilletor's again. A copy with a directory where a file belongs is `blocked`:
 * nothing of it is written, its hold stays. A sync's own steps up to the plan, under the sync lock; no
 * other copy, record or file of the scope is touched.
 */
export async function discardItems(given: EngineContext, want: { type?: ItemType; name: string }, opts: ItemOptions = {}): Promise<DiscardReport> {
  return withSyncLock(given, async (state) => {
    const ctx = scoped(given);
    const loaded = loadWithTargets(ctx, opts.scope !== "user");
    if ("error" in loaded) return { copies: [], warnings: [], error: loaded.error };
    const { config, targets } = loaded;
    const resolveSource = runResolver(cacheRootOf(ctx), ctx.timeoutMs);
    const out: DiscardReport = { copies: [], warnings: [] };
    const matches = itemMatcher(want);
    let known = false;
    for (const [scope, scopeCfg] of itemScopes(config, targets, opts.scope)) {
      let p: PlanPreview | undefined;
      const rep = await syncScopeRun(ctx, config, scopeCfg, scope, targets[scope], {}, state, resolveSource, [], undefined, (x) => {
        p = x;
      });
      out.warnings.push(...rep.warnings);
      if (!p) continue;
      const pv: PlanPreview = p;
      const { keys, declared } = itemKeys(pv, matches);
      if (keys.length > 0 || declared) known = true;
      const planned = new Map(pv.plan.map((it) => [it.key, it]));
      const targetDir = targetDirOf(ctx, scope);
      const base = baseOf(ctx, scope);
      const take = new Set<string>();
      const copies: DiscardCopy[] = [];
      for (const key of keys) {
        if (opts.target !== undefined && parseLockKey(key).harness !== opts.target) continue;
        const entry = pv.oldLock[key];
        const it = planned.get(key);
        const kept = pv.keep.includes(key);
        const copy: DiscardCopy = { key, scope, outcome: "nothing" };
        copies.push(copy);
        if (!entry) continue;
        const root = pv.rootOf(key);
        let edits: LocalEdit[] = [];
        if (!entry.detached) {
          if (!pv.keepsEdits(key)) continue;
          if (kept) {
            // Its source is out of reach (the warning says why): no render to put over the edits.
            if (holds(localEdits(key, root, entry))) copy.outcome = "no-render";
            continue;
          }
          edits = wouldHold(key, root, entry, it && !it.skipped ? it.output : undefined);
          if (edits.length === 0) continue;
        } else if (!it) {
          if (kept) copy.outcome = "no-render"; // else no longer declared: the next sync drops the mark
          continue;
        }
        if (hermesHomeMoved(ctx, targets, scope, key)) {
          copy.outcome = "hermes-home-moved";
          continue;
        }
        const output = it && !it.skipped ? it.output : new Map<string, Buffer>();
        // A detached copy owns no files: taken back while its item renders empty, apply writes a skip
        // entry and nothing else – the user's files stay, all of them.
        if (entry.detached) copy.outcome = it?.skipped ? "reattached-empty" : "reattached";
        else if (!it || it.skipped) {
          copy.outcome = "removed";
          copy.removal = it ? "renders-empty" : "undeclared";
        } else {
          const files = Object.keys(entry.files);
          const gone = new Set(edits.filter((e) => e.change === "deleted").map((e) => e.path));
          copy.outcome = files.length > 0 && files.every((f) => gone.has(f)) ? "reinstalled" : "discarded";
        }
        const lacks = localEdits(key, root, entry.detached ? { ...entry, files: {} } : entry)
          .filter((e) => e.change === "added" && !output.has(e.path))
          .map((e) => shownPath(base, targetDir, root, e.path));
        if (lacks.length > 0 && copy.outcome !== "reattached-empty") copy.kept = lacks;
        take.add(key);
      }
      out.copies.push(...copies);
      if (take.size === 0) continue;
      const result = apply(pv.plan.filter((it) => take.has(it.key)), {
        targetDir, force: true, keep: Object.keys(pv.oldLock).filter((key) => !take.has(key)), rootOf: pv.rootOf,
        reattach: (key) => take.has(key),
      });
      // Blocked even with force (k322): nothing of the copy was written, so its hold and mark stay.
      for (const c of result.conflicts) {
        const copy = copies.find((x) => x.key === c.key)!;
        copy.outcome = "blocked";
        delete copy.kept;
        (copy.blockedBy ??= []).push(shownPath(base, targetDir, pv.rootOf(c.key), c.path));
      }
      const lockPath = join(targetDir, "skilletor.lock.json");
      const marks = state.held(lockPath);
      for (const copy of copies) if (take.has(copy.key) && copy.outcome !== "blocked") delete marks[copy.key];
      state.putHeld(lockPath, marks);
    }
    if (!known) out.unknown = true;
    return out;
  });
}

/**
 * `skilletor detach` (k311, spec §6.3): each installed copy of an item becomes the user's own – its
 * files stay as they are; its lock entry keeps source, version and `via` but no files, marked
 * `detached`, so every sync passes it by silently (nothing written, held or reported) until
 * `discard` takes it back or the item drops out of the config (the mark goes, the files stay). A
 * copy no longer declared is let go of at once. The config is not touched; no source is read.
 */
export async function detachItems(given: EngineContext, want: { type?: ItemType; name: string }, opts: ItemOptions = {}): Promise<DetachReport> {
  return withSyncLock(given, async (state) => {
    const ctx = scoped(given);
    const loaded = loadWithTargets(ctx, opts.scope !== "user");
    if ("error" in loaded) return { copies: [], warnings: [], error: loaded.error };
    const { config, targets } = loaded;
    const out: DetachReport = { copies: [], warnings: [] };
    const matches = itemMatcher(want);
    let known = false;
    for (const [scope, scopeCfg] of itemScopes(config, targets, opts.scope)) {
      const lockPath = join(targetDirOf(ctx, scope), "skilletor.lock.json");
      const lock = readLock(lockPath);
      const active = targets[scope];
      const explicit = scopeCfg.install.filter((i) => matches(i.type, i.name));
      const rows = new Set(explicit.flatMap((i) => i.into === "plugin"
        ? [pluginKey(i.target)]
        : receivers(active, i.type, scope).map((h) => lockKey(h, i.target))));
      const keys = new Set(rows);
      for (const key of Object.keys(lock)) {
        const k = parseLockKey(key);
        if (matches(k.type, itemNameOf(k))) keys.add(key);
      }
      if (keys.size > 0 || explicit.length > 0) known = true;
      let changed = false;
      const marks = state.held(lockPath);
      for (const key of [...keys].sort()) {
        const k = parseLockKey(key);
        if (opts.target !== undefined && k.harness !== opts.target) continue;
        const entry = lock[key];
        const copy: DetachCopy = { key, scope, outcome: "detached" };
        out.copies.push(copy);
        if (isPluginKey(key)) copy.outcome = "plugin";
        else if (!entry || entry.skipped) copy.outcome = "not-installed";
        else if (entry.block) copy.outcome = "section";
        else if (entry.detached) copy.outcome = "already";
        else if (hermesHomeMoved(ctx, targets, scope, key)) copy.outcome = "hermes-home-moved";
        else {
          const declared = rows.has(key) || (k.harness !== undefined && active.includes(k.harness) && coverOf(scopeCfg, k, entry).length > 0);
          if (declared) {
            const next: LockEntry = { source: entry.source, version: entry.version, files: {}, detached: true };
            if (entry.via) next.via = entry.via;
            lock[key] = next;
          } else {
            delete lock[key];
            copy.outcome = "released";
          }
          delete marks[key];
          changed = true;
        }
      }
      if (changed) {
        writeLock(lockPath, lock);
        state.putHeld(lockPath, marks);
      }
    }
    if (!known) out.unknown = true;
    return out;
  });
}

/** Does an item type and name match `want` (`[type:]name`, names compared as the catalog does)? */
function itemMatcher(want: { type?: ItemType; name: string }): (type: ItemType, name: string) => boolean {
  const name = nameKey(want.name);
  return (type, n) => (want.type === undefined || want.type === type) && nameKey(n) === name;
}

/** The lock keys of a scope's plan and lock that match, sorted, and whether the scope declares
 *  such an item explicitly (built or not). */
function itemKeys(p: PlanPreview, matches: (type: ItemType, name: string) => boolean): { keys: string[]; declared: boolean } {
  const keys = new Set<string>();
  for (const it of p.plan) if (matches(it.type, it.name)) keys.add(it.key);
  for (const key of Object.keys(p.oldLock)) {
    const k = parseLockKey(key);
    if (matches(k.type, itemNameOf(k))) keys.add(key);
  }
  return { keys: [...keys].sort(), declared: p.explicit.some((i) => matches(i.type, i.name)) };
}

/** One file's unified diff: `a/` the render, `b/` the disk, `/dev/null` for a side without it.
 *  A file whose line ends all differ gets a line saying so first, and hunks without them. */
function fileDiff(rel: string, render: Buffer | undefined, disk: Buffer | undefined): string {
  const from = render === undefined ? "/dev/null" : `a/${rel}`;
  const to = disk === undefined ? "/dev/null" : `b/${rel}`;
  const text = (b: Buffer | undefined) => (b === undefined ? "" : textOf(b));
  const a = text(render);
  const b = text(disk);
  if (a === undefined || b === undefined) return `Binary files ${from} and ${to} differ\n`;
  // Every line end differs, as when Hermes on Windows writes an LF file back with CRLF (k322): one
  // line says so, and the hunks show the text's own changes only. Mixed line ends are shown as they are.
  const [renderEnds, diskEnds] = [lineEnds(a), lineEnds(b)];
  if (!renderEnds || !diskEnds || renderEnds === diskEnds) return unifiedDiff(a, b, from, to);
  const lf = (t: string) => t.replaceAll("\r\n", "\n");
  return `# ${rel}: line ends are ${diskEnds} on disk, ${renderEnds} in the render\n` + unifiedDiff(lf(a), lf(b), from, to);
}

/** A text's line ends: LF when it holds no CR, CRLF when each has one; undefined for mixed or none. */
function lineEnds(text: string): "LF" | "CRLF" | undefined {
  if (!text.includes("\n")) return undefined;
  if (!text.includes("\r")) return "LF";
  return /(?<!\r)\n/.test(text) ? undefined : "CRLF";
}

/** A file's text, or undefined for one that is not text: a NUL byte or no valid UTF-8. */
function textOf(b: Buffer): string | undefined {
  if (b.includes(0)) return undefined;
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(b);
  } catch {
    return undefined;
  }
}

/** The sources a resolve-only run needed (`resolved` holds each it tried), into `collect`. */
function collectSources(
  collect: ScopeResolution, ctx: EngineContext, sources: Map<string, ResolvedSource>,
  resolved: Map<string, { dir: string; version: string; backend: ResolvedBackend } | null>,
  catalogs: Map<string, Catalog | null>, rep: ScopeReport,
): void {
  for (const [name, r] of resolved) {
    const src = sources.get(name);
    let backend = r?.backend;
    if (!backend && src) {
      try {
        backend = resolveBackend(src, ctx.home);
      } catch {
        // no backend: the warning names it
      }
    }
    const info: ResolvedSourceInfo = { name, state: "failed" };
    if (!src) info.state = "unknown";
    else if (r && catalogs.get(name) !== null) info.state = "resolved";
    else if (!r && rep.trustRequests.some((t) => t.name === name)) info.state = "untrusted";
    if (backend) {
      info.backend = backend;
      if (backend.kind === "git") info.cache = gitCacheName(backend.address, backend.ref);
      if (backend.kind === "url") info.cache = urlCacheName(backend.address);
    }
    if (r) {
      info.dir = r.dir;
      info.version = r.version;
    }
    collect.sources.push(info);
  }
}

// ---- check ------------------------------------------------------------------

export interface CheckReport {
  changed: boolean;
  sources: { name: string; scope: ScopeName; changed: boolean }[];
  /** Scopes whose lock does not match the active targets (spec §14.3). Absent when none. */
  targetsChanged?: ScopeName[];
  /** Scopes whose installed state does not match the layout of §6.4 (spec §14.3, k64). Absent when none. */
  layoutChanged?: ScopeName[];
  /** Scopes whose lock does not match what the config declares: an item added, removed or
   *  moved to another source, a wildcard or bundle with nothing installed (spec §14.3, k70),
   *  an item a failed sync left partial (spec §6.2, k71), a held item whose local edits are
   *  gone (k322). Absent when none. */
  declaredChanged?: ScopeName[];
  /** Scopes whose render inputs – the config's vars, the project's git remote – differ from
   *  what the last sync rendered with, or were never recorded (spec §14.3, k76). Absent when none. */
  varsChanged?: ScopeName[];
  /** Sources that need `skilletor trust` first (spec §4.3): neither checked nor fetched, and
   *  no reason to sync. Absent when none. */
  trustRequests?: (TrustRequest & { scope: ScopeName })[];
  warnings: string[];
  error?: string;
}

/** Which `CheckReport` field names the scopes with drift of a kind. */
const DRIFT_FIELD = { targets: "targetsChanged", layout: "layoutChanged", declared: "declaredChanged" } as const;

export async function check(given: EngineContext, opts: CheckOptions = {}): Promise<CheckReport> {
  const ctx = scoped(given);
  const loaded = loadWithTargets(ctx, opts.scope !== "user");
  if ("error" in loaded) return { changed: false, sources: [], warnings: [], error: loaded.error };
  const { config, targets } = loaded;
  const state = new State(ctx.stateRoot, { readOnce: true }); // it only reads
  const cacheRoot = cacheRootOf(ctx);
  const sel = opts.scope ?? "all";
  const out: CheckReport = { changed: false, sources: [], warnings: [] };

  const scopes: [ScopeName, ScopeConfig][] = [];
  if (sel === "user" || sel === "all") scopes.push(["user", config.user]);
  if ((sel === "project" || sel === "all") && config.project) scopes.push(["project", config.project]);
  if (targets.projectUnresolved && scopes.some(([scope]) => scope === "project")) out.warnings.push(...targets.warnings);
  // A remote is asked once per run (k212): a scope checking a backend another scope checked at
  // the same version takes its answer, and a failure is the remote's, warned about once.
  // Up to CHECK_CONCURRENCY asks run at once (spec §8, k302); the answers are read in config
  // order below, so the report and its warnings do not depend on which remote answers first.
  const answers = new Map<string, Promise<boolean>>();
  const ask = limited(CHECK_CONCURRENCY);
  const asks: { name: string; scope: ScopeName; remote?: string; answer?: Promise<boolean>; error?: unknown }[] = [];
  const warned = new Set<string>();

  for (const [scope, scopeCfg] of scopes) {
    if (scope === "project" && targets.projectUnresolved) continue;
    const lockPath = join(targetDirOf(ctx, scope), "skilletor.lock.json");
    const oldLock = readLock(lockPath);
    const sources = sourcesOf(config, scope);
    const trust = new Map<string, boolean>();
    const trusted = (name: string): boolean => {
      if (!trust.has(name)) {
        const src = sources.get(name);
        let ok = false;
        try {
          ok = src !== undefined && state.isTrusted(name, resolveBackend(src, ctx.home));
        } catch {
          // no backend: nothing a sync could fetch
        }
        trust.set(name, ok);
      }
      return trust.get(name)!;
    };
    // Drift counts unless the last sync already tried it with its sources at hand, or a
    // source it needs is untrusted – that asks for trust, not for a sync (spec §14.3, k70).
    const unreached = new Set(state.unreached(lockPath));
    const read = state.sourcesRead(lockPath);
    // An entry the last sync held for its local edits (k309) waits for the user, not for a sync:
    // none of its drift counts, whatever that sync left unreached. Its edits undone, or its
    // archived files back (k322), it waits for a sync: that one brings what the hold kept out.
    const marks = Object.keys(state.held(lockPath)).filter((key) => Object.hasOwn(oldLock, key));
    const drifts = scopeDrift(ctx, config, scope, targets[scope], oldLock);
    const held = new Set(marks.filter((key) => stillEdited(ctx, scope, targets[scope], key, oldLock[key]!)));
    for (const key of marks) {
      if (held.has(key)) continue;
      const orphan = drifts.some((d) => d.id === `orphan:${key}`); // removed without its source
      drifts.push({ kind: "declared", id: `unheld:${key}`, sources: orphan ? [] : [oldLock[key]!.source], key });
    }
    const open = drifts.filter((d) => !unreached.has(d.id) && d.sources.every(trusted) && !(d.key !== undefined && held.has(d.key)));
    for (const kind of ["targets", "layout", "declared"] as const) {
      if (!open.some((d) => d.kind === kind)) continue;
      out.changed = true;
      (out[DRIFT_FIELD[kind]] ??= []).push(scope);
    }
    // What the last sync rendered with (k76). No record – before the first sync since k76, or
    // after one that failed – counts: one sync records it. Only while a trusted source has
    // items to render: a sync re-renders nothing of an untrusted one.
    if (renderSources(scopeCfg, oldLock).some(trusted) &&
      state.renderInputs(lockPath) !== renderInputsHash(renderInputsOf(ctx, scope, scopeCfg))) {
      out.changed = true;
      (out.varsChanged ??= []).push(scope);
    }
    // Sources a bundle pulled items from (spec §15.6) are not declared here; the lock names them.
    const viaSources = Object.values(oldLock).flatMap((e) => (e.via?.length ? [e.source] : []));
    for (const name of new Set([...scopeSources(scopeCfg), ...viaSources])) {
      const src = sources.get(name);
      if (!src) continue;
      let remote: string | undefined;
      try {
        const backend = resolveBackend(src, ctx.home);
        remote = backendKey(backend);
        if (!state.isTrusted(name, backend)) {
          // Named in every check, as a sync names it (spec §4.3); never fetched.
          (out.trustRequests ??= []).push({ scope, ...trustRequestOf(name, backend) });
          continue;
        }
        if (opts.local) continue;
        const version = checkedVersion(read[name], backend, oldLock, name);
        const asked = JSON.stringify([remote, version ?? null]);
        let answer = answers.get(asked);
        if (!answer) {
          answers.set(asked, (answer = ask(() => makeBackend(backend, cacheRoot, ctx.timeoutMs).check(version))));
          answer.catch(() => {}); // read below, in order; until then not an unhandled rejection
        }
        asks.push({ name, scope, remote, answer });
      } catch (err) {
        asks.push({ name, scope, remote, error: err });
      }
    }
  }
  for (const { name, scope, remote, answer, error } of asks) {
    try {
      if (!answer) throw error;
      const changed = await answer;
      out.sources.push({ name, scope, changed });
      if (changed) out.changed = true;
    } catch (err) {
      const warning = `source ${name}: ${(err as Error).message}`;
      const once = JSON.stringify([remote ?? null, warning]);
      if (!warned.has(once)) out.warnings.push(warning);
      warned.add(once);
    }
  }
  return out;
}

/** Does an entry the last sync held still have the local edits that hold it (k322)? One that cannot
 *  be read counts as edited. Its root is the sync's: with Hermes no target, the recorded home. */
function stillEdited(ctx: EngineContext, scope: ScopeName, harnesses: Harness[], key: string, entry: LockEntry): boolean {
  const rc = rootContextOf(ctx, scope);
  if (scope === "user" && !harnesses.includes("hermes")) rc.hermesHome = recordedHermesHome(ctx);
  try {
    return holds(localEdits(key, rootOfKey(rc, key) ?? targetDirOf(ctx, scope), entry));
  } catch {
    return true;
  }
}

/** How many sources `check` asks at once (spec §8, k302): N unreachable sources cost about
 *  ceil(N / 8) network timeouts, not N, without opening a connection per source at once. */
const CHECK_CONCURRENCY = 8;

/** Runs the tasks it is given with at most `max` of them pending at once; the others wait,
 *  in the order given, for one to end. */
function limited(max: number): <T>(task: () => Promise<T>) => Promise<T> {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async (task) => {
    if (running < max) running++;
    else await new Promise<void>((go) => waiting.push(go));
    try {
      return await task();
    } finally {
      // The slot passes straight to the next waiting task, so a new caller cannot take it between.
      const next = waiting.shift();
      if (next) next();
      else running--;
    }
  };
}

/** The hash of skilletor's own skill `.gitignore`, which tells it from one a source ships. */
const SKILL_GITIGNORE_HASH = hashBuffer(Buffer.from(SKILL_GITIGNORE, "utf8"));

/**
 * One way a scope's lock differs from the desired state (spec §14.3, k70). `id` names it
 * the same way in every run (what the last sync left unreached is stored by id); `sources`
 * are the sources a sync needs to reach it.
 */
interface Drift {
  kind: keyof typeof DRIFT_FIELD;
  id: string;
  sources: string[];
  /** The lock entry the drift is about, when it is one: `check` counts none of an entry the last
   *  sync held for its local edits (k309). */
  key?: string;
}

/** Every drift of a scope: targets, layout, declarations. Reads the lock, the config, a
 *  project's `.worktreeinclude`, at most one small file per root of a project not in use and,
 *  for a project using skilletor, its `.claude/settings.json` and Claude Code's plugin state –
 *  no git, no network. `servedBy` (sync only): the other sources a bundle's entries are
 *  served by (spec §15.6). */
function scopeDrift(
  ctx: EngineContext, config: LoadedConfig, scope: ScopeName, harnesses: Harness[], lock: Lock,
  servedBy?: Map<string, string[]>,
): Drift[] {
  const scopeCfg = config[scope]!;
  const out: Drift[] = [];
  // An entry of a target that gets no copy goes; a copy an active target lacks is added (§14.3).
  for (const g of targetGaps(Object.keys(lock), harnesses, scope)) {
    const source = lock[g.key]!.source;
    out.push(g.missing === undefined
      ? { kind: "targets", id: `orphan:${g.key}`, sources: [], key: g.key }
      : { kind: "targets", id: `missing:${g.missing}@${source}`, sources: [source] });
  }
  // The run's Hermes home is not the one the user scope was last synced under (spec §16.2):
  // a sync moves the lock's Hermes entries there, or just records the home Hermes now uses.
  // (Hermes no target: its entries are orphans above.)
  if (scope === "user" && harnesses.includes("hermes")) {
    const home = hermesHomeOf(ctx);
    if (!samePath(home, recordedHermesHome(ctx))) out.push({ kind: "targets", id: `hermes-home:${home}`, sources: [] });
  }
  // The committed `.claude/settings.json` lacks what a sync would add (spec §6.8): a project
  // that used skilletor before gets it in the next session. What it cannot add is no drift.
  if (claudeSettingsPlan(ctx, config, scope, harnesses, lock)?.next !== undefined) {
    out.push({ kind: "layout", id: "layout:claude-settings", sources: [] });
  }
  return [...out, ...layoutDrift(ctx, scope, scopeCfg, lock), ...declaredDrift(scopeCfg, scope, harnesses, lock, servedBy)];
}

/**
 * A user-scope sync under another Hermes home than the last (spec §16.2): the lock's Hermes
 * entries are paths under the old home, so what it owns there is deleted and the entries are
 * dropped – the sync then installs under the new home by the ordinary rules, and a file
 * already there is never taken for skilletor's own. The new home is recorded before anything
 * is installed under it: a sync that stops later leaves a lock and a record that agree. With
 * Hermes no target nothing moves: the sync removes its entries from the recorded home as an
 * inactive target's, and then drops the record.
 */
function moveHermesHome(
  ctx: EngineContext, state: State, targetDir: string, rc: RootContext, harnesses: Harness[], warnings: string[],
  keepEdits: boolean,
): void {
  if (!harnesses.includes("hermes")) return;
  const previous = recordedHermesHome(ctx);
  const current = hermesHomeOf(ctx);
  if (samePath(previous, current)) return;
  const lockPath = join(targetDir, "skilletor.lock.json");
  const lock = readLock(lockPath);
  const moved = Object.keys(lock).filter((key) => parseLockKey(key).harness === "hermes");
  if (moved.length > 0) {
    const old: RootContext = { ...rc, hermesHome: previous };
    const rootOfOld = (key: string) => rootOfKey(old, key) ?? targetDir;
    // Local edits are never deleted (k309): an item that holds them stays in the old home as it
    // is; the lock lets go of it, and the new home gets the item anew.
    const edited = keepEdits
      ? moved.filter((key) => {
        const e = lock[key]!;
        return !e.skipped && !e.block && holds(localEdits(key, rootOfOld(key), e));
      })
      : [];
    apply([], {
      targetDir,
      keep: Object.keys(lock).filter((key) => !moved.includes(key) || edited.includes(key)),
      rootOf: rootOfOld,
    });
    if (edited.length > 0) {
      const left = readLock(lockPath);
      for (const key of edited) delete left[key];
      writeLock(lockPath, left);
    }
    // A detached copy (k311) is the user's: the lock lets go of it silently, its files stay.
    const detached = moved.filter((key) => lock[key]!.detached).length;
    const removed = moved.length - edited.length - detached;
    const parts = [
      ...(removed > 0 ? [`${removed} item(s) removed from the old home`] : []),
      ...(edited.length > 0 ? [`${edited.length} item(s) with local edits left there as they are (${edited.join(", ")})`] : []),
      ...(detached > 0 ? [`${detached} detached item(s) left there as they are`] : []),
    ];
    warnings.push(`Hermes home changed from ${previous} to ${current}: ${parts.join(", ")}; what is declared installs anew under the new one`);
  }
  state.putHermesHome(samePath(current, hermesDefaultOf(ctx)) ? undefined : current);
}

/**
 * Where a scope's installed state disagrees with the layout of §6.4 (spec §14.3, k64), so an
 * upgrade migrates in the first session. From the lock: an agent or rule entry owning a
 * file without the `.local.` prefix; a skill entry whose `.gitignore` is not skilletor's
 * while the switch is on, or is while it is off (by hash – with the switch off, a
 * `.gitignore` the source ships installs as shipped). A project not in use: a skilletor
 * block in one of its roots, one read per root. Any project: a `.worktreeinclude` block that
 * differs from the one a sync would write (k124), one read. Skip entries, rule sections and
 * unknown harnesses own nothing to move.
 */
function layoutDrift(ctx: EngineContext, scope: ScopeName, scopeCfg: ScopeConfig, lock: Lock): Drift[] {
  const gitignoreOn = scopeCfg.gitignore !== false;
  const out: Drift[] = [];
  for (const [key, entry] of Object.entries(lock)) {
    const k = parseLockKey(key);
    const files = Object.keys(entry.files ?? {});
    if (!k.harness || !supports(k.harness, k.type) || entry.skipped || entry.block || files.length === 0) continue;
    const drift = (what: string) => out.push({ kind: "layout", id: `layout:${key}:${what}`, sources: [entry.source], key });
    if (lacksLocalPrefix(k.harness, k.type, files)) drift("local");
    if (k.type === "skill" && (entry.files[skillGitignorePath(k.name)] === SKILL_GITIGNORE_HASH) !== gitignoreOn) {
      drift(gitignoreOn ? "gitignore" : "no-gitignore");
    }
  }
  const inUse = scope === "project" && projectInUse(targetDirOf(ctx, scope), lock);
  if (scope === "project" && !inUse && allRoots(rootContextOf(ctx, scope)).some((dir) => hasBlock(dir))) {
    out.push({ kind: "layout", id: "layout:unused-project", sources: [] });
  }
  // The project's `.worktreeinclude` block is not the one a sync writes (k124): edited, left
  // in a project no longer in use, or missing beside installed items (a sync before k124). One
  // read. Missing with nothing installed waits for the next sync: nothing to copy yet.
  if (scope === "project") {
    const rc = rootContextOf(ctx, scope);
    const want = gitignoreOn && inUse ? worktreeIncludeEntries(rc) : [];
    const have = blockEntries(join(rc.base, WORKTREE_INCLUDE));
    if (have.join("\n") !== want.join("\n") && (have.length > 0 || Object.keys(lock).length > 0)) {
      out.push({ kind: "layout", id: "layout:worktreeinclude", sources: [] });
    }
  }
  return out;
}

/**
 * Where a scope's lock disagrees with what its config declares (spec §14.3, k70): an explicit
 * item an active target lacks, or holds from another source; an entry no explicit item,
 * wildcard or bundle declares any more; a wildcard or bundle with nothing installed – newly
 * declared, or matching nothing (the second is what the last sync's record keeps quiet); an
 * entry a failed sync left partial (spec §6.2, k71).
 * Entries of inactive targets and unknown harnesses are target drift or kept, not this.
 */
function declaredDrift(
  scopeCfg: ScopeConfig, scope: ScopeName, harnesses: Harness[], lock: Lock, servedBy?: Map<string, string[]>,
): Drift[] {
  const out: Drift[] = [];
  const drift = (id: string, sources: string[], key?: string) => out.push(key === undefined ? { kind: "declared", id, sources } : { kind: "declared", id, sources, key });
  const explicit = new Set<string>();
  const plugin = new Set<string>();
  for (const item of scopeCfg.install) {
    if (item.into === "plugin") {
      // One copy in the plugin skills directory, whatever the targets (k286).
      const key = pluginKey(item.target);
      plugin.add(key);
      if (lock[key]?.source !== item.source) drift(`missing:${key}@${item.source}`, [item.source], key);
      continue;
    }
    explicit.add(item.target);
    for (const h of receivers(harnesses, item.type, scope)) {
      const key = lockKey(h, item.target);
      if (lock[key]?.source !== item.source) drift(`missing:${key}@${item.source}`, [item.source], key);
    }
  }
  const covered = new Set<WildcardItem | BundleItem>();
  for (const [key, entry] of Object.entries(lock)) {
    if (isPluginKey(key) && scope === "project") {
      if (!plugin.has(key)) drift(`orphan:${key}`, [], key);
      if (entry.partial) drift(`partial:${key}`, [entry.source], key);
      continue;
    }
    const k = parseLockKey(key);
    if (!k.harness || !receivers(harnesses, k.type, scope).includes(k.harness)) continue;
    const by = coverOf(scopeCfg, k, entry);
    for (const c of by) covered.add(c);
    if (by.length === 0 && !explicit.has(k.target)) drift(`orphan:${key}`, [], key);
    if (entry.partial) drift(`partial:${key}`, [entry.source], key); // a sync failed midway (k71)
  }
  for (const w of scopeCfg.wildcards) if (!covered.has(w)) drift(`wildcard:${w.type}:${w.raw}`, [w.source]);
  for (const b of scopeCfg.bundles) {
    const label = bundleLabel(b);
    if (!covered.has(b)) drift(label, [b.source, ...(servedBy?.get(label) ?? [])]);
  }
  return out;
}

/** The wildcards and bundles of a scope that declare a lock entry (spec §3, §15.5): a bundle
 *  its `via` names, a wildcard of its source and type whose pattern matches its name. */
function coverOf(scopeCfg: ScopeConfig, k: { type: ItemType; name: string }, entry: LockEntry): (WildcardItem | BundleItem)[] {
  return [
    ...scopeCfg.bundles.filter((b) => entry.via?.includes(bundleLabel(b))),
    ...scopeCfg.wildcards.filter((x) => x.source === entry.source && x.type === k.type && matchesPattern(x.pattern, k.name)),
  ];
}

// ---- status -----------------------------------------------------------------

export interface StatusReport {
  scopes: {
    scope: ScopeName;
    /** The harnesses this scope installs for (spec §14.1). */
    targets: Harness[];
    /** `via` names the wildcard entry or bundle (`bundle:perl@shared`) an item was installed through. */
    /** `skillsMissing`: an installed agent's declared skills that do not resolve (spec §6.7). */
    /** `partial`: the last sync stopped midway through the item (spec §6.2, k71). */
    declared: {
      key: string; source: string; installed: boolean; via?: string; skipped?: SkipReason; skillsMissing?: string[];
      partial?: true;
      /** The user made the copy their own (`skilletor detach`, k311): not installed by skilletor. */
      detached?: true;
    }[];
    orphans: string[];
    /** Each wildcard with the number of items currently installed through it. */
    wildcards: { type: ItemType; source: string; entry: string; installed: number }[];
    /** Each bundle entry with the number of items currently installed through it (spec §15.5). */
    bundles: { name: string; source: string; entry: string; installed: number }[];
    trustRequests: TrustRequest[];
    sourceVersions: Record<string, string>;
    /** Installed items whose files differ from the lock on a target `keepLocalEdits` names (k309):
     *  a file of the lock changed or gone, so a sync holds them. Each changed path as the sync
     *  report shows it, files only the disk has (`added`) included. Absent when none. */
    held?: { key: string; missing?: true; paths: { path: string; change: LocalEdit["change"] }[] }[];
    /** Installed items on such a target whose only edits are files the lock does not know (k310):
     *  not held, never deleted by a sync. Each path as `held` shows it. Absent when none. */
    extraFiles?: { key: string; paths: string[] }[];
  }[];
  /** The project dir is the home dir, so there is no project scope. Absent otherwise. */
  projectIsHome?: true;
  /** Once per run, not per scope (the untrusted Codex hook, spec §14.8). Absent when empty. */
  warnings?: string[];
  error?: string;
}

export function status(given: EngineContext, opts: SyncOptions = {}): StatusReport {
  const ctx = scoped(given);
  const loaded = loadWithTargets(ctx, opts.scope !== "user");
  if ("error" in loaded) return { scopes: [], error: loaded.error };
  const { config, targets } = loaded;
  const state = new State(ctx.stateRoot);
  const sel = opts.scope ?? "all";
  const scopes: [ScopeName, ScopeConfig][] = [];
  if (sel === "user" || sel === "all") scopes.push(["user", config.user]);
  if ((sel === "project" || sel === "all") && config.project) scopes.push(["project", config.project]);

  const out: StatusReport = { scopes: [] };
  if (targets.projectUnresolved && scopes.some(([scope]) => scope === "project")) out.warnings = [...targets.warnings];
  if (sel !== "user" && projectIsHome(given)) out.projectIsHome = true;
  for (const [scope, scopeCfg] of scopes) {
    const lock = readLock(join(targetDirOf(ctx, scope), "skilletor.lock.json"));
    const active = targets[scope];
    // One row per declared item and active target that gets a copy of its type.
    const rows = scopeCfg.install.flatMap((i) => i.into === "plugin"
      ? [{ key: pluginKey(i.target), source: i.source }] // one copy, whatever the targets (k286)
      : receivers(active, i.type, scope).map((h) => ({ key: lockKey(h, i.target), source: i.source })));
    const declaredKeys = new Set(rows.map((r) => r.key));
    const sourceVersions: Record<string, string> = {};
    // A detached copy (k311) keeps the version it was detached at: not the source's.
    for (const entry of Object.values(lock)) if (!entry.detached) sourceVersions[entry.source] = entry.version;
    const trustRequests: TrustRequest[] = [];
    const sources = sourcesOf(config, scope);
    for (const name of scopeSources(scopeCfg)) {
      const src = sources.get(name);
      if (!src) continue;
      const backend = resolveBackend(src, ctx.home);
      if (!state.isTrusted(name, backend)) trustRequests.push(trustRequestOf(name, backend));
    }
    // A skip entry (spec §6.2) is declared but deliberately not installed.
    const declared: StatusReport["scopes"][number]["declared"] = rows.map((i) => {
      const entry = lock[i.key];
      const d: StatusReport["scopes"][number]["declared"][number] = {
        key: i.key, source: i.source, installed: entry !== undefined && !entry.skipped && !entry.detached,
      };
      if (entry?.skipped) d.skipped = entry.skipped;
      if (entry?.detached) d.detached = true;
      if (entry?.partial) d.partial = true;
      return d;
    });
    const via = new Map<WildcardItem | BundleItem, Set<string>>(); // distinct item targets per entry
    const orphans: string[] = [];
    for (const [key, entry] of Object.entries(lock)) {
      if (declaredKeys.has(key)) continue;
      const k = parseLockKey(key);
      const covering = k.harness && active.includes(k.harness) ? coverOf(scopeCfg, k, entry) : [];
      const first = covering[0];
      if (!first) {
        orphans.push(key);
        continue;
      }
      const label = "pattern" in first ? first.raw : bundleLabel(first);
      if (entry.skipped) {
        declared.push({ key, source: entry.source, installed: false, via: label, skipped: entry.skipped });
        continue;
      }
      if (entry.detached) {
        declared.push({ key, source: entry.source, installed: false, via: label, detached: true });
        continue;
      }
      const d: StatusReport["scopes"][number]["declared"][number] = { key, source: entry.source, installed: true, via: label };
      if (entry.partial) d.partial = true;
      declared.push(d);
      for (const c of covering) via.set(c, (via.get(c) ?? new Set()).add(k.target));
    }
    const installed = new Set(declared.filter((d) => d.installed).map((d) => d.key));
    const missing = new Map(skillsOf(ctx, scope, lock, installed).map((b) => [b.key, b.missing]));
    for (const d of declared) if (missing.has(d.key)) d.skillsMissing = missing.get(d.key);
    const edits = heldOf(ctx, scope, scopeCfg, lock);
    out.scopes.push({
      scope,
      targets: active,
      declared,
      orphans,
      wildcards: scopeCfg.wildcards.map((w) => ({
        type: w.type, source: w.source, entry: w.raw, installed: via.get(w)?.size ?? 0,
      })),
      bundles: scopeCfg.bundles.map((b) => ({
        name: b.name, source: b.source, entry: b.raw, installed: via.get(b)?.size ?? 0,
      })),
      trustRequests,
      sourceVersions,
      ...edits,
    });
  }
  const trust = hookTrustWarning(ctx, targets);
  if (trust) (out.warnings ??= []).push(trust);
  return out;
}
