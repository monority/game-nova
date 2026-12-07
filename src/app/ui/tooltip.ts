/**
 * The hover tooltip (Step163, out of `ui.ts`): positioned at the pointer,
 * hidden unless a cell has something to say. A plain div — no focus, no
 * announcement, because it repeats what the pointer already points at.
 */

export function createTooltip(root: HTMLElement): (
  text: string | null,
  clientX?: number,
  clientY?: number,
) => void {
  const tooltip = document.createElement("div");
  tooltip.className = "nova-tooltip";
  tooltip.hidden = true;
  root.appendChild(tooltip);

  return (text, clientX, clientY): void => {
    if (!text || clientX === undefined || clientY === undefined) {
      tooltip.hidden = true;
      return;
    }
    tooltip.textContent = text;
    tooltip.style.left = `${clientX + 14}px`;
    tooltip.style.top = `${clientY + 14}px`;
    tooltip.hidden = false;
  };
}
