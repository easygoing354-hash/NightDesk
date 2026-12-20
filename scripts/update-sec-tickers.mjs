// Refreshes two files from SEC's company list:
//   src/data/sec-tickers.json  (ticker → SEC company number, for FA, CH and others)
//   src/data/search-index.json (ticker and company name, for command-bar search)
// SEC asks for a name and email: node scripts/update-sec-tickers.mjs "NightDesk you@example.com"

import { writeFileSync } from "node:fs";

const userAgent = process.argv[2];
if (!userAgent) {
  console.error('Usage: node scripts/update-sec-tickers.mjs "NightDesk you@example.com"');
  process.exit(1);
}

const res = await fetch("https://www.sec.gov/files/company_tickers.json", {
  headers: { "User-Agent": userAgent },
});
if (!res.ok) throw new Error(`SEC answered ${res.status}`);
const data = await res.json();

const map = {};
// [ticker, name] pairs in SEC's order (largest companies first), one per ticker.
const index = [];
for (const { ticker, cik_str, title } of Object.values(data)) {
  const t = ticker.toUpperCase();
  if (t in map) continue;
  map[t] = cik_str;
  index.push([t, String(title ?? "").toUpperCase().trim()]);
}
writeFileSync(new URL("../src/data/sec-tickers.json", import.meta.url), JSON.stringify(map));
writeFileSync(new URL("../src/data/search-index.json", import.meta.url), JSON.stringify(index));
console.log(`Saved ${Object.keys(map).length} tickers and their names.`);
