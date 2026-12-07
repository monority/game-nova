import type { Alert } from "@/application/queries/analysis.js";

/**
 * The two blocks both panels show at the top (Step163): the alert list and the
 * durable first-move note. They were written twice — once in `statsPanel.ts`,
 * once in `playerPanel.ts` — with the same signature memo, so the healthy case
 * (nothing changed) skipped the DOM in both. One implementation now, so the
 * two screens cannot drift.
 */

export function createAlertsBlock(element: HTMLElement): {
  setAlerts(alerts: Alert[]): void;
} {
  // Alerts come FIRST (D7): a warning below the fold is not a warning.
  const section = document.createElement("div");
  section.dataset.section = "alerts";
  section.className = "nova-alerts";
  section.hidden = true;
  element.appendChild(section);

  let lastSignature = "";
  return {
    setAlerts(alerts: Alert[]): void {
      // full-message signature: visual lines must track changing numbers;
      // identical content skips the rewrite entirely (common healthy case)
      const signature = alerts.map((alert) => `${alert.severity}:${alert.message}`).join("\n");
      if (signature === lastSignature) return;
      lastSignature = signature;
      section.replaceChildren();
      for (const alert of alerts) {
        const line = document.createElement("div");
        line.textContent = alert.message;
        line.className = alert.severity === "warning" ? "nova-alert--warning" : "nova-alert--info";
        section.appendChild(line);
      }
      section.hidden = alerts.length === 0;
    },
  };
}

export function createHintBlock(element: HTMLElement): {
  setStartHint(text: string | null): void;
} {
  // The empty opening has no colony to read, so its first move is named here,
  // not only on the transient status line: the line is replaced by the first
  // placement, and the note must survive until a colonist exists.
  const hint = document.createElement("div");
  hint.className = "nova-note";
  hint.hidden = true;
  element.appendChild(hint);

  let last: string | null = null;
  return {
    setStartHint(text: string | null): void {
      if (text === last) return;
      last = text;
      hint.textContent = text ?? "";
      hint.hidden = text === null;
    },
  };
}
