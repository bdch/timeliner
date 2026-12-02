export type Zoom = "day" | "week" | "month" | "year";

export const ZOOM_LEVELS: readonly Zoom[] = ["day", "week", "month", "year"];

export interface TimeBucket {
  readonly start: Date;
  readonly end: Date;
  readonly label: string;
}

export function startOf(date: Date, zoom: Zoom): Date {
  const result = new Date(date.getTime());
  result.setHours(0, 0, 0, 0);

  if (zoom === "week") {
    const mondayOffset = (result.getDay() + 6) % 7;
    result.setDate(result.getDate() - mondayOffset);
  } else if (zoom === "month") {
    result.setDate(1);
  } else if (zoom === "year") {
    result.setMonth(0, 1);
  }

  return result;
}

export function addZoom(date: Date, zoom: Zoom, amount = 1): Date {
  const result = startOf(date, zoom);

  if (zoom === "day") {
    result.setDate(result.getDate() + amount);
  } else if (zoom === "week") {
    result.setDate(result.getDate() + amount * 7);
  } else if (zoom === "month") {
    result.setMonth(result.getMonth() + amount);
  } else {
    result.setFullYear(result.getFullYear() + amount);
  }

  return result;
}

export function generateBuckets(
  from: Date,
  to: Date,
  zoom: Zoom,
  limit = 500,
  locale = DEFAULT_LOCALE,
): TimeBucket[] {
  if (limit <= 0 || Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    return [];
  }

  const endMs = Math.max(from.getTime(), to.getTime());
  const buckets: TimeBucket[] = [];
  let cursor = startOf(from, zoom);

  while (cursor.getTime() <= endMs && buckets.length < limit) {
    const next = addZoom(cursor, zoom, 1);
    buckets.push({
      start: new Date(cursor.getTime()),
      end: new Date(next.getTime() - 1),
      label: formatBucketLabel(cursor, zoom, locale),
    });
    cursor = next;
  }

  return buckets;
}

const DEFAULT_LOCALE = "en-US";

export function formatDate(
  date: Date,
  options: Intl.DateTimeFormatOptions,
  locale = DEFAULT_LOCALE,
): string {
  return new Intl.DateTimeFormat(locale, options).format(date);
}

export function formatBucketLabel(date: Date, zoom: Zoom, locale = DEFAULT_LOCALE): string {
  const options: Intl.DateTimeFormatOptions =
    zoom === "year"
      ? { year: "numeric" }
      : zoom === "month"
        ? { month: "short", year: "numeric" }
        : { day: "2-digit", month: "2-digit" };

  return formatDate(date, options, locale);
}

export function zoomLabel(zoom: Zoom): string {
  return zoom.charAt(0).toUpperCase() + zoom.slice(1);
}
