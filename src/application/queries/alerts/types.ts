/**
 * Alert vocabulary (Step098 split): the stream communicates states, never
 * instructions (design rule §7), and every alert is either `info` or
 * `warning` — the cockpit verdict reads that distinction.
 */
export type AlertSeverity = "info" | "warning";

export interface Alert {
  severity: AlertSeverity;
  message: string;
}

/** Rule shape: a rule that has nothing to say returns null, not a placeholder. */
export function isAlert(value: Alert | null): value is Alert {
  return value !== null;
}
