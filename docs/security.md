# Security & trust

**Trust means code execution** — Nunjucks is not a sandbox, so a source can run code when
rendered. This is the same trust level as installing a plugin.

- Adding a source with `skilletor add` (or your own user config) trusts it.
- A source that appears **only** in a project config (a cloned repo) is never fetched
  until you run `skilletor trust <name>`; each session start names it until then. Trust
  is stored for the backend actually used — kind and address, a `local` path as its real
  path — so it lapses when the project changes the address or the backend in use switches
  (say, a project adds a `local` directory to a source you trusted by its git URL).
- Trust does not cover a git `ref`, so a `git` address or `ref` that starts with `-`, and a
  `ref` with whitespace, control characters or `~ ^ : ? * [ \`, `..` or `@{`, is a config
  error: nothing syncs, and the session start names the file and the source.
- Nor does it cover a source's `path`: a project may change which directories of a trusted
  source are scanned. A `path` cannot leave the source (absolute, `..` and symlinks are
  refused).
- A project cannot change what your user-scope items are built from: those resolve
  against your user config's sources alone. A project field merged into one of your
  sources (a `local` path, say) counts as the project's and needs its own trust; a `local`
  override you write yourself, in your user config or a `skilletor.local.json`
  ([authoring mode](usage.md#authoring-mode)), stays trusted.
- What a config, a source or git's output puts into a report — a source name, an address,
  an error — shows control characters, terminal escapes and Unicode bidi overrides escaped
  (`\u001b`, `\u202e`, a newline as `\n`), in the hook's session context and on the CLI
  alike, so it cannot recolor, move or hide text in your terminal or in the model's context.
- Fixed target directories per harness; item names, tar entries and includes may not escape the
  source or target root; symlinks in sources are rejected; `url` is HTTPS-only.
- skilletor never writes or deletes through a linked skill directory or item file: a link
  there is a conflict, and any conflict blocks the whole item. `--force` replaces the link
  itself and leaves its target alone. A `~/.claude/skills` or `~/.claude/agents` linked
  into your dotfiles works as before. A directory where an item has a file is never
  deleted, `--force` or not: move or remove it yourself.
