# skilletor – branding notes

## Idea

A play on Skeletor, but as its own character (not a copy of the Mattel figure: not the
combination of purple hood + blue body + yellow skull + ram-head staff). The tie to
"skill": the villain hoards not power but **skills** – he collects SKILL.md scrolls and
his staff is a skill tree.

## Prompt for the social preview (1280×640)

> Wide 2:1 banner illustration, bold flat cartoon style with thick outlines, 80s
> Saturday-morning-cartoon energy. A goofy, over-the-top villainous skeleton sorcerer
> with a big grinning cartoon skull, wearing a teal hooded cloak, laughing maniacally
> with one bony fist raised. In his other hand a wizard staff whose top is a glowing
> branching skill tree with small unlockable nodes, like an RPG talent tree. Around
> him floats a swirling vortex of glowing parchment scrolls and cards, each marked
> with a tiny markdown hash symbol, being sucked toward him from small distant
> servers and clouds at the edges of the image. Dark purple-to-midnight-blue
> background with lightning and halftone dots, neon green and magenta accent glow.
> Left third kept calm for a title. Funny, not scary; mischievous, not evil. No text,
> no logos, original character design.

Set the title and tagline yourself afterward (image generators mangle text):
**skilletor** – *"MYAAH! Your skills are mine… to sync."*

Tagline/README variants:
- "By the power of `git pull`!"
- "I have the power… to keep your skills up to date."
- "Masters of the Skill-iverse."

Small logo/avatar: just the grinning skull in the hood, one eye as a glowing skill-tree
node.

## README outline

The README is a start page for someone who wants to use skilletor: what it is, how to
install it, what to type first, all on about the first screen. Everything deeper lives in
`docs/` and is linked from it.

1. Banner + tagline + a short paragraph: what it does, for whom, which harnesses.
2. **Install** – Claude Code, Codex, Hermes Agent, the command line: the tested lines
   (https addresses), one paragraph each.
3. **First run** – `skilletor add Getty` and `skilletor install getty-perl-moo@getty`, with
   their output.
4. **Everyday use**, **Update**, **Uninstall**, **Troubleshooting** – short, each linking
   to where it is explained.
5. **More** – the links into `docs/` · license.

`docs/`: `install.md` (install.sh, Windows, status, requirements), `usage.md`,
`configuration.md` (sources, `skilletor.json`, templates), `codex.md`, `hermes.md`,
`how-it-works.md`, `security.md`, `reference.md` (CLI reference), `development.md`,
`release.md`.
