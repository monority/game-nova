/**
 * Session-level words (Step163): the empty opening's first-move note, a halted
 * simulation, and the missing-root error. The behaviour stays in `main.ts`,
 * `boot.ts` and `session.ts`; only the sentences live here.
 */

export function emptyOpeningHint(): string {
  return "Empty colony — start: 2 residences, 1 farm, 1 well (each workplace needs a road cell and a worker).";
}

export function haltedLine(message: string): string {
  return `Simulation halted: ${message}`;
}

export function missingRootLine(): string {
  return "NOVA: #app root element not found";
}
