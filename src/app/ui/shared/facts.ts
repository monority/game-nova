/**
 * Le widget du panneau joueur (Step153, réduit au Step178) : un fait avec sa
 * ligne de détail. Les stocks et leurs icônes vivent désormais dans le bandeau
 * du haut ; ce fichier ne connaît plus que la comparaison avec le DOM, pour
 * qu'un rafraîchissement par tick n'écrive que ce qui a changé.
 */

/** One fact: a label, a value, and a detail line shown only when it matters. */
export interface FactRow {
  element: HTMLDivElement;
  detailElement: HTMLDivElement;
  set(
    value: string,
    valueClass?: string,
    detail?: string | null,
    detailClass?: string,
    title?: string,
  ): void;
}

export function factRow(label: string): FactRow {
  const element = document.createElement("div");
  element.className = "nova-row nova-row--between";
  const labelSpan = document.createElement("span");
  labelSpan.textContent = label;
  const valueSpan = document.createElement("span");
  element.append(labelSpan, valueSpan);

  const detailElement = document.createElement("div");
  detailElement.className = "nova-player-detail nova-muted";
  detailElement.hidden = true;

  let lastValue: string | null = null;
  let lastValueClass: string | null = null;
  let lastDetailKey: string | null = null;
  let lastTitle: string | null = null;

  return {
    element,
    detailElement,
    set(value, valueClass = "", detail = null, detailClass = "nova-muted", title) {
      if (value !== lastValue) {
        valueSpan.textContent = value;
        lastValue = value;
      }
      if (valueClass !== lastValueClass) {
        valueSpan.className = valueClass;
        lastValueClass = valueClass;
      }
      // Details are the player-facing half of a fact: absent while healthy,
      // named the moment it changes a decision (Step144).
      const detailKey = detail === null ? null : `${detailClass}\u0000${detail}`;
      if (detailKey !== lastDetailKey) {
        detailElement.textContent = detail ?? "";
        detailElement.className = [
          "nova-player-detail",
          detail === null ? "nova-muted" : detailClass,
        ].join(" ");
        lastDetailKey = detailKey;
      }
      // Step179 L6 : une ligne masquée par son bloc peut réapparaître (l'air à
      // l'âge 2) ; la visibilité se réconcilie même quand le texte n'a pas
      // changé, sinon le détail resterait caché sous une ligne redevenue visible.
      if (detailElement.hidden !== (detail === null)) {
        detailElement.hidden = detail === null;
      }
      if (title !== lastTitle) {
        element.title = title ?? "";
        lastTitle = title ?? "";
      }
    },
  };
}
