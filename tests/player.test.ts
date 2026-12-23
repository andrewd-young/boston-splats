import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { destinations } from "../src/viewer/search.ts";
import { records } from "../src/neighborhoods/records.ts";
import { profile } from "../src/neighborhoods/profile.ts";

test("local search respects street numbers, suffixes, city and neighborhood labels", () => {
  const data = readFileSync("data/addresses.txt", "utf8");
  const find = destinations(profile.labels, data);
  assert.equal(find(" 150 NEWBURY St., Boston, MA 02116 ")[0].name, "150 Newbury Street");
  assert.equal(find("23 hillside st")[0].name, "23 Hillside Street");
  assert.equal(find("4 bucknam")[0].name, "4 Bucknam Street");
  assert.equal(find("71 pontiac")[0].name, "71 Pontiac Street");
  assert.equal(find("Copley Sq")[0].name, "Copley Square");
  assert.equal(find("Massachusetts Ave").length > 0, true);
  assert.deepEqual(find("999999 Newbury St"), []);
  assert.deepEqual(find(" "), []);
  for (const line of data.trim().split("\n")) {
    const [x, z] = line.split(" ");
    assert.ok(profile.walkable!(+x, +z), line);
  }
});
test("map layers join in input order and reject unavailable data", async () => {
  const url = "data:text/plain,";
  assert.deepEqual(await records({ lots: [url + "a", url + "b"], blocks: [url + "c"] }), {
    lots: "a\nb",
    blocks: "c",
  });
  await assert.rejects(records({ lots: ["data:invalid"] }));
});

test("number ranges match the right side of the street and yield to individual points", () => {
  const find = destinations(
    [],
    "1 2 - 2-8 Sample Street\n3 4 0 6 Sample Street\n5 6 - 13-9 Return Road",
  );
  assert.equal(find("4 sample")[0].name, "2-8 Sample Street");
  assert.equal(find("6 Sample St Apt 3, Boston MA")[0].x, 3);
  assert.equal(find("11 Return Rd")[0].x, 5);
  assert.deepEqual(find("3 sample"), []);
});
