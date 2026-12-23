# CLI reference

```
skilletor add [name] <spec> [--project]   # add a source (resolves shorthand, trusts it), then sync
skilletor add [name] <spec> --path <dir> [--path <dir>]...   # offer only the skills beneath those directories
skilletor source list [--json] | source remove <name> [--project] [--force]   # --force: even with installed items
skilletor available [source] [--json]     # catalog of trusted sources
skilletor install <item>... [--project]   # name@source (type:name@source if ambiguous), then sync
skilletor install 'rule:*@shared' [--project]   # wildcard: every rule of the source (type prefix required)
skilletor install 'skill:perl-*@shared'   # name pattern: every skill whose name matches
skilletor install bundle:perl@shared      # a bundle; offers to add sources it needs (terminal only)
skilletor uninstall <item>... [--project] # [type:]name@source (no type: every list); wildcards, bundle: as written
skilletor sync | check | status           # --scope user|project|all, --json, --project-dir <dir>
skilletor sync --force                    # overwrite files reported as conflicts with the render,
                                          # and held items' edited or deleted files too (not a detached copy's)
skilletor diff [type:]<name> [--scope user|project|all]   # an edited item's render against its files on disk
skilletor discard [type:]<name> [--scope user|project|all] [--target claude|codex|hermes]
                                          # the render over each held or detached copy of the item
skilletor detach [type:]<name> [--scope user|project|all] [--target claude|codex|hermes]
                                          # each installed copy becomes yours: files stay, no updates
skilletor trust <source>
```

`check` writes nothing and exits 1 when a sync is due: a source moved since the last
sync read it (or now points at another URL or ref), or what is installed no longer matches
the config (an item added or removed, a pin changed, a target switched, the last sync
stopped midway), or the vars changed since the last sync rendered with them (in a project
also its git remote; the first check after upgrading counts once). What the last sync could
not install although its source was there (an item the source lacks, a conflict) does not
count again until a sync runs anyway – also when nothing of that source got installed.
`diff` prints, per copy of the item with local edits (`keepLocalEdits`, [Edited in
place](usage.md#edited-in-place-held-not-overwritten)) – held, or with files only the disk has –
a unified diff of the render (`a/`) against the files on disk (`b/`), under a `#` line naming
the lock key and scope; a file whose line ends all differ gets its own `#` line saying so, and
hunks for the other changes only; nothing for an item without local edits, with a warning on stderr for a
held one that has no render (no longer declared, rendering empty) – exit 0 either way. A name no scope declares or installs, or a type
other than `skill`, `agent` or `rule`, is exit 2. It writes nothing, and holds the sync lock
while it reads the sources. `status --json` lists held items under `held` and items with only
added files under `extraFiles`, a sync's `--json` held items under `held` with `target`, `paths`,
`sourceMoved`, `removal`, `missing`, and `announce` on the first
report of a hold or of its source moving (the one the hooks pass on); `check` does not count them
until their edits are undone – then a sync is due.
`discard` and `detach` act on every copy of the item in the scopes `--scope` names – one per
target – or on the one `--target` names, under the sync lock, and print a line per copy:
`<lock key> (<scope> scope): <what happened>`. `discard` gives each copy a sync holds for its
local edits, and each detached copy, what `sync --force` would make of it, and only those
copies: the render over an edited one (`local edits discarded`), a missing one installed anew
(`reinstalled`), one no longer declared or rendering empty removed with its edits (`removed`),
a detached one taken back (`back under skilletor` – while its item renders empty only a skip
entry is written and all its files stay); files the render lacks stay and are named.
The hold ends; no other item, copy or file is touched. A copy without local edits is `nothing to
discard`, and so is the whole run when no copy is left to name. It reads the sources as a sync
does; a copy whose source it cannot read, one with a directory where a file of the item belongs
(move or remove it yourself), or a Hermes copy after the Hermes home changed (sync first), is
not discarded – exit 1. `detach` keeps each installed copy's files as they are and
turns its lock entry into one without files, marked `"detached": true` (source, version and `via`
kept): no sync writes, deletes, holds or reports it again, `check` counts no drift for it, and
`status` shows `- <key> @<source> (detached: your own copy, without updates)`
(`--json`: `installed: false, detached: true`). An item the config stops declaring loses the mark
silently, its files stay; one no longer declared when you detach it is let go of at once
(`no longer declared`). The config is not touched, no source is read. `discard` takes a detached
copy back. A name no scope declares or installs, or another type, is exit 2 for both, as for
`diff`; a Codex rule (a section of the rules file) and a plugin skill (a file of the repository)
are not detached.
`--project-dir` goes with every command; any other option a command does not list is a
usage error, and so are a value on `--json`, `--force` or `--project` (`--json=1`), a
missing or empty value of `--scope`, `--project-dir`, `--path` or `--target` (or one other
than `claude`, `codex`, `hermes`), and an argument beyond
those the command's line shows (`trust a b`): exit 2, one line on stderr, nothing runs.
A config error (a config file load refuses, no harness detected) is exit 2 for every
command, on stderr — with `--json` as a JSON object there whose `error` is the message
(`sync`, `check` and `status` print their report, `source list` and `available`
`{ "error": … }`); nothing changed. `add`, `install`, `uninstall` and `source remove`
exit 2 too when the sync they run after their edit hits one — the edit itself is saved
and stays, and the message names the config file. `source remove` of a name the target
config (user, or project with `--project`) does not declare exits 1 and changes nothing,
`--force` or not; the error names where else it is declared (the other config,
`skilletor.local.json`), if anywhere. It removes a source whose entry config load refuses
(an `http://` url, a hand-written `"ref": ""`) when that entry is all the config load
refuses; any other config error stops it (exit 2, nothing changed). Nor does it remove the entry giving a source its only `git`,
`url` or `local` while another config file keeps an entry for that source without one (exit
1, nothing changed, `--force` or not): the error names those files and how to remove them.
`-h`/`--help` anywhere prints the usage and runs nothing (`sync --help` does not sync);
`-v`/`--version` only as the first argument.

Every command that fetches sources — `sync`, `available`, `install`, and the sync that
`add`, `uninstall` and `source remove` run — shares one lock with the hooks, so two runs
never write the source cache or your items at once. While another skilletor run holds it
(a session's sync, say), a command waits up to 5 s, then stops with `timed out acquiring
sync lock at <dir>`; run it again.
