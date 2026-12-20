# skilletor

![skilletor](assets/github.png)

> **MYAAH! Your skills are mine… to sync.**

Remote skills, agents and rules for Claude Code, Codex and Hermes Agent — declared once,
synced on every session, templated per project.

You name the skills, agents and rules your coding agent works with once, in a small
`skilletor.json`, for yourself or for one project. skilletor installs them from wherever they
live — a git repository, an HTTPS tarball, a local directory — puts them where each harness
reads them, and at every session start brings them up to date. It is for anyone who shares
skills across machines, projects or a team. It comes as a plugin for Claude Code and for
Codex, from Getty's marketplace, as a plugin for Hermes Agent, and as a `skilletor` command
for your shell.

## Install

On the machine it needs `git` and a POSIX `sh`; it runs on Bun, which it installs itself on
first use ([Requirements](docs/install.md#requirements)). What is released and what is tested
where: [Status](docs/install.md#status).

### In Claude Code

In Claude Code, type:

```
/plugin marketplace add https://github.com/Getty/marketplace.git
/plugin install skilletor@getty
/reload-plugins
```

The first line adds Getty's marketplace under the name `getty`; it is cloned over https, so
you need no GitHub account and no SSH key. `/reload-plugins` loads the plugin into the running
session; a new session does the same. Claude then has the bundled `skilletor` skill, and the
`skilletor` command is on the `PATH` of its Bash tool. From the next session start on, the
plugin's hooks keep your items current ([How it works](docs/how-it-works.md)).

### In Codex

In a terminal:

```bash
codex plugin marketplace add https://github.com/Getty/marketplace.git
codex plugin add skilletor@getty
```

Then start Codex, type `/hooks` and trust skilletor's `SessionStart` and `UserPromptSubmit`
hooks. Codex runs a plugin's hooks only once you trust them and skips them without a word until
then: no syncs, no rules. An update that changes the hooks needs that trust again. Codex puts
no plugin's `bin/` on `PATH`, but the bundled skill tells the session where skilletor's launcher
is, so asking the session works; for your own terminal, [`install.sh`](#from-the-command-line)
gives you a `skilletor` command. What Codex gets, and where: [Codex](docs/codex.md); the plugin
there: [The plugin under Codex](docs/codex.md#the-plugin-under-codex).

### In Hermes Agent

Hermes gets skills only, once you opt in: name it in the `targets` of
`~/.claude/skilletor.json`, together with every other harness you use, since user `targets`
replace detection:

```json
{ "targets": ["claude", "hermes"] }
```

It has a plugin of its own, installed with `hermes plugins install`, which runs the
`skilletor` command (`$SKILLETOR_BIN`, else the one on `PATH`): see
[The plugin under Hermes](docs/hermes.md#the-plugin-under-hermes). What Hermes gets, and where:
[Hermes Agent](docs/hermes.md).

### From the command line

```bash
curl -fsSL https://raw.githubusercontent.com/Getty/skilletor/main/install.sh | sh
skilletor add Getty && skilletor install getty-perl-moo@getty
```

Outside a Claude Code session the plugin's `bin/` is not on `PATH`; `install.sh` gives you a
`skilletor` command that is. What it does, its options and Windows: [Installing skilletor](docs/install.md).

## First run

Tell the session what you want ("add Getty's skills with skilletor and install
getty-perl-moo"), and it runs the commands. Or type them in a shell that has `skilletor` on its
`PATH`:

```console
$ skilletor add Getty
added source getty ({"git":"https://github.com/Getty/skills"})
skilletor: up to date
$ skilletor install getty-perl-moo@getty
skilletor: user scope
  + skills/getty-perl-moo (active now)
```

That is a machine with Claude Code alone. Where Codex is installed too, the report adds
`+ codex:skills/getty-perl-moo (active from the next Codex session)`, and until you trust
skilletor's hooks in Codex, every sync (the one `add` and `install` run too) and `status` end
with a warning, `Codex has not trusted skilletor's SessionStart hook …`
([trust the hooks](docs/codex.md#the-plugin-under-codex)).

`add` registers a source, trusts it and syncs: `Getty` is short for the git repository
`https://github.com/Getty/skills`, kept as the source `getty` in your user config
`~/.claude/skilletor.json`. `install` adds the item to that config and syncs it onto disk:
`~/.claude/skills/getty-perl-moo/` for Claude Code, and `~/.agents/skills/getty-perl-moo/` too
when Codex is on the machine. Each line of the report says when the item takes effect: in
Claude Code a new skill at once, an updated one from the next session, an agent or a rule after
`/reload-plugins` or a restart; in Codex and Hermes from the next session.

From then on every session start checks your sources and brings what you installed up to date.
During a session a background check does the same, at most every 30 minutes
([how to quiet it](docs/configuration.md#the-in-session-check-and-how-to-quiet-it)).

## Everyday use

The hooks sync for you; by hand:

```bash
skilletor status          # per scope: what is declared, ✓ what is installed
skilletor check           # is a sync due? exit 1 when it is; writes nothing
skilletor sync            # bring everything in line now
skilletor diff <name>     # the local edits of an item a sync holds
skilletor discard <name>  # drop them: the source's version over the held copy
skilletor detach <name>   # keep them: the copy becomes yours, without updates
```

More sources, many items at once, a project everyone on it shares, a project someone else set
up, templates: [Everyday use](docs/usage.md). Every command and option:
[CLI reference](docs/reference.md).

## Update

What you installed needs nothing: every session start brings it up to date, and
`skilletor sync` does the same by hand. skilletor itself:

- **Claude Code and Codex** install the release Getty's marketplace pins, not whatever is on
  `main`. When an update changes the hooks, Codex runs them only after you trust them again
  in `/hooks`.
- **The `skilletor` command** from `install.sh`: run the installer again.
- **The Hermes plugin** is updated on its own, with `hermes plugins update skilletor`; the
  plugin and the CLI are updated separately.

## Uninstall

`uninstall` removes the entry, and the sync it runs removes the files; `source remove` refuses
while items of the source are installed, unless you pass `--force`:

```bash
skilletor uninstall getty-perl-moo@getty      # --project for the project's config
skilletor source remove getty
```

`hermes plugins remove skilletor` takes the Hermes plugin out
([The plugin under Hermes](docs/hermes.md#the-plugin-under-hermes)).

## Troubleshooting

- **Codex: no syncs, no rules.** Trust skilletor's hooks in `/hooks`
  ([The plugin under Codex](docs/codex.md#the-plugin-under-codex)).
- **`trust: source "…" — run: skilletor trust <name>`.** A source that only the project's
  config declares is not fetched until you trust it
  ([A project someone else set up](docs/usage.md#a-project-someone-else-set-up),
  [Security & trust](docs/security.md)).
- **One `getty-bun:` line and exit 1.** Offline before the first Bun is installed, or a tool
  the starter needs is missing ([Requirements](docs/install.md#requirements)). Repairing the
  runtime: [The runtime](docs/how-it-works.md#the-runtime).
- **A conflict.** `skilletor sync --force` overwrites unmanaged files reported as conflicts
  with the render ([Git & your own skills](docs/usage.md#git--your-own-skills)).
- **`held (local edits)`.** A file of an installed item was changed or deleted in place on a
  target that keeps local edits — Hermes by default, whose agent improves its skills — so the
  sync leaves it as it is, without updates. `skilletor diff <name>` shows the edits; then you
  decide: `skilletor discard <name>` puts the source's version over them (files the render lacks
  stay), `skilletor detach <name>` makes the copy your own, without updates; doing nothing keeps
  it held ([Edited in place](docs/usage.md#edited-in-place-held-not-overwritten)).
- **`timed out acquiring sync lock`.** Another skilletor run holds the lock; run the command
  again ([CLI reference](docs/reference.md)).

## More

- [Installing skilletor](docs/install.md) — what `install.sh` does and takes, Windows, what is
  released and tested where, requirements
- [Everyday use](docs/usage.md) — more sources, many items at once, projects, authoring
  mode, git and your own skills, sharing a project, coming from manage-skills
- [Configuration](docs/configuration.md) — sources, `skilletor.json`, wildcards, bundles,
  the in-session check, templates and vars
- [Codex](docs/codex.md) and [Hermes Agent](docs/hermes.md) — what each harness gets, and where
- [How it works](docs/how-it-works.md) — the pipeline, the hooks, the runtime
- [Security & trust](docs/security.md) · [CLI reference](docs/reference.md)
- [Development](docs/development.md) · [Release checklist](docs/release.md) ·
  [Design spec](docs/superpowers/specs/2026-09-22-skilletor-design.md) ·
  [Conformance cases](conformance/README.md)

## License

Artistic License 2.0 from 0.008000 (plugin 0.8.0) on; the plugin releases up to 0.7.0 were MIT,
the Perl dist's 0.001 on CPAN Perl 5. See [LICENSE](LICENSE).
