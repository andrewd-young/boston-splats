import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const root = process.argv[2] ?? "dist";
const groups = new Map<string, { files: number; bytes: number; gzip: number }>();
for (const file of readdirSync(root, { recursive: true, withFileTypes: true })) {
  if (!file.isFile()) continue;
  const data = readFileSync(join(file.parentPath, file.name));
  const kind = file.name.startsWith("addresses-") ? "search" : file.name.split(".").pop()!;
  const group = groups.get(kind) ?? { files: 0, bytes: 0, gzip: 0 };
  group.files++;
  group.bytes += data.length;
  group.gzip += ["json", "txt", "html", "css", "js", "search"].includes(kind)
    ? gzipSync(data).length
    : data.length;
  groups.set(kind, group);
}
console.table(Object.fromEntries(groups));
console.log(
  "Estimated bytes with gzip on text files",
  Array.from(groups.values()).reduce((sum, g) => sum + g.gzip, 0),
);
