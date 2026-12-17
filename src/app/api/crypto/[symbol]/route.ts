// GET /api/crypto/BTC → live Bitcoin (or Ethereum) price and 24-hour numbers.

import { isCrypto } from "@/lib/crypto";
import { getCryptoData } from "@/lib/crypto-server";
import { errorResponse } from "@/lib/data-error";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ symbol: string }> },
) {
  const symbol = decodeURIComponent((await params).symbol).toUpperCase();
  if (!isCrypto(symbol)) {
    return Response.json({ error: `${symbol} is not a supported coin. Try BTC or ETH.` }, { status: 404 });
  }
  try {
    return Response.json(await getCryptoData(symbol));
  } catch (err) {
    return errorResponse(err, `crypto ${symbol}`);
  }
}
