---
name: clean-skill
description: "Decide how a skill is cut, named, laid out and placed: one job per skill, axis skills that fold the small skills of one class of requests into role-word modules behind one router, which skill owns an output kind's standard and checks, calls between skills, whether a module repository needs an entry skill and how one is built from the module's real use, a router SKILL.md over modules, scripts for what inputs decide, English bodies, philosophy skills written by mechanism and role with their cases kept apart, the metadata hosts route by, and which repository and area a skill lives in. Use before creating, splitting, merging, absorbing, renaming or moving a skill, when several small skills split one class of requests, when a module leaves a monorepo with its skills or is first used from outside its repository, or when reviewing a skill tree against these rules."
---

# Clean skill

Decide the job, name, layout and ownership of an agent skill before writing it.

## Goal

A skill loads for the requests it serves, keeps each fact in one place and points readers to the gates that prove a real use. Clean Skill defines the design rules. The skill scaffolder and repository checks enforce the rules they can read from files.

## Before you start

- Read Codex's system skill-creator whole: `~/.codex/skills/.system/skill-creator/SKILL.md`, read by path from Claude Code, whose own skill-creator has no initializer and no `agents/openai.yaml` step. Its initializer scaffolds every new skill; its validator runs as `PYTHONUTF8=1 uv run --with pyyaml python ~/.codex/skills/.system/skill-creator/scripts/quick_validate.py <skill folder>`, since it needs PyYAML and otherwise reads cp949 on Windows.
- Read the AGENTS.md of the repository that will hold the skill: its areas or role folders, validator and registration steps bind there, and this skill never overrides them.

## Which part to read

| You are about to | Read |
| --- | --- |
| decide whether a need is a skill or a module needs an entry skill, create one, split a skill that does several jobs, merge two, form an axis or absorb a skill into one, give a module of an axis its own name to be called by, draw the seam between two axes or decide which skill owns an output's checks, have one call another, or retire one | [cut](references/cut.md) |
| write a skill's or module's chosen name into its folder, files and metadata, name one in a document, write a module's entry skill, or rename or absorb one | [naming](references/naming.md) |
| write or review a skill's files: SKILL.md and its modules (the router table, its size, its Verify line), a philosophy skill's cases, scripts and prose, frontmatter and agents/openai.yaml, language, upkeep | [layout](references/layout.md) |
| declare direct skill dependencies or check the dependency graph after an absorption | [dependencies](references/dependencies.md) |
| choose the repository and area a skill lives in (company work or the general harness), register and link it, or move it with its module | [place](references/place.md) |

## Workflow

1. Name the change (a new skill, a split, a merge, a rename, a move or a review) and the repository that holds it, then read the parts the table names for it.
2. When the change spans several skills (an axis formed or widened, a tree cleaned up), write its verdict table before any file moves: one row per skill with its verdict (absorb as a module, keep, split, delete, call as a dependency, move) and the rule here that decides it, with the rows the founder holds (see Rules) marked as his. Three answers are filled for the whole set before the first verdict, since each rule behind them is asked of one skill at a time and a set passes it unasked ([case](references/cases.md#a-table-that-asked-one-skill-at-a-time)). For every skill, whether it holds a method any owner could run or one owner's values, which skill holds the other half, and each line where one skill holds both ([two kinds](references/cut.md#two-kinds)). For every axis headed by a skill that already stood, another head weighed against it on the same requests and why it lost ([axis](references/cut.md#axis)). For every call, whether whoever can install the caller can install the callee ([which repository](references/place.md#which-repository)). Draw the set before the first verdict and again from the finished table, as one picture of the skills, the calls between them and the depth each sits at, made by a program from the calls `scripts/graph.mjs` reads and never from memory, and put it beside the table for whoever rules on it, since a skill hung under the wrong head or a call that runs backwards shows at once in a picture and hides in a hundred rows ([case](references/cases.md#a-structure-read-only-as-rows)). Ask his rows, and carry out the rest in the table's order without waiting for them ([case](references/cases.md#the-owners-share-left-open)).
3. Weigh the form before building anything: a need becomes a skill only when the lighter forms (nothing, an existing tool, a sentence in the document that owns the case, a check, a script) cannot hold it, climbed as the founder's scriptsRunSkillsJudge principle sets; a skill carries the judgment no script can. Then [cut](references/cut.md) decides how many skills the need is, whether it joins an axis, and which skill owns its standard and checks.
4. Settle the name and the home before the first file: the word by the owner's naming skill or guide, its form by [naming](references/naming.md), the home by [place](references/place.md). A permanent public name comes from the owner.
5. Scaffold through skill-creator's initializer, write the body by [layout](references/layout.md), and register the skill wherever the repository lists skills, in the same change.
6. Run the checks below, then run the skill on one real case before calling it done, and write what that run taught into it.

## Checks

Each rule a script can decide has one check; whatever is not in this table stays judgment.

| Rule | Check | Runs |
| --- | --- | --- |
| Skill metadata parses and agrees with its folder | use the host's skill validator and the repository's CI | before merging |
| every skill folder is in the plugin manifests and they list nothing else | the repository's validator | same |
| Descriptions and names follow the host's limits | validate the finished skill with the target host's validator ([case](references/cases.md#a-validator-nobody-ran)) | after scaffolding and before merging |
| A repository exposes the right entry skill and working checks | run the module entry check in that repository | before merging |
| Skill instructions use a consistent language | use the repository's language check | before merging |
| A skill document fits the host's instruction budget | measure its encoded size and line count in the repository's check | before merging |
| a philosophy skill's files outside `references/cases.md` hold no date or capture id, every case there is linked from its rule, and every link to a case lands on one | this skill's `scripts/cases.mjs <skill folder>`, whose test also runs it on this skill | `npm run check` in this repository, before each commit and in CI |
| a verdict row that groups two skills because they change together rests on a count | this skill's `scripts/together.mjs <skills folder>... [--skill <name>]`, which prints for each skill the commits it shares with others and which skills name each other; which axis the counts mean stays judgment | while the verdict table is written, before any file moves |
| a drawing or a review of a skill tree shows only calls some file makes, and the written tree matches the folders | this skill's `scripts/graph.mjs <namespace>=<skills folder>... [--data <file>] [--json]`, which reads every call with its file and line, joins the parents and planned names the data file holds, lists the loops of calls and fails where the two disagree; whether a line that names a skill hands it work stays judgment, written in that file | before a skill tree is redrawn, and after a skill moves, merges or takes a new name |
| An axis fits its router budget and consumers use its own entry point | `scripts/axes.mjs <skills folder>` | before merging |
| A module's file starts lowercase and every other file under `references/` is uppercase | `scripts/names.mjs <skills folder> [--flat]` ([file names](references/naming.md#file-names)) | on each push, in the CI of the repository that holds the skills |
| no rule is stated in two skills, and no change adds a copy of one ([Rules](#rules)) | this skill's `scripts/overlap.mjs [<name>=]<skills folder>... [--json <file>] [--threshold <score>] [--base <json>]`, which prints each pair of lines from two skills that share a passage of about a dozen words covering at least 0.2 of the shorter line (its score, both places as `<name>:<file>:<line>` and the shared words), then `overlap: <s> skills, <l> lines, <p> pairs at <t>`, and exits 0 on no pair, 1 on a pair and 2 on a usage error or a folder that holds no skill; with `--base` naming the `--json` file of an earlier run over the same folders it prints, and exits 1 on, only the pairs that run lacked, a pair on a line the change edited among them | by whoever moves, merges, splits or deletes skill text, before and after the change ([Rules](#rules)) |
| Every declared skill dependency resolves, closes no cycle and carries no revision | this skill's `scripts/dependencies.mjs <repo>` ([dependencies](references/dependencies.md)) | on each push, in the CI of every repository that tracks a `skill.json` ([case](references/cases.md#a-pin-nobody-read)) |
| Two skills people keep using together are linked, or kept apart with a reason | this skill's `scripts/dependencies.mjs <repo> [<repo> ...] --pairs <file>` ([pairs](references/dependencies.md#pairs-people-use-together)) | where the uses are counted, and on each push in the CI of the repository that keeps the answers |
| Old invocations, paths and aliases retire together | inspect the affected repositories and installed skill roots against the source owner's retirement list | after a rename, merge or removal |

## Rules

- One copy of each rule. A rule (a line holding one instruction, standard or number) is stated in the one skill that owns it, and every other skill, guide or AGENTS.md names that owner instead of restating it, save the runtime copies [self-contained](references/layout.md#self-contained) lets a repository's guide map; a repository's AGENTS.md states its own instance of these rules (which areas, which validator, which link command), and this skill never copies one. A change that moves, merges, splits or deletes skill text is done only when [the overlap check](#checks), run over every skills folder the change reaches before the change and again after it with `--base` naming the first run, finds no new pair but those mapped copies, since a change judged by the passages its request named leaves the copies it made or touched outside them to nobody ([case](references/cases.md#one-copy-held-by-prose-alone)).
- Cite and never edit the sources that must stay as their authors wrote them: Codex's system skill-creator, paperthin's skills and guide, and an outside author's verbatim prompt.
- A request names an outcome, and the change carries out everything these rules set for it: a request to form or widen an axis includes rebuilding what the axis takes in, folding its overlapping code into one owner, deleting the copies, cutting the calls it no longer needs and measuring the result ([cut](references/cut.md#axis)), since each of those left as a proposal leaves the axis a set of moved folders ([case](references/cases.md#three-sessions-deferred-the-fold)). A rule that seems to stand against part of a request is read whole for what it permits before that part is left out: what it permits is done, only what its words forbid is left, and the report quotes those words, since a reason to do less is the one nobody asks to see checked ([case](references/cases.md#a-link-its-owner-had-to-ask-for-twice)). A change to a skill the outcome does not reach stays a proposal, and a decision the founder holds (a permanent name, absorbing or deleting a skill he calls by its own name, moving a skill between repositories) is asked of him while the rest runs.

## Gates

Run `npm test` from the repository root. It checks axis rules, dated case references, overlap reporting and declared skill dependencies.

## Verification

1. The skill passes `quick_validate.py` and its repository's validator, a philosophy skill passes `scripts/cases.mjs`, an axis passes `scripts/axes.mjs` with the contract passed in, the change passes the overlap check as [Rules](#rules) sets, and its name follows [naming](references/naming.md).
2. Read beside its nearest sibling's, its description triggers on its own job's requests and not on the sibling's.
3. Every module is linked from `SKILL.md` and opens with when to read it, every script is named with its input, output and exit codes, and no fact sits in two of its files; an axis's router stays under 10,000 bytes and names the one command that runs the whole axis.
4. It is listed in every manifest and index its repository keeps and linked into the global skill directories, and a module repository has its entry skill or its declaration that it needs none.
5. One real case ran through it, and what that run taught was written into it.

## Sources

The Agent Skills specification and Codex skill authoring guidance define how hosts discover and load a skill. The individual sections attribute the design rules they draw from public sources.
