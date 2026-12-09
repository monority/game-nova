import { boot } from "./boot.js";
import { missingRootLine } from "./ui/copy/session.js";

export { boot };

/** Thin browser entry: DOM lookup + composition root only. */
const root = document.querySelector<HTMLElement>("#app");
if (!root) throw new Error(missingRootLine());
// Step167 (propriétaire, 2026-12-08) : le jeu DÉMARRE sur le village vide — le
// joueur pose son Centre, cinq colons et le kit de départ. C'est le départ
// livré depuis que la carte de base a été refaite ; les deux autres ouvertures
// restent joignables par le menu (`?empty=1` garde son sens de test).
const params = new URLSearchParams(window.location.search);
const opening = params.get("empty") === "1" ? "empty" : params.get("d2") === "1" ? "d2" : "village";
boot(root, { opening });
