# Cut: what one skill is

Read when deciding whether a need is one skill, several or none, when splitting, merging, absorbing or retiring a skill, when forming an axis or drawing its seam, when deciding which skill owns an output's checks, and when one skill calls another.

## One job

A skill does one job: it carries one flow from the request that starts it to the result its requester needs, and answers one family of requests. A step whose result only the next step reads belongs to that job whatever input it reads, since a flow cut into two skills leaves its second half to a handoff sentence no run is bound to follow, and the skill that receives is never called. A workflow of several jobs, each a result some request asks for on its own, is a chain of skills, each naming the next by its namespaced name, and a request for a skill that would do several is split without being asked, since a catch-all loads every step for every request and leaves no seam to cut, script or test. The tell of a catch-all is a description whose triggers come from unrelated jobs; the tell of a cut flow is a skill whose last step hands the rest of its own decision to another skill ([case](cases.md#a-flow-cut-across-two-repositories)).

## Two kinds

A skill is a knowledge domain or a procedure. A knowledge domain owns what is true (a company's strategy, an engine's spec, a brand) and an agent comes to it for a fact; it splits by subject into modules behind one router. A procedure owns one run of a job and an agent comes to it to run that job; it splits into separate skills where its jobs part. Its name says which kind it is. A philosophy skill, the rules of a way of working that hold in any repository (this skill is one), is a knowledge domain whose rules are written by mechanism and role with their cases kept apart ([layout](layout.md#cases)).

A method any owner could run and the values one owner puts into it are two skills, however close their field: the method is carried to the next owner as it stands, while the values change with the owner who holds them ([case](cases.md#a-tree-drawn-from-the-axes-that-stood)).

## Owners

The owner of an output kind (a film, a product screen, a search result, a skill) holds its making, its standard and its checks. A check goes to the skill that owns the standard it measures, never to the skill that owns the surface the output appears on, and a change to a standard changes its check in the same change: motion a product screen plays is the motion owner's to make, judge and check, while the screen's owner keeps the screen around it and calls the motion owner for the rest ([case](cases.md#checks-given-to-the-surfaces-owner)).

## Merge

Skills merge by the requests that call them, never by the code they share. Code two skills both need moves into one library they import, and a skill the founder calls on its own keeps its name and folder ([case](cases.md#a-merged-skill-kept-being-called-by-its-old-name)). A new member of a family a skill already owns (one more app for a platform skill, one more source for a collector) joins that skill as a module, never as a skill of its own.

## Axis

An axis skill is the router for one class of requests (product screens, films, a machine's upkeep, web work): each of its modules is a short role word with its own scripts and judgment, and its router sends each request to one module ([layout](layout.md#router-and-modules)). Form one when several small skills split one class of requests between them, so a requester must know which to call and each repeats the others' setup ([case](cases.md#five-axes-distilled)); a class one skill already routes takes the next member as a module, as [merge](#merge) sets.

Draw the classes from the requests people bring and from what changes together, and name each axis last. Requests that answer to different people, end in different results or pass different judges are different classes, even inside one field. What a step handles (an account, a screen, a printer, a permission) is a tool of the job and never its class: settling what a departed person still holds revokes accounts and is a question about the person. A row that says two skills change together cites the count `scripts/together.mjs` prints for them, and where the history holds too few commits to count it says so and rests on who asks and what they receive ([case](cases.md#a-leaver-filed-under-server-operations)). A class no present skill fits opens a new axis, since a tree that starts from the axes already standing only asks which of them each small skill resembles ([case](cases.md#a-tree-drawn-from-the-axes-that-stood)).

A skill whose requests all fall in the axis's class is absorbed as a module. One that also serves other classes, or that other axes call, stays a skill of its own that the axis calls: the router lists it in one dependency table (the outside skill, what the axis hands it, what it never does there), and the axis reaches it only through a call ([calls](#calls)).

An absorption rebuilds the affected axis around the requests it handles. Rewrite the absorbed passages for their new roles. Shared parsers and helpers get one home and callers move with them. Re-evaluate inherited calls and remove the ones the axis no longer needs or that would close a cycle. Retire the old invocation and keep any external anchors that still serve readers ([case](cases.md#three-sessions-deferred-the-fold)).

An absorption is done only once the axis is measured on the requests the absorbed skills answered, held out from any tuning, in arms that differ by one layer and run on one model: the skills it replaced, the axis, a bare agent with no skill, and an outside tool that does the same work where one exists, each scored on success, time and tokens. It is kept only where the axis holds against every arm, and the record lives in a file the router links, so the next change to the axis is measured against it ([case](cases.md#an-axis-measured-against-bare-hands)).

Two neighbouring axes draw their seam once each, from their own side: each states the kind it owns and names the owner of the neighbouring kind, picked by [owners](#owners), as a reference that takes on none of the neighbour's work ([calls](#calls), [case](cases.md#a-seam-written-from-both-sides)).

A leader skill bundles several axes only when one request routinely needs them in a fixed order (a launch that needs its screens, its film and its search preview): it holds that order and the end verdict and routes each part to its axis, which keeps its own judgment.

## Direct entry

A direct entry is a thin skill that opens one module of an axis under the module's own name. Its folder holds the name, the description that routes to it and the step that reads the module through the axis's link; the procedure, scripts, cases and checks stay in the module, so the axis maintains one body however many names open it. It declares the axis as its dependency ([dependencies](dependencies.md)) and stops with the axis's name where the axis is missing.

Give a module one when people call it by its own name or when other axes call it for itself. Every other module is reached through its axis's router, since each entry adds a description every session must choose among, and entries nobody calls only crowd that choice ([case](cases.md#ten-entries-hardly-anyone-opened)). A skill whose content changes for reasons of its own, apart from the axis, is no module at all: it stays a skill the axes call ([axis](#axis)).

The entry belongs to the axis. A change to the module's job rewrites the entry's description in the same change, and an entry goes when its module goes.

One body under many names is the shape of a multi-call program, which picks its function by the name it was called with ([BusyBox](https://busybox.net/FAQ.html)). What shares a body follows the Common Closure Principle, what changes together stays together, and what gets a name of its own follows the Common Reuse Principle, which keeps apart what is not used together; the two pull against each other, so the pick is made per module (Robert C. Martin, [Clean Architecture, chapter 13](https://www.oreilly.com/library/view/clean-architecture-a/9780134494272/ch13.xhtml)).

## Split a catch-all

Split in one order. A contracts file names every new skill, its input and result, where each old passage goes and every retired name; passages move verbatim and a script diffs them back against the old body; skills that share no file go to workers in their own worktrees, each branch its own pull request; and the split is measured as an absorption is ([axis](#axis)), each new skill against the skill it came from and a bare agent on the same held-out requests, and kept only where it holds.

## Calls

A skill names another in two ways. A call is a step of its own procedure that runs another skill or needs its result; a reference names another skill for the reader (a router's candidate, the owner of a neighboring job) and depends on nothing. A skill calls a sibling only where the sibling already does the work it needs, and calls never form a cycle: when one skill's procedure needs another's result, no chain of calls leads back. What a callee does for any caller lives in the callee, stated by the kind of work it takes; the callee never lists who calls it, since that list copies each caller's call and goes stale with the next caller, while naming the owner of a neighbouring kind at a seam is a reference ([axis](#axis)). What only one caller needs stays with that caller, which calls the callee rather than repeating it ([case](cases.md#the-callees-share-and-the-callers)). A tool many skills use (reading or driving the web, a machine, a repository) is a module of the one tool skill that owns that tool, and a domain skill that needs it calls that module's script or procedure and carries no copy of the tool code: the domain skill keeps its judgment (which play, which words, which order) and the tool skill keeps the code, so a fix to how a page is read or a browser is driven lands once ([case](cases.md#a-dozen-copies-of-the-web-tool-code)). A call reaches another skill's script through that skill's link in the host's skills folder, found at run time, with an environment variable naming another copy where one is needed, and never by a path into the callee's folder in a repository or a relative path out of the caller's own folder, which resolves only while both sit side by side in one checkout and breaks when either moves between areas or is installed alone ([case](cases.md#a-reader-imported-from-a-neighbours-folder)). A caller says what it does when a callee is missing on the host and records that it ran without it, and a step it borrows from a skill only a person may invoke is carried inline, since no skill can call that one. Distilled from paperthin's guide, Conventions, and its re0-memo skill.

Before merging or renaming a skill, test the actual host routing with its own invocation and its nearest sibling's invocation. A shared reader may sit behind an installed skill link, but its imports stop at readers and data contracts. It must never start a goal or load an entry point that calls it back. The runtime that dispatches the request owns these checks ([case](cases.md#a-namespace-that-also-started-a-goal)).

## Entry skill

Add an entry skill when people work with a module from outside its repository and need a discoverable entry point to choose a route or find its gates. A module whose own existing entry points cover every real use records that decision and links to its gates. Base the entry point on how consumers actually place, call and check the module ([case](cases.md#entries-written-to-satisfy-a-rule)).

## Lifecycle

Ship a skill after exercising it on a real case and record what that case taught. Between uses, compare the outcome against the user's requirements and measure whether removing an instruction changes it. Retire a skill when the simpler workflow consistently satisfies the same contract ([case](cases.md#a-skill-ships-at-its-first-use)).

Retiring is a judgment of value, never of reach. A skill, module or reference file is retired when a reading in paperthin:elon's order finds it stale, wrong or contested now, in conflict with or duplicating another, far from the current meta, emptied of value by our own experiments, or replaced by an owner that already states what it holds; having no caller and no inbound link decides nothing either way. What is retired goes with every reference to it and git history keeps its bytes, so no retired copy stays in the tree (an archive folder, a snapshot, a renamed copy) and a live line that still needs the old text cites the commit; the only-copy outputs, experiments and verdicts it carried move to their owner first, or it stays ([case](cases.md#records-cut-because-nothing-linked-them)). Working code is weighed apart from records: a script or module that does something no other owner does is never a retirement candidate, a clash between it and a rule is put to the founder as a question about the rule, and a second copy of the same code is merged into one with paperthin:ssotize ([case](cases.md#a-working-fetch-helper-listed-for-retirement)).

## Skilling a session

A request to turn the work just done into skills reads the whole session's cycles, from its commits, TODO entries and goal, never only the last one, and the cycle the founder weighted most (the one he named as the point of the session) is skilled first and tested hardest: its skills run through the blind gauntlet against a no-skill baseline, iteration then held-out, before they are called done ([case](cases.md#one-cycle-of-a-session-skilled)).
