# Place: where a skill lives

Read when choosing a skill's repository and area, registering and linking it, or moving it with its module.

## Which repository

Place a skill where its intended users can install and maintain it. Shared methods belong in a shared repository, product-specific decisions stay with their product, and a tool's usage instructions travel with the tool. A module earns its own repository when someone needs to consume or maintain it independently ([case](cases.md#a-module-split-out-for-tidiness)). A publicly installable skill and its checks must work without accessing a private repository.

## Which area

A repository with more than a handful of skills files them one level deep by area, `skills/<area>/<skill>/`, each area defined in one line of its AGENTS.md, and its check fails a skill outside a declared area; the runtime links stay flat by skill name. A skill sits in the one area whose reader reaches for it, read from the job it does and where its work ranges, never from the tools it drives or the skills it calls (paperthin's guide, Layout: file by trigger scope). A new skill joins an existing area; a new area opens only when none fits, and areas never nest.

## Registration

In the change that adds a skill, it is listed in every plugin manifest its repository ships (`.claude-plugin/plugin.json`, and `.codex-plugin/plugin.json` where there is one) and in the repository's human index, its README table; the repository's validator checks the manifests both ways, every skill folder listed and nothing listed that is not one, since Codex lists a linked skill as `<plugin>:<skill>` only when the repository its real path lies in declares it. On the founder's machines each skill folder is linked flat by its name into `~/.agents/skills` and `~/.claude/skills` (a junction on Windows), never copied, in the same change; how those links are kept is the founder's skillCreator principle. A rename or a move updates every one of these in the same pass.

## A skill moves with its module

When a module moves to a separate repository, move the skills that only serve it and update their namespace. Transfer the shared files once, register each moved skill in the new repository and update its consumers. When the destination installation works, remove the source copy and its old plugin registration and relink the installed skill.
