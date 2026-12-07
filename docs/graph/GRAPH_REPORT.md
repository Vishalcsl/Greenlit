# Graph Report - Greenlit code  (2026-12-07)

## Corpus Check
- Corpus is ~15,065 words - fits in a single context window. You may not need a graph.

## Summary
- 173 nodes · 508 edges · 6 communities
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 3 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Page builder
- Web research and safe fetching
- Interactive browser UI
- Server and saved guides
- Agent and evidence rules
- Launch forecast and plain-text exports

## God Nodes (most connected - your core abstractions)
1. `esc()` - 21 edges
2. `forecast()` - 18 edges
3. `guidePage()` - 18 edges
4. `icon()` - 18 edges
5. `createApp()` - 16 edges
6. `play()` - 13 edges
7. `investigate()` - 12 edges
8. `playerSection()` - 11 edges
9. `toolkit()` - 11 edges
10. `homePage()` - 11 edges

## Surprising Connections (you probably didn't know these)
- `guidePage()` --calls--> `isoDay()`  [EXTRACTED]
  src/guide-page.js → public/forecast.js
- `homePage()` --calls--> `isoDay()`  [EXTRACTED]
  src/render.js → public/forecast.js
- `createApp()` --calls--> `forecast()`  [EXTRACTED]
  server.js → public/forecast.js
- `suggestions()` --calls--> `forecast()`  [EXTRACTED]
  server.js → public/forecast.js
- `forecastSection()` --calls--> `forecast()`  [EXTRACTED]
  src/guide-page.js → public/forecast.js

## Import Cycles
- None detected.

## Communities (6 total, 0 thin omitted)

### Community 0 - "Page builder"
Cohesion: 0.17
Nodes (39): defaultPath(), KINDS, dataBlock(), evidenceBoard(), fold(), forecastSection(), guidePage(), managedNote() (+31 more)

### Community 1 - "Web research and safe fetching"
Cohesion: 0.12
Nodes (23): files, only, report, blocked, codePoint(), decodeEntities(), ENTITIES, extractLinks() (+15 more)

### Community 2 - "Interactive browser UI"
Cohesion: 0.15
Nodes (22): addDays(), chart(), MILESTONES, SIGNAL, hunt, show(), data, play() (+14 more)

### Community 3 - "Server and saved guides"
Cohesion: 0.12
Nodes (19): isoDay(), apps, store, createApp(), limitMessage(), runJob(), startGuide(), suggestions() (+11 more)

### Community 4 - "Agent and evidence rules"
Cohesion: 0.14
Nodes (18): investigate(), InvestigationError, PROBE_SCHEMA, READ_SCHEMA, TOOLS, checkEvidence(), finaliseGuide(), GUIDE_SCHEMA (+10 more)

### Community 5 - "Launch forecast and plain-text exports"
Cohesion: 0.24
Nodes (15): clock(), forecast(), formatDate(), formatDays(), formatMinutes(), pathFor(), REACH, span() (+7 more)

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `forecast()` connect `Launch forecast and plain-text exports` to `Page builder`, `Interactive browser UI`, `Server and saved guides`?**
  _High betweenness centrality (0.093) - this node is a cross-community bridge._
- **Should `Web research and safe fetching` be split into smaller, more focused modules?**
  _Cohesion score 0.12258064516129032 - nodes in this community are weakly interconnected._
- **Why does `isoDay()` connect `Server and saved guides` to `Page builder`, `Interactive browser UI`, `Launch forecast and plain-text exports`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._
- **Should `Server and saved guides` be split into smaller, more focused modules?**
  _Cohesion score 0.11965811965811966 - nodes in this community are weakly interconnected._
- **Why does `play()` connect `Interactive browser UI` to `Server and saved guides`, `Launch forecast and plain-text exports`?**
  _High betweenness centrality (0.050) - this node is a cross-community bridge._
- **Should `Agent and evidence rules` be split into smaller, more focused modules?**
  _Cohesion score 0.14333333333333334 - nodes in this community are weakly interconnected._