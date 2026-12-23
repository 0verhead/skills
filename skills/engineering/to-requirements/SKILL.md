---
name: to-requirements
description: Turn the current conversation into requirements and publish them to the project issue tracker — no interview, just synthesis of what you've already discussed.
disable-model-invocation: true
---

This skill takes the current conversation and produces requirements for an engineer to take into `/grill-with-docs`. Do NOT interview the user — just synthesize what you already know.

The issue tracker and triage label vocabulary should have been provided to you — run `/setup-project-skills` if not.

Write the requirements using the template below, in the project's domain glossary vocabulary, then publish them to the project issue tracker. Apply the `needs-spec` triage label.

<requirements-template>

## Problem Statement

The problem that the user is facing, from the user's perspective, and how they handle it today.

## Solution

The solution to the problem, from the user's perspective.

## User Stories

A LONG, numbered list of user stories. Each user story should be in the format of:

1. As an <actor>, I want a <feature>, so that <benefit>

<user-story-example>
1. As a mobile bank customer, I want to see balance on my accounts, so that I can make better informed decisions about my spending
</user-story-example>

This list of user stories should cover everything we discussed, and nothing we didn't.

## Domain Decisions

The rules and decisions that were made, each with a concrete example. They are settled: if one has to change, take it back to the domain expert.

Do NOT include implementation details.

## Out of Scope

A description of the things that are out of scope.

## Further Notes

Open questions, unconfirmed assumptions, and anything noted for the engineer.

</requirements-template>
