---
status: accepted
date: 2026-12-15
---

# Keep uploaded files local and block external sources

## Context and Problem Statement

The page promises that a file never leaves the browser. A glTF file can contain links to buffers and
images, and the loader would fetch those. A local file could then start any network request.

## Considered Options

- Accept only embedded data and check this before loading
- Let the loader follow external links

## Decision Outcome

Chosen option: "Accept only embedded data and check this before loading", because it is the only way
to keep the promise.

### Consequences

- Good, because opening a file never causes a request.
- Bad, because a `.gltf` with separate buffer files does not work. Use `.glb` or embed the data.
- Neutral, because files over 20 MB and models with more than 300,000 triangles are also refused.

### Confirmation

A test checks that external sources in glTF files are rejected.

## Pros and Cons of the Options

### Let the loader follow external links

- Good, because files with separate buffers would work.
- Bad, because a local file could start network requests.

## More Information

Written down on 2026-12-30 from: commit `be3c4ab`, the README and the comments that were in
`src/lib/model.ts`.
