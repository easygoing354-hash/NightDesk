// GET /api/mkt → today's move of the indices (through the ETFs that track
// them), the VIX, the big ETFs and the 11 sectors.

import { errorResponse } from "@/lib/data-error";
import { INDEX_ETFS, SECTORS } from "@/lib/mkt";
import { getVix, quotesFor, vixTried } from "@/lib/mkt-server";

export async function GET() {
  try {
    const sectorList = SECTORS.map((s) => ({ symbol: s.etf, name: s.name }));
    const [indices, sectors, vix] = await Promise.all([
      quotesFor(INDEX_ETFS),
      quotesFor(sectorList),
      // The VIX is an extra: MKT still shows if it fails.
      getVix().catch(() => null),
    ]);
    return Response.json({ indices, sectors, vix, vixTried });
  } catch (err) {
    return errorResponse(err, "MKT");
  }
}
