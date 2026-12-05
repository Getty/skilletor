// The conformance suite of @getty/agent-bun-runtime/testing (ADR 0013) against skilletor's own
// hook entry, for the events the hooks files run: Claude Code's SessionStart, UserPromptSubmit,
// PostToolUse and CwdChanged (hooks/hooks.json), Codex's SessionStart and UserPromptSubmit
// (hooks/codex-hooks.json). Process mode starts the committed bundle dist/skilletor.js through
// the getty-bun starter on a ready slot, as a host's hook line does (the starter is the one
// GETTY_BUN_TEST_STARTER names: sh on Linux and macOS, PowerShell on Windows; the CI matrix runs
// the file under pwsh as well). In-process mode drives main() with `hookOptions(argv)`, the
// options the entry itself passes, and a replaced handler. Hermes keeps skilletor's own JSON I/O
// and is not part of the suite. Run `bun run build` first: the suite runs the committed bundle.
import { conformance } from "@getty/agent-bun-runtime/testing";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
import { hookOptions } from "../src/cli.ts";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const entry = join(root, "dist", "skilletor.js");

/** `SessionStart` -> `session-start`: the event as the hook lines spell it. */
const kebab = (event: string): string => event.replace(/(?<=[a-z])(?=[A-Z])/g, "-").toLowerCase();

const common = {
  entry,
  root,
  via: "starter",
  // The hook syncs and checks the sandbox home; no sources are configured there, so it has nothing to fetch.
  hosts: ["claude-code", "codex"],
  options: hookOptions,
} as const;

conformance({
  ...common,
  name: "skilletor hook (Claude Code)",
  host: "claude-code",
  events: ["SessionStart", "UserPromptSubmit", "PostToolUse", "CwdChanged"],
  argv: (event) => ["hook", kebab(event), "claude-code"],
});

conformance({
  ...common,
  name: "skilletor hook (Codex)",
  host: "codex",
  events: ["SessionStart", "UserPromptSubmit"],
  argv: (event) => ["hook", kebab(event), "codex"],
});
