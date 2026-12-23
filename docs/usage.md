# Everyday use

What the [README](../README.md) shows — install, the first run, `status`, `check`, `sync`,
`uninstall` — is not repeated here. This page covers the rest of everyday work: more
sources, many items at once, projects, authoring a source, git. The `skilletor.json` format
is in [Configuration](configuration.md). Every command and option: [CLI reference](reference.md).

## More sources

A git repository with `skills/`, `agents/` or `rules/`, a Claude plugin
repository, a project that keeps its own items in `.claude/` or an HTTPS tarball
([Sources](configuration.md#sources)) — your own skills too: push them to a repository and add it by its address:

```bash
skilletor add obra/superpowers            # a Claude plugin repository: source "superpowers"
skilletor add Getty/karr                  # a project: its .claude/ skills, agents and rules
skilletor add mine gitlab.com/me/skills   # your own repository, under the name "mine"
skilletor available getty                 # what a source offers; ✓ marks what is installed
```

## Many items at once

A name pattern, every item of a type, or a bundle: a named set the
source defines. Quote a pattern, so the shell leaves the `*` alone:

```bash
skilletor install 'skill:getty-perl-*@getty'   # every skill whose name matches
skilletor install 'rule:*@getty'               # every rule of the source
skilletor install bundle:house@getty           # the bundle "house" of the source getty
```

What a pattern or a bundle stands for is worked out again on every sync, so items added
upstream arrive by themselves ([Wildcards](configuration.md#wildcards-and-name-patterns),
[Bundles](configuration.md#bundles-a-named-set-from-a-source)).

## For one project, for everyone on it

`--project` edits the project's
`.claude/skilletor.json` instead of yours, and the items go into the project. On a machine
with the Claude Code plugin installed from Getty's marketplace:

```console
$ cd ~/src/shop
$ skilletor add Getty --project
added source getty ({"git":"https://github.com/Getty/skills"})
skilletor: project scope
  .claude/.gitignore updated — commit it
  .worktreeinclude updated — commit it
  .claude/settings.json updated (enables skilletor@getty; declares marketplace getty) — commit it
$ skilletor install bundle:house@getty --project
skilletor: project scope
  + rules/engineering-discipline (active after /reload-plugins or restart)
  + rules/agent-delegation (active after /reload-plugins or restart)
  + rules/publish-gate (active after /reload-plugins or restart)
```

Commit `.claude/skilletor.json`, `.claude/.gitignore`, `.worktreeinclude` and
`.claude/settings.json`. The installed files stay out of git; each checkout gets them from its
own sync. The `.claude/settings.json` line makes the plugin a requirement of the project, so a
teammate's Claude Code offers to install it
([Sharing a project](#sharing-a-project-require-the-plugin)); without the Claude Code plugin
installed, that line is not there. What only this machine should use goes into
`.claude/skilletor.local.json`, which stays out of git.

## A project someone else set up

A source that only the project's config declares is not
fetched until you trust it: rendering a source's templates can run code
([Security & trust](security.md)). The session start names it, and so does `sync`:

```console
$ skilletor sync
skilletor: project scope
  trust: source "getty" (git https://github.com/Getty/skills) — run: skilletor trust getty
$ skilletor trust getty
trusted source getty (git https://github.com/Getty/skills)
$ skilletor sync
skilletor: project scope
  + rules/engineering-discipline (active after /reload-plugins or restart)
  + rules/agent-delegation (active after /reload-plugins or restart)
  + rules/publish-gate (active after /reload-plugins or restart)
```

## One source, many projects: templates and vars

A source file ending in `.njk` is rendered
with Nunjucks for each project, and `vars` in your config or the project's switch items on and
off ([Templates](configuration.md#templates)):

```json
{ "vars": { "kubernetes": true } }
```

## Authoring mode

Maintaining a source? It stays declared by its git address; a change reaches every machine
with the next check once it is committed and pushed — for a source pinned to a tag or commit,
once its `ref` names the new one. To try a change before you push it, override the same-named
source with your checkout in one project's `.claude/skilletor.local.json` (machine-local, not
committed):

```json
{ "sources": { "shared": { "local": "~/dev/skills" } } }
```

While that directory exists, skilletor reads it directly and re-renders on every sync in
that project — uncommitted edits included. The override reaches only the items installed in
that project: your user-scope items resolve against your user config's sources and stay on
git, so to try one of them, list it under `install` in the same file. Remove the entry once
the change is pushed; the next sync goes back to the git address. If you never trusted the
project's source by that address, the sync first asks for `skilletor trust <name>`, and the
test version stays installed until you do. Installed files are build artifacts; there are no
hardlinks.

## Git & your own skills

Installed items sit next to your own skills, agents and rules, and a fixed set of ignore
rules keeps them out of commits:

- **Skills** keep their name (`.claude/skills/perl-moo/`); each installed skill directory
  gets its own `.gitignore` containing `*`.
- **Agents and rules** are installed as `.claude/agents/.local.<name>.md` and
  `.claude/rules/.local.<name>.md` (Codex agents: `.codex/agents/.local.<name>.toml`). The
  agent keeps the name from its frontmatter; the prefix follows Claude Code's convention
  for files that are not committed (`CLAUDE.local.md`, `settings.local.json`).
- **`<project>/.claude/.gitignore`** holds a marked block that never changes:

  ```gitignore
  # >>> skilletor >>>
  agents/**/.local.*
  rules/**/.local.*
  skilletor.local.json
  skilletor.lock.json
  # <<< skilletor <<<
  ```

  `<project>/.codex/.gitignore` gets the same kind of block for Codex agents and the rules
  file. Only projects that use skilletor (a `skilletor.json` or `skilletor.local.json`, or
  items still installed) get a block; a repository you merely open stays untouched.

- **`<project>/.worktreeinclude`** gets a fixed block too, naming the installed skill,
  agent and rule paths of every harness, the lock and `skilletor.local.json`. Claude Code
  copies the gitignored files it matches into each worktree it creates (`--worktree`,
  subagents with `isolation: worktree`, desktop parallel sessions), so agent worktrees have
  the project's installed items without a sync. Your own lines in that file stay untouched.

Commit `skilletor.json`, the `.gitignore` files and `.worktreeinclude`; the report asks you
to once, when sync creates or changes a block. Your own hand-written skills, agents and rules stay
version-controlled and are never touched — only don't name your own files `.local.*` in
`agents/` or `rules/`, that prefix is skilletor's. A hand-written `agents/foo.md` next to an
installed agent `foo` is reported as a conflict (two agents would share the name);
`--force` replaces it with the installed one. Set `"gitignore": false` in the project
config to commit everything instead (useful only for items without machine-specific
variables); the file names stay the same.

Took over a file git already tracks (a skill you committed, then overwrote with `--force`,
or files committed while `"gitignore"` was `false`)? `.gitignore` does not untrack it:
when sync writes such a file, the report names the item and the command that fixes it,
e.g. `git rm -r --cached .claude/skills/foo`. skilletor never touches the git index itself.

Keep `~` or `~/.claude` in a dotfiles repository? `~/.claude` and `$CODEX_HOME` get the
same fixed block when they lie inside a git work tree; the `~/.claude` block also lists
the state directory `skilletor/`, never `skilletor.json`. A root outside a work tree gets
no block. `"gitignore": false` in `~/.claude/skilletor.json` removes the user blocks; it
does not affect projects.

A file is skilletor-managed exactly when it appears in
`<scope>/.claude/skilletor.lock.json`. Managed files are overwritten on the next sync —
change them in the source, not in place – unless the target keeps local edits (below). A
sync that stops on a write error (a full disk, a permission) still records what it wrote, so
the next sync picks up where it stopped; until then `status` marks the item `(partial: the
last sync stopped midway)`.

### Edited in place: held, not overwritten

Hermes' agent and its curator improve the skills they use, in place. On a target that
[`keepLocalEdits`](configuration.md#local-edits-keeplocaledits) names – Hermes by default –
an installed item a file of whose lock entry was changed or deleted is **held** – also when its
whole directory is gone (`missing`; Hermes' curator archives skills to `skills/.archive/`). The
sync writes and deletes nothing of it and keeps its lock entry: no update while the source moves
on, and no removal when the config stops declaring it. Edits that equal the new render are no
edits, and the item updates. A file the lock does not know in a skill's directory (a virtual
environment, `node_modules`, `__pycache__`, `.DS_Store` and the like aside) is shown as `added` but holds
nothing: the item updates beside it, and no sync deletes it. One at a path the new render has
is taken over when its bytes are the render's, and is a conflict otherwise. Every sync says so:

```
skilletor: user scope
  held (local edits): hermes:skills/greet — .hermes/skills/greet/SKILL.md modified, .hermes/skills/greet/notes.md added; the source changed too — not updated until you decide: skilletor diff greet shows the edits; to discard them: skilletor discard greet --target hermes --scope user (files the render lacks stay); to keep them as your own copy, without updates: skilletor detach greet --target hermes --scope user
```

`--json` has the same under `held` (target, item, paths, `sourceMoved`, `removal` for one no
longer declared or rendering empty, `missing` for one whose every file is gone). `status` marks
the item `(held (local edits): <paths>)` – `missing (<paths>)` for one whose every file is
gone – and one it does not hold but with added files
`(local edits, not held: <path> added)` (`--json`: `extraFiles`); `check` does not count a held
item as a reason to sync until its edits are undone. The hooks tell the model about a hold once,
when they first see it, and again when its source moves – asking it to tell you and leave the
decision to you; under Hermes they add `hermes curator ledger --skill <name>`, which says who
changed the skill and when. They never discard or detach anything themselves.

`skilletor diff <name>` (`skill:`, `agent:` or `rule:` in front when names clash, `--scope` to
narrow) prints, for each copy with local edits, a unified diff of what the sync would write
(`a/`) against the files on disk (`b/`); nothing for an item without local edits (exit 0), exit
2 for a name no scope declares or installs. A file written back with other line ends throughout
(Hermes on Windows does that) gets one line saying so, `# SKILL.md: line ends are CRLF on disk, LF
in the render`, and the diff then shows only the lines whose text changed.

Then you decide, per item – doing nothing keeps it held, without updates:

- **`skilletor discard <name>`** pulls the source's state over the held copies: the render over
  changed files, deleted ones restored (a missing item installed anew), an item no longer
  declared removed with its edits. Files the render lacks stay, and are named. Only the held
  copies of that item are written – no other item, no other conflict.
- **`skilletor detach <name>`** makes the copies yours: their files stay as they are, and
  skilletor no longer updates, holds or removes them – the lock keeps a file-less entry marked
  `detached`, `status` shows `- <key> @<source> (detached: your own copy, without updates)`.
  It acts on every installed copy of the item (the Claude Code and the Hermes one alike); a
  copy detached before you edit it is safe on any target, also one without `keepLocalEdits`.
  `skilletor discard <name>` takes it back; dropping the item from the config ends the mark,
  the files stay.

Both take `--target claude|codex|hermes` for one copy (the sync report names that form) and
`--scope`, and print a line per copy:

```
$ skilletor discard greet
hermes:skills/greet (user scope): local edits discarded, the render written over them (active from the next Hermes session); files the render lacks stay: .hermes/skills/greet/notes.md
$ skilletor detach tidy
hermes:skills/tidy (user scope): detached — your own copy now, without updates; skilletor discard tidy --target hermes --scope user takes it back
```

To keep edits and the updates both, carry them into the source. `skilletor sync --force` still
overwrites held copies too, with every other conflict – but not a detached one.

### Shipping a rendered skill in your plugin: `"into": "plugin"`

A plugin repository can ship a skill skilletor renders: name the install as an object with
`"into": "plugin"` in the project's `.claude/skilletor.json`.

```json
{ "install": { "skills": [ { "skill": "getty-bun-install@agent-bun-runtime", "into": "plugin" } ] } }
```

The skill is rendered once, with the project's vars, into the plugin's own skills directory —
the `skills` path of `.claude-plugin/plugin.json`, else `skills/` — whatever the `targets`, and
not into `.claude/skills`. You commit the result: it is a file of the plugin (the report says
`a file of the plugin: commit it`), and the lock owns it as `plugin:skills/<name>`, so sync
updates it, `check` reports drift, a hand edit is a conflict and uninstalling removes it. A
fresh checkout has no lock; files there that equal the render byte for byte, mode included,
are taken over without a conflict (the report says `= plugin:skills/<name> (adopted: already on
disk as rendered)`, `adopted` in `sync --json`). Only skills, only in a project, one named item
(no pattern); a project without the plugin manifest is a config error. skilletor itself ships
`skills/getty-bun-install/` this way, and its CI renders it again and compares.

### Sharing a project: require the plugin

Installed items are not committed, so a fresh checkout has `skilletor.json`, and skills or
rules of your own that may mention skilletor, but none of the installed items until
skilletor syncs it. So a project sync makes the plugin a requirement of the project in its
committed `.claude/settings.json`: it enables `skilletor@<marketplace>` — the marketplace
your Claude Code installed skilletor from — and declares in `extraKnownMarketplaces` every
marketplace an `enabledPlugins` entry there needs, with the
source Claude Code knows it by. The report says what it added once:

```
.claude/settings.json updated (enables skilletor@getty; declares marketplace getty) — commit it
```

Commit it with `skilletor.json`. When a teammate trusts the checkout, Claude Code offers to
add the marketplace and install the plugin; the first session then syncs the project.

- It runs only for a project with a committed `.claude/skilletor.json` (not
  `skilletor.local.json` alone) and Claude Code among its targets. `~/.claude/settings.json`
  and `settings.local.json` are never touched.
- Add-only: existing keys, their order, the file's indent and line endings stay; nothing to
  add, no write. An entry `"skilletor@getty": false` (or skilletor from another marketplace)
  is left as it is; a key you delete comes back — set it to `false` instead.
- A marketplace with a source that only exists on your machine (a `directory`, a git
  checkout on disk) is never written, nor is one Claude Code does not know; the report warns.
  A `settings.json` that does not parse is left alone with a warning.
- `"claudeSettings": false` in the project's `skilletor.json` (or `skilletor.local.json`, or
  `~/.claude/skilletor.json` for every project) turns it off.
- **Inferred targets stay stable.** If the proposed settings addition would change the
  project's inferred targets — for example, make genuine marketplace-only settings look
  generated — skilletor leaves the settings file unchanged and warns. Items still sync to
  the stable selected targets; only the plugin-settings update is skipped. Set explicit project
  `targets` and sync again to allow the normal update. It does not invent target choices or
  store provenance; this skipped settings update is not perpetual drift for `check`.

Running the standalone CLI without the plugin, skilletor knows no marketplace to enable;
add it by hand (merge the keys into the existing file):

```json
{
  "extraKnownMarketplaces": {
    "getty": { "source": { "source": "git", "url": "https://github.com/Getty/marketplace.git" } }
  },
  "enabledPlugins": { "skilletor@getty": true }
}
```

Codex has no equivalent project requirement: Codex users install the plugin themselves
([The plugin under Codex](codex.md#the-plugin-under-codex)).

## Coming from manage-skills

[manage-skills](https://github.com/Getty/manage-skills) hardlinked a single source-of-truth
file into each project; it is no longer developed.
skilletor installs **build artifacts** (rendered per instance) from remote sources and keeps
them current automatically. To move over, add the repository your shared skills live in as
a source (`skilletor add <spec>`), install the skills from it, and remove the hardlinked
copies; a skilletor install never writes through an existing file it does not own (it
reports a conflict).
