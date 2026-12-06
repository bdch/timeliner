# CONTEXT.md

Domain language for the Obsidian Timeline Engine. Terms only, no decisions.

## Timeline Engine

Shared rendering and query layer for time-based views. Provides the time axis, zoom levels, filters, rail rendering, lanes, and click-to-insert semantics.

## Layer

- `adapters/` reads and writes vault data.
- `engine/` provides time axis, query, and rendering without importing an adapter.
- `plugin/` wires lifecycle, views, commands, and settings.
- `views/` holds the view definitions, lazy view loading, rendering, controls, and shared event cards.

## ItemView

An Obsidian workspace view registered by the plugin. This plugin registers two: Goals View and Activity View.

## Goals View

Primary view. Renders goals as vertical segments on a time axis.

## Goal

A note in the configured goal folder (`Goals/` by default) carrying the tags `goal` and `timeline` and the field `showOnTimeline: true`. Represents a planned or achieved life objective.

## Span

A rendered goal interval from `start-date` to `end-date`. Its `kind` is `range` or `point`.

## Goal schema

Fixed frontmatter contract: tags `goal` and `timeline`, `showOnTimeline`, `start-date`, `end-date`, `plan-ende`, `voraussetzungen`, `categories`, `type`, `status`, `color`. The goal folder, template path, and status aliases are settings. Unknown status values stay visible with their raw value, for example `paused`, and are never mapped to `Planned`.

## Card

The shared visual unit for a goal or event: eyebrow, optional icon, title, meta line, optional excerpt box, and an accent color.

## Status

`planned`, `active`, `achieved`, `at-risk`, `abandoned`. Mapped to `gray`, `blue`, `green`, `orange`. Legacy `geplant`, `aktiv`, `erreicht`, `gefährdet`, `verworfen` stay readable as aliases.

## plan-ende

The original horizon preserved when `end-date` is moved to today on an achieved goal.

## Lane

A parallel track on the rail. Lanes keep overlapping spans visible.

## Rail anchor

The colored badge on the rail that carries a type icon. Events use it instead of a dot; point goals use it instead of a plain circle.

## Group header

A month or day divider in the Activity View. The month header carries month and year; the day header carries the date and the event count, or `Today`.

## Activity View

Secondary view. Renders events as icon anchors with cards on the same vertical rail, grouped by month and day. Uses a two-column layout.

## Sidebar

The right column of the Activity View. Holds the heatmap, the by-type bars, and the folder dropdown.

## Heatmap

A week-aligned grid of 10 weeks by 7 days. Each cell is one local day; intensity uses a purple ramp.

## By-type bars

One row per activity type, with the type color, the count, and a bar scaled to the busiest type.

## Event

An append-only record of a transition. Has a type, an action, an origin, a timestamp, a title, and an optional `goalPath`.

## Activity log

A JSONL file at `.obsidian/plugins/<plugin-id>/activity-log.jsonl`. One event per line. Fields: `id`, `timestamp`, `type`, `origin`, `title`, `path`, `goalPath`, `excerpt`, `changes`, `action`, `reason`, `meta`. The active log rotates at 1 MB into `activity-log.<timestamp>.jsonl`, keeping the newest three archives. Malformed lines are skipped on read.

## Emitter

Writes an event into the activity log. Writes `action` directly; legacy `reason` codes are normalized on read. The action set is closed: `created`, `edited`, `completed`, `killed`, `reopened`, `reached`, `replanned`, `status-changed`, `captured`.

## Action

The transition recorded by an event: `created`, `edited`, `completed`, `killed`, `reopened`, `reached`, `replanned`, `status-changed`, or `captured`. It comes from the emitter that observed the transition.

## reason

Free-text explanation attached to an event. Legacy action codes are normalised to `action` on read.

## origin

The emitter of an event. Values include `core`, `tasks`, `goal-watch`, `clippings`, and `manual`.

## goalPath

The link from an event to the goal note whose frontmatter changed.

## Audit trail

The set of `goal-*` events derived from frontmatter changes. Historical only, never authoritative for current state.

## Source of truth

Frontmatter in the configured goal folder (default `Goals/`) for spans. The append-only event log for history. The two are never mixed.

## projects

A frontmatter link on a task pointing to a goal note. It is the task-to-goal connection. Tasks do not appear as spans.

## Dashboard

An existing vault note that reads goal frontmatter for KPIs. Its contract stays stable.

## Conflict marker

A visual warning shown when a dependent span starts before its prerequisite ends.

## Composer

The dialog opened by clicking the rail. It creates a new goal, task, or note and emits the matching event.
