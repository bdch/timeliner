import type { TimeBucket } from "./time-axis";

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

export interface TimelineSpanRow {
  readonly id: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly tooltip?: string;
  readonly start: Date;
  readonly end: Date;
  readonly kind: "range" | "point";
  readonly color?: string;
  readonly lane: number;
  readonly plannedEnd?: Date;
  readonly plannedLabel?: string;
  readonly conflict?: boolean;
  readonly conflictWith?: readonly string[];
}

export interface SpanTimelineOptions {
  readonly from: Date;
  readonly to: Date;
  readonly axis: readonly TimeBucket[];
  readonly height: number;
  readonly emptyText: string;
  readonly onAxisClick?: (date: Date) => void;
}

export interface SpanTimelineHandle {
  readonly root: HTMLElement;
  setSpans(spans: readonly TimelineSpanRow[]): void;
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

const LANE_STEP = 16;
const SPAN_WIDTH = 10;
const SPAN_LEFT = 5;
const CARD_GAP = 4;

interface CardPlacement {
  readonly element: HTMLElement;
  readonly top: number;
}

export function createSpanTimeline(
  parent: HTMLElement,
  options: SpanTimelineOptions,
): SpanTimelineHandle {
  const fromMs = options.from.getTime();
  const rangeMs = Math.max(1, options.to.getTime() - fromMs);
  const height = Math.max(0, options.height);

  const topOf = (date: Date): number =>
    clampRatio((date.getTime() - fromMs) / rangeMs) * height;

  const root = parent.createDiv({ cls: "ote-span-timeline" });
  const gutter = root.createDiv({ cls: "ote-span-gutter" });
  gutter.style.height = `${height}px`;

  if (options.onAxisClick) {
    gutter.addClass("ote-axis-clickable");
    gutter.addEventListener("click", (event) => {
      const rect = gutter.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (event.clientY - rect.top) / Math.max(1, rect.height) ));
      const date = new Date(fromMs + ratio * rangeMs);
      options.onAxisClick?.(date);
    });
  }

  for (const bucket of options.axis) {
    const label = gutter.createDiv({ cls: "ote-axis-label", text: bucket.label });
    label.style.top = `${topOf(bucket.start)}px`;
  }

  const body = root.createDiv({ cls: "ote-span-body" });
  body.style.height = `${height}px`;
  body.createDiv({ cls: "ote-span-rail" });
  const items = body.createDiv({ cls: "ote-span-items" });

  const setSpans = (spans: readonly TimelineSpanRow[]): void => {
    items.empty();

    if (spans.length === 0) {
      items.createDiv({ cls: "ote-empty ote-span-empty", text: options.emptyText });
      return;
    }

    const cards: CardPlacement[] = [];

    for (const span of spans) {
      const isPoint = span.kind === "point";
      const laneLeft = SPAN_LEFT + span.lane * LANE_STEP;
      const startTop = topOf(span.start);
      const endTop = topOf(span.end);
      const segmentTop = isPoint ? startTop - SPAN_WIDTH / 2 : startTop;
      const segmentHeight = isPoint
        ? SPAN_WIDTH
        : Math.max(SPAN_WIDTH, endTop - startTop);

      const segment = items.createDiv({ cls: "ote-span" });
      segment.addClass(isPoint ? "is-point" : "is-range");
      segment.style.top = `${segmentTop}px`;
      segment.style.height = `${segmentHeight}px`;
      segment.style.left = `${laneLeft}px`;
      segment.setAttribute("aria-label", span.title);
      segment.setAttribute("title", span.tooltip ?? span.title);

      if (span.conflict) {
        segment.addClass("is-conflict");
        const marker = items.createDiv({ cls: "ote-conflict-marker" });
        marker.style.top = `${isPoint ? startTop - 8 : startTop}px`;
        marker.style.left = `${laneLeft + SPAN_WIDTH + 2}px`;
        marker.setAttribute("aria-label", `Conflict: ${span.conflictWith?.join(", ") ?? "dependency"}`);
        marker.setAttribute("title", `Conflict: starts before ${span.conflictWith?.join(", ")}`);
      }

      if (span.color) {
        segment.style.setProperty("--ote-color", span.color);
      }

      if (span.plannedEnd) {
        const marker = items.createDiv({ cls: "ote-plan-marker" });
        marker.style.top = `${topOf(span.plannedEnd)}px`;
        marker.style.left = `${laneLeft - 3}px`;
        marker.setAttribute("aria-label", span.plannedLabel ?? "plan-ende");
        marker.setAttribute("title", span.plannedLabel ?? "plan-ende");
      }

      const card = items.createDiv({ cls: "ote-span-card" });
      const cardTop = isPoint ? startTop - 8 : startTop;
      card.style.top = `${cardTop}px`;
      card.style.left = `${laneLeft + SPAN_WIDTH + 12}px`;
      card.dataset.id = span.id;
      card.createDiv({ cls: "ote-card-title", text: span.title });

      if (span.subtitle) {
        card.createDiv({ cls: "ote-card-subtitle", text: span.subtitle });
      }

      cards.push({ element: card, top: cardTop });
    }

    placeCards(cards);
  };

  setSpans([]);

  return { root, setSpans };
}

function placeCards(cards: CardPlacement[]): void {
  // A lane only separates the narrow segments. Cards are wider than their
  // lane, so nearby cards would still overlap. Push cards down until their
  // measured boxes fit, keeping each segment at its real date.
  cards.sort((left, right) => left.top - right.top);

  let nextTop = -Infinity;

  for (const card of cards) {
    const top = Math.max(card.top, nextTop);

    if (top !== card.top) {
      card.element.style.top = `${top}px`;
    }

    nextTop = top + card.element.offsetHeight + CARD_GAP;
  }
}

function clampRatio(value: number): number {
  return Math.min(1, Math.max(0, value));
}
