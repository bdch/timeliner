import { renderIcon } from "./icons.ts";
import { UI_TEXT } from "./strings.ts";
import type { TimeBucket } from "./time-axis";

export interface TimeRange {
  readonly start: Date;
  readonly end: Date;
}

export interface CardContent {
  readonly title: string;
  readonly eyebrow?: string;
  readonly icon?: string;
  readonly excerpt?: string;
  readonly meta?: string;
  readonly accent?: string;
}

export interface TimelineGroupHeader {
  readonly id: string;
  readonly label: string;
  readonly meta?: string;
}

export interface TimelineRow extends CardContent {
  readonly id: string;
  readonly timeLabel: string;
  readonly kind?: "dot" | "segment";
  readonly color?: string;
  readonly lane?: number;
}

export interface TimelineGroup {
  readonly month?: TimelineGroupHeader;
  readonly day?: TimelineGroupHeader;
  readonly rows: readonly TimelineRow[];
}

export interface TimelineOptions {
  readonly emptyText: string;
}

export interface TimelineHandle {
  readonly root: HTMLElement;
  setGroups(groups: readonly TimelineGroup[]): void;
}

export interface TimelineSpanRow extends CardContent {
  readonly id: string;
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

  const setGroups = (groups: readonly TimelineGroup[]): void => {
    rowsEl.empty();

    const rowCount = groups.reduce(
      (count, group) => count + group.rows.length,
      0,
    );

    if (rowCount === 0) {
      rowsEl.createDiv({ cls: "ote-empty", text: options.emptyText });
      return;
    }

    for (const group of groups) {
      if (group.month) {
        renderGroupHeader(rowsEl, "month", group.month);
      }

      if (group.day) {
        renderGroupHeader(rowsEl, "day", group.day);
      }

      for (const row of group.rows) {
        renderTimelineRow(rowsEl, row);
      }
    }
  };

  setGroups([]);

  return { root, setGroups };
}

function renderTimelineRow(parent: HTMLElement, row: TimelineRow): void {
  const rowEl = parent.createDiv({ cls: "ote-row" });
  rowEl.dataset.id = row.id;

  rowEl.createDiv({ cls: "ote-row-time", text: row.timeLabel });

  const marker = rowEl.createDiv({ cls: "ote-row-marker" });
  marker.addClass(row.kind === "segment" ? "is-segment" : "is-dot");
  marker.style.setProperty("--ote-lane", String(row.lane ?? 0));

  if (row.color) {
    marker.style.setProperty("--ote-color", row.color);
  }

  if (row.icon && row.kind !== "segment") {
    marker.addClass("has-icon");
    const anchor = marker.createDiv({ cls: "ote-row-anchor" });
    renderIcon(anchor, row.icon);
  }

  const card = rowEl.createDiv({ cls: "ote-card" });
  renderCardContent(card, row);
}

const LANE_STEP = 16;
const SPAN_WIDTH = 10;
export const ANCHOR_SIZE = 22;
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
      const hasAnchor = isPoint && Boolean(span.icon);
      const anchorSize = hasAnchor ? ANCHOR_SIZE : SPAN_WIDTH;
      const laneLeft = SPAN_LEFT + span.lane * LANE_STEP;
      const segmentLeft = hasAnchor
        ? laneLeft - (ANCHOR_SIZE - SPAN_WIDTH) / 2
        : laneLeft;
      const startTop = topOf(span.start);
      const endTop = topOf(span.end);
      const segmentTop = isPoint ? startTop - anchorSize / 2 : startTop;
      const segmentHeight = isPoint
        ? anchorSize
        : Math.max(SPAN_WIDTH, endTop - startTop);

      const segment = items.createDiv({ cls: "ote-span" });
      segment.addClass(isPoint ? "is-point" : "is-range");
      segment.style.top = `${segmentTop}px`;
      segment.style.height = `${segmentHeight}px`;
      segment.style.left = `${segmentLeft}px`;
      segment.dataset.lane = String(span.lane);
      segment.setAttribute("aria-label", span.title);
      segment.setAttribute("title", span.tooltip ?? span.title);

      if (hasAnchor && span.icon) {
        segment.addClass("has-anchor");
        renderIcon(segment, span.icon);
      }

      if (span.conflict) {
        segment.addClass("is-conflict");
        const marker = items.createDiv({ cls: "ote-conflict-marker" });
        marker.style.top = `${isPoint ? startTop - 8 : startTop}px`;
        marker.style.left = `${segmentLeft + anchorSize + 2}px`;
        marker.setAttribute(
          "aria-label",
          UI_TEXT.conflicts.marker(
            span.conflictWith?.join(", ") ?? "dependency",
          ),
        );
        marker.setAttribute(
          "title",
          UI_TEXT.conflicts.startsBefore(
            span.conflictWith?.join(", ") ?? "dependency",
          ),
        );
      }

      if (span.color) {
        segment.style.setProperty("--ote-color", span.color);
      }

      if (span.plannedEnd) {
        const marker = items.createDiv({ cls: "ote-plan-marker" });
        marker.style.top = `${topOf(span.plannedEnd)}px`;
        marker.style.left = `${segmentLeft - 3}px`;
        marker.setAttribute("aria-label", span.plannedLabel ?? UI_TEXT.goals.plannedEnd);
        marker.setAttribute("title", span.plannedLabel ?? UI_TEXT.goals.plannedEnd);
      }

      const card = items.createDiv({ cls: "ote-span-card" });
      const cardTop = isPoint ? startTop - 8 : startTop;
      card.style.top = `${cardTop}px`;
      card.style.left = `${segmentLeft + anchorSize + 12}px`;
      card.dataset.id = span.id;
      renderCardContent(card, span);

      cards.push({ element: card, top: cardTop });
    }

    placeCards(cards);
  };

  setSpans([]);

  return { root, setSpans };
}

function renderGroupHeader(
  parent: HTMLElement,
  level: "month" | "day",
  header: TimelineGroupHeader,
): void {
  const group = parent.createDiv({ cls: `ote-group ote-group-${level}` });
  group.dataset.id = header.id;
  group.createSpan({ cls: "ote-group-label", text: header.label });

  if (header.meta) {
    group.createSpan({ cls: "ote-group-meta", text: header.meta });
  }
}

function renderCardContent(card: HTMLElement, content: CardContent): void {
  if (content.accent) {
    card.style.setProperty("--ote-accent", content.accent);
  }

  if (content.eyebrow || content.icon) {
    const eyebrow = card.createDiv({ cls: "ote-card-eyebrow" });

    if (content.icon) {
      const icon = eyebrow.createSpan({ cls: "ote-card-icon" });
      renderIcon(icon, content.icon);
    }

    if (content.eyebrow) {
      eyebrow.createSpan({ cls: "ote-card-eyebrow-text", text: content.eyebrow });
    }
  }

  card.createDiv({ cls: "ote-card-title", text: content.title });

  const meta = content.meta;
  if (meta) {
    card.createDiv({ cls: "ote-card-meta", text: meta });
  }

  if (content.excerpt) {
    card.createDiv({ cls: "ote-card-excerpt", text: content.excerpt });
  }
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
