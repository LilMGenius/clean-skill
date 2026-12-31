# Names

Read when writing a chosen name into a skill's or module's folder, files and metadata, naming a skill in a document, writing a module's entry skill, renaming a skill, or retiring the name of a skill an axis absorbed.

## A skill's name

Lowercase letters, digits and hyphens, under 64 characters, with the folder named after the skill (skill-creator, Naming). Each script the skill exposes has a name of its own.

Which word to use is not decided here. The skill or guide its owner chooses names by is the one home of that choice, for modules as well as skills: which term, which endings and prefixes, what a reader decodes at sight ([case](cases.md#one-owners-taste-in-the-general-rule)). An owner who keeps no such guide takes the field's own term in the shortest form that still shows the job.

## File names

A module's file starts lowercase (`layout.md`) and any other Markdown file under `references/` takes an uppercase name (`PRODUCTS.md`), so a listing alone tells a procedure an agent follows from a document it looks something up in. A module is a file beside `SKILL.md`, or one under `references/` that `SKILL.md` or another module links. A repository that keeps its modules beside `SKILL.md` has only references under `references/` and passes `--flat`. The case file is `references/cases.md` everywhere, the name `scripts/cases.mjs` reads. `scripts/names.mjs <skills folder> [--flat]` reads both and names each file that breaks the rule.

## Display name

`agents/openai.yaml`'s `display_name` spells a short name out in full the way a person reads it aloud, so a clipped word returns whole (`dbkit` is "Database Kit", `csv2sql` "CSV to SQL") and only an abbreviation people say as letters stays in capitals, never the slug again.

## Namespaces in documents

Qualify a skill with its plugin namespace when the host supports namespaced invocations, such as `toolkit:review`. The installed plugin registration owns that spelling ([place](place.md#registration)).

## The entry skill

An entry skill, for a module whose namespace needs one ([cut](cut.md#entry-skill)), is named after the namespace, `<namespace>:<namespace>`, and built from the situation in which a consumer uses the module. Its description opens with the job that consumer brings and the signs that bring them (for a sound module, a game whose sound must be placed and wired, or whose sound goes silent or whose call does nothing), then says what the module does for that job; a description that only says where to start names no job a host can route by, so no two modules share an opening frame. Its body holds the module's own part of the job (placing it, wiring its calls, reading what it returns) and routes the module's other skills in the order the work runs, one row each, each keeping its own procedure. Its `## Gates` section names each official gate as a backticked command, a script in the repository or a declared package script, with what it proves and the receipt it leaves, or says `None` with the reason, so a consumer uses the module through those gates and never rebuilds what they check. Its title is the module's name read aloud ([display name](#display-name)), the same title any plugin manifest's `interface.displayName` shows. The entry shares its repository's name by design: the plugin prefix names the repository, the skill name the module's own job.

A collection of unrelated skills needs no entry skill when each skill already routes its own requests. State that decision in the repository's guide and name the gates that consumers should run ([cut](cut.md#entry-skill)).

## Renames

A merge or wider scope can make the old name inaccurate. Choose an intention-revealing name, check the behavior contract and move the folder, active references and installed links together. Record the retired spelling and its namespace in the naming owner’s check contract. The commit records the rename. Prune the spelling after the checked trees and installed links are clear and public links, interfaces or persisted data have no way to bring it back. The naming owner's name check runs over every repository that carried it.
