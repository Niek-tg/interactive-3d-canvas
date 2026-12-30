---
status: accepted
date: 2026-12-30
---

# Manage tools and checks with mise

## Context and Problem Statement

Everyone who works on this repo, including coding agents, needs the same versions of Node.js and
pnpm. Every repo also has its own list of check commands. How do we make both the same everywhere?

## Considered Options

- mise
- Install Node.js by hand and pnpm with Corepack

## Decision Outcome

Chosen option: "mise", because one short file covers both the versions and the checks.

The version of pnpm stays in `packageManager` in `package.json`, and mise reads it from there. mise
uses the newest release of the chosen major version of Node.js, so security updates come in without
a change here.

### Consequences

- Good, because a new machine or agent only needs mise.
- Bad, because mise is an extra tool to install.
- Bad, because CI does not use mise yet, so it has its own version numbers. They must match the ones
  in `mise.toml`.

## Pros and Cons of the Options

### mise

- Good, because one tool installs the versions and runs the checks.
- Good, because `mise run check` works the same in every repo.

### Install Node.js by hand and pnpm with Corepack

- Bad, because the version of Node.js still differs between machines.
- Bad, because there is still no shared command for the checks.
