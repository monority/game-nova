import { boot } from "./boot.js";
import { missingRootLine } from "./ui/copy/session.js";

export { boot };

/** Thin browser entry: DOM lookup + composition root only. */
const root = document.querySelector<HTMLElement>("#app");
if (!root) throw new Error(missingRootLine());
// ?empty=1 starts from the Colony Center alone (opening test); the shipped
// opening stays the default.
const params = new URLSearchParams(window.location.search);
boot(root, { opening: params.get("empty") === "1" ? "empty" : "d2" });
