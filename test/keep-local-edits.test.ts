// Local edits kept (k309, agent-developer k38): an installed item of a target named in
// `keepLocalEdits` (default ["hermes"]) whose files differ from the lock is held – nothing of it
// written or deleted, its lock entry as it was – reported by sync, status and the hooks, never
// counted as drift by check, and shown by `skilletor diff`. Every other target keeps today's
// behaviour: its local drift is overwritten and named.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve as resolvePath } from "node:path";
import { makeTmpDir } from "./helpers/tmp.ts";
import { apply, type ApplyOptions, type PlanItem } from "../src/apply.ts";
import { ConfigError, loadConfig, type ItemType } from "../src/config.ts";
import { hashBuffer } from "../src/fsutil.ts";
import { readLock } from "../src/lock.ts";
import { check, diffItems, status, sync, type EngineContext } from "../src/engine.ts";
import { reportHook, reportText } from "../src/report.ts";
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

test("apply: a deleted file, and a file the lock does not know in the skill's directory, hold it too", () => {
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

// A file at an output path the lock does not own is a conflict elsewhere; in a kept item's own
// directory it is an edit like any other, and the hold says so instead.
test("apply: an unowned file at a path the render now has is an added file of the held item, not a conflict", () => {
  const t = installed();
  try {
    writeFileSync(join(t.dir, "skills/foo/new.md"), "mine\n");
    const res = apply([item("hermes", "skill", "foo", { ...V1, "skills/foo/new.md": "theirs\n" })], hermesKeeps(t.dir));
    assert.deepEqual(res.held, [{ key: "hermes:skills/foo", paths: [{ path: "skills/foo/new.md", change: "added" }], sourceMoved: true }]);
    assert.deepEqual(res.conflicts, []);
    assert.equal(t.read("skills/foo/new.md"), "mine\n");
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
// edit from that sync's own half-done work, so the next sync finishes the item as before.
test("apply: a partial lock entry is never held", () => {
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
        "the source is unchanged — kept until you decide: skilletor diff foo shows the edits, " +
        "skilletor sync --force discards them (and overwrites every other conflict)",
    ].join("\n"));
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), ENGINE_SKILL("line 1\nmine\nline 3\n"));

    const again = await sync(m.ctx);
    assert.equal(again.scopes[0]!.held![0]!.announce, undefined, "reported before: not announced");
    assert.match(reportText(again), /held \(local edits\): hermes:skills\/foo/); // the CLI says it every time

    m.skill("foo", "line 1\nline 2\nline 3\nline 4\n");
    const moved = await sync(m.ctx);
    assert.deepEqual([moved.scopes[0]!.held![0]!.sourceMoved, moved.scopes[0]!.held![0]!.announce], [true, true]);
    assert.match(reportText(moved), /; the source changed too — not updated until you decide: skilletor diff foo shows the edits, /);
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), ENGINE_SKILL("line 1\nmine\nline 3\n"));
    assert.equal((await sync(m.ctx)).scopes[0]!.held![0]!.announce, undefined);

    // --force: the edit goes, overwritten as before; the next sync holds nothing.
    const forced = await sync(m.ctx, { force: true });
    assert.equal(forced.scopes[0]!.held, undefined);
    assert.deepEqual(forced.scopes[0]!.overwritten, [{ path: ".hermes/skills/foo/SKILL.md" }]);
    assert.equal(readFileSync(m.hermesFile("foo/SKILL.md"), "utf8"), ENGINE_SKILL("line 1\nline 2\nline 3\nline 4\n"));
    assert.equal(existsSync(m.hermesFile("foo/notes.md")), true, "a file the render lacks is never deleted");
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
// status shows it. `sync --force` removes it.
test("uninstalled while held: not removed, reported, no drift for check, shown by status", async () => {
  const m = machine();
  try {
    await sync(m.ctx);
    writeFileSync(m.hermesFile("foo/SKILL.md"), "mine\n");
    m.config(["bar"]);
    const r = await sync(m.ctx);
    assert.deepEqual(r.scopes[0]!.removed, []);
    assert.deepEqual(r.scopes[0]!.held!.map((h) => [h.key, h.removal, h.announce]), [["hermes:skills/foo", "undeclared", true]]);
    assert.match(reportText(r), /^ {2}held \(local edits\): hermes:skills\/foo — \.hermes\/skills\/foo\/SKILL\.md modified; no longer declared — not removed until you decide: skilletor sync --force removes it with its edits \(and overwrites every other conflict\)$/m);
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
        "Show the edits: skilletor diff foo. Who made them and when: hermes curator ledger --skill foo",
      "- skilletor keeps held items as they are, without updates, until the user decides. Tell the user about them and let them " +
        "decide; do not revert, merge or discard the edits yourself. Discarding them is: skilletor sync --force (it also overwrites every other conflict)",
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
    assert.match(context, /^- held \(local edits\) in user scope: skill foo@mine — skills\/foo\/SKILL\.md modified; the source is unchanged\. Show the edits: skilletor diff foo\n- skilletor keeps held items/);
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
    assert.deepEqual(await diffItems(m.ctx, { name: "nope" }), { items: [], warnings: [], unknown: true });
    assert.deepEqual(await diffItems(m.ctx, { type: "agent", name: "foo" }), { items: [], warnings: [], unknown: true });
  } finally {
    m.cleanup();
  }
});
