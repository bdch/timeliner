export type InsertKind = "goal" | "task" | "note";

export interface InsertRequest {
  readonly kind: InsertKind;
  readonly date: Date;
}

export interface Composer {
  compose(request: InsertRequest): Promise<void>;
}

export async function insertAt(
  composer: Composer,
  kind: InsertKind,
  date: Date,
): Promise<void> {
  if (Number.isNaN(date.getTime())) {
    throw new Error("Cannot insert at an invalid date");
  }

  await composer.compose({ kind, date: new Date(date.getTime()) });
}
