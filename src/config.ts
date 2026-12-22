// Load, merge and validate skilletor config (spec §3).
//
// Three files, discovered from an injectable home dir and project root:
//   <home>/.claude/skilletor.json              — user level
//   <projectDir>/.claude/skilletor.json         — project level (committed)
//   <projectDir>/.claude/skilletor.local.json   — machine-local overrides
//
// Missing files are not an error; they read as an empty config. Everything
// that can go wrong throws a ConfigError naming the file and the offending key.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve as resolvePath } from "node:path";
import { atomicWrite, claudeConfigDirOf, innerSegments, parseJson } from "./fsutil.ts";

export type ItemType = "skill" | "agent" | "rule";
export const ITEM_TYPES: readonly ItemType[] = ["skill", "agent", "rule"];
/** Config install keys (`skills`/`agents`/`rules`) mapped to the item type. */
const INSTALL_KEYS: Record<string, ItemType> = { skills: "skill", agents: "agent", rules: "rule" };
/** Agent harnesses skilletor can install for (spec §14). */
export type Harness = "claude" | "codex" | "hermes";
export const HARNESSES: readonly Harness[] = ["claude", "codex", "hermes"];
/** The item name that declares every item of a type in a source (`*@source`); in a
 *  name it matches any run of characters, so `perl-*@source` is a pattern (spec §3). */
export const WILDCARD = "*";

/** An item name as a key: names equal ignoring case are one name (k127, k135) – they install
 *  into one directory on a case-insensitive file system (macOS, Windows) – on every platform,
 *  so a config, a catalog and a lock mean the same everywhere. */
export function nameKey(name: string): string {
  return name.toLowerCase();
}

export class ConfigError extends Error {
  override name = "ConfigError";
}

/** A source name – the key under `sources` (spec §3, k95). It reaches lock entries, state keys
 *  and `name@source` specs, so config load, `add` and the bundle prompt all hold it to this. */
const SOURCE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
/** SOURCE_NAME in words, for error messages. */
export const SOURCE_NAME_RULE = 'ASCII letters, digits, ".", "_" and "-", starting with a letter or digit';

export function isSourceName(name: string): boolean {
  return SOURCE_NAME.test(name);
}

/** Which config file a source field came from: `user` for the user config and
 *  `skilletor.local.json` (both written by the user), `project` for the project's
 *  committed `skilletor.json` (spec §3, merging sources). */
export type Origin = "user" | "project";
/** A source's backend fields; which one is used is `resolveBackend`'s choice (engine.ts). */
export type BackendKind = "git" | "url" | "local";
const BACKEND_KINDS: readonly BackendKind[] = ["git", "url", "local"];

export interface ResolvedSource {
  name: string;
  git?: string;
  ref?: string;
  url?: string;
  local?: string;
  /** Where the source's skills lie, as written (spec §3, §4.1; k126). Like `ref`, no part of
   *  the identity and no backend field: it has no origin. */
  path?: string | string[];
  /** The origin of each backend field present. Trust follows the origin of the field the
   *  chosen backend comes from, never the source as a whole (spec §3, §4.3). */
  origins: Partial<Record<BackendKind, Origin>>;
}

export interface InstallItem {
  type: ItemType;
  name: string;
  source: string;
  /** Install path relative to the scope's `.claude/`, e.g. `skills/perl-moo`. */
  target: string;
  /** The raw declaration, for error messages. */
  raw: string;
  /** `"plugin"`: the item installs into the project's plugin skills directory (k286), once,
   *  whatever the targets, instead of into the harness roots. Project-scope skills only. */
  into?: "plugin";
}

/** `*@source` or a pattern (`perl-*@source`) under one type: every item of that type in
 *  the source whose name matches, expanded at sync time (spec §3). */
export interface WildcardItem {
  type: ItemType;
  source: string;
  /** The name part, containing at least one `*`: `*`, `perl-*`, `*-style`. */
  pattern: string;
  /** The raw declaration, e.g. `*@shared` or `rule:perl-*@shared`. */
  raw: string;
}

/** `name@source` under `install.bundles`: a bundle of that source, expanded at sync time (spec §15). */
export interface BundleItem {
  name: string;
  source: string;
  /** The raw declaration, e.g. `perl@shared` or `bundle:perl@shared`. */
  raw: string;
}

export interface ScopeConfig {
  scope: "user" | "project";
  install: InstallItem[];
  wildcards: WildcardItem[];
  bundles: BundleItem[];
  vars: Record<string, unknown>;
  /** Maintain the managed gitignore blocks (default true; spec §6.4). User scope: from the
   *  user config, blocks only inside a git work tree. Project scope: local ?? project value. */
  gitignore?: boolean;
  /** Maintain the plugin requirement in the project's committed `.claude/settings.json`
   *  (default true; spec §6.8). Project scope: local ?? project ?? user value; the user
   *  scope has no such file. */
  claudeSettings?: boolean;
  /** `targets` as written (project: local over committed); unset = not restricted (spec §14.1). */
  targets?: Harness[];
  /** The targets whose installed items keep their local edits (spec §6.3, k309): an item with
   *  one is held instead of overwritten. Default `["hermes"]`; `true` is every target, `false`
   *  none. Project scope: local ?? project ?? user value, as `claudeSettings`. */
  keepLocalEdits?: Harness[];
}

export interface LoadedConfig {
  /** The project scope's sources: project < user < local, merged per field (spec §3). */
  sources: Map<string, ResolvedSource>;
  /**
   * User-level throttle for the in-session check, in seconds (default 1800).
   * hooks.ts DEFAULT_INTERVAL=600 is only the fallback used if config loading fails.
   */
  checkInterval: number;
  user: ScopeConfig;
  project?: ScopeConfig;
  /** The user scope's sources: the user config's alone (spec §3, §15.6). Neither the
   *  project's `skilletor.json` nor `skilletor.local.json` changes what a user-scope item
   *  (or a source a user bundle names) is built from. */
  userSources: Map<string, ResolvedSource>;
}

export interface LoadOptions {
  /** Stands in for `~`; the user config is `<home>/.claude/skilletor.json`. */
  home: string;
  /** `CLAUDE_CONFIG_DIR` (k145); default from the env, else `<home>/.claude`: the user config's dir. */
  claudeConfigDir?: string;
  /** Project root; omit to load only the user scope. */
  projectDir?: string;
  /** Source `name` of config file `path` is declared but not checked, and has no backend:
   *  the config `source remove` of an entry load refuses checks for use (k120). Never synced. */
  unchecked?: { path: string; name: string };
}

const ALLOWED_KEYS = new Set(["sources", "install", "vars", "gitignore", "claudeSettings", "checkInterval", "targets", "keepLocalEdits"]);

/** The targets that keep local edits when no config file sets `keepLocalEdits` (k309): Hermes
 *  patches its skills itself (background review, `skill_manage`, `/learn`). */
export const DEFAULT_KEEP_LOCAL_EDITS: readonly Harness[] = ["hermes"];
const SOURCE_KEYS = new Set(["git", "ref", "url", "local", "path"]);

type Json = Record<string, unknown>;

/** Read and parse one config file; a missing file is an empty object. */
function readConfigFile(path: string): Json {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw new ConfigError(`${path}: cannot read config (${(err as Error).message})`);
  }
  let value: unknown;
  try {
    value = parseJson(text);
  } catch (err) {
    throw new ConfigError(`${path}: invalid JSON (${(err as Error).message})`);
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new ConfigError(`${path}: top level must be a JSON object`);
  }
  validateKeys(value as Json, path);
  return value as Json;
}

function validateKeys(obj: Json, path: string): void {
  for (const key of Object.keys(obj)) {
    if (!ALLOWED_KEYS.has(key)) {
      throw new ConfigError(
        `${path}: unknown key "${key}" (allowed: ${[...ALLOWED_KEYS].join(", ")})`,
      );
    }
  }
}

function asObject(value: unknown, path: string, where: string): Json {
  if (value === undefined) return {};
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new ConfigError(`${path}: ${where} must be an object`);
  }
  return value as Json;
}

/** Parse and validate the `sources` object of one file; every backend field gets `origin`.
 *  Source `unchecked` is declared as is, without a backend (LoadOptions.unchecked). */
function parseSources(obj: Json, path: string, origin: Origin, unchecked?: string): Map<string, ResolvedSource> {
  const sources = new Map<string, ResolvedSource>();
  const raw = asObject(obj.sources, path, "sources");
  for (const [name, def] of Object.entries(raw)) {
    if (name === unchecked) {
      sources.set(name, { name, origins: {} });
      continue;
    }
    if (!isSourceName(name)) {
      throw new ConfigError(`${path}: source name ${JSON.stringify(name)} is not valid (${SOURCE_NAME_RULE})`);
    }
    // A backend may come from another file of the merge (k128): `loadConfig` checks that.
    const src: ResolvedSource = Object.assign({ name, origins: {} }, sourceFields(def, `${path}: sources.${name}`, false));
    for (const kind of BACKEND_KINDS) if (src[kind] !== undefined) src.origins[kind] = origin;
    sources.set(name, src);
  }
  return sources;
}

/** One source definition checked field by field, as config load reads it; every error starts
 *  with `at` (`<file>: sources.<name>`). `add` checks what it would write with it before
 *  writing anything (k110), a bundle entry's address is checked with it at parse (k115), so
 *  neither `add` nor the bundle prompt writes a source load refuses. Config load alone passes
 *  `needsBackend` false: there another file may give the backend (k128). */
export function sourceFields(def: unknown, at: string, needsBackend = true): SourceDef {
  if (def === null || typeof def !== "object" || Array.isArray(def)) throw new ConfigError(`${at} must be an object`);
  const d = def as Json;
  for (const key of Object.keys(d)) {
    if (!SOURCE_KEYS.has(key)) {
      throw new ConfigError(`${at}: unknown key "${key}"`);
    }
  }
  const src: SourceDef = {};
  if (d.git !== undefined) src.git = gitField(stringField(d.git, "git", at), "git", at);
  // `"ref": null` is no ref: in a file of the merge it unsets a lower file's (k137, loadConfig).
  if (d.ref !== undefined && d.ref !== null) src.ref = gitField(stringField(d.ref, "ref", at), "ref", at);
  if (d.local !== undefined) src.local = stringField(d.local, "local", at);
  if (d.url !== undefined) {
    if (typeof d.url !== "string" || !d.url.startsWith("https://")) {
      throw new ConfigError(`${at}.url ${JSON.stringify(d.url)} must be an https:// URL`);
    }
    src.url = d.url;
  }
  if (d.path !== undefined) src.path = pathField(d.path, at);
  if (needsBackend && !hasBackend(src)) throw new ConfigError(`${at} needs one of "git", "url" or "local"`);
  return src;
}

function hasBackend(src: SourceDef): boolean {
  return src.git !== undefined || src.url !== undefined || src.local !== undefined;
}

/** A source's `path` as a list: a string is a list of one (spec §3). */
export function pathList(path: string | string[]): string[] {
  return typeof path === "string" ? [path] : path;
}

/** A source's `path` as written (spec §3, k126): a non-empty string or a non-empty array of
 *  them, each relative to the source root and beneath it. What needs no file system is refused
 *  here, as a `ref` git could not take is – a value that is absolute, contains ".." or names
 *  the source root itself – so `add` never writes one (k110); that it exists, is a directory
 *  and no symlink is the scan's to say (spec §4.1). */
function pathField(value: unknown, at: string): string | string[] {
  const where = `${at}.path`;
  const omit = ` (omit "path" for the default layout)`;
  if (typeof value !== "string" && !Array.isArray(value)) {
    throw new ConfigError(`${where} ${JSON.stringify(value)} must be a string or an array of strings`);
  }
  if (value.length === 0) throw new ConfigError(`${where} ${JSON.stringify(value)} must not be empty${omit}`);
  pathList(value as string | string[]).forEach((entry: unknown, i) => {
    const w = `${where}${Array.isArray(value) ? `[${i}]` : ""} ${JSON.stringify(entry)}`;
    if (typeof entry !== "string") throw new ConfigError(`${w} must be a string`);
    if (entry === "") throw new ConfigError(`${w} must not be empty`);
    const segments = innerSegments(entry);
    if (segments === "absolute") throw new ConfigError(`${w} must not be absolute (it is relative to the source root)`);
    if (segments === "dotdot") throw new ConfigError(`${w} must not contain ".."`);
    if (segments === "root") throw new ConfigError(`${w} must not be the source root (name the directories its skills lie in)`);
  });
  return value as string | string[];
}

/** A source field as written: present means a non-empty string (k88). Anything else would
 *  read as absent – a ref's pin lost, a `git` beside a `url` passed over – without a word; an
 *  empty ref reads as unpinned to the cache dir but as a ref named "" to fetch and check, and
 *  an empty `local` is the process cwd, a directory author mode would take. */
function stringField(value: unknown, key: string, at: string): string {
  const where = `${at}.${key} ${JSON.stringify(value)}`;
  if (typeof value !== "string") throw new ConfigError(`${where} must be a string`);
  if (value === "") throw new ConfigError(`${where} must not be empty${key === "ref" ? ` (omit "ref" for the remote's HEAD)` : ""}`);
  return value;
}

/** What `git check-ref-format` forbids character by character: whitespace and control
 *  characters, and what makes a name refspec or revision syntax (`a:b`, `^a`, `a*`, `a~1`,
 *  `a..b`, `a@{1}`). The structural rules (`.lock`, slashes, dots) are left to git. */
const NOT_IN_REF = /[\x00-\x20\x7f~^:?*[\\]|\.\.|@\{/;

/** A `git` or `ref` value as written; refused when git could read it as an option, or – a
 *  ref – when it cannot be a ref name (k85). Trust binds no ref (spec §4.3), so a project's
 *  ref must never be able to reach git as anything but a ref. */
function gitField(value: string, key: "git" | "ref", at: string): string {
  const where = `${at}.${key} ${JSON.stringify(value)}`;
  if (value.startsWith("-")) throw new ConfigError(`${where} must not start with "-" (git would read it as an option)`);
  if (key === "ref" && NOT_IN_REF.test(value)) {
    throw new ConfigError(`${where} is not a git ref name (no whitespace, control characters, ~ ^ : ? * [ \\, ".." or "@{")`);
  }
  return value;
}

/** Merge `incoming` source fields over `base`, field by field: each backend field keeps
 *  the origin of the file it came from (spec §3); `ref` and `path` are replaced whole, and
 *  `unsetRef` – the file wrote `"ref": null` (k137) – drops the ref `base` had. */
function mergeSource(base: ResolvedSource | undefined, incoming: ResolvedSource, unsetRef = false): ResolvedSource {
  const merged: ResolvedSource = { ...(base ?? incoming), origins: { ...base?.origins } };
  if (incoming.ref !== undefined) merged.ref = incoming.ref;
  else if (unsetRef) delete merged.ref;
  if (incoming.path !== undefined) merged.path = incoming.path; // the whole value, never concatenated
  for (const kind of BACKEND_KINDS) {
    if (incoming[kind] === undefined) continue;
    merged[kind] = incoming[kind];
    merged.origins[kind] = incoming.origins[kind];
  }
  return merged;
}

interface ParsedInstall {
  install: InstallItem[];
  wildcards: WildcardItem[];
  bundles: BundleItem[];
}

/** The `install` key that lists bundles rather than items of one type. */
const BUNDLES_KEY = "bundles";

/** Parse one file's `install` into items and wildcards, given which sources are legal to reference. */
function parseInstall(
  obj: Json,
  path: string,
  scope: "user" | "project",
  known: Map<string, ResolvedSource>,
  overrides: Set<string> = new Set(),
): ParsedInstall {
  const install = asObject(obj.install, path, "install");
  for (const key of Object.keys(install)) {
    if (!Object.hasOwn(INSTALL_KEYS, key) && key !== BUNDLES_KEY) {
      throw new ConfigError(`${path}: install.${key} is not a valid type (skills, agents, rules, bundles)`);
    }
  }
  const items: InstallItem[] = [];
  const wildcards: WildcardItem[] = [];
  const seen = new Map<string, string>(); // "type/name" (or "type/*@source") -> raw declaration
  for (const [key, type] of Object.entries(INSTALL_KEYS)) {
    const list = install[key];
    if (list === undefined) continue;
    if (!Array.isArray(list)) throw new ConfigError(`${path}: install.${key} must be an array`);
    list.forEach((value, i) => {
      const where = `install.${key}[${i}]`;
      if (typeof value !== "string" && !isEntryObject(value)) {
        throw new ConfigError(`${path}: ${where} must be a string or an object`);
      }
      const item = typeof value === "string"
        ? parseEntry(value, type, path, where)
        : parseIntoEntry(value as Json, type, path, where, scope);
      const entry = item.raw;
      if (overrides.has(item.source)) throw new ConfigError(overrideUse(path, entry, item.source));
      if (!known.has(item.source)) {
        throw new ConfigError(
          `${path}: ${scope} install "${entry}" references unknown source "${item.source}"`,
        );
      }
      const targetKey = seenKey(item);
      const prev = seen.get(targetKey);
      if (prev !== undefined) {
        throw new ConfigError(
          `${path}: duplicate ${item.type} target "${item.name}" declared as ${prev} and ${entry}`,
        );
      }
      seen.set(targetKey, entry);
      if (item.name.includes(WILDCARD)) {
        wildcards.push({ type: item.type, source: item.source, pattern: item.name, raw: entry });
      } else {
        items.push(item);
      }
    });
  }
  return { install: items, wildcards, bundles: parseBundles(install[BUNDLES_KEY], path, scope, known, overrides) };
}

/** A user install naming a user entry without a backend (k128). */
function overrideUse(path: string, entry: string, source: string): string {
  return `${path}: user install "${entry}" references source "${source}", which has no "git", "url" or "local" ` +
    `in this file (user-scope items are built from the user config's sources alone)`;
}

/** Parse `install.bundles`: `[bundle:]name@source`, no patterns (spec §3, §15). */
function parseBundles(
  list: unknown, path: string, scope: "user" | "project", known: Map<string, ResolvedSource>, overrides: Set<string>,
): BundleItem[] {
  if (list === undefined) return [];
  if (!Array.isArray(list)) throw new ConfigError(`${path}: install.${BUNDLES_KEY} must be an array`);
  const out: BundleItem[] = [];
  list.forEach((entry, i) => {
    const where = `install.${BUNDLES_KEY}[${i}]`;
    if (typeof entry !== "string") throw new ConfigError(`${path}: ${where} must be a string`);
    const b = parseBundleEntry(entry, path, where);
    if (overrides.has(b.source)) throw new ConfigError(overrideUse(path, entry, b.source));
    if (!known.has(b.source)) {
      throw new ConfigError(`${path}: ${scope} install "${entry}" references unknown source "${b.source}"`);
    }
    out.push(b);
  });
  return dedupeBundles(out, [], path);
}

/** Parse `[bundle:]name@source`. */
function parseBundleEntry(entry: string, path: string, where: string): BundleItem {
  const at = entry.lastIndexOf("@");
  if (at <= 0 || at === entry.length - 1) {
    throw new ConfigError(`${path}: ${where} "${entry}" must be name@source`);
  }
  let name = entry.slice(0, at);
  const colon = name.indexOf(":");
  if (colon !== -1) {
    const prefix = name.slice(0, colon);
    if (prefix !== "bundle") {
      throw new ConfigError(`${path}: ${where} "${entry}" declares type "${prefix}" but is under bundles`);
    }
    name = name.slice(colon + 1);
  }
  if (name.length === 0) throw new ConfigError(`${path}: ${where} "${entry}" has an empty name`);
  if (name.includes(WILDCARD)) {
    throw new ConfigError(`${path}: ${where} "${entry}": patterns over bundle names are not supported`);
  }
  return { name, source: entry.slice(at + 1), raw: entry };
}

/** Concatenate two bundle lists, rejecting the same bundle twice in one scope. */
function dedupeBundles(a: BundleItem[], b: BundleItem[], path: string): BundleItem[] {
  const seen = new Map<string, string>();
  for (const x of [...a, ...b]) {
    const prev = seen.get(`${x.name}@${x.source}`);
    if (prev !== undefined) {
      throw new ConfigError(`${path}: duplicate bundle "${x.name}@${x.source}" declared as ${prev} and ${x.raw}`);
    }
    seen.set(`${x.name}@${x.source}`, x.raw);
  }
  return [...a, ...b];
}

/** Duplicate key: a name per type, ignoring case (k135), or a wildcard pattern per type and source. */
function seenKey(item: { type: ItemType; name: string; source: string }): string {
  return item.name.includes(WILDCARD) ? `${item.type}/${item.name}@${item.source}` : `${item.type}/${nameKey(item.name)}`;
}

/** A JSON object, as an install entry may be one (k286). */
function isEntryObject(value: unknown): boolean {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** The one destination an install entry may name besides the harness roots (k286). */
const INTO_VALUES = ["plugin"] as const;

/**
 * Parse an object install entry, `{ "skill": "name@source", "into": "plugin" }` (k286): the
 * skill installs into the project's plugin skills directory. Skills only, project scope only,
 * one explicit name (no pattern); the key naming the entry is the list's type.
 */
function parseIntoEntry(obj: Json, type: ItemType, path: string, where: string, scope: "user" | "project"): InstallItem {
  for (const key of Object.keys(obj)) {
    if (key !== type && key !== "into") {
      throw new ConfigError(`${path}: ${where} has unknown key "${key}" (allowed: ${type}, into)`);
    }
  }
  if (type !== "skill") {
    throw new ConfigError(`${path}: ${where}: an object entry installs a skill into the plugin; ${type}s install into their harness roots only`);
  }
  const value = obj[type];
  if (typeof value !== "string") throw new ConfigError(`${path}: ${where}.${type} must be a string name@source`);
  if (!(INTO_VALUES as readonly unknown[]).includes(obj.into)) {
    throw new ConfigError(`${path}: ${where}.into ${JSON.stringify(obj.into)} must be ${INTO_VALUES.map((v) => `"${v}"`).join(" or ")}`);
  }
  if (scope !== "project") {
    throw new ConfigError(`${path}: ${where}: "into": "plugin" is project scope only (the plugin's skills directory lies in the project)`);
  }
  const item = parseEntry(value, type, path, `${where}.${type}`);
  if (item.name.includes(WILDCARD)) {
    throw new ConfigError(`${path}: ${where}.${type} "${value}": "into": "plugin" takes one name, no pattern`);
  }
  return { ...item, into: "plugin" };
}

/** The plugin manifest an install `"into": "plugin"` reads (k286), relative to the project root. */
export const PLUGIN_MANIFEST = ".claude-plugin/plugin.json";

/**
 * The root an install `"into": "plugin"` lands under (k286): the parent of the plugin's skills
 * directory – the manifest's `skills` path, default `skills` – so a skill's files land in
 * `<root>/skills/<name>/` as under every other root. Throws a ConfigError when the project has
 * no plugin manifest, or one whose `skills` is no single relative path inside the project
 * ending in a directory named `skills`.
 */
export function pluginItemsRoot(projectDir: string): string {
  const file = join(projectDir, PLUGIN_MANIFEST);
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (err) {
    const why = (err as NodeJS.ErrnoException).code === "ENOENT" ? "not found" : `cannot read (${(err as Error).message})`;
    throw new ConfigError(`${file}: ${why}; an install with "into": "plugin" needs the project's plugin manifest`);
  }
  let manifest: unknown;
  try {
    manifest = parseJson(text);
  } catch (err) {
    throw new ConfigError(`${file}: invalid JSON (${(err as Error).message})`);
  }
  if (!isEntryObject(manifest)) throw new ConfigError(`${file}: top level must be a JSON object`);
  const skills = (manifest as Json).skills ?? "skills";
  const at = `${file}: "skills" ${JSON.stringify(skills)}`;
  if (typeof skills !== "string") throw new ConfigError(`${at} must be one path for an install with "into": "plugin"`);
  const segments = innerSegments(skills);
  if (!Array.isArray(segments)) throw new ConfigError(`${at} must be a directory inside the project`);
  if (segments.at(-1) !== "skills") {
    throw new ConfigError(`${at}: an install with "into": "plugin" needs a skills directory named "skills"`);
  }
  return resolvePath(projectDir, ...segments.slice(0, -1));
}

/** Parse `[type:]name@source`. The array's type wins; an explicit prefix must match it. */
function parseEntry(entry: string, type: ItemType, path: string, where: string): InstallItem {
  const at = entry.lastIndexOf("@");
  if (at <= 0 || at === entry.length - 1) {
    throw new ConfigError(`${path}: ${where} "${entry}" must be name@source`);
  }
  const source = entry.slice(at + 1);
  let name = entry.slice(0, at);
  const colon = name.indexOf(":");
  if (colon !== -1) {
    const prefix = name.slice(0, colon);
    if (prefix !== type) {
      throw new ConfigError(
        `${path}: ${where} "${entry}" declares type "${prefix}" but is under ${type}s`,
      );
    }
    name = name.slice(colon + 1);
  }
  if (name.length === 0) throw new ConfigError(`${path}: ${where} "${entry}" has an empty name`);
  return { type, name, source, target: `${type}s/${name}`, raw: entry };
}

function mergeVars(...objs: (Json | undefined)[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const o of objs) if (o) Object.assign(out, o);
  return out;
}

export function loadConfig(opts: LoadOptions): LoadedConfig {
  const userPath = join(claudeConfigDirOf(opts.home, opts.claudeConfigDir), "skilletor.json");
  const user = readConfigFile(userPath);
  const hasProject = opts.projectDir !== undefined;
  const projectPath = hasProject ? join(opts.projectDir!, ".claude", "skilletor.json") : "";
  const localPath = hasProject ? join(opts.projectDir!, ".claude", "skilletor.local.json") : "";
  const project = hasProject ? readConfigFile(projectPath) : {};
  const local = hasProject ? readConfigFile(localPath) : {};
  for (const [obj, p] of [[project, projectPath], [local, localPath]] as const) {
    if (p && "checkInterval" in obj) {
      throw new ConfigError(`${p}: "checkInterval" is user-only`);
    }
  }

  // The user scope reads the user config's sources alone; the project scope the merged
  // map: project (base) < user < local, per field (spec §3).
  const skip = (p: string) => (opts.unchecked?.path === p ? opts.unchecked.name : undefined);
  const userSources = parseSources(user, userPath, "user", skip(userPath));
  const projectSources = hasProject ? parseSources(project, projectPath, "project", skip(projectPath)) : new Map<string, ResolvedSource>();
  const localSources = hasProject ? parseSources(local, localPath, "user", skip(localPath)) : new Map<string, ResolvedSource>();

  // `"ref": null` in a file unsets the ref of the files below it (k137).
  const nullRef = (obj: Json, name: string) => (obj.sources as Record<string, Json | undefined> | undefined)?.[name]?.ref === null;
  const sources = new Map<string, ResolvedSource>();
  for (const [name, s] of projectSources) sources.set(name, mergeSource(undefined, s));
  for (const [name, s] of userSources) sources.set(name, mergeSource(sources.get(name), s, nullRef(user, name)));
  for (const [name, s] of localSources) sources.set(name, mergeSource(sources.get(name), s, nullRef(local, name)));
  // An entry without a backend only changes `ref` or `path` of a source another file of the
  // merge defines (k128); a source no file gives one is refused, naming each file declaring it.
  for (const [name, s] of sources) {
    if (hasBackend(s)) continue;
    const files = ([[projectSources, projectPath], [userSources, userPath], [localSources, localPath]] as const)
      .filter(([m]) => m.has(name)).map(([, p]) => p);
    if (opts.unchecked?.name === name && files.includes(opts.unchecked.path)) continue; // never synced
    throw new ConfigError(`${files.join(" and ")}: sources.${name} needs one of "git", "url" or "local"; ` +
      `${files.length === 1 ? "no other config file gives one" : "none of these files gives one"} ` +
      `(an entry without one only changes "ref" or "path" of a source another file defines)`);
  }
  // The user scope reads the user config alone, so an entry there without a backend is no
  // source of its own; a user install naming it says so (parseInstall).
  const overrides = new Set<string>();
  for (const [name, s] of userSources) {
    if (hasBackend(s) || skip(userPath) === name) continue;
    overrides.add(name);
    userSources.delete(name);
  }

  // Default 30 min. 0 (or negative) disables the in-session check; SessionStart still syncs.
  const checkInterval = numberOr(user.checkInterval, 1800, userPath, "checkInterval");

  const userInstall = parseInstall(user, userPath, "user", userSources, overrides);
  const userScope: ScopeConfig = {
    scope: "user",
    install: userInstall.install,
    wildcards: userInstall.wildcards,
    bundles: userInstall.bundles,
    vars: mergeVars(asObject(user.vars, userPath, "vars")),
    gitignore: boolOr(user.gitignore, true, userPath, "gitignore"),
    claudeSettings: boolOr(user.claudeSettings, true, userPath, "claudeSettings"),
    keepLocalEdits: keepLocalEditsOf(user.keepLocalEdits, userPath) ?? [...DEFAULT_KEEP_LOCAL_EDITS],
  };
  const userTargets = targetsOf(user.targets, userPath);
  if (userTargets) userScope.targets = userTargets;

  let projectScope: ScopeConfig | undefined;
  if (hasProject) {
    // Project install can be declared in the project file and the local file.
    const projectInstall = parseInstall(project, projectPath, "project", sources);
    const localInstall = parseInstall(local, localPath, "project", sources);
    projectScope = {
      scope: "project",
      install: dedupeAcross(projectInstall.install, localInstall.install, projectPath),
      wildcards: dedupeWildcards(projectInstall.wildcards, localInstall.wildcards, projectPath),
      bundles: dedupeBundles(projectInstall.bundles, localInstall.bundles, projectPath),
      vars: mergeVars(
        asObject(user.vars, userPath, "vars"),
        asObject(project.vars, projectPath, "vars"),
        asObject(local.vars, localPath, "vars"),
      ),
      gitignore: boolOr(local.gitignore ?? project.gitignore, true, projectPath, "gitignore"),
      // The last file that sets it: local, the committed project file, the user's (spec §6.8).
      claudeSettings: boolOr(local.claudeSettings, boolOr(project.claudeSettings, userScope.claudeSettings!, projectPath, "claudeSettings"),
        localPath, "claudeSettings"),
      // The last file that sets it, as `claudeSettings` (k309).
      keepLocalEdits: keepLocalEditsOf(local.keepLocalEdits, localPath) ?? keepLocalEditsOf(project.keepLocalEdits, projectPath) ??
        userScope.keepLocalEdits,
    };
    // An install into the plugin needs its manifest: without one the config is refused (k286).
    if (projectScope.install.some((i) => i.into)) pluginItemsRoot(opts.projectDir!);
    const projectTargets = targetsOf(project.targets, projectPath);
    const localTargets = targetsOf(local.targets, localPath);
    if (localTargets ?? projectTargets) projectScope.targets = localTargets ?? projectTargets;
  }

  return { sources, checkInterval, user: userScope, project: projectScope, userSources };
}

/** Concatenate two install lists, rejecting duplicate targets across them. */
function dedupeAcross(a: InstallItem[], b: InstallItem[], path: string): InstallItem[] {
  const seen = new Map<string, string>();
  const out: InstallItem[] = [];
  for (const item of [...a, ...b]) {
    const key = seenKey(item);
    const prev = seen.get(key);
    if (prev !== undefined) {
      throw new ConfigError(
        `${path}: duplicate ${item.type} target "${item.name}" declared as ${prev} and ${item.raw}`,
      );
    }
    seen.set(key, item.raw);
    out.push(item);
  }
  return out;
}

/** Concatenate two wildcard lists, rejecting the same type+pattern+source twice. */
function dedupeWildcards(a: WildcardItem[], b: WildcardItem[], path: string): WildcardItem[] {
  const seen = new Map<string, string>();
  const out: WildcardItem[] = [];
  for (const w of [...a, ...b]) {
    const key = seenKey({ type: w.type, name: w.pattern, source: w.source });
    const prev = seen.get(key);
    if (prev !== undefined) {
      throw new ConfigError(`${path}: duplicate ${w.type} wildcard for "${w.source}" declared as ${prev} and ${w.raw}`);
    }
    seen.set(key, w.raw);
    out.push(w);
  }
  return out;
}

/** Validate a `targets` value: a non-empty array of known harnesses, no duplicates. */
function targetsOf(value: unknown, path: string): Harness[] | undefined {
  if (value === undefined) return undefined;
  const allowed = HARNESSES.join(", ");
  if (!Array.isArray(value) || value.length === 0) {
    throw new ConfigError(`${path}: "targets" must be a non-empty array (of ${allowed})`);
  }
  const out: Harness[] = [];
  for (const v of value) {
    if (typeof v !== "string" || !(HARNESSES as readonly string[]).includes(v)) {
      throw new ConfigError(`${path}: "targets" has unknown harness ${JSON.stringify(v)} (allowed: ${allowed})`);
    }
    if (out.includes(v as Harness)) throw new ConfigError(`${path}: "targets" lists "${v}" twice`);
    out.push(v as Harness);
  }
  return out;
}

/** Validate a `keepLocalEdits` value (k309): `true` (every target), `false` (none) or an array
 *  of known harnesses, no duplicates; unset is undefined. */
function keepLocalEditsOf(value: unknown, path: string): Harness[] | undefined {
  if (value === undefined) return undefined;
  if (value === true) return [...HARNESSES];
  if (value === false) return [];
  const allowed = HARNESSES.join(", ");
  if (!Array.isArray(value)) throw new ConfigError(`${path}: "keepLocalEdits" must be true, false or an array of targets (${allowed})`);
  const out: Harness[] = [];
  for (const v of value) {
    if (typeof v !== "string" || !(HARNESSES as readonly string[]).includes(v)) {
      throw new ConfigError(`${path}: "keepLocalEdits" has unknown harness ${JSON.stringify(v)} (allowed: ${allowed})`);
    }
    if (out.includes(v as Harness)) throw new ConfigError(`${path}: "keepLocalEdits" lists "${v}" twice`);
    out.push(v as Harness);
  }
  return out;
}

function numberOr(value: unknown, fallback: number, path: string, key: string): number {
  if (value === undefined) return fallback;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new ConfigError(`${path}: "${key}" must be a number`);
  }
  return value;
}

function boolOr(value: unknown, fallback: boolean, path: string, key: string): boolean {
  if (value === undefined) return fallback;
  if (typeof value !== "boolean") throw new ConfigError(`${path}: "${key}" must be a boolean`);
  return value;
}

// ---- edit operations (spec §7) ----------------------------------------------
//
// These mutate a single config file, creating it if needed and writing 2-space
// JSON with a trailing newline (diff-friendly). They preserve existing key order.

export interface SourceDef {
  git?: string;
  ref?: string;
  url?: string;
  local?: string;
  path?: string | string[];
}

type RawConfig = Record<string, unknown>;

function loadRaw(path: string): RawConfig {
  if (!existsSync(path)) return {};
  try {
    const value = parseJson(readFileSync(path, "utf8"));
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("top level must be an object");
    }
    return value as RawConfig;
  } catch (err) {
    throw new ConfigError(`${path}: invalid JSON (${(err as Error).message})`);
  }
}

function saveRaw(path: string, cfg: RawConfig): void {
  atomicWrite(path, JSON.stringify(cfg, null, 2) + "\n");
}

/** Source `name` as one config file writes it (not validated); undefined when it has none. A
 *  `sources` that is no object is load's own ConfigError (k214), so no edit reads or writes one. */
export function sourceEntry(path: string, name: string): unknown {
  const sources = asObject(loadRaw(path).sources, path, "sources");
  return Object.hasOwn(sources, name) ? sources[name] : undefined;
}

export function addSource(path: string, name: string, def: SourceDef): void {
  const cfg = loadRaw(path);
  const sources = (cfg.sources as Record<string, unknown>) ?? {};
  sources[name] = def;
  cfg.sources = sources;
  saveRaw(path, cfg);
}

export function removeSource(path: string, name: string): void {
  const cfg = loadRaw(path);
  const sources = cfg.sources as Record<string, unknown> | undefined;
  if (sources && name in sources) {
    delete sources[name];
    if (Object.keys(sources).length === 0) delete cfg.sources;
    saveRaw(path, cfg);
  }
}

const INSTALL_KEY: Record<ItemType, string> = { skill: "skills", agent: "agents", rule: "rules" };

/** The `name@source` an install entry of `type`'s list declares: the string as written, or
 *  an object entry's (k286) `type` value; undefined for anything else. */
function entryText(e: unknown, type: ItemType): string | undefined {
  if (typeof e === "string") return e;
  const value = isEntryObject(e) ? (e as Json)[type] : undefined;
  return typeof value === "string" ? value : undefined;
}

export function addInstallEntry(path: string, type: ItemType, entry: string): void {
  const cfg = loadRaw(path);
  const install = (cfg.install as Record<string, unknown>) ?? {};
  const key = INSTALL_KEY[type];
  const list = Array.isArray(install[key]) ? (install[key] as unknown[]) : [];
  if (!list.some((e) => entryText(e, type) === entry)) list.push(entry);
  install[key] = list;
  cfg.install = install;
  saveRaw(path, cfg);
}

/** Does raw install entry `e` (`[type:]name@source`) declare `name` (from `source`, if given)?
 *  A name matches ignoring case, as it is one name (k135, k136); a wildcard pattern is the
 *  entry as written, as its duplicate key is (`seenKey`). */
function entryMatches(e: string, name: string, source?: string): boolean {
  const at = e.lastIndexOf("@");
  const eName = (at > 0 ? e.slice(0, at) : e).replace(/^[a-z]+:/, "");
  const eSource = at > 0 ? e.slice(at + 1) : undefined;
  const same = name.includes(WILDCARD) || eName.includes(WILDCARD) ? eName === name : nameKey(eName) === nameKey(name);
  return same && (source === undefined || eSource === source);
}

/**
 * Install entries in one config file matching a name (optionally scoped to a
 * source and to one type's list), without changing anything. `entry` is raw.
 */
export function findInstallEntries(
  path: string, name: string, source?: string, type?: ItemType,
): { type: ItemType; entry: string }[] {
  const install = loadRaw(path).install as Record<string, unknown> | undefined;
  if (!install) return [];
  const out: { type: ItemType; entry: string }[] = [];
  for (const t of type ? [type] : ITEM_TYPES) {
    const list = install[INSTALL_KEY[t]];
    if (!Array.isArray(list)) continue;
    for (const e of list as unknown[]) {
      const text = entryText(e, t);
      if (text !== undefined && entryMatches(text, name, source)) out.push({ type: t, entry: text });
    }
  }
  return out;
}

/** Remove install entries matching a name (optionally scoped to a source and to one type's list). */
export function removeInstallEntries(path: string, name: string, source?: string, type?: ItemType): number {
  const cfg = loadRaw(path);
  const install = cfg.install as Record<string, unknown> | undefined;
  if (!install) return 0;
  let removed = 0;
  for (const t of type ? [type] : ITEM_TYPES) {
    const key = INSTALL_KEY[t];
    const list = install[key];
    if (!Array.isArray(list)) continue;
    const kept = (list as unknown[]).filter((e) => {
      const text = entryText(e, t);
      const match = text !== undefined && entryMatches(text, name, source);
      if (match) removed++;
      return !match;
    });
    if (kept.length) install[key] = kept;
    else delete install[key];
  }
  if (Object.keys(install).length === 0) delete cfg.install;
  if (removed) saveRaw(path, cfg);
  return removed;
}

/** Install entries in one config file whose name is a pattern (contains `*`), per type. */
export function findWildcardEntries(
  path: string, source: string, type?: ItemType,
): { type: ItemType; entry: string; pattern: string }[] {
  const install = loadRaw(path).install as Record<string, unknown> | undefined;
  if (!install) return [];
  const out: { type: ItemType; entry: string; pattern: string }[] = [];
  for (const t of type ? [type] : ITEM_TYPES) {
    const list = install[INSTALL_KEY[t]];
    if (!Array.isArray(list)) continue;
    for (const e of list as unknown[]) {
      if (typeof e !== "string") continue;
      const at = e.lastIndexOf("@");
      if (at <= 0 || e.slice(at + 1) !== source) continue;
      const pattern = e.slice(0, at).replace(/^[a-z]+:/, "");
      if (pattern.includes(WILDCARD)) out.push({ type: t, entry: e, pattern });
    }
  }
  return out;
}

/** Split a raw bundle entry `[bundle:]name@source`. */
function bundleParts(e: string): { name: string; source: string } | undefined {
  const at = e.lastIndexOf("@");
  if (at <= 0) return undefined;
  return { name: e.slice(0, at).replace(/^bundle:/, ""), source: e.slice(at + 1) };
}

/** `install.bundles` of one config file as raw entries with their parts. */
export function bundleEntries(path: string): { name: string; source: string; entry: string }[] {
  const list = (loadRaw(path).install as Record<string, unknown> | undefined)?.[BUNDLES_KEY];
  if (!Array.isArray(list)) return [];
  return (list as unknown[]).flatMap((e) => {
    const p = typeof e === "string" ? bundleParts(e) : undefined;
    return p ? [{ ...p, entry: e as string }] : [];
  });
}

export function addBundleEntry(path: string, entry: string): void {
  const cfg = loadRaw(path);
  const install = (cfg.install as Record<string, unknown>) ?? {};
  const list = Array.isArray(install[BUNDLES_KEY]) ? (install[BUNDLES_KEY] as string[]) : [];
  const p = bundleParts(entry)!;
  if (!list.some((e) => { const q = bundleParts(e); return q?.name === p.name && q.source === p.source; })) list.push(entry);
  install[BUNDLES_KEY] = list;
  cfg.install = install;
  saveRaw(path, cfg);
}

/** Remove `install.bundles` entries naming `name@source`; returns how many. */
export function removeBundleEntries(path: string, name: string, source: string): number {
  const cfg = loadRaw(path);
  const install = cfg.install as Record<string, unknown> | undefined;
  const list = install?.[BUNDLES_KEY];
  if (!install || !Array.isArray(list)) return 0;
  const kept = (list as unknown[]).filter((e) => {
    const p = typeof e === "string" ? bundleParts(e) : undefined;
    return !(p && p.name === name && p.source === source);
  });
  const removed = list.length - kept.length;
  if (!removed) return 0;
  if (kept.length) install[BUNDLES_KEY] = kept;
  else delete install[BUNDLES_KEY];
  if (Object.keys(install).length === 0) delete cfg.install;
  saveRaw(path, cfg);
  return removed;
}
