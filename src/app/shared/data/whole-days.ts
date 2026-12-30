const DAY_MS = 86_400_000;

/** The moment at which a day (`yyyy-MM-dd`) starts where the user is. */
const startOf = (day: string) => new Date(`${day}T00:00:00`).getTime();

/** What an API needs to read whole days of the user: from the start of `from` to the end of `to`. An open side stays null. */
export function wholeDays(
  from: string | null | undefined,
  to: string | null | undefined,
): { from: string | null; to: string | null } {
  return {
    from: from ? new Date(startOf(from)).toISOString() : null,
    to: to ? new Date(startOf(to) + DAY_MS).toISOString() : null,
  };
}
