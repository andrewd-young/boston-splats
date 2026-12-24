export function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[.,]/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\s+(?:boston|roxbury|mission hill|fenway)(?: ma)?(?: \d{5})?$/, "")
    .replace(/\s+(?:#|apt |unit )\s*[a-z0-9-]+$/, "")
    .replace(/\bstreet\b/g, "st")
    .replace(/\bavenue\b/g, "ave")
    .replace(/\broad\b/g, "rd")
    .replace(/\bplace\b/g, "pl")
    .replace(/\bsquare\b/g, "sq")
    .replace(/\bcourt\b/g, "ct")
    .replace(/\bdrive\b/g, "dr")
    .replace(/\blane\b/g, "ln")
    .replace(/\bboulevard\b/g, "blvd")
    .replace(/\bmass ave\b/g, "massachusetts ave");
}

type Destination = { name: string; x: number; z: number; yaw?: number; key: string };

export function destinations(
  labels: readonly (readonly [string, number, number, ...unknown[]])[],
  records: string,
) {
  const entries: Destination[] = labels.map(([name, x, z, approach]) => {
    const key = normalize(name);
    if (!Array.isArray(approach)) return { name, x, z, key };
    const [u, v] = approach;
    return { name, x: u, z: v, yaw: Math.atan2(x - u, z - v), key };
  });
  const ranges: Destination[] = [];
  for (const row of records.trim().split("\n")) {
    const [x, z, facing, ...words] = row.split(" ");
    const name = words.join(" ");
    if (!name) continue;
    const entry = {
      name,
      x: +x,
      z: +z,
      yaw: facing === "-" ? undefined : +facing,
      key: normalize(name),
    };
    entries.push(entry);
    // Prefer individual points. A range is a shared destination, not proof
    // of a separate entrance at each intervening number.
    const match = /^(\d+)-(\d+) (.+)$/.exec(entry.key);
    if (!match) continue;
    const a = +match[1],
      b = +match[2];
    const step = (a - b) % 2 === 0 ? 2 : 1;
    if (Math.abs(a - b) > 40) continue;
    for (let n = Math.min(a, b); n <= Math.max(a, b); n += step)
      ranges.push({ ...entry, key: n + " " + match[3] });
  }
  return (text: string) => {
    const query = normalize(text);
    if (!query) return [];
    const prefix = entries.filter((e) => e.key.startsWith(query));
    const exact = prefix.find((e) => e.key === query);
    if (exact) return [exact];
    if (!prefix.length && /^\d+ /.test(query))
      return ranges.filter((e) => e.key.startsWith(query)).slice(0, 5);
    if (!/^\d/.test(query) && prefix.length < 5)
      prefix.push(
        ...entries.filter((e) => e.key.includes(" " + query) && !e.key.startsWith(query)),
      );
    return prefix.slice(
      0,
      prefix.length <= 12 && prefix.every((e) => e.key.startsWith(query + " ")) ? 12 : 5,
    );
  };
}
