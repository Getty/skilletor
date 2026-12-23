// Local edits kept (k309, agent-developer k38): an installed item of a target named in
// `keepLocalEdits` (default ["hermes"]) a file of whose lock entry changed or went is held – nothing
// of it written or deleted, its lock entry as it was – reported by sync, status and the hooks, never
// counted as drift by check, and shown by `skilletor diff`. A file only the disk has holds nothing
// and is never deleted (k310). Every other target keeps today's behaviour: its local drift is
// overwritten and named.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join, resolve as resolvePath } from "node:path";
import { makeTmpDir } from "./helpers/tmp.ts";
import { apply, heldEdits, localEdits, renderVsDisk, wouldHold, type ApplyOptions, type PlanItem } from "../src/apply.ts";
import { ConfigError, loadConfig, type ItemType } from "../src/config.ts";
import { hashBuffer } from "../src/fsutil.ts";
import { readLock, serializeLock } from "../src/lock.ts";
import { check, detachItems, diffItems, discardItems, status, sync, type EngineContext } from "../src/engine.ts";
import { State } from "../src/state.ts";
import { copyFailed, discardText, reportHook, reportText } from "../src/report.ts";
import { runHook, type HookContext } from "../src/hooks.ts";
import { SKILL_GITIGNORE } from "../src/gitignore.ts";
import type { Harness } from "../src/targets.ts";

// ---- config ------------------------------------------------------------------------------

function configFiles(files: { user?: unknown; project?: unknown; local?: unknown }) {
  const tmp = makeTmpDir();
  const home = join(tmp.dir, "home");
  const projectDir = join(tmp.dir, "proj");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(join(projectDir, ".claude"), { recursive: true });
  const put = (p: string, v: unknown) => v !== undefined && writeFileSync(p, JSON.stringify(v));
  put(join(home, ".claude", "skilletor.json"), files.user);
  put(join(projectDir, ".claude", "skilletor.json"), files.project);
  put(join(projectDir, ".claude", "skilletor.local.json"), files.local);
  return { home, projectDir, cleanup: () => tmp.cleanup() };
}

test("keepLocalEdits: default [\"hermes\"] in both scopes; true is every target, false none, a list as written", () => {
  const cases: [unknown, Harness[]][] = [
    [undefined, ["hermes"]], [true, ["claude", "codex", "hermes"]], [false, []], [[], []], [["codex", "claude"], ["codex", "claude"]],
  ];
  for (const [value, want] of cases) {
    const f = configFiles({ user: value === undefined ? {} : { keepLocalEdits: value } });
    try {
      const cfg = loadConfig({ home: f.home, projectDir: f.projectDir });
      assert.deepEqual(cfg.user.keepLocalEdits, want, JSON.stringify(value));
      assert.deepEqual(cfg.project!.keepLocalEdits, want, JSON.stringify(value));
    } finally {
      f.cleanup();
    }
  }
});

test("keepLocalEdits: the project follows the last file that sets it – local, project, user", () => {
  const load = (files: { user?: unknown; project?: unknown; local?: unknown }) => {
    const f = configFiles(files);
    try {
      const cfg = loadConfig({ home: f.home, projectDir: f.projectDir });
      return [cfg.user.keepLocalEdits, cfg.project!.keepLocalEdits];
    } finally {
      f.cleanup();
    }
  };
  assert.deepEqual(load({ user: { keepLocalEdits: ["claude"] } }), [["claude"], ["claude"]]);
  assert.deepEqual(load({ user: { keepLocalEdits: ["claude"] }, project: { keepLocalEdits: false } }), [["claude"], []]);
  assert.deepEqual(load({ user: { keepLocalEdits: false }, project: { keepLocalEdits: ["codex"] }, local: { keepLocalEdits: true } }),
    [[], ["claude", "codex", "hermes"]]);
  assert.deepEqual(load({ project: { keepLocalEdits: ["codex"] } }), [["hermes"], ["codex"]]);
});

test("keepLocalEdits: a wrong type, an unknown target or one twice is a config error naming the file", () => {
  const refused = (value: unknown, where: "user" | "project" | "local", message: RegExp) => {
    const f = configFiles({ [where]: { keepLocalEdits: value } });
    try {
      assert.throws(() => loadConfig({ home: f.home, projectDir: f.projectDir }), (err: Error) =>
        err instanceof ConfigError && message.test(err.message) &&
        err.message.includes(where === "user" ? "skilletor.json" : where === "project" ? join("proj", ".claude", "skilletor.json") : "skilletor.local.json"));
    } finally {
      f.cleanup();
    }
  };
  const type = /"keepLocalEdits" must be true, false or an array of targets \(claude, codex, hermes\)/;
  refused("hermes", "user", type);
  refused(1, "project", type);
  refused(null, "local", type);
  refused(["hermes", "cursor"], "user", /"keepLocalEdits" has unknown harness "cursor" \(allowed: claude, codex, hermes\)/);
  refused([3], "project", /"keepLocalEdits" has unknown harness 3 \(allowed: claude, codex, hermes\)/);
  refused(["hermes", "hermes"], "local", /"keepLocalEdits" lists "hermes" twice/);
});

// ---- apply -------------------------------------------------------------------------------

const TYPE_DIR: Record<ItemType, string> = { skill: "skills", agent: "agents", rule: "rules" };

/** A plan item of `harness` (its lock key prefixed, as targets.ts makes it). */
function item(harness: Harness, type: ItemType, name: string, files: Record<string, string>): PlanItem {
  const output = new Map<string, Buffer>();
  for (const [rel, content] of Object.entries(files)) output.set(rel, Buffer.from(content));
  const prefix = harness === "claude" ? "" : `${harness}:`;
  return { key: `${prefix}${TYPE_DIR[type]}/${name}`, type, name, source: "shared", version: "git:aa", output };
}

/** Apply with `hermes:` keys keeping local edits, as the default config does. */
const hermesKeeps = (dir: string, more: Partial<ApplyOptions> = {}): ApplyOptions =>
  ({ targetDir: dir, keepLocalEdits: (key) => key.startsWith("hermes:"), ...more });

const V1 = { "skills/foo/SKILL.md": "one\n", "skills/foo/ref.md": "ref\n" };
const V2 = { "skills/foo/SKILL.md": "two\n", "skills/foo/ref.md": "ref\n" };

function installed(files: Record<string, string> = V1) {
  const tmp = makeTmpDir();
  const res = apply([item("hermes", "skill", "foo", files)], hermesKeeps(tmp.dir));
  assert.deepEqual(res.added, ["hermes:skills/foo"]);
  const lockFile = join(tmp.dir, "skilletor.lock.json");
  return { tmp, dir: tmp.dir, lockFile, lock: readFileSync(lockFile, "utf8"), read: (rel: string) => readFileSync(join(tmp.dir, rel), "utf8") };
}

// Asserts the hold itself: a changed file of a kept target's item stops the item – the source's
// update is not written, the edit stays, the lock entry is byte for byte the old one – and the
// report names the path, its change and that the render moved too. No `overwritten` line.
test("apply: an edited file holds the item – nothing written, the lock as it was, the source's update not applied", () => {
  const t = installed();
  try {
    writeFileSync(join(t.dir, "skills/foo/SKILL.md"), "mine\n");
    const res = apply([item("hermes", "skill", "foo", V2)], hermesKeeps(t.dir));
    assert.deepEqual(res.held, [{ key: "hermes:skills/foo", paths: [{ path: "skills/foo/SKILL.md", change: "modified" }], sourceMoved: true }]);
    assert.deepEqual([res.updated, res.overwritten, res.conflicts, res.written], [[], [], [], []]);
    assert.deepEqual(res.unchanged, ["hermes:skills/foo"]); // like a conflicted item
    assert.equal(t.read("skills/foo/SKILL.md"), "mine\n");
    assert.equal(readFileSync(t.lockFile, "utf8"), t.lock);
    // The source unchanged: held all the same, the render no different from the lock.
    const same = apply([item("hermes", "skill", "foo", V1)], hermesKeeps(t.dir));
    assert.deepEqual(same.held, [{ key: "hermes:skills/foo", paths: [{ path: "skills/foo/SKILL.md", change: "modified" }], sourceMoved: false }]);
  } finally {
    t.tmp.cleanup();
  }
});

// A deleted file holds the item; a file the lock does not know beside it holds nothing by itself
// (k310) but is named in the hold, so the report shows everything that differs.
test("apply: a deleted file holds the item; a file the lock does not know beside it is named too", () => {
  const t = installed();
  try {
    rmSync(join(t.dir, "skills/foo/ref.md"));
    mkdirSync(join(t.dir, "skills/foo/notes"));
    writeFileSync(join(t.dir, "skills/foo/notes/learned.md"), "learned\n"); // skill_manage write_file
    const res = apply([item("hermes", "skill", "foo", V1)], hermesKeeps(t.dir));
    assert.deepEqual(res.held, [{
      key: "hermes:skills/foo", sourceMoved: false,
      paths: [{ path: "skills/foo/notes/learned.md", change: "added" }, { path: "skills/foo/ref.md", change: "deleted" }],
    }]);
    assert.equal(existsSync(join(t.dir, "skills/foo/ref.md")), false, "not written back");
    assert.equal(readFileSync(t.lockFile, "utf8"), t.lock);
  } finally {
    t.tmp.cleanup();
  }
});

// B1 (k310): a file neither the lock nor the render has – Hermes' notes, a Finder or Explorer
// droppings file – is shown by status and diff, never deleted, and never holds the item: the
// source's update goes through beside it, every sync.
test("apply: a file only the disk has holds nothing – the update runs, the file stays, .DS_Store & co. alike", () => {
  const t = installed();
  try {
    for (const f of ["notes.md", ".DS_Store", "Thumbs.db", "desktop.ini", "sub/learned.md"]) {
      mkdirSync(join(t.dir, "skills/foo", f, ".."), { recursive: true });
      writeFileSync(join(t.dir, "skills/foo", f), "mine\n");
    }
    const res = apply([item("hermes", "skill", "foo", V2)], hermesKeeps(t.dir));
    assert.deepEqual([res.held, res.updated, res.conflicts, res.overwritten], [[], ["hermes:skills/foo"], [], []]);
    assert.equal(t.read("skills/foo/SKILL.md"), "two\n");
    for (const f of ["notes.md", ".DS_Store", "Thumbs.db", "desktop.ini", "sub/learned.md"]) assert.equal(t.read(`skills/foo/${f}`), "mine\n");
    assert.deepEqual(Object.keys(readLock(t.lockFile)["hermes:skills/foo"]!.files), ["skills/foo/SKILL.md", "skills/foo/ref.md"]);
    // No longer declared: the lock's files go, the extra ones stay – not held either.
    const gone = apply([], hermesKeeps(t.dir));
    assert.deepEqual([gone.held, gone.removed], [[], ["hermes:skills/foo"]]);
    assert.equal(existsSync(join(t.dir, "skills/foo/SKILL.md")), false);
    assert.equal(t.read("skills/foo/notes.md"), "mine\n");
  } finally {
    t.tmp.cleanup();
  }
});

// K2 (k310): a file the lock does not own at a path the render now has. Its bytes equal the
// render's: adopted into the lock, as `adoptIdentical` does for plugin items – no conflict, no
// hold, reported `adopted` when that is all. Other bytes: a conflict, as on every target, kept
// until --force; it holds nothing (B1). A target without keepLocalEdits keeps calling even an
// identical file a conflict (spec §6.3), byte for byte as before.
test("apply: an unowned file at a path the render now has – adopted when identical, else a conflict", () => {
  const t = installed();
  try {
    const v3 = { ...V1, "skills/foo/new.md": "theirs\n" };
    writeFileSync(join(t.dir, "skills/foo/new.md"), "mine\n");
    const differs = apply([item("hermes", "skill", "foo", v3)], hermesKeeps(t.dir));
    assert.deepEqual([differs.held, differs.conflicts], [[], [{ key: "hermes:skills/foo", path: "skills/foo/new.md" }]]);
    assert.equal(t.read("skills/foo/new.md"), "mine\n");
    assert.equal(readFileSync(t.lockFile, "utf8"), t.lock);

    writeFileSync(join(t.dir, "skills/foo/new.md"), "theirs\n");
    const same = apply([item("hermes", "skill", "foo", v3)], hermesKeeps(t.dir));
    assert.deepEqual([same.held, same.conflicts, same.adopted, same.updated], [[], [], ["hermes:skills/foo"], []]);
    assert.equal(readLock(t.lockFile)["hermes:skills/foo"]!.files["skills/foo/new.md"], hashBuffer(Buffer.from("theirs\n")));
    // Beside a written file it is part of an update.
    writeFileSync(join(t.dir, "skills/foo/more.md"), "more\n");
    const both = apply([item("hermes", "skill", "foo", { ...v3, "skills/foo/SKILL.md": "two\n", "skills/foo/more.md": "more\n" })], hermesKeeps(t.dir));
    assert.deepEqual([both.conflicts, both.adopted, both.updated], [[], [], ["hermes:skills/foo"]]);
  } finally {
    t.tmp.cleanup();
  }
  const tmp = makeTmpDir();
  try {
    apply([item("claude", "skill", "foo", V1)], hermesKeeps(tmp.dir));
    writeFileSync(join(tmp.dir, "skills/foo/new.md"), "theirs\n");
    const claude = apply([item("claude", "skill", "foo", { ...V1, "skills/foo/new.md": "theirs\n" })], hermesKeeps(tmp.dir));
    assert.deepEqual([claude.conflicts, claude.adopted], [[{ key: "skills/foo", path: "skills/foo/new.md" }], []]);
  } finally {
    tmp.cleanup();
  }
});

// S2 (k310): an item whose every file is gone – Hermes' curator archives a skill to
// skills/.archive/ – is held, and the hold says it is missing; --force installs it anew.
test("apply: an item with every file gone is held as missing; --force reinstalls it", () => {
  const t = installed();
  try {
    rmSync(join(t.dir, "skills/foo"), { recursive: true });
    const res = apply([item("hermes", "skill", "foo", V1)], hermesKeeps(t.dir));
    assert.deepEqual(res.held, [{
      key: "hermes:skills/foo", sourceMoved: false, missing: true,
      paths: [{ path: "skills/foo/SKILL.md", change: "deleted" }, { path: "skills/foo/ref.md", change: "deleted" }],
    }]);
    assert.equal(existsSync(join(t.dir, "skills/foo")), false);
    const forced = apply([item("hermes", "skill", "foo", V1)], hermesKeeps(t.dir, { force: true }));
    assert.deepEqual([forced.held, forced.updated], [[], ["hermes:skills/foo"]]);
    assert.equal(t.read("skills/foo/SKILL.md"), "one\n");
  } finally {
    t.tmp.cleanup();
  }
});

// What running a skill's script leaves (Hermes' own TRANSIENT_DIRS, tools/skill_ledger.py) is no
// edit: a `__pycache__` beside a script must not stop every update of the skill.
test("apply: files under a transient directory (__pycache__, node_modules, .venv …) are no edit", () => {
  const t = installed();
  try {
    for (const dir of ["__pycache__", "scripts/__pycache__", "node_modules/x", ".venv/lib", ".git"]) {
      mkdirSync(join(t.dir, "skills/foo", dir), { recursive: true });
      writeFileSync(join(t.dir, "skills/foo", dir, "f"), "x");
    }
    const res = apply([item("hermes", "skill", "foo", V2)], hermesKeeps(t.dir));
    assert.deepEqual([res.held, res.updated], [[], ["hermes:skills/foo"]]);
    assert.equal(t.read("skills/foo/SKILL.md"), "two\n");
  } finally {
    t.tmp.cleanup();
  }
});

// The edit is what the source now has (the user fixed it upstream and by hand alike): nothing to
// keep, the update goes through and the lock takes the render's hash.
test("apply: an edit equal to the render is no hold – the item updates, the lock takes the new hash", () => {
  const t = installed();
  try {
    writeFileSync(join(t.dir, "skills/foo/SKILL.md"), "two\n");
    const res = apply([item("hermes", "skill", "foo", V2)], hermesKeeps(t.dir));
    assert.deepEqual([res.held, res.overwritten], [[], []]);
    assert.equal(readLock(t.lockFile)["hermes:skills/foo"]!.files["skills/foo/SKILL.md"], hashBuffer(Buffer.from("two\n")));
  } finally {
    t.tmp.cleanup();
  }
});

test("apply: --force overwrites a held item as before (overwritten named); a file the render lacks stays", () => {
  const t = installed();
  try {
    writeFileSync(join(t.dir, "skills/foo/SKILL.md"), "mine\n");
    writeFileSync(join(t.dir, "skills/foo/extra.md"), "x\n");
    const res = apply([item("hermes", "skill", "foo", V2)], hermesKeeps(t.dir, { force: true }));
    assert.deepEqual(res.held, []);
    assert.deepEqual(res.updated, ["hermes:skills/foo"]);
    assert.deepEqual(res.overwritten, [{ key: "hermes:skills/foo", path: "skills/foo/SKILL.md" }]);
    assert.equal(t.read("skills/foo/SKILL.md"), "two\n");
    assert.equal(t.read("skills/foo/extra.md"), "x\n");
  } finally {
    t.tmp.cleanup();
  }
});

test("apply: a target without the option overwrites its local drift and names it, as before", () => {
  const tmp = makeTmpDir();
  try {
    apply([item("claude", "skill", "foo", V1)], hermesKeeps(tmp.dir));
    writeFileSync(join(tmp.dir, "skills/foo/SKILL.md"), "mine\n");
    writeFileSync(join(tmp.dir, "skills/foo/extra.md"), "x\n");
    const res = apply([item("claude", "skill", "foo", V2)], hermesKeeps(tmp.dir));
    assert.deepEqual(res.held, []);
    assert.deepEqual(res.overwritten, [{ key: "skills/foo", path: "skills/foo/SKILL.md" }]);
    assert.equal(readFileSync(join(tmp.dir, "skills/foo/SKILL.md"), "utf8"), "two\n");
  } finally {
    tmp.cleanup();
  }
});

// Removing a held item would lose the edit: it stays, files and entry, and the report says the
// sync would have removed it – undeclared, or rendering empty. Without an edit it goes as before.
test("apply: a held item no longer declared, or rendering empty, is not removed", () => {
  const t = installed();
  try {
    writeFileSync(join(t.dir, "skills/foo/SKILL.md"), "mine\n");
    const gone = apply([], hermesKeeps(t.dir));
    assert.deepEqual(gone.held, [{ key: "hermes:skills/foo", paths: [{ path: "skills/foo/SKILL.md", change: "modified" }], sourceMoved: false, removal: "undeclared" }]);
    assert.deepEqual(gone.removed, []);
    assert.equal(t.read("skills/foo/SKILL.md"), "mine\n");
    assert.equal(readFileSync(t.lockFile, "utf8"), t.lock);

    const empty = { ...item("hermes", "skill", "foo", {}), skipped: "renders-empty" as const };
    const skipped = apply([empty], hermesKeeps(t.dir));
    assert.deepEqual(skipped.held, [{ key: "hermes:skills/foo", paths: [{ path: "skills/foo/SKILL.md", change: "modified" }], sourceMoved: false, removal: "renders-empty" }]);
    assert.deepEqual([skipped.removed, skipped.skipped], [[], []]);
    assert.equal(readFileSync(t.lockFile, "utf8"), t.lock);

    writeFileSync(join(t.dir, "skills/foo/SKILL.md"), "one\n"); // the edit undone by hand
    const undone = apply([], hermesKeeps(t.dir));
    assert.deepEqual([undone.held, undone.removed], [[], ["hermes:skills/foo"]]);
    assert.equal(existsSync(join(t.dir, "skills/foo")), false);
  } finally {
    t.tmp.cleanup();
  }
});

// A partial entry (spec §6.2, k71) is what a sync that stopped midway left: no base to tell an
// absent file from that sync's own half-done work, so the next sync finishes the item as before.
test("apply: a partial lock entry without an edited file is not held: the sync finishes it", () => {
  const t = installed();
  try {
    const lock = JSON.parse(t.lock);
    lock["hermes:skills/foo"].partial = true;
    writeFileSync(t.lockFile, JSON.stringify(lock));
    rmSync(join(t.dir, "skills/foo/ref.md"));
    const res = apply([item("hermes", "skill", "foo", V1)], hermesKeeps(t.dir));
    assert.deepEqual([res.held, res.updated], [[], ["hermes:skills/foo"]]);
    assert.equal(t.read("skills/foo/ref.md"), "ref\n");
  } finally {
    t.tmp.cleanup();
  }
});

// k322: a file of a partial entry whose bytes are not the lock's is the user's edit – the lock owns
// what the stopped sync wrote, and each write is whole. The check holds the item like any other:
// nothing written, the entry as it was, still partial. The next sync holds it again; --force
// overwrites it. (An edit between the check and the writes is driven in
// keep-local-edits-race.test.ts.)
test("apply: a partial entry with an edited file is held, nothing written, until --force", () => {
  const t = installed({ "skills/foo/a.md": "a1\n", "skills/foo/b.md": "b1\n", "skills/foo/c.md": "c1\n" });
  try {
    const lock = JSON.parse(t.lock);
    lock["hermes:skills/foo"].partial = true;
    writeFileSync(t.lockFile, JSON.stringify(lock));
    writeFileSync(join(t.dir, "skills/foo/b.md"), "mine\n");
    const v2 = { "skills/foo/a.md": "a2\n", "skills/foo/b.md": "b2\n", "skills/foo/c.md": "c2\n" };
    const res = apply([item("hermes", "skill", "foo", v2)], hermesKeeps(t.dir));
    assert.deepEqual(res.held, [{ key: "hermes:skills/foo", paths: [{ path: "skills/foo/b.md", change: "modified" }], sourceMoved: true }]);
    assert.deepEqual([res.updated, res.overwritten, res.unchanged], [[], [], ["hermes:skills/foo"]]);
    assert.deepEqual(res.written, []);
    assert.deepEqual([t.read("skills/foo/a.md"), t.read("skills/foo/b.md"), t.read("skills/foo/c.md")], ["a1\n", "mine\n", "c1\n"]);
    const h = (s: string) => hashBuffer(Buffer.from(s));
    const entry = readLock(t.lockFile)["hermes:skills/foo"]!;
    assert.deepEqual([entry.partial, entry.files], [true, { "skills/foo/a.md": h("a1\n"), "skills/foo/b.md": h("b1\n"), "skills/foo/c.md": h("c1\n") }]);

    const again = apply([item("hermes", "skill", "foo", v2)], hermesKeeps(t.dir));
    assert.deepEqual([again.held.length, again.written], [1, []]);
    assert.equal(t.read("skills/foo/b.md"), "mine\n");

    const forced = apply([item("hermes", "skill", "foo", v2)], hermesKeeps(t.dir, { force: true }));
    assert.deepEqual([forced.held, forced.overwritten], [[], [{ key: "hermes:skills/foo", path: "skills/foo/b.md" }]]);
    assert.equal(readLock(t.lockFile)["hermes:skills/foo"]!.partial, undefined);
    assert.deepEqual([t.read("skills/foo/b.md"), t.read("skills/foo/c.md")], ["b2\n", "c2\n"]);
  } finally {
    t.tmp.cleanup();
  }
});

test("apply: an agent of a kept target is held on its one file", () => {
  const tmp = makeTmpDir();
  try {
    const plan = (body: string) => [item("codex", "agent", "helper", { "agents/.local.helper.toml": body })];
    const keep: ApplyOptions = { targetDir: tmp.dir, keepLocalEdits: (key) => key.startsWith("codex:") };
    apply(plan("a\n"), keep);
    writeFileSync(join(tmp.dir, "agents/.local.helper.toml"), "mine\n");
    const res = apply(plan("b\n"), keep);
    assert.deepEqual(res.held, [{ key: "codex:agents/helper", paths: [{ path: "agents/.local.helper.toml", change: "modified" }], sourceMoved: true }]);
    assert.equal(readFileSync(join(tmp.dir, "agents/.local.helper.toml"), "utf8"), "mine\n");
  } finally {
    tmp.cleanup();
  }
});

// ---- engine: sync, report, status, check, hooks ---------------------------------------------

/** A machine whose user config targets `harnesses` (Hermes by opt-in), with a local source
 *  `mine` holding skill `foo`, and a Hermes home of its own. */
function machine(harnesses: Harness[] = ["hermes"], more: Record<string, unknown> = {}) {
  const tmp = makeTmpDir();
  const home = join(tmp.dir, "home");
  const hermesHome = join(home, ".hermes"); // under the base: shown as .hermes/…
  const src = join(tmp.dir, "src");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(hermesHome, { recursive: true });
  const marker = join(tmp.dir, "marker");
  writeFileSync(marker, "");
  const ctx: HookContext = {
    home,
    stateRoot: join(tmp.dir, "state"),
    host: { name: "box", os: "linux" },
    user: { name: "user", home },
    markers: { claude: [marker], codex: [] },
    codexHome: join(home, ".codex"),
    hermesHome,
    isGitWorkTree: () => false,
    background: () => {},
  };
  const skill = (name: string, body: string) => {
    mkdirSync(join(src, "skills", name), { recursive: true });
    writeFileSync(join(src, "skills", name, "SKILL.md"), `---\nname: ${name}\ndescription: ${name}\n---\n${body}`);
  };
  const config = (skills: string[], extra: Record<string, unknown> = more) => writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({
    targets: harnesses, sources: { mine: { local: resolvePath(src) } }, install: { skills: skills.map((n) => `${n}@mine`) }, ...extra,
  }));
  skill("foo", "line 1\nline 2\nline 3\n");
  skill("bar", "bar\n");
  config(["foo", "bar"]);
  const hermesFile = (rel: string) => join(hermesHome, "skills", rel);
  return { tmp, ctx, home, hermesHome, src, skill, config, hermesFile, cleanup: () => tmp.cleanup() };
}

const ENGINE_SKILL = (body: string, name = "foo") => `---\nname: ${name}\ndescription: ${name}\n---\n${body}`;

// Asserts the sync report of a hold, text and JSON, as the CLI prints them: the target, the item,
// each changed path as the report shows paths, whether the source moved, the two commands; the
// first report of it is announced, a repeat is not, and a source that moves announces it again.
test("sync: a Hermes skill edited in place is held and reported – announced once, again when the source moves", async () => {
  const m = machine();
  try {
    await sync(m.ctx);
    writeFileSync(m.hermesFile("foo/SKILL.md"), ENGINE_SKILL("line 1\nmine\nline 3\n"));
    writeFileSync(m.hermesFile("foo/notes.md"), "learned\n");

    const first = await sync(m.ctx);
    const s = first.scopes[0]!;
    assert.deepEqual(s.held, [{
      key: "hermes:skills/foo", type: "skill", name: "foo", source: "mine", target: "hermes",
      paths: [{ path: ".hermes/skills/foo/SKILL.md", change: "modified" }, { path: ".hermes/skills/foo/notes.md", change: "added" }],
      sourceMoved: false, announce: true,
    }]);
    assert.deepEqual([s.updated, s.overwritten, s.conflicts], [[], [], []]);
    assert.equal(reportText(first), [
      "skilletor: user scope",
      "  held (local edits): hermes:skills/foo — .hermes/skills/foo/SKILL.md modified, .hermes/skills/foo/notes.md added; " +
        "the source is unchanged — kept until you decide: skilletor diff foo shows the edits; " +
        "to discard them: skilletor discard foo --target hermes --scope user (files the render lacks stay); " +
        "to keep them as your own copy, without updates: skilletor detach foo --target hermes --scope user",
    ].join("\n"));
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), ENGINE_SKILL("line 1\nmine\nline 3\n"));

    const again = await sync(m.ctx);
    assert.equal(again.scopes[0]!.held![0]!.announce, undefined, "reported before: not announced");
    assert.match(reportText(again), /held \(local edits\): hermes:skills\/foo/); // the CLI says it every time

    m.skill("foo", "line 1\nline 2\nline 3\nline 4\n");
    const moved = await sync(m.ctx);
    assert.deepEqual([moved.scopes[0]!.held![0]!.sourceMoved, moved.scopes[0]!.held![0]!.announce], [true, true]);
    assert.match(reportText(moved), /; the source changed too — not updated until you decide: skilletor diff foo shows the edits; /);
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), ENGINE_SKILL("line 1\nmine\nline 3\n"));
    assert.equal((await sync(m.ctx)).scopes[0]!.held![0]!.announce, undefined);

    // --force: the edit goes, overwritten as before; notes.md, which the render lacks, stays – and
    // holds nothing (B1, k310): the next sync holds nothing and takes the source's next update.
    const forced = await sync(m.ctx, { force: true });
    assert.equal(forced.scopes[0]!.held, undefined);
    assert.deepEqual(forced.scopes[0]!.overwritten, [{ path: ".hermes/skills/foo/SKILL.md" }]);
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), ENGINE_SKILL("line 1\nline 2\nline 3\nline 4\n"));
    assert.equal(existsSync(m.hermesFile("foo/notes.md")), true, "a file the render lacks is never deleted");
    const after = await sync(m.ctx);
    assert.equal(after.scopes[0]!.held, undefined, "notes.md alone holds nothing");
    m.skill("foo", "line 5\n");
    const next = await sync(m.ctx);
    assert.deepEqual([next.scopes[0]!.held, next.scopes[0]!.updated.map((i) => i.key)], [undefined, ["hermes:skills/foo"]]);
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), ENGINE_SKILL("line 5\n"));
    assert.equal(readFileSync(m.hermesFile("foo/notes.md"), "utf8"), "learned\n");
    assert.deepEqual(status(m.ctx).scopes[0]!.extraFiles, [{ key: "hermes:skills/foo", paths: [".hermes/skills/foo/notes.md"] }]);
    assert.equal(status(m.ctx).scopes[0]!.held, undefined);
  } finally {
    m.cleanup();
  }
});

// The same edit on a target without the option: overwritten and named, the report without a
// `held` key – byte for byte what it was before k309.
test("sync: Claude Code beside Hermes – its edited copy is overwritten as before, the Hermes copy held", async () => {
  const m = machine(["claude", "hermes"]);
  try {
    await sync(m.ctx);
    writeFileSync(join(m.home, ".claude/skills/foo/SKILL.md"), "mine\n");
    writeFileSync(m.hermesFile("foo/SKILL.md"), "mine\n");
    const r = await sync(m.ctx);
    const s = r.scopes[0]!;
    assert.deepEqual(s.overwritten, [{ path: "skills/foo/SKILL.md" }]);
    assert.deepEqual(s.held!.map((h) => h.key), ["hermes:skills/foo"]);
    assert.equal(readFileSync(join(m.home, ".claude/skills/foo/SKILL.md"), "utf8"), ENGINE_SKILL("line 1\nline 2\nline 3\n"));

    m.config(["foo", "bar"], { keepLocalEdits: false });
    const off = await sync(m.ctx);
    assert.equal("held" in off.scopes[0]!, false);
    assert.deepEqual(off.scopes[0]!.overwritten, [{ path: ".hermes/skills/foo/SKILL.md" }]);
  } finally {
    m.cleanup();
  }
});

// An uninstalled item that holds edits stays – files and lock entry – and is reported; check does
// not count it (neither as an orphan nor through what the last sync left unreached, k70), and
// status shows it. `sync --force` removes it (and so does `discard`, k311).
test("uninstalled while held: not removed, reported, no drift for check, shown by status", async () => {
  const m = machine();
  try {
    await sync(m.ctx);
    writeFileSync(m.hermesFile("foo/SKILL.md"), "mine\n");
    m.config(["bar"]);
    const r = await sync(m.ctx);
    assert.deepEqual(r.scopes[0]!.removed, []);
    assert.deepEqual(r.scopes[0]!.held!.map((h) => [h.key, h.removal, h.announce]), [["hermes:skills/foo", "undeclared", true]]);
    assert.match(reportText(r), /^ {2}held \(local edits\): hermes:skills\/foo — \.hermes\/skills\/foo\/SKILL\.md modified; no longer declared — not removed until you decide; to remove it with its edits: skilletor discard foo --target hermes --scope user; to keep it as your own copy: skilletor detach foo --target hermes --scope user$/m);
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), "mine\n");
    assert.ok(readLock(join(m.home, ".claude/skilletor.lock.json"))["hermes:skills/foo"]);

    const c = await check(m.ctx);
    assert.deepEqual([c.declaredChanged, c.targetsChanged], [undefined, undefined]);
    rmSync(join(m.ctx.stateRoot, "unreached.json"), { force: true }); // not what keeps it quiet
    const c2 = await check(m.ctx);
    assert.deepEqual([c2.declaredChanged, c2.targetsChanged], [undefined, undefined]);

    const st = status(m.ctx);
    assert.deepEqual(st.scopes[0]!.held, [{ key: "hermes:skills/foo", paths: [{ path: ".hermes/skills/foo/SKILL.md", change: "modified" }] }]);
    assert.deepEqual(st.scopes[0]!.orphans, ["hermes:skills/foo"]);
    const d = await diffItems(m.ctx, { name: "foo" });
    assert.deepEqual([d.items, d.warnings], [[], [
      `hermes:skills/foo (user scope) is held (local edits) but no longer declared: no render to compare .hermes/skills/foo with`,
    ]]);

    const forced = await sync(m.ctx, { force: true });
    assert.deepEqual(forced.scopes[0]!.removed.map((it) => it.key), ["hermes:skills/foo"]);
    assert.equal(existsSync(m.hermesFile("foo")), false);
    assert.deepEqual((await check(m.ctx)).declaredChanged, undefined);
  } finally {
    m.cleanup();
  }
});

test("status: a declared item with local edits is held (local edits), with its paths; others are not", async () => {
  const m = machine();
  try {
    await sync(m.ctx);
    rmSync(m.hermesFile("foo/SKILL.md"));
    const st = status(m.ctx);
    assert.deepEqual(st.scopes[0]!.held, [{ key: "hermes:skills/foo", paths: [{ path: ".hermes/skills/foo/SKILL.md", change: "deleted" }] }]);
    assert.deepEqual(st.scopes[0]!.declared.map((d) => [d.key, d.installed]), [["hermes:skills/foo", true], ["hermes:skills/bar", true]]);
    writeFileSync(m.hermesFile("foo/SKILL.md"), ENGINE_SKILL("line 1\nline 2\nline 3\n")); // put back as it was
    assert.equal(status(m.ctx).scopes[0]!.held, undefined);
  } finally {
    m.cleanup();
  }
});

// Spec §8: a hook tells the model about a hold once, when it is first seen, and again when its
// source moves – a sync every session (a local source always counts as changed) says nothing in
// between. The context names the item, the paths, the commands, and asks the model to report to
// the user rather than decide; for a Hermes item it adds the Hermes ledger command.
test("hooks: a hold is announced once and when its source moves; the context leaves the decision to the user", async () => {
  const m = machine();
  try {
    const hermes: HookContext = { ...m.ctx, harness: "hermes", projectDir: join(m.tmp.dir, "nowhere") };
    mkdirSync(hermes.projectDir!);
    await runHook("session-start", { source: "startup" }, hermes);
    writeFileSync(m.hermesFile("foo/SKILL.md"), "mine\n");

    const out = await runHook("session-start", { source: "startup" }, hermes);
    assert.equal(out.systemMessage, "skilletor: 1 item(s) held (local edits)");
    assert.equal(out.hookSpecificOutput?.additionalContext, [
      "- held (local edits) in user scope: skill foo@mine (hermes) — .hermes/skills/foo/SKILL.md modified; the source is unchanged. " +
        "Show the edits: skilletor diff foo. Who made them and when: hermes curator ledger --skill foo. If the user chooses: " +
        "skilletor discard foo --target hermes --scope user puts the source's version over the edits; " +
        "skilletor detach foo --target hermes --scope user keeps them as the user's own copy, without updates",
      "- skilletor keeps held items as they are, without updates, until the user decides; doing nothing keeps them so. Tell the user " +
        "about them and let them decide: do not revert, merge or discard the edits yourself, and run skilletor discard or skilletor detach " +
        "only when the user chooses it.",
    ].join("\n"));

    assert.deepEqual(await runHook("session-start", { source: "startup" }, hermes), {}, "said once: quiet");

    m.skill("foo", "line 1\nline 2\nline 3\nnew\n");
    const moved = await runHook("session-start", { source: "startup" }, hermes);
    assert.match(moved.hookSpecificOutput?.additionalContext ?? "", /^- held \(local edits\) in user scope: skill foo@mine \(hermes\) — \.hermes\/skills\/foo\/SKILL\.md modified; the source changed too, so it gets no update\. Show the edits: skilletor diff foo\. /);
    assert.deepEqual(await runHook("session-start", { source: "startup" }, hermes), {});
  } finally {
    m.cleanup();
  }
});

// S2 (k310): a skill whose directory is gone – Hermes' curator moves one to skills/.archive/ – is
// held, not installed anew behind the curator's back. Text, JSON and hook context say it is
// missing and that discard reinstalls it (k311; sync --force still does); no diff is offered (there is nothing on disk).
test("sync: a Hermes skill whose directory is gone is held as missing; the reports say discard reinstalls it", async () => {
  const m = machine();
  try {
    await sync(m.ctx);
    mkdirSync(m.hermesFile(".archive"));
    renameSync(m.hermesFile("foo"), m.hermesFile(".archive/foo"));
    const r = await sync(m.ctx);
    assert.deepEqual(r.scopes[0]!.held!.map((h) => [h.key, h.missing, h.paths.map((p) => p.change)]), [["hermes:skills/foo", true, ["deleted", "deleted"]]]);
    assert.match(reportText(r), /^ {2}held \(local edits\): hermes:skills\/foo — missing \(\.hermes\/skills\/foo\/\.gitignore deleted, \.hermes\/skills\/foo\/SKILL\.md deleted\); the source is unchanged — not reinstalled until you decide; to reinstall it: skilletor discard foo --target hermes --scope user; to keep it gone, without updates: skilletor detach foo --target hermes --scope user$/m);
    assert.equal(existsSync(m.hermesFile("foo")), false);
    // The hook context of a fresh announcement.
    rmSync(join(m.ctx.stateRoot, "held.json"));
    const context = reportHook(await sync(m.ctx)).additionalContext ?? "";
    assert.match(context, /^- held \(local edits\) in user scope: skill foo@mine \(hermes\) — missing \(\.hermes\/skills\/foo\/\.gitignore deleted, \.hermes\/skills\/foo\/SKILL\.md deleted\); the source is unchanged, so it is not reinstalled\. Who made them and when: hermes curator ledger --skill foo\. If the user chooses: skilletor discard foo --target hermes --scope user reinstalls it; skilletor detach foo --target hermes --scope user keeps it gone, without updates$/m);
    assert.doesNotMatch(context, /skilletor diff/);

    const forced = await sync(m.ctx, { force: true });
    assert.deepEqual([forced.scopes[0]!.held, forced.scopes[0]!.updated.map((i) => i.key)], [undefined, ["hermes:skills/foo"]]);
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), ENGINE_SKILL("line 1\nline 2\nline 3\n"));
  } finally {
    m.cleanup();
  }
});

// B1 (k310): status shows a file only the disk has in an item it does not hold, as `added` – the
// item is not held for it. The hook context of an item held for an edit says the added files
// beside it stay with --force.
test("status and hooks: an added file alone is shown, not held; beside an edit the hook says it stays", async () => {
  const m = machine();
  try {
    await sync(m.ctx);
    writeFileSync(m.hermesFile("foo/notes.md"), "learned\n");
    const st = status(m.ctx).scopes[0]!;
    assert.deepEqual([st.held, st.extraFiles], [undefined, [{ key: "hermes:skills/foo", paths: [".hermes/skills/foo/notes.md"] }]]);
    const r = await sync(m.ctx);
    assert.equal(r.scopes[0]!.held, undefined);
    assert.equal(reportText(r), "");

    writeFileSync(m.hermesFile("foo/SKILL.md"), "mine\n");
    const st2 = status(m.ctx).scopes[0]!;
    assert.deepEqual([st2.held, st2.extraFiles], [[{ key: "hermes:skills/foo", paths: [
      { path: ".hermes/skills/foo/SKILL.md", change: "modified" }, { path: ".hermes/skills/foo/notes.md", change: "added" },
    ] }], undefined]);
    const context = reportHook(await sync(m.ctx)).additionalContext ?? "";
    assert.match(context, /skilletor discard foo --target hermes --scope user puts the source's version over the edits \(files the render lacks stay\); skilletor detach foo/);
  } finally {
    m.cleanup();
  }
});

test("hooks: a held Claude Code item (keepLocalEdits names claude) names no Hermes ledger", async () => {
  const m = machine(["claude"], { keepLocalEdits: ["claude"] });
  try {
    await sync(m.ctx);
    writeFileSync(join(m.home, ".claude/skills/foo/SKILL.md"), "mine\n");
    const claude: HookContext = { ...m.ctx, projectDir: join(m.tmp.dir, "nowhere") };
    mkdirSync(claude.projectDir!);
    const out = await runHook("session-start", { source: "startup" }, claude);
    assert.equal(out.systemMessage, "skilletor: 1 item(s) held (local edits)");
    const context = out.hookSpecificOutput?.additionalContext ?? "";
    assert.match(context, /^- held \(local edits\) in user scope: skill foo@mine — skills\/foo\/SKILL\.md modified; the source is unchanged\. Show the edits: skilletor diff foo\. If the user chooses: skilletor discard foo --target claude --scope user puts the source's version over the edits; skilletor detach foo --target claude --scope user keeps them as the user's own copy, without updates\n- skilletor keeps held items/);
    assert.doesNotMatch(context, /hermes/);
    assert.equal(readFileSync(join(m.home, ".claude/skills/foo/SKILL.md"), "utf8"), "mine\n");
    assert.equal(reportHook(await sync(m.ctx)).systemMessage, undefined, "said once");
  } finally {
    m.cleanup();
  }
});

// Spec §16.2: a sync under another Hermes home deletes what the lock owns under the old one. An
// item there that holds local edits is left as it is instead – nothing of it deleted – the lock
// lets go of it, and the new home gets the item anew; the warning names it.
test("another Hermes home: an item with local edits stays in the old home untouched; the rest moves", async () => {
  const m = machine();
  try {
    await sync(m.ctx);
    writeFileSync(m.hermesFile("foo/SKILL.md"), "mine\n");
    const b = join(m.tmp.dir, "home-b");
    mkdirSync(b);
    const r = await sync({ ...m.ctx, hermesHome: b });
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), "mine\n");
    assert.equal(existsSync(m.hermesFile("foo/.gitignore")), true, "nothing of it deleted");
    assert.equal(existsSync(m.hermesFile("bar")), false);
    assert.equal(readFileSync(join(b, "skills/foo/SKILL.md"), "utf8"), ENGINE_SKILL("line 1\nline 2\nline 3\n"));
    assert.deepEqual(r.scopes[0]!.added.map((i) => i.key).sort(), ["hermes:skills/bar", "hermes:skills/foo"]);
    assert.equal(r.scopes[0]!.held, undefined);
    assert.match(r.scopes[0]!.warnings.join("\n"), /: 1 item\(s\) removed from the old home, 1 item\(s\) with local edits left there as they are \(hermes:skills\/foo\); what is declared installs anew under the new one$/);

  } finally {
    m.cleanup();
  }
  // Only an added file (B1, k310): it moves like any other item – the lock's files deleted in the
  // old home, the added file left there.
  const added = machine();
  try {
    await sync(added.ctx);
    writeFileSync(added.hermesFile("foo/notes.md"), "learned\n");
    const b = join(added.tmp.dir, "home-b");
    mkdirSync(b);
    const r = await sync({ ...added.ctx, hermesHome: b });
    assert.equal(existsSync(added.hermesFile("foo/SKILL.md")), false);
    assert.equal(readFileSync(added.hermesFile("foo/notes.md"), "utf8"), "learned\n");
    assert.match(r.scopes[0]!.warnings.join("\n"), /: 2 item\(s\) removed from the old home; what is declared/);
  } finally {
    added.cleanup();
  }
  // keepLocalEdits false: the move deletes it, as before.
  const off = machine(["hermes"], { keepLocalEdits: false });
  try {
    await sync(off.ctx);
    writeFileSync(off.hermesFile("foo/SKILL.md"), "mine\n");
    const b = join(off.tmp.dir, "home-b");
    mkdirSync(b);
    const r = await sync({ ...off.ctx, hermesHome: b });
    assert.equal(existsSync(off.hermesFile("foo")), false);
    assert.match(r.scopes[0]!.warnings.join("\n"), /: 2 item\(s\) removed from the old home; what is declared/);
  } finally {
    off.cleanup();
  }
});

// ---- diff ---------------------------------------------------------------------------------

test("diffItems: the render against the disk for each held copy; nothing for one not held; unknown names flagged", async () => {
  const m = machine();
  try {
    await sync(m.ctx);
    writeFileSync(m.hermesFile("foo/SKILL.md"), ENGINE_SKILL("line 1\nmine\nline 3\n"));
    writeFileSync(m.hermesFile("foo/notes.md"), "learned\n");
    const d = await diffItems(m.ctx, { name: "FOO" }); // names ignore case
    assert.deepEqual(d.warnings, []);
    assert.equal(d.unknown, undefined);
    assert.deepEqual(d.items.map((i) => [i.key, i.scope]), [["hermes:skills/foo", "user"]]);
    assert.equal(d.items[0]!.diff, [
      "# hermes:skills/foo (user scope): a/ is the current render, b/ the files in .hermes/skills/foo",
      "--- a/SKILL.md", "+++ b/SKILL.md", "@@ -3,5 +3,5 @@", " description: foo", " ---", " line 1", "-line 2", "+mine", " line 3",
      "--- /dev/null", "+++ b/notes.md", "@@ -0,0 +1 @@", "+learned", "",
    ].join("\n"));

    assert.deepEqual(await diffItems(m.ctx, { name: "bar" }), { items: [], warnings: [] });
    // An added file alone holds nothing (B1, k310), and diff still shows it.
    writeFileSync(m.hermesFile("bar/notes.md"), "bar notes\n");
    assert.deepEqual((await diffItems(m.ctx, { name: "bar" })).items.map((i) => i.diff.split("\n").slice(1).join("\n")),
      ["--- /dev/null\n+++ b/notes.md\n@@ -0,0 +1 @@\n+bar notes\n"]);
    assert.deepEqual(await diffItems(m.ctx, { name: "nope" }), { items: [], warnings: [], unknown: true });
    assert.deepEqual(await diffItems(m.ctx, { type: "agent", name: "foo" }), { items: [], warnings: [], unknown: true });
  } finally {
    m.cleanup();
  }
});

// k322: Hermes on Windows writes a whole LF file back with CRLF, and every line showed as changed.
// Where one side has only CRLF and the other no CR, one line says so and the hunks compare the
// text alone, in either direction; mixed line ends are no such file and are shown as they are.
// The hold does not change: other line ends are other bytes.
test("k322 diffItems: a file whose line ends all differ gets one line for that, and hunks for the real edit only", async () => {
  const m = machine();
  const crlf = (text: string) => text.replace(/\n/g, "\r\n");
  const diffOf = async () => (await diffItems(m.ctx, { name: "foo" })).items.map((i) => i.diff.split("\n").slice(1).join("\n"));
  const edited = ["--- a/SKILL.md", "+++ b/SKILL.md", "@@ -3,5 +3,5 @@", " description: foo", " ---", " line 1", "-line 2", "+mine", " line 3", ""];
  try {
    await sync(m.ctx);
    const file = m.hermesFile("foo/SKILL.md");
    const render = readFileSync(file, "utf8");
    assert.equal(render, ENGINE_SKILL("line 1\nline 2\nline 3\n"));

    writeFileSync(file, crlf(ENGINE_SKILL("line 1\nmine\nline 3\n")));
    assert.deepEqual(await diffOf(), [["# SKILL.md: line ends are CRLF on disk, LF in the render", ...edited].join("\n")]);

    writeFileSync(file, crlf(render));
    assert.deepEqual(await diffOf(), ["# SKILL.md: line ends are CRLF on disk, LF in the render\n"]);
    assert.deepEqual((await sync(m.ctx)).scopes[0]!.held!.map((h) => h.key), ["hermes:skills/foo"], "still held");

    // Mixed: one line of the disk's file keeps its LF.
    writeFileSync(file, render.replace("line 2\n", "line 2\r\n"));
    assert.deepEqual(await diffOf(), [edited.join("\n").replace("+mine", "+line 2\r")]);

    // The reverse: a CRLF source, the disk's file rewritten with LF.
    writeFileSync(join(m.src, "skills/foo/SKILL.md"), crlf(render));
    writeFileSync(file, ENGINE_SKILL("line 1\nmine\nline 3\n"));
    assert.deepEqual(await diffOf(), [["# SKILL.md: line ends are LF on disk, CRLF in the render", ...edited].join("\n")]);
  } finally {
    m.cleanup();
  }
});

// ---- discard and detach (k311, agent-developer k38 part 2) ---------------------------------------

// A detached copy (k311) is a lock entry without files, marked `detached`: the user's own copy.
// Asserts apply's half of it: planned, the entry stays byte for byte and nothing is written – a
// moved source, a file in the way and --force alike – and the key is reported unchanged, nothing
// else; no longer planned, the entry goes from the lock silently (not removed, no files deleted);
// `reattach` takes it back, with --force over the files the user had.
test("apply: a detached entry is left alone – nothing written, even with --force; unplanned it goes silently; reattach takes it back", () => {
  const t = installed();
  try {
    const lock = JSON.parse(t.lock);
    lock["hermes:skills/foo"] = { source: "shared", version: "git:aa", files: {}, detached: true };
    writeFileSync(t.lockFile, JSON.stringify(lock));
    const before = readFileSync(t.lockFile, "utf8");
    writeFileSync(join(t.dir, "skills/foo/SKILL.md"), "mine\n");
    for (const force of [false, true]) {
      const res = apply([item("hermes", "skill", "foo", V2)], hermesKeeps(t.dir, { force }));
      assert.deepEqual([res.unchanged, res.updated, res.added, res.held, res.conflicts, res.written], [["hermes:skills/foo"], [], [], [], [], []], `force ${force}`);
      assert.equal(t.read("skills/foo/SKILL.md"), "mine\n");
      assert.equal(readFileSync(t.lockFile, "utf8"), before);
    }
    const back = apply([item("hermes", "skill", "foo", V2)], hermesKeeps(t.dir, { force: true, reattach: (key) => key === "hermes:skills/foo" }));
    assert.deepEqual([back.added, back.held], [["hermes:skills/foo"], []]);
    assert.equal(t.read("skills/foo/SKILL.md"), "two\n");
    assert.equal(readLock(t.lockFile)["hermes:skills/foo"]!.detached, undefined);

    writeFileSync(t.lockFile, before);
    const gone = apply([], hermesKeeps(t.dir));
    assert.deepEqual([gone.removed, gone.held, gone.unchanged], [[], [], []]);
    assert.equal(existsSync(t.lockFile), false, "its only entry gone silently");
    assert.equal(t.read("skills/foo/SKILL.md"), "two\n", "the files stay");
  } finally {
    t.tmp.cleanup();
  }
});

test("lock: a detached entry round-trips as { source, version, files: {}, detached: true }", () => {
  const t = installed();
  try {
    writeFileSync(t.lockFile, JSON.stringify({ "hermes:skills/foo": { detached: true, files: {}, version: "git:aa", source: "s" } }));
    assert.deepEqual(readLock(t.lockFile), { "hermes:skills/foo": { detached: true, files: {}, version: "git:aa", source: "s" } });
    assert.equal(serializeLock(readLock(t.lockFile)),
      `{\n  "hermes:skills/foo": {\n    "source": "s",\n    "version": "git:aa",\n    "files": {},\n    "detached": true\n  }\n}\n`);
  } finally {
    t.tmp.cleanup();
  }
});

/** The held items the last sync recorded for the user scope (held.json). */
const heldMarks = (m: ReturnType<typeof machine>) => new State(m.ctx.stateRoot).held(join(m.home, ".claude", "skilletor.lock.json"));
const userLock = (m: ReturnType<typeof machine>) => readLock(join(m.home, ".claude", "skilletor.lock.json"));

// Asserts discard's contract on a held copy: the render goes over it as `sync --force` would –
// the edit gone, a file the render lacks left and named – and only there: the Claude copy of the
// same item (no local edits) stays at its old render although its source moved, another held
// item keeps its edit and its mark; the hold of the discarded copy ends (held.json mark gone,
// the next sync holds nothing of it).
test("discard: the held copy gets the render, its edits go, files the render lacks stay; nothing else moves", async () => {
  const m = machine(["claude", "hermes"]);
  try {
    await sync(m.ctx);
    writeFileSync(m.hermesFile("foo/SKILL.md"), "mine\n");
    writeFileSync(m.hermesFile("foo/notes.md"), "learned\n");
    writeFileSync(m.hermesFile("bar/SKILL.md"), "mine too\n");
    m.skill("foo", "foo v2\n");
    m.skill("bar", "bar v2\n");
    await sync(m.ctx); // the Claude copies update, the Hermes copies are held
    const claudeFoo = readFileSync(join(m.home, ".claude/skills/foo/SKILL.md"), "utf8");
    m.skill("foo", "foo v3\n");
    m.skill("bar", "bar v3\n");
    const lockBefore = userLock(m);
    assert.deepEqual(Object.keys(heldMarks(m)), ["hermes:skills/bar", "hermes:skills/foo"]);

    const r = await discardItems(m.ctx, { name: "foo" });
    assert.deepEqual(r, { copies: [
      { key: "hermes:skills/foo", scope: "user", outcome: "discarded", kept: [".hermes/skills/foo/notes.md"] },
      { key: "skills/foo", scope: "user", outcome: "nothing" },
    ], warnings: [] });
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), ENGINE_SKILL("foo v3\n"));
    assert.equal(readFileSync(m.hermesFile("foo/notes.md"), "utf8"), "learned\n");
    assert.equal(readFileSync(join(m.home, ".claude/skills/foo/SKILL.md"), "utf8"), claudeFoo, "the copy without edits is not synced");
    assert.equal(readFileSync(m.hermesFile("bar/SKILL.md"), "utf8"), "mine too\n");
    const lock = userLock(m);
    for (const key of ["skills/foo", "skills/bar", "hermes:skills/bar"]) assert.deepEqual(lock[key], lockBefore[key], key);
    assert.equal(lock["hermes:skills/foo"]!.files["skills/foo/SKILL.md"], hashBuffer(Buffer.from(ENGINE_SKILL("foo v3\n"))));
    assert.deepEqual(Object.keys(heldMarks(m)), ["hermes:skills/bar"], "the hold ends, the other's mark stays");

    const after = await sync(m.ctx);
    assert.deepEqual(after.scopes[0]!.held!.map((h) => h.key), ["hermes:skills/bar"], "foo is held no more");
  } finally {
    m.cleanup();
  }
});

// Every kind of hold discard ends (k311): a missing copy (archived by Hermes' curator) is
// installed anew; one no longer declared is removed with its edits, a file only the disk has
// left; one that renders empty now is removed too; one the write-loop race held (a partial entry,
// k310) is overwritten and its entry is whole again – and `diff` shows that one first (part 1
// pointed at diff for it, which showed nothing).
test("discard: missing reinstalled, undeclared and renders-empty removed, race-partial overwritten (diff shows it first)", async () => {
  const m = machine(["hermes"]);
  try {
    m.skill("baz", "baz\n");
    m.skill("qux", "qux\n");
    m.config(["foo", "bar", "baz", "qux"]);
    await sync(m.ctx);
    // missing
    mkdirSync(m.hermesFile(".archive"));
    renameSync(m.hermesFile("foo"), m.hermesFile(".archive/foo"));
    // undeclared
    writeFileSync(m.hermesFile("bar/SKILL.md"), "mine\n");
    writeFileSync(m.hermesFile("bar/notes.md"), "notes\n");
    // renders empty now
    writeFileSync(m.hermesFile("baz/SKILL.md"), "mine\n");
    rmSync(join(m.src, "skills/baz/SKILL.md"));
    writeFileSync(join(m.src, "skills/baz/SKILL.md.njk"), "---\nname: baz\ndescription: baz\n---\n{% if false %}x{% endif %}\n");
    // race-partial: what a sync that stopped mid-item left, then an edit
    const lockFile = join(m.home, ".claude/skilletor.lock.json");
    const lock = JSON.parse(readFileSync(lockFile, "utf8"));
    lock["hermes:skills/qux"].partial = true;
    writeFileSync(lockFile, JSON.stringify(lock));
    writeFileSync(m.hermesFile("qux/SKILL.md"), "mine\n");
    m.skill("qux", "qux v2\n");
    m.config(["foo", "baz", "qux"]);
    const held = await sync(m.ctx);
    assert.deepEqual(held.scopes[0]!.held!.map((h) => [h.key, h.missing ?? h.removal ?? "edited"]).sort(),
      [["hermes:skills/bar", "undeclared"], ["hermes:skills/baz", "renders-empty"], ["hermes:skills/foo", true], ["hermes:skills/qux", "edited"]]);
    assert.equal(userLock(m)["hermes:skills/qux"]!.partial, true);
    const d = await diffItems(m.ctx, { name: "qux" });
    assert.deepEqual(d.items.map((i) => i.key), ["hermes:skills/qux"]);
    assert.match(d.items[0]!.diff, /\n-qux v2\n\+mine\n/);

    assert.deepEqual((await discardItems(m.ctx, { name: "foo" })).copies, [{ key: "hermes:skills/foo", scope: "user", outcome: "reinstalled" }]);
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), ENGINE_SKILL("line 1\nline 2\nline 3\n"));
    assert.equal(existsSync(m.hermesFile(".archive/foo/SKILL.md")), true, "the archived copy stays where the curator put it");

    assert.deepEqual((await discardItems(m.ctx, { name: "bar" })).copies,
      [{ key: "hermes:skills/bar", scope: "user", outcome: "removed", removal: "undeclared", kept: [".hermes/skills/bar/notes.md"] }]);
    assert.deepEqual([existsSync(m.hermesFile("bar/SKILL.md")), readFileSync(m.hermesFile("bar/notes.md"), "utf8")], [false, "notes\n"]);
    assert.equal(userLock(m)["hermes:skills/bar"], undefined);

    assert.deepEqual((await discardItems(m.ctx, { name: "baz" })).copies,
      [{ key: "hermes:skills/baz", scope: "user", outcome: "removed", removal: "renders-empty" }]);
    assert.equal(existsSync(m.hermesFile("baz")), false);
    assert.deepEqual(userLock(m)["hermes:skills/baz"]!.skipped, "renders-empty");

    assert.deepEqual((await discardItems(m.ctx, { name: "qux" })).copies, [{ key: "hermes:skills/qux", scope: "user", outcome: "discarded" }]);
    assert.equal(readFileSync(m.hermesFile("qux/SKILL.md"), "utf8"), ENGINE_SKILL("qux v2\n", "qux"));
    assert.equal(userLock(m)["hermes:skills/qux"]!.partial, undefined);

    assert.deepEqual(heldMarks(m), {});
    const next = await sync(m.ctx);
    // Nothing held, nothing written: only the skip line every sync prints for an item rendering empty.
    assert.deepEqual([next.scopes[0]!.held, reportText(next)], [undefined, "skilletor: user scope\n  · hermes:skills/baz skipped (renders empty)"]);
  } finally {
    m.cleanup();
  }
});

// What discard leaves alone: a copy without local edits ("nothing", exit 0 in the CLI), an item
// neither declared nor installed (`unknown`, exit 2), a copy of another target than --target, a
// copy on a target keepLocalEdits does not name (never held: a sync overwrites its drift anyway).
test("discard: nothing for a copy without edits, unknown for no item, --target picks one copy", async () => {
  const m = machine(["claude", "hermes"]);
  try {
    await sync(m.ctx);
    assert.deepEqual(await discardItems(m.ctx, { name: "bar" }), { copies: [
      { key: "hermes:skills/bar", scope: "user", outcome: "nothing" }, { key: "skills/bar", scope: "user", outcome: "nothing" },
    ], warnings: [] });
    assert.deepEqual(await discardItems(m.ctx, { name: "nope" }), { copies: [], warnings: [], unknown: true });
    assert.deepEqual(await discardItems(m.ctx, { type: "agent", name: "foo" }), { copies: [], warnings: [], unknown: true });

    writeFileSync(m.hermesFile("foo/SKILL.md"), "mine\n");
    writeFileSync(join(m.home, ".claude/skills/foo/SKILL.md"), "mine\n");
    assert.deepEqual((await discardItems(m.ctx, { name: "foo" }, { target: "claude" })).copies, [{ key: "skills/foo", scope: "user", outcome: "nothing" }]);
    assert.equal(readFileSync(join(m.home, ".claude/skills/foo/SKILL.md"), "utf8"), "mine\n", "discard writes no copy that is not held");
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), "mine\n", "nor one of another target");
    assert.deepEqual((await discardItems(m.ctx, { name: "foo" }, { target: "hermes", scope: "user" })).copies,
      [{ key: "hermes:skills/foo", scope: "user", outcome: "discarded" }]);
  } finally {
    m.cleanup();
  }
});

// Asserts detach's contract (k311): the copy's files stay as they are, its lock entry becomes one
// without files marked detached (source, version and via kept), the hold and its mark end. Every
// sync then passes it by silently – the source moves, nothing written, nothing held, no report
// line, no hook output – while the other target's copy keeps updating; check counts no drift;
// status shows it detached. discard takes it back under skilletor, the render over it.
test("detach: the copy becomes the user's – files untouched, a file-less detached entry; syncs pass it by silently", async () => {
  const m = machine(["claude", "hermes"]);
  try {
    await sync(m.ctx);
    writeFileSync(m.hermesFile("foo/SKILL.md"), "mine\n");
    await sync(m.ctx);
    const version = userLock(m)["hermes:skills/foo"]!.version;
    const r = await detachItems(m.ctx, { name: "foo" }, { target: "hermes" });
    assert.deepEqual(r, { copies: [{ key: "hermes:skills/foo", scope: "user", outcome: "detached" }], warnings: [] });
    assert.deepEqual(userLock(m)["hermes:skills/foo"], { source: "mine", version, files: {}, detached: true });
    assert.deepEqual(heldMarks(m), {});
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), "mine\n");
    assert.equal(existsSync(m.hermesFile("foo/.gitignore")), true);

    m.skill("foo", "foo v2\n");
    const s = await sync(m.ctx);
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), "mine\n");
    assert.equal(readFileSync(join(m.home, ".claude/skills/foo/SKILL.md"), "utf8"), ENGINE_SKILL("foo v2\n"));
    assert.equal(s.scopes[0]!.held, undefined);
    assert.equal(reportText(s), "skilletor: user scope\n  ~ skills/foo (active from the next session)");
    assert.ok(s.scopes[0]!.unchanged.some((i) => i.key === "hermes:skills/foo"));
    assert.deepEqual(userLock(m)["hermes:skills/foo"], { source: "mine", version, files: {}, detached: true });
    assert.equal((await check(m.ctx, { local: true })).changed, false);

    const st = status(m.ctx).scopes[0]!;
    assert.deepEqual(st.declared.find((d) => d.key === "hermes:skills/foo"), { key: "hermes:skills/foo", source: "mine", installed: false, detached: true });
    assert.deepEqual([st.held, st.extraFiles], [undefined, undefined]);
    assert.deepEqual((await diffItems(m.ctx, { name: "foo" })).items, [], "nothing of skilletor's to compare");

    assert.deepEqual((await detachItems(m.ctx, { name: "foo" })).copies, [
      { key: "hermes:skills/foo", scope: "user", outcome: "already" }, { key: "skills/foo", scope: "user", outcome: "detached" },
    ], "without --target: every copy");
    assert.deepEqual((await discardItems(m.ctx, { name: "foo" }, { target: "hermes" })).copies,
      [{ key: "hermes:skills/foo", scope: "user", outcome: "reattached" }]);
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), ENGINE_SKILL("foo v2\n"));
    assert.equal(userLock(m)["hermes:skills/foo"]!.detached, undefined);
    assert.equal(userLock(m)["skills/foo"]!.detached, true, "the other copy stays detached");
  } finally {
    m.cleanup();
  }
});

// A detached copy says nothing in a hook, however its source moves (k311); an item that drops out
// of the config loses its mark silently – no removal reported, its files stay.
test("detach: hooks stay quiet; undeclared, the mark goes silently and the files stay", async () => {
  const m = machine(["hermes"]);
  try {
    const hermes: HookContext = { ...m.ctx, harness: "hermes", projectDir: join(m.tmp.dir, "nowhere") };
    mkdirSync(hermes.projectDir!);
    await runHook("session-start", { source: "startup" }, hermes);
    writeFileSync(m.hermesFile("foo/SKILL.md"), "mine\n");
    assert.equal((await runHook("session-start", { source: "startup" }, hermes)).systemMessage, "skilletor: 1 item(s) held (local edits)");
    assert.deepEqual((await detachItems(m.ctx, { name: "foo" })).copies, [{ key: "hermes:skills/foo", scope: "user", outcome: "detached" }]);
    m.skill("foo", "foo v2\n");
    assert.deepEqual(await runHook("session-start", { source: "startup" }, hermes), {});
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), "mine\n");

    m.config(["bar"]);
    const s = await sync(m.ctx);
    assert.deepEqual([s.scopes[0]!.removed, s.scopes[0]!.held, reportText(s)], [[], undefined, ""]);
    assert.equal(userLock(m)["hermes:skills/foo"], undefined);
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), "mine\n");
    assert.equal(existsSync(m.hermesFile("foo/.gitignore")), true);
  } finally {
    m.cleanup();
  }
});

// Review finding on k311: a detached copy whose item renders empty now is taken back by discard
// as a skip entry – apply writes nothing over it and deletes nothing (the entry owned no files),
// so the user's files stay. Asserts the disk, the lock entry and the line say exactly that (the
// line used to claim "the render written over your copy").
test("discard: a detached copy whose item renders empty now is taken back as a skip, nothing written, its files stay", async () => {
  const m = machine(["hermes"]);
  try {
    await sync(m.ctx);
    writeFileSync(m.hermesFile("foo/SKILL.md"), "mine\n");
    assert.deepEqual((await detachItems(m.ctx, { name: "foo" })).copies, [{ key: "hermes:skills/foo", scope: "user", outcome: "detached" }]);
    rmSync(join(m.src, "skills/foo/SKILL.md"));
    writeFileSync(join(m.src, "skills/foo/SKILL.md.njk"), "---\nname: foo\ndescription: foo\n---\n{% if false %}x{% endif %}\n");
    await sync(m.ctx); // passed by: still detached

    const r = await discardItems(m.ctx, { name: "foo" });
    assert.deepEqual(r, { copies: [{ key: "hermes:skills/foo", scope: "user", outcome: "reattached-empty" }], warnings: [] });
    assert.equal(discardText(r.copies),
      "hermes:skills/foo (user scope): back under skilletor; it renders empty now, so nothing was written and your files stay");
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), "mine\n");
    assert.equal(readFileSync(m.hermesFile("foo/.gitignore"), "utf8"), SKILL_GITIGNORE);
    const entry = userLock(m)["hermes:skills/foo"]!;
    assert.deepEqual(entry, { source: "mine", version: entry.version, files: {}, skipped: "renders-empty" });
  } finally {
    m.cleanup();
  }
});

// detach's other answers: a copy held while no longer declared is let go at once (the lock drops
// it, its files stay; a mark would only vanish at the next sync); a declared copy not installed
// has nothing to detach; an unknown name is unknown.
test("detach: undeclared held copy released, declared but not installed, unknown", async () => {
  const m = machine(["hermes"]);
  try {
    await sync(m.ctx);
    writeFileSync(m.hermesFile("foo/SKILL.md"), "mine\n");
    m.config(["bar", "baz"]);
    await sync(m.ctx);
    assert.deepEqual((await detachItems(m.ctx, { name: "foo" })).copies, [{ key: "hermes:skills/foo", scope: "user", outcome: "released" }]);
    assert.equal(userLock(m)["hermes:skills/foo"], undefined);
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), "mine\n");
    assert.deepEqual(heldMarks(m), {});
    assert.deepEqual((await detachItems(m.ctx, { name: "baz" })).copies, [{ key: "hermes:skills/baz", scope: "user", outcome: "not-installed" }]);
    assert.deepEqual(await detachItems(m.ctx, { name: "nope" }), { copies: [], warnings: [], unknown: true });
  } finally {
    m.cleanup();
  }
});

// Leftovers of part 1 (k311): a wholly missing skill is "missing" in status as in the sync report
// (JSON `missing`); Finder's and Explorer's droppings (.DS_Store, Thumbs.db, desktop.ini) are no
// local edit anywhere – not in the held line, not in status' extraFiles, not in diff.
test("status says missing; .DS_Store, Thumbs.db and desktop.ini are listed nowhere", async () => {
  const m = machine(["hermes"]);
  try {
    await sync(m.ctx);
    for (const f of [".DS_Store", "Thumbs.db", "desktop.ini", "sub/.DS_Store"]) {
      mkdirSync(join(m.hermesFile("bar"), f, ".."), { recursive: true });
      writeFileSync(m.hermesFile(`bar/${f}`), "x");
    }
    assert.equal(status(m.ctx).scopes[0]!.extraFiles, undefined);
    assert.deepEqual((await diffItems(m.ctx, { name: "bar" })).items, []);
    writeFileSync(m.hermesFile("bar/SKILL.md"), "mine\n");
    const s = await sync(m.ctx);
    assert.deepEqual(s.scopes[0]!.held!.map((h) => h.paths), [[{ path: ".hermes/skills/bar/SKILL.md", change: "modified" }]]);
    assert.deepEqual(status(m.ctx).scopes[0]!.held, [{ key: "hermes:skills/bar", paths: [{ path: ".hermes/skills/bar/SKILL.md", change: "modified" }] }]);
    assert.doesNotMatch((await diffItems(m.ctx, { name: "bar" })).items[0]!.diff, /DS_Store|Thumbs|desktop/);

    rmSync(m.hermesFile("foo"), { recursive: true });
    assert.deepEqual(status(m.ctx).scopes[0]!.held!.find((h) => h.key === "hermes:skills/foo"), {
      key: "hermes:skills/foo", missing: true,
      paths: [{ path: ".hermes/skills/foo/.gitignore", change: "deleted" }, { path: ".hermes/skills/foo/SKILL.md", change: "deleted" }],
    });
  } finally {
    m.cleanup();
  }
});

// The promise to every other user (k311): a target keepLocalEdits does not name, and no discard
// or detach run, behaves byte for byte as before part 2 – the report text, the lock's bytes (no
// new field), the JSON report's keys. The literals are what 0.11.4 printed and wrote.
test("unchanged without keepLocalEdits and the new commands: report text, lock bytes and JSON keys as before", async () => {
  const m = machine(["claude"]);
  try {
    await sync(m.ctx);
    writeFileSync(join(m.home, ".claude/skills/foo/SKILL.md"), "mine\n");
    writeFileSync(join(m.home, ".claude/skills/foo/notes.md"), "mine\n");
    m.skill("foo", "foo v2\n");
    m.config(["foo"]);
    const r = await sync(m.ctx);
    assert.equal(reportText(r), [
      "skilletor: user scope",
      "  ~ skills/foo (active from the next session)",
      "  - skills/bar (removed)",
      "  overwrote local change: skills/foo/SKILL.md",
    ].join("\n"));
    assert.deepEqual(Object.keys(r.scopes[0]!).sort(), ["added", "conflicts", "overwritten", "removed", "scope", "skipped", "trustRequests", "unchanged", "updated", "warnings"]);
    const h = (s: string) => hashBuffer(Buffer.from(s));
    assert.equal(readFileSync(join(m.home, ".claude/skilletor.lock.json"), "utf8"), JSON.stringify({ "skills/foo": {
      source: "mine", version: userLock(m)["skills/foo"]!.version,
      files: { "skills/foo/.gitignore": h(SKILL_GITIGNORE), "skills/foo/SKILL.md": h(ENGINE_SKILL("foo v2\n")) },
    } }, null, 2) + "\n");
    assert.deepEqual(Object.keys(status(m.ctx).scopes[0]!).sort(), ["bundles", "declared", "orphans", "scope", "sourceVersions", "targets", "trustRequests", "wildcards"]);
    assert.equal(existsSync(join(m.ctx.stateRoot, "held.json")), false);
  } finally {
    m.cleanup();
  }
});

// ---- a root not in resolved spelling (k312) ----------------------------------------------------

// The Windows CI run of 114-hermes-upgrade (k312): the recorded Hermes home came back as
// `C:\…\home/hermes-a`, mixed separators, and `status` died with "path escapes target" – the
// read-only edit checks took the root as given, where `apply` resolves it first. A trailing
// separator or a `.` segment is the same flaw on POSIX: a root that `resolve` respells. Asserts that
// each of them answers for such a root exactly what it answers for the resolved one, and that the
// answer is not empty – an edit, an added file, a render the disk differs from.
test("localEdits, heldEdits, wouldHold, renderVsDisk: a root in another spelling answers as the resolved one (k312)", () => {
  const t = installed();
  try {
    writeFileSync(join(t.dir, "skills/foo/SKILL.md"), "mine\n");
    writeFileSync(join(t.dir, "skills/foo/notes.md"), "learned\n");
    const entry = readLock(t.lockFile)["hermes:skills/foo"]!;
    const output = item("hermes", "skill", "foo", V2).output;
    const key = "hermes:skills/foo";
    const answers = (root: string) => ({
      localEdits: localEdits(key, root, entry),
      heldEdits: heldEdits(key, root, entry, output),
      wouldHold: wouldHold(key, root, entry, output),
      renderVsDisk: renderVsDisk(key, root, entry, output).map((d) => [d.path, d.render?.toString(), d.disk?.toString()]),
    });
    const want = answers(t.dir);
    assert.deepEqual(want.localEdits, [{ path: "skills/foo/SKILL.md", change: "modified" }, { path: "skills/foo/notes.md", change: "added" }]);
    assert.deepEqual(want.wouldHold, want.localEdits);
    assert.deepEqual(want.renderVsDisk, [["skills/foo/SKILL.md", "two\n", "mine\n"], ["skills/foo/notes.md", undefined, "learned\n"]]);
    for (const root of [`${t.dir}/`, `${t.dir}/./`, `${t.dir}/../${basename(t.dir)}`]) assert.deepEqual(answers(root), want, root);
  } finally {
    t.tmp.cleanup();
  }
});

// The CLI's end of it (114-hermes-upgrade on Windows, k312): a run without $HERMES_HOME takes the
// Hermes home from the state's record, as written. Recorded in another spelling, status, diff and
// discard answer as for the resolved one – the held copy named with its paths, its diff, its
// discard – and status still names the entries an orphan once Hermes is no target.
test("status, diff, discard: a recorded Hermes home in another spelling is the same home (k312)", async () => {
  const m = machine(["hermes"]);
  try {
    await sync(m.ctx);
    writeFileSync(m.hermesFile("foo/SKILL.md"), ENGINE_SKILL("line 1\nmine\nline 3\n"));
    new State(m.ctx.stateRoot).putHermesHome(`${m.hermesHome}/`);
    const ctx: HookContext = { ...m.ctx, hermesHome: undefined }; // no $HERMES_HOME either (test/setup.ts)
    const held = [{ key: "hermes:skills/foo", paths: [{ path: ".hermes/skills/foo/SKILL.md", change: "modified" }] }];
    assert.deepEqual(status(ctx).scopes[0]!.held, held);
    const d = await diffItems(ctx, { name: "foo" });
    assert.deepEqual([d.items.map((i) => i.key), d.warnings], [["hermes:skills/foo"], []]);
    assert.match(d.items[0]!.diff, /^-line 2\n\+mine$/m);
    assert.deepEqual(await discardItems(ctx, { name: "foo" }), { copies: [{ key: "hermes:skills/foo", scope: "user", outcome: "discarded" }], warnings: [] });
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), ENGINE_SKILL("line 1\nline 2\nline 3\n"));

    // Hermes no target any more (114): its entries are orphans under the recorded home.
    writeFileSync(m.hermesFile("foo/SKILL.md"), "mine\n");
    writeFileSync(join(m.home, ".claude", "skilletor.json"), JSON.stringify({
      targets: ["claude"], sources: { mine: { local: resolvePath(m.src) } }, install: { skills: ["foo@mine", "bar@mine"] },
    }));
    const st = status(ctx).scopes[0]!;
    assert.deepEqual(st.orphans, ["hermes:skills/bar", "hermes:skills/foo"]);
    assert.deepEqual(st.held, [{ key: "hermes:skills/foo", paths: [{ path: ".hermes/skills/foo/SKILL.md", change: "modified" }] }]);
  } finally {
    m.cleanup();
  }
});

// The move from a recorded Hermes home in another spelling (k312): the old home's edited copy is
// checked there, not refused as a path outside it; it stays, the rest moves.
test("another Hermes home: a recorded old home in another spelling keeps its edited copy (k312)", async () => {
  const m = machine();
  try {
    await sync(m.ctx);
    writeFileSync(m.hermesFile("foo/SKILL.md"), "mine\n");
    new State(m.ctx.stateRoot).putHermesHome(`${m.hermesHome}/`);
    const b = join(m.tmp.dir, "home-b");
    mkdirSync(b);
    const r = await sync({ ...m.ctx, hermesHome: b });
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), "mine\n");
    assert.equal(existsSync(m.hermesFile("bar")), false);
    assert.match(r.scopes[0]!.warnings.join("\n"), /: 1 item\(s\) removed from the old home, 1 item\(s\) with local edits left there as they are \(hermes:skills\/foo\)/);
  } finally {
    m.cleanup();
  }
});

// ---- release review of 0.12.0 (k322) ------------------------------------------------------------

/** Marks the user lock's entry of `key` partial, as a sync that stopped inside the item leaves it. */
function markPartial(m: ReturnType<typeof machine>, key: string): void {
  const lockFile = join(m.home, ".claude/skilletor.lock.json");
  const lock = JSON.parse(readFileSync(lockFile, "utf8"));
  lock[key].partial = true;
  writeFileSync(lockFile, JSON.stringify(lock));
}

// An edited file of a partial entry is never deleted without a word: another Hermes home leaves the
// item in the old one, and an uninstall holds it (status says so, discard removes it). A partial
// entry without an edit – a stopped sync's own work, a file still missing – goes as before.
test("k322: a partial entry with an edit survives a Hermes home move and an uninstall; one without goes", async () => {
  const m = machine();
  try {
    await sync(m.ctx);
    writeFileSync(m.hermesFile("foo/SKILL.md"), "mine\n");
    rmSync(m.hermesFile("bar/SKILL.md"));
    markPartial(m, "hermes:skills/foo");
    markPartial(m, "hermes:skills/bar");
    m.config([]);
    const r = await sync(m.ctx);
    assert.deepEqual(r.scopes[0]!.removed.map((i) => i.key), ["hermes:skills/bar"]);
    assert.deepEqual(r.scopes[0]!.held?.map((h) => [h.key, h.removal]), [["hermes:skills/foo", "undeclared"]]);
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), "mine\n");
    assert.deepEqual(status(m.ctx).scopes[0]!.held?.map((h) => h.key), ["hermes:skills/foo"]);

    const b = join(m.tmp.dir, "home-b");
    mkdirSync(b);
    const moved = await sync({ ...m.ctx, hermesHome: b });
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), "mine\n");
    assert.match(moved.scopes[0]!.warnings.join("\n"), /1 item\(s\) with local edits left there as they are \(hermes:skills\/foo\)/);
  } finally {
    m.cleanup();
  }
  const d = machine();
  try {
    await sync(d.ctx);
    writeFileSync(d.hermesFile("foo/SKILL.md"), "mine\n");
    markPartial(d, "hermes:skills/foo");
    d.config(["bar"]);
    assert.deepEqual((await discardItems(d.ctx, { name: "foo" })).copies,
      [{ key: "hermes:skills/foo", scope: "user", outcome: "removed", removal: "undeclared" }]);
    assert.equal(existsSync(d.hermesFile("foo")), false);
  } finally {
    d.cleanup();
  }
});

// The hold kept v2 out while the sync recorded v2 as read. The user puts the file back – or the
// archived skill – so nothing holds v1 any more: check asks for the one sync that installs v2, and
// SessionStart runs it. While the edit stands, check stays quiet. A git source would say
// "unchanged" here; `local: true` leaves the local source out the same way.
test("k322: check asks for a sync once a held item's edits are undone, and then no more", async () => {
  const m = machine();
  const due = async () => (await check(m.ctx, { local: true })).declaredChanged;
  try {
    await sync(m.ctx);
    const v1 = readFileSync(m.hermesFile("foo/SKILL.md"));
    writeFileSync(m.hermesFile("foo/SKILL.md"), "mine\n");
    mkdirSync(m.hermesFile(".archive"));
    renameSync(m.hermesFile("bar"), m.hermesFile(".archive/bar"));
    m.skill("foo", "foo v2\n");
    m.skill("bar", "bar v2\n");
    await sync(m.ctx);
    assert.equal(await due(), undefined, "held: waits for the user");

    writeFileSync(m.hermesFile("foo/SKILL.md"), v1);
    assert.deepEqual(await due(), ["user"], "the edit undone");
    await sync(m.ctx, { ifChanged: true });
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), ENGINE_SKILL("foo v2\n"));
    assert.equal(await due(), undefined);

    renameSync(m.hermesFile(".archive/bar"), m.hermesFile("bar"));
    assert.deepEqual(await due(), ["user"], "the archived skill back");
    await sync(m.ctx, { ifChanged: true });
    assert.equal(readFileSync(m.hermesFile("bar/SKILL.md"), "utf8"), ENGINE_SKILL("bar v2\n", "bar"));
    assert.equal(await due(), undefined);

    // No longer declared, its source gone from the config with it: the removal needs neither.
    writeFileSync(m.hermesFile("foo/SKILL.md"), "mine\n");
    m.config([], { sources: {} });
    await sync(m.ctx);
    assert.equal(await due(), undefined);
    writeFileSync(m.hermesFile("foo/SKILL.md"), ENGINE_SKILL("foo v2\n"));
    assert.deepEqual(await due(), ["user"]);
    await sync(m.ctx, { ifChanged: true });
    assert.equal(existsSync(m.hermesFile("foo")), false);
    assert.equal(await due(), undefined);
  } finally {
    m.cleanup();
  }
});

// The sync check asked for cannot update the item: with its source read (a template error) that
// one try is all, the mark goes; with its source out of reach the mark stays, so the next session
// tries again – the update the hold kept out is not lost.
test("k322: edits undone while the item cannot render cost one sync; while its source is away, one per session", async () => {
  const m = machine();
  const due = async () => (await check(m.ctx, { local: true })).declaredChanged;
  try {
    await sync(m.ctx);
    const v1 = readFileSync(m.hermesFile("foo/SKILL.md"));
    writeFileSync(m.hermesFile("foo/SKILL.md"), "mine\n");
    m.skill("foo", "foo v2\n");
    await sync(m.ctx);
    writeFileSync(m.hermesFile("foo/SKILL.md"), v1);
    renameSync(m.src, `${m.src}-away`);
    await sync(m.ctx);
    assert.deepEqual(await due(), ["user"], "source away: still due");
    renameSync(`${m.src}-away`, m.src);
    const good = join(m.src, "skills/foo/SKILL.md");
    rmSync(good);
    writeFileSync(`${good}.njk`, "---\nname: foo\ndescription: foo\n---\n{{ vars.nope }}\n");
    await sync(m.ctx);
    assert.equal(await due(), undefined, "tried with its source at hand");
    assert.deepEqual(readFileSync(m.hermesFile("foo/SKILL.md")), v1);
  } finally {
    m.cleanup();
  }
});

// A directory where a file of the item belongs blocks the whole item, force or not (spec §6.3):
// discard wrote nothing, so it says so, keeps the hold and its mark, and fails (exit 1) – for a
// held copy and for a detached one, whose entry stays detached.
test("k322: discard of a copy blocked by a directory is not a success: blocked, the hold kept", async () => {
  const m = machine();
  try {
    await sync(m.ctx);
    writeFileSync(m.hermesFile("foo/.gitignore"), "mine\n");
    writeFileSync(m.hermesFile("foo/notes.md"), "learned\n");
    rmSync(m.hermesFile("foo/SKILL.md"));
    mkdirSync(m.hermesFile("foo/SKILL.md"));
    await sync(m.ctx);
    const marks = heldMarks(m);
    const lock = userLock(m);
    const blocked = { key: "hermes:skills/foo", scope: "user", outcome: "blocked", blockedBy: [".hermes/skills/foo/SKILL.md"] };
    const r = await discardItems(m.ctx, { name: "foo" });
    assert.deepEqual(r, { copies: [blocked], warnings: [] });
    assert.equal(discardText(r.copies), "hermes:skills/foo (user scope): not discarded, nothing written: " +
      ".hermes/skills/foo/SKILL.md is not a file (move or remove it yourself, then run it again)");
    assert.equal(copyFailed(r.copies[0]!), true, "exit 1");
    assert.equal(readFileSync(m.hermesFile("foo/.gitignore"), "utf8"), "mine\n");
    assert.deepEqual([Object.keys(marks), heldMarks(m), userLock(m)], [["hermes:skills/foo"], marks, lock]);

    await detachItems(m.ctx, { name: "foo" });
    assert.deepEqual((await discardItems(m.ctx, { name: "foo" })).copies, [blocked]);
    assert.equal(userLock(m)["hermes:skills/foo"]!.detached, true);

    rmSync(m.hermesFile("foo/SKILL.md"), { recursive: true });
    assert.deepEqual((await discardItems(m.ctx, { name: "foo" })).copies.map((c) => c.outcome), ["reattached"]);
  } finally {
    m.cleanup();
  }
});

// A file item's file is not at its key's path: `.local.` in front (spec §6.4), `.toml` for a Codex
// agent. diff names the file that is there, never a cut-off name.
test("k322: diff names an agent's and a rule's installed file", async () => {
  const m = machine(["claude", "codex"], { keepLocalEdits: true });
  try {
    mkdirSync(join(m.src, "agents"));
    writeFileSync(join(m.src, "agents/longname.md"), "---\nname: longname\ndescription: d\n---\nbody\n");
    mkdirSync(join(m.src, "rules"));
    writeFileSync(join(m.src, "rules/perl.md"), "strict\n");
    m.config([], { keepLocalEdits: true, install: { agents: ["longname@mine"], rules: ["perl@mine"] } });
    await sync(m.ctx);
    writeFileSync(join(m.home, ".claude/agents/.local.longname.md"), "mine\n");
    writeFileSync(join(m.home, ".claude/rules/.local.perl.md"), "mine\n");
    writeFileSync(join(m.home, ".codex/agents/.local.longname.toml"), "mine = 1\n");
    const heads = async (name: string) => (await diffItems(m.ctx, { name })).items.map((i) => i.diff.split("\n").slice(0, 3)).sort();
    assert.deepEqual(await heads("longname"), [
      ["# agents/longname (user scope): a/ is the current render, b/ the files in agents/.local.longname.md", "--- a/.local.longname.md", "+++ b/.local.longname.md"],
      ["# codex:agents/longname (user scope): a/ is the current render, b/ the files in .codex/agents/.local.longname.toml", "--- a/.local.longname.toml", "+++ b/.local.longname.toml"],
    ]);
    assert.deepEqual(await heads("perl"), [
      ["# rules/perl (user scope): a/ is the current render, b/ the files in rules/.local.perl.md", "--- a/.local.perl.md", "+++ b/.local.perl.md"],
    ]);
  } finally {
    m.cleanup();
  }
});
