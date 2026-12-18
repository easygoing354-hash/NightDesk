// GET /api/mkt/sector/XLK → today's move of a sector's biggest companies.

import { errorResponse } from "@/lib/data-error";
import { byChange, findSector } from "@/lib/mkt";
import { quotesFor } from "@/lib/mkt-server";

export async function GET(_request: Request, { params }: { params: Promise<{ etf: string }> }) {
  const sector = findSector(decodeURIComponent((await params).etf));
  if (!sector) return Response.json({ error: "Unknown sector." }, { status: 404 });
  try {
    return Response.json({ etf: sector.etf, name: sector.name, names: byChange(await quotesFor(sector.names)) });
  } catch (err) {
    return errorResponse(err, "MKT sector");
  }
}
