// GET /api/mkt → today's move of the indices (through the ETFs that track
// them), the big ETFs and the 11 sectors.

import { errorResponse } from "@/lib/data-error";
import { INDEX_ETFS, SECTORS } from "@/lib/mkt";
import { quotesFor } from "@/lib/mkt-server";

export async function GET() {
  try {
    const sectorList = SECTORS.map((s) => ({ symbol: s.etf, name: s.name }));
    const [indices, sectors] = await Promise.all([quotesFor(INDEX_ETFS), quotesFor(sectorList)]);
    return Response.json({ indices, sectors });
  } catch (err) {
    return errorResponse(err, "MKT");
  }
}
