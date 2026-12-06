// Plugin manifests (spec §10, §14.5): one name across the manifests, one version across
// package.json and the Codex manifest, none in the Claude manifest (Claude Code takes it from the commit); referenced paths exist.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const json = (rel: string) => JSON.parse(readFileSync(join(root, rel), "utf8")) as Record<string, unknown>;

const pkg = json("package.json");
const claude = json(".claude-plugin/plugin.json");
const codex = json(".codex-plugin/plugin.json");

test("package.json and the Codex manifest carry one version, the Claude manifest none; names agree", () => {
  assert.equal(claude.name, "skilletor");
  assert.equal(codex.name, "skilletor"); // must equal the marketplace entry name
  assert.equal("version" in claude, false);
  assert.equal(codex.version, pkg.version);
});

// rc.4: Claude Code (2.1.337) checks a plugin with package.json and bun.lock for packages to
// install when its package.json lists any under `dependencies`, `optionalDependencies`,
// `peerDependencies` or `workspaces`; without bun on the machine it reported "The packages it
// lists were not installed, because it needs bun". The bundle carries everything it runs, so
// none of these fields may list a package: nunjucks and the SDK are devDependencies.
test("package.json lists no package a plugin host would install: the bundle carries them", () => {
  for (const field of ["dependencies", "optionalDependencies", "peerDependencies", "workspaces"]) {
    assert.equal(field in pkg, false, `package.json has "${field}"`);
  }
  const dev = pkg.devDependencies as Record<string, string>;
  assert.equal(typeof dev.nunjucks, "string", "nunjucks is a devDependency (bundled)");
  assert.equal(typeof dev["@getty/agent-bun-runtime"], "string", "the SDK is a devDependency (bundled)");
});

test("every path a manifest references exists", () => {
  for (const [label, m] of [["claude", claude], ["codex", codex]] as const) {
    for (const key of ["skills", "hooks"]) {
      const rel = m[key];
      assert.equal(typeof rel, "string", `${label} manifest: ${key}`);
      assert.ok(existsSync(join(root, rel as string)), `${label} manifest: ${key} -> ${rel} missing`);
    }
  }
});

const STARTER = "bootstrap/getty-bun.sh";
const POLYGLOT = "bootstrap/getty-bun.cmd";
const POWERSHELL = "powershell.exe -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File";

// k281, k290: every Claude Code hook dot-sources the getty-bun polyglot in shell form (no `args`),
// the one line that starts under `sh -c`, Git Bash and PowerShell alike (agent-bun-runtime ADR
// 0010): the polyglot call first, the root double-quoted, then the bundle, the event and the host
// as plain words, and `; exit $LASTEXITCODE` for PowerShell. 600 s: the first hook after an
// install or a Bun bump installs Bun, behind the starter's lock wait.
test("hook commands dot-source the getty-bun polyglot from the plugin root the harness sets", () => {
  const hooks = json("hooks/hooks.json").hooks as Record<string, { hooks: { command: string; args?: string[]; shell?: string; timeout: number }[] }[]>;
  assert.deepEqual(Object.keys(hooks).sort(), ["CwdChanged", "PostToolUse", "SessionStart", "UserPromptSubmit"]);
  const events: Record<string, string> = {
    SessionStart: "session-start", UserPromptSubmit: "user-prompt-submit", CwdChanged: "cwd-changed", PostToolUse: "post-tool-use",
  };
  for (const [event, groups] of Object.entries(hooks)) {
    for (const g of groups) {
      for (const h of g.hooks) {
        assert.equal(h.command,
          `. "\${CLAUDE_PLUGIN_ROOT}/${POLYGLOT}" run dist/skilletor.js hook ${events[event]} claude-code; exit $LASTEXITCODE`);
        // Shell form, in the host's default shell per platform: `args` would make it exec form.
        assert.equal(h.args, undefined);
        assert.equal(h.shell, undefined);
        assert.equal(h.timeout, 600);
      }
    }
  }
  for (const file of [STARTER, "bootstrap/getty-bun.ps1", POLYGLOT]) assert.ok(existsSync(join(root, file)), file);
  assert.equal(JSON.stringify(hooks).includes("--harness"), false);
});

// The starters and the polyglot are committed copies of the getty-bun-install render (k286),
// never edited here. The polyglot is read by sh and by cmd.exe: ASCII, LF only.
test("bootstrap/ holds the rendered starters and the polyglot unchanged, and their pin is package.json's", () => {
  for (const file of ["getty-bun.sh", "getty-bun.ps1", "getty-bun.cmd"]) {
    assert.ok(readFileSync(join(root, "bootstrap", file)).equals(
      readFileSync(join(root, "skills", "getty-bun-install", "bootstrap", file))), file);
  }
  const bun = (pkg.gettyBun as { bunVersion: string }).bunVersion;
  assert.match(readFileSync(join(root, STARTER), "utf8"), new RegExp(`^# version ${bun.replace(/\./g, "\\.")}$`, "m"));
  assert.doesNotMatch(readFileSync(join(root, POLYGLOT), "latin1"), /[\r\x80-\xff]/);
});

// k50 (spec §14.5, §14.8): the Codex plugin has its own hooks file, the Claude one is untouched.
// k147 (spec §8): CwdChanged and PostToolUse are Claude Code's alone – Codex has no CwdChanged,
// and its Bash cwd never moves (k149). PostToolUse, the awaited move hook, runs on a Bash call
// with a `cd` only. k281: Codex runs a string in its session shell, so the plugin root is quoted
// (k244), and Windows gets the PowerShell starter in commandWindows.
test("codex-hooks.json = hooks.json without CwdChanged and PostToolUse, host codex, matcher startup|resume|clear, no context limit", () => {
  assert.equal(codex.hooks, "./hooks/codex-hooks.json");
  assert.equal(claude.hooks ?? "./hooks/hooks.json", "./hooks/hooks.json");
  type Groups = Record<string, { matcher?: string; hooks: Record<string, unknown>[] }[]>;
  const forClaude = json("hooks/hooks.json").hooks as Groups;
  const forCodex = json("hooks/codex-hooks.json").hooks as Groups;
  assert.equal(forClaude.SessionStart![0]!.matcher, "startup|resume");
  assert.equal(JSON.stringify(forClaude).includes("additionalContextLimit"), false);
  assert.deepEqual(forClaude.PostToolUse, [{
    matcher: "Bash",
    hooks: [{
      type: "command", if: "Bash(cd *)",
      command: `. "\${CLAUDE_PLUGIN_ROOT}/${POLYGLOT}" run dist/skilletor.js hook post-tool-use claude-code; exit $LASTEXITCODE`,
      timeout: 600,
    }],
  }]);
  // Derive the expected Codex file from the Claude one: Codex has a line per OS (command,
  // commandWindows), so it calls the starters themselves, not the polyglot; the host is codex.
  const expected = JSON.parse(JSON.stringify(forClaude)) as Groups;
  delete expected.CwdChanged;
  delete expected.PostToolUse;
  for (const groups of Object.values(expected)) {
    for (const g of groups) {
      for (const h of g.hooks) {
        const event = /^\. "[^"]+" run dist\/skilletor\.js hook ([a-z-]+) claude-code; /.exec(h.command as string)![1];
        h.command = `sh "\${PLUGIN_ROOT}/${STARTER}" run dist/skilletor.js hook ${event} codex`;
        h.commandWindows = `${POWERSHELL} "\${PLUGIN_ROOT}\\bootstrap\\getty-bun.ps1" run dist/skilletor.js hook ${event} codex`;
      }
    }
  }
  expected.SessionStart![0]!.matcher = "startup|resume|clear";
  expected.SessionStart![0]!.hooks[0]!.additionalContextLimit = 0;
  assert.deepEqual(forCodex, expected);
});
