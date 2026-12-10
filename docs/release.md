# skilletor – release checklist

skilletor is released as a plugin for Claude Code, Codex and Hermes Agent, straight from this
repository. The entries of Getty's marketplace (`https://github.com/Getty/marketplace.git`,
name `getty`) pin each plugin to its release tag with `ref`, so Claude Code and Codex users
get a release only once the marketplace names its tag; Hermes users install from `main`.
A release is a tag `vX.Y.Z` on `main` plus the `ref` of the marketplace entries moved to it.
Everything outward-facing — push to `main`, tag, marketplace, a GitHub release — is Getty's
to run. Steps 1 to 3 are local and can run anytime.

## Per release

1. **Version** — set `package.json`, `.codex-plugin/plugin.json` and
   `hermes/skilletor/plugin.yaml` to the version (`x.y.z`), and run `bun run build` (the CLI's
   version comes from `package.json` at build time). `.claude-plugin/plugin.json` carries no
   `version`: Claude Code takes it from the commit. Stamp `Changes`: the entries under
   `{{$NEXT}}` move under a new line `x.y.z    YYYY-MM-DD HH:MM:SSZ` (UTC), and a fresh
   `{{$NEXT}}` stays above it. Set the **Released** bullet of [Status](install.md#status) in
   `docs/install.md` to the new version and tag.
2. **Verify** — on the pinned Bun (`gettyBun.bunVersion`):
   `bun install --frozen-lockfile && bun run typecheck && bun run test && bun run build && bun run check-dist`,
   and `bun run check-starters` in a fresh clone (it writes the project's `.claude/`) or from
   SimpiCI.
   `HOME=$(mktemp -d) GETTY_HOME=$(mktemp -d) bin/skilletor --version` prints the version
   through the starter (the first run downloads Bun). When the Hermes plugin changed, also run
   the install case against real Hermes:
   `SKILLETOR_HERMES_INSTALL=1 bun test --preload ./test/setup.ts --timeout=600000 ./test/hermes-real.test.ts`
   (network; Hermes downloads its plugin runtime, about 100 s).
3. **Audit** — run the `skilletor-release-manager` agent: versions, `dist/`, the Bun pin
   (`gettyBun.bunVersion` = `vars.bun_version` in `.claude/skilletor.json`, starters equal to
   the render), CLI reference in `docs/reference.md` and the bundled skill, marketplace entries, release
   notes.
4. **Tag** (Getty) — on `main`, an annotated tag `vX.Y.Z` ("Release X.Y.Z"); push `main` and
   the tag. A GitHub release with that version's `Changes` entries as its notes is optional:
   nothing installs from it.
5. **Marketplace** (Getty) — in the marketplace repository, set `ref` of both skilletor
   entries to the new tag (`vX.Y.Z`), along with any description that changed or a new harness
   listing, then `python3 scripts/check-manifests.py`. Until then Claude Code and Codex keep
   installing the previous release.

A release that changes the hook lines makes Codex ask every user to
trust the hooks again in `/hooks`; the release notes say so. A Bun bump is a release of its
own: `vars.bun_version` and `gettyBun.bunVersion`, sync, copy the starters to `bootstrap/`,
rebuild `dist/`, one commit.

Hermes users install the plugin from `main` (`hermes plugins install
Getty/skilletor/hermes/skilletor`), not from a tag: a push to `main` reaches them with their
next `hermes plugins update skilletor`, release or not.

`git push origin main` does not include `refs/karr/*` (the board); `karr sync` carries the
board to the remote on its own.

## Marketplace entries (`https://github.com/Getty/marketplace.git`)

Each entry's description is its harness's plugin manifest description, verbatim: the
Claude entry `.claude-plugin/plugin.json`'s, the Codex entry `.codex-plugin/plugin.json`'s.

Claude (`.claude-plugin/marketplace.json`, `plugins`):

```json
{
  "name": "skilletor",
  "source": { "source": "url", "url": "https://github.com/Getty/skilletor.git", "ref": "vX.Y.Z" },
  "description": "Remote skills, agents and rules for Claude Code, Codex and Hermes Agent — declared once in skilletor.json, synced on every session, templated per project. Adds sources like marketplaces and puts the skilletor CLI on PATH.",
  "license": "Artistic-2.0",
  "homepage": "https://github.com/Getty/skilletor",
  "category": "productivity",
  "tags": ["skills", "agents", "rules", "sync", "templates", "nunjucks"]
}
```

Codex (`.agents/plugins/marketplace.json`, `plugins`):

```json
{
  "name": "skilletor",
  "description": "Remote skills, agents and rules for Codex, Claude Code and Hermes Agent — declared once in skilletor.json, synced on every session, templated per project. For Codex: skills in .agents/skills, agents as agent-role TOML, rules injected at session start by the hook.",
  "source": { "source": "url", "url": "https://github.com/Getty/skilletor.git", "ref": "vX.Y.Z" },
  "policy": { "installation": "AVAILABLE", "authentication": "ON_USE" },
  "category": "Productivity"
}
```

## Social preview

`assets/github.png` is both the README banner and the GitHub social preview (1280×640,
under 1 MB). Upload it at Settings → General → Social preview when it changes.
