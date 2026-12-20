---
name: skilletor
description: "skilletor CLI — installs skills, agents and rules from remote sources for Claude Code, Codex and Hermes Agent. Use when adding a source, installing/uninstalling a skill/agent/rule or a name pattern (`*@source`, `perl-*@source`), writing or installing a bundle (`bundles/<name>.yaml`, `bundle:name@source`, `install.bundles`), switching an item on/off per project via vars, editing a skilletor.json or its `targets`, shipping a rendered skill inside a plugin repo (`\"into\": \"plugin\"`), running sync/check/status/diff/discard/detach, a `held (local edits)` report (a skill Hermes edited in place), a hook printing a `getty-bun: ` or `agent-bun-runtime: ` line, failing or hanging on its first start (Bun runtime, `~/.getty`), a worktree or other checkout missing its installed skills, agents or rules (agent spawn denied for unknown skills), asking 'where does this skill come from' or 'why did this file change', or before editing a file skilletor manages (also skilletor-rules.md, the skilletor block in AGENTS.md)."
---

# skilletor — remote skills, agents and rules for Claude Code, Codex and Hermes Agent

## Running the CLI

- **Claude Code:** the plugin's `bin/` is on the Bash tool's `PATH`; `install.sh`'s
  `skilletor` also works.
- **Codex:** no `PATH` entry: `skilletor` on `PATH`, else `<plugin root>/bin/skilletor`, two
  directories above this SKILL.md (`…/<version>/skills/skilletor/SKILL.md` → `…/<version>/bin/skilletor`);
  `<version>` from that listed path, never from memory. Codex runs skilletor's hooks only once
  trusted in `/hooks`, again after an update changes them; until then `sync` by hand.
- **Runtime:** Bun, pinned in the plugin's getty-bun starters (`bootstrap/getty-bun.*`),
  installed under `~/.getty` on first use — no Node; a slow first hook after an install or
  update is that download. A `getty-bun: ` line (the starter's, exit 1),
  `agent-bun-runtime: HOOK_INPUT_INVALID` (the hook did not run), platforms and their limits,
  the CLI on native Windows: [references/runtime.md](references/runtime.md).
- **Hermes Agent:** `hermes skilletor <command>` runs the CLI the plugin uses; setup:
  [references/hermes.md](references/hermes.md).

## Do not hand-edit a managed file — change it in the source

Files skilletor owns are **build artifacts**: every `sync` re-renders them from the source
and overwrites local edits (the report names each) unless held (below). Edit the item **in
its source**, commit, push, then `sync` — a source pinned to a tag or commit needs its `ref`
set to the new one first. Sources are git URLs (GitHub: `https://` with a `ref`; else the
real remote). Testing unpushed work through a `local` source in `skilletor.local.json`:
[references/sources.md](references/sources.md) § Testing unpublished work.

| Type (under `~` or the project root) | Claude Code | Codex (`$CODEX_HOME` defaults to `~/.codex`) |
|---|---|---|
| skill | `.claude/skills/<name>/` | `.agents/skills/<name>/` |
| agent | `.claude/agents/.local.<name>.md` | `.codex/agents/.local.<name>.toml` (user: `$CODEX_HOME/agents/`) |
| rule | `.claude/rules/.local.<name>.md` | a section of `.codex/skilletor-rules.md` (user: `$CODEX_HOME/skilletor-rules.md`) |

Hermes Agent gets **skills only**: `<Hermes home>/skills/<name>/` (user), `.hermes/skills/<name>/`
(project; none while `codex` is a target there) — [references/hermes.md](references/hermes.md).

A file is managed when its path is in `<scope>/.claude/skilletor.lock.json` (Codex keys
`codex:skills/<name>` etc., Hermes `hermes:skills/<name>`, plugin `plugin:skills/<name>`) —
check the lock before editing; files not in it are yours. In `AGENTS.md` only the block
between `<!-- skilletor:begin -->` and `<!-- skilletor:end -->` is managed; in a `.gitignore`
and the project's `.worktreeinclude` only the one between `# >>> skilletor >>>` and
`# <<< skilletor <<<`.

**`held (local edits)`**: on a target `keepLocalEdits` names, an item an owned file of which
was modified or deleted in place is kept as it is — no update, no removal (an added file holds
nothing). Tell the user and run `discard`/`detach` only on their choice; never revert or merge
the edits yourself. `skilletor diff <name>` shows them, `skilletor discard <name>` puts the
source's version over them, `skilletor detach <name>` makes the copy theirs without updates,
doing nothing keeps it held. A conflict blocks the item; `sync --force` overwrites conflicts
and held (not detached) items' edited files and can **delete** the user's own files: read
[references/sync.md](references/sync.md) before forcing, and when a report shows a conflict, a
held, detached or partial item, an overlap or `git rm --cached` warning, or a due `check`.

## Commands

```bash
skilletor add [name] <spec> [--project]   # add a source (resolves shorthand, trusts it), then sync
skilletor add [name] <spec> --path <dir> [--path <dir>]...   # offer only the skills beneath those dirs
skilletor source list [--json] | source remove <name> [--project] [--force]   # --force: even with installed items
skilletor available [source] [--json]     # catalog of trusted sources: type, name, description, installed?
skilletor install <item>... [--project]   # name@source (type:name@source if ambiguous), bundle:name@source
skilletor install 'rule:*@shared' 'skill:perl-*@shared'   # wildcard/pattern: type prefix required, quote it
skilletor uninstall <item>... [--project] # [type:]name@source (no type: every list); wildcards, bundle: as written
skilletor sync | check | status           # --scope user|project|all, --json, --project-dir <dir>
skilletor sync --force                    # overwrite conflicts with the render, and held items' edited or deleted files
skilletor diff [type:]<name> [--scope …]  # item with local edits: render (a/) against disk (b/); none: no output
skilletor discard [type:]<name> [--scope …] [--target claude|codex|hermes]  # held/detached copies: render over them
skilletor detach [type:]<name> [--scope …] [--target …]   # installed copies become the user's: files stay, no updates
skilletor trust <source>                  # confirm a project-declared source (shows the backend it trusts)
```

`add`, `install`, `uninstall`, `source remove` edit one `skilletor.json`, then sync; a config
error there → exit 2, the edit stays saved. `uninstall`/`source remove` of something config
does not declare → exit 1, config untouched even with `--force`. `check` writes nothing;
exit 1 = a sync is due. Usage error (an option the command does not take, `--json=1`, no or
empty `--scope`/`--target`/`--project-dir`/`--path`, an extra argument) → exit 2, nothing runs.
A config that fails to load → exit 2 for every command, on stderr (`--json`: JSON, `error`
field). A checkout missing its items: [references/sync.md](references/sync.md) § A move into another checkout.

## Sources

Layouts: `skills/<name>/`, `agents/<name>.md`, `rules/<name>.md`, Claude plugin repos
(`add obra/superpowers`), a repo's own `.claude/` items (`add Getty/karr`); skills elsewhere:
`add <spec> --path <dir>` (repeatable). `add` never replaces a source: pin one by setting `ref`
in its entry by hand. Link forms, default name, exit 1, fields, trust: [references/sources.md](references/sources.md).

## Config

The declaring file sets the scope: `~/.claude/skilletor.json` (user, installs under `~`),
`<project>/.claude/skilletor.json` (project, committed), `<project>/.claude/skilletor.local.json`
(machine-local, not committed; installs like project).

```json
{
  "sources": {
    "shared": { "git": "https://github.com/Getty/skills", "ref": "main" },
    "team":   { "url": "https://skills.example.com/skills.tar.gz" }
  },
  "install": { "skills": ["perl-moo@shared"], "agents": ["karr@shared"],
               "rules": ["commit-style@team"], "bundles": ["perl@shared"] },
  "vars": { "kubernetes": true }, "gitignore": true, "checkInterval": 1800
}
```

- Only `skill`, `agent`, `rule` are installable — never hooks, settings or MCP configs.
- `{ "skill": "name@source", "into": "plugin" }` ships a skill in this plugin repo:
  [references/sync.md](references/sync.md).
- `ref` (git): a branch, tag or commit — omit it, never `""`, for HEAD; `url`: `https://` only.
- `gitignore` (default true: commit `skilletor.json` and each `.gitignore` the report names),
  `checkInterval` (user file only), `claudeSettings` (a project sync with Claude a target adds
  the plugin to the committed `.claude/settings.json`: commit it): [references/sync.md](references/sync.md).
- `keepLocalEdits` (any file; project: local > project > user): a list of `claude`, `codex`,
  `hermes`, or `true`/`false`; default `["hermes"]` (Hermes' agent patches its own skills).
- `targets` (any of `claude`, `codex`, `hermes`): user file = machine allowlist and user-scope
  set; a project's come from local `targets` > committed `targets` > local harness evidence,
  inside that allowlist; several and none chosen leave that project scope untouched. Detection,
  evidence, fresh checkouts: [references/codex.md](references/codex.md) § Which harnesses.

### Wildcards and name patterns — `*@source`, `perl-*@source`

`"rules": ["*@shared"]` (or `"rule:*@shared"`) declares every rule the source offers; `*`
matches anywhere in the name (`"skills": ["perl-*@shared"]`, `"rule:*-style@shared"`),
re-expanded on every sync. A pattern matching nothing warns; a bare `*` stays silent. An item
installed by a wildcard or bundle can't be uninstalled by name: uninstall `type:*@source` /
`bundle:name@source`, or gate the item via vars (empty render → skipped).

## Bundles — `install.bundles`

A source's `bundles/<name>.yaml` names a set of items; a config declares it once. A bundle
naming another source's items: `install bundle:` offers to add it; **`sync` and hooks never
add sources** — they warn and skip those items. Put an agent and the skills its `skills:`
list names in one bundle (a user agent never sees project skills). Vars order, other
sources, errors: [references/bundles.md](references/bundles.md) — read before writing one.

## Templates

A source file ending in `.njk` is rendered with Nunjucks (installed with `.njk` stripped);
every other file is copied byte for byte. A `.njk` main file rendering empty switches the item
off in that scope and target. A `{% if %}` in frontmatter opens with `{%-`, or its blank line
silently truncates a `skills:` list. Before writing or debugging a template read
[references/templates.md](references/templates.md) (context, undefined `vars.*`, `f` beside `f.njk`).

## Trust

`skilletor add` (or your own user config or `skilletor.local.json`) trusts a source. A
backend only a cloned repo's committed `skilletor.json` brings is neither fetched nor rendered
until `skilletor trust <name>`. Trust means code execution, the same level as installing a
plugin. What exactly is trusted, and what lapses it: [references/sources.md](references/sources.md) § Trust.
