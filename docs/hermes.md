# Hermes Agent

skilletor also installs for NousResearch [Hermes Agent](https://github.com/NousResearch/hermes-agent)
(`hermes`): **skills**, in both scopes, from the same sources and the same `skilletor.json`.
The Hermes support is tested on Linux and, with Hermes v1.0.7 on the command line, on Windows 11
(not in Hermes Desktop, and not on macOS).

**Hermes is opt-in.** It is never auto-detected on the machine; name it in the `targets`
of `~/.claude/skilletor.json`, together with every other harness you use, since user
`targets` replaces machine detection ([Codex: detection and `targets`](codex.md#which-harnesses-detection-and-targets)):

```json
{ "targets": ["claude", "hermes"] }
```

A project's `targets` can select Hermes only from that machine allowlist. Without explicit
project targets, its own harness files (or the sole-machine-target fallback) decide; opting
Hermes in globally does not by itself enable it in every project. Until the machine opts in,
the [plugin](#the-plugin-under-hermes) adds one line at each Hermes session start saying
what to set. Remove `hermes` from user `targets` again, and the next sync removes the
skills it installed for Hermes.

| Type | Hermes |
|---|---|
| skill, user scope | `<Hermes home>/skills/<name>/` |
| skill, project scope | `<project>/.hermes/skills/<name>/` — not while `codex` is a target of that project, see below |
| agent | not installed: Hermes has no agent files (`delegate_task` takes a goal, not a role file) |
| rule | not installed: Hermes has no rules directory (see [what is missing](#what-is-missing)) |

Lock keys are `hermes:skills/<name>`; `harness` is `hermes` in the template context; Hermes
reads Claude's `SKILL.md` format as it is. Each installed skill carries its own `.gitignore`
like everywhere else, and skilletor never writes a `.gitignore` of a Hermes directory. A
skill is on disk — and reachable by `skill_view` — as soon as the sync ran, and in the
skill index of the system prompt from the next Hermes session.

What an active harness gets no copy of is said once per `skilletor sync`, as a note:

```
skilletor: note: 2 agent(s) and 1 rule(s) not installed for Hermes (Hermes has no agent files and no rules directory)
```

**Project skills need the project trusted.** Hermes loads `<project>/.hermes/skills` and
`<project>/.agents/skills` only from a project root listed in `skills.trusted_project_dirs`
— run `hermes skills trust` in the project once. skilletor does not touch that list.

**With Codex in the same project, Hermes reads the Codex copy.** Hermes reads
`<project>/.agents/skills` too, where the Codex copy of a project skill lives, and refuses
to load a name it finds in both directories. So while `codex` is an active target of a
project, skilletor installs no second copy under `.hermes/skills` there (and removes one it
installed before); the note says so. That copy is rendered with `harness == "codex"`.

## Skills Hermes changes

Hermes' agent and curator patch the skills they use. skilletor leaves such a skill as it is –
**held**: no update, no removal, its lock entry unchanged – and says so in every sync report,
in `status`, and once in the session's context (again when its source moves), with
`hermes curator ledger --skill <name>` for who changed it and when. A skill the curator archived
(moved to `skills/.archive/`) is held as `missing`, not installed anew. A file Hermes only adds
to a skill (`skill_manage write_file`) holds nothing: `status` shows it, the skill still
updates, no sync deletes it. `skilletor diff <name>` shows the edits against the current
render. Then you decide: `skilletor discard <name>` pulls the source's state over the held
copy (reinstalls a missing skill; files the render lacks stay), `skilletor detach <name>`
makes the copy your own – Hermes serves its version, skilletor no longer updates it – and
doing nothing keeps it held, without updates. The session's context leaves that choice to you;
the model is asked not to make it. Hermes' own `.usage.json` and ledger files live
beside the skills, not in them, and are no edits. This is
`keepLocalEdits`' default `["hermes"]`
([Local edits](configuration.md#local-edits-keeplocaledits),
[Edited in place](usage.md#edited-in-place-held-not-overwritten)).

## The Hermes home

User-scope skills go to one Hermes home. Which one:

1. `$HERMES_HOME`, when the run has it — the plugin passes the session's;
2. else the home the last sync ran under (skilletor remembers it in
   `~/.claude/skilletor/hermes-home.json` when it is not the default);
3. else the default Hermes itself uses: `~/.hermes`; on native Windows
   `%LOCALAPPDATA%\hermes`, as in Hermes.

So a Hermes started with a home of its own (a service unit, a development home) is served
by every later sync, also by the one a Claude Code or Codex session start runs: you need
the plugin below only where Hermes is the one harness that runs. A sync under **another**
home moves the skills: it deletes what skilletor installed in the old home – but a skill with
local edits or a detached one, which stays there as it is – and installs in the new one, and
warns once. Until that sync, `discard` and `detach` leave the Hermes copies alone (exit 1). One home at a time — two Hermes profiles that both enable
the plugin move the user-scope skills back and forth; enable it in one.

## The plugin under Hermes

`hermes/skilletor/` in this repository is a native Hermes plugin. It runs the same two
hooks as under Claude Code — a sync when a session starts, the throttled check on each
later turn — and gives the report to the model with the turn (Hermes appends it to the
user message). Hermes has no `CwdChanged`; a terminal `cd` does not move the session, but
`/worktree new` and a gateway's re-anchor do, between turns, and the next turn syncs the
checkout the session moved into before the model is called. A new worktree is a project Hermes
does not trust yet, so when skills landed there the report names `hermes skills trust <dir>` as
possibly needed. Install it with Hermes:

```bash
hermes plugins install Getty/skilletor/hermes/skilletor --enable
```

Hermes clones only that directory of this repository into `$HERMES_HOME/plugins/skilletor`
and enables it (without `--enable` it asks, or — not on a terminal — leaves it disabled:
`hermes plugins enable skilletor`). `hermes plugins update skilletor` fetches it again
(`hermes plugins check-updates` calls such a one-directory install "drift" and cannot tell),
`hermes plugins remove skilletor` takes it out. It is a custom source to Hermes, not a
catalog entry, so Hermes says "custom (unreviewed) source"; its install-time scan passes it.

**The plugin needs the CLI**, which it does not bring: `$SKILLETOR_BIN`, else the getty-bun
starter of a skilletor checkout it is linked into (`sh`, on Windows `powershell.exe -File`),
else `skilletor` on `PATH`; without one it does nothing. Once per Hermes process its first
hook starts the starter's `ensure` in the background (up to 600 seconds), so the first start can
install Bun while each hook keeps its own short limit; until that is done, session starts and
prompts deliver nothing, and after a failure the next session start tries again ([The runtime](how-it-works.md#the-runtime)).
[`install.sh`](install.md#from-the-command-line) places a `skilletor` command in `~/.local/bin`. Hermes reads `$HERMES_HOME/.env` into
its environment, so name the CLI there once:

```bash
curl -fsSL https://raw.githubusercontent.com/Getty/skilletor/main/install.sh | sh
echo "SKILLETOR_BIN=$HOME/.local/bin/skilletor" >> "${HERMES_HOME:-$HOME/.hermes}/.env"
```

— or leave `.env` alone when `~/.local/bin` is on the `PATH` Hermes starts with. Your own
clone works the same way: `SKILLETOR_BIN=$HOME/src/skilletor/bin/skilletor`, or a symlink
(`ln -s ~/src/skilletor/bin/skilletor ~/.local/bin/skilletor`).

Run `install.sh` again (or `git pull` your clone) to update the CLI; the plugin and the CLI
are updated separately.

Or install it by hand, as a link into that clone — then the plugin runs the clone's
`bin/skilletor` itself and a `git pull` updates both:

```bash
ln -s ~/src/skilletor/hermes/skilletor "${HERMES_HOME:-$HOME/.hermes}/plugins/skilletor"
```

and enable it in `$HERMES_HOME/config.yaml` (plugins are opt-in; do not copy a second
`plugins:` key into a file that has one):

```yaml
plugins:
  enabled:
    - skilletor
```

`hermes plugins list` shows it; `hermes skilletor status` (any CLI command after
`hermes skilletor`) runs the CLI with that Hermes' home as `HERMES_HOME`.

The plugin never holds a session up for long and never fails one: it gives the sync at a
session start 20 s and each turn's hook 25 s (room for a move's sync; otherwise the hook
returns at once), and without a CLI, on an error or at the limit the turn simply runs
without a message. A delegated subagent triggers nothing.

## What is missing

- **Rules.** Not delivered to Hermes yet. In a project where `codex` is a target too,
  Hermes reads the pointer skilletor puts into `AGENTS.md` for Codex and finds
  `.codex/skilletor-rules.md` through it — unless a `.hermes.md` shadows `AGENTS.md`.
- **Agents.** No counterpart in Hermes.
- **Several Hermes homes side by side** (see [the Hermes home](#the-hermes-home)).
- **No look at Hermes' other skills.** If a bundled or hub skill of that Hermes home
  already has the name (in `skills/<category>/<name>/`), Hermes calls the name ambiguous:
  the other skill stays reachable as `<category>/<name>`, the one skilletor installed does
  not load. Rename or remove one. The [`path` example](configuration.md#skills-elsewhere-path) source,
  `NousResearch/hermes-agent`, is exactly that case: its skills are the ones Hermes already
  ships, so it is a source for Claude Code and Codex — on a machine whose `targets` names
  `hermes`, its skills land next to Hermes' own copies and none of them loads.
- No entry in Hermes' plugin catalog, and the plugin bundles neither the CLI nor the
  `skilletor` skill — install that like any other skill.
