---
status: accepted
date: 2026-12-15
---

# Render with three.js instead of D3

## Context and Problem Statement

The assignment asked for D3, and the first version used D3 with our own projection, extrusion and
parsers. The preliminary research advised three.js. Models that cross each other were sometimes
drawn in the wrong order.

## Considered Options

- three.js
- D3 with our own renderer

## Decision Outcome

Chosen option: "three.js", because it draws every uploaded model with a real depth buffer, which our
own renderer could not do.

The STL and glTF loaders are separate files that load only when needed. The logo needs the SVG
loader, so that one is part of the first download.

### Consequences

- Good, because our own projection, extrusion and parsers are gone.
- Bad, because the first download is about seven times as large.
- Bad, because we depend on changes in three.js. Release r186 removed `PCFSoftShadowMap`, so the
  shadow is a little sharper than designed.

## Pros and Cons of the Options

### three.js

- Good, because it has a depth buffer, so every model is drawn in the right order.
- Good, because it has loaders for SVG, STL and glTF, lights and shadows.
- Bad, because the first download is about 172 kB gzip, over the budget of 155 kB.

### D3 with our own renderer

- Good, because the main bundle was about 24 kB gzip.
- Bad, because without a depth buffer, triangles are sorted from back to front, which goes wrong
  when models cross each other.
- Bad, because we had to maintain our own extrusion and our own STL and glTF parsers.

## More Information

Written down on 2026-12-30 from: commits `43b84dc` and `e5da7fa`, and the README of both versions.
