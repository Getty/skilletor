# Sync, check, conflicts and git

## Conflicts and `--force`

A path an item needs that the lock does not own is a conflict. It blocks the whole item:
nothing of it is written or removed, an installed copy stays as it was; other items sync.
The report line names the path and what resolves it:

| Report line | What `skilletor sync --force` does |
|---|---|
| `already exists (use --force to overwrite it with the render)` | overwrites the file with the render (a file not in the lock) |
| `already exists (use --force to replace it)` | a linked skill directory or item file: replaces the link itself, never its target — nothing is written or deleted through it. The user's own `agents/<name>.md` / `rules/<name>.md` (Codex: `agents/<name>.toml`): **deletes** it, as an agent or rule still claims its plain name |
| `is not a file (move or remove it yourself; --force leaves it)` | nothing: a directory where the item has a file stays a conflict even with `--force` — move or remove it yourself |

Fixed by hand? `skilletor sync` installs the item now.

## Held: local edits — `keepLocalEdits`

On a target `keepLocalEdits` names (default `["hermes"]`), an installed item is **held** when
a file of its lock entry was modified (bytes; not the executable bit) or deleted; every file
gone (a skill directory Hermes' curator archived to `skills/.archive/`) makes it `missing`,
held all the same. Nothing of it is written or deleted and its lock entry stays: no update
when the source moves, no reinstall, no removal when no longer declared or rendering empty.
Edits that equal the new render are none — the item updates. Never held: plugin items
(`plugin:`), Codex rule sections. A partial entry (§ Partial syncs) is held only when a file
of it has other bytes than the lock; a file missing there holds nothing. Targets not named
overwrite and report `overwritten` as before.

- **Added files hold nothing.** A file the lock does not know in a skill's directory (`.venv`,
  `venv`, `env`, `.env`, `node_modules`, `__pycache__`, `.pytest_cache`, `.mypy_cache`,
  `.ruff_cache`, `.git` aside; `.DS_Store`, `Thumbs.db`, `desktop.ini` in any spelling are never
  edits) is shown as `added`: the item updates beside it and no sync,
  `--force` included, deletes it. One at a path the new render has is taken into the lock
  (`adopted`) when its bytes are the render's, else it is a conflict (above).
- **An edit landing while the sync writes** the item holds it there: no further file of it is
  written, the lock owns what landed under a partial entry, and the next sync holds it again
  until the user decides.

```
held (local edits): hermes:skills/greet — .hermes/skills/greet/SKILL.md modified, .hermes/skills/greet/notes.md added; the source changed too — not updated until you decide: skilletor diff greet shows the edits; to discard them: skilletor discard greet --target hermes --scope user (files the render lacks stay); to keep them as your own copy, without updates: skilletor detach greet --target hermes --scope user
```

Instead of `the source changed too — not updated`: `the source is unchanged — kept`;
` (files the render lacks stay)` only when an `added` path is listed. A removal: `<key> — <paths>;
no longer declared` (or `renders empty now`) `— not removed until you decide; to remove it with
its edits: skilletor discard …; to keep it as your own copy: skilletor detach …`. A missing item:
`<key> — missing (<path> deleted, …); the source is unchanged — not reinstalled until you
decide; to reinstall it: skilletor discard …; to keep it gone, without updates: skilletor detach
…`. `--json`: `held: [{key, type, name, source, target, paths: [{path, change}], sourceMoved,
removal?, missing?, announce?}]` (`removal`: `undeclared` | `renders-empty`; `missing`: `true`);
a held item is also in `unchanged`.

- `status`: `✓ hermes:skills/greet @mine (held (local edits): <path> modified, …)` — `(held
  (local edits): missing (<path> deleted, …))` when every file is gone — an orphan `(in lock,
  not declared; held (local edits): …)`; an item with added files only
  `✓ hermes:skills/bar @mine (local edits, not held: .hermes/skills/bar/notes.md added)`.
  `--json` per scope: `held: [{key, paths}]`, `extraFiles: [{key, paths}]` (`paths`: strings).
- Hooks (Claude Code, Codex, Hermes) put a hold into the model's context once — first seen,
  again when its source moves or it stops being declared — with both commands for that copy
  (`If the user chooses: skilletor discard <name> --target <t> --scope <s> …; skilletor detach
  …`), asking the model to tell the user and run either only on the user's choice; a Hermes
  skill adds `hermes curator ledger --skill <name>` (who edited it, when). Hooks never discard
  or detach anything themselves.
- `skilletor diff [type:]<name> [--scope user|project|all]`: per copy with local edits (held —
  a copy a sync's write raced included — or with added files only) a unified diff, the render
  (`a/`) against the disk (`b/`), under `# <key> (<scope> scope): …` — every path that differs.
  A file whose line ends are all CRLF on disk, LF in the render (Hermes on Windows writes CRLF
  when it patches a skill) is compared with equal line ends: one comment line says so
  (`# SKILL.md: line ends are CRLF on disk, LF in the render`), the hunks show only the real
  edit. Mixed line ends show as `\r`.
  No local edits: no output, exit 0; held without a render (undeclared, empty): a stderr
  warning, exit 0; a name no scope declares or installs, or a type other than `skill`, `agent`,
  `rule`: exit 2. Writes nothing; waits for the sync lock like a sync.
- The user decides, per item; doing nothing keeps it held, without updates. Keep the edits and
  the updates: carry the edits into the source, push, `sync` — an edit equal to the render is no
  edit, so the item updates. Otherwise `discard` or `detach` (below). `sync --force` discards
  held copies' edits too, but **overwrites every other conflict** with them; it leaves a
  detached copy alone.

## Discard or detach — the user's choice

Run either only when the user chose it. Both take `[type:]<name>` (`skill:`, `agent:`, `rule:`
when names clash), `--scope user|project|all`, `--target claude|codex|hermes` (one copy — the
held line names that form) and `--project-dir`; both wait for the sync lock and print one line
per copy, `<key> (<scope> scope): <outcome>`. A name no scope declares or installs, an unknown
type or `--target`: exit 2.

`skilletor discard <name>`: each copy a sync holds for its local edits (edited, missing, no
longer declared, rendering empty, partial with an edited file) and each detached copy
gets what `sync --force` would make of it — only those copies; no other item, copy or conflict
is touched. The hold ends, unless the line says `not discarded`.

| Outcome line | When |
|---|---|
| `local edits discarded, the render written over them (…)` | edited copy |
| `reinstalled (…)` | missing copy (an archived `skills/.archive/` copy stays where it is) |
| `removed with its local edits (no longer declared)` / `(renders empty now)` | held copy the sync would have removed |
| `back under skilletor, the render written over your copy (…)` | detached copy, still declared, rendering |
| `back under skilletor; it renders empty now, so nothing was written and your files stay` | detached copy, declared but rendering empty: the lock keeps a skip entry, the files stay byte for byte |
| `nothing to discard` | no local edits (also on a target `keepLocalEdits` does not name: a sync overwrites them anyway); the whole output when no copy is left to name |
| `not discarded: no render to put over it (see the warning)` | its source cannot be read or rendered now — exit 1 |
| `not discarded: the Hermes home changed since the last sync (run skilletor sync first)` | exit 1 |
| `not discarded, nothing written: <path> is not a file (move or remove it yourself, then run it again)` | a directory where the item has a file; the copy stays held (or detached) — exit 1 |

Files the render lacks stay and are named (`; files the render lacks stay: <paths>`), except
on a copy that renders empty, whose files all stay.

`skilletor detach <name>`: every installed copy (one per target; `--target` narrows it) keeps
its files as they are; its lock entry becomes `{source, version, files: {}, detached: true}`
(`via` kept). The config is not touched, no source is read; other targets' copies keep
updating. From then on every sync (`--force` included), hook and `check` passes it by
silently; `status` shows `- <key> @<source> (detached: your own copy, without updates)`
(`--json`: `installed: false, detached: true`). Detached before an edit, a copy keeps that edit
on any target, also one `keepLocalEdits` does not name.

| Outcome line | When |
|---|---|
| `detached — your own copy now, without updates; skilletor discard <name> --target <t> --scope <s> takes it back` | installed copy |
| `detached — no longer declared, so the lock lets go of it; its files stay` | copy no longer declared (a held one): its lock entry goes |
| `already detached` | |
| `not installed, nothing to detach` | declared, not installed here |
| `not detached: a Codex rule is a section of the rules file skilletor assembles` / `…: a plugin skill is a file of the repository` | refused |
| `not detached: the Hermes home changed since the last sync (run skilletor sync first)` | exit 1 |

Back: `skilletor discard <name>` puts the render over a detached copy. An item the config stops
declaring loses its mark silently; its files stay.

## Overlapping entries

An explicit entry beats a wildcard or bundle (warning if from another source). Wildcards
and bundles of one source that overlap install the item once; of different sources, that
name is skipped with a warning and an installed copy stays. The same wildcard twice in a
scope is a config error. A source that cannot be resolved (offline, untrusted, broken) keeps
everything it installed.

## Partial syncs

A sync that stopped midway (a write error) keeps what it wrote; `status` marks the item
`(partial: the last sync stopped midway)` and the next session resumes it. An edit that
landed while the sync wrote leaves a partial entry too. A partial item with an edited file is
held (§ Held above), not resumed.

## When a sync is due — `check`

`check` writes nothing and exits 1 when a sync is due: a source moved, the config no longer
matches the lock, vars changed, the last sync stopped midway (exit 2: a usage or config
error). What the last sync could not install although its source was there counts once. An
item the last sync held does not count while its local edits are on disk; once they are undone
(or an archived skill is back) `check` asks for a sync, which brings the update the hold kept
out. A detached copy never counts.

## What syncs on its own — the hooks

- **Claude Code:** `SessionStart` (startup, resume). `UserPromptSubmit`, the throttled check: a
  due one starts a background sync, whose report comes with a later prompt in that checkout.
  Both cover the user scope and the checkout the session works in now: the project it started
  in, unless the current directory is in another checkout with a `.claude/skilletor.json`. A
  move into another checkout (below): `PostToolUse` after a Bash `cd`, awaited; `CwdChanged`
  after any other move (`EnterWorktree` into an existing worktree, `pushd`), not awaited.
- **Codex:** `SessionStart` (startup, resume, clear), also after `/cd`, which starts a new
  session. `UserPromptSubmit`: first a move (an app-server turn with a new `cwd`), awaited,
  then the throttled check.
- **Hermes plugin:** `on_session_start`. `pre_llm_call`: first a move (`/worktree new`, the TUI
  gateway moving the session into a worktree), awaited, then the throttled check.
- A shell `cd` moves no Codex or Hermes session and syncs nothing.
- Hooks trigger a sync but never select targets: project selection is config/evidence based, so
  alternating invoking harnesses does not change it.

`checkInterval` (user file only, seconds, default 1800) throttles the check; `≤ 0` turns it
off, while session start and moves still sync. In a project file it is a config error
(nothing syncs).

### A move into another checkout

That checkout's project scope syncs when its lock does not match its config, so a worktree
made with plain `git worktree add` (committed config, none of the gitignored items) completes
itself. A move within one checkout does nothing; a worktree Claude Code created starts with the
items and the lock of the checkout it came from (`.worktreeinclude`, below). One line reports
the sync, `skilletor: N item(s) updated in <dir>`, naming the `skilletor trust <name>` /
`skilletor sync` to run there when something is left; the model's context, first line
`skilletor: in <dir>:`, lists the items, when each is active, and what is left.

- Claude Code, after a Bash `cd`: from the model's next message on, every tool call, an agent
  spawn too, finds the items there; a spawn sent in the same message as the `cd` starts in the
  old cwd. After `CwdChanged` an agent spawned right away can start before the items are
  there, and the model gets no context.
- Codex, Hermes: the turn waits for the sync. Under Hermes, when it adds or updates a skill,
  the context also names `hermes skills trust <dir>` for the user to run, even for a trusted
  checkout: skilletor does not read Hermes' trust list.

**Items missing in a checkout you moved into?** Look for skilletor's move context first. It
says what landed and when each item is active — a hand `sync` changes nothing then — or names
the command to run there. No such context (a `CwdChanged` move, a move that could not sync, no
hook ran: the CLI outside a session, Codex hooks not trusted in `/hooks`): run
`skilletor sync` in that checkout. It waits up to 5 s for a sync still running (a `CwdChanged`
one, say); on `timed out acquiring sync lock`, run it again.

## Sharing a project — `.claude/settings.json`

The installed items are gitignored build artifacts; a fresh checkout gets them only from a
skilletor that runs there. So a project sync (committed `skilletor.json`, Claude a target)
adds to the committed `.claude/settings.json`: `enabledPlugins."skilletor@<m>"` (`<m>` the
marketplace Claude Code installed skilletor from) and an `extraKnownMarketplaces` entry for
every marketplace an enabled plugin there needs. The report says
`.claude/settings.json updated (…) — commit it`; commit it with `skilletor.json`.

- Add-only: nothing is changed or removed; `"skilletor@getty": false` stays (a deleted key
  comes back — use `false`). Nothing to add: no write.
- A marketplace on a local path, or unknown to Claude Code, is not written (a warning); a
  `settings.json` that does not parse is left alone (a warning).
- `"claudeSettings": false` (project, local, or user file for every project) turns it off.
- If its proposed plugin addition would change implicit project targets, it skips only settings
  (unlike an unresolved project scope): items sync normally, and it writes neither targets nor
  provenance. Set explicit project `targets`, then sync; this intentional skip is not `check` drift.
- Standalone CLI without the plugin: no marketplace is known — merge by hand:
  `{ "extraKnownMarketplaces": { "getty": { "source": { "source": "git", "url": "https://github.com/Getty/marketplace.git" } } }, "enabledPlugins": { "skilletor@getty": true } }`.
- Codex has no such file: Codex users install the plugin themselves.

## Into the plugin — a skill the plugin repo ships

In a plugin repository's project `skilletor.json`, an object entry renders a skill into the
plugin's own skills directory, which the repo commits and ships:

```json
{ "install": { "skills": [ { "skill": "getty-bun-install@agent-bun-runtime", "into": "plugin" } ] } }
```

Steps: `skilletor add <source> --project` (the source offering the skill), add the object
entry by hand (`skilletor install` writes only string entries), `skilletor sync`, commit
`skilletor.json` and the rendered `skills/<name>/`. The plugin's users get the committed
files; they need no skilletor for it.

- Lands in `skills/<name>/` under the `skills` path of `.claude-plugin/plugin.json` (default
  `skills`; one relative path whose last directory is named `skills`, not an array). Lock key
  `plugin:skills/<name>`.
- One copy whatever the `targets`, no harness copy beside it: no `.local.` names, no skill
  `.gitignore`, the executable bit kept; a template sees `harness` = `"claude"`.
- Commit it — the report says `+ plugin:skills/<name> (a file of the plugin: commit it)`. The
  lock is not committed, so a fresh checkout has the files without it. There a committed file
  identical to the render (bytes, and on POSIX the executable bit) is adopted into the lock
  and reported `adopted`, no conflict. A committed file that differs — hand-edited, or the
  source moved on — is a conflict (`already exists (use --force to overwrite it with the render)`) that blocks the
  item; `sync --force` overwrites it with the render. Once in the lock, a hand edit is
  overwritten at the next sync like any managed file. Edit the source, not the copy.
- `skilletor uninstall <name>@<source> --project` drops the entry and deletes the copy (an adopted one too); a
  copy no entry declares any more is deleted at sync, a hand-written skill beside it stays.
- Config error, nothing changes: no `.claude-plugin/plugin.json` in the project; the entry in
  the user config (`"into": "plugin" is project scope only`); under `install.agents` or
  `install.rules` (skills only); a `*` pattern; any key besides the type and `into`.
- `plugin.json` `skills` as an array: config error `"skills" [ … ] must be one path for an
  install with "into": "plugin"`. Use one string path (`"./skills"`); a skills directory not
  named `skills` is refused too.
- The plugin repo's own project sync is a project sync like any other: with Claude among its
  targets it also adds `enabledPlugins."skilletor@<m>"` to the repo's committed
  `.claude/settings.json` ("Sharing a project" above). Not wanted in a plugin repo:
  `"claudeSettings": false` in its `skilletor.json`.

## Git — `gitignore`

`gitignore` (default true) writes fixed ignore rules that never change with the items.
Every installed skill dir gets its own `.gitignore` (`*`); a marked block in
`.claude/.gitignore` lists the lock, `skilletor.local.json`, `agents/**/.local.*`,
`rules/**/.local.*`, one in `.codex/.gitignore` the Codex agents and rules file. Commit
`skilletor.json` and the `.gitignore` files — the report says `.claude/.gitignore updated —
commit it` when a block is created or changed.

A project's `.worktreeinclude` gets a fixed block naming every harness's installed paths, the
lock and `skilletor.local.json`: Claude Code copies the gitignored files it matches into each
worktree it creates, so agent worktrees have the installed items. A plain `git worktree add`
copies none of them; the move into it syncs it (above). Commit it as well; lines outside the
block are the user's.

- Ignoring never untracks: when sync writes or adopts a file git already tracks (committed
  by hand or while `false`), a warning per item gives the `git rm --cached` that untracks it.
- User scope: blocks in `~/.claude` (lock, state dir, never `skilletor.json`) and
  `$CODEX_HOME` only inside a git work tree.
- `false` drops the blocks, the skill `.gitignore`s and the tracked-file warning; file names
  stay. The user value switches only the user scope.
