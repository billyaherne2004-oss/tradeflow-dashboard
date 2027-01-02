import { access, copyFile, mkdir, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputDirectory = resolve(projectRoot, "dist");
const publishFiles = [
  ["index.html", "index.html"],
  ["js/tradeflow-cloud.js", "js/tradeflow-cloud.js"],
  ["_headers", "_headers"]
];

await rm(outputDirectory, { recursive: true, force: true });
await mkdir(resolve(outputDirectory, "js"), { recursive: true });

for (const [source, destination] of publishFiles) {
  const sourcePath = resolve(projectRoot, source);
  const destinationPath = resolve(outputDirectory, destination);
  await access(sourcePath);
  await mkdir(dirname(destinationPath), { recursive: true });
  await copyFile(sourcePath, destinationPath);
}

console.log("Tradeflow static deployment bundle created in dist/.");
console.log("- index.html");
console.log("- js/tradeflow-cloud.js");
console.log("- _headers");
