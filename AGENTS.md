# Clean Skill repository

| Responsibility | Owner |
| --- | --- |
| What Clean Skill does and how to install it | [README.md](README.md) |
| Skill design and review procedure | [skills/clean-skill/SKILL.md](skills/clean-skill/SKILL.md) |
| Deterministic checks | [skills/clean-skill/scripts/](skills/clean-skill/scripts/) and their adjacent tests |
| Agent discovery | [.codex-plugin/plugin.json](.codex-plugin/plugin.json) and [.claude-plugin/plugin.json](.claude-plugin/plugin.json) |

Keep one owner for each rule. Refer to the skill procedure when a change affects authors and test the corresponding check when inputs decide the result.

Run `npm test` and `node .github/module-entry.mjs` from the repository root. Commit with the repository's Conventional Commits hook.
