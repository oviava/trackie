import * as DateTime from "effect/DateTime";

// Two writes within the same millisecond must still produce distinct revisions.
export function revision(time: number, previous?: string) {
  const minimum = previous ? DateTime.toEpochMillis(DateTime.makeUnsafe(previous)) + 1 : 0;
  return DateTime.formatIso(DateTime.makeUnsafe(Math.max(time, minimum)));
}
