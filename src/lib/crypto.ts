// Bitcoin and Ethereum: the only crypto NightDesk looks up.
// Shared by the server and the browser.

export const CRYPTO: Record<string, { name: string; product: string }> = {
  BTC: { name: "Bitcoin", product: "BTC-USD" },
  ETH: { name: "Ethereum", product: "ETH-USD" },
};

export function isCrypto(symbol: string | null | undefined): boolean {
  return !!symbol && symbol in CRYPTO;
}

/** The crypto DES card, from /api/crypto/[symbol]. */
export interface CryptoData {
  symbol: string;
  name: string;
  price: number;
  /** Price 24 hours ago. */
  open24h: number;
  change: number;
  changePercent: number;
  high24h: number;
  low24h: number;
  /** 24-hour trading volume in coins, and roughly in US dollars. */
  volume24h: number;
  volumeUsd: number;
  /** ISO time of the last trade. */
  time: string;
}
