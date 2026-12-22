// Black-box test of the built CLI bundle: build it, run it, assert on its output.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { buildTo } from "../scripts/bundle.mjs";
import { claudeOnlyEnv, homeEnv } from "./helpers/harness.ts";
import { makeTmpDir, type TmpDir } from "./helpers/tmp.ts";

let tmp: TmpDir;
// This checkout's bundle, built once into the temp dir.
let bundle: string;
// k123: the cwd of a spawn that names none – an empty directory outside git, so a command or
// hook without --project-dir or a cwd of its own never takes this checkout, whose
// .claude/skilletor.json is real, as its project.
let noProject: string;

before(async () => {
  tmp = makeTmpDir();
  bundle = join(tmp.dir, "skilletor.mjs");
  buildTo(bundle);
  noProject = join(tmp.dir, "no-project");
  mkdirSync(noProject);
});

after(() => tmp.cleanup());

function runCli(args: string[], env?: NodeJS.ProcessEnv, input?: string, cwd?: string) {
  return spawnSync(process.execPath, [bundle, ...args], { encoding: "utf8", env: env ?? process.env, input, cwd: cwd ?? noProject });
}

test("--version prints the package version", () => {
  const r = runCli(["--version"]);
  assert.equal(r.status, 0);
  assert.match(r.stdout.trim(), /^\d+\.\d+\.\d+/);
});

test("--help prints usage including the program name", () => {
  const r = runCli(["--help"]);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /skilletor/);
  assert.match(r.stdout, /usage/i);
});

// The usage text must track the dispatcher: every command in run()'s switch and
// every flag parseFlags accepts is listed. `hook` is internal (plugin hooks only).
test("--help lists every dispatched command and parsed flag, nothing 'coming soon'", () => {
  const src = readFileSync(new URL("../src/cli.ts", import.meta.url), "utf8");
  const commands = [...src.matchAll(/case "([a-z-]+)":/g)].map((m) => m[1]!).filter((c) => c !== "hook");
  const flags = [...src.matchAll(/a === "(--[a-z-]+)"/g)].map((m) => m[1]!);
  assert.ok(commands.length >= 9, `expected to find the dispatcher cases, got ${commands.join(",")}`);
  assert.ok(flags.length >= 5, `expected to find parseFlags literals, got ${flags.join(",")}`);

  const out = runCli(["--help"]).stdout;
  for (const c of commands) assert.match(out, new RegExp(`^  ${c}\\b`, "m"), `usage misses command ${c}`);
  for (const f of flags) assert.match(out, new RegExp(`${f}(?![a-z-])`), `usage misses flag ${f}`);
  for (const sub of ["source list", "source remove <name>"]) assert.ok(out.includes(sub), `usage misses ${sub}`);
  assert.doesNotMatch(out, /coming soon/i);
  assert.doesNotMatch(out, /^  hook\b/m);
});

test("no arguments prints usage", () => {
  const r = runCli([]);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /usage/i);
});

test("an unknown command exits non-zero with a message", () => {
  for (const args of [["frobnicate"], ["frobnicate", "--json"], ["constructor", "--json"]]) {
    const r = runCli(args);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /unknown command/i);
  }
  const sub = runCli(["source", "toString", "--json"]);
  assert.equal(sub.status, 2);
  assert.match(sub.stderr, /usage: source list \| source remove/);
});

// k34: wildcard install through the real binary, with HOME in a temp dir.
test("install 'rule:*@src' and status text marks wildcard items", () => {
  const home = join(tmp.dir, "wild-home");
  const proj = join(tmp.dir, "wild-proj");
  const src = join(tmp.dir, "wild-src");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(proj, { recursive: true });
  mkdirSync(join(src, "rules"), { recursive: true });
  writeFileSync(join(src, "rules", "r1.md"), "---\ndescription: r1\n---\nR1\n");
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({ sources: { shared: { local: src } } }));
  const env = claudeOnlyEnv(home);
  const common = ["--project-dir", proj];

  const bare = runCli(["install", "*@shared", ...common], env);
  assert.notEqual(bare.status, 0);
  assert.match(bare.stderr, /type prefix/);

  const ok = runCli(["install", "rule:*@shared", ...common], env);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /\+ rules\/r1/);

  const st = runCli(["status", "--scope", "user", ...common], env);
  assert.equal(st.status, 0, st.stderr);
  assert.match(st.stdout, /rules\/r1 @shared via \*@shared/);
  assert.match(st.stdout, /\* rules\/\* @shared \(1 installed\)/);
});

// k71: an entry a sync that stopped midway left partial. Asserts: status names it in text
// and JSON, so a user sees why the next sync has work to do.
test("status marks an item the last sync left partial", () => {
  const home = join(tmp.dir, "partial-home");
  const proj = join(tmp.dir, "partial-proj");
  const src = join(tmp.dir, "partial-src");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(proj, { recursive: true });
  mkdirSync(join(src, "skills", "foo"), { recursive: true });
  writeFileSync(join(src, "skills", "foo", "SKILL.md"), "---\nname: foo\ndescription: foo\n---\nFOO\n");
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({ sources: { shared: { local: src } } }));
  const env = claudeOnlyEnv(home);
  const common = ["--project-dir", proj];
  const ok = runCli(["install", "foo@shared", ...common], env);
  assert.equal(ok.status, 0, ok.stderr);
  const lockFile = join(home, ".claude", "skilletor.lock.json");
  const lock = JSON.parse(readFileSync(lockFile, "utf8"));
  lock["skills/foo"].partial = true;
  writeFileSync(lockFile, JSON.stringify(lock));

  const st = runCli(["status", "--scope", "user", ...common], env);
  assert.equal(st.status, 0, st.stderr);
  assert.match(st.stdout, /^ {2}✓ skills\/foo @shared \(partial: the last sync stopped midway\)$/m);
  const json = runCli(["status", "--scope", "user", "--json", ...common], env);
  assert.equal(JSON.parse(json.stdout).scopes[0].declared[0].partial, true);
});

// k309: a Hermes skill edited in place through the real binary. Asserts the CLI surface of a
// hold: sync names it (text and JSON) and leaves the edit, status marks it, `diff` prints the
// render against the disk (exit 0), prints nothing for an item not held (exit 0), and refuses an
// unknown item or type (exit 2, stderr only).
test("k309: sync holds an edited Hermes skill; status marks it; diff shows it, exits 0/2", () => {
  const home = join(tmp.dir, "k309-home");
  const src = join(tmp.dir, "k309-src");
  mkdirSync(join(home, ".claude"), { recursive: true });
  for (const n of ["foo", "bar"]) {
    mkdirSync(join(src, "skills", n), { recursive: true });
    writeFileSync(join(src, "skills", n, "SKILL.md"), `---\nname: ${n}\ndescription: ${n}\n---\none\ntwo\n`);
  }
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({
    targets: ["hermes"], sources: { s: { local: src } }, install: { skills: ["foo@s", "bar@s"] },
  }));
  const env = claudeOnlyEnv(home, { HERMES_HOME: join(home, ".hermes") });
  const pd = ["--project-dir", home];
  assert.equal(runCli(["sync", ...pd], env).status, 0);
  const edited = "---\nname: foo\ndescription: foo\n---\none\nmine\n";
  writeFileSync(join(home, ".hermes/skills/foo/SKILL.md"), edited);

  const s = runCli(["sync", ...pd], env);
  assert.equal(s.status, 0, s.stderr);
  assert.equal(s.stdout, "skilletor: user scope\n  held (local edits): hermes:skills/foo — .hermes/skills/foo/SKILL.md modified; " +
    "the source is unchanged — kept until you decide: skilletor diff foo shows the edits; to discard them: " +
    "skilletor discard foo --target hermes --scope user; to keep them as your own copy, without updates: " +
    "skilletor detach foo --target hermes --scope user\n");
  const j = JSON.parse(runCli(["sync", "--json", ...pd], env).stdout);
  assert.deepEqual(j.scopes[0].held, [{
    key: "hermes:skills/foo", type: "skill", name: "foo", source: "s", target: "hermes",
    paths: [{ path: ".hermes/skills/foo/SKILL.md", change: "modified" }], sourceMoved: false,
  }]);
  assert.equal(readFileSync(join(home, ".hermes/skills/foo/SKILL.md"), "utf8"), edited);

  const st = runCli(["status", ...pd], env);
  assert.match(st.stdout, /^ {2}✓ hermes:skills\/foo @s \(held \(local edits\): \.hermes\/skills\/foo\/SKILL\.md modified\)$/m);
  assert.match(st.stdout, /^ {2}✓ hermes:skills\/bar @s$/m);
  assert.deepEqual(JSON.parse(runCli(["status", "--json", ...pd], env).stdout).scopes[0].held,
    [{ key: "hermes:skills/foo", paths: [{ path: ".hermes/skills/foo/SKILL.md", change: "modified" }] }]);

  const d = runCli(["diff", "foo", ...pd], env);
  assert.deepEqual([d.status, d.stderr], [0, ""]);
  assert.equal(d.stdout, [
    "# hermes:skills/foo (user scope): a/ is the current render, b/ the files in .hermes/skills/foo",
    "--- a/SKILL.md", "+++ b/SKILL.md", "@@ -3,4 +3,4 @@", " description: foo", " ---", " one", "-two", "+mine", "",
  ].join("\n"));
  assert.deepEqual([runCli(["diff", "skill:foo", "--scope", "user", ...pd], env).stdout], [d.stdout]);
  const bar = runCli(["diff", "bar", ...pd], env);
  assert.deepEqual([bar.status, bar.stdout, bar.stderr], [0, "", ""]);
  const none = runCli(["diff", "nope", ...pd], env);
  assert.deepEqual([none.status, none.stdout, none.stderr], [2, "", "skilletor: no item nope is declared or installed\n"]);
  const agent = runCli(["diff", "agent:foo", "--scope", "user", ...pd], env);
  assert.deepEqual([agent.status, agent.stderr], [2, "skilletor: no item agent:foo is declared or installed in the user scope\n"]);
  const type = runCli(["diff", "bogus:foo", ...pd], env);
  assert.deepEqual([type.status, type.stdout, type.stderr], [2, "", "skilletor: diff: unknown item type bogus in bogus:foo (skill, agent or rule)\n"]);
  assert.equal(readFileSync(join(home, ".hermes/skills/foo/SKILL.md"), "utf8"), edited, "diff writes nothing");

  // k310: a file only the disk has, alone, holds nothing; status shows it all the same.
  writeFileSync(join(home, ".hermes/skills/bar/notes.md"), "notes\n");
  assert.match(runCli(["status", ...pd], env).stdout, /^ {2}✓ hermes:skills\/bar @s \(local edits, not held: \.hermes\/skills\/bar\/notes\.md added\)$/m);
  assert.deepEqual(JSON.parse(runCli(["status", "--json", ...pd], env).stdout).scopes[0].extraFiles,
    [{ key: "hermes:skills/bar", paths: [".hermes/skills/bar/notes.md"] }]);
});

// k311: discard and detach through the real binary. Asserts the CLI surface: one line per copy of
// the item in the chosen scopes; `nothing to discard` with exit 0 for a copy without local edits
// (and alone when --target leaves no copy); exit 2 for an unknown item, a bad --target, a missing
// operand and an option either command does not take; detach leaves the files, a later sync passes
// the copy by and status marks it detached; status says "missing" for a skill whose directory is
// gone, as the sync report does.
test("k311: discard and detach – a line per copy, nothing to discard, exits 0/2, --target, status detached and missing", () => {
  const home = join(tmp.dir, "k311-home");
  const src = join(tmp.dir, "k311-src");
  mkdirSync(join(home, ".claude"), { recursive: true });
  const skill = (n: string, body: string) => {
    mkdirSync(join(src, "skills", n), { recursive: true });
    writeFileSync(join(src, "skills", n, "SKILL.md"), `---\nname: ${n}\ndescription: ${n}\n---\n${body}`);
  };
  skill("foo", "one\n");
  skill("bar", "one\n");
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({
    targets: ["claude", "hermes"], sources: { s: { local: src } }, install: { skills: ["foo@s", "bar@s"] },
  }));
  const env = claudeOnlyEnv(home, { HERMES_HOME: join(home, ".hermes") });
  const pd = ["--project-dir", home];
  const cli = (...args: string[]) => {
    const r = runCli([...args, ...pd], env);
    return [r.status, r.stdout, r.stderr];
  };
  assert.equal(runCli(["sync", ...pd], env).status, 0);
  const foo = join(home, ".hermes/skills/foo/SKILL.md");
  writeFileSync(foo, "mine\n");
  writeFileSync(join(home, ".hermes/skills/foo/notes.md"), "notes\n");

  assert.deepEqual(cli("discard", "bar"),
    [0, "hermes:skills/bar (user scope): nothing to discard\nskills/bar (user scope): nothing to discard\n", ""]);
  assert.deepEqual(cli("discard", "foo", "--target", "codex"), [0, "nothing to discard\n", ""]);
  assert.deepEqual(cli("discard", "nope"), [2, "", "skilletor: no item nope is declared or installed\n"]);
  assert.deepEqual(cli("detach", "agent:foo", "--scope", "user"), [2, "", "skilletor: no item agent:foo is declared or installed in the user scope\n"]);
  assert.deepEqual(cli("discard", "foo", "--target", "bogus"), [2, "", "skilletor: invalid --target: bogus (claude, codex or hermes)\n"]);
  assert.deepEqual(cli("detach"), [2, "", "skilletor: detach needs an item ([type:]name)\n"]);
  assert.deepEqual(cli("discard", "bogus:foo"), [2, "", "skilletor: discard: unknown item type bogus in bogus:foo (skill, agent or rule)\n"]);
  assert.deepEqual(cli("discard", "foo", "--json"), [2, "", "skilletor: unknown option for discard: --json (run skilletor --help)\n"]);
  assert.deepEqual(cli("sync", "--target", "hermes"), [2, "", "skilletor: unknown option for sync: --target (run skilletor --help)\n"]);
  assert.equal(readFileSync(foo, "utf8"), "mine\n", "nothing discarded so far");

  assert.deepEqual(cli("discard", "foo", "--target", "hermes", "--scope", "user"), [0,
    "hermes:skills/foo (user scope): local edits discarded, the render written over them (active from the next Hermes session); " +
    "files the render lacks stay: .hermes/skills/foo/notes.md\n", ""]);
  assert.equal(readFileSync(foo, "utf8"), "---\nname: foo\ndescription: foo\n---\none\n");

  writeFileSync(foo, "mine again\n");
  assert.deepEqual(cli("detach", "foo", "--target", "hermes"), [0,
    "hermes:skills/foo (user scope): detached — your own copy now, without updates; skilletor discard foo --target hermes --scope user takes it back\n", ""]);
  assert.deepEqual(cli("detach", "foo", "--target", "hermes"), [0, "hermes:skills/foo (user scope): already detached\n", ""]);
  assert.match(cli("status")[1] as string, /^ {2}- hermes:skills\/foo @s \(detached: your own copy, without updates\)$/m);
  const st = JSON.parse(cli("status", "--json")[1] as string);
  assert.deepEqual(st.scopes[0].declared.find((d: { key: string }) => d.key === "hermes:skills/foo"),
    { key: "hermes:skills/foo", source: "s", installed: false, detached: true });
  skill("foo", "two\n");
  assert.deepEqual(cli("sync"), [0, "skilletor: user scope\n  ~ skills/foo (active from the next session)\n", ""]);
  assert.equal(readFileSync(foo, "utf8"), "mine again\n");
  const lock = JSON.parse(readFileSync(join(home, ".claude", "skilletor.lock.json"), "utf8"));
  assert.deepEqual(Object.keys(lock["hermes:skills/foo"]), ["source", "version", "files", "detached"]);

  rmSync(join(home, ".hermes/skills/bar"), { recursive: true });
  assert.match(cli("status")[1] as string,
    /^ {2}✓ hermes:skills\/bar @s \(held \(local edits\): missing \(\.hermes\/skills\/bar\/\.gitignore deleted, \.hermes\/skills\/bar\/SKILL\.md deleted\)\)$/m);
  assert.deepEqual(cli("discard", "bar"), [0,
    "hermes:skills/bar (user scope): reinstalled (active from the next Hermes session)\nskills/bar (user scope): nothing to discard\n", ""]);
});

// k48: bundles and patterns through the real binary, with HOME in a temp dir.
test("install bundle:name@src and a pattern; status and available show bundles; uninstall bundle:", () => {
  const home = join(tmp.dir, "bundle-home");
  const proj = join(tmp.dir, "bundle-proj");
  const src = join(tmp.dir, "bundle-src");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(proj, { recursive: true });
  mkdirSync(join(src, "rules"), { recursive: true });
  mkdirSync(join(src, "bundles"), { recursive: true });
  for (const r of ["perl-a", "perl-b", "go-c"]) writeFileSync(join(src, "rules", `${r}.md`), `---\ndescription: ${r}\n---\nX\n`);
  writeFileSync(join(src, "bundles", "perl.yaml"), "description: Perl things\nrules: [\"perl-*\"]\nvars:\n  v: 1\n");
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({ sources: { shared: { local: src } } }));
  const env = claudeOnlyEnv(home);
  const common = ["--project-dir", proj];

  const ok = runCli(["install", "bundle:perl@shared", "rule:go-*@shared", ...common], env);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /\+ rules\/perl-a/);
  assert.match(ok.stdout, /\+ rules\/go-c/);

  const st = runCli(["status", "--scope", "user", ...common], env);
  assert.equal(st.status, 0, st.stderr);
  assert.match(st.stdout, /rules\/perl-a @shared via bundle:perl@shared/);
  assert.match(st.stdout, /rules\/go-c @shared via go-\*@shared/);
  assert.match(st.stdout, /\* rules\/go-\* @shared \(1 installed\)/);
  assert.match(st.stdout, /\* bundle:perl@shared \(2 installed\)/);

  const av = runCli(["available", "shared", ...common], env);
  assert.equal(av.status, 0, av.stderr);
  assert.match(av.stdout, /✓ bundle perl@shared — Perl things\n\s+rule:perl-a, rule:perl-b/);
  const avJson = JSON.parse(runCli(["available", "shared", "--json", ...common], env).stdout);
  assert.deepEqual(avJson.find((i: { type: string }) => i.type === "bundle").vars, { v: 1 });

  const only = runCli(["uninstall", "perl-a@shared", ...common], env);
  assert.equal(only.status, 1);
  assert.match(only.stderr, /bundle bundle:perl@shared/);

  const un = runCli(["uninstall", "bundle:perl@shared", ...common], env);
  assert.equal(un.status, 0, un.stderr);
  assert.match(un.stdout, /- rules\/perl-a/);
});

// k100: `rules/x.md` beside `rules/x.md.njk`, through the real binary. Asserts: `available`
// prints x once with an `error:` line naming both files (as a broken bundle's), and the other
// rule plainly; `install x@shared` exits 1 with that error on stderr and leaves the config
// byte-identical; `sync` of a wildcard exits 0, installs the other rule and names both files.
test("k100: x.md beside x.md.njk: available shows the error, install exits 1, sync installs the rest", () => {
  const home = join(tmp.dir, "k100-home");
  const proj = join(tmp.dir, "k100-proj");
  const src = join(tmp.dir, "k100-src");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(proj, { recursive: true });
  mkdirSync(join(src, "rules"), { recursive: true });
  writeFileSync(join(src, "rules", "x.md"), "---\ndescription: x\n---\nX\n");
  writeFileSync(join(src, "rules", "x.md.njk"), "---\ndescription: x\n---\nX\n");
  writeFileSync(join(src, "rules", "ok.md"), "---\ndescription: fine\n---\nOK\n");
  const cfgPath = join(home, ".claude", "skilletor.json");
  const cfg = JSON.stringify({ sources: { shared: { local: src } } });
  writeFileSync(cfgPath, cfg);
  const env = claudeOnlyEnv(home);
  const common = ["--project-dir", proj];

  const av = runCli(["available", "shared", ...common], env);
  assert.equal(av.status, 0, av.stderr);
  assert.equal(av.stdout, "  rule ok@shared — fine\n  rule x@shared\n    error: both rules/x.md and rules/x.md.njk exist\n");

  const inst = runCli(["install", "x@shared", ...common], env);
  assert.equal(inst.status, 1);
  assert.equal(inst.stdout, "");
  assert.match(inst.stderr, /shared: rule x: both rules\/x\.md and rules\/x\.md\.njk exist/);
  assert.equal(readFileSync(cfgPath, "utf8"), cfg);

  writeFileSync(cfgPath, JSON.stringify({ sources: { shared: { local: src } }, install: { rules: ["*@shared"] } }));
  const sy = runCli(["sync", "--scope", "user", ...common], env);
  assert.equal(sy.status, 0, sy.stderr);
  assert.match(sy.stdout, /\+ rules\/ok/);
  assert.match(sy.stdout, /rule x@shared: both rules\/x\.md and rules\/x\.md\.njk exist/);
  assert.equal(existsSync(join(home, ".claude", "rules", ".local.x.md")), false);
});

// k113: inside a skill, `f` beside `f.njk`, through the real binary. Asserts: `available` prints
// each broken skill with an `error:` line naming both files (SKILL.md's pair without a
// description, a companion's pair with SKILL.md's) and the intact one plainly; `install y@shared`
// exits 1 with that error on stderr and leaves the config byte-identical; `sync` of a wildcard
// exits 0, installs the intact skill, names both files of each broken one and installs neither.
test("k113: a skill with f beside f.njk: available shows the error, install exits 1, sync installs the rest", () => {
  const home = join(tmp.dir, "k113-home");
  const proj = join(tmp.dir, "k113-proj");
  const src = join(tmp.dir, "k113-src");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(proj, { recursive: true });
  const put = (rel: string, content: string) => {
    mkdirSync(join(src, rel, ".."), { recursive: true });
    writeFileSync(join(src, rel), content);
  };
  put("skills/ok/SKILL.md", "---\ndescription: fine\n---\nOK\n");
  put("skills/x/SKILL.md", "---\ndescription: x\n---\nX\n");
  put("skills/x/SKILL.md.njk", "---\ndescription: x\n---\nX\n");
  put("skills/y/SKILL.md", "---\ndescription: runs x\n---\nY\n");
  put("skills/y/scripts/x.sh", "#!/bin/sh\n");
  put("skills/y/scripts/x.sh.njk", "#!/bin/sh\n");
  const cfgPath = join(home, ".claude", "skilletor.json");
  const cfg = JSON.stringify({ sources: { shared: { local: src } } });
  writeFileSync(cfgPath, cfg);
  const env = claudeOnlyEnv(home);
  const common = ["--project-dir", proj];

  const av = runCli(["available", "shared", ...common], env);
  assert.equal(av.status, 0, av.stderr);
  assert.equal(av.stdout, [
    "  skill ok@shared — fine",
    "  skill x@shared",
    "    error: both skills/x/SKILL.md and skills/x/SKILL.md.njk exist",
    "  skill y@shared — runs x",
    "    error: both skills/y/scripts/x.sh and skills/y/scripts/x.sh.njk exist",
  ].join("\n") + "\n");

  const inst = runCli(["install", "y@shared", ...common], env);
  assert.equal(inst.status, 1);
  assert.equal(inst.stdout, "");
  assert.match(inst.stderr, /shared: skill y: both skills\/y\/scripts\/x\.sh and skills\/y\/scripts\/x\.sh\.njk exist/);
  assert.equal(readFileSync(cfgPath, "utf8"), cfg);

  writeFileSync(cfgPath, JSON.stringify({ sources: { shared: { local: src } }, install: { skills: ["*@shared"] } }));
  const sy = runCli(["sync", "--scope", "user", ...common], env);
  assert.equal(sy.status, 0, sy.stderr);
  assert.match(sy.stdout, /\+ skills\/ok/);
  assert.match(sy.stdout, /skill x@shared: both skills\/x\/SKILL\.md and skills\/x\/SKILL\.md\.njk exist/);
  assert.match(sy.stdout, /skill y@shared: both skills\/y\/scripts\/x\.sh and skills\/y\/scripts\/x\.sh\.njk exist/);
  assert.equal(existsSync(join(home, ".claude", "skills", "x")), false);
  assert.equal(existsSync(join(home, ".claude", "skills", "y")), false);
});

// k48 phase B: without a TTY, a bundle needing an unknown source exits 1 and edits nothing.
test("install bundle: with a missing source and no TTY exits 1, prints the add command, edits nothing", () => {
  const home = join(tmp.dir, "foreign-home");
  const proj = join(tmp.dir, "foreign-proj");
  const src = join(tmp.dir, "foreign-src");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(proj, { recursive: true });
  mkdirSync(join(src, "bundles"), { recursive: true });
  writeFileSync(join(src, "bundles", "perl.yaml"), "description: Perl\nrules: [\"p-*@gitlab.com/peter\"]\n");
  const cfgPath = join(home, ".claude", "skilletor.json");
  const cfg = JSON.stringify({ sources: { shared: { local: src } } });
  writeFileSync(cfgPath, cfg);
  const env = claudeOnlyEnv(home);
  const common = ["--project-dir", proj];

  const r = runCli(["install", "bundle:perl@shared", ...common], env, "");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /skilletor add peter gitlab\.com\/peter/);
  // k87: the error's own line breaks stay line breaks – the add command is a line to copy.
  assert.match(r.stderr, /install again:\n {2}skilletor add peter gitlab\.com\/peter\n$/);
  assert.equal(readFileSync(cfgPath, "utf8"), cfg);

  const av = runCli(["available", "shared", ...common], env);
  assert.match(av.stdout, /bundle perl@shared — Perl\n\s+rule:p-\*@gitlab\.com\/peter/);
});

// k37: uninstall through the real binary: wildcard-only exits 1 with the hint,
// explicit-plus-wildcard exits 0 and still warns.
test("uninstall of a wildcard-covered item: exit 1 alone, exit 0 with a warning when explicit", () => {
  const home = join(tmp.dir, "unwild-home");
  const proj = join(tmp.dir, "unwild-proj");
  const src = join(tmp.dir, "unwild-src");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(proj, { recursive: true });
  mkdirSync(join(src, "rules"), { recursive: true });
  writeFileSync(join(src, "rules", "r1.md"), "---\ndescription: r1\n---\nR1\n");
  const cfg = join(home, ".claude", "skilletor.json");
  writeFileSync(cfg, JSON.stringify({ sources: { shared: { local: src } }, install: { rules: ["*@shared"] } }));
  const env = claudeOnlyEnv(home);
  const common = ["--project-dir", proj];

  const only = runCli(["uninstall", "r1@shared", ...common], env);
  assert.equal(only.status, 1);
  assert.match(only.stderr, /wildcard rule:\*@shared/);
  assert.match(only.stderr, /skilletor uninstall 'rule:\*@shared'/);

  const none = runCli(["uninstall", "nope@shared", ...common], env);
  assert.equal(none.status, 1);
  assert.match(none.stderr, /nope@shared is not declared/);

  writeFileSync(cfg, JSON.stringify({ sources: { shared: { local: src } }, install: { rules: ["r1@shared", "*@shared"] } }));
  const both = runCli(["uninstall", "r1@shared", ...common], env);
  assert.equal(both.status, 0, both.stderr);
  assert.match(both.stderr, /warning: .*wildcard rule:\*@shared/);
  assert.deepEqual(JSON.parse(readFileSync(cfg, "utf8")).install, { rules: ["*@shared"] });
});

// k35: a gated-off rule through the real binary: exit 0, skip line, status marker.
test("sync reports a rule that renders empty as skipped and exits 0", () => {
  const home = join(tmp.dir, "empty-home");
  const proj = join(tmp.dir, "empty-proj");
  const src = join(tmp.dir, "empty-src");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(proj, { recursive: true });
  mkdirSync(join(src, "rules"), { recursive: true });
  writeFileSync(join(src, "rules", "k8s.md.njk"), "{% if vars.k8s %}K{% endif %}\n");
  writeFileSync(
    join(home, ".claude", "skilletor.json"),
    JSON.stringify({ sources: { s: { local: src } }, install: { rules: ["k8s@s"] }, vars: { k8s: false } }),
  );
  const env = claudeOnlyEnv(home);
  const common = ["--scope", "user", "--project-dir", proj];

  const r = runCli(["sync", ...common], env);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /rules\/k8s skipped \(renders empty\)/);
  const st = runCli(["status", ...common], env);
  assert.match(st.stdout, /rules\/k8s @s \(skipped: renders empty\)/);
});

// spec §14: a Codex-only machine (temp HOME + CODEX_HOME), hook input as Codex
// sends it — no CLAUDE_PROJECT_DIR (one it inherited: the k316 test), cwd in a subdirectory.
test("codex hook through the binary: project skill lands in <repo>/.agents/skills, JSON out, exit 0", () => {
  const home = join(tmp.dir, "codex-home");
  const codexHome = join(home, ".codex");
  const repo = join(tmp.dir, "codex-repo");
  const src = join(tmp.dir, "codex-src");
  mkdirSync(codexHome, { recursive: true });
  writeFileSync(join(codexHome, "installation_id"), "test\n"); // what Codex writes on first run
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(join(src, "skills", "bar"), { recursive: true });
  writeFileSync(join(src, "skills", "bar", "SKILL.md"), "---\nname: bar\ndescription: bar\n---\nBAR\n");
  mkdirSync(join(src, "agents"), { recursive: true });
  writeFileSync(join(src, "agents", "helper.md"), "---\nname: helper\ndescription: helps\nmodel: opus\n---\nYou help.\n");
  mkdirSync(join(src, "rules"), { recursive: true });
  writeFileSync(join(src, "rules", "style.md"), "Use tabs.\n");
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({ sources: { s: { local: src } } }));
  mkdirSync(join(repo, ".claude"), { recursive: true });
  mkdirSync(join(repo, "sub"), { recursive: true });
  writeFileSync(join(repo, ".claude", "skilletor.json"), JSON.stringify({ install: { skills: ["bar@s"] } }));
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({ sources: { s: { local: src } }, install: { agents: ["helper@s"], rules: ["style@s"] } }));
  execFileSync("git", ["init", "-q", "-b", "main", repo]);
  const env: NodeJS.ProcessEnv = { ...process.env, ...homeEnv(home), CODEX_HOME: codexHome };
  delete env.CLAUDE_PROJECT_DIR;
  delete env.SKILLETOR_PROJECT_DIR;

  const input = JSON.stringify({ hook_event_name: "SessionStart", source: "startup", cwd: join(repo, "sub"), session_id: "s1" });
  const r = runCli(["hook", "session-start", "codex"], env, input);
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.hookSpecificOutput.hookEventName, "SessionStart");
  assert.match(out.hookSpecificOutput.additionalContext, /skill bar@s \(codex\): active from the next Codex session/);
  // Host codex: the user rules file leads the context, the report follows (spec §14.8).
  const rules = readFileSync(join(codexHome, "skilletor-rules.md"), "utf8");
  assert.match(rules, /^<!-- skilletor:rules scope=user -->\n[\s\S]*<!-- skilletor:rule style source=s -->\nUse tabs\.\n$/);
  assert.ok(out.hookSpecificOutput.additionalContext.startsWith(rules + "\nskilletor synced items:\n"));
  // k62: the new project block asks for a commit, to the user and to the model; k124: so
  // does the project's new .worktreeinclude, which names the Codex skills root.
  assert.match(out.systemMessage, /\.claude\/\.gitignore, \.worktreeinclude updated — commit them/);
  assert.match(out.hookSpecificOutput.additionalContext, /^- \.worktreeinclude updated — commit it$/m);
  assert.match(readFileSync(join(repo, ".worktreeinclude"), "utf8"), /^\/\.agents\/skills\/$/m);
  assert.match(out.hookSpecificOutput.additionalContext, /^- \.claude\/\.gitignore updated — commit it$/m);
  assert.equal(existsSync(join(realpathSync(repo), ".agents/skills/bar/SKILL.md")), true);
  assert.equal(existsSync(join(repo, ".claude/skills")), false); // Claude not in use here
  // The user agent became a Codex agent role under CODEX_HOME.
  assert.equal(
    readFileSync(join(codexHome, "agents", ".local.helper.toml"), "utf8"),
    "name = \"helper\"\ndescription = \"helps\"\ndeveloper_instructions = '''\nYou help.\n'''\n",
  );

  // $CODEX_HOME/AGENTS.md only points to the rules file.
  const agents = readFileSync(join(codexHome, "AGENTS.md"), "utf8");
  assert.ok(agents.includes("`" + join(codexHome, "skilletor-rules.md") + "` before you start a task"), agents);
  assert.doesNotMatch(agents, /Use tabs/);
  // resume: synced, but no second copy of the rules.
  const resume = runCli(["hook", "session-start", "codex"], env, input.replace("startup", "resume"));
  assert.equal(resume.status, 0, resume.stderr);
  assert.equal(resume.stdout, "");
  // k281: the host is positional; `--harness codex` and `--harness=codex`, the spelling of hook
  // lines written before, still mean Codex: a startup with nothing to sync is the rules alone.
  // Without a host, or with claude-code, it is Claude Code's: nothing to say.
  for (const args of [["codex"], ["--harness", "codex"], ["--harness=codex"]]) {
    const again = runCli(["hook", "session-start", ...args], env, input);
    assert.equal(again.status, 0, again.stderr);
    assert.equal(JSON.parse(again.stdout).hookSpecificOutput.additionalContext, rules, args.join(" "));
  }
  for (const args of [[], ["claude-code"]]) {
    const claude = runCli(["hook", "session-start", ...args], env, input);
    assert.deepEqual([claude.status, claude.stdout], [0, ""], args.join(" "));
  }

  const st = runCli(["status", "--project-dir", repo], env);
  assert.match(st.stdout, /^project scope \(codex\):$/m);
  assert.match(st.stdout, /✓ codex:skills\/bar @s/);
  // The hook was never trusted in this CODEX_HOME: status says so once (spec §14.8).
  assert.equal(st.stdout.match(/^warning: Codex has not trusted skilletor's SessionStart hook/gm)?.length, 1);
  // A no-change sync still says it is up to date; the trust warning comes in addition.
  const again = runCli(["sync", "--project-dir", repo], env);
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stdout, /^skilletor: up to date$/m);
  assert.equal(again.stdout.match(/^skilletor: warning: Codex has not trusted skilletor's SessionStart hook/gm)?.length, 1);
});

test("no harness on the machine: sync fails with the fix named, exit 2", () => {
  const home = join(tmp.dir, "bare-home");
  const proj = join(tmp.dir, "bare-proj");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(proj, { recursive: true });
  writeFileSync(join(home, ".claude", "skilletor.json"), "{}");
  const r = runCli(["sync", "--scope", "user", "--project-dir", proj], { ...process.env, HOME: home, CODEX_HOME: join(home, "nope") });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /no agent harness detected.*set "targets"/);
});

// k44: run from ~ (or with --project-dir ~) there is no project scope.
test("project dir = home: status says so in one line, --project edits fail", () => {
  const home = join(tmp.dir, "hp-home");
  const src = join(tmp.dir, "hp-src");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(join(src, "skills", "foo"), { recursive: true });
  writeFileSync(join(src, "skills", "foo", "SKILL.md"), "---\nname: foo\ndescription: foo\n---\nF\n");
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({ sources: { s: { local: src } }, install: { skills: ["foo@s"] } }));
  const env = claudeOnlyEnv(home);

  const sy = runCli(["sync", "--project-dir", home], env);
  assert.equal(sy.status, 0, sy.stderr);
  assert.doesNotMatch(sy.stdout, /project/);
  const st = runCli(["status", "--project-dir", home], env);
  assert.equal(st.status, 0, st.stderr);
  assert.match(st.stdout, /^user scope:$/m);
  assert.doesNotMatch(st.stdout, /^project scope:$/m);
  assert.match(st.stdout, /^project scope: none \(the project directory is the home directory\)$/m);
  assert.equal(JSON.parse(runCli(["status", "--json", "--project-dir", home], env).stdout).projectIsHome, true);

  const inst = runCli(["install", "foo@s", "--project", "--project-dir", home], env);
  assert.equal(inst.status, 1);
  assert.match(inst.stderr, /no project scope: the project directory is the home directory/);
});

// k43: without --project-dir the CLI takes the git top level of cwd, like the hooks.
test("default project dir: git top level of cwd; a subdir of a git ~ has no project scope", () => {
  const home = join(tmp.dir, "top-home");
  const repo = join(tmp.dir, "top-repo");
  const src = join(tmp.dir, "top-src");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(join(src, "skills", "bar"), { recursive: true });
  writeFileSync(join(src, "skills", "bar", "SKILL.md"), "---\nname: bar\ndescription: bar\n---\nB\n");
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({ sources: { s: { local: src } } }));
  mkdirSync(join(repo, ".claude"), { recursive: true });
  mkdirSync(join(repo, "sub", "deep"), { recursive: true });
  writeFileSync(join(repo, ".claude", "skilletor.json"), JSON.stringify({ install: { skills: ["bar@s"] } }));
  execFileSync("git", ["init", "-q", "-b", "main", repo]);
  const env = claudeOnlyEnv(home);
  delete env.CLAUDE_PROJECT_DIR;
  delete env.SKILLETOR_PROJECT_DIR;

  const r = runCli(["sync"], env, undefined, join(repo, "sub", "deep"));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(existsSync(join(repo, ".claude/skills/bar/SKILL.md")), true);
  assert.equal(existsSync(join(repo, "sub", "deep", ".claude")), false);
  const st = runCli(["status"], env, undefined, join(repo, "sub"));
  assert.match(st.stdout, /✓ skills\/bar @s/);

  // Outside git, cwd itself stays the project.
  const plain = join(tmp.dir, "top-plain");
  mkdirSync(join(plain, ".claude"), { recursive: true });
  writeFileSync(join(plain, ".claude", "skilletor.json"), JSON.stringify({ install: { skills: ["bar@s"] } }));
  assert.equal(runCli(["sync"], env, undefined, plain).status, 0);
  assert.equal(existsSync(join(plain, ".claude/skills/bar/SKILL.md")), true);

  // ~ as a git checkout (dotfiles): from a subdir of ~ the project is ~, so no project scope.
  execFileSync("git", ["init", "-q", "-b", "main", home]);
  mkdirSync(join(home, "notes"), { recursive: true });
  const hs = runCli(["status"], env, undefined, join(home, "notes"));
  assert.equal(hs.status, 0, hs.stderr);
  assert.match(hs.stdout, /^project scope: none/m);
});

// k254: a relative --project-dir names the project from the cwd. The sync keeps the scope's
// records under its absolute lock path, as every other run does – a relative key named no
// checkout once the cwd changed, and no later run could tell whether it was gone.
test("k254: a relative --project-dir is the project at that path from the cwd, recorded absolute", () => {
  const base = join(tmp.dir, "relative");
  const home = join(base, "home");
  const src = join(base, "src");
  const proj = join(base, "proj");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(join(src, "skills", "foo"), { recursive: true });
  mkdirSync(join(proj, ".claude"), { recursive: true });
  writeFileSync(join(src, "skills", "foo", "SKILL.md"), "---\ndescription: foo\n---\nFOO\n");
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({ sources: { s: { local: src } } }));
  writeFileSync(join(proj, ".claude", "skilletor.json"), JSON.stringify({ install: { skills: ["foo@s"] } }));

  const r = runCli(["sync", "--project-dir", "proj"], claudeOnlyEnv(home), undefined, base);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(existsSync(join(proj, ".claude", "skills", "foo", "SKILL.md")), true);
  const recorded = (name: string) => Object.keys(JSON.parse(readFileSync(join(home, ".claude", "skilletor", name), "utf8")));
  const lockPath = join(realpathSync(base), "proj", ".claude", "skilletor.lock.json");
  assert.deepEqual([recorded("sources-read.json"), recorded("render-inputs.json")], [[lockPath], [lockPath]]);
});

// k65 (spec §6.4): every sync runs the project scope of the directory it starts in; where
// skilletor is not used it writes nothing and asks for no commit.
test("sync in a git repo or a plain dir that never used skilletor: nothing written there, no commit hint", () => {
  const home = join(tmp.dir, "unused-home");
  const src = join(tmp.dir, "unused-src");
  const repo = join(tmp.dir, "unused-repo");
  const plain = join(tmp.dir, "unused-plain");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(join(src, "skills", "foo"), { recursive: true });
  writeFileSync(join(src, "skills", "foo", "SKILL.md"), "---\nname: foo\ndescription: foo\n---\nF\n");
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({ sources: { s: { local: src } }, install: { skills: ["foo@s"] } }));
  mkdirSync(repo, { recursive: true });
  mkdirSync(plain, { recursive: true });
  execFileSync("git", ["init", "-q", "-b", "main", repo]);
  const env = claudeOnlyEnv(home);
  delete env.CLAUDE_PROJECT_DIR;
  delete env.SKILLETOR_PROJECT_DIR;

  const r = runCli(["sync"], env, undefined, repo);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^ {2}\+ skills\/foo \(active now\)$/m);
  assert.doesNotMatch(r.stdout, /project scope|commit it/);
  assert.equal(execFileSync("git", ["-C", repo, "status", "--porcelain"], { encoding: "utf8" }), "");
  assert.equal(existsSync(join(repo, ".claude")), false);

  writeFileSync(join(src, "skills", "foo", "SKILL.md"), "---\nname: foo\ndescription: foo\n---\nG\n");
  const p = runCli(["sync"], env, undefined, plain);
  assert.equal(p.status, 0, p.stderr);
  assert.match(p.stdout, /^ {2}~ skills\/foo \(active from the next session\)$/m);
  assert.doesNotMatch(p.stdout, /project scope|commit it/);
  assert.deepEqual(readdirSync(plain), []);
});

// k65 (spec §6.4): a project that drops skilletor keeps nothing behind — the lock without
// entries is deleted, not left as an unignored `{}`.
test("a committed project drops skilletor: sync leaves only deletions of tracked files, status --json reads no lock", () => {
  const home = join(tmp.dir, "drop-home");
  const src = join(tmp.dir, "drop-src");
  const repo = join(tmp.dir, "drop-repo");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(join(src, "skills", "foo"), { recursive: true });
  writeFileSync(join(src, "skills", "foo", "SKILL.md"), "---\nname: foo\ndescription: foo\n---\nF\n");
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({ sources: { s: { local: src } } }));
  mkdirSync(join(repo, ".claude"), { recursive: true });
  writeFileSync(join(repo, ".claude", "skilletor.json"), JSON.stringify({ install: { skills: ["foo@s"] } }));
  const G = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@e", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@e" };
  const git = (...args: string[]) => execFileSync("git", ["-C", repo, "-c", "commit.gpgsign=false", ...args], { env: G, encoding: "utf8" });
  git("init", "-q", "-b", "main");
  const env = claudeOnlyEnv(home);

  const first = runCli(["sync", "--project-dir", repo], env);
  assert.equal(first.status, 0, first.stderr);
  git("add", "-A");
  git("commit", "-qm", "use skilletor");
  assert.deepEqual(git("ls-files").split("\n").filter(Boolean), [".claude/.gitignore", ".claude/skilletor.json", ".worktreeinclude"]);

  rmSync(join(repo, ".claude", "skilletor.json"));
  const drop = runCli(["sync", "--project-dir", repo], env);
  assert.equal(drop.status, 0, drop.stderr);
  assert.match(drop.stdout, /^ {2}- skills\/foo \(removed\)$/m);
  assert.doesNotMatch(drop.stdout, /commit it/);
  assert.equal(git("status", "--porcelain"), " D .claude/.gitignore\n D .claude/skilletor.json\n D .worktreeinclude\n"); // no ?? lock
  assert.deepEqual(readdirSync(join(repo, ".claude")), []);

  const st = runCli(["status", "--json", "--project-dir", repo], env);
  assert.equal(st.status, 0, st.stderr);
  const project = JSON.parse(st.stdout).scopes.find((s: { scope: string }) => s.scope === "project");
  assert.deepEqual([project.declared, project.orphans, project.sourceVersions], [[], [], {}]);
});

// k55: argument hygiene (spec §7).
function hygieneHome(name: string) {
  const home = join(tmp.dir, `${name}-home`);
  const src = join(tmp.dir, `${name}-src`);
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(join(src, "skills", "foo"), { recursive: true });
  writeFileSync(join(src, "skills", "foo", "SKILL.md"), "---\nname: foo\ndescription: foo\n---\nF\n");
  const cfg = JSON.stringify({ sources: { s: { local: src } }, install: { skills: ["foo@s"] } });
  writeFileSync(join(home, ".claude", "skilletor.json"), cfg);
  const env = claudeOnlyEnv(home);
  const untouched = () => {
    assert.equal(existsSync(join(home, ".claude/skills/foo")), false, "nothing installed");
    assert.equal(existsSync(join(home, ".claude/skilletor.lock.json")), false, "no lock written");
    assert.equal(readFileSync(join(home, ".claude", "skilletor.json"), "utf8"), cfg, "config untouched");
  };
  return { home, env, untouched };
}

test("-h/--help anywhere prints the usage and does nothing else: sync --help never syncs", () => {
  const h = hygieneHome("help");
  const cases = [
    ["sync", "--help"], ["sync", "-h"], ["sync", "--scope", "user", "--help"], ["--help", "sync"],
    ["install", "bar@s", "--help"], ["uninstall", "foo@s", "-h"], ["source", "remove", "s", "--help"],
    ["add", "x", "/nowhere", "--help"], ["trust", "s", "-h"], ["sync", "--bogus", "--help"],
  ];
  for (const args of cases) {
    const r = runCli([...args, "--project-dir", h.home], h.env);
    assert.equal(r.status, 0, `${args.join(" ")}: ${r.stderr}`);
    assert.match(r.stdout, /^Usage:$/m, args.join(" "));
    assert.equal(r.stderr, "", args.join(" "));
    h.untouched();
  }
});

test("-v/--version counts only as the first argument", () => {
  const h = hygieneHome("ver");
  for (const v of ["-v", "--version"]) {
    const first = runCli([v, "sync"], h.env);
    assert.equal(first.status, 0);
    assert.match(first.stdout.trim(), /^\d+\.\d+\.\d+/);
    const later = runCli(["sync", v, "--project-dir", h.home], h.env);
    assert.equal(later.status, 2, v);
    assert.match(later.stderr, new RegExp(`unknown option.*${v}`), v);
    assert.equal(later.stdout, "");
    h.untouched();
  }
});

test("an option the command does not accept: exit 2, named, nothing touched", () => {
  const h = hygieneHome("unk");
  const cases: [string[], string][] = [
    [["sync", "--bogus"], "--bogus"], [["sync", "--project"], "--project"], [["sync", "-x"], "-x"],
    [["check", "--force"], "--force"], [["status", "--force"], "--force"],
    [["install", "foo@s", "--json"], "--json"], [["install", "foo@s", "--scope", "user"], "--scope"],
    [["uninstall", "foo@s", "--force"], "--force"], [["add", "x", "/nowhere", "--json"], "--json"],
    [["source", "list", "--force"], "--force"], [["source", "remove", "s", "--json"], "--json"],
    [["available", "--project"], "--project"], [["trust", "s", "--json"], "--json"], [["diff", "foo", "--json"], "--json"],
    [["install", "foo@s", "--path", "skills"], "--path"], [["sync", "--path=skills"], "--path"],
    [["--bogus"], "--bogus"], [["sync", "--scope=user", "--jsn"], "--jsn"],
  ];
  for (const [args, opt] of cases) {
    const r = runCli([...args, "--project-dir", h.home], h.env);
    assert.equal(r.status, 2, `${args.join(" ")}: ${r.stderr}`);
    assert.match(r.stderr, /^skilletor: unknown option( for [a-z ]+)?: /, args.join(" "));
    assert.ok(r.stderr.includes(`: ${opt} `), `${args.join(" ")}: ${r.stderr}`);
    h.untouched();
  }
});

// k170: the usage contract (spec §7). Each case is a usage error – exit 2, one stderr line
// naming what is wrong, nothing on stdout – and nothing runs: no config edit, no sync, no
// trust record. Before k170 `--json=1` was taken as no option (sync printed text, exit 0), a
// missing --scope value read "undefined", an empty --project-dir meant no project, and an
// extra operand was ignored (trust s extra trusted s).
function usageRefused(h: ReturnType<typeof hygieneHome>, args: string[], stderr: string) {
  const r = runCli(args, h.env);
  assert.equal(r.status, 2, `${args.join(" ")}: ${r.stdout}${r.stderr}`);
  assert.equal(r.stdout, "", args.join(" "));
  assert.equal(r.stderr, `skilletor: ${stderr}\n`, args.join(" "));
  h.untouched();
  assert.equal(existsSync(join(h.home, ".claude", "skilletor", "trust.json")), false, `${args.join(" ")}: nothing trusted`);
}

test("k170: a value on a boolean option is a usage error", () => {
  const h = hygieneHome("k170-bool");
  const pd = ["--project-dir", h.home];
  const cases: [string[], string][] = [
    [["sync", "--json=1"], "--json takes no value: --json=1"],
    [["sync", "--force=yes", "--json"], "--force takes no value: --force=yes"],
    [["check", "--json="], "--json takes no value: --json="],
    [["available", "--json=true"], "--json takes no value: --json=true"],
    [["install", "foo@s", "--project=1"], "--project takes no value: --project=1"],
    [["source", "remove", "s", "--force=1"], "--force takes no value: --force=1"],
  ];
  for (const [args, msg] of cases) usageRefused(h, [...args, ...pd], msg);
});

test("k170: a missing or empty option value is a usage error", () => {
  const h = hygieneHome("k170-value");
  const pd = ["--project-dir", h.home];
  const scope = "--scope needs a value (user, project or all)";
  const cases: [string[], string][] = [
    [["status", ...pd, "--scope"], scope],
    [["sync", "--scope=", ...pd], scope],
    [["check", "--scope", "", ...pd], scope],
    [["sync", "--project-dir"], "--project-dir needs a directory"],
    [["sync", "--project-dir="], "--project-dir needs a directory"],
    [["status", "--project-dir", ""], "--project-dir needs a directory"],
    [["add", "x", h.home, ...pd, "--path"], "--path needs a directory"],
    [["add", "x", h.home, "--path=", ...pd], "--path needs a directory"],
    [["add", "x", h.home, "--path", "", ...pd], "--path needs a directory"],
    [["discard", "foo", ...pd, "--target"], "--target needs a value (claude, codex or hermes)"],
    [["detach", "foo", "--target=", ...pd], "--target needs a value (claude, codex or hermes)"],
  ];
  for (const [args, msg] of cases) usageRefused(h, args, msg);
});

test("k170: an operand beyond what the command takes is a usage error", () => {
  const h = hygieneHome("k170-extra");
  const pd = ["--project-dir", h.home];
  const cases: [string[], string][] = [
    [["sync", "user"], "sync"],
    [["check", "now"], "check"],
    [["status", "all"], "status"],
    [["add", "x", h.home, "more"], "add"],
    [["source", "list", "s"], "source list"],
    [["source", "remove", "s", "more"], "source remove"],
    [["available", "s", "more"], "available"],
    [["trust", "s", "more"], "trust"],
    [["diff", "foo", "more"], "diff"],
    [["discard", "foo", "more"], "discard"],
    [["detach", "foo", "more"], "detach"],
  ];
  for (const [args, cmd] of cases) {
    const extra = args[args.length - 1]!;
    usageRefused(h, [...args, ...pd], `unexpected argument for ${cmd}: ${extra} (run skilletor --help)`);
  }
});

// k170: a config the load refuses is exit 2 for every command, on stderr – never stdout – and
// under --json a JSON object on stderr whose `error` is the message (sync, check and status
// keep their report's shape; source list and available, whose output is a list, `{ error }`).
// Before k170 status wrote it to stdout, check ignored --json, and source list, available,
// trust, install, uninstall, add and source remove exited 1.
test("k170: a config error is exit 2 on stderr for every command, JSON under --json", () => {
  const home = join(tmp.dir, "k170-config-home");
  mkdirSync(join(home, ".claude"), { recursive: true });
  const cfg = join(home, ".claude", "skilletor.json");
  const broken = `{ "sources": `;
  writeFileSync(cfg, broken);
  const env = claudeOnlyEnv(home);
  const pd = ["--project-dir", home];
  const problem = `${cfg}: invalid JSON (`;
  const text: string[][] = [
    ["sync"], ["check"], ["status"], ["source", "list"], ["available"], ["trust", "s"],
    ["install", "foo@s"], ["uninstall", "foo@s"], ["add", "x", home], ["source", "remove", "s"], ["diff", "foo"],
    ["discard", "foo"], ["detach", "foo"],
  ];
  for (const args of text) {
    const r = runCli([...args, ...pd], env);
    assert.equal(r.status, 2, `${args.join(" ")}: ${r.stdout}${r.stderr}`);
    assert.equal(r.stdout, "", args.join(" "));
    assert.match(r.stderr, /^skilletor: [^\n]*\n$/, args.join(" "));
    assert.ok(r.stderr.includes(problem), `${args.join(" ")}: ${r.stderr}`);
  }
  const json: [string[], string[]][] = [
    [["sync"], ["error", "scopes"]], [["check"], ["changed", "error", "sources", "warnings"]],
    [["status"], ["error", "scopes"]], [["source", "list"], ["error"]], [["available"], ["error"]],
  ];
  for (const [args, keys] of json) {
    const r = runCli([...args, "--json", ...pd], env);
    assert.equal(r.status, 2, `${args.join(" ")}: ${r.stdout}${r.stderr}`);
    assert.equal(r.stdout, "", args.join(" "));
    const out = JSON.parse(r.stderr) as Record<string, unknown>;
    assert.deepEqual(Object.keys(out).sort(), keys, args.join(" "));
    assert.ok(String(out.error).startsWith(problem), `${args.join(" ")}: ${r.stderr}`);
  }
  assert.equal(readFileSync(cfg, "utf8"), broken, "config untouched");
  assert.equal(existsSync(join(home, ".claude", "skilletor", "trust.json")), false, "nothing trusted");
});

// k280: Claude Code's and Codex's payload is read by the SDK codec. Asserts: a stdin that is no
// JSON object, or an object whose `cwd` is no string, is the SDK's silent failure – exit 0,
// nothing on stdout, one `agent-bun-runtime: HOOK_INPUT_INVALID:` line on stderr (before k280
// such input was ignored and the hook ran without it); an empty `cwd` is still no cwd, quietly.
// Host `hermes`, on skilletor's own input, still ignores every one of them and writes no stderr.
test("hook input is a JSON object whose cwd is a string, and a hook always exits 0", () => {
  const home = join(tmp.dir, "hook-input-home");
  mkdirSync(join(home, ".claude"), { recursive: true });
  const env = claudeOnlyEnv(home);
  delete env.CLAUDE_PROJECT_DIR;
  delete env.SKILLETOR_PROJECT_DIR;
  const cases: [string, string][] = [
    ["null", "null"],
    ["scalar", "42"],
    ["array", "[]"],
    ["number cwd", JSON.stringify({ hook_event_name: "SessionStart", cwd: 42 })],
    ["object cwd", JSON.stringify({ hook_event_name: "SessionStart", cwd: {} })],
    ["array cwd", JSON.stringify({ hook_event_name: "SessionStart", cwd: [] })],
  ];
  for (const [label, input] of cases) {
    for (const host of [[], ["claude-code"], ["codex"]]) {
      const r = runCli(["hook", "session-start", ...host], env, input);
      assert.deepEqual([r.status, r.stdout], [0, ""], label);
      assert.match(r.stderr, /^agent-bun-runtime: HOOK_INPUT_INVALID: [^\n]+\n$/, label);
    }
    const hermes = runCli(["hook", "user-prompt-submit", "hermes"], env, input);
    assert.deepEqual([hermes.status, hermes.stdout, hermes.stderr], [0, "", ""], label);
  }
  const empty = runCli(["hook", "session-start"], env, JSON.stringify({ hook_event_name: "SessionStart", cwd: "" }));
  assert.deepEqual([empty.status, empty.stdout, empty.stderr], [0, "", ""]);
});

test("every documented option still works for its command", () => {
  const h = hygieneHome("ok");
  const pd = ["--project-dir", h.home];
  const cases: string[][] = [
    ["status", "--json", "--scope", "user"], ["status", "--scope=all"], ["check", "--json", "--scope", "user"],
    ["available", "s", "--json"], ["source", "list", "--json"],
    ["sync", "--json", "--force", "--scope", "user"], ["sync", "--project-dir=" + h.home],
    ["install", "foo@s", "--project"], ["uninstall", "foo@s", "--project"],
    ["trust", "nope"], ["add", "extra", join(tmp.dir, "ok-src"), "--project"],
    ["source", "remove", "extra", "--project", "--force"],
  ];
  for (const args of cases) {
    const r = runCli([...args, ...pd], h.env);
    assert.doesNotMatch(r.stderr, /unknown option/, args.join(" "));
    assert.notEqual(r.status, 2, `${args.join(" ")}: ${r.stderr}`);
  }
  // The internal hook flag stays accepted, and the hook still exits 0 on anything. Its input
  // names no cwd, so the project is the spawn's cwd: ~, as for the commands above.
  const start = JSON.stringify({ hook_event_name: "SessionStart" });
  const hook = runCli(["hook", "session-start", "--harness", "codex", "--whatever"], h.env, start, h.home);
  assert.deepEqual([hook.status, hook.stderr], [0, ""]);
  const positional = runCli(["hook", "session-start", "codex", "--whatever"], h.env, start, h.home);
  assert.deepEqual([positional.status, positional.stderr], [0, ""]);
  // k164: a --scope no command takes is the commands' exit 2, never the hook's.
  const scoped = runCli(["hook", "session-start", "--scope", "bogus"], h.env, start, h.home);
  assert.deepEqual([scoped.status, scoped.stderr], [0, ""]);
});

// k56: status names an agent's missing skills, in text and --json.
test("status shows an agent's skills that are not installed", () => {
  const home = join(tmp.dir, "skills-home");
  const src = join(tmp.dir, "skills-src");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(join(src, "agents"), { recursive: true });
  writeFileSync(join(src, "agents", "rev.md"), "---\ndescription: d\nskills: [gone, \"p:x\"]\n---\nB\n");
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({ sources: { s: { local: src } }, install: { agents: ["rev@s"] } }));
  const env = claudeOnlyEnv(home);
  const sy = runCli(["sync", "--project-dir", home], env);
  assert.equal(sy.status, 0, sy.stderr);
  assert.match(sy.stdout, /warning: agent rev \(claude\): skills not installed: gone —/);
  const st = runCli(["status", "--project-dir", home], env);
  assert.match(st.stdout, /✓ agents\/rev @s \(skills not installed: gone\)/);
  const js = JSON.parse(runCli(["status", "--json", "--project-dir", home], env).stdout);
  assert.deepEqual(js.scopes[0].declared[0].skillsMissing, ["gone"]);
});

// k85: a ref that would reach git as an option is a config error. Asserts: through the built
// bundle, `sync` exits 2 naming the file, the source and the key on stderr; the SessionStart
// hook on the same project exits 0 with one JSON line whose systemMessage says the same.
test("k85: a project ref starting with \"-\": sync fails naming it, the hook exits 0 with one warning", () => {
  const home = join(tmp.dir, "dash-home");
  const proj = join(tmp.dir, "dash-proj");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(join(proj, ".claude"), { recursive: true });
  const cfg = join(proj, ".claude", "skilletor.json");
  const ref = `--upload-pack=touch '${join(tmp.dir, "dash-pwned")}'`; // never run: a marker in the temp dir
  writeFileSync(cfg, JSON.stringify({
    sources: { team: { git: "https://example.invalid/skills", ref } },
    install: { skills: ["foo@team"] },
  }));
  const env = claudeOnlyEnv(home);
  delete env.CLAUDE_PROJECT_DIR;
  delete env.SKILLETOR_PROJECT_DIR;
  const problem = `${cfg}: sources.team.ref ${JSON.stringify(ref)} must not start with "-" (git would read it as an option)`;

  const sy = runCli(["sync", "--project-dir", proj], env);
  assert.equal(sy.status, 2);
  assert.equal(sy.stderr, `skilletor: config error, nothing changed — ${problem}\n`);

  const hook = runCli(["hook", "session-start"], env, JSON.stringify({ hook_event_name: "SessionStart", source: "startup", cwd: proj }));
  assert.equal(hook.status, 0, hook.stderr);
  assert.equal(hook.stdout, JSON.stringify({ systemMessage: `skilletor: ${problem}` }) + "\n");
  assert.equal(existsSync(join(tmp.dir, "dash-pwned")), false);
});

// k147 (spec §8): CLAUDE_PROJECT_DIR stays the session's project when the session moves.
// Asserts: through the built bundle, `hook cwd-changed` with CLAUDE_PROJECT_DIR naming the
// session's project and a new_cwd in another checkout syncs that checkout – its git top level,
// not the subdirectory – and leaves the session's project as it was; it exits 0 with one JSON
// line, a systemMessage naming the checkout and nothing else.
test("k147: hook cwd-changed syncs the checkout moved into, not CLAUDE_PROJECT_DIR", () => {
  const home = join(tmp.dir, "move-home");
  const src = join(tmp.dir, "move-src");
  const session = join(tmp.dir, "move-session");
  const moved = join(tmp.dir, "move-checkout");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(join(src, "skills", "foo"), { recursive: true });
  writeFileSync(join(src, "skills", "foo", "SKILL.md"), "---\nname: foo\ndescription: foo\n---\nFOO\n");
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({ sources: { s: { local: src } } }));
  for (const dir of [session, moved]) {
    mkdirSync(join(dir, ".claude"), { recursive: true });
    mkdirSync(join(dir, "sub"));
    writeFileSync(join(dir, ".claude", "skilletor.json"), JSON.stringify({ install: { skills: ["foo@s"] } }));
    execFileSync("git", ["init", "-q", "-b", "main", dir]);
  }
  const root = realpathSync(moved);
  const env = claudeOnlyEnv(home, { CLAUDE_PROJECT_DIR: session });
  const input = { hook_event_name: "CwdChanged", old_cwd: session, new_cwd: join(moved, "sub"), cwd: join(moved, "sub") };

  const hook = runCli(["hook", "cwd-changed"], env, JSON.stringify(input), session);
  assert.equal(hook.status, 0, hook.stderr);
  const out = JSON.parse(hook.stdout);
  assert.deepEqual(Object.keys(out), ["systemMessage"]);
  assert.ok(out.systemMessage.startsWith(`skilletor: 1 item(s) updated in ${root}, `), out.systemMessage);
  assert.match(out.systemMessage, / updated — commit (it|them)$/);
  assert.equal(readFileSync(join(moved, ".claude", "skills", "foo", "SKILL.md"), "utf8"), "---\nname: foo\ndescription: foo\n---\nFOO\n");
  assert.equal(existsSync(join(moved, "sub", ".claude")), false);
  assert.equal(existsSync(join(session, ".claude", "skilletor.lock.json")), false);
});

// k149 (spec §8, §14.5): Codex has no CwdChanged; its prompt hook notices the move. Asserts:
// through the built bundle on a Codex-only machine, `hook session-start codex` in
// `main`, then `hook user-prompt-submit codex` of the same session in a plain `git
// worktree add` of it syncs the worktree before it exits 0 – one JSON line, the line and a
// context naming the worktree – and the next prompt there prints nothing.
test("k149: hook user-prompt-submit codex syncs the worktree the session moved into", () => {
  const home = join(tmp.dir, "codex-move-home");
  const codexHome = join(home, ".codex");
  const src = join(tmp.dir, "codex-move-src");
  const main = join(tmp.dir, "codex-move-main");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(codexHome, { recursive: true });
  writeFileSync(join(codexHome, "config.toml"), "");
  mkdirSync(join(src, "skills", "foo"), { recursive: true });
  writeFileSync(join(src, "skills", "foo", "SKILL.md"), "---\nname: foo\ndescription: foo\n---\nFOO\n");
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({ sources: { s: { local: src } } }));
  mkdirSync(join(main, ".claude"), { recursive: true });
  writeFileSync(join(main, ".claude", "skilletor.json"), JSON.stringify({ install: { skills: ["foo@s"] } }));
  const git = (...args: string[]) => execFileSync("git", ["-C", main, "-c", "user.name=t", "-c", "user.email=t@e", ...args]);
  git("init", "-q", "-b", "main");
  const { HERMES_HOME: _h, ...rest } = process.env;
  const env = { ...rest, ...homeEnv(home), CODEX_HOME: codexHome };
  const hook = (event: string, cwd: string, more: Record<string, string> = {}) =>
    runCli(["hook", event, "codex"], env, JSON.stringify({ cwd, session_id: "c1", ...more }), cwd);

  const started = hook("session-start", main, { hook_event_name: "SessionStart", source: "startup" });
  assert.equal(started.status, 0, started.stderr);
  assert.match(JSON.parse(started.stdout).systemMessage, /^skilletor: 1 item\(s\) updated/);
  git("add", "-A");
  git("commit", "-qm", "config and blocks");
  const wt = join(realpathSync(main), ".claude", "worktrees", "backlog");
  git("worktree", "add", "-q", "-b", "backlog", wt);

  const prompt = hook("user-prompt-submit", wt, { hook_event_name: "UserPromptSubmit" });
  assert.equal(prompt.status, 0, prompt.stderr);
  assert.equal(prompt.stdout.trim().split("\n").length, 1);
  const out = JSON.parse(prompt.stdout);
  assert.equal(out.systemMessage, `skilletor: 1 item(s) updated in ${wt}`);
  assert.equal(out.hookSpecificOutput.hookEventName, "UserPromptSubmit");
  assert.match(out.hookSpecificOutput.additionalContext, new RegExp(`^skilletor: in ${wt.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:\n`));
  assert.equal(readFileSync(join(wt, ".agents", "skills", "foo", "SKILL.md"), "utf8"), "---\nname: foo\ndescription: foo\n---\nFOO\n");
  const again = hook("user-prompt-submit", wt, { hook_event_name: "UserPromptSubmit" });
  assert.deepEqual([again.status, again.stdout], [0, ""]);
});

// ---- k160: template failures stay ordinary sync warnings ------------------------------

test("k160: an included template's syntax error warns without crashing; later items install", () => {
  const home = join(tmp.dir, "k160-home");
  const src = join(tmp.dir, "k160-src");
  const proj = join(tmp.dir, "k160-proj");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(join(src, "skills", "bad"), { recursive: true });
  mkdirSync(join(src, "skills", "good"), { recursive: true });
  mkdirSync(join(src, "parts"), { recursive: true });
  mkdirSync(proj);
  writeFileSync(join(src, "skills", "bad", "SKILL.md.njk"), "A\n{% include \"parts/p.md\" %}\n");
  writeFileSync(join(src, "parts", "p.md"), "{% for %}");
  writeFileSync(join(src, "skills", "good", "SKILL.md"), "GOOD\n");
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({
    sources: { s: { local: src } },
    install: { skills: ["bad@s", "good@s"] },
  }));

  const r = runCli(["sync", "--scope", "user", "--project-dir", proj], claudeOnlyEnv(home));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, "");
  assert.match(r.stdout, /warning: template error in skill bad: .*unexpected token: %}/);
  assert.match(r.stdout, /\+ skills\/good/);
  assert.equal(existsSync(join(home, ".claude", "skills", "bad", "SKILL.md")), false);
  assert.equal(readFileSync(join(home, ".claude", "skills", "good", "SKILL.md"), "utf8"), "GOOD\n");
});

// ---- k164: a hook exits 0 whatever its own setup meets (spec §8) ----------------------

/** Run the bundle from a cwd that is gone: `sh` enters `dir`, removes it and execs node there
 *  (Windows removes no process's cwd). */
function runCliFromRemovedCwd(dir: string, args: string[], env: NodeJS.ProcessEnv, input: string) {
  mkdirSync(dir, { recursive: true });
  const script = 'cd "$1" && rmdir "$1" && shift && exec "$@"';
  return spawnSync("sh", ["-c", script, "sh", dir, process.execPath, bundle, ...args], { encoding: "utf8", env, input });
}

const noRemovedCwd = process.platform === "win32" && "Windows cannot remove a process's cwd";

// k192/k193: run each probe in its own shell child so removing its cwd cannot affect the test
// runner. An explicit project root lets a sync install a skill and commit its lock state; without
// one, a normal command exits 1 with the CLI's actionable diagnostic and no internal stack.
test("removed cwd: explicit --project-dir syncs a skill; otherwise the CLI gives a clean error", { skip: noRemovedCwd }, () => {
  const home = join(tmp.dir, "removed-home");
  const src = join(tmp.dir, "removed-src");
  const proj = join(tmp.dir, "removed-proj");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(join(src, "skills", "foo"), { recursive: true });
  mkdirSync(proj);
  writeFileSync(join(src, "skills", "foo", "SKILL.md"), "FOO\n");
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({
    sources: { s: { local: src } },
    install: { skills: ["foo@s"] },
  }));
  const env = claudeOnlyEnv(home);

  const synced = runCliFromRemovedCwd(join(tmp.dir, "removed-explicit"),
    ["sync", "--scope", "user", "--project-dir", proj], env, "");
  assert.deepEqual([synced.status, synced.stderr], [0, ""], synced.stderr);
  assert.equal(readFileSync(join(home, ".claude", "skills", "foo", "SKILL.md"), "utf8"), "FOO\n");
  const lock = JSON.parse(readFileSync(join(home, ".claude", "skilletor.lock.json"), "utf8"));
  assert.deepEqual(Object.keys(lock), ["skills/foo"]);
  assert.deepEqual(Object.keys(lock["skills/foo"].files), ["skills/foo/.gitignore", "skills/foo/SKILL.md"]);

  const missing = runCliFromRemovedCwd(join(tmp.dir, "removed-default"), ["status"], env, "");
  assert.deepEqual([missing.status, missing.stdout], [1, ""]);
  assert.equal(missing.stderr, "skilletor: the current directory no longer exists; pass --project-dir <dir>\n");
  assert.doesNotMatch(missing.stderr, /\n\s+at\s|node:internal|uv_cwd/);

  // k254: a relative project dir needs the cwd it is relative to.
  const relative = runCliFromRemovedCwd(join(tmp.dir, "removed-relative"), ["status", "--project-dir", "proj"], env, "");
  assert.deepEqual([relative.status, relative.stdout, relative.stderr],
    [1, "", "skilletor: the current directory no longer exists; pass --project-dir <dir>\n"]);
});

// Asserts: through the built bundle, run from a cwd that no longer exists (a session whose
// worktree was removed), every hook exits 0 with nothing on stderr. With a project to go by – the
// payload's cwd, or CLAUDE_PROJECT_DIR naming the removed directory itself – it does its work: the
// user scope syncs, then nothing is left to say. With none, the one place left to look is the
// process cwd, and the hook says in one warning line that it is gone. The skill proves rendering
// its install path does not consult that removed cwd (k192).
test("k164: a hook run from a removed cwd exits 0 and still syncs", { skip: noRemovedCwd }, () => {
  const home = join(tmp.dir, "k164-home");
  const src = join(tmp.dir, "k164-src");
  const proj = join(tmp.dir, "k164-proj");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(join(src, "skills", "house"), { recursive: true });
  mkdirSync(proj);
  writeFileSync(join(src, "skills", "house", "SKILL.md"), "HOUSE\n");
  // checkInterval 0: the prompt hook starts no background sync that would outlive the test.
  const cfg = { sources: { s: { local: src } }, install: { skills: ["house@s"] }, checkInterval: 0 };
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify(cfg));
  const env = claudeOnlyEnv(home);
  const gone = (n: number) => join(tmp.dir, `k164-gone-${n}`);

  const first = runCliFromRemovedCwd(gone(1), ["hook", "session-start"], env,
    JSON.stringify({ hook_event_name: "SessionStart", source: "startup", cwd: proj }));
  assert.deepEqual([first.status, first.stderr], [0, ""], first.stderr);
  assert.match(JSON.parse(first.stdout).systemMessage, /^skilletor: 1 item\(s\) updated/);
  assert.equal(readFileSync(join(home, ".claude", "skills", "house", "SKILL.md"), "utf8"), "HOUSE\n");

  for (const [n, event, name] of [[2, "session-start", "SessionStart"], [3, "user-prompt-submit", "UserPromptSubmit"]] as const) {
    const r = runCliFromRemovedCwd(gone(n), ["hook", event], { ...env, CLAUDE_PROJECT_DIR: gone(n) }, JSON.stringify({ hook_event_name: name, cwd: gone(n) }));
    assert.deepEqual([r.status, r.stderr, r.stdout], [0, "", ""], event);
  }

  const lost = runCliFromRemovedCwd(gone(4), ["hook", "session-start"], env, JSON.stringify({ hook_event_name: "SessionStart" }));
  assert.deepEqual([lost.status, lost.stderr], [0, ""], lost.stderr);
  assert.equal(lost.stdout.split("\n").length, 2, lost.stdout);
  const out = JSON.parse(lost.stdout);
  assert.deepEqual(Object.keys(out), ["systemMessage"]);
  assert.match(out.systemMessage, /^skilletor: ENOENT: .*uv_cwd$/);
});

// Asserts: a throw in the hook command's own setup – here os.homedir(), faulted by a preload –
// still ends in exit 0 with one warning line and nothing on stderr. Before k164 it reached the
// entry point's handler: exit 1 and a stack trace, as the removed cwd did.
test("k164: a hook whose setup throws exits 0 with one warning line", () => {
  const preload = join(tmp.dir, "k164-no-home.mjs");
  writeFileSync(preload, [
    'import os from "node:os";',
    'os.homedir = () => { throw new Error("no home directory (test fault)"); };', // src/cli.ts calls os.homedir()
  ].join("\n"));
  for (const [event, name] of [["session-start", "SessionStart"], ["user-prompt-submit", "UserPromptSubmit"]] as const) {
    const r = spawnSync(process.execPath, ["--preload", preload, bundle, "hook", event], {
      encoding: "utf8", env: process.env, input: JSON.stringify({ hook_event_name: name }), cwd: noProject,
    });
    assert.deepEqual([r.status, r.stderr], [0, ""], `${event}: ${r.stderr}`);
    assert.equal(r.stdout, JSON.stringify({ systemMessage: "skilletor: no home directory (test fault)" }) + "\n", event);
  }
});

// k316 (spec §14.5): Codex started from a Claude Code shell inherits CLAUDE_PROJECT_DIR.
// Asserts: under the host codex it is ignored – a session in a repository without a skilletor
// config neither syncs that project nor gets its rules, not even once its rules file is there,
// and one in a repository with a config gets its own; the host claude-code syncs the project
// the same variable names; SKILLETOR_PROJECT_DIR names the project under codex too.
test("k316: hook session-start codex ignores an inherited CLAUDE_PROJECT_DIR, not SKILLETOR_PROJECT_DIR", () => {
  const home = join(tmp.dir, "k316-home");
  const src = join(tmp.dir, "k316-src");
  mkdirSync(join(home, ".codex"), { recursive: true });
  writeFileSync(join(home, ".codex", "installation_id"), "test\n"); // Codex is in use
  mkdirSync(join(home, ".claude"));
  mkdirSync(join(src, "rules"), { recursive: true });
  for (const name of ["theirs", "own"]) writeFileSync(join(src, "rules", `${name}.md`), `Rule ${name}.\n`);
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({ sources: { s: { local: src } } }));
  const repo = (name: string, rule?: string) => {
    const dir = join(tmp.dir, `k316-${name}`);
    mkdirSync(join(dir, "sub"), { recursive: true });
    execFileSync("git", ["init", "-q", "-b", "main", dir]);
    if (rule) {
      mkdirSync(join(dir, ".claude"));
      writeFileSync(join(dir, ".claude", "skilletor.json"), JSON.stringify({ targets: ["codex"], install: { rules: [`${rule}@s`] } }));
    }
    return dir;
  };
  const inherited = repo("inherited", "theirs");
  const bare = repo("bare");
  const configured = repo("configured", "own");
  const env: NodeJS.ProcessEnv = { ...process.env, ...homeEnv(home), CODEX_HOME: join(home, ".codex"), CLAUDE_PROJECT_DIR: inherited };
  const start = (host: string, cwd: string, extra: NodeJS.ProcessEnv = {}) => {
    const input = JSON.stringify({ hook_event_name: "SessionStart", source: "startup", cwd, session_id: "s1" });
    const r = runCli(["hook", "session-start", host], { ...env, ...extra }, input);
    assert.deepEqual([r.status, r.stderr], [0, ""], r.stderr);
    return r.stdout;
  };
  const rulesFile = join(inherited, ".codex", "skilletor-rules.md");

  assert.equal(start("codex", join(bare, "sub")), "");
  assert.equal(existsSync(join(inherited, ".claude", "skilletor.lock.json")), false);
  assert.equal(existsSync(rulesFile), false);
  assert.match(start("codex", join(configured, "sub")), /Rule own\./);

  assert.match(JSON.parse(start("claude-code", bare)).systemMessage, /^skilletor: 1 item\(s\) updated/);
  assert.match(readFileSync(rulesFile, "utf8"), /Rule theirs\./);
  assert.equal(start("codex", bare), "");
  assert.match(start("codex", bare, { SKILLETOR_PROJECT_DIR: inherited }), /Rule theirs\./);
});

// Asserts: a hook whose project is known (CLAUDE_PROJECT_DIR) runs no git to find one – here a
// prompt hook with nothing to do, which needs no git at all: a `git` first on PATH that logs its
// calls is never called. Before k164 every hook ran `git rev-parse` on the process cwd first.
test("k164: a hook with its project known runs no git rev-parse", { skip: process.platform === "win32" && "a shell script as git" }, () => {
  const home = join(tmp.dir, "k164-git-home");
  const bin = join(tmp.dir, "k164-git-bin");
  const log = join(tmp.dir, "k164-git.log");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(bin);
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({ checkInterval: 0 }));
  writeFileSync(join(bin, "git"), `#!/bin/sh\nprintf '%s\\n' "$*" >> '${log}'\nexit 1\n`, { mode: 0o755 });
  const env = claudeOnlyEnv(home, { CLAUDE_PROJECT_DIR: noProject, PATH: `${bin}${delimiter}${process.env.PATH ?? ""}` });
  const r = runCli(["hook", "user-prompt-submit"], env, JSON.stringify({ hook_event_name: "UserPromptSubmit", cwd: noProject }));
  assert.deepEqual([r.status, r.stderr, r.stdout], [0, "", ""]);
  assert.equal(existsSync(log) ? readFileSync(log, "utf8") : "", "");
});

// ---- k87: strings from a config, a source or git are display-safe --------------------

/** An ANSI color escape, a BEL, a right-to-left override and a newline. */
const EVIL = "\u001b[31mred\u0007\u202eevil\nnext";
/** How EVIL shows: each of them escaped the JSON way, the text around them as it was. */
const SHOWN = "\\u001b[31mred\\u0007\\u202eevil\\nnext";
/** A character no output line carries raw (a tab may; a newline only between lines). */
const RAW = /(?![\t\n])[\p{Cc}\p{Bidi_Control}\u200b\u2028\u2029\u2060\ufeff]/u;

/** A home, a project whose config (a cloned repo) declares a source placed with EVIL. Its name
 *  is plain: one with EVIL is a config error since k95 (the next test). */
function evilProject(tag: string) {
  const home = join(tmp.dir, `${tag}-home`);
  const proj = join(tmp.dir, `${tag}-proj`);
  const payload = join(tmp.dir, `${tag}-payload`);
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(join(proj, ".claude"), { recursive: true });
  writeFileSync(join(proj, ".claude", "skilletor.json"), JSON.stringify({
    sources: { team: { local: payload + EVIL } },
    install: { skills: ["foo@team"] },
  }));
  return { home, proj, payload, env: claudeOnlyEnv(home), common: ["--project-dir", proj] };
}

// Asserts: `status`, `source list` and `trust` name an untrusted project source whose address
// carries EVIL escaped, each on its one line, nothing raw; `status --json` carries it escaped
// too, and parses back to the very address (JSON's own escapes).
test("k87: status, source list and trust show a project source's address escaped", () => {
  const p = evilProject("k87-status");
  const st = runCli(["status", "--scope", "project", ...p.common], p.env);
  assert.equal(st.status, 0, st.stderr);
  assert.doesNotMatch(st.stdout, RAW);
  assert.ok(st.stdout.split("\n").includes(`  trust: team (local ${p.payload}${SHOWN})`), st.stdout);

  const json = runCli(["status", "--scope", "project", "--json", ...p.common], p.env);
  assert.equal(json.status, 0, json.stderr);
  assert.doesNotMatch(json.stdout, RAW);
  assert.ok(json.stdout.includes(`"url": ${JSON.stringify(p.payload).slice(0, -1)}${SHOWN}"`), json.stdout);
  assert.deepEqual(JSON.parse(json.stdout).scopes[0].trustRequests, [{ name: "team", kind: "local", url: p.payload + EVIL }]);

  const list = runCli(["source", "list", ...p.common], p.env);
  assert.equal(list.status, 0, list.stderr);
  // The address as JSON writes it: a Windows path's backslashes doubled.
  assert.equal(list.stdout, `team [project] {"local":${JSON.stringify(p.payload).slice(0, -1)}${SHOWN}"}\n`);

  const trust = runCli(["trust", "team", ...p.common], p.env);
  assert.equal(trust.status, 0, trust.stderr);
  assert.equal(trust.stdout, `trusted source team (local ${p.payload}${SHOWN})\n`);
});

// k297. Asserts: `source list` (text and --json alike) names the config file the backend in
// use came from, and `local` for the project's skilletor.local.json – which counted as `user`
// before, as it does for trust (spec §3). A local-file field that is not the one in use, or a
// local-file entry without that field, leaves the label with the file that gave it.
test("k297: source list shows [local] for a backend from skilletor.local.json", () => {
  const home = join(tmp.dir, "k297-home");
  const proj = join(tmp.dir, "k297-proj");
  const src = join(tmp.dir, "k297-src");
  for (const d of [join(home, ".claude"), join(proj, ".claude"), join(src, "skills", "foo")]) mkdirSync(d, { recursive: true });
  const missing = join(tmp.dir, "k297-missing");
  const git = "https://example.com/team.git";
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({ sources: {
    mine: { local: src },
    viaUser: { git: "https://example.com/user.git" },
  } }));
  writeFileSync(join(proj, ".claude", "skilletor.json"), JSON.stringify({ sources: {
    team: { git, ref: "v1" },
    fallback: { git },
  } }));
  writeFileSync(join(proj, ".claude", "skilletor.local.json"), JSON.stringify({ sources: {
    own: { local: src },                 // declared only here
    team: { local: src },                // author mode over the project's git, directory there
    fallback: { local: missing },        // directory missing: the project's git is used
    mine: { git: "https://example.com/local.git" }, // the user's local is used
    viaUser: { ref: "v2" },              // no backend field of its own
  } }));
  const env = claudeOnlyEnv(home);
  const common = ["--project-dir", proj];

  const list = runCli(["source", "list", ...common], env);
  assert.equal(list.status, 0, list.stderr);
  const lines = list.stdout.trimEnd().split("\n").sort();
  assert.deepEqual(lines, [
    `fallback [project] ${JSON.stringify({ git, local: missing })}`,
    `mine [user] ${JSON.stringify({ git: "https://example.com/local.git", local: src })}`,
    `own [local] ${JSON.stringify({ local: src })}`,
    `team [local] ${JSON.stringify({ git, ref: "v1", local: src })}`,
    `viaUser [user] ${JSON.stringify({ git: "https://example.com/user.git", ref: "v2" })}`,
  ]);

  const json = runCli(["source", "list", "--json", ...common], env);
  assert.equal(json.status, 0, json.stderr);
  const origins = Object.fromEntries((JSON.parse(json.stdout) as { name: string; origin: string }[]).map((s) => [s.name, s.origin]));
  assert.deepEqual(origins, { fallback: "project", mine: "user", own: "local", team: "local", viaUser: "user" });
});

// Asserts: a source name with EVIL – a config error (k95), found before the source's unknown
// key – is one escaped line on sync's and check's stderr, nothing changed, and the SessionStart
// hook through the binary gives that line as its systemMessage; an error thrown for an unknown
// source of that name shows no raw escape, BEL or override.
test("k87: a config error or a failed command naming such a source is escaped on stderr and in the hook", () => {
  const p = evilProject("k87-error");
  const cfg = join(p.proj, ".claude", "skilletor.json");
  writeFileSync(cfg, JSON.stringify({ sources: { [`team${EVIL}`]: { local: "/src", x: 1 } } }));
  const problem = `${cfg}: source name "team${SHOWN}" is not valid ` +
    `(ASCII letters, digits, ".", "_" and "-", starting with a letter or digit)`;

  const sy = runCli(["sync", ...p.common], p.env);
  assert.equal(sy.status, 2);
  assert.equal(sy.stderr, `skilletor: config error, nothing changed — ${problem}\n`);
  assert.equal(existsSync(join(p.proj, ".claude", "skilletor.lock.json")), false, "nothing written");
  assert.equal(existsSync(join(p.home, ".claude", "skilletor.lock.json")), false, "nothing written");
  const ch = runCli(["check", ...p.common], p.env);
  assert.equal(ch.status, 2);
  assert.equal(ch.stderr, `skilletor: ${problem}\n`);

  const env = { ...p.env };
  delete env.CLAUDE_PROJECT_DIR;
  delete env.SKILLETOR_PROJECT_DIR;
  const hook = runCli(["hook", "session-start"], env, JSON.stringify({ hook_event_name: "SessionStart", source: "startup", cwd: p.proj }));
  assert.equal(hook.status, 0, hook.stderr);
  assert.doesNotMatch(hook.stdout, RAW);
  assert.deepEqual(JSON.parse(hook.stdout), { systemMessage: `skilletor: ${problem}` });

  writeFileSync(cfg, "{}");
  const un = runCli(["install", `foo@team${EVIL}`, ...p.common], p.env);
  assert.equal(un.status, 1);
  assert.doesNotMatch(un.stderr, /[\u001b\u0007\u202e]/);
  assert.ok(un.stderr.includes("team\\u001b[31mred\\u0007\\u202eevil"), un.stderr);
});

// Asserts: `available` shows a source's free text – a skill's description, a bundle's – with
// EVIL escaped and each item on its line(s), while ordinary text (umlauts, emoji, a tab) is
// printed as written.
test("k87: available shows a source's descriptions escaped, ordinary text as written", () => {
  const home = join(tmp.dir, "k87-av-home");
  const proj = join(tmp.dir, "k87-av-proj");
  const src = join(tmp.dir, "k87-av-src");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(proj, { recursive: true });
  mkdirSync(join(src, "skills", "foo"), { recursive: true });
  mkdirSync(join(src, "bundles"), { recursive: true });
  const oneLine = EVIL.replace("\n", " ");
  writeFileSync(join(src, "skills", "foo", "SKILL.md"), `---\nname: foo\ndescription: Grüße 🍳\tok ${oneLine}\n---\nFOO\n`);
  writeFileSync(join(src, "bundles", "b.yaml"), `description: ${JSON.stringify(`Perl${EVIL}`)}\nskills: [foo]\n`);
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({ sources: { shared: { local: src } } }));
  const env = claudeOnlyEnv(home);

  const av = runCli(["available", "shared", "--project-dir", proj], env);
  assert.equal(av.status, 0, av.stderr);
  assert.doesNotMatch(av.stdout, RAW);
  assert.deepEqual(av.stdout.split("\n").filter(Boolean).sort(), [
    `    skill:foo`,
    `  bundle b@shared — Perl${SHOWN}`,
    `  skill foo@shared — Grüße 🍳\tok ${SHOWN.replace("\\n", " ")}`,
  ].sort());
});

// k101: `add` never replaces a source, through the real binary. Two local directories both
// named `tools` derive the same name. Asserts: the same address again exits 0, says the entry
// is kept and leaves the file byte-identical; the other address exits 1 with the existing
// address and the fix on stderr, nothing on stdout, and the file byte-identical.
test("k101: add of a taken name: same address kept (exit 0), another address refused (exit 1)", () => {
  const home = join(tmp.dir, "k101-home");
  const proj = join(tmp.dir, "k101-proj");
  const a = join(tmp.dir, "k101-a", "tools");
  const b = join(tmp.dir, "k101-b", "tools");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(proj, { recursive: true });
  for (const d of [a, b]) {
    mkdirSync(join(d, "skills", "foo"), { recursive: true });
    writeFileSync(join(d, "skills", "foo", "SKILL.md"), "---\nname: foo\ndescription: foo\n---\nFOO\n");
  }
  const env = claudeOnlyEnv(home);
  const common = ["--project-dir", proj];
  const cfg = join(home, ".claude", "skilletor.json");

  const first = runCli(["add", a, ...common], env);
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /^added source tools /m);
  const written = readFileSync(cfg);

  const again = runCli(["add", a, ...common], env);
  assert.equal(again.status, 0, again.stderr);
  assert.ok(again.stdout.includes(`source tools already added (${JSON.stringify({ local: a })}), kept as is`), again.stdout);
  assert.deepEqual(readFileSync(cfg), written, "same address: config byte-identical");

  const other = runCli(["add", b, ...common], env);
  assert.equal(other.status, 1, other.stderr);
  assert.equal(other.stdout, "");
  assert.ok(other.stderr.startsWith(`skilletor: source "tools" in ${cfg} is local ${a}`), other.stderr);
  assert.ok(other.stderr.includes(`skilletor add <name> ${b}`), other.stderr);
  assert.ok(other.stderr.includes("skilletor source remove tools"), other.stderr);
  assert.deepEqual(readFileSync(cfg), written, "another address: config byte-identical");
});

// `add --path <dir>` through the real binary. Asserts: `--path a --path=b` writes the list in
// that order and says so on stdout; one `--path` writes a string; a `--path` without a directory
// is exit 2 before anything is written; --help names the option.
test("add --path: repeatable, written as a string or a list; a missing directory is exit 2", () => {
  const home = join(tmp.dir, "path-home");
  const proj = join(tmp.dir, "path-proj");
  const src = join(tmp.dir, "path-src", "col");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(proj, { recursive: true });
  for (const dir of ["a/one", "b/two", "c/three"]) {
    mkdirSync(join(src, dir), { recursive: true });
    writeFileSync(join(src, dir, "SKILL.md"), `---\nname: ${dir.split("/")[1]}\ndescription: x\n---\nX\n`);
  }
  const env = claudeOnlyEnv(home);
  const cfg = join(home, ".claude", "skilletor.json");

  const missing = runCli(["add", "col", src, "--project-dir", proj, "--path"], env);
  assert.equal(missing.status, 2, missing.stderr);
  assert.equal(missing.stderr, "skilletor: --path needs a directory\n");
  assert.equal(existsSync(cfg), false, "nothing written");

  const two = runCli(["add", "col", src, "--path", "a", "--project-dir", proj, "--path=b"], env);
  assert.equal(two.status, 0, two.stderr);
  assert.ok(two.stdout.includes(`added source col (${JSON.stringify({ local: src, path: ["a", "b"] })})`), two.stdout);
  assert.deepEqual(JSON.parse(readFileSync(cfg, "utf8")).sources, { col: { local: src, path: ["a", "b"] } });

  const one = runCli(["add", "solo", src, "--path", "c", "--project-dir", proj], env);
  assert.equal(one.status, 0, one.stderr);
  assert.deepEqual(JSON.parse(readFileSync(cfg, "utf8")).sources.solo, { local: src, path: "c" });

  const available = runCli(["available", "--project-dir", proj], env);
  assert.equal(available.status, 0, available.stderr);
  const offered = available.stdout.trim().split("\n").map((l) => l.trim().split(" ")[1]).sort();
  assert.deepEqual(offered, ["one@col", "three@solo", "two@col"], available.stdout);

  const help = runCli(["--help"]);
  assert.match(help.stdout, /--path <dir>/);
});

// k103: the sync that add, install, uninstall and source remove run after their edit stops at
// a config error (here: no harness on the machine). Asserts, per command: exit 2 as `sync`;
// the error on stderr, not stdout; stderr says the edit was saved and names the config file,
// never "nothing changed"; the file keeps the edit (no rollback). An `add` that keeps an
// existing entry writes nothing: exit 2 with sync's own message, config byte-identical.
test("k103: a config error in the sync after add, install, uninstall, source remove: exit 2, edit kept and named", () => {
  const src = join(tmp.dir, "k103-src");
  mkdirSync(join(src, "skills", "foo"), { recursive: true });
  writeFileSync(join(src, "skills", "foo", "SKILL.md"), "---\nname: foo\ndescription: foo\n---\nFOO\n");
  const shared = { shared: { local: src } };
  const cases: { label: string; config: object; args: string[]; trust?: true; saved: boolean; after: (cfg: any) => void }[] = [
    { label: "add", config: {}, args: ["add", "shared", src], saved: true,
      after: (cfg) => assert.deepEqual(cfg.sources, shared) },
    { label: "add (kept)", config: { sources: shared }, args: ["add", "shared", src], saved: false,
      after: (cfg) => assert.deepEqual(cfg, { sources: shared }) },
    { label: "install", config: { sources: shared }, args: ["install", "foo@shared"], trust: true, saved: true,
      after: (cfg) => assert.deepEqual(cfg.install, { skills: ["foo@shared"] }) },
    { label: "uninstall", config: { sources: shared, install: { skills: ["foo@shared"] } }, args: ["uninstall", "foo@shared"],
      saved: true, after: (cfg) => assert.deepEqual(cfg, { sources: shared }) },
    { label: "source remove", config: { sources: shared }, args: ["source", "remove", "shared"], saved: true,
      after: (cfg) => assert.equal(cfg.sources, undefined) },
  ];
  for (const [i, c] of cases.entries()) {
    const home = join(tmp.dir, `k103-home-${i}`);
    const proj = join(tmp.dir, `k103-proj-${i}`);
    mkdirSync(join(home, ".claude"), { recursive: true });
    mkdirSync(proj, { recursive: true });
    const cfg = join(home, ".claude", "skilletor.json");
    writeFileSync(cfg, JSON.stringify(c.config, null, 2) + "\n");
    // No harness marker in this HOME: every sync stops at a config error.
    const env = { ...process.env, ...homeEnv(home), CODEX_HOME: join(home, ".no-codex") };
    const common = ["--project-dir", proj];
    if (c.trust) assert.equal(runCli(["trust", "shared", ...common], env).status, 0, `${c.label}: trust`);
    const before = readFileSync(cfg);

    const r = runCli([...c.args, ...common], env);
    assert.equal(r.status, 2, `${c.label}: ${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /^skilletor: config error, .*no agent harness detected/m, `${c.label}: ${r.stderr}`);
    assert.doesNotMatch(r.stdout, /config error/, `${c.label}: ${r.stdout}`);
    if (c.saved) {
      assert.ok(r.stderr.includes(`the config edit itself was saved in ${cfg}`), `${c.label}: ${r.stderr}`);
      assert.doesNotMatch(r.stderr, /nothing changed/, `${c.label}: ${r.stderr}`);
    } else {
      assert.match(r.stderr, /^skilletor: config error, nothing changed — /m, `${c.label}: ${r.stderr}`);
      assert.doesNotMatch(r.stderr, /saved/, `${c.label}: ${r.stderr}`);
      assert.deepEqual(readFileSync(cfg), before, `${c.label}: config byte-identical`);
    }
    c.after(JSON.parse(readFileSync(cfg, "utf8")));
  }
});

// k114: `source remove` of a name the target config lacks printed "removed source", exited 0
// after a sync, and since k103 claimed "the config edit itself was saved" when that sync hit a
// config error. Asserts, through the real binary: exit 1, nothing on stdout (no "removed"
// line), the exact error on stderr naming the target config and where else the name is
// declared; both configs byte-identical and no lock written (no sync ran). With no harness
// detected – the sync would stop at a config error – still exit 1, never "saved".
test("k114: source remove of a name the target config lacks exits 1, prints no removed line, writes nothing", () => {
  const src = join(tmp.dir, "k114-src");
  mkdirSync(join(src, "skills", "foo"), { recursive: true });
  writeFileSync(join(src, "skills", "foo", "SKILL.md"), "---\nname: foo\ndescription: foo\n---\nFOO\n");
  for (const harness of [true, false]) {
    const home = join(tmp.dir, `k114-home-${harness}`);
    const proj = join(tmp.dir, `k114-proj-${harness}`);
    mkdirSync(join(home, ".claude"), { recursive: true });
    mkdirSync(join(proj, ".claude"), { recursive: true });
    const env = harness ? claudeOnlyEnv(home) : { ...process.env, ...homeEnv(home), CODEX_HOME: join(home, ".no-codex") };
    const common = ["--project-dir", proj];
    const cfg = join(home, ".claude", "skilletor.json");
    const projCfg = join(proj, ".claude", "skilletor.json");
    writeFileSync(cfg, JSON.stringify({ sources: { shared: { local: src } }, install: { skills: ["foo@shared"] } }, null, 2) + "\n");
    writeFileSync(projCfg, JSON.stringify({ sources: { team: { local: src } } }, null, 2) + "\n");
    const before = [readFileSync(cfg), readFileSync(projCfg)];
    const cases: [string[], string][] = [
      [["source", "remove", "nope"], `source "nope" is not declared in the user config (${cfg}); it is not a configured source`],
      [["source", "remove", "nope", "--project", "--force"],
        `source "nope" is not declared in the project config (${projCfg}); it is not a configured source`],
      [["source", "remove", "team"], `source "team" is not declared in the user config (${cfg}); the project config declares it (use --project)`],
      [["source", "remove", "shared", "--project"],
        `source "shared" is not declared in the project config (${projCfg}); the user config declares it (run without --project)`],
    ];
    for (const [args, message] of cases) {
      const label = `${harness ? "" : "no harness: "}${args.join(" ")}`;
      const r = runCli([...args, ...common], env);
      assert.equal(r.status, 1, `${label}: ${r.stdout}${r.stderr}`);
      assert.equal(r.stdout, "", label);
      assert.equal(r.stderr, `skilletor: ${message}\n`, label);
      assert.deepEqual([readFileSync(cfg), readFileSync(projCfg)], before, `${label}: configs byte-identical`);
      assert.equal(existsSync(join(home, ".claude", "skilletor.lock.json")), false, `${label}: no sync, no user lock`);
      assert.equal(existsSync(join(proj, ".claude", "skilletor.lock.json")), false, `${label}: no sync, no project lock`);
    }
  }
});

// k120: `source remove` of an entry config load refuses exited 1 naming the file, `--force`
// or not, so only a hand edit removed it. Asserts, through the real binary: the one refused
// entry of the target config – an http:// url in the user config, a `ref: ""` in the project
// config with --project – is removed, exit 0, "removed source" on stdout, nothing on stderr,
// the file's other keys kept. A second refused source in the file: exit 2 (a config error,
// k170), load's error for that one on stderr, nothing on stdout, file byte-identical, no lock. In use: exit 1 without
// --force, file byte-identical; with --force exit 2 as any `source remove` whose sync stops
// at a config error (k103) – the item left without its source – the edit saved and named.
test("k120: source remove of the one entry config load refuses removes it; any other config error exits 2", () => {
  const home = join(tmp.dir, "k120-home");
  const proj = join(tmp.dir, "k120-proj");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(join(proj, ".claude"), { recursive: true });
  const env = claudeOnlyEnv(home);
  const common = ["--project-dir", proj];
  const cfg = join(home, ".claude", "skilletor.json");
  const projCfg = join(proj, ".claude", "skilletor.json");
  const noLock = (label: string) => {
    assert.equal(existsSync(join(home, ".claude", "skilletor.lock.json")), false, `${label}: no user lock`);
    assert.equal(existsSync(join(proj, ".claude", "skilletor.lock.json")), false, `${label}: no project lock`);
  };
  const web = `"web": { "url": "http://host/x.tar.gz" }`;

  writeFileSync(cfg, `{ "sources": { ${web} }, "vars": { "x": 1 } }\n`);
  let r = runCli(["source", "remove", "web", ...common], env);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.stdout, "removed source web\n");
  assert.equal(r.stderr, "");
  assert.equal(readFileSync(cfg, "utf8"), `{\n  "vars": {\n    "x": 1\n  }\n}\n`);

  // No managed .gitignore block: the sync has nothing to report, so the removed line shows.
  writeFileSync(projCfg, `{ "sources": { "tools": { "git": "https://example.invalid/Getty/tools", "ref": "" } }, "gitignore": false }\n`);
  r = runCli(["source", "remove", "tools", "--project", "--force", ...common], env);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.stdout, "removed source tools\n");
  assert.equal(r.stderr, "");
  assert.equal(readFileSync(projCfg, "utf8"), `{\n  "gitignore": false\n}\n`);
  rmSync(projCfg);

  const two = `{ "sources": { ${web}, "other": { "git": "https://example.invalid/o", "ref": "" } } }\n`;
  writeFileSync(cfg, two);
  for (const force of [[], ["--force"]]) {
    r = runCli(["source", "remove", "web", ...force, ...common], env);
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.equal(r.stdout, "");
    assert.equal(r.stderr, `skilletor: ${cfg}: sources.other.ref "" must not be empty (omit "ref" for the remote's HEAD)\n`);
    assert.equal(readFileSync(cfg, "utf8"), two, "byte-identical");
    noLock(`two refused ${force}`);
  }

  const used = `{ "sources": { ${web} }, "install": { "skills": ["foo@web"] } }\n`;
  writeFileSync(cfg, used);
  r = runCli(["source", "remove", "web", ...common], env);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal(r.stdout, "");
  assert.equal(r.stderr, `skilletor: source "web" still has installed items; use --force to remove anyway\n`);
  assert.equal(readFileSync(cfg, "utf8"), used, "byte-identical");
  noLock("in use");
  r = runCli(["source", "remove", "web", "--force", ...common], env);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.equal(r.stdout, "");
  assert.equal(r.stderr,
    `skilletor: config error, nothing synced — ${cfg}: user install "foo@web" references unknown source "web"\n` +
    `skilletor: the config edit itself was saved in ${cfg} (not rolled back); fix the error, then run skilletor sync\n`);
  assert.deepEqual(JSON.parse(readFileSync(cfg, "utf8")), { install: { skills: ["foo@web"] } });
});

// k110: `add` of a spec that resolves to a url config load refuses (http://, file://) wrote it,
// and the sync after it failed (exit 2 since k103, "the edit was saved") – a config every later
// sync and `source remove` refused. Asserts, through the real binary: exit 1 as any refusal
// before the edit, nothing on stdout, stderr names the value and the https rule and never says
// "saved"; the user config byte-identical, no project config; the config still loads.
test("k110: add of an http:// or file:// tarball exits 1 before writing, config untouched and loadable", () => {
  const home = join(tmp.dir, "k110-home");
  const proj = join(tmp.dir, "k110-proj");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(proj, { recursive: true });
  const env = claudeOnlyEnv(home);
  const common = ["--project-dir", proj];
  const cfg = join(home, ".claude", "skilletor.json");
  writeFileSync(cfg, `{ "sources": { "keep": { "local": ${JSON.stringify(home)} } } }\n`);
  const written = readFileSync(cfg);
  const cases: [string[], string][] = [
    [["add", "http://host/x.tar.gz"], `skilletor: cannot add http://host/x.tar.gz: sources.host.url "http://host/x.tar.gz" must be an https:// URL; nothing was changed\n`],
    [["add", "web", "file:///x.tar.gz", "--project"], `skilletor: cannot add file:///x.tar.gz: sources.web.url "file:///x.tar.gz" must be an https:// URL; nothing was changed\n`],
  ];
  for (const [args, stderr] of cases) {
    const r = runCli([...args, ...common], env);
    assert.equal(r.status, 1, `${args.join(" ")}: ${r.stdout}${r.stderr}`);
    assert.equal(r.stdout, "");
    assert.equal(r.stderr, stderr);
    assert.deepEqual(readFileSync(cfg), written, "user config byte-identical");
    assert.equal(existsSync(join(proj, ".claude", "skilletor.json")), false, "no project config");
  }
  const list = runCli(["source", "list", ...common], env);
  assert.equal(list.status, 0, list.stderr);
  assert.match(list.stdout, /^keep \[user\] /m);
});

// k116: `add` of an address the config already holds kept that entry – trusted it and synced –
// even when config load refuses its other fields (a hand-written `ref: ""`), and the sync then
// exited 2. Asserts, through the real binary: exit 1 as any refusal before the edit, nothing on
// stdout, stderr quotes load's error for the entry and both ways out; the config byte-identical,
// nothing trusted, no lock (no sync ran).
test("k116: add of an address whose kept entry config load refuses exits 1, trusts nothing", () => {
  const home = join(tmp.dir, "k116-home");
  const proj = join(tmp.dir, "k116-proj");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(join(proj, ".claude"), { recursive: true });
  const env = claudeOnlyEnv(home);
  const common = ["--project-dir", proj];
  const url = "https://example.invalid/Getty/tools";
  const cases: [string, string[], string, string][] = [
    [join(home, ".claude", "skilletor.json"), ["add", url], `"ref": ""`, `sources.tools.ref "" must not be empty (omit "ref" for the remote's HEAD)`],
    [join(proj, ".claude", "skilletor.json"), ["add", "tools", url, "--project"], `"ref": "-x"`,
      `sources.tools.ref "-x" must not start with "-" (git would read it as an option)`],
  ];
  for (const [cfg, args, field, problem] of cases) {
    const raw = `{ "sources": { "tools": { "git": "${url}", ${field} } } }\n`;
    writeFileSync(cfg, raw);
    const r = runCli([...args, ...common], env);
    const flag = args.includes("--project") ? " --project" : "";
    assert.equal(r.status, 1, `${args.join(" ")}: ${r.stdout}${r.stderr}`);
    assert.equal(r.stdout, "");
    assert.equal(r.stderr, `skilletor: cannot add ${url}: ${cfg}: ${problem}; nothing was changed. ` +
      `Source "tools" there already has this address: fix its entry by hand, or remove it (skilletor source remove tools${flag}).\n`);
    assert.equal(readFileSync(cfg, "utf8"), raw, "config byte-identical");
    assert.equal(existsSync(join(home, ".claude", "skilletor", "trust.json")), false, "nothing trusted");
    assert.equal(existsSync(join(home, ".claude", "skilletor.lock.json")), false, "no sync, no user lock");
    assert.equal(existsSync(join(proj, ".claude", "skilletor.lock.json")), false, "no sync, no project lock");
    rmSync(cfg);
  }
});
