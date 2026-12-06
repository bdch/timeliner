# AGENTS.md

Project: Obsidian Timeline Engine. Primary view is Goals, secondary view is Activity.

## Language

English for code, docs, commits, issues, and review replies. User vault notes may be German; mirror the repository language when replying in reviews.

## Stack and scripts

- TypeScript, Obsidian plugin API.
- Keep script names stable when scaffolding: `dev`, `build`, `test`, `lint`.
- `main.js` is tracked on purpose. Obsidian loads it from the repository.

## Testing layers

- `npm test` runs the unit suite against the built bundle.
- `npm run test:ui` renders the real goals view in Chromium through Tamework and compares committed screenshot baselines.
- `npm run test:ui:update` regenerates baselines explicitly. Never edit baseline PNGs by hand.
- `npm run test:e2e` starts a sandboxed Obsidian vault through `wdio-obsidian-service` and drives the real UI.
- Baselines are platform-specific (`-win32`, `-linux`, `-darwin`). Add a baseline for a new platform, do not replace another platform's file.
- `npm run typecheck:tests` checks the harness, Playwright config, and WDIO tests.

## Architecture rules

- Two `ItemView`s: `GoalsView` (primary) and `ActivityView` (secondary).
- Shared logic lives in `engine/`. Only `adapters/goals.ts` and `adapters/activity.ts` know where data comes from.
- Frontmatter in the configured goal folder (default `Goals/`, existing vaults may use `Ziele/`) is the only source of truth for spans.
- The event log is append-only history. Never use it as the source for `start-date`, `end-date`, `status`, or `color`.
- A change to a goal may emit a `goal-*` event. It must never rewrite the goal frontmatter.
- Corrections are compensating events. Never edit or delete a log entry.
- Do not register the `ob-timeline` codeblock. `timelines-revamped` owns that legacy renderer.
- `Dashboard.md` reads goal frontmatter directly. Keep that contract stable.
- Tasks stay off the Goals View. The connection is `projects: [[Goal]]`.

## Agent skills

### Issue tracker

- Issues and specs live as Gitea issues at `https://git.bdch1.de/bdch/obisidian-timeline`. Use the `gt` CLI, already authenticated.
- Never write ticket files such as `TICKETS.md` into the repository.

### Triage labels

- QuEmp vocabulary: `Kind/*`, `Priority/*`, `Status/*`, `Reviewed/*`.
- Roles: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`.

### Domain docs

- `CONTEXT.md` at the root contains domain language only.
- Decisions live as Gitea issues, not scattered markdown. Add an ADR only when explicitly asked.

## Coding rules

- Think before coding. State assumptions, present competing interpretations, surface tradeoffs, ask when unclear.
- Minimum code that solves the problem. No speculative features, abstractions, or configurability.
- Touch only what the request requires. Match existing style. Do not clean up adjacent code.
- Remove only the imports and variables your own change made unused.
- Every changed line must trace to the request.
- Turn tasks into verifiable goals. Write a failing test first, then make it pass.
- State a short plan with a check per step for multi-step work.

## Commits

- Short bullets, caveman language. One short line per high-level feature.
- Titles: `issue#N FooBar, BarFoo`, `updated FooBar`, `fixed FooBar in issue#N`, or `fix(scope): short description (#N)`.
- Never include test counts, build warnings, "as prompted", or verification logs.

## PR reviews

- Answer every review comment. Implement if useful, otherwise give the concrete reason. "Out of scope" is not a reason.
- Architecture first, scope second. A deferral needs evidence: a fact plus an example of what implementing would break.
- Never add untestable code to satisfy a review.
- Comment inline on the diff line, one finding per line. No top-level mega-review.
- Review replies: max three sentences, example plus fact.
- Approve or request changes on the review itself, not just with a comment.

## Writing

- State the rule, not where it came from. No session provenance.
- Bullets over prose. One fact per bullet. No filler or obvious statements.
- No em dash in issues, docs, or replies. Use a comma, colon, parentheses, or hyphen.
