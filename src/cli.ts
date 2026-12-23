// skilletor CLI entry point: argument parsing and dispatch (spec §7).
import { AgentRuntimeError, main, type MainOptions } from "@getty/agent-bun-runtime";
import { claudeCode } from "@getty/agent-bun-runtime/claude-code";
import { codex } from "@getty/agent-bun-runtime/codex";
import { realpathSync } from "node:fs";
import { createInterface } from "node:readline/promises";
// homedir is called through the module object so a test's preload can fault it (k164,
// test/cli.test.ts): on Bun a named import of a builtin never follows a patched property.
import os from "node:os";
import { fileURLToPath } from "node:url";
import { isAbsolute, join, resolve } from "node:path";
import { claudeConfigDirOf } from "./fsutil.ts";
import { sync, check, detachItems, diffItems, discardItems, status, type DetachReport, type EngineContext } from "./engine.ts";
import { backendLabel, copyFailed, detachText, discardText, displaySafe, reportJson, reportText, type SyncReport } from "./report.ts";
import { ConfigError, HARNESSES, ITEM_TYPES, type Harness, type ItemType } from "./config.ts";
import {
  cmdAdd, cmdAvailable, cmdInstall, cmdSourceList, cmdSourceRemove, cmdTrust, cmdUninstall, configPath, type Prompter,
} from "./commands.ts";
import {
  HOST_EVENTS, hookEffects, hookInputOf, projectRootOf, runHook, type HookContext, type HookInput, type HookOutput,
} from "./hooks.ts";

declare const __SKILLETOR_VERSION__: string;
const VERSION =
  typeof __SKILLETOR_VERSION__ === "string" ? __SKILLETOR_VERSION__ : "0.0.0-dev";

const USAGE = `skilletor ${VERSION}
Remote skills, agents and rules for Claude Code, Codex and Hermes Agent.

Usage:
  skilletor <command> [options]

Commands:
  sync                  Reconcile installed items with the config
  check                 Report whether a sync is due (writes nothing)
  status                Show declared vs. installed items
  diff <[type:]name>    Show the local edits of an item: its render against
                        its files on disk (nothing if it has none)
  discard <[type:]name> Put the render over each copy of an item held for
                        local edits, or detached: reinstalls a missing one,
                        removes one no longer declared; files the render
                        lacks stay ("nothing to discard" if none)
  detach <[type:]name>  Make each installed copy of an item your own: its
                        files stay, skilletor no longer updates or removes
                        them (discard takes a copy back)
  add [name] <spec>     Add and trust a source, then sync
  source list           List declared sources
  source remove <name>  Remove a source, then sync
  available [source]    List items offered by trusted sources
  install <item>...     Install items ([type:]name@source), then sync;
                        type:*@source installs every item of that type,
                        type:perl-*@source every one whose name matches;
                        bundle:name@source installs a bundle (a bare
                        name@source does too when no item has that name);
                        sources a bundle needs are offered for adding
                        (on a terminal; otherwise the add commands are shown)
  uninstall <item>...   Remove entries ([type:]name@source, type:*@source,
                        type:perl-*@source or bundle:name@source), then sync
  trust <source>        Trust a project-declared source

Options:
  --scope <s>           user | project | all (default: all; sync, check,
                        status, diff, discard, detach)
  --target <t>          claude | codex | hermes: only that target's copy
                        (discard, detach)
  --project             Edit the project config instead of the user config
                        (add, install, uninstall, source remove)
  --path <dir>          add: offer only the skills beneath <dir> of the
                        source (repeatable; not with a link into a directory)
  --json                Machine-readable output
                        (sync, check, status, source list, available)
  --force               sync: overwrite conflicting files with the render,
                        and held items' edited or deleted files too (not a
                        detached copy's);
                        source remove: remove even if items are installed
  --project-dir <dir>   Project root (default: git top level of cwd, else cwd)
  -h, --help            Show this help (anywhere; nothing else runs)
  -v, --version         Show the version (first argument only)

A usage error (an option the command does not accept, a value an option
cannot take or lacks, an extra argument) and a config error exit 2.
`;

interface Flags {
  scope: "user" | "project" | "all";
  json: boolean;
  force: boolean;
  project: boolean;
  projectDir?: string;
  /** `--target`: the one target whose copy discard or detach acts on (k311). */
  target?: string;
  /** `--path` values in the order given. */
  paths: string[];
  /** The first option given a value it cannot take: `--json=1`, a missing or empty `--scope`. */
  problem?: string;
  /** Every option given, by name (`--scope=user` → `--scope`), in order. */
  options: string[];
  rest: string[];
}

/** The options each command accepts (spec §7); `--project-dir` goes with every one.
 *  `hook` is absent: it is internal and must never fail (spec §8). */
const ACCEPTED: Record<string, string[]> = {
  sync: ["--scope", "--json", "--force"],
  check: ["--scope", "--json"],
  status: ["--scope", "--json"],
  diff: ["--scope"],
  discard: ["--scope", "--target"],
  detach: ["--scope", "--target"],
  add: ["--project", "--path"],
  "source list": ["--json"],
  "source remove": ["--project", "--force"],
  available: ["--json"],
  install: ["--project"],
  uninstall: ["--project"],
  trust: [],
};

/** The first option `cmd` does not accept, if any. */
function unknownOption(cmd: string, flags: Flags): string | undefined {
  if (cmd !== "source" && !Object.hasOwn(ACCEPTED, cmd)) return undefined; // unknown command: its own error
  const key = cmd === "source" ? `source ${flags.rest[0]}` : cmd;
  // `source` without list/remove keeps its own usage error; any known option is fine there.
  const accepted = (Object.hasOwn(ACCEPTED, key) ? ACCEPTED[key] : undefined) ?? (cmd === "source" ? [...ACCEPTED["source list"]!, ...ACCEPTED["source remove"]!] : []);
  return flags.options.find((o) => o !== "--project-dir" && !accepted.includes(o));
}

function parseFlags(args: string[]): Flags {
  const flags: Flags = { scope: "all", json: false, force: false, project: false, paths: [], options: [], rest: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a.startsWith("-")) flags.options.push(a.startsWith("--") ? a.replace(/=.*/s, "") : a);
    /** The value of option `name` (`name value` or `name=value`); a missing or empty one is a problem. */
    const value = (name: string, what: string): string | undefined => {
      const v = a === name ? args[++i] : a.slice(name.length + 1);
      if (!v) flags.problem ??= `${name} needs ${what}`;
      return v || undefined;
    };
    if (a === "--json") flags.json = true;
    else if (a === "--force") flags.force = true;
    else if (a === "--project") flags.project = true;
    else if (/^--(json|force|project)=/s.test(a)) flags.problem ??= `${a.replace(/=.*/s, "")} takes no value: ${a}`;
    else if (a === "--scope" || a.startsWith("--scope=")) flags.scope = (value("--scope", "a value (user, project or all)") ?? flags.scope) as Flags["scope"];
    else if (a === "--project-dir" || a.startsWith("--project-dir=")) flags.projectDir = value("--project-dir", "a directory") ?? flags.projectDir;
    else if (a === "--target" || a.startsWith("--target=")) flags.target = value("--target", "a value (claude, codex or hermes)") ?? flags.target;
    else if (a === "--path" || a.startsWith("--path=")) {
      const dir = value("--path", "a directory");
      if (dir !== undefined) flags.paths.push(dir);
    } else flags.rest.push(a);
  }
  return flags;
}

/** The operands each command takes after its name (and `source`'s subcommand), per its usage
 *  line (spec §7): at least `min`, at most `max`; `missing` says what is lacking. `named`: the
 *  operand is a name, so an empty one counts as missing. */
const OPERANDS: Record<string, { min: number; max: number; missing?: string; named?: true }> = {
  sync: { min: 0, max: 0 },
  check: { min: 0, max: 0 },
  status: { min: 0, max: 0 },
  diff: { min: 1, max: 1, missing: "diff needs an item ([type:]name)", named: true },
  discard: { min: 1, max: 1, missing: "discard needs an item ([type:]name)", named: true },
  detach: { min: 1, max: 1, missing: "detach needs an item ([type:]name)", named: true },
  add: { min: 1, max: 2, missing: "add needs a source spec" },
  "source list": { min: 0, max: 0 },
  "source remove": { min: 1, max: 1, missing: "source remove needs a name", named: true },
  available: { min: 0, max: 1 },
  install: { min: 1, max: Infinity, missing: "install needs at least one item" },
  uninstall: { min: 1, max: Infinity, missing: "uninstall needs at least one item" },
  trust: { min: 1, max: 1, missing: "trust needs a source name", named: true },
};

/** Why `cmd` with `flags` is a usage error (spec §7: exit 2, nothing runs), or undefined: an
 *  option it does not accept, an option value that cannot be (`--json=1`, a missing or empty
 *  value), an invalid `--scope`, too few or too many operands. The one check for all of them,
 *  in that order; an unknown command and `source` without list/remove keep their own error. */
function usageError(cmd: string, flags: Flags): string | undefined {
  const unknown = unknownOption(cmd, flags);
  if (unknown !== undefined) {
    const name = cmd === "source" && Object.hasOwn(ACCEPTED, `source ${flags.rest[0]}`) ? `source ${flags.rest[0]}` : cmd;
    return `unknown option for ${name}: ${unknown} (run skilletor --help)`;
  }
  if (flags.problem !== undefined) return flags.problem;
  if (!["user", "project", "all"].includes(flags.scope)) return `invalid --scope: ${flags.scope}`;
  if (flags.target !== undefined && !(HARNESSES as readonly string[]).includes(flags.target)) {
    return `invalid --target: ${flags.target} (claude, codex or hermes)`;
  }
  const key = cmd === "source" ? `source ${flags.rest[0]}` : cmd;
  if (!Object.hasOwn(OPERANDS, key)) return undefined;
  const takes = OPERANDS[key]!;
  const operands = cmd === "source" ? flags.rest.slice(1) : flags.rest;
  if (operands.length < takes.min || (takes.named && operands[0] === "")) return takes.missing;
  if (operands.length > takes.max) return `unexpected argument for ${key}: ${operands[takes.max]} (run skilletor --help)`;
  return undefined;
}

function makeContext(flags: Flags): EngineContext {
  const home = os.homedir();
  let projectDir = flags.projectDir;
  try {
    // Same resolution as the hooks (spec §14.5): the git top level of cwd, else cwd. A relative
    // --project-dir is taken from cwd: the scope's state is keyed by its absolute lock path (k254).
    // process.cwd() is asked first: it throws ENOENT for a removed cwd on Node and Bun alike,
    // where Bun's path.resolve would quietly take the Bun binary's directory instead (k278).
    if (projectDir === undefined) projectDir = projectRootOf(process.cwd());
    else if (projectDir !== "" && !isAbsolute(projectDir)) projectDir = resolve(process.cwd(), projectDir);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error("the current directory no longer exists; pass --project-dir <dir>");
    }
    throw err;
  }
  return {
    home,
    projectDir,
    stateRoot: join(claudeConfigDirOf(home), "skilletor"),
  };
}

/** Questions on the terminal (stdin in, stderr out, so stdout stays clean); none without a TTY. */
function ttyPrompter(): Prompter | undefined {
  if (!process.stdin.isTTY || !process.stderr.isTTY) return undefined;
  return {
    ask: async (question) => {
      const rl = createInterface({ input: process.stdin, output: process.stderr });
      try {
        return await rl.question(`${displaySafe(question)} `);
      } finally {
        rl.close();
      }
    },
  };
}

function statusText(report: ReturnType<typeof status>): string {
  if (report.error) return displaySafe(`skilletor: config error — ${report.error}`);
  const lines: string[] = [];
  for (const s of report.scopes) {
    // Name the targets unless they are just claude (output unchanged for Claude-only users).
    const claudeOnly = s.targets.length === 1 && s.targets[0] === "claude";
    lines.push(claudeOnly ? `${s.scope} scope:` : `${s.scope} scope (${s.targets.join(", ") || "no targets"}):`);
    // Local edits a sync keeps (k309), after the item they belong to – one whose every file is gone
    // is missing (k311), as the sync report says; files only the disk has in an item it does not
    // hold (k310) too.
    const held = new Map((s.held ?? []).map((h) => {
      const paths = h.paths.map((p) => `${p.path} ${p.change}`).join(", ");
      return [h.key, `held (local edits): ${h.missing ? `missing (${paths})` : paths}`];
    }));
    for (const x of s.extraFiles ?? []) held.set(x.key, `local edits, not held: ${x.paths.map((p) => `${p} added`).join(", ")}`);
    for (const d of s.declared) {
      // A detached copy (k311) is the user's: deliberately not skilletor's, like a skipped one.
      const mark = d.installed ? "✓" : d.skipped || d.detached ? "-" : "·";
      const note = (d.skipped ? " (skipped: renders empty)" : "") +
        (d.detached ? " (detached: your own copy, without updates)" : "") +
        (d.partial ? " (partial: the last sync stopped midway)" : "") +
        (d.skillsMissing ? ` (skills not installed: ${d.skillsMissing.join(", ")})` : "") +
        (held.has(d.key) ? ` (${held.get(d.key)})` : "");
      lines.push(`  ${mark} ${d.key} @${d.source}${d.via ? ` via ${d.via}` : ""}${note}`);
    }
    for (const w of s.wildcards) {
      const pattern = w.entry.slice(0, w.entry.lastIndexOf("@")).replace(/^[a-z]+:/, "");
      lines.push(`  * ${w.type}s/${pattern} @${w.source} (${w.installed} installed)`);
    }
    for (const b of s.bundles) lines.push(`  * bundle:${b.name}@${b.source} (${b.installed} installed)`);
    for (const o of s.orphans) lines.push(`  ? ${o} (in lock, not declared${held.has(o) ? `; ${held.get(o)}` : ""})`);
    for (const t of s.trustRequests) lines.push(`  trust: ${t.name} (${backendLabel(t)})`);
  }
  if (report.projectIsHome) lines.push("project scope: none (the project directory is the home directory)");
  for (const w of report.warnings ?? []) lines.push(`warning: ${w}`);
  return lines.map(displaySafe).join("\n");
}

/** The operand of `diff` (k309), `discard` and `detach` (k311): `name` or `type:name`, a type of
 *  ITEM_TYPES. */
function itemOperand(cmd: string, operand: string): { type?: ItemType; name: string } | { error: string } {
  const colon = operand.indexOf(":");
  if (colon === -1) return { name: operand };
  const type = operand.slice(0, colon);
  const name = operand.slice(colon + 1);
  if (!(ITEM_TYPES as readonly string[]).includes(type)) return { error: `${cmd}: unknown item type ${type} in ${operand} (skill, agent or rule)` };
  if (name === "") return { error: `${cmd} needs an item ([type:]name)` };
  return { type: type as ItemType, name };
}

/** Write display lines, each escaped whole (spec §8): a name, an address or a description a
 *  config or a source put into one shows its control and bidi characters escaped, and its own
 *  newline as `\n`, so a line stays one line. */
function printLines(stream: NodeJS.WritableStream, lines: string[]): void {
  stream.write(lines.map(displaySafe).join("\n") + "\n");
}

/** Write text whose newlines are line breaks – a report, JSON, an error that spans lines – with
 *  each line escaped: the one exit for all other CLI output. On JSON the escapes are JSON's own,
 *  so `--json` parses to the same values. */
function printText(stream: NodeJS.WritableStream, text: string): void {
  printLines(stream, text.split("\n"));
}

/** The sync report, or "up to date" when no scope has anything to say; run-level
 *  warnings (the untrusted Codex hook) and notes (what Hermes gets no copy of, spec §16.3)
 *  come in addition, never instead. */
function syncText(r: SyncReport): string {
  const text = reportText(r);
  const runLevel = Boolean(r.warnings?.length || r.notes?.length);
  if (runLevel && !reportText({ ...r, warnings: undefined, notes: undefined })) return `skilletor: up to date\n${text}`;
  return text || "skilletor: up to date";
}

/** A sync that stopped at a config error (spec §7): its report on stderr, exit 2. The one
 *  exit for `sync` and for the sync `add`, `install`, `uninstall` and `source remove` run after
 *  their edit; `saved` is the config file that edit wrote – it stays, and the message says so
 *  instead of "nothing changed" (k103). */
function syncFailed(r: SyncReport, opts: { json?: boolean; saved?: string } = {}): number {
  if (opts.saved === undefined) {
    printText(process.stderr, opts.json ? reportJson(r) : reportText(r));
  } else {
    printLines(process.stderr, [
      `skilletor: config error, nothing synced — ${r.error}`,
      `skilletor: the config edit itself was saved in ${opts.saved} (not rolled back); fix the error, then run skilletor sync`,
    ]);
  }
  return 2;
}

/** A command that stopped at a config error before it changed anything (spec §7): `text` – its
 *  message, or under `--json` its report or `{ error }` – on stderr, exit 2, as `sync`'s. */
function configFailed(text: string): number {
  printText(process.stderr, text);
  return 2;
}

export async function run(argv: string[]): Promise<number> {
  // Argument hygiene (spec §7): --version only first, --help anywhere and alone.
  if (argv[0] === "--version" || argv[0] === "-v") {
    process.stdout.write(VERSION + "\n");
    return 0;
  }
  if (argv.length === 0 || argv.includes("--help") || argv.includes("-h")) {
    // No command has its own help yet; every --help prints the general usage.
    process.stdout.write(USAGE);
    return 0;
  }

  const cmd = argv[0]!;
  if (cmd.startsWith("-")) {
    printLines(process.stderr, [`skilletor: unknown option: ${cmd} (run skilletor --help)`]);
    return 2;
  }
  const flags = parseFlags(argv.slice(1));
  // Ahead of every check and of makeContext (spec §8): a hook never fails, and it takes its
  // project from its environment or input, not from the process cwd – which may be gone (k164).
  if (cmd === "hook") return runHookCommand(flags.rest);
  const usage = usageError(cmd, flags);
  if (usage !== undefined) {
    printLines(process.stderr, [`skilletor: ${usage}`]);
    return 2;
  }
  try {
    const ctx = makeContext(flags);
    switch (cmd) {
      case "sync": {
        const r = await sync(ctx, { scope: flags.scope, force: flags.force });
        if (r.error) return syncFailed(r, { json: flags.json });
        printText(process.stdout, flags.json ? reportJson(r) : syncText(r));
        return 0;
      }
      case "check": {
        const r = await check(ctx, { scope: flags.scope });
        if (r.error) return configFailed(flags.json ? JSON.stringify(r, null, 2) : `skilletor: ${r.error}`);
        printText(process.stdout, flags.json ? JSON.stringify(r, null, 2) : r.changed ? "changed" : "up to date");
        return r.changed ? 1 : 0;
      }
      case "status": {
        const r = status(ctx, { scope: flags.scope });
        if (r.error) return configFailed(flags.json ? JSON.stringify(r, null, 2) : statusText(r));
        printText(process.stdout, flags.json ? JSON.stringify(r, null, 2) : statusText(r));
        return 0;
      }
      case "diff": {
        const item = itemOperand(cmd, flags.rest[0]!);
        if ("error" in item) {
          printLines(process.stderr, [`skilletor: ${item.error}`]);
          return 2;
        }
        const r = await diffItems(ctx, item, { scope: flags.scope });
        if (r.error) return configFailed(`skilletor: config error — ${r.error}`);
        for (const w of r.warnings) printLines(process.stderr, [`skilletor: warning: ${w}`]);
        if (r.unknown) {
          printLines(process.stderr, [`skilletor: no item ${flags.rest[0]} is declared or installed${flags.scope === "all" ? "" : ` in the ${flags.scope} scope`}`]);
          return 2;
        }
        if (r.items.length) printText(process.stdout, r.items.map((i) => i.diff).join("\n").replace(/\n$/, ""));
        return 0;
      }
      case "discard":
      case "detach": {
        // k311: one line per copy on stdout; an unknown item exits 2 as diff does, a copy left undone
        // for a reason a later run can mend (no render, a moved Hermes home, a directory in the
        // way) exits 1.
        const item = itemOperand(cmd, flags.rest[0]!);
        if ("error" in item) {
          printLines(process.stderr, [`skilletor: ${item.error}`]);
          return 2;
        }
        const opts = { scope: flags.scope, target: flags.target as Harness | undefined };
        const discard = cmd === "discard" ? await discardItems(ctx, item, opts) : undefined;
        const r = discard ?? await detachItems(ctx, item, opts);
        if (r.error) return configFailed(`skilletor: config error — ${r.error}`);
        for (const w of r.warnings) printLines(process.stderr, [`skilletor: warning: ${w}`]);
        if (r.unknown) {
          printLines(process.stderr, [`skilletor: no item ${flags.rest[0]} is declared or installed${flags.scope === "all" ? "" : ` in the ${flags.scope} scope`}`]);
          return 2;
        }
        printText(process.stdout, discard ? discardText(discard.copies) : detachText((r as DetachReport).copies));
        return r.copies.some(copyFailed) ? 1 : 0;
      }
      case "add": {
        const name = flags.rest.length >= 2 ? flags.rest[0] : undefined;
        const spec = flags.rest.length >= 2 ? flags.rest[1]! : flags.rest[0]!;
        const r = await cmdAdd(ctx, { name, spec, project: flags.project, paths: flags.paths });
        const def = JSON.stringify(r.def);
        printLines(process.stdout, [r.kept ? `source ${r.name} already added (${def}), kept as is` : `added source ${r.name} (${def})`]);
        // A kept entry wrote nothing to the config: sync's own message holds.
        if (r.report.error) return syncFailed(r.report, { saved: r.kept ? undefined : configPath(ctx, flags.project) });
        printText(process.stdout, syncText(r.report));
        return 0;
      }
      case "source": {
        const sub = flags.rest[0];
        if (sub === "list") {
          const list = cmdSourceList(ctx);
          if (flags.json) printText(process.stdout, JSON.stringify(list, null, 2));
          else printLines(process.stdout, list.map((s) => `${s.name} [${s.origin}] ${JSON.stringify(s.def)}`));
          return 0;
        }
        if (sub === "remove") {
          const name = flags.rest[1]!;
          const r = await cmdSourceRemove(ctx, { name, project: flags.project, force: flags.force });
          if (r.error) return syncFailed(r, { saved: configPath(ctx, flags.project) });
          printText(process.stdout, reportText(r) || displaySafe(`removed source ${name}`));
          return 0;
        }
        process.stderr.write("skilletor: usage: source list | source remove <name>\n");
        return 2;
      }
      case "available": {
        const items = await cmdAvailable(ctx, { source: flags.rest[0] });
        if (flags.json) {
          printText(process.stdout, JSON.stringify(items, null, 2));
        } else {
          const lines = items.flatMap((i) => {
            const line = `${i.installed ? "✓" : " "} ${i.type} ${i.name}@${i.source}${i.description ? ` — ${i.description}` : ""}`;
            // An item that cannot be built (spec §4.1) says why on the next line, as a bundle.
            if (i.type !== "bundle") return i.error !== undefined ? [line, `    error: ${i.error}`] : [line];
            // A bundle's members (spec §15.5) on the next line, or why it cannot be expanded.
            return [line, `    ${i.error !== undefined ? `error: ${i.error}` : i.members!.join(", ") || "(no items)"}`];
          });
          printLines(process.stdout, lines);
        }
        return 0;
      }
      case "install": {
        const r = await cmdInstall({ ...ctx, prompt: ttyPrompter() }, { items: flags.rest, project: flags.project });
        if (r.error) return syncFailed(r, { saved: configPath(ctx, flags.project) });
        printText(process.stdout, syncText(r));
        return 0;
      }
      case "uninstall": {
        const r = await cmdUninstall(ctx, { items: flags.rest, project: flags.project });
        for (const h of r.hints) printLines(process.stderr, [`skilletor: warning: ${h}`]);
        if (r.report.error) return syncFailed(r.report, { saved: configPath(ctx, flags.project) });
        printText(process.stdout, syncText(r.report));
        return 0;
      }
      case "trust": {
        const r = cmdTrust(ctx, { name: flags.rest[0]! });
        printLines(process.stdout, [`trusted source ${r.name} (${backendLabel(r)})`]);
        return 0;
      }
      default:
        printLines(process.stderr, [`skilletor: unknown command: ${cmd}`]);
        return 2;
    }
  } catch (err) {
    // A config the load refuses (spec §7): exit 2 as sync's, `{ error }` under --json.
    if (err instanceof ConfigError) return configFailed(flags.json ? JSON.stringify({ error: err.message }, null, 2) : `skilletor: ${err.message}`);
    printText(process.stderr, `skilletor: ${(err as Error).message}`);
    return 1;
  }
}

function readStdin(): Promise<string> {
  return new Promise((resolve) => {
    let data = "";
    if (process.stdin.isTTY) {
      resolve("");
      return;
    }
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => (data += chunk));
    process.stdin.on("end", () => resolve(data));
    process.stdin.on("error", () => resolve(data));
  });
}

/** The host a hook line names: `hook <event> <host>`, positional because a getty-bun starter's
 *  entry arguments could not begin with `-` before agent-bun-runtime 0.2.0 (k281), and a plain
 *  word still means the same to every hook shell. `--harness <host>` (or `=<host>`) is the
 *  deprecated spelling of hook lines written before; it still works so they keep working. */
function hookHost(args: string[]): string | undefined {
  const at = args.indexOf("--harness");
  if (at !== -1) return args[at + 1];
  const legacy = args.find((x) => x.startsWith("--harness="));
  if (legacy !== undefined) return legacy.slice(10);
  return args[1];
}

/** What a hook's own setup may throw – `homedir()`, k164 – as the one warning line. */
function setupFailed(err: unknown): HookOutput {
  return { systemMessage: displaySafe(`skilletor: ${(err as Error).message}`) };
}

/** The context of a hook run for `harness`; throws what `homedir()` throws. */
function hookContext(harness: string | undefined): HookContext {
  const home = os.homedir();
  // Codex sets no CLAUDE_PROJECT_DIR: one there comes from a Claude Code shell Codex was started
  // from and names that session's project (k316). Unset, runHook takes the git top level of
  // input.cwd (spec §14.5).
  const hostProject = harness === "codex" ? undefined : process.env.CLAUDE_PROJECT_DIR;
  const projectDir = process.env.SKILLETOR_PROJECT_DIR || hostProject || undefined;
  const ctx: HookContext = {
    home,
    projectDir,
    stateRoot: join(claudeConfigDirOf(home), "skilletor"),
    binPath: fileURLToPath(import.meta.url),
  };
  if (harness === "codex" || harness === "hermes") ctx.harness = harness;
  return ctx;
}

/** The bound for a host's payload on stdin, in place of the SDK's 1 MiB: a PostToolUse payload
 *  holds the tool's whole response and a UserPromptSubmit one the prompt, pasted text included,
 *  while the hooks read `cwd` and `session_id` of it. 16 MiB is several times what a model's
 *  context takes, and keeps the read – the bytes, their string, the parsed object – within some
 *  tens of MiB. A larger payload is the SDK's silent failure: the hook does not run. */
const HOOK_MAX_INPUT_BYTES = 16 * 1024 * 1024;

/** `main()`'s working directory, which a hook never reads – it takes its project from its input
 *  or environment: `process.cwd()` throws in a directory that is gone (k164), and `main()`,
 *  left to ask for it, would fail every hook of a session whose worktree was removed. */
function processCwd(): string {
  try {
    return process.cwd();
  } catch {
    return "";
  }
}

/**
 * A Claude Code or Codex hook through the SDK of @getty/agent-bun-runtime (k280): `main()` reads
 * the host's one JSON object from stdin and decodes it with the host's codec, the handler runs
 * the hook and returns its answer as effects, the codec writes them as the host's one JSON line.
 * `onFailure: "silent"` keeps "a hook never disturbs the session" (spec §8): whatever fails in
 * `main()` – a stdin that is no payload of this host, one above the bound – exits 0 with nothing
 * on stdout and one `agent-bun-runtime: <CODE>:` line on stderr, and the hook does not run.
 * A failure of the hook itself is never thrown to `main()`: it stays the one warning line.
 */
function runHostHook(event: string, harness: string | undefined): Promise<number> {
  return main(hostHookOptions(event, harness));
}

/** True when `hook <event> <host>` is served by the SDK path of `runHostHook`: an event a host
 *  has, a host the SDK has a codec for. Hermes, and Codex's `cwd-changed`, are not. */
function servedBySdk(event: string | undefined, harness: string | undefined): boolean {
  return event !== undefined && Object.hasOwn(HOST_EVENTS, event) && harness !== "hermes" && !(harness === "codex" && event === "cwd-changed");
}

/**
 * The `MainOptions` the entry passes to `main()` for the arguments after the bundle
 * (`hook <event> [claude-code|codex]`), or `null` for arguments the SDK path does not serve.
 * Kept apart from the start so the test kit's conformance suite can drive `main()` with the
 * handler replaced (agent-bun-runtime ADR 0013).
 */
export function hookOptions(argv: string[]): MainOptions | null {
  if (argv[0] !== "hook") return null;
  const rest = argv.slice(1);
  const harness = hookHost(rest);
  const event = rest[0];
  return servedBySdk(event, harness) ? hostHookOptions(event!, harness) : null;
}

function hostHookOptions(event: string, harness: string | undefined): MainOptions {
  const expected = HOST_EVENTS[event]!.name;
  return {
    codec: harness === "codex" ? codex : claudeCode,
    onFailure: "silent",
    maxInputBytes: HOOK_MAX_INPUT_BYTES,
    cwd: processCwd(),
    handler: async ({ invocation }) => {
      // The hook line names the event, the codec encodes for the payload's: they must agree
      // before anything is synced, or the answer could not be delivered afterwards.
      const got = invocation.event.nativeName;
      if (got !== expected) {
        throw new AgentRuntimeError("HOOK_INPUT_INVALID", "handler", `hook ${event} expects a ${expected} payload, got ${JSON.stringify(got)}`);
      }
      let out: HookOutput;
      try {
        out = await runHook(event, invocation.native.input, hookContext(harness));
      } catch (err) {
        out = setupFailed(err);
      }
      return hookEffects(out, event);
    },
  };
}

/** `skilletor hook <event> [claude-code|codex|hermes]`: run the hook on the host's stdin JSON,
 *  print its answer, always exit 0. The host is internal (the hooks files, spec §14.8; the Hermes
 *  plugin, spec §16.4); none, `claude-code` or any other value is Claude Code's behavior. Claude
 *  Code's and Codex's events go through the SDK codecs (`runHostHook`). Hermes, for which the SDK
 *  has no codec, `__sync-background`, which reads no payload, and an event no host has keep
 *  skilletor's own I/O: stdin read to its end, malformed input ignored, the answer as one JSON
 *  line. Never rejects: a throw in its own setup (`homedir()`, k164) is the one warning line. */
async function runHookCommand(args: string[]): Promise<number> {
  try {
    const event = args[0];
    const harness = hookHost(args);
    if (!event) return 0; // nothing to do, never disturb the session
    // Codex has no CwdChanged, and its codec no rules for one: that pair stays on the path below.
    if (servedBySdk(event, harness)) {
      return await runHostHook(event, harness);
    }
    let input: HookInput = {};
    try {
      const raw = await readStdin();
      if (raw.trim()) input = hookInputOf(JSON.parse(raw));
    } catch {
      // ignore malformed hook input
    }
    const out = await runHook(event, input, hookContext(harness));
    if (out.systemMessage || out.hookSpecificOutput) {
      process.stdout.write(JSON.stringify(out) + "\n");
    }
  } catch (err) {
    process.stdout.write(JSON.stringify(setupFailed(err)) + "\n");
  }
  return 0;
}

/** True when this module is the executed entry point. Compares real paths so a
 *  symlinked directory (e.g. macOS /var -> /private/var) does not fool it. */
function isEntryPoint(): boolean {
  const argv1 = process.argv[1];
  if (!argv1) return false;
  const self = fileURLToPath(import.meta.url);
  try {
    return realpathSync(argv1) === realpathSync(self);
  } catch {
    return argv1 === self;
  }
}

// Run only when executed as the entry point, not when imported by a test.
if (isEntryPoint()) {
  run(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      printText(process.stderr, `skilletor: ${err?.stack ?? err}`);
      process.exit(1);
    },
  );
}
