# Obsidian Timeline Engine

Goals and Activity views on one vertical timeline.

## Views

- **Goals**: vertical spans from goal frontmatter, with status, color, category, and lane filters.
- **Activity**: an append-only event timeline with a heatmap, type bars, and a folder filter.

## Setup

A note becomes a goal when it has:

- tags `goal` and `timeline`
- `showOnTimeline: true`
- a valid `start-date`
- an optional `end-date`, `plan-ende`, `type`, `status`, `color`, `categories`, `voraussetzungen`

Default goal folder: `Ziele`. The folder, template, task folder, note folder, zoom, locale, status aliases, and task done/open status sets are configurable in the plugin settings.

Status values: `geplant`, `aktiv`, `erreicht`, `gefährdet`, `verworfen`. English aliases (`planned`, `active`, `achieved`, `at-risk`, `abandoned`) map to the same colors. Unknown values stay visible with their raw text and a red accent.

## Activity log

The log is a JSONL file at `.obsidian/plugins/<plugin-id>/activity-log.jsonl`.

Each line is one event:

| Field | Type | Meaning |
|---|---|---|
| `id` | string | Unique event id. |
| `timestamp` | number | Unix milliseconds. |
| `type` | string | `note`, `task`, `capture`, `canvas`, or `snippet`. |
| `origin` | string | Emitter, for example `core`, `tasks`, `goal-watch`, `clippings`, `manual`. |
| `title` | string | Display title. |
| `path` | string | Note path, optional. |
| `goalPath` | string | Goal path, optional. |
| `excerpt` | string | Short text, optional. |
| `changes` | number | Change count, optional. |
| `action` | string | Closed action set, see below. |
| `reason` | string | Free text. Legacy action codes normalize to `action` on read. |
| `meta` | object | String, number, or boolean values. |

Actions: `created`, `edited`, `completed`, `killed`, `reopened`, `reached`, `replanned`, `status-changed`, `captured`.

Legacy reasons such as `task-completed` or `goal-replanned` are normalized to the matching action on read. New emitters should write `action` directly.

## Producers

The plugin logs:

- goal frontmatter changes through the goal watcher
- task completion and reopening through the task watcher (configurable done/open status sets)
- note edits through the note watcher (note folder, with goal and task folders excluded)
- composed goals, tasks, and notes
- sample events from the demo command

Other plugins can append events by writing the same JSONL shape to the activity log. Keep the log append-only.

## Log lifecycle

When the active log exceeds 1 MB it is renamed to `activity-log.<timestamp>.jsonl` and a new active log starts. The newest three archives are kept and read with the active log. Malformed lines are skipped. Write failures surface as a notice.

## Development

- `npm test`
- `npm run test:ui`
- `npm run test:e2e`
- `npm run typecheck:tests`
