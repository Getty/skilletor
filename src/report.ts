// Turn a sync result into text (human), JSON, and hook output (spec §8).
//
// Per-item activation hints come from the spike (design §12): a new skill is active
// immediately, an updated one from the next session (k304); agents and rules need
// /reload-plugins or a restart. Codex items
// (lock key `codex:…`, spec §14.4) carry their own, unmeasured-so-conservative hint,
// Hermes items (`hermes:…`, spec §16.2) theirs.
import type { BackendKind, Harness, ItemType } from "./config.ts";
import { isPluginKey, parseLockKey } from "./targets.ts";
import { skillsWarning, type SkillsMissing } from "./agent-skills.ts";

export const ACTIVATION: Record<ItemType, string> = {
  skill: "active now",
  agent: "active after /reload-plugins or restart",
  rule: "active after /reload-plugins or restart",
};

/** Claude Code, an updated skill: a real session (k303) served the old body for the rest of
 *  the session after the hook rewrote it, so the report promises the next session (k304). */
export const UPDATED_SKILL_ACTIVATION = "active from the next session";

/** Codex: every item type, unmeasured, so conservatively the next session (spec §14.4). */
export const CODEX_ACTIVATION = "active from the next Codex session";

/** Hermes: its skill index is built before a session-start sync runs (spec §16.2). */
export const HERMES_ACTIVATION = "active from the next Hermes session";

/** The hint of every item of a harness other than Claude Code. */
const HARNESS_ACTIVATION: Partial<Record<Harness, string>> = { codex: CODEX_ACTIVATION, hermes: HERMES_ACTIVATION };

/** A skill in the project's plugin skills directory (k286): a file of the repository, which
 *  reaches a harness only as part of the plugin. */
export const PLUGIN_ACTIVATION = "a file of the plugin: commit it";

/** An adopted item (plugin k286, kept k310): the files were there already, the lock owns them now. */
export const ADOPTED = "adopted: already on disk as rendered";

function activationOf(it: ItemChange, updated: boolean): string {
  if (isPluginKey(it.key)) return PLUGIN_ACTIVATION;
  const harness = parseLockKey(it.key).harness;
  return (harness && HARNESS_ACTIVATION[harness]) ??
    (updated && it.type === "skill" ? UPDATED_SKILL_ACTIVATION : ACTIVATION[it.type]);
}

export interface ItemChange {
  key: string;
  type: ItemType;
  name: string;
  source: string;
}

/** A source whose backend is not trusted (spec §4.3): `kind` and `url` (its address; a
 *  `local` path for a local backend) name the backend that would be used. */
export interface TrustRequest {
  name: string;
  kind: BackendKind;
  url: string;
}

/** What a display line never carries raw: control characters but tab (C0, DEL, C1), the Unicode
 *  bidi controls, the line and paragraph separators, and the invisible zero-width space, word
 *  joiner and BOM – whatever moves the cursor, recolors, reorders or hides text. ZWJ and ZWNJ
 *  stay: emoji sequences and scripts need them. And a lone UTF-16 surrogate (`\p{Cs}`; with the
 *  `u` flag a valid pair is one code point, not `Cs`): the SDK's Codex codec refuses a string
 *  holding one, which would drop the whole hook answer (k294). */
const UNSAFE = /(?!\t)[\p{Cc}\p{Bidi_Control}\p{Cs}\u200B\u2028\u2029\u2060\uFEFF]/gu;

/**
 * One display line safe for a terminal and the model's context (spec §8): each UNSAFE character
 * escaped the JSON way – a C0 control as JSON.stringify writes it (`\n`, `\u001b`), any other as
 * `\uXXXX` – the rest unchanged. For every string a config, a source or git put into a report;
 * a newline in it shows as `\n`, so a line stays one line.
 */
export function displaySafe(line: string): string {
  return line.replace(UNSAFE, (c) =>
    c < " " ? JSON.stringify(c).slice(1, -1) : `\\u${c.codePointAt(0)!.toString(16).padStart(4, "0")}`);
}

/** How a backend is named in trust requests and `skilletor trust`: `local /path`, `git https://…`. */
export function backendLabel(b: { kind: BackendKind; url: string }): string {
  return `${b.kind} ${b.url}`;
}

export interface ScopeReport {
  scope: "user" | "project";
  added: ItemChange[];
  updated: ItemChange[];
  removed: ItemChange[];
  unchanged: ItemChange[];
  /** Plugin items (k286), and items of a `keepLocalEdits` target (k310), whose files were already
   *  on disk equal to the render and went into the lock without `--force`, nothing written – a
   *  fresh checkout's committed copy, a file the user put there (spec §6.3). Not
   *  in `unchanged`; shown in the text report, never by the hooks. Absent when empty. */
  adopted?: ItemChange[];
  /** Declared items that render empty (spec §5): not applicable, not an error.
   *  An item also in `removed` had an installed copy deleted this run. */
  skipped: ItemChange[];
  /** `replace`: an agent's or rule's plain path, or a link in the way (spec §6.3); `--force`
   *  deletes it. `notFile`: a directory (or other non-file) where a file goes; `--force`
   *  does not resolve it. `conflictHint` words each. */
  conflicts: ReportConflict[];
  overwritten: { path: string }[];
  warnings: string[];
  trustRequests: TrustRequest[];
  /** Installed agents whose declared skills do not resolve (spec §6.7); each also has
   *  its line in `warnings`. Absent when empty. */
  skillsMissing?: SkillsMissing[];
  /** `.gitignore` files – and the project's `.worktreeinclude` – whose skilletor block this
   *  sync created or changed, to be committed (spec §6.4): `.claude/.gitignore`,
   *  `~/.claude/.gitignore`, `.worktreeinclude`. Absent when empty. */
  gitignoreUpdated?: string[];
  /** The project's `.claude/settings.json`, when this sync added to it (spec §6.8), to be
   *  committed: the `enabledPlugins` keys and the marketplaces it added. Absent otherwise. */
  settingsUpdated?: SettingsUpdate;
  /** What the sync could not add to that file, or why it left it alone (spec §6.8); each also
   *  has its line in `warnings`. Absent when empty. */
  settingsSkipped?: string[];
  /** Items of a target in `keepLocalEdits` whose files differ from the lock (spec §6.3, k309):
   *  nothing of them written or deleted, their lock entries as they were. Each is also in
   *  `unchanged` unless the sync would have removed it. Absent when empty. */
  held?: HeldItem[];
}

/** An item held for its local edits (k309). */
export interface HeldItem extends ItemChange {
  /** The harness whose copy it is. */
  target: Harness;
  /** What differs from the lock, paths as the report shows them (Claude paths relative to `.claude`). */
  paths: { path: string; change: "modified" | "deleted" | "added" }[];
  /** The render differs from the lock entry: the source (or what renders it) moved since. */
  sourceMoved: boolean;
  /** The sync would have removed it: no longer declared, or now rendering empty. */
  removal?: "undeclared" | "renders-empty";
  /** Every file of its lock entry is gone (k310), e.g. a skill Hermes' curator archived:
   *  `sync --force` installs it anew. */
  missing?: true;
  /** First seen, or its render moved since it was last reported (spec §8): the hooks tell the
   *  model about it; without it they stay quiet about the item. */
  announce?: true;
}

export interface SettingsUpdate {
  path: string;
  enabled: string[];
  declared: string[];
}

export interface ReportConflict {
  path: string;
  replace?: true;
  notFile?: true;
}

/** What a conflict is and what resolves it, the text after its path (spec §6.3):
 *  `skills/foo/SKILL.md already exists (use --force to overwrite it with the render)`. */
export function conflictHint(c: { replace?: true; notFile?: true }): string {
  if (c.notFile) return "is not a file (move or remove it yourself; --force leaves it)";
  return `already exists (use --force to ${c.replace ? "replace it" : "overwrite it with the render"})`;
}

export interface SyncReport {
  scopes: ScopeReport[];
  /** Once per run, not per scope (the untrusted Codex hook, spec §14.8). Shown by
   *  `reportText`, never by the hooks (a hook that runs is trusted). Absent when empty. */
  warnings?: string[];
  /** Informational, once per run: what an active harness got no copy of (spec §16.3).
   *  Shown by `reportText`, never by the hooks. Absent when empty. */
  notes?: string[];
  /** Config error: nothing was touched. */
  error?: string;
}

export function emptyScopeReport(scope: "user" | "project"): ScopeReport {
  return {
    scope, added: [], updated: [], removed: [], unchanged: [], skipped: [], conflicts: [], overwritten: [], warnings: [],
    trustRequests: [],
  };
}

/** "skills/perl-moo" (or "codex:skills/perl-moo") -> { type: "skill", name: "perl-moo" }. */
export function keyToTypeName(key: string): { type: ItemType; name: string } {
  const { type, name } = parseLockKey(key);
  return { type, name };
}

export function hasChanges(r: SyncReport): boolean {
  return r.scopes.some((s) => s.added.length || s.updated.length || s.removed.length);
}

function isNotable(s: ScopeReport): boolean {
  return Boolean(
    s.added.length || s.updated.length || s.removed.length ||
    s.conflicts.length || s.overwritten.length || s.warnings.length || s.trustRequests.length ||
    s.gitignoreUpdated?.length || s.settingsUpdated || s.held?.some((h) => h.announce),
  );
}

/** How `skilletor diff` names an item: a skill by its name, any other type as `type:name`. */
export function diffOperand(it: { type: ItemType; name: string }): string {
  return it.type === "skill" ? it.name : `${it.type}:${it.name}`;
}

/** A held item's paths: `.hermes/skills/foo/SKILL.md modified, .hermes/skills/foo/notes.md added`;
 *  one whose every file is gone says it is missing first (k310). */
function heldPaths(h: HeldItem): string {
  const paths = h.paths.map((p) => `${p.path} ${p.change}`).join(", ");
  return h.missing ? `missing (${paths})` : paths;
}

/** What `sync --force` does besides (k310): it overwrites every other conflict, and leaves the files
 *  the render lacks – said when a held item lists an `added` path. */
function forceAlso(h: HeldItem[]): string {
  return `(it also overwrites every other conflict${h.some((x) => x.paths.some((p) => p.change === "added")) ? "; files the render lacks stay" : ""})`;
}

/** The text report's line of a held item (k309), after `held (local edits): <key> — `. The choice
 *  is the user's (k310): the line says what each command does, not what to run. */
function heldText(h: HeldItem): string {
  const force = `skilletor sync --force ${forceAlso([h])}`;
  if (h.removal) {
    const why = h.removal === "undeclared" ? "no longer declared" : "renders empty now";
    return `${heldPaths(h)}; ${why} — not removed until you decide; if you choose to remove it with its edits: ${force}`;
  }
  const moved = h.sourceMoved ? "the source changed too" : "the source is unchanged";
  if (h.missing) return `${heldPaths(h)}; ${moved} — not reinstalled until you decide; if you choose to reinstall it: ${force}`;
  return `${heldPaths(h)}; ${moved} — ${h.sourceMoved ? "not updated" : "kept"} until you decide: skilletor diff ${diffOperand(h)} ` +
    `shows the edits; if you choose to discard them: ${force}`;
}

export function hasNotable(r: SyncReport): boolean {
  return Boolean(r.error) || r.scopes.some(isNotable);
}

export function reportJson(r: SyncReport): string {
  return JSON.stringify(r, null, 2);
}

/** Human-readable text, every line display-safe; empty string when there is nothing to say. */
export function reportText(r: SyncReport): string {
  if (r.error) return displaySafe(`skilletor: config error, nothing changed — ${r.error}`);
  const lines: string[] = [];
  for (const s of r.scopes) {
    // Skips and adoptions are informational: shown here, but not "notable" (the hook stays quiet).
    if (!isNotable(s) && s.skipped.length === 0 && !s.adopted?.length && !s.held?.length) continue;
    const skipped = new Set(s.skipped.map((it) => it.key));
    lines.push(`skilletor: ${s.scope} scope`);
    for (const it of s.added) lines.push(`  + ${it.key} (${activationOf(it, false)})`);
    for (const it of s.updated) lines.push(`  ~ ${it.key} (${activationOf(it, true)})`);
    for (const it of s.adopted ?? []) lines.push(`  = ${it.key} (${ADOPTED})`);
    for (const it of s.removed) lines.push(`  - ${it.key} (${skipped.has(it.key) ? "removed: renders empty" : "removed"})`);
    const removed = new Set(s.removed.map((it) => it.key));
    for (const it of s.skipped) if (!removed.has(it.key)) lines.push(`  · ${it.key} skipped (renders empty)`);
    for (const c of s.overwritten) lines.push(`  overwrote local change: ${c.path}`);
    for (const h of s.held ?? []) lines.push(`  held (local edits): ${h.key} — ${heldText(h)}`);
    for (const c of s.conflicts) lines.push(`  conflict: ${c.path} ${conflictHint(c)}`);
    for (const t of s.trustRequests) lines.push(`  trust: source "${t.name}" (${backendLabel(t)}) — run: skilletor trust ${t.name}`);
    for (const g of s.gitignoreUpdated ?? []) lines.push(`  ${commitHint(g)}`);
    if (s.settingsUpdated) lines.push(`  ${settingsHint(s.settingsUpdated)}`);
    for (const w of s.warnings) lines.push(`  warning: ${w}`);
  }
  for (const w of r.warnings ?? []) lines.push(`skilletor: warning: ${w}`);
  for (const n of r.notes ?? []) lines.push(`skilletor: note: ${n}`);
  return lines.map(displaySafe).join("\n");
}

/** A hook context line of a held item (k309), for the model: what it is, what changed, how to see
 *  it – and for a Hermes item, Hermes' own record of who changed it. */
function heldContext(scope: string, h: HeldItem): string {
  const mark = h.target !== "claude" ? ` (${h.target})` : "";
  const state = h.removal
    ? `${h.removal === "undeclared" ? "no longer declared" : "renders empty now"}, so it is not removed`
    : h.missing
      ? `the source ${h.sourceMoved ? "changed too" : "is unchanged"}, so it is not reinstalled; if the user chooses, skilletor sync --force reinstalls it`
      : h.sourceMoved ? "the source changed too, so it gets no update" : "the source is unchanged";
  const show = h.removal || h.missing ? "" : ` Show the edits: skilletor diff ${diffOperand(h)}.`;
  const ledger = h.target === "hermes" ? ` Who made them and when: hermes curator ledger --skill ${h.name}` : "";
  return `held (local edits) in ${scope} scope: ${h.type} ${h.name}@${h.source}${mark} — ${heldPaths(h)}; ${state}.${show}${ledger}`.replace(/\.$/, "");
}

/** The commit hint for a `.gitignore` whose block sync created or changed (spec §6.4). */
function commitHint(file: string): string {
  return `${file} updated — commit it`;
}

/** The commit hint for the project's `.claude/settings.json` (spec §6.8), with what was added:
 *  `.claude/settings.json updated (enables skilletor@getty; declares marketplace getty) — commit it`. */
function settingsHint(u: SettingsUpdate): string {
  const what: string[] = [];
  if (u.enabled.length) what.push(`enables ${u.enabled.join(", ")}`);
  if (u.declared.length) what.push(`declares marketplace${u.declared.length > 1 ? "s" : ""} ${u.declared.join(", ")}`);
  return `${u.path} updated (${what.join("; ")}) — commit it`;
}

/** `r` without its skills warnings (spec §6.7) – and without the settings warnings
 *  (spec §6.8) of a scope whose settings file this run left as it was: the hooks show them
 *  only in a run that changed something, instead of in every session. */
function withoutRepeats(r: SyncReport): SyncReport {
  return {
    ...r,
    scopes: r.scopes.map((s) => {
      const settings = s.settingsUpdated ? [] : s.settingsSkipped ?? [];
      if (!s.skillsMissing?.length && !settings.length) return s;
      const lines = new Set([
        ...(s.skillsMissing ?? []).map((b) => skillsWarning(parseLockKey(b.key).name, b.harness, b.missing)),
        ...settings,
      ]);
      const { skillsMissing: _, ...rest } = s;
      return { ...rest, warnings: s.warnings.filter((w) => !lines.has(w)) };
    }),
  };
}

/** Hook output: a one-line systemMessage and a terse additionalContext, each line display-safe.
 *  A config error touched nothing, so it is the whole output – one line, as SessionStart gives.
 *  `where` (a move's checkout) follows the counts, before the commit hint (spec §8). */
export function reportHook(report: SyncReport, where?: string): { systemMessage?: string; additionalContext?: string } {
  if (report.error) return { systemMessage: displaySafe(`skilletor: ${report.error}`) };
  const r = hasChanges(report) ? report : withoutRepeats(report);
  if (!hasNotable(r)) return {};
  const changed: ItemChange[] = [];
  const updated = new Set<ItemChange>();
  let warnings = 0;
  for (const s of r.scopes) {
    changed.push(...s.added, ...s.updated);
    for (const it of s.updated) updated.add(it);
    warnings += s.warnings.length + s.conflicts.length + s.trustRequests.length + s.overwritten.length;
  }
  const removed = r.scopes.reduce((n, s) => n + s.removed.length, 0);
  const held = r.scopes.flatMap((s) => (s.held ?? []).filter((h) => h.announce).map((h) => ({ scope: s.scope, h })));
  const gitignores = r.scopes.flatMap((s) => [...s.gitignoreUpdated ?? [], ...(s.settingsUpdated ? [s.settingsUpdated.path] : [])]);

  const at = where ? ` in ${where}` : "";
  const counts: string[] = [];
  if (changed.length) counts.push(`${changed.length} item(s) updated`);
  if (removed) counts.push(`${removed} removed`);
  if (warnings) counts.push(`${warnings} warning(s)`);
  if (held.length) counts.push(`${held.length} item(s) held (local edits)`);
  const parts = counts.length ? [`${counts.join(", ")}${at}`] : [];
  if (gitignores.length) {
    parts.push(`${gitignores.join(", ")} updated${counts.length ? "" : at} — commit ${gitignores.length > 1 ? "them" : "it"}`);
  }
  const systemMessage = displaySafe(`skilletor: ${parts.join(", ") || `changes applied${at}`}`);

  const ctx: string[] = [];
  if (changed.length) {
    ctx.push("skilletor synced items:");
    for (const it of changed) {
      // Claude Code's items are unmarked, as before targets; another harness's are named.
      const harness = parseLockKey(it.key).harness;
      const mark = isPluginKey(it.key) ? " (plugin)" : harness && harness !== "claude" ? ` (${harness})` : "";
      ctx.push(`- ${it.type} ${it.name}@${it.source}${mark}: ${activationOf(it, updated.has(it))}`);
    }
  }
  // One line per counted warning. Claude paths are relative to `.claude`: the scope says which.
  for (const s of r.scopes) {
    for (const c of s.overwritten) ctx.push(`- overwrote local change in ${s.scope} scope: ${c.path}`);
    for (const c of s.conflicts) ctx.push(`- conflict in ${s.scope} scope: ${c.path} ${conflictHint(c)}`);
    for (const t of s.trustRequests) ctx.push(`- untrusted source ${t.name} (${backendLabel(t)}); run: skilletor trust ${t.name}`);
    for (const g of s.gitignoreUpdated ?? []) ctx.push(`- ${commitHint(g)}`);
    if (s.settingsUpdated) ctx.push(`- ${settingsHint(s.settingsUpdated)}`);
    for (const w of s.warnings) ctx.push(`- warning: ${w}`);
  }
  // Held items (k309), first seen or moved since: what they are, then once what the model is to do.
  for (const { scope, h } of held) ctx.push(`- ${heldContext(scope, h)}`);
  if (held.length) {
    ctx.push("- skilletor keeps held items as they are, without updates, until the user decides. Tell the user about them and let " +
      "them decide; do not revert, merge or discard the edits yourself. If the user chooses to discard them: skilletor sync --force " +
      forceAlso(held.map((x) => x.h)));
  }
  return { systemMessage, additionalContext: ctx.length ? ctx.map(displaySafe).join("\n") : undefined };
}
