# AGENTS.md

Interactive 3D canvas: a browser viewer for an extruded logo and for your own SVG, STL and glTF files. See [README.md](README.md).

## Rules

1. **No comments in code.** The only exceptions are a comment that contains a URL and a task that
   references an issue, such as `TODO(#123): remove the fallback`. Make the code clear through names,
   types and tests instead. Lines that a tool reads, such as `eslint-disable`, `@ts-expect-error`,
   `noqa`, `# syntax=` and shebangs, are not comments and may stay.
2. **Verify through an idempotent check wherever possible.** If a program can check a requirement, add
   or extend a linter rule, type, test or script for it instead of relying on review. A check gives
   the same result on every run and changes no files or external state.
3. **Record every important choice in an ADR.** Add it to `docs/adr/` as `NNNN-short-title.md` in
   [MADR](https://adr.github.io/madr/) format, in the same pull request as the change. Important means
   that it is hard to reverse, affects several parts of the project, or rejects an option that others
   would expect. Do not rewrite an accepted ADR: add a new one that supersedes it. See
   [0001-use-madr-for-decision-records](docs/adr/0001-use-madr-for-decision-records.md).

## Checks

`mise run check` installs the right versions of the tools and the dependencies, and then runs every
check below. You can also run them one by one.

Run these before every push. All of them must pass. CI runs them only on `main`, where a green run also
deploys to GitHub Pages.

| Check | Command |
| --- | --- |
| Tests | `pnpm test` |
| Types and production build | `pnpm build` |
