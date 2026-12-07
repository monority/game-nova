/**
 * Player-facing wording for a refused command. The table moved to
 * `ui/copy/refusals.ts` (Step163); this module keeps the app-level import path
 * stable for the handlers, the input layer and the coverage test.
 */
export { hasRefusalLine, refusalLine } from "./ui/copy/refusals.js";
