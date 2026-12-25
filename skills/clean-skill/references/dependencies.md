# Skill dependencies

Read this to declare a skill dependency or remove edges after an absorption.

A registered `SKILL.md` is a skill. Its internal modules, scripts and assets share its identity and use local references and imports. A prose pointer to a neighboring owner is a reference. A direct call to another skill that the workflow needs is a dependency. Keep MCP requirements in the host's existing tool metadata.

Add one `skill.json` beside `SKILL.md` when a skill has direct dependencies. Its identity comes from the plugin and directory. Use `schemaVersion: 1` and the `dependencies` and `optionalDependencies` objects keyed by `namespace:skill`. Use `workspace:*` for same-namespace dependencies and `github:owner/repository` for external dependencies. An optional call names its fallback at its call site. A callback supplied by the host stays independent from the callee's install graph. If A calls B and B calls C, A declares B. It also declares C when it calls C directly.

A declaration holds only what its author decides, which skill is called and where it comes from. The callee's revision moves with every push to the callee, so a copy in the caller goes stale unseen, and the checker refuses one ([case](cases.md#a-pin-nobody-read)). A run that must be repeated takes its revisions from the plan below.

Use `peerDependencies` for a host-supplied integration selected by a particular mode. The ordinary entry point must work without it, and the mode must report when the peer is missing. Peers are checked against workspace identities and listed in a plan when the host must provide them. They do not trigger installation or activation. Machinekit's independent maintenance can run without goal2goal. Its queue integration calls the ledger when the host supplies goal2goal.

Run `node scripts/dependencies.mjs <repo> [<repo> ...] [--json]` from the skill folder. It reads the registered skills from the plugin's explicit Claude manifest and validates the declared edges. It rejects missing workspace dependencies, self edges, cycles, duplicate identities, two sources for one namespace and a source that carries a revision. Give it both checkouts to check targets and cycles across them, since one checkout alone cannot show that an external callee was renamed or retired. Exit 0 is a valid graph for the inputs, 1 is an invalid graph, and 2 is invalid input. Skill loading and installed-content verification stay with the host and existing installer.

Every repository that tracks a `skill.json` runs it on each push, from a fresh checkout of this repository, so no copy of the checker goes stale beside the manifests it judges.

Add `--plan namespace:skill` for a JSON plan ordered with each dependency before its callers. It includes each skill once, with its source and the commit its checkout stands at (`null` outside Git), and requires the checkout for each required dependency. An optional dependency is included when its target is present. One external namespace resolves to one source, including its sibling modules.

When absorbing a skill, remove its manifest, convert self calls to local references and reassess external calls in the new owner. Update active consumers in the same migration and verify with the old skill absent. [Cut and calls](cut.md#calls) defines ownership and the invocation boundary.

## Sources

The [Agent Skills specification](https://agentskills.io/specification) defines the file layout. [OpenAI skill tools](https://developers.openai.com/plugins/build/skills) and [Claude Code plugin dependencies](https://code.claude.com/docs/en/plugins/dependencies) define host-managed dependencies. [Cargo](https://doc.rust-lang.org/cargo/reference/specifying-dependencies.html), [pnpm](https://pnpm.io/lockfile-format) and [uv](https://docs.astral.sh/uv/concepts/projects/sync/) separate declared requirements from a resolved install. [Vercel skills](https://github.com/vercel-labs/skills/blob/main/docs/commands.md) installs portable skill directories and verifies their installed contents.
