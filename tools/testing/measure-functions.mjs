#!/usr/bin/env node
/**
 * Function length, measured on the AST (read-only, no file under `src/` moves).
 *
 * `tests/structure.test.ts` reads text and therefore only sees top-level
 * `function` declarations: arrow functions and methods escape it. This bench
 * uses the TypeScript parser so the count is complete, and prints every
 * function at or above the ceiling, with the physical line span it occupies.
 *
 * Usage : node tools/testing/measure-functions.mjs [--min N] [--all]
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

const CEILING = 60;

function walk(directory, into = []) {
  for (const entry of readdirSync(directory).sort()) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) walk(path, into);
    else if (path.endsWith(".ts")) into.push(path);
  }
  return into;
}

function nameOf(node) {
  if (node.name && ts.isIdentifier(node.name)) return node.name.text;
  const parent = node.parent;
  if (parent && ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) {
    return parent.name.text;
  }
  if (parent && (ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent))) {
    return parent.name?.getText().replace(/["']/g, "") ?? "<method>";
  }
  return "<anonymous>";
}

function kindOf(node) {
  if (ts.isFunctionDeclaration(node)) return "function";
  if (ts.isArrowFunction(node)) return "arrow";
  if (ts.isFunctionExpression(node)) return "function-expression";
  return "method";
}

const min = Number(process.argv[process.argv.indexOf("--min") + 1]) || CEILING;
const rows = [];

for (const path of walk("src")) {
  const text = readFileSync(path, "utf8");
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const visit = (node) => {
    const isFunction =
      ts.isFunctionDeclaration(node) ||
      ts.isArrowFunction(node) ||
      ts.isFunctionExpression(node) ||
      ts.isMethodDeclaration(node) ||
      ts.isGetAccessor(node) ||
      ts.isSetAccessor(node) ||
      ts.isConstructorDeclaration(node);
    if (isFunction) {
      const start = file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
      const end = file.getLineAndCharacterOfPosition(node.getEnd()).line + 1;
      rows.push({ path, name: nameOf(node), kind: kindOf(node), lines: end - start + 1, start });
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
}

rows.sort((a, b) => b.lines - a.lines);
const over = rows.filter((row) => row.lines >= min);

console.log(`${String(rows.length)} functions measured in src/, ceiling ${String(CEILING)} lines`);
console.log(`${String(over.length)} at or above ${String(min)} lines\n`);
for (const row of over) {
  console.log(`${String(row.lines).padStart(3)}  ${row.kind.padEnd(18)} ${row.path}:${String(row.start)}  ${row.name}`);
}
