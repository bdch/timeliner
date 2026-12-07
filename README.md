# Timeliner

Goals and Activity views on one vertical timeline.

![Goals view](docs/screenshots/goals-view-2026-12.png)

## Highlights

- Goals as vertical spans with status color, planned end marker, and conflict markers.
- Activity as an append-only event timeline with month and day groups.
- Status, color, and category filters on Goals.
- Type, folder, and zoom controls on Activity.
- Built-in watchers for goal changes, task completion, task reopening, and note edits.
- Append-only JSONL log with rotation and archive retention.
- Configurable folders, template, locale, status aliases, and task status values.

## Installation

### Manual install

1. Download `main.js`, `manifest.json`, and `styles.css` from a GitHub release.
2. Create `.obsidian/plugins/timeliner/` in your vault.
3. Copy the three files into that folder.
4. Enable **Timeliner** in **Settings → Community plugins**.

The plugin folder must match the `id` in `manifest.json`. The current id is `timeliner`.

### From source

```bash
npm install
npm run build
```

Copy `main.js`, `manifest.json`, and `styles.css` into `.obsidian/plugins/timeliner/`.

Releases are published from the public GitHub mirror: [github.com/bdch/timeliner/releases](https://github.com/bdch/timeliner/releases). The Community directory submission is tracked in [issue #21](https://git.bdch1.de/bdch/obisidian-timeline/issues/21).

### Upgrade from `obisidian-timeline`

The plugin ID changed to `timeliner`. Settings and the activity log live under `.obsidian/plugins/obisidian-timeline/`.

- If the old folder still exists, the plugin copies `data.json` and `activity-log*.jsonl` into `.obsidian/plugins/timeliner/` on first load. It never deletes the old folder.
- If the old folder was renamed to `timeliner`, settings and the log move with it and no copy is needed.
- Do not rename the folder independently on several synced devices.

Manual rename:

1. Disable the plugin on desktop and mobile.
2. Close Obsidian.
3. Rename `.obsidian/plugins/obisidian-timeline` to `timeliner` on the sync source device.
4. Remove the old ID from `community-plugins.json` if it remains.
5. Let sync settle, start mobile, and enable **Timeliner**.
6. Verify settings and the Activity log, then keep the old folder as a backup.

## Quick start

1. Create a goal note in `Goals/` with the frontmatter below.
2. Open the command palette and run **Open Goals timeline**.
3. Run **Open Activity timeline** for the event view.

```yaml
---
tags:
  - goal
  - timeline
start-date: 2026-01-01
end-date: 2026-12-31
plan-ende: 2026-11-30
type: range
status: active
categories:
  - "[[Career]]"
voraussetzungen:
  - "[[Goal A]]"
showOnTimeline: true
---
```

The frontmatter field names `plan-ende` and `voraussetzungen` are the stored contract. Keep them in existing notes, even in an English vault.

## The Goals view

![Goals view with filters](docs/screenshots/goals-view-2026-12.png)

The rail runs from the earliest goal to the latest. Each card shows:

- an eyebrow with the status
- the note title
- the date range
- a deviation in days when an achieved goal has an `end-date` and a `plan-ende`

Overlapping goals get separate lanes. A marker on the rail shows the planned end.

### Filters

- **Status**: Planned, Active, Achieved, At risk, Abandoned, Unknown.
- **Color**: Gray, Blue, Green, Orange, Red.
- **Category**: values from the `categories` frontmatter.

Filters combine with AND. Hidden goals do not occupy lanes. The empty state is `No goals on the timeline yet.`

### Zoom

Use `Day | Week | Month | Year`. The default zoom is configurable. Zoom changes bucket labels and span positions, not the underlying dates.

### Create a goal

Click an empty spot on the axis to create a goal at that date. The new goal uses the configured goal folder and template.

![Creating a goal](docs/screenshots/goals-create-2026-12.png)

### Event lane

Turn **Events: on** to show goal-related events below the spans.

![Goal event lane](docs/screenshots/goals-event-lane-2026-12.png)

## The Activity view

![Activity view](docs/screenshots/activity-view.png)

The Activity view has three parts:

- **Timeline**: events grouped by month and day, newest first. `Today` marks the current day.
- **Sidebar**: a 10 week heatmap, by-type bars, and a folder dropdown.
- **Controls**: type chips, zoom segments, and compose buttons.

### Type filters

- All
- Notes
- Tasks
- Captures
- Canvas & snippets

The sidebar follows the folder filter only. Changing a type chip does not zero the bars.

![Filtering by task](docs/screenshots/activity-type-filter.png)

### Folder filter

The folder dropdown lists the top-level folders seen in the event log. The filter matches that folder exactly, so `Notes` does not match `Notes Archive`.

### Zoom

Use `Day | Week | Month | Year`. The Activity view starts at Week.

### Compose from the view

**New note** and **New task** create a note in the configured folders and log the event.

![Composing a note and a task](docs/screenshots/activity-compose.png)

## Goal frontmatter

| Field | Required | Meaning |
|---|---|---|
| `tags` | yes | Must include `goal` and `timeline`. |
| `showOnTimeline` | yes | `true` adds the note to the timeline. |
| `start-date` | yes | Start of the span. |
| `end-date` | no | End of the span. A point goal keeps `start-date`. |
| `plan-ende` | no | Planned end marker. |
| `type` | no | `range` or `point`. |
| `status` | no | `planned`, `active`, `achieved`, `at-risk`, `abandoned`. |
| `categories` | no | List of categories for the category filter. |
| `voraussetzungen` | no | List of prerequisite goal links. |
| `color` | no | Accepted for compatibility. The accent follows `status`. |

Status values and accents:

| Status | Accent |
|---|---|
| `planned` | Gray |
| `active` | Blue |
| `achieved` | Green |
| `at-risk` | Orange |
| `abandoned` | Gray |
| unknown value | Red, raw text stays visible |

Legacy German values keep working as aliases:

| Legacy value | Status |
|---|---|
| `geplant` | `planned` |
| `aktiv` | `active` |
| `erreicht` | `achieved` |
| `gefährdet` | `at-risk` |
| `verworfen` | `abandoned` |

## Settings

| Setting | Default | What it does |
|---|---|---|
| Show event lane in Goals | off | Renders goal events below the spans. |
| Goal folder | `Goals` | Folder scanned for goal notes. |
| Goal template | `Templates/Goal Template.md` | Template body copied into new goals. |
| Task folder | `TaskNotes/Tasks` | Folder for composed tasks and the task watcher. |
| Note folder | `Notes` | Folder for composed notes and the note watcher. |
| Goals zoom | `Year` | Default zoom for the Goals view. |
| Date locale | `en-US` | Locale for month and day labels. |
| Status aliases | empty | Custom status values mapped to a canonical status, for example `wip=active`. |
| Task done statuses | `done, completed, complete` | Values that count as a completed task. |
| Task open statuses | `open, todo, in-progress, doing` | Values that count as an open task. |

Text settings save on blur and after a short input pause. Missing paths show a notice. Empty folder fields are rejected.

If your vault still uses `Ziele/`, set **Goal folder** to `Ziele`. When no value was saved and the old paths exist, the plugin keeps `Ziele` and the old template. If a settings file already exists, it records the choice; an explicit setting always wins. If both `Ziele/` and `Goals/` exist and no value was saved, `Ziele/` wins and a notice names the choice. The same precedence applies to `Templates/Ziel Template.md` and `Templates/Goal Template.md`. Legacy German status values remain readable. Legacy `erledigt` and `offen` task statuses stay recognized while the task lists use the defaults; a custom list replaces them.

New goals are composed with `status: planned`. Existing notes keep their German values. A Dashboard query that filters raw frontmatter needs both vocabularies, for example `status = "geplant" OR status = "planned"`, and a query that reads `Ziele/` keeps working while the goal folder points there.

## Commands

| Command | Action |
|---|---|
| Open Goals timeline | Opens or focuses the Goals view. |
| Open Activity timeline | Opens or focuses the Activity view. |
| Refresh Activity timeline | Reloads the event log. |
| Create goal at today | Creates a goal in the configured folder. |
| Create task at today | Creates a task in the configured folder. |
| Create note at today | Creates a note in the configured folder. |

The ribbon has one icon for each view.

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
| `action` | string | Closed action set. |
| `reason` | string | Free text. Legacy action codes normalize to `action` on read. |
| `meta` | object | String, number, or boolean values. |

Actions: `created`, `edited`, `completed`, `killed`, `reopened`, `reached`, `replanned`, `status-changed`, `captured`.

Legacy reasons such as `task-completed` or `goal-replanned` normalize to the matching action on read. New emitters should write `action` directly.

### Producers

The plugin logs:

- goal frontmatter changes through the goal watcher
- task completion and reopening through the task watcher
- note edits through the note watcher
- composed goals, tasks, and notes

The task watcher reads the configured task folder. The note watcher reads the configured note folder and excludes the goal and task folders. Note edits are debounced.

### Append from another plugin

Write one JSON object per line to the activity log, keep the append-only order, and include at least `id`, `timestamp`, `type`, `origin`, `title`, and `action`.

```json
{"id":"my-plugin-1","timestamp":1764600000000,"type":"note","origin":"my-plugin","title":"Imported highlight","path":"Notes/Page.md","action":"captured"}
```

### Rotation and recovery

The active log rotates at 1 MB into `activity-log.<timestamp>.jsonl`. The newest three archives are kept. Malformed lines are skipped. A truncated final line does not swallow the next event. Write failures surface as a notice.

## Troubleshooting

**A goal does not appear**

- Check tags `goal` and `timeline`.
- Check `showOnTimeline: true`.
- Check a valid `start-date`.
- Check the goal folder setting.
- A `Goal skipped: <path> (<field>)` notice names the broken field.

**A status shows raw text and red**

- Add an alias under **Status aliases**, for example `wip=active`.
- Save with blur or wait for the input pause.

**Activity stays empty**

- Check the event log path for the current plugin id.
- Check the task and note folder settings.
- Task events need a status change in the configured done/open sets.
- Note events need a save in the configured note folder.
- Check the folder and type filters.

**The event lane hides events**

- Turn **Events: off** back on.
- Check the goal path on the event.

**The log is large**

- The active log is capped at 1 MB.
- Older archives beyond the newest three are pruned.
- Export the log before a release or a vault migration if you need the full history.

## Development

- `npm test`
- `npm run test:ui`
- `npm run test:e2e`
- `npm run typecheck:tests`

Development repository: `https://git.bdch1.de/bdch/obisidian-timeline`.

Public releases: `https://github.com/bdch/timeliner`.

## Credits

I was looking for a timeline plugin, and behold. reddit has gifted me [this post](https://www.reddit.com/r/ObsidianMD/comments/1wz07ws/comprehensive_historical_timeline_of_my_actions/)! Kudos goes to the OP of this post. Just want to credit him. Cheers.

## License

MIT.
