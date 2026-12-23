# Engineering Skills

A curated set of composable agent skills for planning, specification, architecture, test-driven development, and code review.

This repository keeps the structure and installation conventions of [Matt Pocock's skills repository](https://github.com/mattpocock/skills), while including only the selected skills and their supporting skills. `code-review` and `codebase-design` contain local extensions, and the project setup skill has a neutral name.

## Included skills

### Primary skills

- [`grill-me`](./skills/productivity/grill-me/SKILL.md) — interview the user until a plan or decision is clear.
- [`grill-with-docs`](./skills/engineering/grill-with-docs/SKILL.md) — grill while maintaining domain language and decisions.
- [`grill-domain`](./skills/engineering/grill-domain/SKILL.md) — grill a product manager or another domain expert about a feature, without the engineering questions.
- [`to-requirements`](./skills/engineering/to-requirements/SKILL.md) — turn that conversation into requirements an engineer can take into `grill-with-docs`.
- [`design-ui`](./skills/engineering/design-ui/SKILL.md) — design a UI live with the user in a design tool, until they sign it off.
- [`wayfinder`](./skills/engineering/wayfinder/SKILL.md) — map work that is too large for one agent session.
- [`improve-codebase-architecture`](./skills/engineering/improve-codebase-architecture/SKILL.md) — find and work through codebase deepening opportunities.
- [`tdd`](./skills/engineering/tdd/SKILL.md) — build in red-green-refactor slices.
- [`to-spec`](./skills/engineering/to-spec/SKILL.md) — turn the current conversation into a specification.
- [`to-tickets`](./skills/engineering/to-tickets/SKILL.md) — break a plan or specification into tracer-bullet tickets.
- [`implement`](./skills/engineering/implement/SKILL.md) — build one ticket or a small specification test-first, review it, and commit.
- [`implement-spec`](./skills/engineering/implement-spec/SKILL.md) — build a whole ticketed specification on an integration branch through parallel subagents.
- [`code-review`](./skills/engineering/code-review/SKILL.md) — review a diff against repository standards and its originating specification.

### Supporting skills

- [`grilling`](./skills/productivity/grilling/SKILL.md)
- [`domain-modeling`](./skills/engineering/domain-modeling/SKILL.md)
- [`codebase-design`](./skills/engineering/codebase-design/SKILL.md)
- [`research`](./skills/engineering/research/SKILL.md)
- [`prototype`](./skills/engineering/prototype/SKILL.md)
- [`setup-project-skills`](./skills/engineering/setup-project-skills/SKILL.md)

### Experimental skills

- [`find-code-reductions`](./skills/experimental/find-code-reductions/SKILL.md) — find code, interfaces, dependencies, ceremony, and tests the repository can stop owning.
- [`atomic-review`](./skills/experimental/atomic-review/SKILL.md) — verify large change sets through isolated reviewers and lead adjudication.
- [`orchestrate`](./skills/experimental/orchestrate/SKILL.md) — run a ticketed specification as one linked `implement` session and pull request per ticket, with open questions brought back to the orchestrator and the user.
- [`to-qna-log`](./skills/experimental/to-qna-log/SKILL.md) — post a grilling session's questions, answers and reasons as a comment on its issue.

Upstream uses the spelling `domain-modeling`.

## Workflow

An engineer can start at `grill-with-docs`. A product manager starts at `grill-domain` and hands the requirements over.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/workflow-dark.svg">
  <img src="./docs/workflow-light.svg" alt="A product manager goes from grill-domain to to-requirements, grill-with-docs, to-spec and, if the work is large, to-tickets. An engineer starts at grill-with-docs. The owner, the product manager and the engineer can go back and forth while grilling. design-ui and prototype are optional steps.">
</picture>

- Back and forth is always possible, most of all while grilling. The owner, the product manager and the engineer can join or be asked in either session, and a requirement that has to change goes back to its domain expert.
- `design-ui` usually follows `to-requirements` or `to-spec`, when it is settled what the UI has to do. It can also run earlier, when the design is how you find that out.
- `prototype` comes before `to-spec`, because it answers a question the specification depends on.
- `to-qna-log` can follow any grilling session, when someone wants the reasoning on the issue.

## Installation

Do not combine installation methods in the same environment, or the skills may be discovered more than once.

### Interactive subset installation

```bash
npx skills@latest add 0verhead/skills
```

Choose the skills and target agents interactively.

### Install every skill for Claude Code

```bash
npx skills@latest add 0verhead/skills \
  --skill '*' \
  --agent claude-code \
  --yes
```

### Install a complete Wayfinder subset

The standard skills installer does not resolve dependencies. Select supporting skills explicitly:

```bash
npx skills@latest add 0verhead/skills \
  --skill wayfinder grilling domain-modeling research prototype setup-project-skills \
  --agent claude-code \
  --yes
```

Project-local installation is the default. Add `--global` for a global installation. Add `--copy` if independent copies are preferred over the installer's default symlink mode.

To inspect the available names before installing:

```bash
npx skills@latest add 0verhead/skills --list
```

## Project setup

After installation, run this once in each project that will use the tracker-aware engineering skills:

```text
/setup-project-skills
```

It records the project's issue-tracker workflow, optional triage labels, and domain-document layout under `docs/agents/`.

## License

MIT. See [LICENSE](./LICENSE) and [NOTICE.md](./NOTICE.md).
