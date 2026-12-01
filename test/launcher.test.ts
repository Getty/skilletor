// The sh launcher bin/skilletor and the plugin's hook lines on the getty-bun starter (k281).
// bin/skilletor, reached through a symlink – one on PATH, a global package install – still finds
// the checkout it belongs to (k139), and runs dist/skilletor.js there through
// bootstrap/getty-bun.sh with every argument, options included (F4). The hook lines of
// hooks/hooks.json and hooks/codex-hooks.json, run as each host spells them, reach the entry as
// `hook <event> <host>`, also from a plugin root with a space (k244). Claude Code's lines are
// shell form on the polyglot bootstrap/getty-bun.cmd (k290, agent-bun-runtime ADR 0010) and run
// here under `sh -c`, dash and bash. Every run uses a GETTY_HOME of the test's own with a ready
// slot (test/helpers/gettybun.ts): nothing is downloaded.
// POSIX only: Windows has no sh launcher; its Claude Code lines run in test/windows-starter.test.ts.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { homeEnv } from "./helpers/harness.ts";
import { gettyEnv, readySlot } from "./helpers/gettybun.ts";
import { makeTmpDir, type TmpDir } from "./helpers/tmp.ts";

const repo = fileURLToPath(new URL("..", import.meta.url));
const skip = process.platform === "win32" ? "the sh launcher and the sh starter do not run on Windows" : false;

let tmp: TmpDir;
// A copy of the launcher and the starter in a checkout whose path has a space, with a stub
// bundle that echoes its arguments and the directory it runs in.
let checkout: string;
let launcher: string;
let getty: NodeJS.ProcessEnv;
/** The same with this checkout's real bundle. */
let real: string;
// Where every run starts: a symlink to a directory, as a temp directory on macOS is one
// (/var -> /private/var). The entry reports the directory by its real path (getcwd), whatever
// the caller called it, so "the caller's cwd" is asserted as one directory, through realpathSync;
// with the link a comparison of the two spellings fails on every POSIX system (k291).
let cwd: string;

/** This checkout's bin/skilletor, bootstrap/getty-bun.sh and the polyglot in `dir`. */
function copyLaunchers(dir: string): void {
  mkdirSync(join(dir, "bin"), { recursive: true });
  mkdirSync(join(dir, "bootstrap"), { recursive: true });
  copyFileSync(join(repo, "bin", "skilletor"), join(dir, "bin", "skilletor"));
  copyFileSync(join(repo, "bootstrap", "getty-bun.sh"), join(dir, "bootstrap", "getty-bun.sh"));
  copyFileSync(join(repo, "bootstrap", "getty-bun.cmd"), join(dir, "bootstrap", "getty-bun.cmd"));
}

before(() => {
  if (skip) return;
  tmp = makeTmpDir();
  checkout = join(tmp.dir, "my clone");
  copyLaunchers(checkout);
  // As git checks it out: executable. The hooks run the starter through `sh`, which needs no bit.
  spawnSync("chmod", ["755", join(checkout, "bin", "skilletor")]);
  mkdirSync(join(checkout, "dist"));
  launcher = join(checkout, "bin", "skilletor");
  writeFileSync(join(checkout, "dist", "skilletor.js"),
    'console.log(JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd(), stdin: require("fs").readFileSync(0, "utf8") }));\n');
  getty = readySlot(join(tmp.dir, "getty home"));
  real = join(tmp.dir, "real checkout");
  copyLaunchers(real);
  spawnSync("chmod", ["755", join(real, "bin", "skilletor")]);
  mkdirSync(join(real, "dist"));
  copyFileSync(join(repo, "dist", "skilletor.js"), join(real, "dist", "skilletor.js"));
  mkdirSync(join(tmp.dir, "work"));
  cwd = join(tmp.dir, "work link");
  symlinkSync("work", cwd);
});

after(() => tmp?.cleanup());

function run(path: string, args: string[], env: NodeJS.ProcessEnv = getty, input = "") {
  return spawnSync(path, args, { encoding: "utf8", cwd, input, env: { PATH: process.env.PATH, ...homeEnv(tmp.dir), ...env } });
}

function assertStub(path: string) {
  // Options pass through unchanged on POSIX (F4); the cwd stays the caller's.
  const args = ["--version", "a b", "-x", "--scope=user", "--json"];
  const r = run(path, args);
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout) as { args: string[]; cwd: string };
  assert.deepEqual(out.args, args);
  assert.equal(realpathSync(out.cwd), realpathSync(cwd));
}

test("the launcher runs dist/ of its own checkout through the starter, every argument passed on", { skip }, () => {
  assertStub(launcher);
});

test("an absolute symlink to the launcher runs the checkout's dist/", { skip }, () => {
  const dir = join(tmp.dir, "abs");
  mkdirSync(dir);
  symlinkSync(launcher, join(dir, "skilletor"));
  assertStub(join(dir, "skilletor"));
});

test("a relative symlink resolves against the link's directory, not the cwd", { skip }, () => {
  // npm install -g: <prefix>/bin/skilletor -> ../lib/node_modules/skilletor/bin/skilletor
  const prefix = join(tmp.dir, "prefix");
  mkdirSync(join(prefix, "bin"), { recursive: true });
  mkdirSync(join(prefix, "lib", "node_modules"), { recursive: true });
  symlinkSync(join("..", "..", "..", "my clone"), join(prefix, "lib", "node_modules", "skilletor"));
  symlinkSync(join("..", "lib", "node_modules", "skilletor", "bin", "skilletor"), join(prefix, "bin", "skilletor"));
  assertStub(join(prefix, "bin", "skilletor"));
});

test("a chain of symlinks, each relative to its own directory, is followed to the end", { skip }, () => {
  const a = join(tmp.dir, "chain", "a");
  const b = join(tmp.dir, "chain", "b", "deeper");
  mkdirSync(a, { recursive: true });
  mkdirSync(b, { recursive: true });
  symlinkSync(join("..", "..", "..", "my clone", "bin", "skilletor"), join(b, "hop"));
  symlinkSync(join(b, "hop"), join(a, "hop"));
  symlinkSync(join("..", "b", "deeper", "hop"), join(a, "skilletor"));
  assertStub(join(a, "skilletor"));
});

test("a symlink to the bin/ directory finds the checkout's dist/, not one beside the link", { skip }, () => {
  const dir = join(tmp.dir, "dirlink");
  mkdirSync(dir);
  symlinkSync(join(checkout, "bin"), join(dir, "skilletor-bin"));
  assertStub(join(dir, "skilletor-bin", "skilletor"));
});

test("run through sh, without its executable bit, it works the same", { skip }, () => {
  const r = run("sh", [launcher, "status"]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual((JSON.parse(r.stdout) as { args: string[] }).args, ["status"]);
});

test("a starter failure is the starter's one line and exit 1; the entry never runs", { skip }, () => {
  // No slot and a mirror that is not there: the install fails, nothing is fetched.
  const missing = run(launcher, ["--version"], gettyEnv(join(tmp.dir, "empty getty home")));
  assert.equal(missing.status, 1);
  assert.equal(missing.stdout, "");
  assert.match(missing.stderr, /^getty-bun: /m);
  const relative = run(launcher, ["--version"], { GETTY_HOME: "relative" });
  assert.equal(relative.status, 1);
  assert.equal(relative.stdout, "");
  assert.match(relative.stderr, /^getty-bun: GETTY_HOME must be an absolute path/m);
});

test("this checkout's launcher and bundle, linked, print the package version", { skip }, () => {
  const dir = join(tmp.dir, "real");
  mkdirSync(dir);
  symlinkSync(join(real, "bin", "skilletor"), join(dir, "skilletor"));
  const r = run(join(dir, "skilletor"), ["--version"]);
  assert.equal(r.status, 0, r.stderr);
  const pkg = JSON.parse(readFileSync(join(repo, "package.json"), "utf8")) as { version: string };
  assert.equal(r.stdout.trim(), pkg.version);
});

type Hook = { command: string; args?: string[]; commandWindows?: string };
const hookFile = (name: string) =>
  JSON.parse(readFileSync(join(repo, "hooks", name), "utf8")).hooks as Record<string, { hooks: Hook[] }[]>;
const EVENTS: Record<string, string> = {
  SessionStart: "session-start", UserPromptSubmit: "user-prompt-submit", CwdChanged: "cwd-changed", PostToolUse: "post-tool-use",
};

/** `name` on PATH, or undefined. */
function onPath(name: string): string | undefined {
  for (const dir of (process.env.PATH ?? "").split(":")) {
    if (dir && existsSync(join(dir, name))) return join(dir, name);
  }
  return undefined;
}

// The shells a shell-form hook line meets on POSIX. Claude Code runs it with `sh -c`; dash and
// bash by name cover both families whatever this machine's sh is. dash's `.` passes no arguments:
// the polyglot reads the line from /proc and runs it again under bash, so a dash row needs /proc
// (Linux) and bash.
const dashReruns = existsSync("/proc/self/cmdline") && onPath("bash") !== undefined;
const HOOK_SHELLS: { shell: string; skip: string | false }[] = [
  { shell: "sh", skip },
  { shell: "dash", skip: skip || (!onPath("dash") && "dash is not installed") || (!dashReruns && "dash needs /proc and bash to pass the hook's arguments") },
  { shell: "bash", skip: skip || (!onPath("bash") && "bash is not installed") },
];

/** Claude Code's lines of hooks/hooks.json, shell form: [event, line]. */
function claudeLines(): [string, string][] {
  return Object.entries(hookFile("hooks.json")).map(([event, groups]) => {
    const h = groups[0]!.hooks[0]!;
    assert.equal(h.args, undefined, "shell form: no args");
    return [event, h.command];
  });
}

for (const { shell, skip: skipShell } of HOOK_SHELLS) {
  // Asserts: each line, as Claude Code hands it to the hook shell – ${CLAUDE_PLUGIN_ROOT} replaced
  // as text (a root with a space) and exported – and verbatim, expanded by the shell from the
  // environment alone, runs the entry with `hook <event> claude-code`, the hook's JSON on stdin
  // and the caller's cwd, exits 0, and the starter says nothing.
  test(`Claude Code's hook lines under ${shell} -c dot-source the polyglot and run the entry with event and host`, { skip: skipShell }, () => {
    assert.ok(checkout.includes(" "));
    for (const [event, verbatim] of claudeLines()) {
      for (const line of [verbatim.replaceAll("${CLAUDE_PLUGIN_ROOT}", checkout), verbatim]) {
        const input = JSON.stringify({ hook_event_name: event, cwd: tmp.dir });
        const r = run(shell, ["-c", line], { ...getty, CLAUDE_PLUGIN_ROOT: checkout }, input);
        const at = `${event} under ${shell}: ${line}`;
        assert.equal(r.status, 0, `${at}: ${r.stderr}`);
        assert.equal(r.stderr, "", at);
        const out = JSON.parse(r.stdout) as { args: string[]; stdin: string; cwd: string };
        assert.deepEqual(out.args, ["hook", EVENTS[event], "claude-code"], at);
        assert.equal(out.stdin, input, at);
        assert.equal(realpathSync(out.cwd), realpathSync(cwd), at);
      }
    }
  });
}

// Asserts the polyglot's documented limit for dash as /bin/sh (Debian, Ubuntu): with no bash on
// PATH the line cannot be re-run with its arguments, so it ends with the polyglot's one line and
// exit 1, the entry never runs. PATH here holds dash as `sh` and xargs, nothing else.
test("under dash without bash on PATH, a Claude Code hook line fails with one getty-bun line and exit 1", {
  skip: skip || (!onPath("dash") && "dash is not installed") || (!onPath("xargs") && "xargs is not installed")
    || (!existsSync("/proc/self/cmdline") && "no /proc: dash fails earlier, for another reason"),
}, () => {
  const bin = join(tmp.dir, "dash only");
  mkdirSync(bin);
  symlinkSync(onPath("dash")!, join(bin, "sh"));
  symlinkSync(onPath("xargs")!, join(bin, "xargs"));
  const line = claudeLines()[0]![1].replaceAll("${CLAUDE_PLUGIN_ROOT}", checkout);
  const r = run(join(bin, "sh"), ["-c", line], { ...getty, CLAUDE_PLUGIN_ROOT: checkout, PATH: bin }, "{}");
  assert.equal(r.status, 1, r.stderr);
  assert.equal(r.stdout, "");
  assert.match(r.stderr, /^getty-bun: getty-bun\.cmd got no arguments; .*bash.*\n$/);
});

test("Codex's hook lines, substituted as text and run by sh -c, survive a plugin root with a space (k244)", { skip }, () => {
  assert.ok(checkout.includes(" "));
  for (const [event, groups] of Object.entries(hookFile("codex-hooks.json"))) {
    const h = groups[0]!.hooks[0]!;
    // Codex replaces ${PLUGIN_ROOT} in the string before a shell sees it (codex.md).
    const line = h.command.replaceAll("${PLUGIN_ROOT}", checkout);
    const r = run("sh", ["-c", line], getty, "{}");
    assert.equal(r.status, 0, `${event}: ${r.stderr}`);
    assert.deepEqual((JSON.parse(r.stdout) as { args: string[] }).args, ["hook", EVENTS[event], "codex"], event);
    assert.equal(h.commandWindows,
      `powershell.exe -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "\${PLUGIN_ROOT}\\bootstrap\\getty-bun.ps1" run dist/skilletor.js hook ${EVENTS[event]} codex`);
  }
});

test("the real bundle behind a real hook line exits 0 with at most one JSON object, on any input", { skip }, () => {
  const home = join(tmp.dir, "hook home");
  mkdirSync(home);
  const line = hookFile("hooks.json").SessionStart![0]!.hooks[0]!.command.replaceAll("${CLAUDE_PLUGIN_ROOT}", real);
  for (const input of ["", "not json", JSON.stringify({ hook_event_name: "SessionStart", source: "startup", cwd: home })]) {
    const r = spawnSync("sh", ["-c", line], {
      encoding: "utf8", cwd: home, input,
      env: { PATH: process.env.PATH, ...homeEnv(home), CODEX_HOME: join(home, ".no-codex"), CLAUDE_PLUGIN_ROOT: real, ...getty },
    });
    assert.equal(r.status, 0, r.stderr);
    if (r.stdout.trim()) assert.equal(typeof JSON.parse(r.stdout), "object");
  }
});
