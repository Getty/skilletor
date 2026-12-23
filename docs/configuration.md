# Configuration: sources, `skilletor.json`, templates

## Sources

A source is a git repo, an HTTPS `.tar.gz`, or a local directory. Declare yours by their git
address — GitHub over `https://` with a `ref`, a repository without GitHub by its real remote:
a source then changes only by a commit and a push. A local directory installs whatever its
work tree holds on the next sync, uncommitted edits included; keep it for
[testing a change before you push it](usage.md#authoring-mode). `skilletor add`
resolves a shorthand once and stores the explicit form, under the name you pass or the one
shown here:

| `<spec>` | resolves to | name |
|---|---|---|
| `Getty` | `git: https://github.com/Getty/skills` | `getty` |
| `Getty/repo` | `git: https://github.com/Getty/repo` | `repo` |
| `hf.co/user` | `git: https://hf.co/user/skills` | `user` |
| `gitlab.com/u/r` | `git: https://gitlab.com/u/r` | `r` |
| `https://github.com/u/r/tree/<ref>` (a browser link; also `…/releases/tag/<tag>`, `…/commit/<sha>`) | `git: https://github.com/u/r` with `ref: <ref>` | `r` |
| `https://github.com/u/r/tree/<ref>/<dir>` (a link into a directory) | the same with `path: <dir>` (see [Skills elsewhere](#skills-elsewhere-path)) | `r` |
| `host.tld/` | `https://host.tld/skills` (probed: git, then `.tar.gz`) | `host-tld` |
| `https://…/x.tar.gz` | `url` (HTTPS tarball) | the host |
| `~/dev/skills`, `./path`, `/abs` | `local` | the directory name |

A git repo other than `skills` is named after the repo, explicit URLs too
(`https://github.com/Getty/karr.git`, `git@github.com:Getty/karr.git` → `karr`); the
default repo after its owner. `add` never replaces a source: the same address again keeps
the entry as it is (a `ref` or `local` you set stays) and syncs — unless that entry is one
config load refuses (a hand-written `"ref": ""`, say), which fails (exit 1, nothing trusted
or changed) until you fix it; a name the config already gives another address fails (exit
1, nothing changed) — pass a name (`skilletor add <name> <spec>`) or `skilletor source
remove <name>` first. A GitHub tree link (`…/tree/<ref>`) pins that ref; the same address
already configured without it or with another ref fails the same way — set `ref` by hand.
A link into a directory (`…/tree/<ref>/<dir>`) stores that directory as the source's `path`
as well, and an entry with no `path` or another one fails likewise — set `path` by hand or
pass a name; `--path <dir>` does the same for the repository's address (see [Skills
elsewhere](#skills-elsewhere-path)). A file link (`…/blob/…`) is refused: a source is a repository or directories of
it, not a file. So is any other page (`…/issues`, `…/pulls`, `…/releases`), naming the
repository to add instead. A link's `?query` and `#anchor` are dropped, and `%`-escapes in
its ref and path decoded (`…/tree/main/my%20skills` → `path: my skills`). Every GitHub form
reads a link the same way (`Getty/karr/tree/v1`, `github:Getty/karr/tree/v1`), and so do the
other known forges' links: GitLab `gitlab.com/g/r/-/tree/<ref>[/<dir>]` (`/-/commit/<sha>`,
`/-/tags/<tag>`; every segment before `/-/` is the project, nested groups included),
Codeberg `codeberg.org/u/r/src/branch|tag|commit/<ref>[/<dir>]`, Hugging Face
`hf.co/u/r/tree/<ref>[/<dir>]` (`datasets/` and `spaces/` repositories too). The segment
after `tree` is always taken as the ref, so write a `/` in a ref as `%2F`
(`…/tree/feature%2Fx/skills`), or add the repository and set `ref` (and `path`) by hand.

A source's layout (convention, no manifest):

```
skills/<name>/SKILL.md[.njk] + companion files
agents/<name>.md[.njk]
rules/<name>.md[.njk]
bundles/<name>.yaml        # optional: named sets of items (see Bundles)
snippets/…                 # includes only, not installable
skilletor.json             # optional: { "description": "…", "vars": { defaults } }
.claude/skills/<name>/     # a project's own Claude layout: read last, best effort
.claude/agents/<name>.md[.njk]
.claude/rules/<name>.md[.njk]
```

Claude plugin repos work too: paths listed in `.claude-plugin/plugin.json` `skills` (a
skill directory, or a directory of them) are added to those under `skills/<name>/` and install as
`skills/<name>/` wherever they sit. So does a project that keeps its skills, agents and rules
in its own `.claude/`: they install as `skills/<name>/`, `agents/<name>.md` and
`rules/<name>.md` like published ones; a name the layout above already offers wins, and a
symlink there, or a copy skilletor itself installed there, is skipped, never an error. For
example:

```bash
skilletor add anthropics          # → anthropics/skills, source "anthropics"
skilletor add obra/superpowers    # source "superpowers"
skilletor add mattpocock          # → mattpocock/skills, skills listed in its plugin.json
skilletor add Getty/karr          # source "karr", a project: its .claude/ skills, agents and rules
```

### Skills elsewhere: `path`

A repository that keeps its skills somewhere else — by category, say, with no `plugin.json`
— offers nothing under the layout above. Give its source entry a `path`: a directory, or a
list of them, relative to the repository root.

```json
"hermes": { "git": "https://github.com/NousResearch/hermes-agent", "path": ["skills", "optional-skills"] }
```

skilletor walks each path down, to any depth: a directory holding a `SKILL.md[.njk]` is one
skill, named after that directory and installed as `skills/<name>/`; it is not searched
further, and everything else on the way (a category's `DESCRIPTION.md`, an index cache,
symlinks, `.git`) is passed over. So a path can be the whole tree, one category
(`skills/research`) or a single skill (`skills/research/arxiv`). A skill carrying
skilletor's own `.gitignore` is a copy a sync installed there and is passed over too, so a
`path` into a project's `.claude/skills` offers its own skills only.

- `path` **replaces** the layout above for that source: it offers those skills and nothing
  else — no `skills/<name>/`, agents, rules, `plugin.json` or `.claude/` items, no bundles.
  The source's `skilletor.json` (description, var defaults) is still read. For both, add the
  repository under two names; they share one clone.
- Two directories with the same name make that one skill an error (`available` shows it,
  `install` refuses it, `sync` warns and keeps an installed copy); every other skill is
  offered. Names that differ only in case (`Foo`, `foo`) count as the same name on every
  system, since macOS and Windows would install both into one directory.
- A path that is absolute, contains `..` or is the repository root (`.`) is a config error;
  one that does not exist, is not a directory or is a symlink makes the source unresolvable
  for that sync — a warning, and what it installed stays.
- `path` is not part of what a source *is*: cache and trust follow the address alone. It
  merges across the config files like `ref` — the user's value replaces the project's, the
  local file's both, as a whole. Changing it syncs once, with the next session.
- The whole repository is still cloned (shallow); `path` narrows what is offered, not what is
  fetched.

`add` sets it for you. A GitHub link into a directory — `skilletor add
https://github.com/NousResearch/hermes-agent/tree/main/optional-skills` stores `ref: main`
and `path: optional-skills`. For any address, `--path <dir>` (repeatable) writes the
directories given: one as a string, several as a list in the order given —

```bash
skilletor add hermes NousResearch/hermes-agent --path skills --path optional-skills
```

writes the entry above. `--path` beside a link into a directory is an error (exit 1, nothing
changed): the link already names one; give the directories either way, not both. An entry of
that name with the same address but other directories fails as for a link; the same
directories in another order or spelling (`./skills/`) keep it.

## Declaring what you want

`skilletor.json` at three levels; the scope follows from which file declares an item:

| File | Scope | Installs into (Claude Code; Codex: see [Codex](codex.md)) |
|---|---|---|
| `~/.claude/skilletor.json` | user | `~/.claude/{skills,agents,rules}` |
| `<project>/.claude/skilletor.json` | project (committed) | `<project>/.claude/{skills,agents,rules}` |
| `<project>/.claude/skilletor.local.json` | machine-local (not committed) | as project |

With `CLAUDE_CONFIG_DIR` set, Claude Code's config dir stands in for `~/.claude` everywhere in the user scope:
the user config, the lock, the installed items, the state dir and the detection markers.

```json
{
  "sources": {
    "shared": { "git": "https://github.com/Getty/skills", "ref": "main" },
    "team":   { "url": "https://skills.example.com/skills.tar.gz" },
    "mine":   { "git": "https://gitlab.com/me/skills", "ref": "v1" }
  },
  "install": {
    "skills": ["perl-moo@shared"],
    "agents": ["karr@shared"],
    "rules":  ["commit-style@team"],
    "bundles": ["perl@shared"]
  },
  "vars": { "kubernetes": true },
  "gitignore": true,
  "checkInterval": 1800
}
```

Only `skill`, `agent` and `rule` are installable — skilletor never syncs hooks,
`settings.json` or MCP configs (it only adds the plugin requirement to a project's
`.claude/settings.json`, see [Sharing a project](usage.md#sharing-a-project-require-the-plugin)). An optional `"targets"` key picks the harnesses to install
for (`claude`, `codex`, `hermes`) — see [Codex](codex.md) and [Hermes](hermes.md).

A source's `git`, `ref` or `local`, when present, must be a non-empty string (omit `ref`
for the remote's HEAD, never `""`), and `url` an `https://` URL; a `path` (see [Skills
elsewhere](#skills-elsewhere-path)) a non-empty string or a non-empty list of them. Anything
else is a config error naming the file, the source and the key — never a field quietly read
as absent.

A source declared in one file can be changed from another: the user config and
`skilletor.local.json` merge over the project's `skilletor.json`, field by field. An entry
there needs no `git`, `url` or `local` of its own when another file gives one, so
`{ "sources": { "shared": { "ref": "v2" } } }` in `skilletor.local.json` pins the project's
`shared` on this machine, and `{ "path": [...] }` re-paths it. A `ref` is used only while the
source is read from `git`, and stays when a higher file gives another `git` without one;
`{ "ref": null }` unpins it — the files below lose their `ref`, the remote's HEAD is used, and
a file above may pin again. A source no file gives a backend is a config error naming the
source and the files declaring it, so `source remove` refuses to remove the one entry giving
the backend while another file keeps an entry without one; the error names those files. Your user config's sources alone build your user-scope items, so an entry there without a
backend changes projects only — and fails where no project declares that source.

A source's name — its key under `sources` — is ASCII letters, digits, `.`, `_` and `-`,
starting with a letter or digit; any other name is a config error naming the file and the
name, and `skilletor add` refuses it before writing anything. It likewise refuses a spec
that resolves to a source config load would refuse, such as an `http://` or `file://` tarball
(exit 1, nothing written or trusted); a bundle entry naming such an address is an error of
that bundle, which `available` and `sync` show and `install` refuses.

`skilletor uninstall` removes explicit entries from one config — the user config, or the
project config with `--project`. `rule:k8s@shared` removes only from `rules`;
`k8s@shared` removes from every list. Every item is checked before anything is edited:
an item with no explicit entry in that config fails the command (exit 1, config
untouched), and the error names where it comes from instead — a wildcard, a bundle,
another type's list, or the other scope's config.

### Wildcards and name patterns

`"*@source"` in an install list declares every item of that type the source offers; `*`
may stand anywhere in the name, so a pattern picks the matching ones:

```json
{ "install": { "rules": ["*@shared"], "skills": ["perl-*@shared"] } }
```

`"rule:*@shared"` is the same with an explicit type (`"rule:*-style@shared"` for a
pattern). On the command line the type prefix is required, and the argument must be
quoted so the shell does not glob it:

```bash
skilletor install 'rule:*@shared' 'skill:perl-*@shared' [--project]
skilletor uninstall 'rule:*@shared' [--project]
```

A wildcard is expanded against the source on every sync, so items added upstream arrive
on the next sync and items removed upstream are deleted. A pattern that matches nothing
warns (`skill wildcard zzz-*@shared matches nothing in source shared`); a bare `*` stays
silent, since a source without rules is normal. When names overlap (per type and scope)
nothing fails:

- an explicit entry and a wildcard over the **same** source name the same item → the
  explicit entry is used, silently;
- an explicit entry and **another** source's wildcard → the explicit entry wins, the
  report warns;
- two wildcards or bundles of the **same** source yield the same name (`perl-*` and
  `*-style` both match `perl-style`) → installed once, silently;
- wildcards or bundles of **different** sources offer the same name → that one name is
  skipped with a warning (an installed copy stays as it is); every other item proceeds.

Names that differ only in case (`Foo`, `foo`) are the same name throughout — in a source,
across sources and in your install lists — on every system, since macOS and Windows would
install both into one directory: two of them in one source are an error of each (`available`
shows it, `install` refuses it, `sync` warns and keeps an installed copy), and two install
entries or two sources' offers of them collide like the same name. `uninstall foo@shared`
removes an entry `Foo@shared`, and an item whose name changes only in case (`Foo@shared` →
`foo@shared`, or upstream renaming its directory) is taken over in place: on macOS and
Windows the sync keeps the file both spellings name instead of deleting it with the old one.

An item installed through a wildcard cannot be uninstalled by name — the wildcard would
bring it back. Uninstall the wildcard (`skilletor uninstall 'rule:*@shared'`), or keep it
and switch the item off via vars ([empty render = skipped](#switching-items-on-and-off-with-vars)).
Uninstalling an explicit entry that a wildcard also covers works, with a warning that the
item returns on the next sync.

Declaring the same wildcard twice in one scope is a config error. If a source cannot be
resolved (offline without cache, untrusted, broken layout), everything it installed —
explicitly or through a wildcard — stays in place; deletion only follows a successful
resolve. `skilletor status` marks such items `via *@shared` (or `via perl-*@shared`) and
adds one line per wildcard, e.g. `* rules/* @shared (3 installed)`.

### Bundles: a named set from a source

A source can name a set of items in `bundles/<name>.yaml` (or `.yml` — not both), so a
project declares one entry instead of repeating a list:

```yaml
# bundles/perl.yaml in github.com/Getty/skills
description: Everything for Perl projects
skills:
  - "perl-*"                   # quote a leading * in a block list
  - testing
  - karr@gitlab.com/peter      # an item of another source, by address
agents: [perl-reviewer]
rules: ["*-style"]
bundles: [base]                # another bundle of this source, included
vars:
  perl_version: "5.40"
```

`description` is required; `skills`, `agents`, `rules` take names and patterns (bare =
this source); `bundles` takes bare names of this source's bundles, nested recursively
(a cycle is an error); `vars` sets defaults for the items this bundle yields. Any other
key is an error. The YAML is read by the SDK's strict `Bun.YAML` reader (`config`): no anchors, aliases,
tags or several documents — which is why an unquoted `- *-style` fails to parse and must be written `- "*-style"`.

```bash
skilletor install bundle:perl@shared [--project]     # adds "perl@shared" to install.bundles
skilletor uninstall bundle:perl@shared [--project]
```

`perl@shared` without the prefix works too when no skill, agent or rule of `shared` is
called `perl`; otherwise the command fails as ambiguous and names both forms
(`skill:perl@shared, bundle:perl@shared`). Bundles are expanded on every sync, like
wildcards, and their items follow the same overlap rules. A name the source lacks or a
pattern that matches nothing warns; a broken bundle (missing, unparseable, cycle, bad
address) affects only itself, and what it installed before stays.

**Vars.** For an item a bundle yields: `source defaults < bundle vars < user < project <
local`. Bundle vars reach only that bundle's items. Along a chain the outer bundle wins
(`perl` over the `base` it includes). If one item is reached through two chains that set
a key differently, neither value applies — the item falls back to the source default and
the report warns, naming both bundles. An item you declare explicitly gets no bundle vars,
even when a bundle yields it too.

**Items of other sources.** `name@<spec>` (patterns too: `perl-*@gitlab.com/peter`) names
an item of another source by its address, so a bundle means the same on every machine.
`<spec>` is the `skilletor add` shorthand, limited to forms that need no network probe:
`Getty`, `Getty/repo`, `gitlab.com/peter`, `hf.co/user`, full git URLs (a tarball only as
`https://…`). A generic host must be written as a full `https://` URL, and local paths are
not allowed; an address config load would refuse as a source, or a link carrying a ref
(`…/tree/<ref>`), is an error of the bundle — an entry names a repository only. The entry
is served by whichever configured source has the same resolved `git`/`url` — its config
name does not matter, and a `local` override of it ([authoring mode](usage.md#authoring-mode)) still applies.

If that source is missing:

- `skilletor install bundle:perl@shared` on a terminal asks per missing source —
  `bundle perl needs a source you don't have yet: gitlab.com/peter →
  https://gitlab.com/peter/skills — add it as [peter]? (name, or n to skip)` — and adds it
  like `skilletor add` (which trusts it) to the config the bundle goes into.
- Without a terminal the command changes nothing, exits 1 and prints the commands to run:
  `skilletor add peter gitlab.com/peter --project`.
- `sync` and the hooks **never** add a source — a trusted source must not pull in an
  untrusted one, since rendering runs code. They warn once per missing source and bundle
  (`bundle perl@shared needs gitlab.com/peter (https://gitlab.com/peter/skills): run
  skilletor install bundle:perl@shared`), skip those items and keep installed copies.

**Seeing and removing.** `skilletor available` lists each bundle (type `bundle`) with its
description and expanded members; `--json` adds `members` and `vars`. `skilletor status`
marks items `via bundle:perl@shared` and adds `* bundle:perl@shared (7 installed)`. An item
only a bundle declares cannot be uninstalled by name: the error names the bundle — uninstall
the bundle, or switch the item off via vars.

**Agents and their skills.** A Claude agent lists the skills Claude Code preloads for it in
the top-level `skills:` of its frontmatter (`skills: [a, b]` or a block list); Claude Code
skips a name it cannot find without a word. After every sync skilletor checks each installed
Claude agent against the skill roots Claude Code searches (`~/.claude/skills`, plus the
project's `.claude/skills` for a project agent, plus Claude plugin caches) and warns:
`agent reviewer (claude): skills not installed: perl-core`. `plugin:skill` names
are not checked, and a Codex role file carries no skills, so Codex agents are not checked.
`status` shows the same per agent (`skillsMissing` in `--json`); the
`SessionStart` hook mentions it only when it changed something. Ship an agent and its
skills together in one bundle so they are always installed as a set.

### The in-session check (and how to quiet it)

skilletor always reconciles at **session start**. During a session it also
re-checks the sources of your user scope and of the checkout the session works in
in the background, throttled by `checkInterval` (user
config only — in a project or local file it is a config error that stops skilletor
loading its config; seconds, **default 1800 = 30 min**). If that's too chatty for you:

```json
{ "checkInterval": 0 }   // turn the in-session check off entirely
```

With `0` (or any value ≤ 0) skilletor only syncs at session start — no
background fetching while you work. Raise the number instead to check less often
(e.g. `3600` for hourly).

### Local edits: `keepLocalEdits`

Which targets keep an installed item someone changed in place, instead of the sync
overwriting it ([Edited in place](usage.md#edited-in-place-held-not-overwritten)):

```json
{ "keepLocalEdits": ["hermes"] }   // the default: Hermes' agent improves its skills itself
{ "keepLocalEdits": true }         // every target: claude, codex, hermes
{ "keepLocalEdits": false }        // none: every edit is overwritten, as before
```

A list of targets (`claude`, `codex`, `hermes`; `[]` is none), `true` or `false`. It may stand
in all three files; `skilletor.local.json` wins over the project's `skilletor.json`, which wins
over the user config, and the user config over the default `["hermes"]` – the user value holds in
user scope. Any other value, an unknown target or one listed twice is a config error naming the
file (exit 2). A project skill Hermes reads from Codex's `.agents/skills` (Codex a target of the
project too) is a `codex` copy: `"codex"` decides it. A held item stays held until you choose
`skilletor discard` or `skilletor detach`; a copy you detached is yours on any target, whatever
`keepLocalEdits` says.

## Templates

A source file ending in `.njk` is rendered with Nunjucks and installed with `.njk`
stripped; everything else is copied byte for byte, so skills that use `{{ }}`/`{% %}`
themselves stay intact. A skill's file keeps its source file's executable bit (a template
passes its own to what it renders), so a skill can tell the model to run `scripts/x.sh`.
An agent or rule published as both `<name>.md` and `<name>.md.njk` is an error of that
item, as is a skill holding any file beside its template (`SKILL.md` and `SKILL.md.njk`,
`scripts/x.sh` and `scripts/x.sh.njk`): `available` shows it, `install` refuses it, and
`sync` warns and keeps an installed copy.

```njk
{% if vars.kubernetes %}
Use the {{ project.name }} cluster in namespace {{ vars.k8s_namespace }}.
{% endif %}
```

Context: `vars.*` (source defaults < [bundle vars](#bundles-a-named-set-from-a-source) < user < project < local), `project.*` (project
scope: `dir`, `name`, `git_remote`), `scope`, `harness` (`claude`, `codex` or `hermes`),
`target.dir`, `host.*`, `user.*`, `item.*`. There is deliberately no `env.*`, and printing an undefined variable (`{{ vars.x }}`) is an error (so a typo can't
ship an empty skill). Testing one (`{% if vars.x %}`) is not: it is simply false.

Tags are not whitespace-trimmed, so a `{% if %}` on its own line leaves a blank line. In
frontmatter that matters: a `skills:` list stays gap-free. Use `{%- if … %}` / `{%- endif %}` there (left side only – `-%}` would also eat the
next line break and glue the list items together).

### Switching items on and off with vars

If an item's main file is a template — `SKILL.md.njk` for a skill, `<name>.md.njk` for
an agent or rule — and it renders to nothing but whitespace (a leading frontmatter block
does not count), the item does not apply in that scope. It is skipped as a whole: nothing
is written (for a skill, none of its other files either), an already installed copy is
removed, and it is neither an error nor a warning. A main file that is not a template is
never skipped, even if empty. The sync report says `· rules/k8s skipped (renders empty)`,
or `- rules/k8s (removed: renders empty)` when a copy was deleted; `status` shows
`(skipped: renders empty)`.

That makes a source of small, gated rules — one per concern — switchable per config:

```njk
---
paths: ["**/*.yaml"]
---
{% if vars.kubernetes %}
Use kubectl --context {{ vars.k8s_context }}.
{% endif %}
```

Install the whole set once with `"rules": ["*@shared"]` and turn individual rules on with
`"vars": { "kubernetes": true }` in the user, project or local config. `k8s_context`
is printed inside the gate, so it needs a default in the source's `skilletor.json`.
Vars follow the item's scope: a user-scope item sees only user vars (plus source
defaults); project and local vars switch items installed in project scope.
