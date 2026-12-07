/**
 * What the screen reader hears (Step163). The live regions fire on outcomes
 * only — the visible status line and alerts are read, these are the two
 * announcements that have no visible twin of their own.
 */

export function alertsAnnouncement(messages: string[]): string {
  return `Alertes : ${messages.join(" · ")}`;
}

export function alertsClearedAnnouncement(): string {
  return "Alertes levées";
}
