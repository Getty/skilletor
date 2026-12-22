# Codex

skilletor installs for Claude Code, the OpenAI Codex CLI, or both — from the same sources
and the same `skilletor.json`. Config, lock and state stay under `.claude/` for both
harnesses, even on a Codex-only machine.

## Which harnesses: detection and `targets`

Without user `targets`, skilletor detects the harnesses available on the machine from
files the harness itself creates (never `~/.claude/` alone — skilletor's own config lives
there). These are the user-scope targets and the allowlist for project targets, not a request
to install every harness into every project:

| Harness | In use when any of these exists |
|---|---|
| `claude` | `~/.claude.json`, `~/.claude/settings.json`, `~/.claude/projects/` |
| `codex` | in `$CODEX_HOME` (default `~/.codex`): `config.toml`, `auth.json`, `sessions/`, `installation_id` |

**Hermes Agent is never auto-detected as a machine target.** `hermes` is available only
when the `targets` of `~/.claude/skilletor.json` names it.

User `"targets"` – any of `"claude"`, `"codex"`, `"hermes"` – replaces machine detection,
so list every harness available for use, not just the one you add. To allow Hermes on a
machine with Claude Code and Codex:

```json
{ "targets": ["claude", "codex", "hermes"] }
```

The rules:

1. **Machine targets** = the user config's `targets` if set, else the detected set (Claude
   Code and Codex only). If that is empty, `sync`, `check` and `status` stop with a config
   error naming the markers, and nothing is touched — set `targets` in
   `~/.claude/skilletor.json`.
2. **User scope** installs for the machine targets.
3. **Project scope** first uses explicit project `targets` (`skilletor.local.json` before
   `skilletor.json`), intersected with the machine allowlist. A project cannot enable a
   machine-disallowed harness; an empty explicit intersection installs nothing and warns.
4. **Without project `targets`, the project decides:** its own Claude instructions, settings
   or items select Claude; own `.agents` skills or `.codex` files select Codex; genuine use
   of both selects both. Own `.hermes` files can select Hermes after its machine-level
   opt-in; `.agents` alone never selects Hermes. Global `targets: ["claude", "codex"]` alone
   therefore does not put Codex files into a Claude-only project.
5. **Skilletor's own files do not opt a project in.** Its configuration, lock/state, generated
   settings, `.local.*` items and installed-skill markers are excluded. Empty settings and
   empty leftover directories do not count either; a skill needs `SKILL.md` or a user-owned
   link. Generic `AGENTS.md` alone is not specific to Codex.
6. **No clear project evidence:** with one machine target, use that target. With several,
   leave the project scope untouched and warn to set project `targets`; user-scope work
   continues. This avoids guessing a target or deleting existing project files.

To make a fresh checkout unambiguous, add `"targets": ["claude"]` (or the desired subset)
to its existing `.claude/skilletor.json`; use `skilletor.local.json` for a machine-local
choice. This also makes an intentional multi-harness project explicit. The choice does not
change with the harness that invokes the next hook.

Detection runs on every sync, so a harness that disappears (say `~/.codex` is deleted) has
its items removed on the next sync — pin user `targets` if that is not what you want. A
project's definite selection likewise removes only skilletor-owned outputs of deselected
targets, leaving foreign files alone; ambiguous projects are preserved instead. What
`hermes` gets is in [Hermes Agent](hermes.md).

## Where items go

`<base>` is `~` for user scope and the project root for project scope.

| Type | Claude Code | Codex |
|---|---|---|
| skill | `<base>/.claude/skills/<name>/` | `<base>/.agents/skills/<name>/` |
| agent | `<base>/.claude/agents/.local.<name>.md` | user: `$CODEX_HOME/agents/.local.<name>.toml`; project: `<project>/.codex/agents/.local.<name>.toml` |
| rule | `<base>/.claude/rules/.local.<name>.md` | a section of `$CODEX_HOME/skilletor-rules.md` (user) or `<project>/.codex/skilletor-rules.md` (project), delivered by the `SessionStart` hook |

Every item is rendered once per target, with `harness` (`claude`, `codex` or `hermes`) in
the template context, so a source can branch on it. Gating a whole item works like any other
[empty render](configuration.md#switching-items-on-and-off-with-vars): a skill whose `SKILL.md.njk` is
wrapped in `{% if harness == "claude" %}` is installed for Claude Code and skipped for
Codex. Skills are copied as they are — Codex accepts Claude's SKILL.md format.

The lock stays one file per scope (`<base>/.claude/skilletor.lock.json`); Codex entries
are keyed `codex:skills/<name>`, `codex:agents/<name>`, `codex:rules/<name>`, and the sync
report and `status` list them under those keys. Codex items are active from the next Codex
session.

Codex reads project agents from `<project>/.codex/agents/` only in a project it
**trusts**; in an untrusted project it ignores `.codex/` with a warning.

## Agents: the `codex:` block

A Codex agent role is a TOML file. skilletor renders the agent's Markdown for `codex` and
converts it: `name` and `description` come from the frontmatter, the body becomes
`developer_instructions`. Codex-specific settings go under an optional `codex:` mapping,
passed through as top-level TOML keys (they override the three above):

```markdown
---
name: reviewer
description: Reviews diffs for correctness and style.
model: sonnet
tools: Read, Grep
codex:
  model_reasoning_effort: high
  sandbox_mode: read-only
---
You review code. …
```

becomes

```toml
name = "reviewer"
description = "Reviews diffs for correctness and style."
model_reasoning_effort = "high"
sandbox_mode = "read-only"
developer_instructions = '''
You review code. …
'''
```

- **Claude-only keys are not carried over** — `model`, `tools`, `allowed-tools`, `color`
  and any other key outside `codex:` — and nothing is reported for them. There is no
  faithful mapping (`model: sonnet` means nothing to Codex); put Codex values under `codex:`.
- `codex:` values may be strings, numbers, booleans, string arrays, or one level of tables
  of those. Anything else is dropped with a warning naming the key. skilletor does not
  check the values against Codex's schema — Codex ignores the whole role on a bad value.
- **`skills:` stays on the Claude side.** The Codex role file carries no skills, so the
  top-level `skills:` list is not converted and not checked for the Codex copy.
- An agent without a `description` is not written for Codex (warning) — Codex rejects
  such a role. An agent whose body is empty is skipped for Codex.

## Rules: the rules file, the hook and a pointer in `AGENTS.md`

Codex has no rules directory, and `AGENTS.md` is usually committed, cannot be partly
ignored and is cut at `project_doc_max_bytes` — so no rule text goes there. skilletor
writes all of a scope's Codex rules into one **rules file**, and its `SessionStart` hook
hands that file to Codex:

| Scope | Rules file | Pointer block in |
|---|---|---|
| user | `$CODEX_HOME/skilletor-rules.md` | `$CODEX_HOME/AGENTS.md` |
| project | `<project>/.codex/skilletor-rules.md` | `<project>/AGENTS.md` |

```markdown
<!-- skilletor:rules scope=project -->
<!-- managed by skilletor — edits are overwritten; change the rule in its source -->

<!-- skilletor:rule k8s source=shared -->
Applies when working with files matching: `k8s/**`, `*.yaml`.

Use kubectl carefully.
```

- One section per rule, sorted by name. The body is the rule rendered for `codex` without
  its frontmatter; a `paths:` list (Codex cannot load a rule conditionally) becomes the
  leading "Applies when working with files matching" line.
- **The file is wholly skilletor's.** It exists exactly while the scope has a Codex rule and
  is deleted with the last one. A section edited or deleted by hand is restored on the next
  sync and reported as an overwritten local change (`.codex/skilletor-rules.md#rules/k8s`).
  Change the rule in its source.
- **Delivery.** On `startup` and `clear` the hook puts the user rules file, then the project
  one, at the start of the session's context — read from disk, so a failed or timed-out
  sync still delivers the last good rules. On `resume` it adds nothing: the resumed history
  already holds the first copy, and a second would duplicate it. `UserPromptSubmit` adds rules
  only when the session moved into another checkout since its last turn: that checkout's
  project rules file comes first in the prompt's context, once per move, followed by a line
  saying that these rules replace those of the checkout the session came from. Codex cuts a
  long prompt context (about 2,500 tokens) in the middle, so that line also names the file to
  read. Where a move ends in a place without Codex project rules — a checkout, a plain
  directory, your home directory — the context begins with one line instead, saying that the
  project rules of the checkout it left do not apply there; there is no line if that checkout
  had none or is gone from disk.
- **The pointer.** `AGENTS.md` gets only a fixed block telling Codex to read the rules file
  when the hook's message is gone (after compaction, say). Its text never changes, so it
  appears in a diff only when a scope gains its first Codex rule or loses its last one:

  ```markdown
  <!-- skilletor:begin -->
  <!-- managed by skilletor — edits inside are overwritten -->
  Additional rules for this project are managed by skilletor. They are normally provided at
  session start as a developer message beginning with `<!-- skilletor:rules`. If that message
  is not in your context (for example after context compaction), read
  `.codex/skilletor-rules.md` before you start a task, and follow it.
  <!-- skilletor:end -->
  ```

  The user block says "for all projects" and names the user rules file by absolute path.
  Everything outside the markers is yours and never modified. A missing `AGENTS.md` is
  created with just the block; an existing one gets it appended. When the rules file goes,
  the block goes; a file left empty is deleted.
- **Refusals** skip only the pointer — the rules file and the hook delivery are unaffected.
  skilletor warns and leaves `AGENTS.md` alone; `--force` does not override:
  - the markers are malformed: `begin` without `end`, `end` before `begin`, either twice;
  - `AGENTS.md` is a symlink (commonly `AGENTS.md` → `CLAUDE.md`: writing through it would
    send Claude Code to the Codex rules), a directory, or unreadable;
  - Claude Code is a target too and a `CLAUDE.md` it reads is the same file as that
    `AGENTS.md` (`CLAUDE.md` or `.claude/CLAUDE.md` in a project, `~/.claude/CLAUDE.md` for
    `$CODEX_HOME/AGENTS.md`; linked or hard-linked).
- **Warnings:** an `AGENTS.override.md` next to the file (Codex reads the override
  instead, so the pointer is not seen); a project `AGENTS.md` larger than Codex's
  `project_doc_max_bytes` (default 32768, read from `$CODEX_HOME/config.toml`) — Codex cuts
  project instructions from the end, where the pointer sits.
- **Git:** with `"gitignore": true` (the default) the project rules file is listed in the
  managed `.codex/.gitignore` block, so rule text stays out of commits; only the small
  pointer block shows up in the diff of `AGENTS.md`.
- **Coming from an older skilletor:** rules that used to sit as sections of the block in
  `AGENTS.md` move to the rules file on the next sync, and the block is replaced by the
  pointer. The report lists the rules as updated, not as overwritten local changes.

## The plugin under Codex

The repository ships a Codex plugin manifest (`.codex-plugin/plugin.json`) next to the
Claude one; both ship the bundled skill. The Codex manifest points at its own
`hooks/codex-hooks.json` — the same hooks as `hooks/hooks.json`, run with the host `codex`
through the starter (`commandWindows` runs `bootstrap\getty-bun.ps1` on Windows),
plus the rules delivery; `CwdChanged` is not among them, Codex has no such event, nor is
`PostToolUse`: a Codex shell `cd` moves no session. A Codex
session moves only between turns (an app-server turn with a new `cwd`; `/cd` starts a new
session, which syncs at its start), so `UserPromptSubmit` syncs a checkout the session moved
into before the turn goes on; Codex gives it 30 s, as `SessionStart`. A skill that sync writes
is on disk at once but listed by Codex only from the next session; the checkout's rules reach
the model with that same prompt.

- **Trust the hooks.** Codex runs a plugin's hooks only after you trust them — open
  `/hooks` in Codex and trust skilletor's `SessionStart` and `UserPromptSubmit` hooks.
  Until then Codex skips them without a word: no syncs, no rules. While Codex is a target
  and `$CODEX_HOME/config.toml` holds no trust entry for skilletor's `SessionStart` hook,
  `sync` and `status` warn once per run — in `--json` output as a top-level `warnings`
  array (`{ "scopes": […], "warnings": ["Codex has not trusted …"] }`, absent when empty;
  the per-scope `warnings` of `sync` are unchanged). An update that changes the hook file
  makes Codex mark the hook as modified; trust it again in `/hooks`. skilletor does not
  detect that case — the entry is still there.
- **Codex does not add a plugin's `bin/` to `PATH`.** A separately installed `skilletor`
  can still be available there; use that CLI when present. Otherwise the bundled skill locates the current plugin's launcher
  by absolute path: `$CODEX_HOME/plugins/cache/<marketplace>/skilletor/<version>/bin/skilletor`
  (it runs the getty-bun starter beside it, [The runtime](how-it-works.md#the-runtime)). In your own shell,
  [`install.sh`](install.md#from-the-command-line) puts a `skilletor` on `PATH`;
  or put that file or a clone of this repository there yourself, by a symlink
  (`ln -s ~/src/skilletor/bin/skilletor ~/.local/bin/skilletor`) or an alias
  (`alias skilletor=~/src/skilletor/bin/skilletor`) — `dist/` is committed, no `bun install`
  needed; the launcher follows its own symlinks to find it.
- Codex sets no `CLAUDE_PROJECT_DIR`, and the hook ignores one that Codex inherited from a
  Claude Code shell it was started from; it takes the git top level of the session's
  working directory as the project root, so a session started in a subdirectory still
  finds `<repo>/.claude/skilletor.json`.
