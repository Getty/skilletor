// The `hermes` target and the Hermes plugin against real Hermes Agent (spec §16.6): the built
// CLI installs into a throwaway HERMES_HOME, and a fresh Hermes process per step looks at it
// through Hermes' own skill listing, plugin loader and hook dispatch. No real model is called:
// the one case that runs a whole turn (`hermes chat -q`) answers it from a stub endpoint here.
//
// $HERMES_PYTHON, else ~/dev/hermes-citiai/.dev/venv/bin/python; skipped without it. The
// throwaway homes live under <checkout>/.tmp-hermes (gitignored), never under the system temp
// directory – a tmpfs on the machine this was written on – and are removed afterwards.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import {
  accessSync, chmodSync, constants, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, symlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { delimiter, dirname, join } from "node:path";
import { buildTo } from "../scripts/bundle.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const PLUGIN = join(root, "hermes", "skilletor");
const HERMES_PYTHON = process.env.HERMES_PYTHON || join(homedir(), "dev/hermes-citiai/.dev/venv/bin/python");
const HERMES = join(dirname(HERMES_PYTHON), "hermes");

function executable(file: string): boolean {
  try {
    accessSync(file, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

const skip = executable(HERMES_PYTHON) && executable(HERMES) ? false : `no Hermes Agent at ${HERMES_PYTHON}`;

const SCRATCH = join(root, ".tmp-hermes");
const run = join(SCRATCH, `real-${process.pid}`);
/** The CLI under test: a shim around a bundle built from this source, not the committed dist/. */
let cli: string;

before(async () => {
  if (skip) return;
  mkdirSync(run, { recursive: true });
  const bundle = join(run, "skilletor.mjs");
  buildTo(bundle);
  cli = join(run, "skilletor");
  writeFileSync(cli, `#!/bin/sh\nexec '${process.execPath}' '${bundle}' "$@"\n`);
  chmodSync(cli, 0o755);
});

after(() => {
  rmSync(run, { recursive: true, force: true });
  try {
    if (readdirSync(SCRATCH).length === 0) rmdirSync(SCRATCH);
  } catch {
    // not there, or another run's homes are
  }
});

const SKILL = (name: string, body = "BODY") =>
  `---\nname: ${name}\ndescription: Use when testing skilletor on Hermes (${name}).\n---\n\n# ${name}\n\n${body}\n`;

let cases = 0;

type HermesTestPaths = { home: string; hermesHome: string; tmp: string; cli: string };

/** The environment for every child process in one throwaway Hermes machine. */
function hermesTestEnv(
  { home, hermesHome, tmp, cli }: HermesTestPaths,
  more: Record<string, string | undefined> = {},
  parent: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  // PATH is needed for git and for the shell shim. Windows also needs its system paths to start
  // executables. Everything else is explicitly local to this machine or this test case.
  const essentials = ["PATH", ...(process.platform === "win32" ? ["SystemRoot", "ComSpec", "PATHEXT", "WINDIR"] : [])];
  const platform: Record<string, string> = {};
  for (const name of essentials) {
    const value = parent[name];
    if (value !== undefined) platform[name] = value;
  }
  return Object.fromEntries(Object.entries({
    ...platform,
    HOME: home, HERMES_HOME: hermesHome, CODEX_HOME: join(home, ".no-codex"),
    TMPDIR: tmp, TMP: tmp, TEMP: tmp,
    ...(process.platform === "win32" ? { USERPROFILE: home } : {}),
    SKILLETOR_BIN: cli, PYTHONDONTWRITEBYTECODE: "1", // no __pycache__ in the linked plugin directory
    ...more,
  }).filter(([, value]) => value !== undefined));
}

/** One throwaway machine: a home with skilletor's config, a Hermes home, a git project, a source. */
function machine(opts: { enabled?: string[]; trustProject?: boolean } = {}) {
  const dir = join(run, `case-${++cases}`);
  const home = join(dir, "home");
  const hermesHome = join(dir, "hermes-home");
  const project = join(dir, "project");
  const src = join(dir, "source");
  for (const d of [join(home, ".claude"), join(hermesHome, "plugins"), join(project, ".claude"), join(dir, "tmp")]) {
    mkdirSync(d, { recursive: true });
  }
  /** Every child gets only platform execution essentials and this machine's disposable paths. */
  const env = (more: Record<string, string | undefined> = {}): NodeJS.ProcessEnv =>
    hermesTestEnv({ home, hermesHome, tmp: join(dir, "tmp"), cli }, more);
  // A repository of its own: every process below runs in it, and skilletor takes the git top
  // level of where it runs as the project. Without it that would be this checkout, whose
  // .claude/skilletor.json is real (k123) – on a machine where only Hermes is in use, a sync
  // there removes what skilletor installed for Claude Code.
  execFileSync("git", ["init", "-q", project], { env: env() });
  assert.ok(existsSync(join(project, ".git")));
  const config = (enabled: string[], trust: boolean, more: string[] = []) => writeFileSync(join(hermesHome, "config.yaml"), [
    "plugins:", enabled.length ? "  enabled:" : "  enabled: []", ...enabled.map((p) => `    - ${p}`),
    ...(trust ? ["skills:", "  trusted_project_dirs:", `    - ${project}`] : []), ...more, "",
  ].join("\n"));
  config(opts.enabled ?? ["skilletor"], opts.trustProject ?? false);
  const skill = (name: string, body?: string) => {
    mkdirSync(join(src, "skills", name), { recursive: true });
    writeFileSync(join(src, "skills", name, "SKILL.md"), SKILL(name, body));
  };
  /** Declare skills; Hermes is never detected, so the user config opts in by `targets`. */
  const declare = (user: string[], inProject: string[] = [], targets = ["hermes"], projectTargets?: string[]) => {
    writeFileSync(join(home, ".claude", "skilletor.json"),
      JSON.stringify({ targets, sources: { mine: { local: src } }, install: { skills: user.map((n) => `${n}@mine`) } }));
    writeFileSync(join(project, ".claude", "skilletor.json"),
      JSON.stringify({ ...(projectTargets ? { targets: projectTargets } : {}), install: { skills: inProject.map((n) => `${n}@mine`) } }));
  };
  const installPlugin = (how: "link" | "copy") => {
    const at = join(hermesHome, "plugins", "skilletor");
    if (how === "link") symlinkSync(PLUGIN, at);
    else cpSync(PLUGIN, at, { recursive: true, filter: (p) => !p.includes("__pycache__") });
  };
  const skilletor = (args: string[], cwd = project, more: Record<string, string | undefined> = {}) =>
    spawnSync(cli, args, { encoding: "utf8", env: env(more), cwd });
  /** `hermes <args>`: a fresh Hermes process. */
  const hermes = (args: string[], cwd = project, more: Record<string, string | undefined> = {}) =>
    spawnSync(HERMES, args, { encoding: "utf8", env: env(more), cwd, timeout: 300_000 });
  /** A fresh Hermes process running `body`, which fills `out`; its JSON is the last line. */
  const python = (body: string, cwd = project, more: Record<string, string | undefined> = {}): Record<string, any> => {
    const r = spawnSync(HERMES_PYTHON, ["-c", HEAD + body + TAIL], { encoding: "utf8", env: env(more), cwd, timeout: 300_000 });
    assert.equal(r.status, 0, r.stderr.slice(-3000));
    return JSON.parse(r.stdout.trim().split("\n").at(-1)!);
  };
  return { dir, home, hermesHome, project, src, config, skill, declare, env, installPlugin, skilletor, hermes, python };
}

test("Hermes child processes exclude credential-shaped parent variables", () => {
  const names = ["K154_PROVIDER_API_KEY", "K154_PROVIDER_TOKEN", "K154_DATABASE_PASSWORD"];
  const paths = { home: "/tmp/k154-home", hermesHome: "/tmp/k154-hermes", tmp: "/tmp/k154-tmp", cli: "/tmp/k154-skilletor" };
  const parent = Object.fromEntries([
    ["PATH", process.env.PATH],
    ...names.map((name) => [name, "synthetic-sentinel"]),
  ]);
  const child = spawnSync(process.execPath, ["-e", `
    const names = ${JSON.stringify(names)};
    process.stdout.write(JSON.stringify(names.map((name) => Object.hasOwn(process.env, name))));
  `], { encoding: "utf8", env: hermesTestEnv(paths, {}, parent) });
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(JSON.parse(child.stdout), [false, false, false]);
});

const HEAD = `
import json, os, sys
out = {}

def listing():
    """What the model's skills_list tool answers, and what skill_view makes of each name asked."""
    from tools.skills_tool import skills_list, skill_view
    names = sorted(s["name"] for s in json.loads(skills_list())["skills"])
    views = {}
    for name in os.environ.get("VIEW", "").split():
        v = json.loads(skill_view(name))
        views[name] = {"success": v.get("success"), "content": v.get("content"), "error": v.get("error"),
                       "skill_dir": v.get("skill_dir")}
    return {"names": names, "views": views}

def plugin():
    from hermes_cli.plugins import discover_plugins, get_plugin_manager, has_hook
    discover_plugins()
    listed = [p for p in get_plugin_manager().list_plugins() if p["key"] == "skilletor"]
    return {"listed": [{k: p[k] for k in ("name", "enabled", "error", "hooks", "source")} for p in listed],
            "hooks": {name: has_hook(name) for name in ("on_session_start", "pre_llm_call")}}

def session_start(session_id="s1", platform="cli"):
    from hermes_cli.lifecycle import invoke_hook
    return invoke_hook("on_session_start", session_id=session_id, model="m", platform=platform)

def turn(session_id="s1", first=True, platform="cli"):
    # The kwargs of agent/turn_context.py:792-804.
    from hermes_cli.lifecycle import invoke_hook
    return invoke_hook(
        "pre_llm_call", session_id=session_id, task_id="t1", turn_id="turn1", user_message="hi",
        conversation_history=[], is_first_turn=first, model="m", platform=platform,
        parent_session_id="", sender_id="")
`;
const TAIL = "\nprint(json.dumps(out))\n";

test("a user skill installed for the target hermes is in Hermes' own listing and loads", { skip }, () => {
  const m = machine();
  m.skill("sk-demo");
  m.declare(["sk-demo"]);
  const sync = m.skilletor(["sync"]);
  assert.equal(sync.status, 0, sync.stderr);
  // Hermes alone is the target on this machine, by `targets`. (The throwaway home lies inside
  // this checkout, so the report also has .gitignore lines.)
  assert.match(sync.stdout, /^skilletor: user scope\n {2}\+ hermes:skills\/sk-demo \(active from the next Hermes session\)\n/);
  assert.doesNotMatch(sync.stdout, /^ {2}[+~] (?!hermes:)/m);
  assert.equal(existsSync(join(m.home, ".claude", "skills")), false);

  const listed = m.hermes(["skills", "list"]);
  assert.equal(listed.status, 0, listed.stderr);
  assert.match(listed.stdout, /sk-demo\s*│[^\n]*local[^\n]*enabled/);

  const out = m.python("out.update(listing())", m.project, { VIEW: "sk-demo" });
  assert.deepEqual(out.names, ["sk-demo"]);
  assert.deepEqual(out.views["sk-demo"], {
    success: true, content: SKILL("sk-demo"), error: null, skill_dir: join(m.hermesHome, "skills", "sk-demo"),
  });

  // Uninstalled: gone from Hermes too.
  m.declare([]);
  assert.match(m.skilletor(["sync"]).stdout, /- hermes:skills\/sk-demo \(removed\)/);
  assert.deepEqual(m.python("out.update(listing())").names, []);
});

test("a project skill: under .hermes/skills in a trusted project; with Codex active the Codex copy serves Hermes", { skip }, () => {
  const m = machine({ trustProject: true });
  m.skill("sk-proj");
  m.declare([], ["sk-proj"]);
  assert.equal(m.skilletor(["sync"]).status, 0);
  assert.equal(existsSync(join(m.project, ".hermes/skills/sk-proj/SKILL.md")), true);
  const own = m.python("out.update(listing())", m.project, { VIEW: "sk-proj" });
  assert.deepEqual(own.names, ["sk-proj"]);
  assert.equal(own.views["sk-proj"].skill_dir, join(m.project, ".hermes/skills/sk-proj"));

  // Not from an untrusted project (Hermes' rule; skilletor leaves the trust list alone).
  m.config(["skilletor"], false);
  assert.deepEqual(m.python("out.update(listing())").names, []);
  m.config(["skilletor"], true);

  // Codex becomes a target: its copy in .agents/skills is the one Hermes reads.
  const codexHome = join(m.dir, "codex-home");
  mkdirSync(codexHome);
  writeFileSync(join(codexHome, "config.toml"), "");
  const both = { CODEX_HOME: codexHome };
  m.declare([], ["sk-proj"], ["codex", "hermes"], ["codex", "hermes"]);
  const sync = m.skilletor(["sync"], m.project, both);
  assert.equal(sync.status, 0, sync.stderr);
  assert.match(sync.stdout, /\+ codex:skills\/sk-proj/);
  assert.match(sync.stdout, /- hermes:skills\/sk-proj \(removed\)/);
  assert.match(sync.stdout, /note: 1 skill\(s\) not installed for Hermes in the project scope \(Hermes reads the Codex copy in \.agents\/skills\)/);
  assert.equal(existsSync(join(m.project, ".hermes/skills")), false);
  const served = m.python("out.update(listing())", m.project, { ...both, VIEW: "sk-proj" });
  assert.deepEqual(served.names, ["sk-proj"]);
  assert.deepEqual([served.views["sk-proj"].success, served.views["sk-proj"].skill_dir],
    [true, join(m.project, ".agents/skills/sk-proj")]);

  // Why Hermes gets no copy of its own then: the same name in both project directories is
  // one Hermes refuses to load (agent/skill_utils.py:469). Should this start to pass, the
  // rule in targets.ts (projectVia) has lost its reason.
  cpSync(join(m.project, ".agents/skills/sk-proj"), join(m.project, ".hermes/skills/sk-proj"), { recursive: true });
  const twice = m.python("out.update(listing())", m.project, { ...both, VIEW: "sk-proj" });
  assert.deepEqual(twice.names, []);
  assert.equal(twice.views["sk-proj"].success, false);
  assert.match(twice.views["sk-proj"].error, /Ambiguous skill name/);
});

test("the plugin loads through plugins.enabled; a session start syncs; the first turn carries the report", { skip }, () => {
  const m = machine();
  m.installPlugin("link");
  m.skill("sk-demo");
  m.declare(["sk-demo"]);
  const at = join(m.hermesHome, "skills", "sk-demo", "SKILL.md");
  const out = m.python(`
out.update(plugin())
out["before"] = os.path.exists(${JSON.stringify(at)})
out["start"] = session_start()
out["after"] = os.path.exists(${JSON.stringify(at)})
out["first"] = turn()
out["second"] = turn(first=False)
out["child"] = [session_start("c1", "subagent"), turn("c1", platform="subagent")]
out["listing"] = listing()
`, m.project, { VIEW: "sk-demo" });
  assert.deepEqual(out.listed, [{ name: "skilletor", enabled: true, error: null, hooks: 2, source: "user" }]);
  assert.deepEqual(out.hooks, { on_session_start: true, pre_llm_call: true });
  // Hermes' own on_session_start dispatch ran the sync …
  assert.deepEqual([out.before, out.start, out.after], [false, [], true]);
  // … and its pre_llm_call dispatch returns what Hermes appends to the user message.
  assert.equal(out.first.length, 1);
  assert.deepEqual(Object.keys(out.first[0]), ["context"]);
  assert.match(out.first[0].context,
    /^skilletor synced items:\n- skill sk-demo@mine \(hermes\): active from the next Hermes session(\n|$)/);
  assert.deepEqual(out.second, []);
  assert.deepEqual(out.child, [[], []]);
  // In the same process the skill tools already see it (the prompt's index is built earlier).
  assert.deepEqual(out.listing.names, ["sk-demo"]);
  assert.equal(out.listing.views["sk-demo"].success, true);
  assert.equal(readFileSync(at, "utf8"), SKILL("sk-demo"));

  // The next session: nothing changed, nothing said; a source that moved is picked up.
  assert.deepEqual(m.python(`out["s"] = [session_start("s2"), turn("s2")]`).s, [[], []]);
  m.skill("sk-demo", "NEW");
  const next = m.python(`out["s"] = [session_start("s3"), turn("s3")]`);
  assert.match(next.s[1][0].context, /^skilletor synced items:\n- skill sk-demo@mine \(hermes\)/);
  assert.equal(readFileSync(at, "utf8"), SKILL("sk-demo", "NEW"));
});

// k149 (spec §16.4): Hermes moves a session only between turns. Its CLI's `/worktree new` sets
// TERMINAL_CWD (cli.py), which resolve_agent_cwd reads. Asserts: in one Hermes process, a session
// started in the project, then moved that way into a plain `git worktree add` of it (the config,
// no lock), gets the worktree's project skill installed by the next turn's pre_llm_call, before
// it returns – whose context, what Hermes appends to the user message, names the worktree and
// ends with the `hermes skills trust` it may need (k152) – and the turn after that says nothing.
test("a move between turns, the way `/worktree new` makes one: the next turn syncs the worktree first", { skip }, () => {
  const m = machine();
  m.installPlugin("link");
  m.skill("sk-proj");
  m.declare([], ["sk-proj"]);
  const git = (...args: string[]) => execFileSync("git", ["-C", m.project, "-c", "user.name=t", "-c", "user.email=t@t", ...args], { env: m.env() });
  git("add", ".claude/skilletor.json");
  git("commit", "-q", "-m", "config");
  const wt = join(m.dir, "wt");
  git("worktree", "add", "-q", "-b", "wt", wt);
  const at = join(wt, ".hermes", "skills", "sk-proj", "SKILL.md");
  const out = m.python(`
out["start"] = session_start()
out["first"] = turn()
os.environ["TERMINAL_CWD"] = ${JSON.stringify(wt)}
out["before"] = os.path.exists(${JSON.stringify(at)})
out["moved"] = turn(first=False)
out["after"] = os.path.exists(${JSON.stringify(at)})
out["again"] = turn(first=False)
`);
  assert.equal(existsSync(join(m.project, ".hermes", "skills", "sk-proj", "SKILL.md")), true); // the session start's sync
  assert.deepEqual([out.before, out.after], [false, true]);
  assert.equal(out.moved.length, 1);
  assert.match(out.moved[0].context,
    new RegExp(`^skilletor: in ${wt.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:\nskilletor synced items:\n- skill sk-proj@mine \\(hermes\\): active from the next Hermes session(\n|$)`));
  assert.ok(out.moved[0].context.endsWith(`\n- Hermes loads project skills only from a project it trusts; if this one is not yet, the user can run: hermes skills trust ${wt}`));
  assert.deepEqual(out.again, []);
  assert.equal(readFileSync(at, "utf8"), SKILL("sk-proj"));
});

test("placing the plugin is not enough: without plugins.enabled nothing is registered or synced", { skip }, () => {
  const m = machine({ enabled: [] });
  m.installPlugin("copy");
  m.skill("sk-demo");
  m.declare(["sk-demo"]);
  const out = m.python(`
out.update(plugin())
out["start"] = [session_start(), turn()]
`);
  assert.deepEqual(out.listed.map((p: { enabled: boolean }) => p.enabled), [false]);
  assert.deepEqual(out.hooks, { on_session_start: false, pre_llm_call: false });
  assert.deepEqual(out.start, [[], []]);
  assert.equal(existsSync(join(m.hermesHome, "skills", "sk-demo")), false);
});

test("fail open under Hermes: no CLI, or one that fails – the hooks answer nothing and Hermes goes on", { skip }, () => {
  const m = machine();
  m.installPlugin("copy");
  m.skill("sk-demo");
  m.declare(["sk-demo"]);
  const failing = join(m.dir, "failing");
  writeFileSync(failing, "#!/bin/sh\necho '{\"systemMessage\": \"never shown\"}'\nexit 1\n");
  chmodSync(failing, 0o755);
  for (const bin of [join(m.dir, "missing"), failing]) {
    const out = m.python(`
out.update(plugin())
out["start"] = [session_start(), turn(), turn(first=False)]
`, m.project, { SKILLETOR_BIN: bin });
    assert.deepEqual(out.listed.map((p: { error: unknown }) => p.error), [null], bin);
    assert.deepEqual(out.start, [[], [], []], bin);
  }
  assert.equal(existsSync(join(m.hermesHome, "skills", "sk-demo")), false);
});

test("hermes skilletor …: the CLI, for this Hermes home", { skip }, () => {
  const m = machine();
  m.installPlugin("link");
  m.skill("sk-demo");
  m.declare(["sk-demo"]);
  const sync = m.hermes(["skilletor", "sync", "--scope", "user"]);
  assert.equal(sync.status, 0, sync.stderr);
  assert.match(sync.stdout, /\+ hermes:skills\/sk-demo/);
  const status = m.hermes(["skilletor", "status", "--scope", "user"]);
  assert.equal(status.status, 0, status.stderr);
  assert.match(status.stdout, /user scope \(hermes\):\n {2}✓ hermes:skills\/sk-demo @mine/);
  // The CLI's exit code is Hermes'.
  assert.equal(m.hermes(["skilletor", "frobnicate"]).status, 2);
});

test("hermes plugins doctor --ci passes without a finding", { skip }, () => {
  const m = machine();
  const r = m.hermes(["plugins", "doctor", PLUGIN, "--ci"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /warning|error/i);
  // Doctor's own temporary Hermes home went to this machine's TMPDIR, on disk, and is gone.
  assert.deepEqual(readdirSync(join(m.dir, "tmp")).filter((n) => n.startsWith("hermes-plugin-doctor-")), []);
});

/** What a user types to install the plugin (docs/hermes.md, "The plugin under Hermes"). */
const INSTALL = "hermes plugins install Getty/skilletor/hermes/skilletor --enable";

test("`hermes plugins install` takes this repository's plugin directory as it is", { skip }, () => {
  const m = machine();
  const out = m.python(`
from pathlib import Path
from hermes_cli.plugins_cmd import _resolve_git_url
from hermes_cli.plugins_cmd_install import _read_manifest_for_install
from tools.plugin_guard import scan_plugin
out["resolved"] = list(_resolve_git_url(${JSON.stringify(INSTALL.split(" ")[3])}))
out["name"] = _read_manifest_for_install(Path(${JSON.stringify(PLUGIN)})).get("name")
scan = scan_plugin(Path(${JSON.stringify(PLUGIN)}), source="test")
out["scan"] = [scan.verdict, [f"{f.severity} {f.file}: {f.description}" for f in scan.findings if f.severity not in ("low", "medium")]]
`);
  // The shorthand is a sparse clone of the repository's hermes/skilletor; the manifest names it.
  assert.deepEqual(out.resolved, ["https://github.com/Getty/skilletor.git", "hermes/skilletor"]);
  assert.equal(out.name, "skilletor");
  // Hermes' install-time scan passes it: no --force, no "Install anyway?" (a bundled
  // dist/skilletor.js would not pass, see spec §16.4).
  assert.deepEqual(out.scan, ["safe", []]);
  assert.ok(readFileSync(join(root, "docs", "hermes.md"), "utf8").includes(INSTALL), "docs/hermes.md names the install command");
});

// Installing prepares Hermes' isolated plugin runtime in the throwaway home – a Python and uv
// download of some hundred MB – and fetches Hermes' plugin catalog: opt in by
// SKILLETOR_HERMES_INSTALL=1.
const network = skip || (process.env.SKILLETOR_HERMES_INSTALL === "1" ? false : "set SKILLETOR_HERMES_INSTALL=1 (downloads Hermes' plugin runtime)");

test("`hermes plugins install <git URL>#hermes/skilletor --enable`: enabled, finds the CLI by the home's .env or PATH, updates", { skip: network, timeout: 300_000 }, () => {
  const m = machine({ enabled: [] });
  // An upstream with this checkout's plugin directory where it lies here (a file:// clone of
  // the checkout itself would take its last commit, not the tree under test).
  const upstream = join(m.dir, "upstream");
  cpSync(PLUGIN, join(upstream, "hermes", "skilletor"), { recursive: true, filter: (p) => !p.includes("__pycache__") });
  const git = (...args: string[]) => execFileSync("git", ["-C", upstream, ...args], { env: m.env() });
  const commit = () => {
    git("add", "-A");
    git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "plugin");
  };
  git("init", "-q", "-b", "main");
  commit();

  const install = m.hermes(["plugins", "install", `file://${upstream}#hermes/skilletor`, "--enable"]);
  assert.equal(install.status, 0, install.stdout + install.stderr);
  const at = join(m.hermesHome, "plugins", "skilletor");
  assert.deepEqual(readdirSync(at).sort(), ["__init__.py", "after-install.md", "plugin.yaml"]);
  assert.equal(readFileSync(join(at, "plugin.yaml"), "utf8"), readFileSync(join(PLUGIN, "plugin.yaml"), "utf8"));
  assert.match(install.stdout, /SKILLETOR_BIN=/); // after-install.md is what Hermes shows

  // A copy, no checkout's: the CLI comes from SKILLETOR_BIN in the Hermes home's .env.
  m.skill("sk-demo");
  m.declare(["sk-demo"]);
  writeFileSync(join(m.hermesHome, ".env"), `SKILLETOR_BIN=${cli}\n`);
  // No SKILLETOR_BIN, and a PATH without a skilletor (a Claude Code session puts its plugin's on it).
  const path = (process.env.PATH ?? "").split(delimiter).filter((d) => d && !existsSync(join(d, "skilletor"))).join(delimiter);
  const noBin = { SKILLETOR_BIN: undefined, PATH: path };
  const out = m.python(`
from hermes_cli.env_loader import load_hermes_dotenv
load_hermes_dotenv()  # as hermes_cli/main.py and run_agent.py do on import
out.update(plugin())
out["start"] = session_start()
out["first"] = turn()
`, m.project, noBin);
  assert.deepEqual(out.listed, [{ name: "skilletor", enabled: true, error: null, hooks: 2, source: "user" }]);
  assert.deepEqual(out.start, []);
  assert.match(out.first[0].context, /^skilletor synced items:\n- skill sk-demo@mine \(hermes\)/);
  assert.equal(readFileSync(join(m.hermesHome, "skills", "sk-demo", "SKILL.md"), "utf8"), SKILL("sk-demo"));
  const status = m.hermes(["skilletor", "status", "--scope", "user"], m.project, noBin);
  assert.equal(status.status, 0, status.stderr);
  assert.match(status.stdout, /✓ hermes:skills\/sk-demo @mine/);

  // … else skilletor on PATH; with neither, `hermes skilletor` says what to set.
  rmSync(join(m.hermesHome, ".env"));
  const onPath = m.hermes(["skilletor", "status", "--scope", "user"], m.project, { ...noBin, PATH: `${run}${delimiter}${path}` });
  assert.equal(onPath.status, 0, onPath.stderr);
  const none = m.hermes(["skilletor", "status"], m.project, noBin);
  assert.equal(none.status, 1);
  assert.match(none.stderr, /skilletor: CLI not found \(set SKILLETOR_BIN, in the environment or the Hermes home's \.env/);

  // `hermes plugins update skilletor` fetches the recorded source again; still enabled.
  writeFileSync(join(upstream, "hermes", "skilletor", "__init__.py"),
    readFileSync(join(PLUGIN, "__init__.py"), "utf8") + "# updated\n");
  commit();
  const update = m.hermes(["plugins", "update", "skilletor"]);
  assert.equal(update.status, 0, update.stdout + update.stderr);
  assert.match(readFileSync(join(at, "__init__.py"), "utf8"), /# updated\n$/);
  assert.deepEqual(m.python("out.update(plugin())").listed.map((p: { enabled: boolean }) => p.enabled), [true]);
});

/** An OpenAI-compatible endpoint that answers every chat request with `STUB-ANSWER` and keeps
 *  what it was sent. Hermes probes a few other paths first; each gets some JSON. */
function modelStub() {
  const chats: { messages: { role: string; content: unknown }[] }[] = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      res.setHeader("content-type", "application/json");
      if (req.method === "GET") {
        res.end(JSON.stringify({ object: "list", data: [{ id: "stub", object: "model" }] }));
        return;
      }
      if (req.url?.endsWith("/chat/completions")) chats.push(JSON.parse(body));
      res.end(JSON.stringify({
        id: "chatcmpl-1", object: "chat.completion", created: 1, model: "stub",
        choices: [{ index: 0, message: { role: "assistant", content: "STUB-ANSWER" }, finish_reason: "stop" }],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      }));
    });
  });
  return new Promise<{ url: string; chats: typeof chats; close: () => void }>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      resolve({ url: `http://127.0.0.1:${port}/v1`, chats, close: () => server.close() });
    });
  });
}

/** The user messages of the first chat request that carries tools – the agent's own turn,
 *  not the title or another auxiliary call. */
function userMessages(chats: { messages: { role: string; content: unknown }[]; tools?: unknown[] }[]): string[] {
  const turn = chats.find((c) => Array.isArray(c.tools) && c.tools.length > 0);
  assert.ok(turn, "no agent turn reached the model");
  return turn.messages.filter((m) => m.role === "user").map((m) => String(m.content));
}

test("a real turn: `hermes chat -q` syncs at the session's start and the model reads the report with the user's message", { skip, timeout: 300_000 }, async () => {
  const stub = await modelStub();
  try {
    const m = machine();
    m.config(["skilletor"], false, [
      "model:", "  provider: custom", "  default: stub", `  base_url: ${stub.url}`, "  api_key: test-key", "  streaming: false",
    ]);
    m.installPlugin("link");
    m.skill("sk-demo");
    m.declare(["sk-demo"]);
    /** `hermes chat -q … -Q`: one turn in a fresh Hermes process, the stub as its model. */
    const chat = (args: string[]) => new Promise<{ status: number | null; stdout: string; stderr: string }>((resolve) => {
      const child = spawn(HERMES, ["chat", "-Q", ...args], { env: m.env(), cwd: m.project, stdio: ["ignore", "pipe", "pipe"] });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (d) => (stdout += d));
      child.stderr.on("data", (d) => (stderr += d));
      const timer = setTimeout(() => child.kill("SIGKILL"), 240_000);
      child.on("close", (status) => {
        clearTimeout(timer);
        resolve({ status, stdout, stderr });
      });
    });

    const first = await chat(["-q", "hello there"]);
    assert.equal(first.status, 0, first.stderr.slice(-3000));
    assert.match(first.stdout, /STUB-ANSWER/);
    assert.equal(readFileSync(join(m.hermesHome, "skills", "sk-demo", "SKILL.md"), "utf8"), SKILL("sk-demo"));
    const sent = userMessages(stub.chats);
    assert.equal(sent.length, 1);
    assert.match(sent[0]!,
      /^hello there\n\nskilletor synced items:\n- skill sk-demo@mine \(hermes\): active from the next Hermes session(\n|$)/);

    // The session resumed in a new process: nothing changed, so the new turn carries nothing –
    // and the first message is replayed with the report it was sent with.
    const id = /session_id: (\S+)/.exec(first.stdout + first.stderr)?.[1];
    assert.ok(id, first.stdout + first.stderr);
    stub.chats.length = 0;
    const second = await chat(["--resume", id, "-q", "and again"]);
    assert.equal(second.status, 0, second.stderr.slice(-3000));
    const replayed = userMessages(stub.chats);
    assert.deepEqual([replayed.length, replayed[0], replayed.at(-1)], [2, sent[0], "and again"]);
  } finally {
    stub.close();
  }
});

// k309: Hermes edits a skill skilletor installed – with its own skill_manage tool, the way its
// agent and curator do – while the skill's source moves on. Asserts: the plugin's first turn tells
// the model about the hold once, naming the Hermes ledger command (which this Hermes has); a CLI
// sync keeps the edit and the lock entry and says why; Hermes still serves the edited skill;
// `skilletor diff` shows the render against it; `skilletor discard` (k311) then puts the render back.
test("a skill Hermes edits in place is held: the sync keeps the edit, Hermes still serves it, diff shows it", { skip }, () => {
  const m = machine();
  m.installPlugin("link");
  m.skill("sk-held");
  m.declare(["sk-held"]);
  assert.equal(m.skilletor(["sync"]).status, 0);
  const at = join(m.hermesHome, "skills", "sk-held", "SKILL.md");
  const lock = () => readFileSync(join(m.home, ".claude", "skilletor.lock.json"), "utf8");
  const locked = lock();

  const patched = m.python(`
from tools.skill_manager_tool import skill_manage
out["patch"] = json.loads(skill_manage("patch", "sk-held", old_string="BODY", new_string="BODY, as Hermes learned it"))
`);
  assert.equal(patched.patch.success, true, JSON.stringify(patched.patch));
  const edited = SKILL("sk-held", "BODY, as Hermes learned it");
  assert.equal(readFileSync(at, "utf8"), edited);
  m.skill("sk-held", "NEW");

  const out = m.python(`out["s"] = [session_start("s1"), turn("s1")]; out["again"] = [session_start("s2"), turn("s2")]`);
  assert.deepEqual(out.s[0], []);
  assert.equal(out.s[1].length, 1);
  assert.match(out.s[1][0].context, new RegExp(
    "^- held \\(local edits\\) in user scope: skill sk-held@mine \\(hermes\\) — \\S+/skills/sk-held/SKILL\\.md modified; " +
    "the source changed too, so it gets no update\\. Show the edits: skilletor diff sk-held\\. " +
    "Who made them and when: hermes curator ledger --skill sk-held\\. If the user chooses: skilletor discard sk-held --target hermes --scope user " +
    "[^\\n]*\\n- skilletor keeps held items as they are", "m"));
  assert.deepEqual(out.again, [[], []], "announced once");
  assert.equal(readFileSync(at, "utf8"), edited);
  assert.equal(lock(), locked, "the lock entry stays as it was");

  const sync = m.skilletor(["sync"]);
  assert.equal(sync.status, 0, sync.stderr);
  assert.match(sync.stdout, /^ {2}held \(local edits\): hermes:skills\/sk-held — \S+\/skills\/sk-held\/SKILL\.md modified; the source changed too — not updated until you decide: skilletor diff sk-held shows the edits; to discard them: skilletor discard sk-held --target hermes --scope user; to keep them as your own copy, without updates: skilletor detach sk-held --target hermes --scope user$/m);
  const view = m.python("out.update(listing())", m.project, { VIEW: "sk-held" });
  assert.deepEqual([view.views["sk-held"].success, view.views["sk-held"].content], [true, edited]);
  const ledger = m.hermes(["curator", "ledger", "--skill", "sk-held"]);
  assert.equal(ledger.status, 0, ledger.stderr);

  const diff = m.skilletor(["diff", "sk-held"]);
  assert.equal(diff.status, 0, diff.stderr);
  assert.match(diff.stdout, /^--- a\/SKILL\.md\n\+\+\+ b\/SKILL\.md\n@@ [^\n]+ @@\n(?: [^\n]*\n)*-NEW\n\+BODY, as Hermes learned it\n/m);

  const discard = m.skilletor(["discard", "sk-held"]);
  assert.deepEqual([discard.status, discard.stderr], [0, ""]);
  assert.match(discard.stdout, /^hermes:skills\/sk-held \(user scope\): local edits discarded, the render written over them /);
  assert.equal(readFileSync(at, "utf8"), SKILL("sk-held", "NEW"));
});

// k311: the user keeps what Hermes made of a skill as its own – `skilletor detach`. Asserts: the
// skill's files stay, the lock entry owns none of them and says detached; with the source moved, a
// CLI sync and a plugin session start write nothing and say nothing of it (no report line, no
// turn context); Hermes serves its own version; status names it detached.
test("a skill Hermes edited, detached: syncs pass it by silently and Hermes serves its own version", { skip }, () => {
  const m = machine();
  m.installPlugin("link");
  m.skill("sk-own");
  m.declare(["sk-own"]);
  assert.equal(m.skilletor(["sync"]).status, 0);
  const at = join(m.hermesHome, "skills", "sk-own", "SKILL.md");
  const patched = m.python(`
from tools.skill_manager_tool import skill_manage
out["patch"] = json.loads(skill_manage("patch", "sk-own", old_string="BODY", new_string="BODY, Hermes' own"))
`);
  assert.equal(patched.patch.success, true, JSON.stringify(patched.patch));
  const edited = SKILL("sk-own", "BODY, Hermes' own");
  assert.equal(readFileSync(at, "utf8"), edited);

  const detach = m.skilletor(["detach", "sk-own"]);
  assert.deepEqual([detach.status, detach.stdout, detach.stderr], [0,
    "hermes:skills/sk-own (user scope): detached — your own copy now, without updates; skilletor discard sk-own --target hermes --scope user takes it back\n", ""]);
  const entry = JSON.parse(readFileSync(join(m.home, ".claude", "skilletor.lock.json"), "utf8"))["hermes:skills/sk-own"];
  assert.deepEqual([entry.files, entry.detached], [{}, true]);

  m.skill("sk-own", "NEW");
  const sync = m.skilletor(["sync"]);
  assert.equal(sync.status, 0, sync.stderr);
  assert.doesNotMatch(sync.stdout + sync.stderr, /sk-own/);
  const out = m.python(`out["s"] = [session_start("s1"), turn("s1")]`);
  assert.deepEqual(out.s, [[], []], "the plugin says nothing of it");
  assert.equal(readFileSync(at, "utf8"), edited);
  const view = m.python("out.update(listing())", m.project, { VIEW: "sk-own" });
  assert.deepEqual([view.views["sk-own"].success, view.views["sk-own"].content], [true, edited]);
  assert.match(m.skilletor(["status"]).stdout, /^ {2}- hermes:skills\/sk-own @mine \(detached: your own copy, without updates\)$/m);
});
