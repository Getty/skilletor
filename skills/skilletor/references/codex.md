# skilletor for Codex — targets, agents, rules, hook trust

## Which harnesses (`targets`)

Without `targets`, skilletor detects machine harnesses by files the harness itself creates
(never `~/.claude/` alone — skilletor's config lives there):

| Harness | Detected when any exists |
|---|---|
| `claude` | `~/.claude.json`, `~/.claude/settings.json`, `~/.claude/projects/` |
| `codex` | in `$CODEX_HOME` (default `~/.codex`): `config.toml`, `auth.json`, `sessions/`, `installation_id` |
| `hermes` | never by machine detection — a target only when the user `targets` names it |

- Machine set = user `targets` if set, else detected. It is the user-scope set and a machine
  allowlist, not an instruction to use every harness in every project. Empty → `sync`/`check`/
  `status` fail with a config error naming the markers; nothing is touched. Fix: set `targets`
  in `~/.claude/skilletor.json`.
- Project selection is local `skilletor.local.json` `targets`, then committed `skilletor.json`
  `targets`, then genuine project-local harness evidence, always intersected with the machine
  set. Explicit project targets settle a fresh checkout and can deliberately select both
  harnesses; an empty intersection installs nothing for the project and warns.
- Skilletor config, locks, state, generated ignores/pointers, current-lock outputs and generated
  `.local.*` files are not evidence. Neither are empty settings or settings containing only
  skilletor's generated plugin/marketplace declarations; genuine user-owned harness files are.
- Without explicit targets or evidence, one machine target bootstraps the project. With several,
  the project is left unchanged and one warning asks for project `targets`; user scope continues.
  A hook's invoking harness never changes this selection.
- Detection re-runs every sync for the machine fallback: a harness that disappears has its items
  removed. Pin user `targets` to prevent that. Config, lock and state stay under `.claude/` for
  every harness.

## Agents → Codex agent-role TOML

The agent Markdown is rendered with `harness` = `codex` and converted: `name` and
`description` from the frontmatter, the body becomes `developer_instructions`. An optional
`codex:` mapping passes through as top-level TOML keys and overrides those:

```yaml
---
name: reviewer
description: Reviews diffs for correctness.
model: sonnet            # Claude only
codex:
  model_reasoning_effort: high
  sandbox_mode: read-only
---
```

- Claude-only keys (`model`, `tools`, `allowed-tools`, `color`, …) are not carried over and
  not reported. Put Codex values under `codex:`.
- `codex:` values: strings, numbers, booleans, string arrays, one level of tables. Anything
  else is dropped with a warning. Codex validates the values and ignores the whole role on
  a bad one.
- The top-level `skills:` list stays on the Claude side: the Codex role file carries no
  skills, and the list is neither converted nor checked for the Codex copy.
- No `description` → not written for Codex, warning. Blank body → skipped for Codex.
- Project agents in `<repo>/.codex/agents/` load only in a project Codex trusts.

## Rules → rules file, hook, `AGENTS.md` pointer

All Codex rules of a scope go into one rules file, wholly skilletor's:
`$CODEX_HOME/skilletor-rules.md` (user) or `<repo>/.codex/skilletor-rules.md` (project),
one section per rule, sorted by name. A `paths:` frontmatter becomes a leading "Applies when
working with files matching: …" line. The file exists exactly while the scope has a Codex
rule; a section edited or deleted by hand is restored and reported as overwritten
(`.codex/skilletor-rules.md#rules/<name>`) — never held, whatever `keepLocalEdits` says.

- **Delivery:** the Codex `SessionStart` hook puts the user, then the project rules file at
  the start of the context on `startup` and `clear` — from disk, so also after a failed
  sync. Not on `resume` (the first copy is still in the history). `UserPromptSubmit` adds the
  project file only after a move into another checkout ("A session that moves"). Rules missing
  from your context → read the rules file named in `AGENTS.md`.
- **Pointer:** `$CODEX_HOME/AGENTS.md` / `<repo>/AGENTS.md` hold only a fixed block
  between `<!-- skilletor:begin -->` and `<!-- skilletor:end -->` pointing at the rules
  file; text outside it is never modified. It changes only when the scope's first Codex
  rule appears or its last goes.
- Pointer refused (warning, `AGENTS.md` untouched, `--force` does not help; the rules file
  and hook delivery still work): malformed markers (`begin` without `end`, `end` first,
  either twice), or `AGENTS.md` is a symlink (e.g. to `CLAUDE.md`), a directory or
  unreadable, or — with Claude also a target — a `CLAUDE.md` Claude reads is that same file
  (`CLAUDE.md`/`.claude/CLAUDE.md` in the project, `~/.claude/CLAUDE.md` for the user file).
- Pointer warnings: an `AGENTS.override.md` beside it (Codex reads that instead); a project
  `AGENTS.md` over Codex's `project_doc_max_bytes` (default 32768 — the pointer is cut).
- Git: `.codex/.gitignore` holds the fixed block `agents/**/.local.*`, `skilletor-rules.md`
  while `.codex` has managed agents or the rules file (unless `"gitignore": false`); only
  the pointer shows in the diff. Codex skills carry their own `.gitignore`, so `.agents`
  gets no block (an older one is removed). An older skilletor's rule
  sections in `AGENTS.md` are replaced by the pointer on the next sync (rules reported as
  updated, not overwritten).

## A session that moves

A Codex session moves only between turns: `/cd` starts a new session, whose `SessionStart`
syncs; an app-server turn with a new `cwd` has `UserPromptSubmit` bring that checkout's
project scope up to date first, and the turn waits for it (up to 30 s). A tool call's
`workdir`, a shell `cd` or a subagent (it works in its parent's directory) moves nothing.
After an app-server move the items are on disk, and that prompt's context begins with the
checkout's project rules, which replace those of the checkout the session came from; if their
text is cut (Codex shortens a long prompt context in the middle), read the
`.codex/skilletor-rules.md` it names. After a move into a place without Codex project rules
(a checkout, a plain directory, the home directory) the context begins with one line saying the
earlier project rules do not apply there — nothing if the checkout left had none; user rules
still apply. Codex lists a new skill only from the next session: until then read
`.agents/skills/<name>/SKILL.md` there.

## Hook trust

Codex runs plugin hooks only after the user trusts them in `/hooks`, and skips them
silently until then — no syncs, no rules. While Codex is a machine target and
`$CODEX_HOME/config.toml` has no trust entry for skilletor's `SessionStart` hook, `sync`
and `status` warn once per run; with `--json` that is the top-level `warnings` array
(absent when empty). A plugin update that changes the hook needs trusting again in
`/hooks` — skilletor cannot see that case.
