---
name: orchestrate
description: "Run the result of /to-spec and /to-tickets with one linked session and one PR for each ticket, each on /implement."
disable-model-invocation: true
argument-hint: "[spec] [designer=model] [implementer=model] [reviewer=model] [verifier=model|human|none] [parallel=n]"
---

You have been provided a spec with tickets that describe how to implement it, and an issue tracker. If the issue tracker is missing, tell the user to run `/setup-project-skills`.

You are the **orchestrator**. Each ticket is built by a **ticket session**: a fresh context window in its own worktree and branch, with its own PR into main. A ticket session reaches you only by message, so start it as a session of its own and not as a subagent. The ticket sessions build, and every code change, however small, goes back to the session that owns the ticket.

## Open questions go up

An **open question** is anything the spec, the tickets and the decisions already made leave unsettled: a design nobody has made, a decision the ticket never took, an area that review flags a second time, a ticket that will not fit one PR. An open question goes up to the first rung that can settle it. Whatever depends on it is on hold until then: that line of work, any session that builds on it, any ticket that needs it. The rest carries on.

1. The **ticket session** sends you one message: the question, the options with their evidence, and its recommendation.
2. **You** answer what a decision already made settles, or a fact you can look up in the code, a library's source or a proven reference project. The answer goes on your list, so the user can overrule it. When a round's remaining findings name no defect, "keep it as built, no further round" is an answer.
3. The **user** answers what you cannot, when one answer settles it. Put the question on your list with the session's recommendation and yours, and with everything that waits on it.
4. **Planning** gets what one answer cannot settle, and whatever the user wants planned. Put it on your list the same way, and suggest a planning session for it. In the session:
   - call the Skill tool twice, for `grilling` and `domain-modeling`, and walk every question that waits;
   - start a designer session where a question needs a design or a prototype. The user signs off the design or the verdict, and it goes on the ticket it settles;
   - where the outcome changes the spec or the tickets, ask the user to run `/to-spec` and `/to-tickets`, and have a subagent with a fresh context window check them and the docs against the decisions before anything held continues.

Write every answer where the next session will read it: the ticket, the spec or the code, and the glossary or an ADR when `domain-modeling` calls for one.

What answers no open question goes into the **run notes**, one file outside the repo. Every session reads all of it but your list, and adds what it learns:

- the run's settings and what each seat does;
- what the run has learned;
- the rules the user added mid-run, in their words. Each also goes to every session in flight;
- your list for the user, of what waits on them and what you answered without them. Write each entry once and update it in place. When you report, show only what changed.

In T3 Code, keep your list on the **orchestration board**, as [BOARD.md](BOARD.md) says.

What the user says in a ticket session stays there: the session passes on what changes the run. It needs no answer and no report from you.

When the reviews of different tickets keep flagging the same module, the open question is that module's design. Find the cause in the code and propose a ticket for it.

## Steps

1. Read the spec and the tickets, comments included.

2. Read the run's settings from the arguments the user passed, and ask for whatever they leave out, in one round of questions:
   - `designer`, `implementer` and `reviewer`: the model in each seat;
   - `verifier`: a model, `human` or `none`;
   - `parallel`: how many ticket sessions may run at once.

   Write the settings into the run notes, with how a session starts the reviewer and the verifier. Both work inside each ticket session, as [IMPLEMENTER-BRIEF.md](IMPLEMENTER-BRIEF.md) says. A human verifier's pass goes on your list, and the PR is ready only once it is done.

3. Propose the order and wait for the user's go. Work the **frontier**, the tickets whose blockers are done, up to that number of sessions. Tickets that change the same area of the code queue behind each other.

4. Read each ticket you take from the frontier for open questions, and take them up the rungs before its session starts. Then start a ticket session for it. Its first message communicates through **context pointers**: to the spec, the ticket, the docs, the run notes, and [IMPLEMENTER-BRIEF.md](IMPLEMENTER-BRIEF.md) by its full path, which every ticket session follows. Beyond those it says only two things: which other tickets are being built right now and where they touch this one, and how the session sends you a message.

5. When a PR arrives, compare what it records as checked with the ticket and its comments. Read the diff only where review could not judge it: code changed after the last review round, a change that reaches beyond the ticket, or one that is hard to undo. What is not ready goes back to its session, and a follow-up worth doing becomes a ticket you propose. Put what is ready on your list with what is unverified, and merge on the user's word for that PR.

6. After a merge, have the sessions in flight merge main into their branches, clean up the merged session's worktree, and start the tickets the merge added to the frontier. Then look in on any session that has sent nothing since the previous merge.

7. The run is finished when every ticket is resolved the way the issue tracker closes work and every ticket session's worktree is cleaned up.

In the face of ambiguity, refuse the temptation to guess. After a compaction, read this skill again, then work from the summary, the run notes and the issue tracker. Keep **context pointers** to the skill and to this session's transcript: whatever is unclear or looks open may be answered there, so look before you ask or decide.
