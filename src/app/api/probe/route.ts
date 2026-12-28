// TEMPORARY, preview only: which estimates do our data keys give? Removed before review.
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  if (process.env.VERCEL_ENV === "production") return new Response(null, { status: 404 });
  const s = new URL(request.url).searchParams.get("s") ?? "";
  if (!/^(AMD|ORCL|ELF|CELH|NVDA)$/.test(s)) return new Response(null, { status: 400 });
  const fh = process.env.FINNHUB_API_KEY ?? "";
  const av = process.env.ALPHAVANTAGE_API_KEY ?? "";
  const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const get = async (url: string) => {
    const r = await fetch(url, { cache: "no-store" });
    const text = await r.text();
    try { return { status: r.status, body: JSON.parse(text) }; } catch { return { status: r.status }; }
  };
  const f = "https://finnhub.io/api/v1";
  const [earnings, ahead, back, annual, estimates] = await Promise.all([
    get(`${f}/stock/earnings?symbol=${s}&token=${fh}`),
    get(`${f}/calendar/earnings?symbol=${s}&from=${day(0)}&to=${day(420)}&token=${fh}`),
    get(`${f}/calendar/earnings?symbol=${s}&from=${day(-420)}&to=${day(0)}&token=${fh}`),
    get(`${f}/stock/eps-estimate?symbol=${s}&freq=annual&token=${fh}`),
    get(`https://www.alphavantage.co/query?function=EARNINGS_ESTIMATES&symbol=${s}&apikey=${av}`),
  ]);
  const list = (estimates.body?.estimates ?? []) as unknown[];
  return Response.json({ earnings, ahead, back, annual: annual.status, av: list.slice(0, 14), avNote: list.length ? list.length : Object.keys(estimates.body ?? {}) });
}
