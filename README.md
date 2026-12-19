# Clean Skill

Clean Skill checks skill entry points, invalid cross-skill calls, and retired module names from source.

## Install

From your project root, run the validator with Git and Node.js 22 or newer.

```sh
git clone --depth 1 --branch v0.1.0 https://github.com/LilMGenius/clean-skill.git
node clean-skill/skills/clean-skill/scripts/axes.mjs ./skills
```

Install the authoring skill if you want guidance while designing or moving skills.

```sh
npx skills add LilMGenius/clean-skill --skill clean-skill
```

## Use

Invoke `$clean-skill` before creating, merging or moving a skill. Read [the skill procedure](skills/clean-skill/SKILL.md) for the available checks and the evidence each one requires.

The validator reports oversized skill entry points and callers that bypass them. Pass `--retired names.json` with an array such as `["old-review"]` to check router rows and module paths for retired names. It exits with 0 when the tree passes, 1 when it finds a violation and 2 when it cannot read the input.

See [the contributor guide](AGENTS.md) for the test commands and repository layout.
