// GET /api/mkt/movers → today's biggest gainers and losers.

import { errorResponse } from "@/lib/data-error";
import { getMovers } from "@/lib/mkt-server";

export async function GET() {
  try {
    return Response.json(await getMovers());
  } catch (err) {
    return errorResponse(err, "MKT movers");
  }
}
