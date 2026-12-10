// k280: `skilletor hook <event> claude-code|codex` on the SDK codecs of @getty/agent-bun-runtime
// (main(), effects, onFailure "silent"). Black box through the built bundle: a host's payload on
// stdin, the bytes the host gets on stdout, the exit code, stderr. Hermes, `__sync-background`
// and an event no host has stay on skilletor's own JSON I/O.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildTo } from "../scripts/bundle.mjs";
import { claudeOnlyEnv, homeEnv } from "./helpers/harness.ts";
import { makeTmpDir, type TmpDir } from "./helpers/tmp.ts";

let tmp: TmpDir;
let bundle: string;

before(() => {
  tmp = makeTmpDir();
  bundle = join(tmp.dir, "skilletor.mjs");
  buildTo(bundle);
});

after(() => tmp.cleanup());

interface Machine { home: string; proj: string; other: string; env: NodeJS.ProcessEnv; lock: (dir: string) => boolean }

/** A home whose user config names a local source, and two checkouts that install its skill
 *  `foo` in project scope: `proj`, where sessions start, and `other`, to move into. */
function machine(name: string, host: "claude" | "codex" = "claude"): Machine {
  const home = join(tmp.dir, `${name}-home`);
  const src = join(tmp.dir, `${name}-src`);
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(join(src, "skills", "foo"), { recursive: true });
  writeFileSync(join(src, "skills", "foo", "SKILL.md"), "---\nname: foo\ndescription: foo\n---\nFOO\n");
  // checkInterval 0: no prompt hook starts a background sync that would outlive the test.
  writeFileSync(join(home, ".claude", "skilletor.json"), JSON.stringify({ sources: { s: { local: src } }, checkInterval: 0 }));
  const dirs = ["proj", "other"].map((d) => {
    const dir = join(tmp.dir, `${name}-${d}`);
    mkdirSync(join(dir, ".claude"), { recursive: true });
    writeFileSync(join(dir, ".claude", "skilletor.json"), JSON.stringify({ install: { skills: ["foo@s"] } }));
    execFileSync("git", ["init", "-q", "-b", "main", dir]);
    return realpathSync(dir);
  });
  let env: NodeJS.ProcessEnv;
  if (host === "claude") env = claudeOnlyEnv(home);
  else {
    const codexHome = join(home, ".codex");
    mkdirSync(codexHome);
    writeFileSync(join(codexHome, "config.toml"), "");
    const { HERMES_HOME: _h, ...rest } = process.env;
    env = { ...rest, ...homeEnv(home), CODEX_HOME: codexHome };
  }
  return { home, proj: dirs[0]!, other: dirs[1]!, env, lock: (dir) => existsSync(join(dir, ".claude", "skilletor.lock.json")) };
}

function hook(m: Machine, args: string[], input: string | Buffer, cwd = m.proj) {
  return spawnSync(process.execPath, [bundle, "hook", ...args], { encoding: "utf8", env: m.env, input, cwd, maxBuffer: 64 * 1024 * 1024 });
}

/** What Claude Code 2.1.x writes to a command hook's stdin: the common keys, then the event's. */
function claudePayload(event: string, cwd: string, more: Record<string, unknown> = {}): string {
  return JSON.stringify({
    session_id: "s1", transcript_path: join(cwd, "t.jsonl"), cwd, permission_mode: "default", hook_event_name: event, ...more,
  }) + "\n";
}

/** What Codex writes (SessionStartCommandInput, UserPromptSubmitCommandInput). */
function codexPayload(event: string, cwd: string, more: Record<string, unknown> = {}): string {
  return JSON.stringify({
    session_id: "s1", transcript_path: null, cwd, hook_event_name: event, model: "gpt-5", permission_mode: "default", ...more,
  });
}

const FAILED = /^agent-bun-runtime: HOOK_INPUT_INVALID: [^\n]+\n$/;

// Asserts: Claude Code's SessionStart with something to sync answers with one JSON line – the
// line for the user (`systemMessage`) first, then the context for the model – exit 0, nothing on
// stderr; with nothing left to say it prints nothing at all.
test("claude-code session-start: the report as systemMessage and SessionStart context, then nothing", () => {
  const m = machine("cc-start");
  const input = claudePayload("SessionStart", m.proj, { source: "startup", model: "claude-fable-5" });
  const r = hook(m, ["session-start", "claude-code"], input);
  assert.deepEqual([r.status, r.stderr], [0, ""], r.stderr);
  const out = JSON.parse(r.stdout);
  assert.match(out.systemMessage, /^skilletor: 1 item\(s\) updated/);
  assert.match(out.hookSpecificOutput.additionalContext, /^skilletor synced items:\n- skill foo@s: /);
  assert.equal(r.stdout, JSON.stringify({
    systemMessage: out.systemMessage,
    hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: out.hookSpecificOutput.additionalContext },
  }) + "\n");
  assert.equal(m.lock(m.proj), true);

  const again = hook(m, ["session-start", "claude-code"], input);
  assert.deepEqual([again.status, again.stdout, again.stderr], [0, "", ""]);
  // No host named is Claude Code's, as before (k281).
  const bare = hook(m, ["session-start"], input);
  assert.deepEqual([bare.status, bare.stdout, bare.stderr], [0, "", ""]);
});

// Asserts: a line without a context is `systemMessage` alone, for a report (a removal has a line
// and no context) as for a config error – the Claude Code codec writes no `hookSpecificOutput`
// that carries nothing (before k280 skilletor wrote `{"hookEventName":"SessionStart"}` beside
// the line of such a report).
test("claude-code session-start: a line without a context is systemMessage alone", () => {
  const m = machine("cc-line");
  const input = claudePayload("SessionStart", m.proj, { source: "startup" });
  hook(m, ["session-start", "claude-code"], input);
  writeFileSync(join(m.proj, ".claude", "skilletor.json"), "{}");
  const removed = hook(m, ["session-start", "claude-code"], input);
  assert.deepEqual([removed.status, removed.stderr], [0, ""], removed.stderr);
  assert.equal(removed.stdout, JSON.stringify({ systemMessage: "skilletor: 1 removed" }) + "\n");

  writeFileSync(join(m.proj, ".claude", "skilletor.json"), "{ not json");
  const r = hook(m, ["session-start", "claude-code"], input);
  assert.deepEqual([r.status, r.stderr], [0, ""], r.stderr);
  const out = JSON.parse(r.stdout);
  assert.deepEqual(Object.keys(out), ["systemMessage"]);
  assert.match(out.systemMessage, /^skilletor: /);
  assert.equal(r.stdout, JSON.stringify(out) + "\n");
});

// Asserts: the three other Claude Code events. A Bash `cd` into another checkout (PostToolUse)
// syncs it and answers with the line and a PostToolUse context; CwdChanged for a move into a
// third state – the checkout already synced – says nothing, and for a checkout to sync the line
// alone (the event takes no context); a pending report reaches the next prompt as the line and a
// UserPromptSubmit context. `hook __sync-background`, which reads no payload, runs with an
// empty stdin.
test("claude-code post-tool-use, cwd-changed and user-prompt-submit answer in their event's shape", () => {
  const m = machine("cc-events");
  hook(m, ["session-start", "claude-code"], claudePayload("SessionStart", m.proj, { source: "startup" }));

  const bash = { tool_name: "Bash", tool_input: { command: `cd ${m.other}` }, tool_response: { stdout: "", stderr: "", interrupted: false }, tool_use_id: "t1" };
  const post = hook(m, ["post-tool-use", "claude-code"], claudePayload("PostToolUse", m.other, bash));
  assert.deepEqual([post.status, post.stderr], [0, ""], post.stderr);
  const moved = JSON.parse(post.stdout);
  assert.deepEqual(Object.keys(moved), ["systemMessage", "hookSpecificOutput"]);
  assert.ok(moved.systemMessage.startsWith(`skilletor: 1 item(s) updated in ${m.other}`), moved.systemMessage);
  assert.equal(moved.hookSpecificOutput.hookEventName, "PostToolUse");
  assert.ok(moved.hookSpecificOutput.additionalContext.startsWith(`skilletor: in ${m.other}:\n`));
  assert.equal(m.lock(m.other), true);

  const quiet = hook(m, ["cwd-changed", "claude-code"], claudePayload("CwdChanged", m.other, { old_cwd: m.proj, new_cwd: m.other }));
  assert.deepEqual([quiet.status, quiet.stdout, quiet.stderr], [0, "", ""]);
  const third = machine("cc-events-third");
  const cwd = hook(m, ["cwd-changed", "claude-code"], claudePayload("CwdChanged", third.proj, { old_cwd: m.other, new_cwd: third.proj }));
  assert.deepEqual([cwd.status, cwd.stderr], [0, ""], cwd.stderr);
  const line = JSON.parse(cwd.stdout);
  assert.deepEqual(Object.keys(line), ["systemMessage"]);
  assert.ok(line.systemMessage.startsWith(`skilletor: 1 item(s) updated in ${third.proj}`), line.systemMessage);

  // A background sync's report waits for the next prompt.
  const fourth = machine("cc-events-fourth");
  const background = spawnSync(process.execPath, [bundle, "hook", "__sync-background"], {
    encoding: "utf8", env: { ...m.env, SKILLETOR_PROJECT_DIR: fourth.proj }, input: "", cwd: m.proj,
  });
  assert.deepEqual([background.status, background.stdout, background.stderr], [0, "", ""]);
  assert.equal(m.lock(fourth.proj), true);
  const prompt = hook(m, ["user-prompt-submit", "claude-code"], claudePayload("UserPromptSubmit", fourth.proj, { prompt: "hi" }), fourth.proj);
  assert.deepEqual([prompt.status, prompt.stderr], [0, ""], prompt.stderr);
  const pending = JSON.parse(prompt.stdout);
  assert.deepEqual(Object.keys(pending), ["systemMessage", "hookSpecificOutput"]);
  assert.equal(pending.hookSpecificOutput.hookEventName, "UserPromptSubmit");
  assert.match(pending.hookSpecificOutput.additionalContext, /^skilletor synced items:\n/);
  const next = hook(m, ["user-prompt-submit", "claude-code"], claudePayload("UserPromptSubmit", fourth.proj, { prompt: "hi" }), fourth.proj);
  assert.deepEqual([next.status, next.stdout, next.stderr], [0, "", ""]);
});

// Asserts: Codex gets the same content through its codec: one JSON line whose keys are
// `hookSpecificOutput` then `systemMessage` (the Codex codec's order; Codex reads by key), the
// rules-less report on startup, and its prompt hook's move answer as a UserPromptSubmit context.
// The deprecated `--harness codex` spelling is the same entry.
test("codex session-start and user-prompt-submit answer through the Codex codec", () => {
  const m = machine("cx", "codex");
  const start = hook(m, ["session-start", "codex"], codexPayload("SessionStart", m.proj, { source: "startup" }));
  assert.deepEqual([start.status, start.stderr], [0, ""], start.stderr);
  const out = JSON.parse(start.stdout);
  assert.deepEqual(Object.keys(out), ["hookSpecificOutput", "systemMessage"]);
  assert.match(out.systemMessage, /^skilletor: 1 item\(s\) updated/);
  assert.deepEqual(Object.keys(out.hookSpecificOutput), ["hookEventName", "additionalContext"]);
  assert.equal(out.hookSpecificOutput.hookEventName, "SessionStart");
  assert.match(out.hookSpecificOutput.additionalContext, /skill foo@s \(codex\): active from the next Codex session/);
  assert.equal(start.stdout, JSON.stringify(out) + "\n");

  const moved = hook(m, ["user-prompt-submit", "--harness", "codex"],
    codexPayload("UserPromptSubmit", m.other, { turn_id: "t1", prompt: "hi" }), m.other);
  assert.deepEqual([moved.status, moved.stderr], [0, ""], moved.stderr);
  const answer = JSON.parse(moved.stdout);
  assert.deepEqual(Object.keys(answer), ["hookSpecificOutput", "systemMessage"]);
  assert.equal(answer.hookSpecificOutput.hookEventName, "UserPromptSubmit");
  assert.ok(answer.hookSpecificOutput.additionalContext.startsWith(`skilletor: in ${m.other}:\n`));
  const again = hook(m, ["user-prompt-submit", "codex"], codexPayload("UserPromptSubmit", m.other, { turn_id: "t2", prompt: "hi" }), m.other);
  assert.deepEqual([again.status, again.stdout, again.stderr], [0, "", ""]);
});

// Asserts (the SDK's input contract, replacing "malformed input runs the hook with {}"): for
// Claude Code and Codex a stdin that is no host payload – empty, not JSON, not an object, an
// object without `hook_event_name`, one whose `cwd` is no string, or the payload of another
// event than the hook line names – is a silent failure: exit 0, nothing on stdout, exactly one
// `agent-bun-runtime: HOOK_INPUT_INVALID:` line on stderr, and the hook body does not run (the
// checkout the process stands in, which a `{}` input used to sync, gets no lock).
test("claude-code and codex: a stdin that is no host payload fails silently and runs nothing", () => {
  const m = machine("broken");
  const inputs: [string, string][] = [
    ["empty", ""],
    ["blank", " \n"],
    ["not json", "not json"],
    ["truncated", '{"hook_event_name":"SessionStart","cwd":"'],
    ["array", "[]"],
    ["null", "null"],
    ["no event name", JSON.stringify({ cwd: m.proj, source: "startup" })],
    ["empty object", "{}"],
    ["number cwd", JSON.stringify({ hook_event_name: "SessionStart", cwd: 42 })],
    ["another event's payload", claudePayload("UserPromptSubmit", m.proj, { prompt: "hi" })],
  ];
  for (const host of [["claude-code"], ["codex"], ["--harness=codex"], []]) {
    for (const [label, input] of inputs) {
      const r = hook(m, ["session-start", ...host], input);
      const at = `${host.join(" ") || "no host"}: ${label}`;
      assert.deepEqual([r.status, r.stdout], [0, ""], `${at}: ${r.stderr}`);
      assert.match(r.stderr, FAILED, at);
    }
  }
  for (const event of ["user-prompt-submit", "cwd-changed", "post-tool-use"]) {
    for (const input of ["", "not json"]) {
      const r = hook(m, [event, "claude-code"], input);
      assert.deepEqual([r.status, r.stdout], [0, ""], `${event}: ${r.stderr}`);
      assert.match(r.stderr, FAILED, event);
    }
  }
  assert.equal(m.lock(m.proj), false, "no hook body ran");
  assert.equal(existsSync(join(m.home, ".claude", "skilletor")), false, "no state was written");
});

// Asserts: the paths that read no host payload through a codec keep skilletor's own tolerant
// input – the Hermes plugin's `hook <event> hermes` with a broken stdin still runs the hook with
// an empty input (here: syncs the checkout it stands in), an event no host has is still the one
// warning line, and `cwd-changed codex`, an event Codex and its codec do not have, is quiet.
test("hermes and unknown events keep skilletor's own JSON I/O", () => {
  const m = machine("legacy");
  const r = hook(m, ["session-start", "hermes"], "not json");
  assert.deepEqual([r.status, r.stderr], [0, ""], r.stderr);
  assert.match(JSON.parse(r.stdout).systemMessage, /^skilletor: 1 item\(s\) updated/);
  assert.equal(m.lock(m.proj), true);
  const codexMove = hook(m, ["cwd-changed", "codex"], "not json");
  assert.deepEqual([codexMove.status, codexMove.stdout, codexMove.stderr], [0, "", ""]);
  for (const host of ["claude-code", "codex"]) {
    const bogus = hook(m, ["bogus", host], "");
    assert.deepEqual([bogus.status, bogus.stdout, bogus.stderr],
      [0, JSON.stringify({ systemMessage: "skilletor: unknown hook event: bogus" }) + "\n", ""], host);
  }
});

// Asserts (the input bound): a PostToolUse payload above the SDK's default 1 MiB – a Bash call
// with a `cd` whose output is large – still syncs the checkout moved into; one above skilletor's
// own bound (HOOK_MAX_INPUT_BYTES, 16 MiB) is the silent failure, and nothing syncs.
test("post-tool-use: a payload over 1 MiB still syncs, one over 16 MiB fails silently", () => {
  const m = machine("big");
  const payload = (bytes: number, cwd: string) => claudePayload("PostToolUse", cwd, {
    tool_name: "Bash", tool_input: { command: `cd ${cwd} && cat big.log` },
    tool_response: { stdout: "x".repeat(bytes), stderr: "", interrupted: false },
  });
  const large = payload(3 * 1024 * 1024, m.other);
  assert.ok(Buffer.byteLength(large) > 1024 * 1024);
  const r = hook(m, ["post-tool-use", "claude-code"], large);
  assert.deepEqual([r.status, r.stderr], [0, ""], r.stderr);
  assert.equal(JSON.parse(r.stdout).hookSpecificOutput.hookEventName, "PostToolUse");
  assert.equal(m.lock(m.other), true);

  const huge = hook(m, ["post-tool-use", "claude-code"], payload(16 * 1024 * 1024, m.proj));
  assert.deepEqual([huge.status, huge.stdout], [0, ""], huge.stderr);
  assert.equal(huge.stderr, "agent-bun-runtime: HOOK_INPUT_INVALID: stdin holds more than 16777216 bytes before the end of the JSON object\n");
  assert.equal(m.lock(m.proj), false);
});

// Asserts: the hook answers and ends the process although stdin stays open (a host need not close
// it): the SDK reads one JSON object, not to the end of input.
test("the hook answers and exits while its stdin stays open", async () => {
  const m = machine("open-stdin");
  const child = spawn(process.execPath, [bundle, "hook", "session-start", "claude-code"], { env: m.env, cwd: m.proj, stdio: ["pipe", "pipe", "pipe"] });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => (stdout += chunk));
  child.stderr.on("data", (chunk) => (stderr += chunk));
  child.stdin.write(claudePayload("SessionStart", m.proj, { source: "startup" })); // and never end()
  const status = await new Promise((resolve) => child.on("close", resolve));
  assert.deepEqual([status, stderr], [0, ""], stderr);
  assert.match(JSON.parse(stdout).systemMessage, /^skilletor: 1 item\(s\) updated/);
});
