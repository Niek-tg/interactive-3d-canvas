---
status: accepted
date: 2026-12-30
---

# Use MADR for decision records

## Context and Problem Statement

Code in this repo has no comments, so the reasons behind a choice need another place. How do we record
important choices so that people and coding agents can find them later?

## Considered Options

- MADR files in `docs/adr/`
- Comments in the code
- Pull request descriptions only

## Decision Outcome

Chosen option: "MADR files in `docs/adr/`", because the format has a fixed place for the options that
were rejected and why, and the files are versioned and reviewed together with the code.

### Consequences

- Good, because the reason for a choice stays findable after the code changes.
- Bad, because every important choice takes an extra file in the pull request.

## More Information

[MADR template and documentation](https://adr.github.io/madr/)
