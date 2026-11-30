export interface TimeRange {
  readonly start: Date;
  readonly end: Date;
}

export interface TimelineRow {
  readonly id: string;
  readonly timeLabel: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly kind?: "dot" | "segment";
  readonly color?: string;
  readonly lane?: number;
}

export interface TimelineOptions {
  readonly emptyText: string;
}

export interface TimelineHandle {
  readonly root: HTMLElement;
  setRows(rows: readonly TimelineRow[]): void;
}

export function assignLanes(items: readonly TimeRange[]): number[] {
  const order = items
    .map((item, index) => ({
      index,
      start: item.start.getTime(),
      end: item.end.getTime(),
    }))
    .sort((left, right) => left.start - right.start || left.index - right.index);

  const laneEnds: number[] = [];
  const lanes = new Array<number>(items.length).fill(0);

  for (const item of order) {
    let lane = laneEnds.findIndex((end) => end <= item.start);

    if (lane === -1) {
      lane = laneEnds.length;
    }

    laneEnds[lane] = item.end;
    lanes[item.index] = lane;
  }

  return lanes;
}

export function createTimeline(
  parent: HTMLElement,
  options: TimelineOptions,
): TimelineHandle {
  const root = parent.createDiv({ cls: "ote-timeline" });
  const rowsEl = root.createDiv({ cls: "ote-rows" });
  rowsEl.setAttribute("role", "list");

  const setRows = (rows: readonly TimelineRow[]): void => {
    rowsEl.empty();

    if (rows.length === 0) {
      rowsEl.createDiv({ cls: "ote-empty", text: options.emptyText });
      return;
    }

    for (const row of rows) {
      const rowEl = rowsEl.createDiv({ cls: "ote-row" });
      rowEl.setAttribute("role", "listitem");
      rowEl.dataset.id = row.id;

      rowEl.createDiv({ cls: "ote-row-time", text: row.timeLabel });

      const marker = rowEl.createDiv({ cls: "ote-row-marker" });
      marker.addClass(row.kind === "segment" ? "is-segment" : "is-dot");
      marker.style.setProperty("--ote-lane", String(row.lane ?? 0));

      if (row.color) {
        marker.style.setProperty("--ote-color", row.color);
      }

      const card = rowEl.createDiv({ cls: "ote-card" });
      card.createDiv({ cls: "ote-card-title", text: row.title });

      if (row.subtitle) {
        card.createDiv({ cls: "ote-card-subtitle", text: row.subtitle });
      }
    }
  };

  setRows([]);

  return { root, setRows };
}
