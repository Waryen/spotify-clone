/** Draws the C4 diagram of the application from its code: `npm run c4`. */
import { readFileSync, writeFileSync } from "node:fs";

import { readCode } from "./code.ts";
import { createDiagrams } from "./diagrams.ts";
import { placeDiagram } from "./layout.ts";

const TEMPLATE = "scripts/c4/template.html";
const OUTPUT = "docs/c4-diagram.html";

const diagrams = await Promise.all(createDiagrams(readCode()).map(placeDiagram));
// A `<` could close the script that holds the data.
const data = JSON.stringify(diagrams).replaceAll("<", "\\u003c");
writeFileSync(
  OUTPUT,
  readFileSync(TEMPLATE, "utf8").replace("__DIAGRAMS__", () => data)
);
console.log(`${OUTPUT}: ${diagrams.length} diagrams`);
