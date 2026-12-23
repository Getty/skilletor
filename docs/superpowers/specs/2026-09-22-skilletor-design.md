# skilletor – Design

Date: 2026-09-22 · Status: draft for review

## 1. Goal

skilletor is a Claude Code plugin plus a standalone CLI that installs and keeps
**skills, agents and rules** up to date from configured remote sources:

- it reconciles at session start, re-checks at a throttled rate during the session,
  pulls anything new immediately, and reports it to the model;
- what gets installed is declared by the user or project config;
- items can be templates rendered with instance/project variables;
- sources are added like plugin marketplaces (`skilletor add shared Getty`), and items
  are installed from them (`skilletor install perl-moo@shared`).

skilletor lives in its own repo, is distributed via Getty's marketplace
(`https://github.com/Getty/marketplace.git`), and is the successor to manage-skills (no
longer developed).

The name plays on Skeletor; "skills" is the hook, agents and rules are further item
types under the same roof.

## 2. Terms

| Term | Meaning |
|---|---|
| **Source** | A named source: git repo, HTTPS tarball, or local directory |
| **Item** | An installable thing from a source, addressed as `name@source` |
| **Wildcard** | `*@source` or a pattern such as `perl-*@source` in one type's install list: every item of that type in the source whose name matches (§3) |
| **Bundle** | `bundles/<name>.yaml` in a source: a named set of items (its own, or other sources' by address) plus var defaults, declared as `name@source` under `install.bundles` (§15) |
| **Type** | `skill`, `agent`, `rule` – a fixed table in code, not config-extensible |
| **Scope** | `user` (`~/.claude/`) or `project` (`<project>/.claude/`) |
| **Lock** | Per scope: what skilletor installed, with output hashes |
| **Target** | A harness installed for: `claude`, `codex` or `hermes` (§14, §16) |

## 3. Config

JSON, three levels:

| File | Purpose | Installs into |
|---|---|---|
| `~/.claude/skilletor.json` | User level | `~/.claude/{skills,agents,rules}` |
| `<project>/.claude/skilletor.json` | Project level, committed | `<project>/.claude/{skills,agents,rules}` |
| `<project>/.claude/skilletor.local.json` | Machine-local overrides, not committed | Same as project |

The scope follows from which file declares an item.

**No project scope in `~`.** When the project root is the home directory itself (same real
path – a session started in `~`, or `~` a git checkout), there is no project scope:
`~/.claude/skilletor.json` is read once, as the user config. `sync`, `check` and the hooks
work on the user scope alone, `status` adds the line `project scope: none (the project
directory is the home directory)` (`projectIsHome: true` in `--json`), and the project-scope
edits (`add`/`install`/`uninstall`/`source remove` with `--project`) fail with an error.

```json
{
  "sources": {
    "shared": { "git": "https://github.com/Getty/skills", "ref": "main" },
    "team":   { "url": "https://skills.example.com/skills.tar.gz" },
    "mine":   { "local": "~/dev/my-skills" },
    "hermes": { "git": "https://github.com/NousResearch/hermes-agent", "path": ["skills", "optional-skills"] }
  },
  "install": {
    "skills": ["perl-moo@shared", "container-kubernetes@shared"],
    "agents": ["karr@shared"],
    "rules":  ["commit-style@team", "*@shared"]
  },
  "vars": { "kubernetes": true, "k8s_namespace": "prod" },
  "gitignore": true,
  "checkInterval": 600
}
```

- `ref` is optional (default: the remote's HEAD); a tag or commit pins it. A `git`, `ref` or
  `local` present must be a non-empty string (`url` an `https://` URL) – else a config error
  naming file, source and key, never a field read as absent (k88).
- `path` is optional (k126): where the source's skills lie, for a repository that keeps them
  outside `skills/<name>/` – a string or an array of strings, each a directory relative to the
  source root, with any backend. It replaces the scan of the source layout (§4.1): the source
  offers the skills beneath those directories and nothing else. Present, it must be a
  non-empty string or a non-empty array of non-empty strings – else a config error naming
  file, source and key in the k88 style (`<file>: sources.hermes.path [] must not be empty
  (omit "path" for the default layout)`, an element as `sources.hermes.path[1] 7 must be a
  string`). What a path may not be whatever the source holds is refused here too, as a `ref`
  git could not take is: a value that is absolute, contains `..` or names the source root
  itself (`.`, `./`; `\` separates like `/`) is a config error naming the value
  (`sources.hermes.path "../x" must not contain ".."`), so `add` never writes one (§4.2,
  k110). That a path exists, is a directory and no symlink only the resolved source can say:
  the scan's errors (§4.1). `path` is no part of the source's identity: cache (§4.4), trust
  (§4.3) and the comparison of two addresses (§4.2, §15.6) are the backend's and address's
  alone, so two names for one address with different paths share one cache and one fetch.
- A source name – the key under `sources` – is ASCII letters, digits, `.`, `_` and `-`,
  starting with a letter or digit (`^[A-Za-z0-9][A-Za-z0-9._-]*$`): it ends up in lock
  entries, state keys (`trust.json`, `sources-read.json`) and `name@source` specs. Any other
  name is a config error naming the file and the name as JSON, before the source's fields
  are read (k95). The one rule holds everywhere a name is made: `add` refuses another name
  before writing anything, the bundle prompt (§15.6) asks again, and a derived name (§4.2)
  always fits.
- An entry of `install.skills` may be an object instead of a string (k286):
  `{"skill": "name@source", "into": "plugin"}` renders that one skill, once and whatever the
  targets, into the project's plugin skills directory – the `skills` path of
  `.claude-plugin/plugin.json` at the project root, else `skills/` (a single relative path
  inside the project ending in a directory named `skills`) – instead of `.claude/skills`. The
  repository commits the result; the lock owns it under `plugin:skills/<name>`, so sync,
  check, drift and uninstall work as for any owned file, without a skill `.gitignore` or a
  harness conversion. A file not in the lock that equals the render byte for byte, mode
  included, is adopted without a conflict (a fresh checkout has no lock, §6.3); an item that
  wrote nothing else is reported `= plugin:skills/<name> (adopted: already on disk as
  rendered)`, `adopted` in the scope's JSON report (absent when empty) instead of `unchanged`,
  and no hook output: nothing on disk changed. Refused as a config error
  naming file and entry: an object entry in the user config, under `agents` or `rules`, with a
  pattern, an unknown key or another `into`; a project without the manifest.
- `gitignore` (user or project/local, default `true`): see 6.4. In the user config it
  only switches the user-scope blocks off; a project's blocks follow the project/local value.
- `claudeSettings` (user, project or local, default `true`): see 6.8. The project follows the
  last file that sets it – local, then the project's `skilletor.json`, then the user config –
  so a `false` in the user config keeps skilletor out of every project's `settings.json` a
  project file does not switch back on. The user scope has no such file.
- `checkInterval` (user only, seconds, default 1800 = 30 min): throttle for the
  in-session check. `0` or a negative value disables it (SessionStart still syncs).
- `keepLocalEdits` (user, project or local, default `["hermes"]`; k309): the targets whose
  installed items a sync holds instead of overwriting when they were edited in place (§6.3).
  A list of `claude`, `codex`, `hermes` (`[]`: none), `true` (all) or `false` (none). The
  project follows local, then the project's `skilletor.json`, then the user config, then the
  default – as `claudeSettings`; the user scope the user config, then the default. Another
  type, an unknown target or one listed twice is a config error naming the file and the key.
- `targets` (optional, user, project or local): the machine allowlist in the user config,
  explicit project selection in the project/local config. Known names are `claude`, `codex`
  and `hermes`. Without a project selection, genuine project-local usage determines its
  subset of machine targets (§14.1, k229).
- Duplicate target names within one type and scope (`foo@shared` + `foo@team`) are a
  config error. Names equal ignoring case are one name here, as everywhere an item name meets
  a directory (§4.1, k135): `Foo@shared` + `foo@team` install into one directory on macOS and
  Windows, so they are this error on every platform. So is the same wildcard (`*@shared`
  under one type) declared twice in one scope.
- **Wildcards:** `"*@source"` (or `"rule:*@source"`) in `install.skills|agents|rules`
  declares every item of that type in the source. It is stored as written and expanded
  at sync time against the resolved source's catalog (see 6.1), so items added upstream
  are installed on the next sync and items removed upstream are deleted via the lock
  like any undeclared item. `*` matches any run of characters (including none) anywhere
  in the name: `*@shared`, `perl-*@shared`, `*-style@shared`. A name without `*` is an
  explicit entry. A pattern that matches nothing yields a warning, not an error – except
  the bare `*`, which may legitimately match nothing (a source without rules) and stays silent.
- **Bundles:** `install.bundles` lists `name@source` entries naming a bundle in that
  source (§15). A bundle is expanded at sync time like a wildcard; the items it yields
  follow the overlap rules below exactly as wildcard-yielded items do. Patterns over
  bundle names are not supported.
- **Overlap with wildcards** (per type and scope; never a config error, because an
  upstream addition must not break the whole sync):
  - an explicit entry and a wildcard yielding the same name from the same source: the
    explicit entry is used, silently;
  - an explicit entry and a wildcard yielding the same name from a different source:
    the explicit entry wins, the report carries a warning;
  - two wildcards or bundles of the same source yielding the same name (`perl-*` and
    `*-style` both matching `perl-style`): installed once, silently;
  - two wildcards (different sources) yielding the same name: that name is skipped with
    a warning (an already installed copy stays as it is); all other items proceed.
  - "The same name" is the same ignoring case (k135): another source's `foo` beside an
    explicit `Foo` is ignored with the warning, and wildcards of two sources yielding `Foo`
    and `foo` skip both (`rule "Foo" and "foo" offered by *@a and *@b; skipped`).

**Merging sources:** user sources are usable in project configs. Same name: fields from
the user or local config merge *over* the project definition – but a project can never
change what a user-scope item is built from, and every backend field keeps its origin
(k66):

- **Per scope.** The user scope resolves its items – explicit, wildcard and bundle
  entries, and the sources a user bundle names – against the user config's sources
  alone; neither a project's `skilletor.json` nor `skilletor.local.json` can change the
  backend, `ref` or `path` of a user-scope item. The project scope uses the merged map
  (project < user < local).
- **Per field.** In the merged map each backend field (`git`, `url`, `local`) remembers
  the file it came from: `user` for the user config and `skilletor.local.json` (both
  written by the user), `project` for the project's `skilletor.json`. `ref` merges as
  before and is not part of the identity. `path` merges like `ref` (k126): the value of the
  last file that gives one replaces the one below as a whole – a string or a list, never
  concatenated – and a file that gives none keeps it. It has no origin: whichever backend is
  chosen, the source's `path` is applied to what that backend resolves to.
- **Entries without a backend** (k128). An entry needs no `git`, `url` or `local` of its own
  when another file of the merge gives the source one: `{ "ref": "v2" }` or
  `{ "path": ["skills"] }` in `skilletor.local.json` changes only that field of the
  project's source. The rule for each field stays the one above: a backend field from a
  higher file replaces the same field below and sits beside the others (a user's `local`
  beside the project's `git` is author mode, below, with the `git` as its fallback); `ref`
  and `path` are each the last file's that gives one. `ref` is the `git` backend's: it is
  used only when `git` is the chosen backend, and it stays when a higher file gives another
  `git` without a `ref` – a pin is never dropped silently (k88); a higher `ref` replaces it.
  `"ref": null` drops it on purpose (k137): the ref the files below gave is unset, so `git`
  tracks the remote's HEAD, and a file above may set one again (project `v1`, user `null`,
  local `v4` → `v4`). Only `ref` takes `null`; every other field keeps refusing it (k88).
  A source no file gives a backend is a config error naming the source and every file that
  declares it (`<project>/.claude/skilletor.local.json: sources.team needs one of "git",
  "url" or "local"; no other config file gives one (…)`). Per scope as above: a user entry
  without a backend changes the project scope's source only – it is no user-scope source,
  and a user install or bundle naming it is a config error that says so – and with no
  project scope (§3, above) the user config alone must give the backend. `source remove`
  keeps the entry giving the only backend while another file has an entry without one (§7).
- **One resolved backend.** Choosing the backend and checking trust work on one value:
  kind (`git`, `url`, `local`), effective address (a `local` path normalized to an
  absolute real path), and the origin of that field. The choice is author mode's (below):
  `local` if that directory exists, else `git`, else `url`. `sync`, `check`, `status`,
  `trust`, bundle resolution and every other consumer use this one resolver.
- **Trust follows the backend that is used** (§4.3): a backend of user origin is trusted;
  one of project origin needs a trust entry for exactly its kind and address. So a project
  that adds `local` to a user source, or to a project source the user trusted by its `git`
  URL, gets a trust request for the local path instead of silently switching the
  backend; and when a user's `local` directory is missing and the project's `git` is the
  fallback, that fallback needs trust of its own. Trust never carries over when the
  chosen backend switches (a `local` directory appearing or disappearing). An untrusted
  backend is neither fetched nor rendered.

**Author mode:** if a source has a `local` field and the directory exists, it is read
directly from there (no fetch, no cache); otherwise `git`/`url` applies. Typical setup:
the project config defines `shared` via `git`, and the author's user config adds
`"shared": { "local": "~/dev/skills" }`. You edit in the checkout and push via git; all
projects on the machine pull it in on the next check. There are no hardlinks – installed
files are build artifacts.

## 4. Sources

### 4.1 Source layout (convention, no manifest required)

```
skills/<name>/SKILL.md[.njk] + any accompanying files
agents/<name>.md[.njk]
rules/<name>.md[.njk]
snippets/…                 # for includes only, not installable
bundles/<name>.yaml|.yml   # optional: named item sets with var defaults (§15)
skilletor.json             # optional: { "description": "…", "vars": { defaults } }
.claude/skills/<name>/SKILL.md[.njk] + any accompanying files   # the Claude project layout,
.claude/agents/<name>.md[.njk]                                  # read last, best effort (below)
.claude/rules/<name>.md[.njk]
```

An agent or rule is one file, `<name>.md` or `<name>.md.njk`. **Both for one name is an error
of that item** (k100), scoped like a bundle's `.yaml` beside its `.yml` (§15.4): the scan
goes on, and every other item – another type's item of that name included – is offered as
usual. The catalog holds the item once, with the error naming both files (`both
agents/x.md and agents/x.md.njk exist`); `available` lists it with that error (an `error:`
line, `error` in `--json`), `install` of it fails before editing the config, and `sync` –
whether an explicit entry, a wildcard or a bundle declares it – warns with the error and
builds nothing for it, so an installed copy stays (§6.6). The name counts as found: a
`.claude/` item of that name is skipped as below. Under `.claude/` the pair is no error: the
first of the two, `<name>.md`, is taken silently.

**One name ignoring case** (k135). Names equal ignoring case are one name within a type, on
every platform: `skills/Foo` and `skills/foo`, `agents/Bar.md` and `agents/bar.md.njk`
install into one directory or file on a case-insensitive file system (macOS, Windows), and a
lock must be the same everywhere. Such a group is an error of each of its spellings – a
config names one of them exactly – scoped like the pair above: the error names every
directory (a skill) or file (an agent or rule) in sorted order and why (`found in 2
directories, names equal ignoring case: skills/Foo and skills/foo`; `both agents/Bar.md and
agents/bar.md.njk exist, names equal ignoring case`), the item's files are all of theirs,
and every other item is offered. The comparison is k127's (`path`, below). A `plugin.json`
skill, whose duplicate fails the scan, does so for a name found ignoring case as well; a
`.claude/` item whose name its type already has ignoring case is skipped silently, and two
spellings within `.claude/` are this error.

Inside a skill the same holds for any file (k113): `f` beside `f.njk` – `SKILL.md` and
`SKILL.md.njk`, `scripts/x.sh` and `scripts/x.sh.njk` – both install as `f`, so the skill
carries an error naming every such pair in sorted order (`both skills/x/SKILL.md and
skills/x/SKILL.md.njk exist; both skills/x/scripts/x.sh and skills/x/scripts/x.sh.njk
exist`), and `available`, `install` and `sync` treat it as above. `f.njk` beside
`f.njk.njk` is no pair: they install as `f` and `f.njk`. While `SKILL.md` is in a pair the
skill has no description; a companion's pair leaves `SKILL.md`'s. It holds for a
`plugin.json` skill and under `.claude/` alike: within one skill directory there is no item
to prefer, only an ambiguous file.

**Claude plugin repos** (`.claude-plugin/plugin.json` with a `skills` field) are read as
sources too. `skills` is a path or an array of paths, relative to the source root. A path
whose directory holds a `SKILL.md[.njk]` is one skill; any other directory is scanned one
level deep like `skills/`. The skill's name is its directory's basename. These skills are
added to the ones found under `skills/<name>/`; the same directory reached both ways counts
once. Everything else in the plugin (`agents`, `commands`, `hooks`, MCP servers) is ignored.
Errors make the source unresolvable (§6.1): a path that is absolute, contains `..`, is a
symlink (dangling included), does not exist, is not a directory, or is the source root
itself (`""`, `.` – its name would be the cache directory's); two different directories yielding the same skill name,
ignoring case (k135: `skill "Foo" found twice, names equal ignoring case: skills/foo and extra/Foo`);
`plugin.json` that is not valid JSON or whose `skills` is neither a string nor an array of
strings. A `plugin.json` without `skills`, or whose top level is not an object, is ignored.

**Claude project layouts** (k96). A project that keeps its skills, agents and rules where
Claude Code reads them – `.claude/skills/<name>/`, `.claude/agents/<name>.md[.njk]`,
`.claude/rules/<name>.md[.njk]`, committed – is a source too (`skilletor add Getty/karr`).
Names come from the path as above; every item installs as `skills/<name>/`,
`agents/<name>.md`, `rules/<name>.md`, whatever its source path, and renders, converts
(§14.7, §14.8) and includes (§5, against the source root) like a published one. Precedence:
`skills/`, `agents/`, `rules/`, then the `plugin.json` skills, then `.claude/`; a `.claude/`
item whose name its type already has is skipped silently (a repository often keeps an
installed copy of its own skill there). `.claude/` is **best effort**: what the published
layout rejects there – a symlink at `.claude`, at `.claude/<type>`, at an item or at any
file inside a skill, an unreadable entry – skips that directory or item and never fails the
scan; nothing is followed. A source that scans today scans the same with a `.claude/` tree
added. skilletor's own installed copies there are not offered: a skill directory whose
`.gitignore` is skilletor's (§6.4) and a `.local.` agent or rule are what a sync in that
project wrote from other sources, not the project's own items; git ignores them there, so a
`local` checkout offers what its `git` clone does. A skill's own, different `.gitignore` is
a file of the item like any other (replaced by skilletor's while `gitignore` is on, §6.4).
Bundles under `.claude/`, `.agents/skills` (the Codex layout) and `share/` are not read.

**Skills elsewhere: a source's `path`** (k126). A repository that keeps its skills neither
in `skills/<name>/` nor listed in a `plugin.json` offers nothing above, without an error:
NousResearch/hermes-agent has `skills/<category>/<name>/SKILL.md` and
`optional-skills/<category>/[<sub>/]<name>/SKILL.md`, and `skills/` is read one level deep.
The source entry's `path` (§3) says where its skills lie – it is not a new source root, and
nothing of the layout above is expected beneath it:

- **Descent.** Each path is walked down to any depth. A directory holding `SKILL.md[.njk]` is
  one skill and is not searched further – a `SKILL.md` beneath it is a file of that skill,
  never a second item; any other directory is walked. So a path may be the whole of `skills/`,
  one category (`skills/research`) or a single skill (`skills/research/arxiv`); what lies
  between the skills (`skills/<category>/DESCRIPTION.md`, `skills/index-cache/*.json`) is no
  item.
- **The skill.** Its name is its directory's basename, and it is built like every other
  skill: its files, its description, the `f` beside `f.njk` error (k113) and its install
  path `skills/<name>/`, whatever its source path.
- **Refusals.** Each path gets those of a `plugin.json` skills path, and they make the source
  unresolvable (§6.1) the same way: absolute, contains `..`, a symlink at the path or above it
  (dangling included), does not exist, is not a directory, or is the source root itself
  (`source hermes: "path" does not exist: moved-skills`). The first, second and last need no
  file system and are config errors already (§3); the scan checks them again.
- **On the way down** nothing is followed and nothing fails: a symlinked entry (a directory, a
  file, a dangling link) and a dot-directory that is not itself a skill (`.git`, `.github`)
  are passed over silently. A path naming a dot-directory is walked. Inside a skill directory
  the rules of every skill hold unchanged: a symlink there fails the scan (§9).
- **Installed copies** (k129) are passed over as in `.claude/`: a skill directory whose
  `.gitignore` is skilletor's (§6.4) is no item and is not read further, wherever the walk
  meets it – a `path` into a project's `.claude/skills` offers what a clone of it does.
- **One name, two directories** is an error of that item, like an agent's `x.md` beside its
  `x.md.njk` (k100): the catalog holds the name once, with an error naming the directories in
  sorted order (`found in 2 directories: optional-skills/research/arxiv and
  skills/research/arxiv`), `available`, `install` and `sync` treat it as above, and every
  other skill is offered. This differs from `plugin.json`, where it makes the source
  unresolvable, on purpose: that file is the repository's own list, a `path` reads a foreign
  repository as it is, and an addition upstream must not take the whole source down. The same
  directory reached through two overlapping paths (`skills` and `skills/research`) counts
  once. Names equal ignoring case are one name (k127): `a/Foo` and `b/foo` install into one
  directory on a case-insensitive file system (macOS, Windows), so they are this error on
  every platform and a lock stays the same everywhere. Each spelling is an item of its own
  carrying it (`found in 2 directories, names equal ignoring case: a/Foo and b/foo`), since a
  config names one of them exactly.
- **Instead of, not in addition.** `path` replaces the item scan of that source: no
  `skills/<name>/`, `agents/`, `rules/`, `plugin.json` or `.claude/` items, and `bundles/` is
  not read (§15.1) – a source with a `path` offers skills only. `skilletor.json` at the source
  root is still read (description, var defaults). To get both from one repository, add it
  under two names: one address, one cache (§4.4).
- `plugin.json` skills paths stay one level deep: going deeper there would change what
  existing sources offer to a wildcard.

The whole repository is still fetched (a shallow clone, §4.4); `path` narrows the scan, not
the checkout.

Known public sources as examples: `skilletor add anthropics` (→ `anthropics/skills`, flat
`skills/`), `skilletor add obra/superpowers` (flat `skills/`), `skilletor add mattpocock`
(→ `mattpocock/skills`, skills nested by category, listed in its `plugin.json`),
`skilletor add NousResearch/hermes-agent` with `"path": ["skills", "optional-skills"]` set
on the entry (skills nested by category, one or two levels deep, no `plugin.json`).

The catalog (`skilletor available`) is built by scanning this layout; name and
description come from the items' frontmatter. The same scan expands a wildcard
(`*@source`, §3) at sync time: every catalog item of the wildcard's type is declared.

### 4.2 Shorthand resolution for `skilletor add [name] <spec>`

Resolution happens **once, at add time**; the config always stores the explicit form.
Hooks never guess or probe.

| `<spec>` | resolves to |
|---|---|
| `/path`, `./path`, `~/path` | `local` |
| `https://…`, `git@…`, `ssh://…` | unchanged but for a lower-case scheme; `.tar.gz`/`.tgz` → `url`, otherwise `git` |
| `transport::address` (`codecommit::us-east-1://my-repo`) | `git`, exactly as written (git's remote-helper form) |
| `Getty` (single word) | `git: https://github.com/Getty/skills` |
| `Getty/repo` (first segment has no dot) | `git: https://github.com/Getty/repo` |
| `github:Getty/repo` | as above (manage-skills compatibility) |
| `github.com/u`, `gitlab.com/u`, `codeberg.org/u`, `hf.co/u`, `huggingface.co/u` | `git: https://<host>/u/skills` |
| the same hosts with `u/repo` | `git: https://<host>/u/repo` |
| `[https://]github.com/u/repo/tree/<ref>` (a GitHub browser link; `…/releases/tag/<ref>`, `…/commit/<ref>`; `u/repo/…` and `github:u/repo/…` alike) | `git: https://github.com/u/repo` with `ref: <ref>` |
| `[https://]github.com/u/repo/tree/<ref>/<dir…>` (a link into a directory) | the same with `path: <dir…>` (§3) |
| GitLab, Codeberg, Hugging Face links (below) | the same for their own link shapes |
| `host.tld` or `host.tld/` | `https://host.tld/skills` – probe below |
| `host.tld/path` | `https://host.tld/path` – probe below |

Empty path segments are skipped, so a missing or empty repo segment means the default repo
in every git shorthand (k104): `Getty/`, `github:Getty/`, `github.com/Getty/` →
`https://github.com/Getty/skills`; `github:Getty//karr` → `https://github.com/Getty/karr`.

A scheme and `github:` match in any case (k109). The stored address has a lower-case scheme,
host and path as written (`HTTPS://Host/x.tar.gz` → `url: https://Host/x.tar.gz`,
`GitHub:Getty` → `git: https://github.com/Getty/skills`). A first segment without a dot is
a GitHub owner, which cannot contain `:`, so any other `word:` prefix (`gitlab:u/r`,
`HTTPS:/host`, `localhost:8080`) is an error naming the spec, the prefix and the supported
forms, never a stored `https://github.com/gitlab:u/r`. A colon after a dotted host is its
port or userinfo (`host.tld:8080/x`, probed); scp-like addresses (`git@host:path`) and local
paths keep theirs.

An empty or whitespace-only spec is an error naming the spec and the supported forms (k111),
never a stored `https://github.com//skills`. An owner of whitespace only is as empty as none:
`github: /karr` and `github.com/ /karr` are the same `expected …owner[/repo]` error as
`github:/karr` and `github.com/`.

A shorthand is never stored or probed when no address could serve it (k117); each case is an
error naming the spec and the offending part, before anything is probed, written or trusted:

- A GitHub owner (`github:owner`, `owner[/repo]`, a bare `owner`, `github.com/owner`) takes
  ASCII letters, digits and `-`; a GitHub repo also `.` and `_` (`github:gitlab:u`,
  `Getty/re:po`, `@`, `a b`, `___` are errors). Another known forge's rules differ, so its
  owner and repo are only refused for whitespace, a control character, `:` or `@`
  (`gitlab.com/group.name/sub_repo` stays valid).
- A colon after a dotted host starts its port, which is a number: `mydir.com:8080/x` is
  probed as before, `github.com:Getty/karr` (an scp-like address missing its `git@`) is an
  error.

A repo segment of whitespace only is skipped like an empty one: `github:Getty/ /x` →
`https://github.com/Getty/x`. An explicit `scheme://` address of any scheme is kept as
written for `git` (`https://github.com//skills`, `codecommit://my-repo`, `foo://bar`): git
and its remote helpers decide what it can fetch, so an unknown scheme fails at fetch with
git's own error, never at `add`. `.tar.gz` and `.tgz` match in any case
(`https://host/X.TAR.GZ` is a `url`), and a `url` must still be `https://` (k110).

git's remote-helper form `<transport>::<address>` (k118) – a transport of a letter, then
letters, digits, `+`, `.` or `-`, then `::` and a non-empty address – is a `git` source kept
exactly as written and never probed. It is recognised before every other form but a local
path, as git looks for `::` first. git runs `git-remote-<transport>` with the address: the
transport names that program, looked up as written, so it keeps its case where a scheme is
lower-cased (`CodeCommit::…` stays), and the address is the helper's to read
(`hg::HTTPS://Host/x` and `hg::https://host/x.tar.gz` stay as written, both `git`). Its name
is its address's: an explicit or scp-like address is named as one
(`codecommit::us-east-1://my-repo` and `codecommit::us-east-1://profile@my-repo` → `my-repo`,
as `codecommit://profile@my-repo`; `hg::https://host/team/tools` → `tools`), any other by
its path as a git repo (`testgit::/srv/repo.git` → `repo`). A single colon
(`codecommit:us-east-1://my-repo`), `codecommit::` without an address and a transport that
does not start with a letter or holds another character (`1helper::x`, `my_helper::x`) stay
unknown prefixes; `github::Getty` names a helper `github`, not the `github:` shorthand. Being
probe-free, the form is allowed in a bundle entry (`x@codecommit::us-east-1://my-repo`,
§15.6).

A GitHub browser link (k119) – `github.com/<owner>/<repo>/tree/<ref>`, with or without
`https://`, scheme and host in any case, a trailing `/` allowed – is the repository at that
ref, never probed: `https://github.com/Getty/karr/tree/main` → `git:
https://github.com/Getty/karr`, `ref: main`, named after the repo (`karr`; a default repo its
owner, as above). Owner and repo take GitHub's characters (k117); the ref goes through config
load's check of a `ref` (§3) before anything is written (k110: `…/tree/-x` and `…/tree/main~1`
fail with load's words). A link into a directory – `…/tree/<ref>/<dir…>`, refused until k126 –
is the repository at that ref with its skills beneath that directory: what follows the ref
becomes the source's `path` (§3, §4.1), one `/`-joined string
(`https://github.com/NousResearch/hermes-agent/tree/main/optional-skills` → `git:
https://github.com/NousResearch/hermes-agent`, `ref: main`, `path: optional-skills`), blank
segments skipped and a trailing `/` dropped as elsewhere, and it goes through config load's
check of a `path` before anything is written (k110: `…/tree/main/a/../..` fails with load's
words). The name is still the repository's, so a second directory of one repository is added
under a name of its own (`skilletor add <name> <link>`), or by editing `path` into a list.

Every link to a known forge is read so (k125), whether written as `https://…`, as `<host>/…`
or – GitHub – as `github:<owner>/<repo>/…` or `<owner>/<repo>/…`:

- **Query and fragment** are the page's – a view or heading anchor; a forge escapes both in a
  ref and a path – and are cut from every such link, a repository link too
  (`https://github.com/Getty/karr#readme`, `Getty/karr?tab=readme-ov-file` →
  `https://github.com/Getty/karr`). An explicit `https://` repository link is otherwise kept
  as written – its case, a trailing `/` and `.git` included.
- **Escapes.** The ref and each segment of the path are `%`-decoded, segment by segment, after
  the link is split at `/`: `…/tree/main/my%20skills` → `path: my skills`, and `%2F` keeps a
  `/` inside one segment (`…/tree/feature%2Fx/skills` → `ref: feature/x`, `path: skills`). A
  `%` that does not start a valid escape is an error naming the segment.
- **Which page.** What follows the repository decides:

  | Forge | Repository | Ref (+ `path`) | Ref only | File link (error) |
  |---|---|---|---|---|
  | GitHub | `<owner>/<repo>` | `tree/<ref>[/<dir…>]` | `releases/tag/<tag>`, `commit/<sha>` | `blob/…` |
  | GitLab | every segment before `/-/` (nested groups) | `-/tree/<ref>[/<dir…>]` | `-/commit/<sha>`, `-/tags/<tag>`, `-/releases/<tag>` | `-/blob/…`, `-/raw/…` |
  | Codeberg | `<owner>/<repo>` | `src/branch\|tag\|commit/<ref>[/<dir…>]` | `releases/tag/<tag>`, `commit/<sha>` | `raw\|media/branch\|tag\|commit/…` |
  | Hugging Face | `[datasets/\|spaces/]<owner>/<repo>` | `tree/<ref>[/<dir…>]` | `commit/<sha>` | `blob/…`, `resolve/…`, `raw/…` |

  A file link is an error naming the repository and the tree link that pins its ref (`a
  GitHub file link; a source is a repository, not a file: add <repo>, or <repo>/tree/<ref> to
  pin ref "<ref>"`); a tree link without a ref, a release link without a tag and a commit
  link without a commit name the repository to add. Any other page – `issues`, `pulls`,
  `releases`, `wiki`, a segment no shape above has (`Getty/karr/extra`, which dropped
  `extra` until k125) – is an error naming it and the repository (`a GitHub "issues" page is
  not a source; add https://github.com/Getty/karr`), never a source tracking HEAD and never
  an address kept for git to refuse at fetch.

A link cannot tell a ref with `/` (`feature/x`) from a directory: the segment after `tree` is
the ref and anything after it the path, so `…/tree/feature/x` is stored as `ref: feature`,
`path: x` – for such a ref write its `/` as `%2F` (`…/tree/feature%2Fx`), or add the
repository and set `ref` (and `path`) by hand. Only these hosts' `https://` links are read
this way; `http://github.com/…`, `www.github.com` and any other host keep their result above,
and a forge's tarball (`…/archive/….tar.gz`) stays a `url`.

**Probe for generic hosts:** first `git ls-remote <url>`; if that does not respond,
`HEAD <url>.tar.gz`. The first hit decides `git` vs. `url`; no hit → error listing both
attempted addresses.

If `[name]` is omitted, it is derived, lowercased and reduced to `a-z0-9-` (k101): a git spec
naming a repo other than the default gives the repo's name, `.git` stripped (`Getty/karr`,
`github:Getty/karr`, `https://github.com/Getty/karr.git`, `git@github.com:Getty/karr.git` →
`karr`; `gitlab.com/u/tools` → `tools`; in an explicit URL the repo is the last path
segment); a default-repo spec gives the owner (`Getty`, `Getty/skills`,
`https://github.com/Getty/skills` → `getty`; `gitlab.com/u/skills` → `u`); a probed generic
host and a `url` give the hostname, a local path its directory name. The default repo name
is `skills` everywhere. A spec that leaves nothing that way (`/`, `~`, a directory or repo
named without an ASCII letter or digit) gives `source` (k95). A `[name]` given must be a
valid source name (§3), else `add` fails before resolving the spec. Names are stored, so an
existing config keeps its names.

**`add` never replaces a source** (k101). Only the config `add` writes to is checked. If it
already has a source by that name with the same backend and address (`git`/`url` compared as
identities, §15.6; `local` as the directory it names), the entry stays as written – `ref`, a
`local` override and every other field kept, the file not rewritten – and `add` still trusts
it and syncs (`source karr already added (…), kept as is`). Another backend or address is an
error before anything is written or trusted (exit 1, config byte-identical) naming the
existing address and the ways out: another name (`skilletor add <name> <spec>`) or
`skilletor source remove <name>` first. A kept entry goes through config load's own check of
a source (§3) as written, before it is trusted (k116): one load refuses (a hand-written
`"ref": ""` or `"ref": "-x"`, an unknown key) is never kept – exit 1, nothing trusted, no
sync, config byte-identical – and the error quotes load's own words for it and the ways out:
fix the entry by hand, or `skilletor source remove <name>` (`cannot add <spec>: <file>:
sources.karr.ref "" must not be empty (omit "ref" for the remote's HEAD); nothing was
changed. Source "karr" there already has this address: fix its entry by hand, or remove it
(skilletor source remove karr).`). A spec that pins a ref (a GitHub tree link, k119) keeps
such an entry only at that ref – keeping it at another would drop the ref asked for: an
entry without a `ref` or with another is an error before anything is written or trusted,
naming both refs and the ways out (`source "karr" in <file> is git https://github.com/Getty/karr
with no ref, not ref "main"; nothing was changed. Set its "ref" by hand, add it under another
name (…) or remove the source first (…).`). A spec without a ref keeps an entry's `ref`, as
before. A spec that names a path (a link into a directory, k126) is treated the same way,
after its ref: it keeps such an entry only with that `path` – written as a string or a list of
one, compared by segments (`./skills/` is `skills`) – since keeping an entry without one would
offer the whole source layout, and one with another path what lies elsewhere. An entry
without a `path`, with another or with a longer list is an error before anything is written
or trusted, naming both and the ways out (`source "karr" in <file> is git
https://github.com/Getty/karr with path "skills", not path "skills/research"; nothing was
changed. Set its "path" by hand, add it under another name (…) or remove the source first
(…).`). A spec without a path keeps an entry's `path`. `add` has no option for either field:
a `ref` or `path` no link carries is written into the entry by hand.

**`add` writes only what config load takes** (k110). The source definition a spec resolves
to goes through config load's own check of a source (§3) before the config is read or
written and before any trust. An explicit address is kept verbatim, so a `.tar.gz`/`.tgz` one that is not
`https://` (`http://…`, `file://…`, `ssh://…`, `git@host:….tar.gz`) resolves to a `url`
load refuses: `add` fails with exit 1, config byte-identical, naming key, value and rule
(`cannot add http://host/x.tar.gz: sources.host.url "http://host/x.tar.gz" must be an https://
URL; nothing was changed`), also when that config already has the same address by hand
under that name (never kept and trusted). A link's `ref` (k119) and `path` (k126) go through
the same check. A bundle entry naming such an address is an error
of that bundle (§15.4, k115), so the bundle prompt never offers it (§15.6).

### 4.3 Trust

- Sources the user adds themselves (`skilletor add`, their own user config) are trusted
  – `add` is the act of trust.
- Sources that only appear in a project config (a cloned repo) are **not** pulled
  automatically. The report and the hook name the source and the backend that would be
  used (§3, merging sources) – `untrusted source X (local /path)`, with `skilletor trust X`
  as the fix; `--json` carries `kind` and the address. `check` names it too
  (`trustRequests`, with the scope), so `SessionStart` names it in every session until it
  is trusted, without a sync and without fetching anything (k70). The
  confirmation (name + backend kind + address) lives in `~/.claude/skilletor/trust.json`;
  if the project changes the address – or the backend in use switches to another one of
  project origin – it lapses. Entries written before k66 (name + URL) keep counting for a
  `git` or `url` backend with exactly that URL, never for a `local` one.
- Trust binds no `ref`, so a `git` address or `ref` starting with `-`, and a `ref` with what
  `git check-ref-format` forbids per character (whitespace, control characters,
  `~ ^ : ? * [ \`, `..`, `@{`), is a config error naming file, source and key; `add`
  refuses a spec starting with `-` (k85).
- Trust binds no `path` either (k126): a project may narrow or widen which directories of a
  trusted source are scanned, as it may move its `ref`. A `path` cannot leave the source –
  absolute, `..` and a symlink are refused (§3, §4.1) – so it reaches nothing trust did not
  already cover.
- Trust means code execution: Nunjucks is not a sandbox. This is the same trust level as
  installing a plugin, and the README says so.

### 4.4 Fetch and check

| Kind | `resolve` | `check` (cheap) |
|---|---|---|
| `git` | Shallow clone/fetch into the cache; auth = the user's git setup | a SHA pin vs. the commit the last sync read (§14.3), offline when they match; else the commit `git ls-remote <url>` lists for `ref` vs. that commit – the ref `git fetch` takes (git's rev-parse order: a tag before a branch of the name), an annotated tag peeled to its commit (k75); none, or nothing named `ref`: changed |
| `url` | HTTPS-only, `.tar.gz`, conditional GET with the ETag the cache holds | `HEAD` + comparison with the ETag the last sync read |
| `local` | read directly | not applicable – always re-rendered |

A `url` update is extracted into a staging tree and replaces the cache only after a complete
extraction; a failed download, decompression or extraction keeps the last good cache and
its version, with one warning (k68). An unsafe archive is rejected; the source then counts
as unresolvable and keeps its items (§6.1). A run killed while swapping the trees can leave
the last good cache only in its backup; the next run that takes the sync lock puts it back
(§6.5, k74).

The `url` cache keeps the version of its tree with the tree (k82): `.skilletor-version` at
its root (the ETag, or the archive's sha256 when the server sends none), written into the
staging tree before the swap, so tree and version are only replaced together – the backup,
its restoration and the sweep move both. The If-None-Match, the version a 304 reports and
the label of a fallback to the cache are the cache's, never the lock's: `available` and
`install` resolve too and may replace the cache between syncs, so the lock can lag behind
it. A cache without the file (written by skilletor ≤ 0.3.0) has no known version: its
first fetch is unconditional, a fallback to it offline is labelled `unknown`. The file's
first line is the format of the tree (k107), `format 2` since an entry's executable bit is
kept (k99, §5); a cache of an earlier format – a file holding the version alone, skilletor
≤ 0.4.1 – has no known version either, so its next fetch extracts it anew. An archive
entry of that name is not extracted. The file belongs to no item (§4.1): a scan reads only
the layout's own paths at the source root.

The git cache is kept per URL and ref; an unpinned source uses the URL alone, so two pins
of one URL never share a checkout, and caches written before 0.3.1 are not reused for an
explicit ref (the first resolve fetches again; offline, that source counts as unresolvable
and keeps its items, §6.1). Offline, a SHA pin is served from cache only if the cached
commit is the pin; a ref shorter than a full SHA that names no other commit there (a tag or
branch named like a date) is taken as a name (k69). Names with one URL and ref share the
cache and a sync's one fetch of it (§6.1, k83), whatever their `path` (§3): each name scans
that one tree with its own. Git gets the address and the ref after `--`,
never as an option (k85). A git killed midway (a hook timeout, a crash) can leave its lock
files in the cache; the next run that takes the sync lock removes them once stale (§6.5, k84).
A cache it was creating – a `.git` that `git init` never finished, a repo without `origin` or
without its fetch refspec (k92) – the next resolve completes before it fetches, keeping its
objects; git never takes a repository above the cache for it, and one without a commit is no
cache to fall back to (k90). A git killed inside `reset --hard` leaves the checkout partly at
the next commit while HEAD, and so the version, names the old one: a fallback brings the
checkout back to exactly HEAD's files without the network, or refuses the cache when it
cannot, and every resolve removes after its reset each file the commit does not track, so
nothing the killed run wrote outlives it (k92).
Every git skilletor runs – in a cache, `ls-remote`, a question about the project (§6.4) – drops
git's repository-local variables (`git rev-parse --local-env-vars`: `GIT_DIR`, `GIT_WORK_TREE`,
`GIT_INDEX_FILE`, …) but the command-line config, as git does for a submodule, so it acts on the
repository at its directory, never on one an exported `GIT_DIR` names (a git hook, k91).

## 5. Templating

- **Opt-in by extension:** `X.njk` is rendered by Nunjucks and installed as `X`.
  Everything else is copied byte for byte (skills with their own `{{ }}`/`{% %}` stay
  intact).
- **Executable bit** (k99): a skill's file installs executable when its source file is –
  `run.sh` and `run.sh.njk` alike – so a skill can tell the model to run `scripts/x.sh`.
  Only the owner's bit counts, the one git records (for a `url` source the archive entry's
  mode, for a `local` one the file's); the file is created `0777` or `0666` less the umask,
  so its other bits are the user's, not the source's. An agent or rule is one Markdown file
  its harness reads, never runs: it installs without the bit, as does every file skilletor
  generates (a Codex agent's TOML, the rules file, a skill's `.gitignore`). How a sync and
  `check` treat the bit: §6.2.
- Autoescape off (Markdown). Undefined variables are an error (`throwOnUndefined`), so
  typos do not silently produce empty skills.
- Includes/imports/macros resolve relative to the root of their source and may not
  leave it.
- Render context is constructed lazily on the first `.njk` file of an item and reused for
  its remaining templates (k161), including companions of a plain main file. Plain items
  copy without OS username lookup. No fallback username is invented; template context
  failures retain the whole-item error/keep behavior.

**Context:**

| Variable | Contents |
|---|---|
| `vars.*` | merged: source defaults < bundle vars (§15, bundle items only) < user < project < local |
| `project.dir`, `project.name`, `project.git_remote` | project scope only |
| `scope`, `target.dir` | `user`/`project`, target root |
| `host.name`, `host.os`, `user.name`, `user.home` | instance |
| `item.name`, `item.type`, `item.source` | the item itself |
| `harness` | `claude` or `codex`: the harness this copy is rendered for (§14) |

Deliberately excluded: `env.*` (otherwise secrets end up in files) and the git branch
(would re-render on every switch).

**Empty render = not applicable:** if an item's main file is a template – `SKILL.md.njk`
for a skill, `<name>.md.njk` for an agent or rule – and its rendered output is
whitespace-only once a leading YAML frontmatter block (`---` … `---`, optionally after
leading whitespace) is removed, the item does not apply to this scope. So a rule whose
`paths:` frontmatter survives but whose body is fully gated by `{% if vars.x %}` counts
as empty. Such an item is skipped as a whole: nothing is written (for a skill, none of
its other files either), an installed copy is removed via the lock, and the report lists
it as skipped – neither an error nor a warning. A main file that is not a template is
never treated this way, even if it is empty. A render error stays an error (§6.6). Vars
can therefore switch individual items on and off per user, project or local config.

## 6. Engine

### 6.1 `sync` pipeline (per scope, user before project)

1. Load, merge, validate config.
2. Resolve sources (in parallel) → local directory + version per source. A run resolves each
   backend once, for every name and scope that uses it, so two gits never work one cache at
   once; every name of one `url` shares its one conditional GET, which sends the ETag the
   cache holds (k83, k82).
3. Expand wildcards against each resolved source's catalog (overlap rules in §3), then
   **build each declared item in memory** (render or copy). An item whose main template
   renders empty (§5) is marked skipped instead; its installed files are removed in step 4.
4. Compare output against disk and lock; write only differences (atomically:
   temp file + rename); remove files the item no longer contains.
5. Delete items no longer declared, per the lock.
6. Write the lock, the gitignore blocks (§6.4) and the plugin requirement in a project's
   `.claude/settings.json` (§6.8), emit the report.

**Unresolvable sources keep their items:** when a source cannot be resolved or scanned
(offline without cache, untrusted, broken layout), every locked item it provided stays
untouched – for explicit entries and for everything previously installed through a
wildcard over that source alike. Deletion only follows from a successful resolve.

**Render-and-compare:** there is no invalidation logic. Every run renders everything and
diffs the output; changed variables, snippets, and local checkout edits take effect
automatically as a result.

### 6.2 Lock

`~/.claude/skilletor.lock.json` or `<project>/.claude/skilletor.lock.json`:

```json
{ "skills/perl-moo": {
    "source": "shared", "version": "git:ab12cd3",
    "files": { "skills/perl-moo/SKILL.md": "sha256:…", "skills/perl-moo/reference.md": "sha256:…" } },
  "rules/k8s": {
    "source": "shared", "version": "git:ab12cd3", "files": {}, "skipped": "renders-empty" } }
```

A `files` key is a path relative to the root its lock key belongs to, not to the item: for the
unprefixed Claude keys that is the scope's `.claude/` directory (`skills/perl-moo/SKILL.md`,
`agents/.local.reviewer.md`), for another harness's key (`codex:…`, `hermes:…`) that
harness's root. So the lock names every file a sync may overwrite or delete without knowing
the item's layout.

An existing lock must be a JSON object whose entries are non-array objects (k222).
A null, scalar or array entry is refused with a `LockError` naming the entry; corrupt
inventory is not silently filtered. Each entry must also contain a non-null, non-array
`files` object whose values are strings (k236), before ownership or serialization uses it.
Empty maps and arbitrary string hashes remain valid; no hash-prefix or path validation is
implied. Other historical/unknown-harness object fields remain lenient, and existing `via`
validation keeps its error precedence.

An item that rendered empty (§5) keeps a lock entry with no files and
`"skipped": "renders-empty"`. It owns no path, so a file someone else put at its target
is left alone (no conflict, `--force` irrelevant). The entry lets `status` report the
skip without rendering (status stays offline and read-only), and it is kept like any
other entry while its source cannot be resolved.

**A sync that fails midway** (k71) – a write error (`EACCES`, `ENOSPC`, a failing rename)
after some files landed – still leaves a lock that owns them: the old lock, plus every file
the run wrote or adopted under its item, marked `"partial": true`. Everything the run did
not reach keeps its old entry. A retry thus recognizes skilletor's own output instead of
reporting it as a conflict; `check` counts a partial entry as drift (§14.3), so the next
session retries, and `status` marks the item `(partial: the last sync stopped midway)`
(`partial` in `--json`). The first complete apply of the item drops the marker and reports
it as updated. A run that fails before its first write leaves the lock untouched.

**The executable bit (§5) is no lock state** (k99): a file's hash is of its bytes only, and
`check` counts no mode. A sync compares the bit like the bytes (render-and-compare, §6.1):
a file whose bytes match but whose bit does not is rewritten and its item reported as
updated – never as an overwritten local edit, since no bytes of the user's are lost. A mode
change in a source moves its version (a commit, a new archive; a `local` source is always
re-rendered), so the source test of §14.3 sees it; a `chmod` of an installed file is like
a local edit, which `check` does not see either – it reads no installed files but a held
item's (§14.3) – and the next sync that runs undoes it. A hash over bytes and mode would have made every file an
earlier version installed read as locally edited in the first sync. What an earlier version
installed gets its bits in the first session after the upgrade (k107): the render format in
the render-inputs record (§14.3) moved with k99, so `check` counts every scope in use once,
and the sync it starts re-renders from each source as it stands – a git cache and a `local`
source always held the bits, so no git cache is fetched anew for it. A `url` cache an
earlier version extracted is of an earlier format (§4.4): that sync's GET is unconditional
and extracts the archive anew, bits and all; served offline instead, the cache counts as
one of unknown version, so `check` counts its source until a download succeeds. Once a sync
has recorded the new format, no further sync runs for it.

### 6.3 Ownership and coexistence with your own files

- If a target path exists that is **not** in the lock (a hand-written skill, a
  manage-skills link), it is never overwritten → conflict in the report; `--force`
  overwrites it with the render. The one exception: an `"into": "plugin"` item (lock key prefix `plugin:`,
  project scope only, §3) adopts without `--force` a file at one of its exact output paths
  whose bytes – on POSIX, and its executable bit – equal the render, reported `adopted`; a
  link there stays a conflict, and since the lock then owns these committed files, a later
  `uninstall` deletes them like any owned file. A conflict blocks the **whole item** (k67):
  none of its files is written or removed, and an installed copy stays as it was (files and
  lock entry) – so a hand-written or linked skill of the same name never gets skilletor
  files mixed into it.
- **Links.** skilletor never writes or deletes through a symbolic link at or below the
  item's own path. A skill directory `skills/<name>` (or a directory inside it) that is a
  link is a conflict even when the lock owns files in it; `--force` removes the link
  itself – its target stays untouched – and installs the item as a real directory. A
  linked file the lock owns is replaced as a file (the link, not its target); one it does
  not own is an ordinary conflict. Links above the item's path (`~/.claude/skills` or
  `~/.claude/agents` linked into a dotfiles checkout) are the user's setup and are written
  through as before. Every path of an item is checked before its first write. A directory
  where the item has a file is a conflict even with `--force` – skilletor never deletes a
  directory tree it does not own; the report says so (`skills/foo/SKILL.md is not a file
  (move or remove it yourself; --force leaves it)`, `notFile` in the JSON report). Files
  of an undeclared item that sit behind such a link are left in place with one warning,
  and the lock drops the entry.
- Installed agent and rule files carry the prefix `.local.` (§6.4):
  `agents/.local.<name>.md`, `rules/.local.<name>.md`; a nested rule prefixes its file
  name (`rules/lang/.local.perl.md`). Such an item still claims its **plain** path: a
  foreign file at `agents/<name>.md` / `rules/<name>.md` is a conflict (two agents would
  carry the same name otherwise); `--force` removes that file and installs the prefixed
  one. When the foreign file turns up after the item was installed, the conflict is
  reported and the installed item stays as it was (files and lock entry). Skills keep
  their directory name – it is the skill's name.
- The user's own skills/agents/rules sit untouched next to the managed ones.
- If a managed file diverges from the lock hash (edited locally), the source wins; the
  report names the overwritten file – unless the item's target keeps local edits (below).
- **Held: local edits kept** (k309). On a target `keepLocalEdits` (§3) names – Hermes by
  default, whose agent and curator patch the skills they use – an installed item a file of
  whose lock entry changed (bytes; the executable bit is no edit), is gone or is no longer a
  file is *held*; every file gone (a skill's directory moved away – Hermes' curator archives
  to `skills/.archive/`) makes it `missing`, held all the same. In a skill's own directory a
  file or link the entry does not know (Hermes' transient directories aside: `.venv`, `venv`,
  `env`, `.env`, `node_modules`, `__pycache__`, `.pytest_cache`, `.mypy_cache`,
  `.ruff_cache`, `.git`; and, anywhere in it, `.DS_Store`, `Thumbs.db`, `desktop.ini`, k311) is
  an `added` edit, but holds nothing (k310): the item updates beside
  it and no sync deletes it (a removal deletes the lock's files only); a held item's report
  names it with the rest. An edit that equals the new render (the same bytes, a path the
  render drops too) is none. A held item gets nothing written or deleted and keeps its lock
  entry, whether its render changed (`sourceMoved`), the config no longer declares it
  (`removal: "undeclared"`) or it renders empty now (`removal: "renders-empty"`). An unowned
  file at a path the render has is taken into the lock without `--force` when its bytes equal
  the render's (k310, as `adoptIdentical`, the bit no edit: the write fixes it), reported
  `adopted` when that is all; with other bytes it is a conflict, as on every target. The
  check runs before the item's first write; should a file of the item turn out, in the write
  loop, to hold bytes that are neither the lock's nor the render's (an edit since the check),
  the item is held there (k310): no further file of it is written, the lock owns what landed
  with the entry marked partial (as after an error, §6.2). Of a partial entry, that one or one an
  error left, the check takes only a file whose bytes are not the lock's for an edit (k322): the
  lock owns what the stopped sync wrote and every write is whole, so they are the user's; a file
  gone may be that sync's own work, and the next one finishes it. Never held by the check: a
  plugin item (`plugin:`), a Codex rules section, a detached entry (below), and every item under `--force`, which overwrites the
  edited files, restores the deleted ones (reinstalls a missing item) and removes as before –
  files the render lacks stay. Other targets behave, and report, byte for byte as before. The
  sync report lists held items under `held` (target, item, paths as the report shows paths,
  `sourceMoved`, `removal`, `missing`); the text report one line each, its commands naming the
  one copy (`<op> <name> --target <target> --scope <scope>`, `<op>` below): `held (local edits):
  <key> — <path> modified|deleted|added, …; the source is unchanged — kept|the source changed
  too — not updated until you decide: skilletor diff <name> shows the edits; to discard them:
  skilletor discard … (files the render lacks stay); to keep them as your own copy, without
  updates: skilletor detach …` – the parenthesis only when an `added` path is listed – for a
  removal `no longer declared|renders empty now — not removed until you decide; to remove it
  with its edits: skilletor discard …; to keep it as your own copy: skilletor detach …`, for a
  missing item `<key> — missing (<paths>); the source … — not reinstalled until you decide; to
  reinstall it: skilletor discard …; to keep it gone, without updates: skilletor detach …`.
  `skilletor diff` (§7) shows the edits.
- **The user decides** (k311): `skilletor discard` pulls the source's state over a held copy,
  `skilletor detach` makes it the user's own, doing nothing keeps it held – without updates.
  *discard* gives each held copy of the item in reach (any kind of hold above, the write loop's
  partial one too) and each detached copy what `--force` would make of it, and nothing else:
  the plan of those keys alone is applied with `force`, every other lock entry kept as it is
  (as an unreachable source's, §6.1), so no other item, copy or conflict is written; no
  gitignore block, settings file, rules file or state record but `held.json` changes. The mark
  of each such copy leaves `held.json`. A copy whose source cannot be read now (kept) or a Hermes
  copy while the Hermes home differs from the recorded one (§16.2) is left as it is (exit 1); so
  is one with a directory where a file of the item belongs, which blocks it with `force` too: its
  hold and mark stay (k322).
  *detach* reads no source: each installed copy of the item (every target, `--target` for one)
  keeps its files; its lock entry becomes `{ source, version, files: {}, detached: true }`
  (`via` kept) when the config still declares it, and goes from the lock when it does not
  (`released`: it would be removed). A detached entry owns nothing: a sync passes it by – no
  write, delete, conflict, hold, report line or hook output; a planned one counts as
  `unchanged` – `--force` included; `check` sees no drift (its source declared, its files
  none); `status` marks it `(detached: your own copy, without updates)` (`installed: false,
  detached: true`). Its version is not the source's (`sourceVersions` skips it). An entry no
  longer declared goes from the lock silently, its files stay; a Hermes home move (§16.2)
  drops it the same way. *discard* takes a detached copy back (`reattach`): it is treated as
  not installed, the render written with `force` over the user's files. Every copy rather than
  only the edited one, because detaching is a decision about the copy, not about edits: on a
  target without `keepLocalEdits` a copy must be detached before it is edited, or the next sync
  overwrites it, and a missing (archived) copy detached stays gone. A Codex rules section (one
  file of several items) and a plugin item (a file of the repository) are not detached.
- Only what is in the lock – or a plain-path file `--force` replaces – is ever deleted.
- **One path ignoring case** (k136). A lock key that changes only in case (`Foo@a` →
  `foo@a`, a source renaming `skills/Foo` to `skills/foo`), or a file of an item renamed so,
  finds its new path held by the old spelling on a case-insensitive file system (macOS,
  Windows): `skills/foo/SKILL.md` *is* `skills/Foo/SKILL.md`. A file at the new path that the
  old entry – or any entry leaving the lock in this run – holds under another spelling (equal
  ignoring case, not equal), and that is the same file on disk (same real path or inode),
  belongs to the item: no conflict, adopted when equal, rewritten when not. Removing the old
  entry (or the old spelling inside the item) never deletes a file the new lock holds that
  way. The report says added + removed (updated within one item), the same on every
  platform; on a case-sensitive file system the two spellings are two files, the old one
  goes, and a foreign file at the new spelling stays a conflict. The directory keeps the
  spelling it had on a case-insensitive file system.

### 6.4 Git hygiene

Managed files are kept out of commits by a **fixed** set of ignore rules (k62): the
`.gitignore` files skilletor maintains do not change when items, their files, variables,
local config or targets do, so a committed `.gitignore` never shows up modified after a
sync. (The first design listed every managed path; the block then followed machine state.)

**Names.** Measured 2026-09-26 on Claude Code 2.1.283 and Codex 0.153.4:

- **Skills** keep their directory name: Claude Code names a skill after its directory and
  ignores the frontmatter `name` (`skills/.local.foo/` becomes `/.local.foo`), and Codex
  skips a skill directory whose name starts with a dot. Instead every installed skill
  directory holds its own `.gitignore` containing `*`, which ignores the directory
  including itself; both harnesses load such a skill normally. It is an ordinary managed
  file of the item (in the lock, removed with it); a `.gitignore` the source ships at the
  skill's root is replaced. It follows the `gitignore` switch alone – written in both
  scopes, work tree or not – so an item's output never depends on git state. It is only
  written into a directory that is the item's: while another file of the skill is a
  conflict, a `.gitignore` the lock does not own yet is left out – otherwise a
  hand-written skill of the same name, or the target of a linked skill directory, would
  be ignored.
- **Agents and rules** are installed as `.local.<name>.md` (Codex agents:
  `.local.<name>.toml`, §14.2); both harnesses load them and take the name from the
  frontmatter / the `name` key. `.local.` follows Claude Code's own convention for files
  that are not committed (`CLAUDE.local.md`, `settings.local.json`). The prefix is part of
  the layout, not of the `gitignore` switch, so toggling `gitignore` never renames a file.
  Lock keys stay as they are (`agents/foo`); the first sync after the layout change moves
  installed files through the normal diff (new path written, old lock-owned path deleted).

**Blocks.** With `"gitignore": true` (default) skilletor maintains a marked block in
`<root>/.gitignore`, holding fixed entries only:

| Root | Block entries | Written |
|---|---|---|
| `<project>/.claude` | `skilletor.lock.json`, `skilletor.local.json`, `agents/**/.local.*`, `rules/**/.local.*` | always |
| `~/.claude` | `skilletor.lock.json`, `skilletor/` (state dir, §6.5, when it lies under `~/.claude`), `agents/**/.local.*`, `rules/**/.local.*` | inside a work tree |
| `<project>/.codex`, `$CODEX_HOME` | `agents/**/.local.*`, `skilletor-rules.md` | while the root holds managed Codex agents or the rules file (user: inside a work tree) |
| `<project>/.agents`, `~/.agents` | – (skills carry their own) | never; a block left there is removed |

Committed are `skilletor.json`, the `.gitignore` files and `.worktreeinclude` (below); your
own skills, agents and rules alongside stay version-controlled as usual. A block written by
an earlier version (exact paths) is replaced on the first sync. Project blocks are written
whether or not the project is a git repository (harmless, and a later `git init` finds them in place) – but
only while the project scope is **in use**: a project `skilletor.json` or
`skilletor.local.json` exists, or the project lock still holds entries after the sync
(items left to clean up). A lock without entries is deleted, never written as `{}` (both
scopes), so a project that drops skilletor keeps nothing behind. Every
sync also runs the project scope of whatever directory it starts in, so without this a
repository that never used skilletor would get a `.claude/.gitignore` (k65; versions up
to 0.2.0 wrote one there). Outside use nothing is written, and a skilletor block found
in a project root is removed – the file deleted when only the block remained – without
a commit hint.

**Worktrees** (k124). A git worktree is a fresh checkout, so the gitignored items of the
project scope are missing there – and a plugin that resolves skills from
`<cwd>/.claude/skills` fails in an agent worktree. Claude Code copies into every
worktree it creates with git (`--worktree`, subagents with `isolation: worktree`, desktop
parallel sessions) the files that are gitignored and match `<repo>/.worktreeinclude`
(gitignore syntax; a worktree a `WorktreeCreate` hook creates gets none). skilletor keeps a
marked block there, of the same form as the `.gitignore` blocks, in the project root:

```
# >>> skilletor >>>
/.agents/skills/
/.claude/agents/**/.local.*
/.claude/rules/**/.local.*
/.claude/skilletor.local.json
/.claude/skilletor.lock.json
/.claude/skills/
/.codex/agents/**/.local.*
/.codex/skilletor-rules.md
/.hermes/skills/
# <<< skilletor <<<
```

- **Fixed entries**, like the `.gitignore` blocks: every project root of every harness
  (derived from `LAYOUTS`), whether or not this machine targets it, so the committed file
  does not follow items, local config or targets – teammates with other harnesses write the
  same block. Entries are anchored at the project root. Matching an entry is not enough:
  Claude Code copies only what is also gitignored, so a committed skill is never duplicated,
  and `"gitignore": false` (nothing ignored) writes no block.
- **Skills by their root.** An installed skill directory ignores itself (its own
  `.gitignore`), so `git ls-files --ignored --directory` reports it as a wholly ignored
  directory; Claude Code (2.1.300) looks into such a directory only when an entry names it
  or a path below it (or a `**/` entry's first name lies in its path). `/.claude/skills/`
  names a parent of every skill directory and covers the skills root itself when all of it
  is ignored. It also copies gitignored files of the user's own under that root – what a
  session in the worktree would want as well.
- **The lock and the local config go along.** Without the lock a sync in the worktree finds
  every copied file unowned and reports each as a conflict; with it the worktree is up to
  date. `skilletor.local.json` keeps the worktree's declared set the checkout's.
- **Written** while the project scope is in use (as the `.claude/.gitignore` block) and
  `gitignore` is on; otherwise a block found there is removed and the file deleted when
  only the block remained. Text outside the markers is never touched. Never in the user
  scope. A `.worktreeinclude` skilletor cannot read or write (a directory, a permission)
  is one warning (`.worktreeinclude not updated: …`); the sync goes on.
- **`check`** counts a block that differs from the fixed one as layout drift: edited, left
  in a project no longer in use (or with `gitignore` off), or missing while the lock holds
  entries – a project synced before k124 gets its block in the next session. One read of
  the file; a missing block beside an empty lock waits for the next sync.

**Commit hint.** When sync creates a block or changes its content, the report says so and
asks for the file to be committed (`.claude/.gitignore updated — commit it`,
`.worktreeinclude updated — commit it`; `gitignoreUpdated` in the JSON report). With fixed
entries this happens once per root: on the first sync, or on the switch from the per-path
block.

**Tracked managed files** (k63). `.gitignore` does not untrack what git already tracks – a
skill committed by hand and then adopted with `--force`, or files committed while
`"gitignore"` was `false`. When sync writes or adopts a managed path inside a git work tree
and git tracks it, the report warns once per item, e.g. `skills/foo is tracked by git
although skilletor manages it — untrack it: git rm -r --cached .claude/skills/foo`.
A skill is untracked as its directory, an agent or rule by its file (`git rm --cached
.claude/agents/.local.a.md`), the Codex rules file once for the file. The project command
runs from the project root; the user command names the root so it works from any
directory (`git -C ~/.claude rm -r --cached skills/foo`, absolute for a `$CODEX_HOME`
outside `~`). skilletor never touches the index itself. The check is one `git ls-files`
per target root over the written and adopted paths (`EngineContext.gitTracked`), skipped
when nothing was written or adopted, only with `gitignore` enabled; outside a work tree,
or when git is missing or fails, nothing counts as tracked.

**`"gitignore": false`** removes the blocks and the per-skill `.gitignore` files and drops
the tracked warning: everything is committable (teammates without the plugin get the files
via clone) – sensible only for items without machine-specific variables. In the user config
it switches off the user-scope blocks only; a project follows its project/local value.

**User scope.** A dotfiles repository at `~` or `~/.claude` would otherwise show every
installed user item as untracked, hence the user-scope blocks above – but **only when that
root lies inside a git work tree** (`git -C <root> rev-parse --is-inside-work-tree` prints
`true`; git missing or failing counts as no). A root outside a work tree gets no block, and
an existing block there is removed. `skilletor.json` itself is never listed – it is what a
dotfiles repo wants to track. The work-tree test is injectable
(`EngineContext.isGitWorkTree`) so tests never depend on where the temp directory lives.

**Both scopes.** A block with no entries is removed; a `.gitignore` that held nothing but
the block is deleted. Content outside the block is never touched.

### 6.5 State

`~/.claude/skilletor/`: `cache/` (deletable), `trust.json`, `last-check.json` (per project
dir, when the in-session check last ran, §8; each mark drops the mark of every other key that
is no absolute path or whose directory – the project dir itself, `.claude` or not – no longer
exists, k255), `pending-report.json`, `unreached.json` (per lock, the drift the last sync
could not reach, §14.3), `sources-read.json` (per lock, the version of each source the last sync read, the
backend it read it through and the `path` it scanned it with, §14.3), `render-inputs.json` (per lock, a hash of the vars and
project the last sync rendered the scope's items with, §14.3), `hermes-home.json` (the
Hermes home the user scope's `hermes:` entries live under, when not `~/.hermes`, §16.2 – kept
while the user lock holds a `hermes:` entry, a held one included), `held.json` (per lock, each
entry the last sync held for its local edits, §6.3, with the mark it was reported under: the
hash of its render, or `removal:<kind>`; a hook announces a hold whose mark is new, §8),
`session-cwd.json` (per session id, the cwd its hook last looked at – Codex's and Hermes'
prompt hook, Claude Code's `PostToolUse` – the 256 sessions written last, §8),
`sync.lock/` (mkdir mutex against parallel sessions, refreshed while held; below).
`CLAUDE_PLUGIN_DATA` is not used, so the CLI runs identically without Claude Code.

`sync.lock/` guards the locks, the target dirs and the source cache: every run that resolves
a source holds it while it resolves and reads the resolved trees – `sync` (the hooks'
included), `available`, and `install` while it plans; `install` releases it before it asks
about a bundle's missing sources (§15.6) and before its sync, which takes it again. A run
waits up to 5 s for another holder, then fails with `timed out acquiring sync lock`;
`SessionStart` turns that into its one warning line (§8), a background sync leaves no
report. `check` and `status` fetch nothing into the cache and take no lock (k74); `diff`
(§7) resolves and renders like a sync and holds it.

The lock is the dir; a run makes it with mkdir, then creates its owner record
`owner.json` (pid, host, a token, its refresh interval) exclusively – of two runs that each
made the dir (one broke the other's as owner-less), the one that creates the record holds
the lock, the other waits. While it holds the lock, a run refreshes the record's mtime every
10 s. A lock counts as left by a dead run, and is broken, when its record was not refreshed
for 5 minutes, or when it names a pid of this host that is gone and missed two of its
refreshes (a live holder in another pid namespace keeps refreshing); a dir without a record
counts as a run between mkdir and record for 2 s, after that as one that died there. A
waiter breaks a lock by renaming it to a tombstone `sync.lock.broken-<id>` named after the
record it judged: a second waiter that judged the same lock stale renames onto that tombstone
and fails, so it cannot move the lock that replaced the stale one. A run gives up only its
own lock (token check), renamed away before it is removed; the run that takes the lock
removes `sync.lock.*` leftovers older than 5 minutes. Limits: a holder stalled for more than
5 minutes (a suspended laptop) counts as dead; skilletor ≤ 0.3.0 still judges a lock by the
record's acquisition time `at` and breaks a dir without a record at once (k81).

A holder that is stopped (k251): a stop the process can catch – `SIGTERM`, `SIGINT`, `SIGHUP` –
releases every lock it holds (token check, as above), then ends the process by that very
signal, so whoever stopped it sees nothing different but the lock gone. Claude Code cancels a
hook at its time limit that way: `SIGTERM` to the hook's process group, `SIGKILL` 1.5 s later
(read from Claude Code 2.1.328); Ctrl+C sends `SIGINT`, a closed terminal `SIGHUP`. A group stop
reaches the git a git source runs (§4.4) too, in no fixed order: a git that one of these signals
ended – not the source's own time limit – counts as the process's own stop and ends it by that
signal (k293), where a fetch that failed first ended the run with a source warning and 0; so
does a git stopped alone (`pkill git`). A process
handles a stop only while it takes or holds a lock – from before its owner record is written,
so no stop finds the record without the handler – only where the signal would end it – no
handler of the program's own, not ignored – and only in the process that took the lock, not a
child forked under it; a run still waiting gives nothing up (the token check). Not on Windows,
where a process is ended without a signal it can catch. A stop no process can catch –
`SIGKILL`, a crash, a power loss – leaves the lock, and the rule above is the contract: the next
run breaks it as soon as its record names this host and a pid that is gone and missed two
refreshes (20 s after the holder's last refresh), else once it is 5 minutes old. A run that comes earlier
waits its 5 s and fails as against a live holder, and a `SessionStart` that did leaves the
project due (§8).

A run that takes the lock first sweeps what a run that failed or died left of a `url` update
(§4.4) in `cache/`: a `<hash>.stage-*` tree goes; a `<hash>.backup-*` goes too, unless its
cache dir `<hash>` is missing – then the backup holds the last good cache and is moved back
into place. Stage and backup trees are only made inside a resolve, and no other run can be
inside one while this one holds the lock, so a live run's trees are never touched. The sweep
is silent and never fails a run; what it cannot clear, the next run tries again (k74).

The same sweep clears the lock files a git killed midway left in a git cache (k84): git never
removes another process's lock, so every later fetch or reset of that cache would fail and
fall back to it with a warning. A git cache is a `cache/<hash>` dir whose `.git` is a real
directory (not a symlink or a gitfile); what goes are the locks git takes for what a resolve
runs – `index.lock`, `shallow.lock`, `config.lock`, `HEAD.lock`, `ORIG_HEAD.lock`,
`packed-refs.lock` and `reftable/tables.list.lock` in `.git`, and any `*.lock` file under
`.git/refs` (a ref name cannot end in `.lock`) – never the object store or the checkout, and
each only once it is older than 5 minutes. The age is for git that runs outside the sync
lock: the `git maintenance run --auto --detach` each fetch starts, and a git child that
outlived its killed run. A younger lock stays; that fetch falls back to the cache once more,
and a later run clears it. `url` caches share the `<hash>` naming, so only a `url`
archive that carries a top-level `.git` of its own could lose files of those names (never an
item). A checkout that a killed `reset --hard` left half-updated needs nothing more: the next
resolve's `reset --hard` restores it.

### 6.6 Error behavior

A sync error never aborts a session. Fetch error/offline → continue with the cache, one
warning line. Template error → that item stays at its old state, error with file and
line. An item the catalog marks broken (both `<name>.md` and `<name>.md.njk`, or a skill's
`f` beside `f.njk`, §4.1) → the same: that item stays at its old state, the warning names
both files. Config error →
nothing is touched, clear message. Write error while applying → the sync stops with that
error; the lock keeps what landed (§6.2), and the next sync resumes.

### 6.7 Skills check for agents (#56)

A Claude agent lists the skills Claude Code preloads for it in the top-level `skills:` of its
frontmatter (a block or inline list); Claude Code skips a name it cannot find without a word.
After a sync, skilletor checks every Claude agent it has installed and warns about declared
skills that would not resolve. A Codex role file carries no skills (§14.7), so Codex agents
are not checked.

- Names with a plugin namespace (`plugin:skill`) are not checked – they belong to a
  plugin, not to skilletor.
- A bare name resolves when `<root>/<name>/SKILL.md` exists in a root Claude Code searches
  from where the agent is used, whether skilletor or someone else put it there: project agent
  → `<project>/.claude/skills`, `~/.claude/skills`; user agent → `~/.claude/skills` only (a
  project skill does not follow a user agent into other projects); both also accept Claude
  plugin caches (`~/.claude/plugins/cache/*/skills/<name>`, `…/cache/*/*/skills/<name>`).
- The warning names the agent, the target and the missing skills, one line per agent, with
  the hint on the same line: `agent reviewer (claude): skills not installed: perl-core —
  install them, or ship the agent and its skills together as a bundle`. A name that is not a
  single path segment (contains `/` or `\`, or is `.`/`..`) is never looked up and counts as
  missing.
- It goes into the sync report's warnings like any other (§8), so `skilletor sync` shows it
  every time it holds (`skillsMissing` per scope in `sync --json`). Hook output (both
  hooks) carries it only in runs that changed something, to avoid repeating it every
  session; `status` shows it too (per agent,
  `skillsMissing` in `--json`), read-only from disk.
- The check reads the installed files (the frontmatter of the Claude agent); it never
  renders. A file it cannot parse is skipped silently – the conversion or render warning
  already covers it.

### 6.8 Plugin requirement in the project's `.claude/settings.json` (k140)

Installed items are gitignored (§6.4), so a fresh checkout has `skilletor.json` but none of
the items until a skilletor runs there – and skills or rules of the project's own may already
mention them. Claude Code offers a teammate who trusts the checkout to add the marketplaces a
committed `.claude/settings.json` declares (`extraKnownMarketplaces`) and to install the
plugins it enables (`enabledPlugins`); an enabled plugin whose marketplace the file does not
declare resolves only on a machine that has that marketplace already. A project sync
therefore keeps two things in that file:

1. `enabledPlugins["skilletor@<m>"]: true`, `<m>` the marketplace skilletor is installed from;
2. `extraKnownMarketplaces[<n>]` for every marketplace `<n>` an `enabledPlugins` entry of the
   file needs (`skilletor@getty`, say) and the file does not declare.

- **When.** Project scope only, while the project has a committed `skilletor.json` (a
  `skilletor.local.json` alone is this machine's and gitignored), `claude` is a target of the
  project, and `claudeSettings` (§3) is not `false`. The user scope's `~/.claude/settings.json`
  is never read or written, nor is `settings.local.json` (per machine, never committed).
- **Preserve inferred project targets** (k234). Before applying a settings plan for implicit
  project targets, project its proposed content through the same target selector using
  current ownership (the post-apply lock during sync). If the write would change the selected
  targets or make them unresolved, keep the settings file byte-identical and warn to set
  explicit project `targets`, then sync. Item reconciliation continues for the stable targets;
  only the settings write is skipped. Do not write and roll back as a probe, record
  provenance, or silently insert target choices. Explicit project targets, sole-machine
  bootstrap and other stable evidence retain normal add-only updates. A guarded plan is no
  layout drift for `check`, so it cannot trigger perpetual retries.
- **Which marketplace.** From Claude Code's plugin state, read-only. `<claude dir>` is
  `$CLAUDE_CONFIG_DIR` (empty counts as unset; `EngineContext.claudeConfigDir`), else
  `<home>/.claude`; it is also the user scope's `.claude` (§14.6).
  `<claude dir>/plugins/installed_plugins.json` lists each `skilletor@<m>` install with its
  scope, `installPath` and, for a project install, `projectPath`. The install whose
  `installPath` is `CLAUDE_PLUGIN_ROOT` – the plugin that runs this hook
  (`EngineContext.pluginRoot`) – names `<m>`; otherwise the installs of user scope and of this
  project: one marketplace among them is `<m>`, several are ambiguous (a warning, no entry). No
  install (the standalone CLI): no entry, no warning. A Codex hook's `CLAUDE_PLUGIN_ROOT` names
  no Claude install and falls through to the same lookup.
- **Which source.** `<claude dir>/plugins/known_marketplaces.json` holds each marketplace's
  `source` object as Claude Code took it; skilletor copies it whole into
  `{ "source": … }`, but only of a kind that means the same on every machine: `github` with a
  `repo`, `git` with a remote URL (`https://`, `http://`, `ssh://`, `git://`, `user@host:`),
  `url` with an `http(s)` URL. A `directory` or `file` source, a `git` URL on a local path, or
  any other kind is never written into a committed file; neither is skilletor enabled from
  such a marketplace (it would not resolve for anyone else). A marketplace with no entry there
  is not invented. Each of these is one warning naming the marketplace, the plugins that need
  it and why. `claude-plugins-official` is Claude Code's own and never declared.
- **Add only.** No existing key is changed or removed: a file that names skilletor in
  `enabledPlugins` at all – `false` (the user's choice), or from another marketplace – gets no
  second entry; an entry set to `false` needs no marketplace; a declared marketplace keeps the
  source it has. A key removed by hand comes back on the next sync – `false` or
  `"claudeSettings": false` keeps it out.
- **Format.** Key order is kept (new keys go last: `enabledPlugins` and
  `extraKnownMarketplaces` at the end of the file when missing, new entries at the end of
  theirs); the indent of the file (default two spaces, as Claude Code writes), its line
  endings and its final newline are kept. Nothing to add: the file is not rewritten, whatever
  its formatting. Written atomically (temp file + rename).
- **Left alone.** A `settings.json` that is not valid JSON (JSONC comments included), not an
  object, or has an `enabledPlugins` / `extraKnownMarketplaces` that is not an object, a
  symbolic link or no file is never written: one warning (`.claude/settings.json is not valid
  JSON (…); plugin requirement not written`). A write that fails is a warning
  (`.claude/settings.json not updated: …`); the sync goes on.
- **Report.** A sync that adds to the file says what and asks for the commit, once – like the
  `.gitignore` blocks: `.claude/settings.json updated (enables skilletor@getty; declares
  marketplace getty) — commit it`; `settingsUpdated` (`path`, `enabled`, `declared`) in the
  JSON report, in the hook's commit list (§8). The warnings above go into the scope's
  warnings and `settingsSkipped`; the hooks show them only in a run that changed items or the
  file, not in every session (as §6.7).
- **`check`.** A file that lacks something a sync would add is layout drift
  (`layoutChanged`), so a project synced before k140 gets it in its next session. What a sync
  cannot add (warnings) is no drift. Three small files are read; no network.
- **Codex** has no project file that makes a plugin a requirement of a checkout (as far as
  known), so nothing equivalent is written for it; Codex users install the plugin themselves
  (§14.5). Hermes likewise.

## 7. CLI

```
skilletor add [name] <spec> [--project]   # add a source (= source add), resolves shorthand
skilletor source list | remove <name>
skilletor available [source]              # catalog: type, name, description, installed?
skilletor install <item>… [--project]     # name@source, or type:name@source when ambiguous;
                                          # type:*@source or type:perl-*@source installs a
                                          # wildcard (type required); bundle:name@source a bundle
skilletor uninstall <item>… [--project]   # a wildcard or bundle entry is removed as written
skilletor sync | check | status           # --scope user|project|all, --json, --force
skilletor diff [type:]<name> [--scope …]  # an edited item's render against its files (k309)
skilletor discard [type:]<name> [--scope …] [--target claude|codex|hermes]   # §6.3, k311
skilletor detach [type:]<name> [--scope …] [--target claude|codex|hermes]    # §6.3, k311
skilletor trust <source>
skilletor hook <event>                    # for hooks.json only
```

`add`/`install`/`uninstall` edit only the config (default: the user config) and then run
`sync`. The declarative config stays the single source of truth.

`sync`, as every command, exits 2 on a config error (§6.6: nothing touched; no harness
detected, say, or a source the config refuses). `add`, `install`, `uninstall` and `source
remove` exit 2 as well when the sync they run after their edit stops at one (k103). Their edit is saved and
not rolled back – the config stays what the user asked for, and the next `sync` after the
fix applies it – so the error on stderr says plainly that the config edit itself was saved
and names the file, instead of `sync`'s "nothing changed". An `add` that keeps an existing
entry writes nothing and reports the error as `sync` does; an entry config load itself
refuses is never kept, so that `add` fails before any trust or sync (exit 1, §4.2, k116).
Exit 1 stays a command error before the edit (nothing changed); exit 2 a usage error or a
config error.

The project root is `--project-dir` (a relative one taken from the current directory), else
the git top level of the current directory, else the current directory – the resolution the
hooks use without `CLAUDE_PROJECT_DIR` (§14.5), so the CLI run from a subdirectory sees the
same project as the session. A root that is `~` itself has no project scope (§3). Without an
absolute project path, a current directory that no longer exists is a command error (exit
1): `skilletor: the current directory no longer exists; pass --project-dir <dir>`, never a
stack trace. A valid absolute `--project-dir` is sufficient and must not read the removed
current directory.

`uninstall` removes explicit entries from that one config only: `type:name@source` from
that type's list, `name@source` from every list. The name matches ignoring case (k136: one
name, §4.1), the lock's entries too when the error names a covering wildcard or bundle; a
wildcard pattern matches as written. All items are checked before anything
is edited; an item with no explicit entry there fails the command (exit 1, config
untouched). If a wildcard in the same config installs it, the error names the wildcard
and the ways out: uninstall `type:*@source`, or gate the item through `vars` when its
template can render empty (§5 skip). Otherwise the error says where else it is declared
(another type's list, or the other scope's config → `--project`). An item that is
removed but still covered by a wildcard in the same config is removed (exit 0) with a
warning that the wildcard brings it back on the next sync. Bundles behave the same way:
an item that only a bundle declares cannot be uninstalled by name; the error names the
bundle (§15).

`source remove <name>` removes the source from that one config only (k114). A name that
config does not declare fails the command before anything else, `--force` or not (exit 1,
config untouched, no sync) – as `uninstall` of an absent entry. The error names that config
and file, then where else the name is declared: the other scope's config (→ `--project`, or
without it) or the project's `skilletor.local.json` (no command edits that file: by hand);
otherwise it says the name is not a configured source.

The entry that gives a source its only backend (`git`, `url` or `local`) is not removed
while another config file of the merge keeps an entry for that source without one (k137):
that entry would be left without a backend, which load refuses (§3, k128). The command fails
right after the check above, `--force` or not (exit 1, every config
byte-identical, no sync), naming each such file and the way out – remove that entry first
(`skilletor source remove <name> [--project]`, `skilletor.local.json` by hand) or give it a
backend of its own. A user config's override in a project other than the current one is not
seen: that project's next load names it.

An entry config load refuses (§3: its name or a field – an `http://` url `add` wrote before
k110, a hand-written `"ref": ""`) is removable when it is all load refuses (k120). The
command then loads the config with that one entry of that one file declared but unchecked;
that load is config load itself, so every other source still goes through its check. If
it loads, the entry is removed and the sync runs as after any `source remove`. Anything
else load refuses – another source, the same name in another config file, a key outside
`sources` – stops the command before the edit, `--force` or not (exit 2 as any config
error, k170; every config byte-identical, no sync), with load's own error for what is left. The in-use rule is the
usual one: an explicit entry, wildcard or bundle of that source in any config refuses it
without `--force` (the lock may still hold items installed before the entry broke);
`uninstall` them first, whose sync stops at the refused source (exit 2, the edit saved),
and `source remove` then removes the source and its sync removes those items. With
`--force` the source goes at once and the sync stops at the entries left without it (exit
2, the edit saved), as `--force` of any source in use.

`status` shows a declared item that rendered empty at the last sync as skipped
(`skipped: "renders-empty"` in `--json`, `installed: false`), distinct from an item that
is not installed yet. It marks items that were declared through a wildcard (`via *@shared`, and a `via`
field in `--json`) and lists each wildcard with the number of items it currently has
installed.

`status` marks an item a sync would hold (§6.3) – found by the lock and the disk alone, no
source read – `(held (local edits): <path> <change>, …)` after a declared item, `(in lock, not
declared; held (local edits): …)` after an orphan; `--json` lists them per scope under `held`
(`key`, `paths`). An item whose only edits are files the lock does not know (k310) is marked
`(local edits, not held: <path> added, …)`, in `--json` under `extraFiles` (`key`, `paths`). `check` does not count a drift of an entry the last sync held (its record in
`held.json`, §6.5) – an orphan, a missing or layout drift – whatever `unreached.json` holds, while
its local edits are on disk; once they are undone it asks for a sync (§14.3, k322).

`diff [type:]<name>` (k309) runs a sync's steps up to its plan – config, trust, sources,
render – under the sync lock, writes nothing (no target, lock or state record), and prints for
each copy of the item with local edits – held (an entry the write loop left partial too, k311),
or with files only the disk has – a unified diff (three lines of context, `diff -u` format, skilletor's
own) of the render (`a/<path in the item>`, `/dev/null` for a file it lacks) against the files
on disk (`b/…`), under the line `# <key> (<scope> scope): a/ is the current render, b/ the files
in <item path>`; a file that is no UTF-8 text is `Binary files a/x and b/x differ`. When one
side's line ends are all CRLF and the other side has LF ones and no CR (Hermes on Windows writes a
whole file back with CRLF, k322), the line `# <path in the item>: line ends are CRLF on disk, LF in
the render` (or `LF on disk, CRLF in the render`) comes before its `---`, and the hunks compare the
text without them – no hunks when nothing else differs; mixed line ends are shown as they are. Every path
where render and disk differ is shown, not only the edits. The name matches ignoring case,
`type:` narrows it, `--scope` too. An item without local edits prints nothing; a held one without a
render (no longer declared, rendering empty) is a warning on stderr; both exit 0. A name no
scope in reach declares or installs, or an unknown type, is exit 2 on stderr.

`discard [type:]<name>` and `detach [type:]<name>` (k311, §6.3) take the name as `diff` does,
`--scope`, and `--target claude|codex|hermes` for one copy; both run under the sync lock and
print one line per copy, `<key> (<scope> scope): <outcome>` – discard: `local edits discarded,
the render written over them (<activation>)`, `reinstalled (<activation>)`, `removed with its
local edits (no longer declared|renders empty now)`, `back under skilletor, the render written
over your copy (<activation>)`, each with `; files the render lacks stay: <paths>` when there are
any; `back under skilletor; it renders empty now, so nothing was written and your files stay` (a
detached copy owns no files, so taking it back as a skip entry deletes none), `nothing to discard`, `not discarded: no render to put over it (see the warning)`;
detach: `detached — your own copy now, without updates; skilletor discard <name> --target <t>
--scope <s> takes it back`, `detached — no longer declared, so the lock lets go of it; its files
stay`, `already detached`, `not installed, nothing to detach`, `not detached: a Codex rule is a
section of the rules file skilletor assembles`, `not detached: a plugin skill is a file of the
repository`; either: `not … : the Hermes home changed since the last sync (run skilletor sync
first)`; discard: `not discarded, nothing written: <paths> is not a file (move or remove it
yourself, then run it again)`. No copy to name: `nothing to discard|detach`. Warnings go to stderr. Exit 2 for an
unknown name or type (as `diff`), 1 when a copy was left for no render, a moved Hermes home
or a directory in the way, else 0.

**Argument hygiene** (#55): `-h`/`--help` anywhere in the arguments prints help (that
command's help where one exists, else the general usage) and does nothing else – `sync
--help` never syncs. `-v`/`--version` counts only as the first argument. An option (an
argument starting with `-`) that the command does not accept is a usage error: exit 2, a
message naming the option, nothing touched.

**Exit 2: usage and config errors** (k170). A usage error is one line on stderr, exit 2,
nothing touched; the arguments are checked in this order and the first problem is the
message: an option the command does not accept; a value on an option that takes none
(`--json=1`, `--force=`, `--project=x`); an option that takes a value (`--scope`,
`--project-dir`, `--path`) given none or an empty one (`--scope` last, `--project-dir=`,
`--path ""`); an invalid `--scope`; fewer operands than the command's usage line needs, or
more than it takes (`sync user`, `trust a b`, `add name spec more`). The next argument is
the value of an option that takes one, even when it starts with `-` (`-h`/`--help` still
wins). A config error – a config file load refuses, no harness detected – is exit 2 for
every command, on stderr, nothing on stdout: as text, or with `--json` as one JSON object
whose `error` is the message – `sync`, `check` and `status` print their report with
`error` set, `source list` and `available`, whose output is a list, `{ "error": … }`. Exit 1 stays a command
error: what the command was asked for cannot be done (an unknown source or item, a refused
spec, a name the target config does not declare). `hook` is exempt from all of it (§8).

## 8. Hooks and messages

Project work in every hook follows §14.1, not the invoking harness. A fresh checkout whose
project targets are ambiguous remains untouched; explicit project `targets` makes a
metadata-only checkout unambiguous on a machine with several harnesses.

| Event | Behavior |
|---|---|
| `SessionStart` (`startup`, `resume`) | synchronous: `check` the sources concurrently, up to 8 at once – the rest wait for a free slot, so N unreachable sources cost about ⌈N/8⌉ timeouts, not N (5 s network timeout per source; a remote two scopes share is asked once and its failure is one warning; results and warnings in config order, as `skilletor check` reports them; k302) and the config against the lock (§14.3), `sync` on change; untrusted sources are named without a sync (§4.3) |
| `UserPromptSubmit` | Codex and Hermes first: a session whose cwd is not the one its hook last looked at syncs the checkout it moved into, awaited (below). Then: not due → return immediately. Due → start a detached background `sync` (`windowsHide`: no console window on Windows, k133), return at once. If a `pending-report.json` exists → emit it as `additionalContext` and delete it |
| `CwdChanged` (Claude Code only) | not awaited: the session moved into another checkout: compare that checkout's lock with its config, locally; on a difference, `sync` its project scope (below) |
| `PostToolUse` (Claude Code only; matcher `Bash`, `"if": "Bash(cd *)"`) | awaited, after a Bash call with a `cd`: the same for the checkout of the cwd the call left, when the session's record names another cwd (below) |

`SessionStart` has the same 20 s write budget beneath its configured 30 s hook timeout as a
checkout move. Its absolute deadline is set before `check`, because that source check, waiting
for the sync lock and resolving sources all precede the engine's first-write guard and therefore
consume the budget; an earlier caller-supplied deadline is never relaxed. A scope whose sources
are not resolved by then does not reach its apply; any earlier scope already applied remains in
place. From the guard onward the work is local; the remaining 10 s is an intended safety margin that reduces, but cannot eliminate, the chance that
Claude Code's hard timeout kills the process during a large or slow local apply. It adds no
rollback or per-scope atomicity against that hard kill.

**The project of `SessionStart` and `UserPromptSubmit`** (k150) is the checkout the session works
in now. Claude Code names the project in `CLAUDE_PROJECT_DIR`, which stays where the session
started. When the git top level of the input's `cwd` is another checkout – beside that project or
nested in it, as `.claude/worktrees/<name>` – that has a `.claude/skilletor.json` and is not the
home dir, that checkout is the project: `SessionStart` checks and syncs it, and the prompt's
last-check mark, pending report, config and background sync (its `SKILLETOR_PROJECT_DIR`) are all
its own. Otherwise `CLAUDE_PROJECT_DIR` stays the project: a `cwd` in its own checkout, also when
the project is a directory below its git top level; a `cwd` with nothing to check (`/tmp`, a
foreign repository, a submodule without a config), or the session's own project would go
unchecked for it; a `cwd` that is missing, relative or gone, or that git cannot place. A `cwd`
equal to the project runs no git. The project left behind is checked again once the session works
there again, and a report pending for it waits for a prompt there. `CLAUDE_PROJECT_DIR`
counts under the host `claude-code` only: Codex or Hermes started from a Claude Code shell
inherits it, naming that shell's project, so the host `codex` ignores it (k316, §14.5) and the
Hermes plugin drops it (§16.4). A `SKILLETOR_PROJECT_DIR` takes its place under every host, by
the same rule. `hook __sync-background` keeps the project it is started with.

**A move into another checkout** (k147). Claude Code's hooks name the session's project in
`CLAUDE_PROJECT_DIR`, which stays where the session started; a session that moves – a `cd` into
a worktree made with plain `git worktree add`, which copies tracked files only – would work
there without that checkout's installed items. `CwdChanged` (input `old_cwd`, `new_cwd`) runs
`hook cwd-changed`, which takes the git top level of `new_cwd` as the project, never
`CLAUDE_PROJECT_DIR`, and does nothing – no source asked, nothing written – when that is the
top level of `old_cwd`, the home dir, or a directory without `.claude/skilletor.json`. Otherwise
it compares that checkout's lock with its config the way `check` does (§14.3), without asking
any source whether it moved (no fetch, no `ls-remote`; only the project's git remote is read,
locally). A lock that matches is left alone. Else it syncs the project scope as `SessionStart`
does – 5 s per source, the same trust rules, so a move never trusts a backend – and reports one
`systemMessage` line that names the checkout: `skilletor: 17 item(s) updated in <dir>`. When
something is left to do there, the line names the command: `— run there: skilletor trust
<name>` for a source awaiting trust, `skilletor sync` for a warning or conflict, and a move that
cannot sync (a config error, a timed-out sync lock) says `skilletor: cannot sync <dir>: <why> —
run there: skilletor sync`. `hooks/hooks.json` gives the hook 30 s, as `SessionStart` (and
`PostToolUse`, below), and Claude Code kills it then although it does not wait for it; so the
move's sync has a deadline of 20 s: a scope whose sources are not resolved by then is not
written at all – what follows is local – and the line says so. The core (`syncMovedCheckout`,
`hooks.ts`) takes the new cwd, the old one
when known and the event to answer, so other harnesses' hooks can call it.

Measured on Claude Code 2.1.322 (k147): `CwdChanged` fires on any Bash `cd`, a compound one
too, in parallel with that call's `PostToolUse`, and is **not awaited** – the next tool call can
run before the move's sync is done (one model turn later, ~2.4 s with Haiku). Its output takes no
`additionalContext` (only `watchPaths`), and its `systemMessage` goes to Claude Code's notifier
for the user (per the binary; the TUI not checked) – in `-p` mode it reached neither the model
nor `stream-json`. `PostToolUse` **is**
awaited (the next tool call started 1.5–2.7 s after a 5 s `PostToolUse` hook had ended, never
during it), its input's `cwd` is the cwd after the command, and it names no old one. So
`hooks/hooks.json` runs `hook post-tool-use` on `PostToolUse` too, matcher `Bash`, with
`"if": "Bash(cd *)"` – a filter in permission-rule syntax, so Claude Code starts no process for
a Bash call without a `cd`: `cd sub`, `cd ..` and `echo start && cd x` fired it, `pwd` and
`echo a && echo b` did not. Its old cwd is the session's record (`session-cwd.json`, below): the
same cwd again asks nothing, not even git – a model's `cd <dir> && …` inside one checkout stays
free, and a line awaiting trust there comes once, not with every command; another cwd goes to
the same core, with the `systemMessage` line and an `additionalContext` whose first line names
the checkout, so the model learns what landed. Claude Code's `SessionStart` writes the record,
as Codex's and
Hermes' do; `CwdChanged` never does, or `PostToolUse` of the same `cd` would take the move for
done before its sync is. An agent spawned after a Bash `cd` thus finds the checkout's items on
disk – measured end to end: after `cd` into a worktree without a lock, the next tool call's
`PreToolUse` (2.4 s after the hook ended) found the skill there, and the model quoted the
context. A move without one – `EnterWorktree` into an existing worktree, `pushd` – has
`CwdChanged` alone, with the window above.

Both hooks of one `cd` find the lock differing and go for the sync lock. The second waits out
the first's sync – up to its deadline, not the usual 5 s, as nothing is written past it – then,
holding the lock, compares the lock with the config once more (`sync`'s `ifChanged`): it
matches, so the second syncs nothing and says nothing; the update line comes once. A lock is
written after all the items it lists (§6.2; a sync that stops midway leaves partial entries,
which count as a difference), so a matching lock means the items are there, whichever hook
synced. When `CwdChanged` synced, the model learns nothing of the move – `PostToolUse` found
nothing to do – but the user has `CwdChanged`'s line, and `PostToolUse`, which starts first
(2–36 ms) and does the same work, usually takes the lock first (in the end-to-end run it
started 29 ms ahead and synced; `CwdChanged` waited, then said nothing). What is left to do
without a
sync – a source awaiting trust, a config error – both answer, a line each. The in-session
interval check of `UserPromptSubmit` covers the checkout moved into (k150, above): a move of
either hook that answered for it marks it checked (§6.5), so the next prompt starts no second
sync of it; one whose lock already matches leaves it due, and the background sync asks its sources.

**Codex and Hermes** (k149) have no `CwdChanged`, and need none: a session there moves only
between turns, and their prompt hook is the first to see the new cwd. Measured on Codex 0.153.4:
neither a tool call's `workdir` nor a `cd` in a persistent shell moves the hook `cwd`; a
subagent works in its parent's cwd (`spawn_agent` takes none) and its turn fires its own
`UserPromptSubmit` with the parent's session id and cwd; `/cd` in the TUI forks a new session,
whose `SessionStart` syncs as any; the app-server's `turn/start` with a new `cwd` fires no
`SessionStart`, and `UserPromptSubmit` is the first hook to carry that cwd – awaited, before the
model's request and any tool call or spawn, under the same session id. On Hermes a terminal `cd`
moves the terminal only; `/worktree new` and a gateway's re-anchor at turn end move the session,
and the next `pre_llm_call`, awaited, is the first hook whose `resolve_agent_cwd()` names the new
directory (§16.4). So under the host `codex` or `hermes`, `user-prompt-submit` first calls the same
core, awaited, with the input's `cwd`. The cwd a session's hook last looked at is kept per session
id (`session-cwd.json` in the state dir, §6.5; the 256 sessions written last): `SessionStart`
records it, and a prompt with the same cwd asks nothing – not even git. Another cwd goes to the
core with the recorded one as the old cwd, so a move within one checkout stays a no-op; a session
without a record (one from before this build) has its checkout's lock compared once. Measured
in-process, the record costs ~0.1 ms per prompt; comparing the lock on every prompt instead costs
31–47 ms, and in a checkout whose drift a sync cannot close – a source offline – would sync and
wait for that source on every prompt. A move that answered for its checkout – synced it, or named
what is left to do there – marks it checked (§6.5), so the interval check starts no second sync of
it beside this one; one whose lock already matches leaves the interval check as it was. The move's
answer and a pending report come as one: both lines, and both in the context – Codex and the
Hermes plugin hand the model the context, its first line naming the checkout. Under Codex a move
from a recorded cwd into another checkout also puts that checkout's project rules file first in
the context, whether or not anything was synced (k155, §14.8), and a move into a place without
one, a line that the old checkout's rules do not apply there (k315). Under Hermes
(k152) a move that added or updated a skill Hermes loads – its own copy, or the Codex copy in
`.agents/skills` – ends its line with `— if Hermes does not trust this project yet: hermes
skills trust <dir>` and its context with that command as the user's to run: Hermes loads
project skills only from a root `hermes skills trust` named exactly, so a new worktree starts
untrusted and hides every project skill, the first checkout's too. skilletor does not read the
trust list (§16.5), so the hint is an "if"; no other answer carries it – a trust request, an
error and a removal put nothing there for Hermes to hide. The hook's limit is
30 s, as at `SessionStart`: `hooks/codex-hooks.json` gives `UserPromptSubmit` 30 s, the Hermes
plugin 25 s (Hermes abandons a callback at 30 s), so the 20 s deadline keeps every kill out of a
write. Claude Code's `UserPromptSubmit` notices no move: `CwdChanged` and `PostToolUse` do.

Where a session "works" is the harness' session cwd – where its skill lookup
resolves – not the directory of each command it runs.

- With no change and no source awaiting trust, the plugin is silent.
- With a change: one `systemMessage` line for the user, a terse `additionalContext` for
  the model, per item with an activation hint per the spike (section 12): a new `skill` →
  "active now", an updated one → "active from the next session" (k304: in k303 the same
  session served the old body); `agent` and `rule` → "active after `/reload-plugins` or
  restart". The `SessionStart` hook thus makes freshly pulled skills usable immediately,
  while an updated skill and freshly pulled agents/rules become active only in the next
  session (agents/rules also after `/reload-plugins`) – the report states this per item.
- Warnings (untrusted source, overwritten change, conflict, template error, offline) run
  as a single line over the same channel: the `systemMessage` counts them, and the
  `additionalContext` names each on a line of its own, so the model has something to act
  on – an untrusted source with its `skilletor trust` command, an overwritten change and a
  conflict with scope and path, a conflict also with the text report's hint (§6.3):
  `- conflict in user scope: skills/foo/SKILL.md already exists (use --force to overwrite it with the render)`.
  The pending report `UserPromptSubmit` delivers is the same output. A background sync that
  stops with an error (a write error, §6.6) leaves that error as its report, the line
  `SessionStart` gives; one that timed out on the sync lock leaves none (§6.5) and, like a
  `SessionStart` that did, leaves the project due, so the next prompt starts a background
  sync again (k89).
- Held items (§6.3, k309) are said only when new: the first sync that holds an item, and
  again when its render moves or it stops being declared (its mark in `held.json`, §6.5) – not
  every session, though a local source makes every session sync. The `systemMessage` counts
  them (`skilletor: 1 item(s) held (local edits)`); the `additionalContext` names each –
  `- held (local edits) in user scope: skill foo@mine (hermes) — <paths>; the source is
  unchanged|the source changed too, so it gets no update|no longer declared, so it is not
  removed. Show the edits: skilletor diff foo` (no `diff` for a removal or a missing item, which
  says `missing (<paths>); the source …, so it is not reinstalled`), for a Hermes item
  `. Who made them and when: hermes curator ledger --skill foo`, then the choice (k311): `If the
  user chooses: skilletor discard foo --target hermes --scope user puts the source's version over
  the edits; skilletor detach foo --target hermes --scope user keeps them as the user's own copy,
  without updates` (`removes it with its edits` / `keeps it as the user's own copy` for a removal,
  `reinstalls it` / `keeps it gone, without updates` for a missing item; ` (files the render lacks
  stay)` after discard's part when the item lists an added file, k310) – then one line that asks
  the model to tell the user and leave the decision to them: `- skilletor keeps held items as they
  are, without updates, until the user decides; doing nothing keeps them so. Tell the user about
  them and let them decide: do not revert, merge or discard the edits yourself, and run skilletor
  discard or skilletor detach only when the user chooses it.` A detached copy says nothing. The
  CLI's sync report lists them every time.
- What skilletor reports, in a hook or on the CLI, never carries a control character (C0 but
  tab, DEL, C1), a Unicode bidi control, a line or paragraph separator or an invisible
  zero-width character raw: whatever a config, a source or git's output puts into a line
  shows escaped the JSON way (`\u001b`, `\u202e`, a newline as `\n`), so it stays on its
  line and cannot recolor, move, reorder or hide text in the terminal or the model's context –
  only a CLI error message keeps its own line breaks (a name, an address or a `--path` from the
  command line in it shows a newline as `\n`, k214, k314), and the Codex rules files a hook injects
  are installed content, passed on as they are – while `--json` uses the same escapes, which
  parse back to the original values (k87).
- The plugin also puts the CLI on the Bash tool's `PATH` and ships a `skilletor` skill
  that explains the config format and CLI to the model.

## 9. Security

- A fixed type table with fixed target directories; hooks, `settings.json`, and MCP
  configs are never synchronized. (The one exception to "never touched": the plugin
  requirement a project sync adds to the project's `.claude/settings.json`, add-only, §6.8.)
- Path hardening: item names, tar entries, includes and a source's `path` (§4.1) may not
  leave the source or target root; symlinks in sources are rejected (beneath a `path`: passed
  over on the way down, rejected inside a skill); `url` is HTTPS-only.
- Trust model per 4.3; no `env.*` in the context; pinning via `ref`.

## 10. Repo, build, distribution

```
.claude-plugin/plugin.json      hooks/hooks.json
bin/skilletor                   # sh wrapper → bootstrap/getty-bun.sh run dist/skilletor.js "$@"; follows its own symlinks (k281)
bootstrap/getty-bun.{sh,ps1,cmd} # getty-bun starters: copies of skills/getty-bun-install/bootstrap (k281)
install.sh                      # setup from a plain shell: plugin + a stable `skilletor` on PATH (k141, k281)
dist/skilletor.js               # bun build --target=bun bundle incl. Nunjucks, committed (k279)
skills/skilletor/SKILL.md
skills/getty-bun-install/       # rendered by skilletor itself ("into": "plugin", k286), committed
scripts/bundle.mjs  scripts/check-dist.mjs  scripts/check-starters.mjs
src/cli.ts                      # arguments, dispatch
src/commands.ts                 # config edit commands (add/install/uninstall/trust/source)
src/config.ts                   # load/merge/validate
src/spec.ts  src/probe.ts       # shorthand resolution (4.2), injectable probe
src/sources/{git,url,local}.ts  # resolve(), check()
src/catalog.ts  src/bundles.ts  # scan source → items (plugin.json incl.); bundles, patterns
src/render.ts                   # build item in memory
src/targets.ts                  # harness detection and per-target layout (§14)
src/convert.ts  src/toml.ts  src/frontmatter.ts  # agent Markdown → Codex TOML (§14.7)
src/agentsmd.ts                 # Codex rules file and AGENTS.md pointer (§14.8)
src/engine.ts                   # the pipeline (§6.1), wiring everything
src/apply.ts                    # diff, write atomically, clean up
src/gitignore.ts                # managed .gitignore blocks (§6.4)
src/agent-skills.ts             # skills check for installed agents (§6.7)
src/lock.ts  src/state.ts       # lock; trust, last-check, pending-report, mutex
src/hooks.ts  src/report.ts  src/fsutil.ts  src/gitenv.ts
hermes/skilletor/               # native Hermes Agent plugin: plugin.yaml, __init__.py (§16.4)
test/
.cicd/                          # SimpiCI jobs in oven/bun:<pin> (k282)
```

Boundaries: `sources/*` knows nothing about templating, `render` nothing about the
target filesystem, `apply` nothing about sources. TypeScript; `dist/` bundles Nunjucks and
the hook SDK `@getty/agent-bun-runtime` (k280), and needs no package at run time. The runtime is Bun, the version pinned in `package.json`
(`gettyBun`, `contractVersion` 1 of agent-bun-runtime, starters and SDK v0.3.4), installed per user by the getty-bun
starter on first use; user requirements: `git` and a POSIX `sh` (Windows: PowerShell, or Git Bash for
Claude Code's hooks). Its own repo
`Getty/skilletor`, an entry in the marketplace `getty`
(`https://github.com/Getty/marketplace.git`); develop locally with
`claude --plugin-dir .`.

**From a plain shell** (`install.sh`, POSIX sh, k141, k281): outside a Claude Code session the
plugin's `bin/` is not on `PATH`. It needs `sh`, `awk` and `git` – no Node, no Bun, no JSON
tool (a POSIX awk reader parses Claude Code's JSON). With `claude` on `PATH`, the script adds
`https://github.com/Getty/marketplace.git` when `claude plugin marketplace list --json` lacks `getty` (else
`marketplace update getty`), installs `skilletor@getty` in user scope when `claude plugin list
--json` has no user-scope entry (else `plugin update --scope user`), and writes
`<bin dir>/skilletor` (default `~/.local/bin`): a script, not a link into the versioned
plugin cache, that on every run reads
`${CLAUDE_CONFIG_DIR:-~/.claude}/plugins/installed_plugins.json` and execs the getty-bun
starter of the user-scope `skilletor@getty` install (else another marketplace's user-scope
`skilletor`; project-scope installs never). Without `claude`, or with `--no-plugin`, it
clones the repository (`main`) into `${XDG_DATA_HOME:-~/.local/share}/skilletor` — or takes
the clone it runs from — and symlinks its `bin/skilletor`. A rerun updates the plugin or pulls
the clone (`--ff-only`). It replaces only its own script or a symlink in the bin dir, never
uses `sudo`, and runs every command on `/dev/null`. Windows is refused.

**Start** (k281, k290): every hook runs the getty-bun starter itself – Claude Code in shell
form on the polyglot (`. "${CLAUDE_PLUGIN_ROOT}/bootstrap/getty-bun.cmd" run
dist/skilletor.js hook <event> claude-code; exit $LASTEXITCODE`, one line for sh, Git Bash
and PowerShell; under dash it re-runs once under bash and needs `bash`, `xargs` and `/proc`),
Codex as a string plus `commandWindows` (`powershell.exe … -File bootstrap\getty-bun.ps1 run
…`), timeout 600 s for the first start's download under the starter's lock. The host is a
positional word (`claude-code`, `codex`, `hermes`; missing: `claude-code`): the contract
forbade entry arguments beginning with `-` until agent-bun-runtime 0.2.0, and a plain word
means the same to every hook shell; `--harness` stays accepted as a deprecated spelling.

**Hook I/O** (k280): Claude Code's and Codex's events go through `main()` of
`@getty/agent-bun-runtime` with the host's codec, `onFailure: "silent"` and an input bound
of 16 MiB; the handler returns effects (`notify-user`, `add-context`, `no-decision`). A
stdin that is not the host's payload (empty, not JSON, no `hook_event_name`, another
event's payload, above the bound) runs no hook: exit 0, nothing on stdout, one
`agent-bun-runtime: HOOK_INPUT_INVALID:` line on stderr. Hermes, `__sync-background`, an
event no host has and `cwd-changed codex` keep skilletor's own I/O (stdin read to its end,
malformed input ignored). `bin/skilletor` is
the CLI on POSIX and passes flags through. The Hermes adapter runs the starter (or
`$SKILLETOR_BIN`, else `skilletor` on `PATH`) and once per session `ensure` in the background
with a 600 s limit. Offline without an installed Bun the starter exits 1 with a `getty-bun:`
line before skilletor runs; the hooks' exit-0 rule holds from skilletor on. The starters
carry the macOS targets; macOS and Claude Code on Windows have run them with skilletor on CI
runners only, not on a user's machine yet.

**Build and checks** (k279, k282): `bun build --target=bun` from the checkout root
(`scripts/bundle.mjs`, no checkout path in the bundle); `check-dist` rebuilds with the pinned
Bun and compares bytes; `check-starters` renders `getty-bun-install` afresh with this
checkout's bundle and compares it with `skills/getty-bun-install/` and `bootstrap/`.

## 11. Tests

TDD with `bun test` (per-file isolation, `--parallel`). Unit tests per module against temp directories; `spec.ts` as a
table test over all shorthand rows; git sources against local bare repos (`file://`),
URL sources against a local HTTP server with ETag; hooks as a black box (stdin JSON →
stdout JSON). End-to-end: fixture source → `sync` → verify the tree + lock, then a second
round with a changed source or changed variables. Security cases: traversal, symlink,
untrusted source, foreign target path. CI checks that `dist/` matches the source.

## 12. Spike – result

Run on 2026-09-22 against real Claude Code (CLI, Opus 4.8), together with the user in a
live session. Test artifacts (skill/agent/rule) were written with unique sentinels and
removed again afterward.

**Methodology note:** "was the rule loaded?" was measured by whether the harness actually
**injected the rule content into the model context as a `system-reminder`** – not by
whether the model "knows" the marker string (which was in the self-authored file).
Otherwise the spike would be measuring itself.

| # | Test | No reload (mid-session) | After `/reload-plugins` |
|---|---|---|---|
| 1 | New skill (`~/.claude/skills/` **and** project `.claude/skills/`) | **usable immediately** – the Skill tool resolves the fresh SKILL.md (sentinel confirmed), and the skill listing in the `system-reminder` updates within the same turn | n/a |
| 2 | New agent file (`~/.claude/agents/`) | **not spawnable** – `Agent type … not found` | **spawnable** – registration takes effect from the **next prompt after** the reload (still `not found` in the reload turn itself) |
| 3a | New rule without `paths` (user scope) | **not injected** | **injected** – from the next prompt after the reload; unconditionally active |
| 3b | New rule with `paths` (project scope) | not injected | **loaded, but conditional** – injected only when a file matching the glob is in the active context |
| 4 | Skill the `SessionStart` hook writes itself | **visible in the same session** – follows necessarily from Test 1: a skill written *mid-session* is usable immediately, so one written at session start is all the more so (not separately verified, a fortiori) | n/a |

**Core finding:** skills are fully dynamic (no reload, usable at once). Agents and rules
are cached at session start / at the last `/reload-plugins`; an agent/rule file written
mid-session does **not** take effect on its own, only after `/reload-plugins` (or
restart), and then from the **next** prompt.

**Qualification (k303, k304):** the spike measured *new* skills. In a real session (k303,
Claude Code 2.1.341, `claude -p`, Linux) a skill the `SessionStart` hook *updated* – the
session had loaded it about 1.3 s before the rewrite – still came with its old body from a
Skill call after Claude Code's watcher had logged the change; the next session had the new
body. Nothing measured shows the same session picking up the update, so an updated skill is
reported active from the next session.

**Activation hints derived for §8:**

| Item type | Hint |
|---|---|
| `skill`, new | "active now" |
| `skill`, updated | "active from the next session" (k304) |
| `agent` | "active after `/reload-plugins` or restart" |
| `rule`  | "active after `/reload-plugins` or restart" (paths rules additionally only when a matching file is in context) |

Practical consequence for the plugin: the `SessionStart` hook that pulls new items makes
**new skills usable immediately**; an **updated skill** may keep its old body in that session
and is reported active from the next one (k304); newly pulled **agents/rules** are not loaded
in the *same* session (the hook writes them only after the start scan already ran) and become
active in the **next** session or after `/reload-plugins`. The report must state this honestly
per item.

## 13. Non-goals (for now)

Monitor-based timer instead of a prompt hook · checksum pins for tarballs · aliases
(`as`) for items · further types (`commands`, `output-styles`) · automatic import of a
manage-skills configuration. (The Codex target moved into scope: §14.)

## 14. Harness targets / Codex

A third harness, Hermes Agent (`hermes`), is §16: its own document,
`2026-10-04-hermes-target-design.md`. Where this section says "both harnesses" or lists
two, it was written before it; detection, `targets`, the one lock per scope and the
per-target rendering below hold for `hermes` as they stand.

skilletor installs for one or both of two **harnesses**: Claude Code (`claude`) and the
OpenAI Codex CLI (`codex`). Phase 1 covers detection, the per-target layout, skills for
Codex, and the Codex plugin wiring; phase 2 converts agents to Codex agent-role TOML
(§14.7); phase 3 delivers rules through skilletor's `SessionStart` hook, with a rules file
and a pointer in `AGENTS.md` (§14.8).

### 14.1 Which harnesses: detection and `targets`

By default skilletor **auto-detects** the harnesses in use on the machine, by markers the
harness itself creates and skilletor never does (so `~/.claude/` alone does not count –
skilletor's own config lives there):

| Harness | In use when any of these exists |
|---|---|
| `claude` | `~/.claude.json`, `~/.claude/settings.json`, `~/.claude/projects/` |
| `codex` | in `$CODEX_HOME` (default `~/.codex`): `config.toml`, `auth.json`, `sessions/`, `installation_id` |

Codex writes `installation_id` on its first run of any kind; Claude Code writes
`~/.claude.json` on its first run. The marker lists are injectable (`EngineContext.markers`)
so tests never look at the real machine.

The optional user `targets` overrides machine detection. Project selection is independent of
which harness invokes the CLI or hook (k229, 2026-11-15):

1. **Machine targets** = `targets` from the user config if set, else the detected set.
   If that is empty, `sync`, `check` and `status` fail with a config-style error that names
   the markers and tells the user to set `targets` in `~/.claude/skilletor.json`
   (nothing is touched). Hermes still requires explicit user opt-in (§16).
2. **User scope** installs for the machine targets. A user-only operation does not inspect
   project evidence or the project lock; a damaged project lock cannot block it.
3. **Project scope** first uses explicit `targets` from `skilletor.local.json`, otherwise
   `skilletor.json`, intersected with machine targets. A project can only narrow, never add
   a machine-disallowed harness. An empty explicit intersection installs nothing and warns.
4. **Without explicit project targets**, infer the project's subset from its own harness
   files, even when user `targets` is explicit. Claude instructions/settings/items indicate
   Claude; own `.agents` skills or `.codex` files indicate Codex; own `.hermes` files can
   indicate Hermes only after machine-level opt-in. Generic `AGENTS.md` alone identifies no
   single harness. A skill directory needs a `SKILL.md` or an explicit user-owned link;
   foreign auxiliary files left after removing a managed skill cannot reactivate it.
5. **Generated artifacts are not evidence:** skilletor config/state/lock, lock-owned files,
   `.local.*` items, installed-skill markers, fixed rules/pointer/ignore blocks, and settings
   containing only generated plugin/marketplace declarations. An empty settings object is
   likewise insufficient. Adding skilletor's settings must not change the inferred set.
6. **No reliable evidence:** use the sole machine target when there is exactly one. With
   multiple machine targets, preserve the entire project scope and emit an actionable
   warning to set project `targets`. This unresolved state is not an empty target selection
   that removes existing files; user-scope work may continue.

The inference is read-only, never follows arbitrary symlink trees or executes project files,
and is deterministic. Repeated syncs and alternating harness hooks must
not change targets merely because skilletor wrote or removed its own artifacts. A definite
selection reconciles only owned outputs (§14.3); unknown lock prefixes and foreign files
remain untouched. Details and rationale:
[`2026-11-15-project-targets-design.md`](2026-11-15-project-targets-design.md).

`targets` must be a non-empty array of known harness names without duplicates.

### 14.2 Layout per target

| Type | `claude` | `codex` |
|---|---|---|
| skill | `<base>/.claude/skills/<name>/` (+ its own `.gitignore`, §6.4) | `<base>/.agents/skills/<name>/` (+ its own `.gitignore`) |
| agent | `<base>/.claude/agents/.local.<name>.md` | user: `$CODEX_HOME/agents/.local.<name>.toml` (default `~/.codex`); project: `<repo>/.codex/agents/.local.<name>.toml` (§14.7) |
| rule | `<base>/.claude/rules/.local.<name>.md` | a section of `$CODEX_HOME/skilletor-rules.md` (user) or `<repo>/.codex/skilletor-rules.md` (project), injected by the hook, pointed to from `AGENTS.md` (§14.8) |

`<base>` is `~` (user scope) or the project root (project scope). The user-scope Codex agent
root is the one root that need not lie under `<base>`: it follows `$CODEX_HOME`
(`EngineContext.codexHome`, injectable for tests). Codex reads user skills
from `~/.agents/skills` and project skills from `<repo>/.agents/skills`; SKILL.md files are
compatible as they are (Claude-only frontmatter keys are accepted). In code the table is
`LAYOUTS` in `targets.ts`: per harness a lock-key prefix, per supported type a function
from the scope (base, scope, Codex home) to the root directory, and the types that are
sections of a managed block rather than files (`blockTypes`, Codex rules). `apply` receives a key →
root function and knows nothing else about harnesses. The per-type output mapping (agent
Markdown → TOML, `convert.ts`) runs in the engine between render and apply.

Every item type has a Codex form, so there is no "not installed for Codex" note any more.

### 14.3 Rendering, lock, ownership

- Every item is rendered **once per target**, with `harness` in the context and
  `target.dir` set to that target's root. The empty-render skip (§5) applies per target: a
  skill gated by `{% if harness == "claude" %}` is installed for Claude and skipped for
  Codex.
- **One lock per scope**, still at `<base>/.claude/skilletor.lock.json`. Claude entries keep
  their key (`skills/foo`) so existing locks stay valid; Codex entries are keyed
  `codex:skills/foo` / `codex:agents/foo`, with file paths relative to that Codex root
  (`.agents` for skills, the Codex home or `<repo>/.codex` for agents). Ownership,
  conflicts, `--force` and drift rules (§6.3) apply per path, unchanged.
- A target that is no longer active (switched off in `targets`, or no longer detected) has
  its entries deleted like undeclared items on the next sync. Entries with a harness prefix
  this version does not know are kept untouched.
- `check` reports a change not only when a source moved but also when the lock does not
  match the active targets (an item locked for one active target but not another, or an
  entry for an inactive target), so SessionStart syncs a newly enabled harness without
  waiting for a source change. Likewise when the installed state does not match the
  layout of §6.4 (k64), so an upgrade from an earlier version migrates in the first
  session: an agent or rule entry (Claude, or a Codex agent) whose files lack the
  `.local.` prefix; with `gitignore` enabled a skill entry without skilletor's
  `skills/<name>/.gitignore`, with it disabled one that still has it (told apart by its lock
  hash – with the switch off a `.gitignore` the source ships installs as shipped); a
  project that is not in use (§6.4) but holds a skilletor block in one of its roots; or a
  project's `.worktreeinclude` block that is not the fixed one (§6.4, k124). And
  when the lock does not match what the config declares (k70): an explicit item an active
  target lacks, or holds from another source; an entry no explicit item, wildcard or
  bundle declares any more; a wildcard or bundle with nothing installed; an entry a failed
  sync left partial (§6.2, k71). And when a scope's render inputs changed (k76, below). The
  test stays offline and read-only: the lock, the state dir, two existence tests, at most
  one small read per root of a project not in use, one of the project's `.worktreeinclude`,
  and for a project in use its git remote
  (`git remote get-url origin`, a local config read).
- **What a sync cannot reach costs one sync, not one per session** (k70). Drift a sync
  leaves in place although every source it needed was resolved and scanned – an item the
  source lacks, a lasting conflict, a template error, a wildcard that matches nothing – is
  recorded per lock in `unreached.json` (§6.5), and `check` does not count it again. The
  next sync that runs anyway (a source moved, other drift, `skilletor sync`) tries it anew
  and replaces the record; a conflict resolved by hand is picked up then. A sync that stops
  with an error clears the record (k71): the lock may hold a partial entry again, so every
  drift counts until a sync finishes. Drift kept by a source that could not be resolved or
  scanned stays counted, so each session retries it; drift that needs an untrusted source is
  not counted – the trust request stands for it. Drift of an entry the last sync held for its
  local edits (§6.3) is not counted, whatever the record says: it waits for the user. Once those
  edits are undone (or an archived skill is back) the entry itself counts (k322): the sync that
  held it recorded the moved source as read, so nothing else would bring the update. `check`
  reads the files of the entries in `held.json` for that, and no others. The sync it asks for
  drops the mark – also when it could not update the item although it read every source.
- **A source moved** means: since the last sync read it (k80). Each sync records per lock in
  `sources-read.json` (§6.5) the version of every source it resolved and scanned, with the
  backend it read it through (kind, address, and a git source's ref) and the `path` it scanned
  it with (k126), and `check` compares
  the source with that – not with the lock, which holds nothing of a source whose items a
  sync could not install (every one blocked by a conflict, missing from the source, an empty
  wildcard over it), and can hold an item kept at an older version than the rest of its
  source (removed upstream, a conflict or template error on an update). Compared with the
  lock, such a source can read as changed in every session, re-syncing and repeating the
  warnings the last sync gave. A version read through another backend proves nothing for this one: after
  a changed URL or ref the source counts as changed and syncs once. Nor does one read with
  another `path`: the same tree offered other items, so a changed `path` – compared as a list,
  `"skills"` being `["skills"]` – is one sync too, though the source did not move. A source a sync tried
  but could not resolve or scan keeps what an earlier sync read of it; a source no sync
  needs any more leaves the record with the next sync. Each write also drops the record of
  every other lock whose key is no absolute path or whose directory, the scope's `.claude`, no
  longer exists – a removed worktree, a relative `--project-dir` of a release before k254 – the
  directory and not the lock, which a sync that installed nothing does not leave.
  `unreached.json` and `render-inputs.json`, keyed by lock path and written in the same step,
  drop the same records with each of their writes (k255); `last-check.json` drops the marks
  of gone projects by its own rule (§6.5). With no
  record – before the first sync, or after one that stopped with an error, which clears it
  with `unreached.json`, or once a write dropped it – `check` compares with the lock's
  version as before; a malformed record counts as none.
- **Vars changed** (k76) means: since the last sync rendered with them. Each sync records per
  lock in `render-inputs.json` (§6.5) one hash of what every item of the scope rendered with
  apart from its source and its lock key – the config's merged `vars` (user < project <
  local; key order is no change) and, in the project scope, `project.dir`, `project.name`
  and `project.git_remote` – and `check` counts a scope whose inputs now hash differently.
  The hash also takes a render format (k107), a number a release bumps when a sync makes
  other output of the same sources and inputs (2: the executable bit, k99, §6.2): the
  record an earlier version wrote then differs once, and one sync brings what that version
  installed up to date.
  One hash per scope, not per item: a var no template uses costs one sync that writes
  nothing (and reports nothing); telling which vars a template reads would take more than
  Nunjucks reports. Not among the inputs: source defaults and bundle vars (they move with
  the source's version), `harness` (the targets test above), `scope` and `item` (fixed by the
  lock key), `target.dir` (from the lock's base and `$CODEX_HOME`, the environment of
  whichever harness started the session), `host.*` and `user.*` (the machine – a home shared
  by several hosts would sync at every switch); after such a change `skilletor sync`
  re-renders. With no record – the first session after an upgrade from a version without
  it, after a sync that stopped with an error (which clears it with `unreached.json`), a
  malformed one, or once a write dropped it – a scope counts as changed and one sync
  records it: counted as unchanged, a var changed before the upgrade or around a failed
  sync would stay unrendered. A scope that declares
  nothing and holds no lock entries records nothing and never counts, so a directory
  without skilletor config costs no sync; nor does a scope whose every source is untrusted –
  the trust request stands for it. A sync that could not resolve or scan a trusted source
  it needs keeps the earlier record: that source's items were not re-rendered, so the change
  stays open, like drift that source keeps.
- **Git hygiene** (§6.4): Codex skills carry their own `.gitignore` like Claude skills, so
  `<project>/.agents` and `~/.agents` get no block (one left by an earlier version is
  removed). `<project>/.codex/.gitignore` and `$CODEX_HOME/.gitignore` hold the fixed block
  `agents/**/.local.*`, `skilletor-rules.md` while that root holds managed Codex agents or
  the rules file; `$CODEX_HOME` only under the work-tree condition of §6.4.

### 14.4 Report and status

Claude-only output is unchanged. Codex items appear under their lock key (`codex:skills/foo`)
in the text report, and the hook context marks them `(codex)` with the activation hint
"active from the next Codex session". Measured on Codex 0.153.4 (k149): a skill written
during a session – by a `UserPromptSubmit` that synced a checkout the session moved into – is
on disk in time for that turn's `SubagentStart`, but Codex itself
lists it only from the next session. `status` lists each declared item
once per target and names the targets in the scope header when they are not just `claude`;
`status --json` carries `targets` per scope.

### 14.5 Plugin wiring for Codex

- `.codex-plugin/plugin.json` (name `skilletor`, same version as `package.json` and
  `hermes/skilletor/plugin.yaml`, enforced by a test; `.claude-plugin/plugin.json` carries
  no version) points at `./skills/` and
  `./hooks/codex-hooks.json`. Codex has the same `SessionStart`/`UserPromptSubmit` events and
  hook JSON shape and sets `CLAUDE_PLUGIN_ROOT` for plugin hook commands; the Codex file
  differs from `./hooks/hooks.json` by its starter (`sh getty-bun.sh`, plus `commandWindows` on
  `getty-bun.ps1`, where Claude Code dot-sources the `.cmd` polyglot) and the host word `codex`
  on each command, `"additionalContextLimit": 0` on `SessionStart` (§14.8), a Codex-only key,
  the missing `CwdChanged`, an event Codex does not have, and the missing `PostToolUse` –
  Codex's Bash `cd` never moves the hook `cwd` (§8). Its `UserPromptSubmit` syncs a checkout
  the session moved into, awaited (§8).
- Codex does not set `CLAUDE_PROJECT_DIR`; one inherited from a Claude Code shell is ignored
  under the host `codex` (k316), or a session in a repository without a skilletor config would
  sync that shell's project and get its rules. The hook takes the git top level of the
  hook input's `cwd` (else `cwd` itself) as the project root, so a session started in a
  subdirectory still finds `<repo>/.claude/skilletor.json`. `SKILLETOR_PROJECT_DIR` is
  honoured (§8): the background sync a prompt starts gets its project through it.
- Plugin hooks run in Codex only after the user trusts them (`/hooks`). Codex cannot put a
  plugin's `bin/` on `PATH`; a separately installed CLI may still be there and is usable.
  Otherwise use the plugin launcher by absolute path (`bin/skilletor`, which runs the getty-bun starter).

### 14.6 Known warts (phase 1)

- Config, lock and state stay under `.claude/` (`~/.claude/skilletor.json`,
  `<repo>/.claude/skilletor.json`) for both harnesses, even on a Codex-only machine.
- `CLAUDE_CONFIG_DIR` (k145) is the user scope's `.claude`, as it is Claude Code's: the user config, the
  lock, the Claude roots, the state dir (`<dir>/skilletor`), the agent skills lookup and plugin
  cache, Claude Code's plugin state (§6.8) and its detection markers (`<dir>/.claude.json`,
  `settings.json`, `projects`) all lie under it; an empty value is unset. The project scope is
  unaffected. Codex and Hermes homes have their own variables.
- Detection is re-evaluated on every run: a harness that disappears (e.g. `~/.codex`
  deleted) has its installed items removed on the next sync. Pin `targets` to avoid that.
- The user-scope Codex agent root follows `$CODEX_HOME` at sync time. Changing
  `$CODEX_HOME` between syncs strands the files under the old root (the lock stores paths
  relative to the root, not the root itself).

### 14.7 Codex agents (phase 2)

A Codex agent role is a TOML file; Codex 0.153 reads `$CODEX_HOME/agents/*.toml` and, in a
**trusted** project only, `<repo>/.codex/agents/*.toml` (an untrusted project's `.codex/` is
ignored with a warning – document, don't work around). skilletor renders the Claude agent
Markdown (`agents/<name>.md[.njk]`) **for the `codex` harness** – so a template can branch on
`harness` – and converts the result:

| TOML key | From |
|---|---|
| `name` | frontmatter `name`, else the item name |
| `description` | frontmatter `description`; missing or empty → not written for Codex, one warning (Codex rejects a role without one) |
| `developer_instructions` | the body after the frontmatter, verbatim |
| any key | the optional frontmatter object `codex:`, passed through as top-level TOML keys; it overrides the keys above |

- `codex:` values may be strings, numbers, booleans, string arrays, or one level of tables
  whose values are of those kinds. Anything else (null, nested tables, mixed arrays) is
  dropped with one warning naming the key; the rest of the item is written. Values are
  not validated against Codex's schema: Codex does that at load time and ignores the whole
  role on a bad value (measured: a `nickname_candidates` entry with quotes → "may only
  contain ASCII letters, digits, spaces, hyphens, and underscores").
- Claude-only keys (`model`, `tools`, `allowed-tools`, `color`, …) are **not** carried over
  and nothing is reported for them: there is no faithful mapping, and a silent guess
  (`model: sonnet` → some Codex model) would be worse than none. Put Codex values under
  `codex:` instead, e.g. `codex: { model_reasoning_effort: high, sandbox_mode: read-only }`.
- **`skills:` stays on the Claude side.** Codex deserializes agent-role files strictly: any
  unknown key makes it ignore the whole role (measured on Codex 0.153.4), and the role file
  has no field for skills. The top-level `skills:` list is therefore not converted, like
  every Claude-only key; it is neither written nor checked for the Codex copy.
- **Empty body = skipped for Codex** (§5 per target): Codex rejects a blank
  `developer_instructions`, so an agent whose body is whitespace-only after the frontmatter
  is skipped for Codex – template or not – and a copy installed earlier is removed.
- A frontmatter that cannot be read (YAML outside the supported subset: block/flow
  sequences of scalars, nested mappings, plain/quoted/block scalars) is treated like a
  template error: warning, the Codex copy stays at its old state.
- Conversion errors never affect the Claude copy of the same item.

**TOML writing** is skilletor's own ~100-line serializer (`toml.ts`), not a dependency: the
only runtime dependency stays Nunjucks (§10), and only strings, numbers, booleans, string
arrays and one level of tables are needed. `developer_instructions` is written as a
multi-line literal string (`'''`) when it can be (no `'''`, no control characters, no CR,
no trailing `'`), else as a multi-line basic string with every `\` and `"` escaped, so no
content can close the string early. Round-trip tests parse the output with `smol-toml`
(devDependency only); Codex's own loader accepts the files (manual check via the app-server's
`configWarning`s, which name every malformed role file).

### 14.8 Codex rules (phase 3, reworked by #50)

Codex has no rules directory. Its only always-loaded instruction file is `AGENTS.md`, which
is usually committed, cannot be partly ignored and is cut at `project_doc_max_bytes`. So
skilletor does not put rule text there. Rules reach Codex through **skilletor's own
`SessionStart` hook**; a gitignored **rules file** per scope holds the same text for the
case where the hook's message is gone (compaction); `AGENTS.md` carries only a short
**pointer** to that file.

**Rules file** – one per scope, wholly owned by skilletor: `$CODEX_HOME/skilletor-rules.md`
(user, default `~/.codex`) and `<repo>/.codex/skilletor-rules.md` (project):

```
<!-- skilletor:rules scope=project -->
<!-- managed by skilletor — edits are overwritten; change the rule in its source -->

<!-- skilletor:rule k8s source=shared -->
Applies when working with files matching: `k8s/**`, `*.yaml`.

…rule body…
```

- **Sections:** one per rule, sorted by rule name, each opened by its marker comment
  (name and source). The body is the rule rendered **for `codex`**, frontmatter removed. A
  `paths:` frontmatter (Codex cannot load conditionally) becomes the leading "Applies when
  working with files matching: …" line; other frontmatter keys are dropped. A rule whose
  body is blank for Codex (empty render, or an empty file) is skipped for Codex. A rule
  whose body contains a skilletor marker line is not written (warning) – it would corrupt
  the file.
- The file is wholly skilletor's: an existing file of that name that skilletor did not
  write is overwritten without a conflict report.
- The file exists exactly when the scope has at least one Codex rule; it is deleted when
  the last one goes or Codex is switched off (§14.1). The project file is listed in the
  managed block of `<repo>/.codex/.gitignore` (§14.3).
- **Lock and ownership:** each rule keeps an entry `codex:rules/<name>` with
  `"block": true` and `files: { "skilletor-rules.md": <hash of its section> }`. `apply`
  records such entries (added / updated / unchanged / removed by hash) but never touches
  disk for them; the engine then rebuilds the file from the new lock. A rule kept because
  its source is unreachable keeps its section text from the file. A section edited or
  deleted by hand is restored and reported as an overwritten local change
  (`<file>#rules/<name>`, e.g. `.codex/skilletor-rules.md#rules/k8s`). `status` and
  `check` treat these entries like any other.
- **Migration:** a lock entry written by the old design (`files: { "AGENTS.md": … }`)
  counts as changed and is rewritten under the new file name on the next sync; the old
  rule sections leave `AGENTS.md` because the managed block there is rebuilt as the pointer
  below. Nothing is reported as a local change for that move.

**Hook injection.** The Codex plugin gets its own hooks file, `hooks/codex-hooks.json`
(`.codex-plugin/plugin.json` points at it; Claude Code keeps `hooks/hooks.json` unchanged).
Its commands pass the host `codex`; the `SessionStart` handler uses the matcher
`startup|resume|clear` and sets `"additionalContextLimit": 0`.

- `skilletor hook session-start codex` syncs as before, then – when the input's
  `source` is `startup` or `clear`, or missing – puts at the start of `additionalContext`
  the rules file of the user scope, then the one of the project scope (each only when
  present and Codex is a target of that scope), read from disk, so a failed or timed-out
  sync still delivers the last good rules. The sync report follows the rules, so the
  message begins with `<!-- skilletor:rules` as the pointer says. On `resume` no rules are appended: the first copy is still
  in the resumed history and a second one would duplicate it.
- `skilletor hook user-prompt-submit codex` injects rules in one case (k155): the session moved
  from its recorded cwd into another checkout – another git top level (§8). Its context then
  begins with that checkout's **project** rules file, read from disk after the move's sync, so
  also when the lock already matched and the move says nothing else, and when the sync failed
  (the last good rules); under the same conditions as at `SessionStart` (the file exists, Codex
  is a target of the project scope). The user scope's file is in the context since
  `SessionStart` and is not repeated. One line follows the rules: they are the project rules of
  `<dir>`, replace those of the checkout the session came from, and are to be read from the
  file (absolute path) if their text is cut. After it come a pending report and the move's own.
  - Once per move: the same cwd again, a move within one checkout, and a session without a
    recorded cwd (its rules may be in the context already) add nothing. Moving back into an
    earlier checkout injects again, so the rules that count now come last.
  - A move into a place without such a file (k315) – a checkout, a directory without a skilletor
    config, the home dir – would leave the old checkout's rules in the context unchallenged. When
    the checkout left has a project rules file under the same conditions, one line stands where
    the rules would: `skilletor: the project rules of <old> do not apply in <new>; no project
    rules replace them. The user rules still apply.` – the last sentence only while there is a
    user rules file. No line when the old checkout is gone from disk (nothing shows whether it had
    rules), nor when `SKILLETOR_PROJECT_DIR` keeps it the session's project (§8).
  - `UserPromptSubmit` has no `"additionalContextLimit": 0`, so Codex cuts a context over its
    default limit in the middle (Measured, below); hence the line with the path. Setting the key
    would deliver long rules whole, but any change of `hooks/codex-hooks.json` makes every user
    trust the hook again.
  - A file that cannot be read is one warning line, as at `SessionStart`, and no line of the
    kind above: the checkout has rules, and the warning names their file.
- With the host `claude-code` (the default) nothing changes.

**Pointer in `AGENTS.md`.** Each scope whose rules file exists keeps one managed block in
its `AGENTS.md` – `$CODEX_HOME/AGENTS.md` (user) or `<repo>/AGENTS.md` (project):

```
<!-- skilletor:begin -->
<!-- managed by skilletor — edits inside are overwritten -->
Additional rules for this project are managed by skilletor. They are normally provided at
session start as a developer message beginning with `<!-- skilletor:rules`. If that message
is not in your context (for example after context compaction), read
`.codex/skilletor-rules.md` before you start a task, and follow it.
<!-- skilletor:end -->
```

The user-scope text says "for all projects" and names the absolute path of the user rules
file. The block's text is fixed, so it changes in a project's diff only when Codex rules
appear or disappear there.

- **Placement:** content outside the markers is never modified. A missing file is created
  with just the block; a file without a block gets it appended after a blank line. When
  the rules file goes, the block is removed, and if nothing but whitespace is left the file
  is deleted (a file skilletor created is thus removed again).
- **Refusals** – warning, the pointer block is not written or changed in that scope,
  `--force` does not override. The rules file and the hook injection are unaffected.
  - malformed markers: `begin` without `end`, `end` before `begin`, either one twice;
  - `AGENTS.md` is a symlink (commonly `CLAUDE.md` ↔ `AGENTS.md`: writing through it would
    send Claude to the Codex rules), a directory, or unreadable;
  - `claude` is also a target of the scope and a Claude memory file is the same file as the
    `AGENTS.md` (the other direction: `CLAUDE.md` → `AGENTS.md`, or a hard link). Checked:
    `<repo>/CLAUDE.md` and `<repo>/.claude/CLAUDE.md` (project), `~/.claude/CLAUDE.md` against
    `$CODEX_HOME/AGENTS.md` (user); compared by real path (a dangling link counts by its
    target) or device + inode. With Claude not a target, the block is written.
- **Warnings** for the pointer: an `AGENTS.override.md` next to the `AGENTS.md` (Codex
  reads the override instead); a project `AGENTS.md` larger than `project_doc_max_bytes`
  (default 32768; read from the top level of `$CODEX_HOME/config.toml` when set there) –
  Codex cuts project docs from the end, where the pointer sits.

**Hook trust.** Codex skips plugin hooks until the user trusts them (`/hooks`), without any
message – then Codex gets neither syncs nor rules. When Codex is a machine target, `status`
and the report warn once if `$CODEX_HOME/config.toml` has no `[hooks.state."<key>"]` entry
with a `trusted_hash` for skilletor's `SessionStart` handler (key
`skilletor@<marketplace>:hooks/codex-hooks.json:session_start:0:0`, matched on the
`skilletor@` prefix and the `:session_start:` part). A stale hash (hook changed by an update,
Codex shows it as "modified") is not detected. Every change to `hooks/codex-hooks.json`
makes users trust the hook again – note it in the release notes.

**Measured on Codex 0.153.4** (isolated `CODEX_HOME`, test plugin, rollouts inspected,
model asked; 2026-09-23, ticket #50):

- `additionalContext` becomes its own developer message after the `AGENTS.md` message and
  before the first prompt. Default limit ≈ 2 500 tokens, cut from the middle with the full
  output spilled to a temp file; `additionalContextLimit: 0` passes it whole, also from a
  plugin's hooks file.
- `SessionStart` runs in `codex exec` too. On `resume` it runs again (`source: resume`) and
  its output is appended a second time.
- Compaction drops the hook message (it is not in the replacement history); the model then
  knows the rules only from the summary. `AGENTS.md` is injected again after compaction.
  `SessionStart` with matcher `compact` did not fire on a manual compaction; `PostCompact`
  fires but its `additionalContext` is not injected. Automatic mid-turn compaction was not
  reproduced.
- Pointer after compaction: 5/5 runs followed the test rule, 4/5 read the rules file
  first; without the pointer 4/5 followed from the summary alone (one salient rule – a weak
  discriminator; many detailed rules were not measured).
- Codex's `AGENTS.md` reading (measured with `codex debug prompt-input`): the global file
  first, then `--- project-doc ---`, then project files from the repo root down to the cwd,
  in one `# AGENTS.md instructions for <cwd>` message; `AGENTS.override.md` replaces
  `AGENTS.md`; project docs are cut at `project_doc_max_bytes` from the end; the global file
  was not truncated at 40 000 bytes.

## 15. Bundles

A source can name a set of its own items so that a project declares one entry instead of
repeating the same list everywhere.

### 15.1 Format

One file per bundle, `bundles/<name>.yaml` (or `.yml`; both for the same name is an error
for that bundle). Read through the SDK's strict `Bun.YAML` reader (`config`): mappings, block and flow
sequences, plain and quoted scalars; anchors, aliases, tags, several documents and `? key`
are refused. Agent-file frontmatter keeps skilletor's own subset parser
(`src/frontmatter.ts`), because it must tell `1` from `1.0` for the Codex TOML.

```yaml
description: Everything for Perl projects
skills: [perl-*, testing]
agents: [perl-reviewer]
rules: [something, perl-*]
bundles: [base]
vars:
  perl_version: "5.40"
  kubernetes: false
```

| Key | Meaning |
|---|---|
| `description` | Shown by `skilletor available` (required) |
| `skills`, `agents`, `rules` | Item names or patterns (`*` as in §3) of that type: bare = this source, `name@<spec>` = another source by address (§15.6) |
| `bundles` | Other bundles of this source (bare names only), included recursively |
| `vars` | Var defaults for the items this bundle yields |

Every key but `description` is optional. An entry of another source names that source by
its address, never by a config name, so a bundle means the same on every machine (§15.6).

A source configured with a `path` (§3, §4.1; k126) has no bundles: `bundles/` is not read,
`available` lists none, and a declared `name@source` is the bundle that does not exist
(§15.4).

### 15.2 Expansion

At sync time, per scope and after the source resolves (§6.1 step 3), each declared bundle
is expanded against the source's catalog: explicit names and patterns per type, then the
included bundles, depth first. The result is a set of `(type, name)` items, each carrying
the bundle chain it came through. Expansion runs on every sync, so a bundle edited
upstream takes effect on the next sync like any wildcard.

- An item reached through several bundles of the same source is installed once.
- The items a bundle yields join the overlap rules of §3 exactly like wildcard-yielded
  items: an explicit entry wins (silently for the same source, with a warning for a
  different one); the same name from two different sources is skipped with a warning and
  an installed copy stays.
- A pattern that matches nothing and a name that the catalog lacks each give one warning.
- Empty-render skip (§5), targets and per-harness output (§14) apply unchanged.

### 15.3 Vars

Merge order for an item a bundle yields:

`source defaults < bundle vars < user < project < local`

"Source defaults" are those of the item's own source – for an item of another source,
that source's `skilletor.json`.

- Bundle vars apply only to the items that bundle yields; they never change another item.
- Nested bundles: along one chain the outer bundle wins over the included one (`perl`
  including `base` → `perl`'s value).
- Conflict: if one item is reached through two chains whose bundle vars set the same key to
  different values, neither applies for that key – the item gets the next level down
  (source default, if any) – and the report warns once, naming both bundles.
- Explicitly declared items do not receive bundle vars, even when a bundle also yields them.

### 15.4 Errors

These affect only the bundle concerned; other entries sync normally, and items the bundle
installed before stay installed (kept like an unresolvable source's items, §6.1):

- the bundle does not exist in the source's catalog;
- the file does not parse, carries an unknown key, lacks `description`, or has both
  `.yaml` and `.yml`;
- an entry's `@<spec>` is not a probe-free remote spec (bad shorthand, generic host
  without `https://`, local path);
- an entry's `@<spec>` pins a ref (a GitHub tree link, §4.2; k119): an entry names its source
  by address alone (§15.6), so the ref could only be dropped (`rules: "x@github.com/o/r/tree/v1"
  pins ref "v1", but an entry names its source by address alone: write x@https://github.com/o/r`).
  A link into a directory names a path as well (k126) and is the same error, naming both
  (`pins ref "v1" and path "skills"`);
- an entry's `@<spec>` resolves to a source config load would refuse (§3; k115): a
  `.tar.gz`/`.tgz` address that is not `https://` (`http://…`, `file://…`, `git@host:….tar.gz`)
  is a `url` (§4.2), and a `url` must be `https://`. Checked by load's own check, on the
  source `add` would write, so the error quotes it (`rules: "x@http://host/x.tar.gz" cannot
  be added as a source: sources.host.url "http://host/x.tar.gz" must be an https:// URL`).
  Such a source could never be configured, so this is the bundle's error, not a missing
  source (§15.6): `available` shows it, `install bundle:` refuses it, and `sync` reports it
  instead of `run skilletor install bundle:…`;
- a cycle in `bundles` (`a` → `b` → `a`); the warning names the cycle.

An unresolvable or untrusted source keeps what its bundles installed, as for wildcards.

### 15.5 CLI and status

- `skilletor install bundle:perl@shared [--project]` adds `perl@shared` to
  `install.bundles`. Without a prefix, `perl@shared` resolves to the bundle when no item
  of another type has that name; otherwise it is ambiguous and the error suggests
  `bundle:`. `uninstall bundle:perl@shared` removes the entry.
- `uninstall` of an item that only a bundle declares fails like the wildcard case (§7),
  naming the bundle and the ways out (uninstall the bundle, or gate the item through
  `vars`).
- `available` lists bundles (type `bundle`) with description and their expanded members;
  `--json` includes the members and the bundle's vars.
- `status` marks items `via bundle:perl@shared` (`via` in `--json`) and prints one line per
  bundle with the number of items it currently has installed, like wildcards.
- The lock records items only; a bundle itself has no lock entry. An item a bundle declares
  carries `"via": ["bundle:perl@shared"]` in its lock entry, so `status`, the §15.4 keep rule
  and `uninstall` know the bundle offline. `check` treats a changed
  source as today, so an edited bundle file triggers a sync like any other upstream change.

### 15.6 Items of other sources

A bundle entry `name@<spec>` (patterns allowed: `perl-*@gitlab.com/peter`) names an item of
another source by address. `<spec>` uses the shorthand of §4.2 (`Getty`, `Getty/repo`,
`gitlab.com/peter`, `https://…`, `…tar.gz`); the resolved URL is the source's identity.
Only specs that resolve without a probe are allowed – a generic host (`host.tld/…`) must be
written as a full `https://…` URL – and local paths are not allowed; both are bundle
errors (§15.4). So is a spec that pins a ref (a GitHub tree link, §4.2, k119) or names a
path (a link into a directory, k126): the serving source's own `ref` and `path` apply,
whatever an entry could say – an entry is matched against the catalog that source offers, so
a serving source with a `path` serves the skills beneath it and no agent or rule.

- **Matching:** the entry is served by the configured source (any scope visible to the
  bundle's scope) whose resolved `git`/`url` identity equals the entry's. The config name
  does not matter. A `local` override of that source (author mode) still applies.
- **Missing source during `sync` and the hooks:** never added automatically – a trusted
  source must not be able to pull in an untrusted one, since rendering runs code. The
  report warns once per missing source and bundle (`bundle perl@shared needs
  gitlab.com/peter (https://gitlab.com/peter/skills): run skilletor install
  bundle:perl@shared`); those items are skipped (installed copies stay), everything else
  proceeds.
- **Missing source during `skilletor install bundle:…`:** the CLI expands the bundle first
  and, per missing source, asks on a TTY:
  `bundle perl needs a source you don't have yet: gitlab.com/peter →
  https://gitlab.com/peter/skills — add it as [peter]? (name, or n to skip)`. The default
  name is derived as in §4.2. Accepting adds the source to the config the bundle goes into
  (user, or project with `--project`) exactly like `skilletor add` – which is the act of
  trust (§4.3). Skipping leaves those items to the warning above. Without a TTY the command
  fails before editing anything (exit 1) and prints the `skilletor add <name> <spec>`
  commands to run. The probe of §4.2 (generic hosts) happens here, never in a hook. An
  address config load would refuse as a source (a `url` that is not `https://`, §4.2, k110)
  is never a missing source: it is an error of its bundle (§15.4, k115), so the command
  fails before any question (exit 1, nothing changed), with the bundle's error.
- **Name clash:** the prompt never writes over a source of the config the bundle goes into,
  as `add` never replaces one (§4.2, k102). A name is taken when that config already has it,
  whatever its address (a user `local` override of a project's source included), or when any
  configured source (all files merged, §3) holds it with a different identity. A taken
  derived name makes `<name>-2` (`-3`, …) the default, a typed one is refused and asked
  again; without a TTY the printed command uses that default. A typed name that is not a
  valid source name (§3) is refused and asked again too.
- **Project-declared sources:** a source that exists only in the project config and is not
  trusted yet counts as present but untrusted – the usual trust request applies (§4.3).
- Nested `bundles` stay bare (this source only).
