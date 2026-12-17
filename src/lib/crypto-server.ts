// Server-side crypto helpers shared by several routes.

import "server-only";
import { getStats, getTicker } from "./coinbase";
import { CRYPTO, type CryptoData } from "./crypto";
import { TimedCache } from "./data-error";

const cache = new TimedCache<CryptoData>(15_000);

/** Live price and 24-hour numbers for BTC or ETH. */
export async function getCryptoData(symbol: string): Promise<CryptoData> {
  const hit = cache.get(symbol);
  if (hit) return hit;
  const { name, product } = CRYPTO[symbol];
  const [ticker, stats] = await Promise.all([getTicker(product), getStats(product)]);
  const price = Number(ticker.price);
  const open = Number(stats.open);
  const volume = Number(stats.volume);
  const data: CryptoData = {
    symbol,
    name,
    price,
    open24h: open,
    change: price - open,
    changePercent: open ? ((price - open) / open) * 100 : 0,
    high24h: Number(stats.high),
    low24h: Number(stats.low),
    volume24h: volume,
    volumeUsd: volume * price,
    time: ticker.time,
  };
  cache.set(symbol, data);
  return data;
}
