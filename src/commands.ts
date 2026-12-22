// CLI edit commands (spec §7, §4.3). Each edits only the target config file
// (user by default, project with --project), then syncs. Editing goes through
// config.ts so the declarative config stays the single source of truth.
import { dirname, join } from "node:path";
import {
  addBundleEntry, addInstallEntry, addSource, bundleEntries, ConfigError, findInstallEntries, findWildcardEntries,
  isSourceName, loadConfig, nameKey, pathList, removeBundleEntries, removeInstallEntries, removeSource, SOURCE_NAME_RULE, sourceEntry,
  sourceFields, WILDCARD, type BackendKind, type ItemType, type LoadedConfig, type Origin, type SourceDef,
} from "./config.ts";
import { BundleError, expandBundle, matchesPattern, sameIdentity, type ForeignEntry } from "./bundles.ts";
import { resolveSpecProbing, SpecError, type AsyncProbe, type ResolvedSpec } from "./spec.ts";
import { makeProbe } from "./probe.ts";
import {
  bundleLabel, servingSource, cacheRootOf, makeBackend, projectDirOf, resolveBackend, sourcesOf, sync, withSyncLock,
  type EngineContext, type ResolvedBackend,
} from "./engine.ts";
import { displaySafe, type SyncReport } from "./report.ts";
import { scan, type Catalog } from "./catalog.ts";
import { claudeConfigDirOf, innerSegments } from "./fsutil.ts";
import { State } from "./state.ts";
import { readLock, type Lock } from "./lock.ts";
import { parseLockKey } from "./targets.ts";

/** Asks the user one question and returns the answer line (spec §15.6). */
export interface Prompter {
  ask(question: string): Promise<string>;
}

export interface CommandContext extends EngineContext {
  probe?: AsyncProbe;
  /** Interactive questions; absent = no TTY (the CLI sets it only when stdin and stderr are TTYs). */
  prompt?: Prompter;
}

export class CommandError extends Error {
  override name = "CommandError";
}

/** An error of one line that holds a name, an address or a path from the command line, escaped
 *  whole as the CLI's display lines are: the CLI splits an error at its newlines, and one in
 *  such a value is none (k214, k314). */
function lineError(line: string): CommandError {
  return new CommandError(displaySafe(line));
}

/** The project root for --project edits; the home dir as project dir has no project scope. */
function projectRoot(ctx: CommandContext): string {
  const dir = projectDirOf(ctx);
  if (dir) return dir;
  throw new CommandError(
    ctx.projectDir
      ? `no project scope: the project directory is the home directory (${ctx.home}); ` +
          "run from a project, pass --project-dir, or drop --project to edit the user config"
      : "no project scope: no project directory",
  );
}

/** The config file an edit command writes: the user config, or the project config with --project. */
export function configPath(ctx: CommandContext, project: boolean): string {
  const root = project ? join(projectRoot(ctx), ".claude") : claudeConfigDirOf(ctx.home, ctx.claudeConfigDir);
  return join(root, "skilletor.json");
}

/** Config as the engine sees it: no project config when the project dir is the home dir. */
function load(ctx: CommandContext): LoadedConfig {
  return loadConfig({ home: ctx.home, claudeConfigDir: ctx.claudeConfigDir, projectDir: projectDirOf(ctx) });
}

const TYPE_DIR: Record<ItemType, string> = { skill: "skills", agent: "agents", rule: "rules" };

// ---- add --------------------------------------------------------------------

/**
 * Add a source to one config, trust it, sync. Never replaces a source (k101): a name that
 * config already has keeps its entry untouched (ref, local override and all) when the entry
 * has the same backend and address – still trusted and synced, `kept` set – and is an error,
 * before anything is written or trusted, when it has another one. Only that file counts.
 * A name config load would refuse (k95) is refused first, before the spec is resolved; a
 * definition it would refuse (k110: a `url` not https://) next, before that file is read;
 * a kept entry it would refuse (k116: a hand-written `ref: ""`) before it is trusted. A spec
 * that pins a ref (k119: a GitHub tree link) writes it as `ref` and keeps an entry only at it;
 * one that names a path too (k126: a link into a subdirectory) writes it as `path` and keeps
 * an entry only with that `path`. `paths` (`--path`, repeatable) writes `path` too – one as a
 * string, several as a list – keeps an entry only with the same directories, and is refused
 * beside a link into a subdirectory, which already names one.
 */
export async function cmdAdd(
  ctx: CommandContext,
  args: { name?: string; spec: string; project?: boolean; paths?: string[] },
): Promise<{ name: string; def: SourceDef; kept: boolean; report: SyncReport }> {
  if (args.name !== undefined && !isSourceName(args.name)) {
    throw lineError(`source name ${JSON.stringify(args.name)} is not valid (${SOURCE_NAME_RULE}); nothing was changed`);
  }
  const path = configPath(ctx, Boolean(args.project));
  const resolved = await resolveSpecProbing(args.spec, ctx.probe ?? makeProbe()).catch((err: unknown) => {
    // One line too (k314). Here, not in SpecError: a bundle's error keeps the address as the source wrote it.
    throw err instanceof SpecError ? new SpecError(displaySafe(err.message)) : err;
  });
  const name = args.name ?? resolved.derivedName;
  let def: SourceDef =
    resolved.kind === "git" ? { git: resolved.value } : resolved.kind === "url" ? { url: resolved.value } : { local: resolved.value };
  if (resolved.ref !== undefined) def.ref = resolved.ref;
  const given = args.paths ?? [];
  const pathFlags = given.map((p) => ` --path ${p}`).join("");
  if (given.length > 0 && resolved.path !== undefined) {
    throw lineError(
      `cannot add ${args.spec} with --path: the link already names the directory ${JSON.stringify(resolved.path)}; ` +
        `nothing was changed. Give the directories either in the link or with --path beside a link to the ` +
        `repository or its ref.`,
    );
  }
  const wanted: string | string[] | undefined = resolved.path ?? (given.length === 0 ? undefined : given.length === 1 ? given[0]! : [...given]);
  if (wanted !== undefined) def.path = wanted;
  const invalid = loadRefusal(name, def);
  if (invalid !== undefined) throw lineError(`cannot add ${args.spec}: ${invalid}; nothing was changed`);

  const existing = sourceEntry(path, name);
  const kept = existing !== undefined;
  if (kept) {
    const flag = args.project ? " --project" : "";
    const again = `${args.spec}${pathFlags}${flag}`;
    if (!sameAddress(ctx, name, existing, resolved)) {
      throw lineError(
        `source "${name}" in ${path} is ${addressText(existing)}, not ${resolved.kind} ${resolved.value}; ` +
          `nothing was changed. Add it under another name (skilletor add <name> ${again}) ` +
          `or remove the source first (skilletor source remove ${name}${flag}).`,
      );
    }
    // A spec's ref (k119) is what the user asked for: keeping the entry at another would drop it.
    const has = (existing as Record<string, unknown>).ref;
    if (resolved.ref !== undefined && has !== resolved.ref) {
      throw lineError(
        `source "${name}" in ${path} is ${addressText(existing)} ` +
          `${has === undefined || has === null ? "with no ref" : `with ref ${JSON.stringify(has)}`}, not ref ${JSON.stringify(resolved.ref)}; ` +
          `nothing was changed. Set its "ref" by hand, add it under another name (skilletor add <name> ${again}) ` +
          `or remove the source first (skilletor source remove ${name}${flag}).`,
      );
    }
    // So is a spec's path (k126) or --path: the entry would go on offering what lies elsewhere in the repo.
    const lies = (existing as Record<string, unknown>).path;
    if (wanted !== undefined && !samePaths(lies, wanted)) {
      throw lineError(
        `source "${name}" in ${path} is ${addressText(existing)} ` +
          `${lies === undefined ? "with no path" : `with path ${JSON.stringify(lies)}`}, not path ${JSON.stringify(wanted)}; ` +
          `nothing was changed. Set its "path" by hand, add it under another name (skilletor add <name> ${again}) ` +
          `or remove the source first (skilletor source remove ${name}${flag}).`,
      );
    }
    // Kept as written, so checked as load reads it: an entry the sync would refuse is not trusted.
    const refused = loadRefusal(name, existing, path);
    if (refused !== undefined) {
      throw lineError(
        `cannot add ${args.spec}: ${refused}; nothing was changed. Source "${name}" there already has this address: ` +
          `fix its entry by hand, or remove it (skilletor source remove ${name}${flag}).`,
      );
    }
    def = entryDef(existing as Record<string, unknown>);
  } else {
    addSource(path, name, def);
  }
  // add is the trust act.
  trustDef(ctx, name, def);

  const report = await sync(ctx);
  return { name, def, kept, report };
}

const DEF_KEYS = ["git", "ref", "url", "local", "path"];
/** The keys of an entry that name a backend's address. */
const ADDRESS_KEYS = ["git", "url", "local"];

/** Does an entry's `path`, as written, name the directories `wanted` names? Both a string or
 *  a list, compared as sets of directories by segments (`./skills/` is `skills`, order aside);
 *  a value load refuses never matches. */
function samePaths(entry: unknown, wanted: string | string[]): boolean {
  const dirs = (value: unknown): string | undefined => {
    if (typeof value !== "string" && !(Array.isArray(value) && value.length > 0)) return undefined;
    const out = new Set<string>();
    for (const p of pathList(value as string | string[]) as unknown[]) {
      const s = typeof p === "string" ? innerSegments(p) : "root";
      if (typeof s === "string") return undefined;
      out.add(s.join("/"));
    }
    return [...out].sort().join("\n");
  };
  const mine = dirs(entry);
  return mine !== undefined && mine === dirs(wanted);
}

/** Why config load would refuse source `name` defined as `def` (`sources.<name>.url … must be
 *  an https:// URL`; with `file`, load's own `<file>: sources.<name>…`), by load's own check
 *  (k110); undefined when it would load. */
function loadRefusal(name: string, def: unknown, file?: string): string | undefined {
  try {
    sourceFields(def, `${file === undefined ? "" : `${file}: `}sources.${name}`);
    return undefined;
  } catch (err) {
    if (err instanceof ConfigError) return err.message;
    throw err;
  }
}

/** Does a config entry name the backend and address a spec resolved to? git/url compare as
 *  source identities (§15.6), a local path as the directory it names. */
function sameAddress(ctx: CommandContext, name: string, entry: unknown, resolved: ResolvedSpec): boolean {
  if (entry === null || typeof entry !== "object") return false;
  const field = (entry as Record<string, unknown>)[resolved.kind];
  if (typeof field !== "string") return false;
  if (resolved.kind !== "local") return sameIdentity(field, resolved.value);
  const dir = (local: string) => resolveBackend({ name, local, origins: {} }, ctx.home).address;
  return dir(field) === dir(resolved.value);
}

/** An entry's backends as written (`git https://…, local ~/dev/x`), else the entry as JSON. */
function addressText(entry: unknown): string {
  const e = entry !== null && typeof entry === "object" ? (entry as Record<string, unknown>) : {};
  const parts = Object.entries(e).filter(([k, v]) => ADDRESS_KEYS.includes(k) && typeof v === "string");
  return parts.length ? parts.map(([k, v]) => `${k} ${v}`).join(", ") : JSON.stringify(entry);
}

/** The source fields of an entry as written, in its key order (`path` a string or a list). */
function entryDef(entry: Record<string, unknown>): SourceDef {
  return Object.fromEntries(
    Object.entries(entry).filter(([k, v]) => DEF_KEYS.includes(k) && (typeof v === "string" || k === "path")),
  );
}

// ---- source list / remove ---------------------------------------------------

/** The config a listed source's backend came from: its trust origin, except `local` for a field
 *  of the project's `skilletor.local.json`, which trust counts as `user` (spec §3; k297). */
export type ListedOrigin = Origin | "local";

/** Every source as the project scope sees it; `origin` is that of the backend it would use. */
export function cmdSourceList(ctx: CommandContext): { name: string; def: SourceDef; origin: ListedOrigin }[] {
  const config = load(ctx);
  const root = projectDirOf(ctx);
  const local = root ? join(root, ".claude", "skilletor.local.json") : undefined;
  return [...config.sources.values()].map((s) => {
    const backend = resolveBackend(s, ctx.home);
    // The local file merges last: a field it gives is the one in use.
    const entry = backend.origin === "user" && local ? sourceEntry(local, s.name) : undefined;
    const fromLocal = entry !== null && typeof entry === "object" && (entry as Record<string, unknown>)[backend.kind] !== undefined;
    return { name: s.name, def: pickDef(s), origin: fromLocal ? "local" : backend.origin };
  });
}

function pickDef(s: SourceDef): SourceDef {
  const def: SourceDef = {};
  if (s.git) def.git = s.git;
  if (s.ref) def.ref = s.ref;
  if (s.url) def.url = s.url;
  if (s.local) def.local = s.local;
  if (s.path !== undefined) def.path = s.path;
  return def;
}

/**
 * Remove a source from one config (user, or project with --project), then sync. A name that
 * config does not declare is an error before anything else, `--force` or not (k114, as
 * `uninstall` of an absent entry): nothing edited, no sync; it names where else it is declared.
 * An entry config load refuses is removed when nothing else in the config is (k120). The entry
 * that gives the source its only backend stays while another file keeps an entry for it
 * without one (k137: load would refuse that one), `--force` or not.
 */
export async function cmdSourceRemove(
  ctx: CommandContext,
  args: { name: string; project?: boolean; force?: boolean },
): Promise<SyncReport> {
  const project = Boolean(args.project);
  const path = configPath(ctx, project);
  if (sourceEntry(path, args.name) === undefined) {
    throw lineError(
      `source "${args.name}" is not declared in the ${project ? "project" : "user"} config (${path})` +
        sourceElsewhere(ctx, args.name, project),
    );
  }
  const stranded = strandedOverrides(ctx, args.name, project);
  if (stranded !== undefined) throw lineError(stranded);
  const config = removalConfig(ctx, path, args.name);
  const inUse = usedSources(config).has(args.name);
  if (inUse && !args.force) {
    throw lineError(`source "${args.name}" still has installed items; use --force to remove anyway`);
  }
  removeSource(path, args.name);
  return sync(ctx);
}

/** The config `source remove` checks a source's use in: the engine's; or, when load refuses
 *  it, the config loaded with the entry being removed unchecked (k120) – which loads only when
 *  that entry (its name or fields) was all load refused. Any error left stops the command,
 *  `--force` or not, with load's own message for it. */
function removalConfig(ctx: CommandContext, path: string, name: string): LoadedConfig {
  try {
    return load(ctx);
  } catch (err) {
    if (!(err instanceof ConfigError)) throw err;
    return loadConfig({ home: ctx.home, claudeConfigDir: ctx.claudeConfigDir, projectDir: projectDirOf(ctx), unchecked: { path, name } });
  }
}

/** Does an entry as written name a backend (`git`, `url` or `local`; k128)? */
function givesBackend(entry: unknown): boolean {
  return entry !== null && typeof entry === "object" && ADDRESS_KEYS.some((k) => (entry as Record<string, unknown>)[k] !== undefined);
}

/** Why removing source `name` from the target config would leave other files' entries for it
 *  without a backend (k137): that entry gives the only one, and they have none – config load
 *  would refuse them (k128). Undefined when removing it strands nothing. */
function strandedOverrides(ctx: CommandContext, name: string, project: boolean): string | undefined {
  const path = configPath(ctx, project);
  if (!givesBackend(sourceEntry(path, name))) return undefined;
  const root = projectDirOf(ctx);
  if (!root) return undefined; // the user config alone: no other file
  const local = join(root, ".claude", "skilletor.local.json");
  const others = [
    { path: configPath(ctx, !project), shown: `the ${project ? "user" : "project"} config (${configPath(ctx, !project)})`,
      way: `skilletor source remove ${name}${project ? "" : " --project"}` },
    { path: local, shown: local, way: `edit ${local} by hand` },
  ].map((o) => ({ ...o, entry: sourceEntry(o.path, name) })).filter((o) => o.entry !== undefined);
  if (others.length === 0 || others.some((o) => givesBackend(o.entry))) return undefined;
  const many = others.length > 1;
  return `source "${name}" in the ${project ? "project" : "user"} config (${path}) gives its only "git", "url" or "local", ` +
    `and the ${many ? "entries" : "entry"} in ${others.map((o) => o.shown).join(" and ")} ${many ? "have" : "has"} none: ` +
    `config load would refuse ${many ? "those entries" : "that entry"} once this one is gone. ` +
    `Remove ${many ? "those entries" : "that entry"} first (${others.map((o) => o.way).join("; ")}), ` +
    `or give ${many ? "one of them" : "it"} a "git", "url" or "local" of its own; nothing was changed.`;
}

/** Where else a source is declared: the other scope's config, the project's local file. */
function sourceElsewhere(ctx: CommandContext, name: string, project: boolean): string {
  const root = projectDirOf(ctx);
  if (!root) return "; it is not a configured source";
  const local = join(root, ".claude", "skilletor.local.json");
  const hits: string[] = [];
  if (sourceEntry(configPath(ctx, !project), name) !== undefined) {
    hits.push(project ? "the user config declares it (run without --project)" : "the project config declares it (use --project)");
  }
  if (sourceEntry(local, name) !== undefined) hits.push(`${local} declares it (edit that file by hand)`);
  return `; ${hits.length ? hits.join("; ") : "it is not a configured source"}`;
}

// ---- available --------------------------------------------------------------

export interface AvailableItem {
  /** `bundle` for a bundle of the source (spec §15.5). */
  type: ItemType | "bundle";
  name: string;
  description?: string;
  source: string;
  /** Items: installed in some scope. Bundles: declared in some scope's config. */
  installed: boolean;
  /** Bundles: the expanded members of this source, `type:name`, sorted. */
  members?: string[];
  /** Bundles: the var defaults the bundle file declares. */
  vars?: Record<string, unknown>;
  /** Why the item cannot be built (spec §4.1), or the bundle cannot be expanded (spec §15.4). */
  error?: string;
}

export async function cmdAvailable(ctx: CommandContext, args: { source?: string } = {}): Promise<AvailableItem[]> {
  const config = load(ctx);
  const installedKeys = installedSet(ctx, config);
  const declaredBundles = new Set([...config.user.bundles, ...(config.project?.bundles ?? [])].map(bundleLabel));
  const names = args.source ? [args.source] : [...config.sources.keys()];
  // A resolve writes the source cache, a scan reads it: under the sync lock (spec §6.5).
  return withSyncLock(ctx, (state) => listAvailable(ctx, config, state, names, installedKeys, declaredBundles));
}

async function listAvailable(
  ctx: CommandContext, config: LoadedConfig, state: State, names: string[], installedKeys: Set<string>,
  declaredBundles: Set<string>,
): Promise<AvailableItem[]> {
  const out: AvailableItem[] = [];
  for (const name of names) {
    // What `install` would read: the user config's definition for a user source (the user
    // scope's, spec §3), the merged one for a source only a project declares.
    const src = config.userSources.get(name) ?? config.sources.get(name);
    if (!src) throw lineError(`unknown source: ${name}`);
    const backend = resolveBackend(src, ctx.home);
    if (!state.isTrusted(name, backend)) continue; // only trusted
    const loc = await makeBackend(backend, cacheRootOf(ctx)).resolve();
    const cat = scan(loc.dir, backend.path);
    for (const item of cat.items) {
      const entry: AvailableItem = {
        type: item.type,
        name: item.name,
        description: item.description,
        source: name,
        installed: installedKeys.has(installedKey(`${TYPE_DIR[item.type]}/${item.name}`, name)),
      };
      if (item.error !== undefined) entry.error = item.error;
      out.push(entry);
    }
    for (const b of cat.bundles) {
      const entry: AvailableItem = {
        type: "bundle", name: b.name, description: b.def?.description, source: name,
        installed: declaredBundles.has(bundleLabel({ name: b.name, source: name })),
      };
      try {
        const e = expandBundle(cat, b.name);
        // Members of other sources as written, with their address (spec §15.6).
        entry.members = [...e.items.map((m) => `${m.type}:${m.name}`), ...e.foreign.map((f) => `${f.type}:${f.entry}`)].sort();
        entry.vars = b.def!.vars;
      } catch (err) {
        if (!(err instanceof BundleError)) throw err;
        entry.error = err.message;
      }
      out.push(entry);
    }
  }
  return out;
}

// ---- install / uninstall ----------------------------------------------------

export async function cmdInstall(
  ctx: CommandContext,
  args: { items: string[]; project?: boolean },
): Promise<SyncReport> {
  const path = configPath(ctx, Boolean(args.project));
  const config = load(ctx);
  const state = new State(ctx.stateRoot);
  const catalogs = new Map<string, ReturnType<typeof scan>>();
  // The sources the target scope's sync resolves against (spec §3).
  const sources = sourcesOf(config, args.project ? "project" : "user");

  const catalogOf = async (source: string, backend: ResolvedBackend): Promise<Catalog> => {
    let cat = catalogs.get(source);
    if (!cat) {
      cat = scan((await makeBackend(backend, cacheRootOf(ctx)).resolve()).dir, backend.path);
      catalogs.set(source, cat);
    }
    return cat;
  };

  // Plan every edit first: a failure (or a missing source without a TTY) edits nothing.
  const edits: (() => void)[] = [];
  const bundles: { name: string; foreign: ForeignEntry[] }[] = [];
  const planItem = async (spec: string): Promise<void> => {
    const { type: explicitType, bundle, name, source } = parseItemSpec(spec);
    const src = sources.get(source);
    if (!src) {
      const hint = !args.project && config.sources.has(source) ? " in the user config (a project declares it: use --project)" : "";
      throw lineError(`unknown source: ${source}${hint}`);
    }
    const backend = resolveBackend(src, ctx.home);
    if (!state.isTrusted(source, backend)) {
      throw new CommandError(`source "${source}" is not trusted; run: skilletor trust ${source}`);
    }
    if (name.includes(WILDCARD)) {
      // Expanded at sync time; an empty match is fine here (items may arrive later).
      edits.push(() => addInstallEntry(path, explicitType!, `${name}@${source}`));
      return;
    }
    const cat = await catalogOf(source, backend);
    const hasBundle = cat.bundles.some((b) => b.name === name);
    const matches = bundle ? [] : cat.items.filter((i) => i.name === name && (!explicitType || i.type === explicitType));
    // Without a prefix, a name only a bundle has is that bundle (spec §15.5).
    if (bundle || (!explicitType && hasBundle && matches.length === 0)) {
      bundles.push({ name, foreign: checkBundle(cat, name, source) });
      edits.push(() => addBundleEntry(path, `${name}@${source}`));
      return;
    }
    if (matches.length === 0) {
      const suggestions = cat.items.map((i) => `${i.type}:${i.name}`).slice(0, 8).join(", ");
      throw lineError(`unknown item "${name}" in ${source}${suggestions ? ` (available: ${suggestions})` : ""}`);
    }
    if (matches.length > 1 || (!explicitType && hasBundle)) {
      const options = matches.map((m) => `${m.type}:${name}@${source}`);
      if (!explicitType && hasBundle) options.push(`bundle:${name}@${source}`);
      throw new CommandError(`"${name}" is ambiguous in ${source}; use one of: ${options.join(", ")}`);
    }
    const type = matches[0]!.type;
    // An error of the item itself (spec §4.1) fails before any edit, as a broken bundle's does.
    if (matches[0]!.error !== undefined) throw new CommandError(`${source}: ${type} ${name}: ${matches[0]!.error}`);
    edits.push(() => addInstallEntry(path, type, `${name}@${source}`));
  };
  // Resolving writes the source cache, planning reads it: under the sync lock (spec §6.5),
  // released before any question and before the sync, which takes it itself.
  await withSyncLock(ctx, async () => {
    for (const spec of args.items) await planItem(spec);
  });
  const additions = await missingSources(ctx, config, bundles, path, Boolean(args.project));
  for (const a of additions) {
    edits.push(() => {
      addSource(path, a.name, a.def);
      trustDef(ctx, a.name, a.def); // as `add`: adding is the act of trust (§4.3)
    });
  }
  for (const edit of edits) edit();
  return sync(ctx);
}

/**
 * Sources the bundles name by address that no visible configured source serves
 * (spec §15.6). On a TTY each is offered for adding; without one the command fails,
 * printing the `skilletor add` commands. None is one config load would refuse (k110): such
 * an address is already an error of its bundle (k115, §15.4). Returns the sources to add.
 */
async function missingSources(
  ctx: CommandContext, config: LoadedConfig, bundles: { name: string; foreign: ForeignEntry[] }[], path: string,
  project: boolean,
): Promise<{ name: string; def: SourceDef; url: string }[]> {
  const scope = project ? "project" : "user";
  const missing: { bundle: string; f: ForeignEntry }[] = [];
  for (const b of bundles) {
    for (const f of b.foreign) {
      if (servingSource(config, scope, f.url) !== undefined) continue;
      if (!missing.some((m) => sameIdentity(m.f.url, f.url))) missing.push({ bundle: b.name, f });
    }
  }
  if (missing.length === 0) return [];
  const taken = new Map([...config.sources.values()].map((s) => [s.name, s.git ?? s.url ?? s.local ?? ""]));
  /** A name is free unless `path`, the config the source goes into, has it – whatever its
   *  address: the prompt never writes over an entry, as `add` never replaces one (k102) – or
   *  a source with another address holds it. */
  const free = (name: string, url: string) =>
    sourceEntry(path, name) === undefined && (!taken.has(name) || sameIdentity(taken.get(name)!, url));
  const suggest = (f: ForeignEntry) => {
    if (free(f.derivedName, f.url)) return f.derivedName;
    let n = 2;
    while (!free(`${f.derivedName}-${n}`, f.url)) n++;
    return `${f.derivedName}-${n}`;
  };
  const defOf = (f: ForeignEntry): SourceDef => (f.kind === "git" ? { git: f.url } : { url: f.url });
  const flag = project ? " --project" : "";
  if (!ctx.prompt) {
    const lines = missing.map((m) => `  skilletor add ${suggest(m.f)} ${m.f.spec}${flag}`);
    const names = [...new Set(missing.map((m) => m.bundle))].join(", ");
    throw new CommandError(
      `bundle ${names} needs sources you don't have yet; nothing was changed. Add them, then install again:\n${lines.join("\n")}`,
    );
  }
  const out: { name: string; def: SourceDef; url: string }[] = [];
  for (const { bundle, f } of missing) {
    const fallback = suggest(f);
    const question = `bundle ${bundle} needs a source you don't have yet: ${f.spec} → ${f.url} — ` +
      `add it as [${fallback}]? (name, or n to skip)`;
    let note = "";
    for (;;) {
      const answer = (await ctx.prompt.ask(note + question)).trim();
      if (/^(n|no)$/i.test(answer)) break;
      const name = answer || fallback;
      if (!isSourceName(name)) {
        note = `"${name}" is not a valid source name. `;
        continue;
      }
      if (!free(name, f.url)) {
        const own = sourceEntry(path, name);
        note = `"${name}" is already a source with another address (${own !== undefined ? addressText(own) : taken.get(name)}). `;
        continue;
      }
      out.push({ name, def: defOf(f), url: f.url });
      taken.set(name, f.url);
      break;
    }
  }
  return out;
}

/** A bundle must exist and expand before it is declared (errors of spec §15.4); returns
 *  its entries of other sources. */
function checkBundle(cat: Catalog, name: string, source: string): ForeignEntry[] {
  if (!cat.bundles.some((b) => b.name === name)) {
    const known = cat.bundles.map((b) => b.name).slice(0, 8).join(", ");
    throw lineError(`unknown bundle "${name}" in ${source}${known ? ` (available bundles: ${known})` : ""}`);
  }
  try {
    return expandBundle(cat, name).foreign;
  } catch (err) {
    if (err instanceof BundleError) throw new CommandError(`${source}: ${err.message}`);
    throw err;
  }
}

export interface UninstallResult {
  report: SyncReport;
  /** One line per removed item that a wildcard in the same config still installs. */
  hints: string[];
}

/**
 * Remove install entries from one config (user, or project with --project),
 * then sync. A type prefix restricts removal to that type's list. Every item is
 * checked before anything is edited: an item with no explicit entry in that
 * config is an error (naming the wildcard that installs it, or the other
 * config that declares it) and leaves the config untouched.
 */
export async function cmdUninstall(
  ctx: CommandContext,
  args: { items: string[]; project?: boolean },
): Promise<UninstallResult> {
  const project = Boolean(args.project);
  const path = configPath(ctx, project);
  const scopeName = project ? "project" : "user";
  const lock = readLock(join(dirname(path), "skilletor.lock.json"));
  const parsed = args.items.map((spec) => ({ spec, ...parseItemSpec(spec) }));

  const errors: string[] = [];
  const hints: string[] = [];
  const where = `the ${scopeName} config`;
  const bundlesHere = bundleEntries(path);
  for (const p of parsed) {
    const explicit = p.bundle ? [] : findInstallEntries(path, p.name, p.source, p.type);
    const bundleHit = bundlesHere.some((b) => b.name === p.name && b.source === p.source);
    // Without a prefix, a name declared only as a bundle here is that bundle (spec §15.5).
    if (!p.bundle && !p.type && !p.name.includes(WILDCARD) && bundleHit) {
      if (explicit.length) {
        errors.push(`${p.name}@${p.source} is ambiguous in ${where}: it names a bundle and ` +
          `${explicit.map((e) => `${e.type}:${p.name}@${p.source}`).join(", ")}; use a prefix (bundle:${p.name}@${p.source})`);
      } else {
        p.bundle = true;
      }
      continue;
    }
    if (p.bundle) {
      if (!bundleHit) {
        errors.push(`bundle:${p.name}@${p.source} is not declared in ${where} (${path})${bundleElsewhere(ctx, p, project)}`);
      }
      continue;
    }
    const label = p.type ? `${p.type}:${p.name}@${p.source}` : `${p.name}@${p.source}`;
    const cover = p.name.includes(WILDCARD)
      ? { source: p.source, wilds: [], bundles: [], confirmed: false }
      : covering(path, lock, bundlesHere, p.name, p.source, p.type, explicit.map((e) => e.type));
    const text = coverText(cover);
    if (explicit.length === 0) {
      if (text && cover.confirmed) {
        errors.push(
          `${label} is not declared explicitly; it is installed by the ${text} in ${where}. To drop it, ` +
            wayOut(cover, project),
        );
      } else if (text) {
        errors.push(
          `${label} is not declared in ${where} (${path}); the ${text} there installs every matching item of its type ` +
            `from ${p.source}, so if ${p.source} offers it: ${wayOut(cover, project)}`,
        );
      } else {
        errors.push(`${label} is not declared in ${where} (${path})${declaredElsewhere(ctx, path, p, project)}`);
      }
    } else if (text) {
      hints.push(
        `${label} removed, but the ${text} in ${where} still installs it on the next sync. To drop it, ` +
          wayOut(cover, project),
      );
    }
  }
  if (errors.length) throw new CommandError(errors.map(displaySafe).join("\n"));

  for (const p of parsed) {
    if (p.bundle) removeBundleEntries(path, p.name, p.source);
    else removeInstallEntries(path, p.name, p.source, p.type);
  }
  return { report: await sync(ctx), hints };
}

interface Cover {
  source: string;
  /** Wildcards (patterns) of this config that match the item, per type. */
  wilds: { type: ItemType; pattern: string }[];
  /** Bundle labels of this config that the lock records as declaring the item. */
  bundles: string[];
  /** The scope's lock shows the item installed (or skipped) under a covering entry. */
  confirmed: boolean;
}

/**
 * Wildcards and bundles in one config that install `name@source`. A wildcard's type
 * comes from the prefix, else from the explicit entries being removed plus the scope's
 * lock; if neither knows it, every matching wildcard of the source counts. A bundle
 * counts when the lock records it in the item's `via` (spec §15.5).
 */
function covering(
  path: string, lock: Lock, bundlesHere: { name: string; source: string }[],
  name: string, source: string, type: ItemType | undefined, explicitTypes: ItemType[],
): Cover {
  const found = findWildcardEntries(path, source, type)
    .filter((w) => matchesPattern(w.pattern, name))
    .map((w) => ({ type: w.type, pattern: w.pattern }));
  // Any target's entry counts (claude `skills/x`, codex `codex:skills/x`, spec §14.3), its
  // name ignoring case (k136: one name, k135).
  const locked = (t?: ItemType) => Object.entries(lock).filter(([key, e]) => {
    const k = parseLockKey(key);
    return nameKey(k.name) === nameKey(name) && (!t || k.type === t) && e.source === source;
  });
  const inLock = (t: ItemType) => locked(t).length > 0;
  const labels = new Set(bundlesHere.map(bundleLabel));
  const bundles = [...new Set(locked(type).flatMap(([, e]) => (e.via ?? []).filter((v) => labels.has(v))))];
  const confirmed = bundles.length > 0 || found.some((w) => inLock(w.type));
  if (type) return { source, wilds: found, bundles, confirmed };
  const known = found.filter((w) => explicitTypes.includes(w.type) || inLock(w.type));
  return { source, wilds: known.length || explicitTypes.length ? known : found, bundles, confirmed };
}

/** The covering wildcards as written with their type (`rule:perl-*@shared`), then the bundles. */
function coverEntries(c: Cover): string[] {
  return [...c.wilds.map((w) => `${w.type}:${w.pattern}@${c.source}`), ...c.bundles];
}

function coverText(c: Cover): string {
  const plural = (n: number, word: string) => (n === 1 ? word : `${word}s`);
  const parts: string[] = [];
  const wilds = coverEntries(c).slice(0, c.wilds.length);
  if (wilds.length) parts.push(`${plural(wilds.length, "wildcard")} ${wilds.join(", ")}`);
  if (c.bundles.length) parts.push(`${plural(c.bundles.length, "bundle")} ${c.bundles.join(", ")}`);
  return parts.join(" and ");
}

function wayOut(c: Cover, project: boolean): string {
  const flag = project ? " --project" : "";
  const cmds = coverEntries(c).map((e) => `skilletor uninstall '${e}'${flag}`).join(" or ");
  const what = !c.bundles.length ? "the wildcard" : !c.wilds.length ? "the bundle" : "them";
  return `uninstall ${what} (${cmds}), or keep it and gate the item via vars ` +
    `if its template renders empty for some value (an empty render is skipped).`;
}

/** Where else a bundle is declared: the other scope's config. */
function bundleElsewhere(ctx: CommandContext, p: { name: string; source: string }, project: boolean): string {
  if (!project && !projectDirOf(ctx)) return "";
  const hit = bundleEntries(configPath(ctx, !project)).some((b) => b.name === p.name && b.source === p.source);
  if (!hit) return "";
  return project
    ? "; the user config declares it (run without --project)"
    : "; the project config declares it (use --project)";
}

/** Where else the item is declared: under another type here, or in the other scope's config. */
function declaredElsewhere(
  ctx: CommandContext, path: string, p: { name: string; source: string; type?: ItemType }, project: boolean,
): string {
  if (p.type) {
    const other = findInstallEntries(path, p.name, p.source).map((e) => `${e.type}:${p.name}@${p.source}`);
    if (other.length) return `; it is declared as ${other.join(", ")}`;
  }
  if (!project && !projectDirOf(ctx)) return "";
  const otherPath = configPath(ctx, !project);
  const hit = findInstallEntries(otherPath, p.name, p.source, p.type).length > 0 ||
    (!p.name.includes(WILDCARD) &&
      findWildcardEntries(otherPath, p.source, p.type).some((w) => matchesPattern(w.pattern, p.name)));
  if (!hit) return "";
  return project
    ? "; the user config declares it (run without --project)"
    : "; the project config declares it (use --project)";
}

// ---- trust ------------------------------------------------------------------

/**
 * Trust a source for the backend the project scope would use now (spec §3, §4.3): its kind
 * and address (`url`; a local path for a local backend). Replaces an earlier entry, so trust
 * does not carry over when the chosen backend switches.
 */
export function cmdTrust(ctx: CommandContext, args: { name: string }): { name: string; kind: BackendKind; url: string } {
  const config = load(ctx);
  const src = config.sources.get(args.name);
  if (!src) throw lineError(`unknown source: ${args.name}`);
  const backend = resolveBackend(src, ctx.home);
  new State(ctx.stateRoot).trust(args.name, backend);
  return { name: args.name, kind: backend.kind, url: backend.address };
}

/** Trust a source definition just written by `add` (or a bundle's missing source): the
 *  backend it names, normalized by the one resolver (spec §4.3). */
function trustDef(ctx: CommandContext, name: string, def: SourceDef): void {
  new State(ctx.stateRoot).trust(name, resolveBackend({ name, ...def, origins: {} }, ctx.home));
}

// ---- helpers ----------------------------------------------------------------

/** `[type:]name@source`, `type:pattern@source` or `bundle:name@source` (spec §7, §15.5). */
function parseItemSpec(spec: string): { type?: ItemType; bundle?: boolean; name: string; source: string } {
  const at = spec.lastIndexOf("@");
  if (at <= 0 || at === spec.length - 1) {
    throw lineError(`item "${spec}" must be name@source (or type:name@source)`);
  }
  const source = spec.slice(at + 1);
  let name = spec.slice(0, at);
  let type: ItemType | undefined;
  let bundle: boolean | undefined;
  const colon = name.indexOf(":");
  if (colon !== -1) {
    const prefix = name.slice(0, colon);
    if (prefix === "bundle") bundle = true;
    else if (prefix === "skill" || prefix === "agent" || prefix === "rule") type = prefix;
    else throw lineError(`unknown type prefix "${prefix}" in "${spec}"`);
    name = name.slice(colon + 1);
  }
  if (name === "") throw lineError(`item "${spec}" has an empty name`);
  if (bundle) {
    if (name.includes(WILDCARD)) throw lineError(`"${spec}": patterns over bundle names are not supported`);
    return { bundle, name, source };
  }
  if (name.includes(WILDCARD) && !type) {
    throw lineError(
      `wildcard "${spec}" needs a type prefix: rule:${name}@${source}, skill:${name}@${source} or agent:${name}@${source}`,
    );
  }
  return { type, name, source };
}

function declaredItems(config: LoadedConfig): { key: string; source: string }[] {
  const items = [...config.user.install];
  if (config.project) items.push(...config.project.install);
  return items.map((i) => ({ key: i.target, source: i.source }));
}

/** Sources referenced by an explicit entry, a wildcard or a bundle, in any scope. */
function usedSources(config: LoadedConfig): Set<string> {
  const used = new Set(declaredItems(config).map((i) => i.source));
  for (const scope of [config.user, config.project]) {
    for (const w of [...(scope?.wildcards ?? []), ...(scope?.bundles ?? [])]) used.add(w.source);
  }
  return used;
}

/** An available item's identity: its name ignores case, its target directory and source alias do not. */
function installedKey(target: string, source: string): string {
  const slash = target.indexOf("/");
  return `${target.slice(0, slash + 1)}${nameKey(target.slice(slash + 1))}@${source}`;
}

/** Set of "<typedir>/<name>@<source>" for every declared or locked item. */
function installedSet(ctx: CommandContext, config: LoadedConfig): Set<string> {
  const set = new Set<string>();
  for (const i of declaredItems(config)) set.add(installedKey(i.key, i.source));
  const projectDir = projectDirOf(ctx);
  for (const scope of ["user", "project"] as const) {
    const dir = scope === "user" ? claudeConfigDirOf(ctx.home, ctx.claudeConfigDir) : join(projectDir ?? "", ".claude");
    if (scope === "project" && !projectDir) continue;
    for (const [key, entry] of Object.entries(readLock(join(dir, "skilletor.lock.json")))) {
      if (entry.skipped) continue; // renders empty here: nothing installed
      set.add(installedKey(parseLockKey(key).target, entry.source)); // any target counts
    }
  }
  return set;
}
