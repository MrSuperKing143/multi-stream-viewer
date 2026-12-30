export interface RowBox {
  top: number;
  height: number;
}

/**
 * Where a dragged row is shown, and which index it would get if it were dropped there.
 * The row never leaves the list. It takes another row's place once it covers half of it.
 */
export function dragRow(
  rows: RowBox[],
  from: number,
  distance: number,
): { offset: number; to: number } {
  const row = rows[from];
  const first = rows[0];
  const last = rows.at(-1);
  if (!row || !first || !last) return { offset: 0, to: from };

  const highest = first.top - row.top;
  const lowest = last.top + last.height - row.height - row.top;
  const offset = Math.min(Math.max(distance, highest), lowest);
  const top = row.top + offset;
  const bottom = top + row.height;

  let to = from;
  rows.forEach((other, index) => {
    const middle = other.top + other.height / 2;
    if (index < from && top < middle) to = Math.min(to, index);
    if (index > from && bottom > middle) to = index;
  });
  return { offset, to };
}

/** How far another row moves aside for the dragged one. */
export function makeRoom(index: number, from: number, to: number, height: number): number {
  if (index > from && index <= to) return -height;
  if (index < from && index >= to) return height;
  return 0;
}
