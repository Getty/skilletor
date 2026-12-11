# Activation facts (measured in the spike, spec §12)

Claude Code: skills *added* mid-session are usable at once, an *updated* skill only from the
next session (the same session's Skill call keeps the old body, spec §12 qualification;
`UPDATED_SKILL_ACTIVATION`); agents and rules are read at session start or `/reload-plugins`
and take effect from the **next** prompt. Codex (lists a
skill written mid-session from the next session) and Hermes (skill index built before the
sync) report every item "active from the next … session". `report.ts` `ACTIVATION` /
`HARNESS_ACTIVATION` state this — keep the wording honest when adding item types, harnesses
or changing the report.
