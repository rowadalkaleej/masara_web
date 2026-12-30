/** Keeps a lookup's address well under the length a server accepts. */
const IDS_PER_REQUEST = 100;

/** Parts these ids into those that one request each asks for. */
export function idBatches(ids: readonly string[]): string[][] {
  return Array.from({ length: Math.ceil(ids.length / IDS_PER_REQUEST) }, (_, i) =>
    ids.slice(i * IDS_PER_REQUEST, (i + 1) * IDS_PER_REQUEST),
  );
}
