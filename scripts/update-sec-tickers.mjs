// Refreshes src/data/sec-tickers.json (ticker → SEC company number).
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
for (const { ticker, cik_str } of Object.values(data)) {
  const t = ticker.toUpperCase();
  if (!(t in map)) map[t] = cik_str;
}
writeFileSync(new URL("../src/data/sec-tickers.json", import.meta.url), JSON.stringify(map));
console.log(`Saved ${Object.keys(map).length} tickers.`);
