export interface FilterableItem {
  readonly path: string;
  readonly tags?: readonly string[];
  readonly type?: string;
  readonly status?: string;
  readonly color?: string;
  readonly categories?: readonly string[];
  readonly start?: Date;
  readonly end?: Date;
}

export type Predicate<T> = (item: T) => boolean;

export type ItemFilter<T extends FilterableItem> = Predicate<T>;

export function allOf<T>(...filters: readonly Predicate<T>[]): Predicate<T> {
  return (item) => filters.every((filter) => filter(item));
}

export function byTags<T extends FilterableItem>(
  tags: readonly string[],
): ItemFilter<T> {
  const wanted = tags.map(normalizeTag);

  if (wanted.length === 0) {
    return () => true;
  }

  return (item) => {
    const present = new Set((item.tags ?? []).map(normalizeTag));
    return wanted.every((tag) => present.has(tag));
  };
}

export function byFolder<T extends FilterableItem>(folder: string): ItemFilter<T> {
  const prefix = normalizePath(folder).replace(/^\/+|\/+$/g, "");

  if (!prefix) {
    return () => true;
  }

  return (item) => {
    const path = normalizePath(item.path).replace(/^\/+/, "");
    return path === prefix || path.startsWith(`${prefix}/`);
  };
}

export function byWindow<T extends FilterableItem>(
  from: Date,
  to: Date,
): ItemFilter<T> {
  const startMs = Math.min(from.getTime(), to.getTime());
  const endMs = Math.max(from.getTime(), to.getTime());

  return (item) => {
    if (!item.start) {
      return false;
    }

    const itemStart = item.start.getTime();
    const itemEnd = item.end?.getTime() ?? itemStart;
    return itemEnd >= startMs && itemStart <= endMs;
  };
}

export function byType<T extends FilterableItem>(
  types: readonly string[],
): ItemFilter<T> {
  const wanted = types.map(normalizeValue);

  if (wanted.length === 0) {
    return () => true;
  }

  return (item) => item.type !== undefined && wanted.includes(normalizeValue(item.type));
}

export function byStatus<T extends FilterableItem>(
  statuses: readonly string[],
): ItemFilter<T> {
  const wanted = statuses.map(normalizeValue);

  if (wanted.length === 0) {
    return () => true;
  }

  return (item) =>
    item.status !== undefined && wanted.includes(normalizeValue(item.status));
}

export function byColor<T extends FilterableItem>(
  colors: readonly string[],
): ItemFilter<T> {
  const wanted = colors.map(normalizeValue);

  if (wanted.length === 0) {
    return () => true;
  }

  return (item) =>
    item.color !== undefined && wanted.includes(normalizeValue(item.color));
}

export function byCategory<T extends FilterableItem>(
  categories: readonly string[],
): ItemFilter<T> {
  const wanted = categories.map(normalizeValue);

  if (wanted.length === 0) {
    return () => true;
  }

  return (item) => {
    const present = (item.categories ?? []).map(normalizeValue);
    return wanted.some((category) => present.includes(category));
  };
}

export function queryItems<T extends FilterableItem>(
  items: readonly T[],
  ...filters: readonly ItemFilter<T>[]
): T[] {
  return items.filter(allOf(...filters));
}

function normalizeTag(tag: string): string {
  return normalizeValue(tag).replace(/^#/, "");
}

function normalizePath(path: string): string {
  return normalizeValue(path).replace(/\\/g, "/");
}

function normalizeValue(value: string): string {
  return value.trim().toLowerCase();
}
