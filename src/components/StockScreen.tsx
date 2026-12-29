"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { STOCK_RANGES, type ChartData, type ChartRange } from "@/lib/chart";
import { formatBig, formatNumber, formatPrice, formatSigned, shortExchange, type DesData } from "@/lib/des";
import { shortMoney, type EpsResult, type IncomeFlow, type InsiderTrade, type StockPageData } from "@/lib/stock";
import { ChartCard, niceStep } from "./FundChart";
import { PriceChart, RANGE_LABEL } from "./PriceChart";
import { directionClass } from "./ScreenParts";
import { StockHeader } from "./StockHeader";
import styles from "./Terminal.module.css";
import { useApi } from "./useApi";

// Chart colours, checked for colour-blind safety on the dark background.
const GREEN = "#20a95d";
const BLUE = "#3299b8";
const AMBER = "#cf7f26";
const PINK = "#e8478f";

const BUTTON_LABEL: Partial<Record<ChartRange, string>> = { "1M": "1MO", "3M": "3MO", "6M": "6MO" };

/** DES: the stock page. Key stats, price chart, EPS results, income flow, insider trades. */
export function StockScreen({ ticker, onOpen }: { ticker: string; onOpen: (command: string) => void }) {
  const des = useApi<DesData>(`/api/des/${encodeURIComponent(ticker)}`, 60_000);
  const page = useApi<StockPageData>(`/api/stock/${encodeURIComponent(ticker)}`);
  const extra = page.status === "ready" ? page.data : null;

  // A ticker that doesn't exist gets one clear message instead of empty cards.
  if (des.status === "error" && des.message.startsWith("No stock found")) {
    return <NotFound ticker={ticker} onOpen={onOpen} />;
  }

  return (
    <div className={`${styles.screen} ${styles.stockScreen}`}>
      <StockHeader ticker={ticker} fn="DES" onOpen={onOpen} />

      {des.status === "error" ? (
        <p className={styles.down}>{des.message}</p>
      ) : (
        <div className={styles.stockTop}>
          <KeyStats des={des.status === "ready" ? des.data : null} />
          <PriceCard ticker={ticker} />
        </div>
      )}

      <div className={styles.chartGrid}>
        <ChartCard
          title="Historical EPS results"
          help="Earnings per share each quarter (profit divided by shares), next to what analysts expected on average. A green diamond beat the estimate, a pink one missed it. These are the adjusted figures analysts follow, which can differ from the official ones in FA. Older than the last four quarters, only numbers checked against the company's own releases are shown; the rest is left out."
          controls={<EpsLegend />}
        >
          <Part state={page.status} items={extra?.eps} note={extra?.notes.eps} empty="No EPS results found.">
            {(eps) => <EpsChart results={eps} />}
          </Part>
        </ChartCard>
        <IncomeCard
          ticker={ticker}
          flows={extra?.income}
          state={page.status}
          note={extra?.notes.income}
          waiting={extra?.incomeNote}
        />
      </div>

      <div className={styles.stockInsiders}>
        <ChartCard
          title="Recent insider transactions"
          help="Shares that directors and officers bought or sold on the open market in the last 12 months, from their Form 4 filings. Awards, option exercises and gifts are left out."
        >
          <Part
            state={page.status}
            items={extra?.insiders}
            note={extra?.notes.insiders}
            empty="No open-market buys or sells by insiders in the last 12 months."
          >
            {(trades) => <InsiderTable trades={trades} />}
          </Part>
        </ChartCard>
      </div>

      <p className={styles.asOf}>
        Data: Finnhub (price, stats, insiders) · Finnhub, older quarters checked against company releases (EPS) · SEC filings, else Alpha Vantage for a
        just-announced quarter (income statement) · Twelve Data (chart). Ownership, analyst estimates and price targets are
        left out: they need paid data.
      </p>
    </div>
  );
}

/** An unknown ticker: one message, close matches to click, and a tip. */
function NotFound({ ticker, onOpen }: { ticker: string; onOpen: (command: string) => void }) {
  const search = useApi<{ suggestions: { symbol: string; name: string }[] }>(
    `/api/search?q=${encodeURIComponent(ticker)}`,
  );
  const matches =
    search.status === "ready" ? search.data.suggestions.filter((s) => s.symbol !== ticker).slice(0, 6) : [];

  return (
    <div className={`${styles.screen} ${styles.notFound}`}>
      <h2 className={styles.notFoundTitle}>No stock found for {ticker}</h2>
      <p className={styles.dim}>
        Check the spelling of the ticker. Funds, foreign stocks and crypto other than BTC and ETH may not be covered.
      </p>
      {search.status === "loading" && <p className={styles.dim}>Looking for close matches…</p>}
      {matches.length > 0 && (
        <>
          <p className={styles.notFoundLabel}>Did you mean</p>
          <ul className={styles.notFoundList}>
            {matches.map((m) => (
              <li key={m.symbol}>
                <button type="button" onClick={() => onOpen(`${m.symbol} DES`)}>
                  <span className={styles.accent}>{m.symbol}</span>
                  <span className={styles.dim}>{m.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className={styles.dim}>
        Tip: start typing a company name in the command bar, like <span className={styles.accent}>ORACLE</span>, and
        pick its ticker from the list.
      </p>
    </div>
  );
}

/** Loading, error, empty or the content of one card. */
function Part<T>({
  state,
  items,
  note,
  empty,
  children,
}: {
  state: "loading" | "error" | "ready";
  items: T[] | null | undefined;
  note?: string;
  empty: string;
  children: (items: T[]) => ReactNode;
}) {
  if (state === "loading") return <p className={styles.stockEmpty}>Loading…</p>;
  if (state === "error" || !items) return <p className={styles.stockEmpty}>{note ?? "Could not load this part."}</p>;
  if (items.length === 0) return <p className={styles.stockEmpty}>{empty}</p>;
  return <>{children(items)}</>;
}

function KeyStats({ des }: { des: DesData | null }) {
  const range = (lo: number | null, hi: number | null) =>
    lo === null || hi === null ? "—" : `${formatPrice(lo)} – ${formatPrice(hi)}`;
  const rows: [string, string][] = des
    ? [
        ["Today", `${formatSigned(des.change)} (${formatSigned(des.changePercent, "%")})`],
        ["Open", formatPrice(des.open)],
        ["Day range", range(des.low, des.high)],
        ["52W range", range(des.week52Low, des.week52High)],
        ["Prev close", formatPrice(des.previousClose)],
        ["Volume (10D avg)", formatBig(des.avgVolume)],
        ["P/E (TTM)", formatNumber(des.pe, 1)],
        ["EPS (TTM)", des.eps === null ? "—" : `$${des.eps.toFixed(2)}`],
        ["Beta", formatNumber(des.beta, 2)],
        ["Shares out", formatBig(des.sharesOutstanding)],
        ["Div / share", des.dividendPerShare ? `$${des.dividendPerShare.toFixed(2)}` : "0"],
        ["Div yield", formatNumber(des.dividendYield ?? 0, 2, "%")],
        ["Payout ratio", formatNumber(des.payoutRatio ?? 0, 1, "%")],
      ]
    : [];
  const about = des ? [des.industry, shortExchange(des.exchange), des.country].filter(Boolean).join(" · ") : "";

  return (
    <section className={`${styles.chartCard} ${styles.stockStats}`}>
      <header className={styles.chartCardTop}>
        <h3>Key stats</h3>
      </header>
      {des ? (
        <>
          <dl>
            {rows.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd className={name === "Today" ? directionClass(des.change) : undefined}>{value}</dd>
              </div>
            ))}
          </dl>
          <p className={styles.stockAbout}>
            {about}
            {des.website && (
              <>
                {about && <br />}
                <a className={styles.link} href={des.website} target="_blank" rel="noreferrer">
                  {des.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                </a>
              </>
            )}
          </p>
        </>
      ) : (
        <p className={styles.stockEmpty}>Loading…</p>
      )}
    </section>
  );
}

function PriceCard({ ticker }: { ticker: string }) {
  const [range, setRange] = useState<ChartRange>("1Y");
  const state = useApi<ChartData>(
    `/api/gp/${encodeURIComponent(ticker)}?range=${range}`,
    range === "1D" ? 60_000 : undefined,
  );
  const d = state.status === "ready" ? state.data : null;

  return (
    <section className={`${styles.chartCard} ${styles.stockPrice}`}>
      <header className={styles.chartCardTop}>
        <h3>Price · {RANGE_LABEL[range]}</h3>
        {d && (
          <span className={`${styles.stockPriceChange} ${directionClass(d.change)}`}>
            {formatSigned(d.change)} ({formatSigned(d.changePercent, "%")})
          </span>
        )}
      </header>
      <div className={styles.stockPriceBody}>
        {state.status === "error" && <p className={styles.stockEmpty}>{state.message}</p>}
        {state.status === "loading" && <p className={styles.stockEmpty}>Loading chart…</p>}
        {d && <PriceChart data={d} className={styles.stockChart} />}
      </div>
      <div className={styles.stockRanges} role="tablist" aria-label="Chart range">
        {STOCK_RANGES.map((r) => (
          <button
            key={r}
            role="tab"
            aria-selected={r === range}
            className={r === range ? styles.stockRangeActive : undefined}
            onClick={() => setRange(r)}
          >
            {BUTTON_LABEL[r] ?? r}
          </button>
        ))}
      </div>
    </section>
  );
}

/** Measures a box so a chart can be drawn at the size it is shown. */
function useWidth(min: number): [RefObject<HTMLDivElement | null>, number] {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(min, Math.round(entry.contentRect.width))));
    observer.observe(el);
    return () => observer.disconnect();
  }, [min]);
  return [box, width];
}

function diamond(x: number, y: number, r: number): string {
  return `M${x},${y - r}L${x + r},${y}L${x},${y + r}L${x - r},${y}Z`;
}

function EpsLegend() {
  const item = (label: string, fill: string, stroke: string) => (
    <span>
      <svg width="12" height="12" aria-hidden="true">
        <path d={diamond(6, 6, 4.5)} fill={fill} stroke={stroke} strokeWidth="1.5" />
      </svg>
      {label}
    </span>
  );
  return (
    <div className={styles.stockLegend}>
      {item("Estimate", "none", AMBER)}
      {item("Beat", GREEN, GREEN)}
      {item("Miss", PINK, PINK)}
    </div>
  );
}

const EPS_H = 260;
const EPS_PAD = { left: 52, right: 12, top: 14, bottom: 34 };

function EpsChart({ results }: { results: EpsResult[] }) {
  const [box, W] = useWidth(260);
  const [hover, setHover] = useState<number | null>(null);
  const n = results.length;
  const values = results.flatMap((r) => [r.actual, r.estimate]).filter((v): v is number => v !== null);
  let lo = Math.min(0, ...values);
  let hi = Math.max(0, ...values);
  if (hi === lo) hi = lo + 1;
  const step = niceStep(hi - lo, 4);
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(6)));

  const plotW = W - EPS_PAD.left - EPS_PAD.right;
  const slot = plotW / n;
  // With many quarters only every other (or every fourth) name is written, newest
  // always, so the names never run together. A name needs about 58 pixels.
  const every = slot >= 58 ? 1 : slot >= 29 ? 2 : 4;
  const plotH = EPS_H - EPS_PAD.top - EPS_PAD.bottom;
  const outer = Math.min(10, slot * 0.32);
  const inner = Math.min(6.5, slot * 0.21);
  const x = (i: number) => EPS_PAD.left + (i + 0.5) * slot;
  const y = (v: number) => EPS_PAD.top + ((hi - v) / (hi - lo)) * plotH;
  const money = (v: number | null) => (v === null ? "—" : `${v < 0 ? "−" : ""}$${Math.abs(v).toFixed(2)}`);
  const shown = hover === null ? null : results[hover];

  return (
    <div ref={box} className={styles.stockPlot} onMouseLeave={() => setHover(null)}>
      <svg width={W} height={EPS_H} role="img" aria-label="Quarterly EPS: actual against estimate">
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={EPS_PAD.left}
              x2={W - EPS_PAD.right}
              y1={y(t)}
              y2={y(t)}
              stroke={t === 0 ? "rgba(232, 236, 240, 0.35)" : "rgba(95, 230, 240, 0.08)"}
            />
            <text x={EPS_PAD.left - 8} y={y(t) + 4} textAnchor="end" className={styles.fundAxis}>
              {money(t)}
            </text>
          </g>
        ))}
        {results.map((r, i) => {
          const beat = r.actual !== null && r.estimate !== null ? r.actual >= r.estimate : null;
          return (
            <g key={r.period}>
              {hover === i && (
                <rect x={x(i) - slot / 2} y={EPS_PAD.top} width={slot} height={plotH} fill="rgba(95, 230, 240, 0.06)" />
              )}
              {r.estimate !== null && (
                <path d={diamond(x(i), y(r.estimate), outer)} fill="none" stroke={AMBER} strokeWidth="2" />
              )}
              {r.actual !== null && (
                <path
                  d={diamond(x(i), y(r.actual), inner)}
                  fill={beat === false ? PINK : GREEN}
                  stroke="#0a0614"
                  strokeWidth="2"
                />
              )}
              {(n - 1 - i) % every === 0 && (
                <text x={x(i)} y={EPS_H - 12} textAnchor="middle" className={styles.fundAxis}>
                  {r.label}
                </text>
              )}
              <rect
                x={x(i) - slot / 2}
                y={0}
                width={slot}
                height={EPS_H}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onClick={() => setHover(i)}
              />
            </g>
          );
        })}
      </svg>
      {shown && hover !== null && (
        <div className={styles.fundTip} style={{ left: Math.min(Math.max(x(hover) - 90, 0), W - 190) }}>
          <div className={styles.fundTipTitle}>{shown.label}</div>
          <div className={styles.fundTipRow}>
            Actual <b>{money(shown.actual)}</b>
          </div>
          <div className={styles.fundTipRow}>
            Estimate <b>{money(shown.estimate)}</b>
          </div>
          {shown.actual !== null && shown.estimate !== null && shown.estimate !== 0 && (
            <div className={styles.fundTipRow}>
              {shown.actual >= shown.estimate ? "Beat by" : "Missed by"}
              <b>{Math.abs(((shown.actual - shown.estimate) / Math.abs(shown.estimate)) * 100).toFixed(1)}%</b>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function IncomeCard({
  ticker,
  flows,
  state,
  note,
  waiting,
}: {
  ticker: string;
  flows: IncomeFlow[] | null | undefined;
  state: "loading" | "error" | "ready";
  note?: string;
  /** The newest quarter is announced but its statement isn't out yet. */
  waiting?: string;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const count = flows?.length ?? 0;
  const index = picked === null || picked >= count ? count - 1 : picked;
  const flow = flows && count > 0 ? flows[index] : null;

  const controls =
    count > 1 ? (
      <div className={styles.stockPager}>
        <button type="button" aria-label="Earlier quarter" disabled={index === 0} onClick={() => setPicked(index - 1)}>
          ‹
        </button>
        {flows!.map((f, i) => (
          <button
            key={f.label}
            type="button"
            aria-label={f.label}
            className={i === index ? styles.stockDotActive : styles.stockDot}
            onClick={() => setPicked(i)}
          />
        ))}
        <button
          type="button"
          aria-label="Later quarter"
          disabled={index === count - 1}
          onClick={() => setPicked(index + 1)}
        >
          ›
        </button>
      </div>
    ) : null;

  return (
    <ChartCard
      title={flow ? `${ticker} ${flow.label} income statement` : `${ticker} income statement`}
      help="Where one quarter's sales went. Revenue splits into the cost of making what was sold and gross profit; gross profit pays for research and running the business, leaving operating profit; tax and interest come out of that, leaving net profit. From the company's SEC filings; a quarter announced but not filed yet comes from Alpha Vantage. Use the arrows to see earlier quarters."
      controls={controls}
    >
      <Part state={state} items={flows} note={note} empty="No quarterly income statement found.">
        {() =>
          flow ? (
            <>
              <IncomeSankey flow={flow} />
              {flow.early ? (
                <p className={styles.stockIncomeNote}>
                  Early figures from Alpha Vantage, taken from the results announcement. The SEC filing for{" "}
                  {flow.label} isn&apos;t out yet.
                </p>
              ) : waiting && index === count - 1 ? (
                <p className={styles.stockIncomeNote}>{waiting}</p>
              ) : null}
            </>
          ) : null
        }
      </Part>
    </ChartCard>
  );
}

const SK_W = 760;
const SK_H = 340;
const NODE_W = 12;
const GAP = 46;

interface SkNode {
  key: string;
  label: string;
  value: number;
  x: number;
  y: number;
  h: number;
  color: string;
  /** Where the name and value go: above the node, or to its right. */
  side: "top" | "right";
}

/** Revenue flowing into costs and profits, for one quarter. */
function IncomeSankey({ flow }: { flow: IncomeFlow }) {
  const k = 200 / flow.revenue;
  const cols = [56, 225, 395, 565];
  const nodes: SkNode[] = [];
  const links: { from: SkNode; to: SkNode; value: number; color: string }[] = [];
  const notes: { text: string; x: number; y: number; color: string }[] = [];
  // Losses can make costs bigger than revenue: cap the bar so it stays in the box.
  const h = (v: number) => Math.min(Math.max(v * k, 1.5), 250);

  const add = (node: Omit<SkNode, "h">) => {
    const full = { ...node, h: h(node.value) };
    nodes.push(full);
    return full;
  };
  const stack = (col: number, start: number, items: { key: string; label: string; value: number; color: string }[], side: SkNode["side"], gap: number) => {
    let y = start;
    return items.map((item) => {
      const node = add({ ...item, x: cols[col], y, side });
      y += node.h + gap;
      return node;
    });
  };

  const revenue = add({ key: "rev", label: "Revenue", value: flow.revenue, x: cols[0], y: 76, color: BLUE, side: "top" });
  // Without gross profit (some companies don't report cost of sales), revenue
  // splits straight into operating costs and operating profit.
  const hasGross = flow.grossProfit !== null && flow.costOfRevenue !== null;
  let source = revenue;
  let costCol = 2;
  if (hasGross) {
    const [gross, cost] = stack(
      1,
      56,
      [
        { key: "gross", label: "Gross profit", value: Math.max(flow.grossProfit!, 0), color: GREEN },
        { key: "cost", label: "Cost of revenue", value: Math.max(flow.costOfRevenue!, 0), color: PINK },
      ],
      "top",
      GAP,
    );
    links.push({ from: revenue, to: gross, value: gross.value, color: GREEN });
    links.push({ from: revenue, to: cost, value: cost.value, color: PINK });
    source = gross;
  } else {
    costCol = 1;
  }
  const top = flow.grossProfit ?? flow.revenue;

  const op = flow.operatingIncome;
  if (op !== null && top > 0) {
    if (op > 0) {
      const items = [{ key: "op", label: "Operating profit", value: op, color: GREEN }];
      if (flow.rnd) items.push({ key: "rnd", label: "R&D", value: flow.rnd, color: PINK });
      if (flow.otherOpex && flow.otherOpex > 0) {
        const label = !hasGross ? (flow.rnd ? "Other costs" : "Operating costs") : flow.rnd ? "SG&A + other" : "Operating costs";
        items.push({ key: "sga", label, value: flow.otherOpex, color: PINK });
      }
      const col2 = stack(costCol, 40, items, "top", GAP);
      col2.forEach((node) => links.push({ from: source, to: node, value: node.value, color: node.color }));
      const operating = col2[0];

      const ends: { key: string; label: string; value: number; color: string }[] = [];
      if (flow.netIncome !== null && flow.netIncome > 0)
        ends.push({ key: "net", label: "Net profit", value: flow.netIncome, color: GREEN });
      if (flow.tax !== null && flow.tax > 0) ends.push({ key: "tax", label: "Tax", value: flow.tax, color: PINK });
      if (flow.interestAndOther !== null && flow.interestAndOther > 0)
        ends.push({ key: "other", label: "Interest + other", value: flow.interestAndOther, color: PINK });
      stack(3, 20, ends, "right", 34).forEach((node) =>
        links.push({ from: operating, to: node, value: node.value, color: node.color }),
      );
      if (flow.netIncome !== null && flow.netIncome <= 0) {
        notes.push({ text: `Net loss ${shortMoney(flow.netIncome)}`, x: cols[3], y: 40, color: PINK });
      } else {
        // Money added on top of operating profit (a tax benefit, interest earned)
        // isn't a band: it's written in green at the bottom right, so the flow adds up.
        const extras: string[] = [];
        if (flow.tax !== null && flow.tax < 0) extras.push(`+${shortMoney(-flow.tax)} tax benefit`);
        if (flow.interestAndOther !== null && flow.interestAndOther < 0)
          extras.push(`+${shortMoney(-flow.interestAndOther)} interest + other income`);
        extras.forEach((text, i) =>
          notes.push({ text, x: SK_W - 6, y: SK_H - 8 - (extras.length - 1 - i) * 20, color: GREEN }),
        );
      }
    } else {
      const costs = add({
        key: "opex",
        label: "Operating costs",
        value: top - op,
        x: cols[costCol],
        y: 56,
        color: PINK,
        side: "top",
      });
      links.push({ from: source, to: costs, value: top, color: PINK });
      notes.push({ text: `Operating loss ${shortMoney(op)}`, x: cols[costCol], y: costs.y + Math.min(costs.h, 220) + 22, color: PINK });
    }
  }

  // Where each link leaves its source and enters its target.
  const outUsed = new Map<string, number>();
  const outTotal = new Map<string, number>();
  for (const l of links) outTotal.set(l.from.key, (outTotal.get(l.from.key) ?? 0) + l.value);
  const bands = links.map((l) => {
    const total = outTotal.get(l.from.key)!;
    // When costs add up to more than the source (losses), squeeze them in.
    const fit = Math.min(1, l.from.value / total);
    const thick = l.value * k * fit;
    const sy0 = l.from.y + (outUsed.get(l.from.key) ?? 0);
    outUsed.set(l.from.key, (outUsed.get(l.from.key) ?? 0) + thick);
    const sy1 = sy0 + Math.max(thick, 1);
    const ty0 = l.to.y;
    const ty1 = l.to.y + Math.min(l.to.h, Math.max(l.value * k, 1.5));
    const sx = l.from.x + NODE_W;
    const tx = l.to.x;
    const mx = (sx + tx) / 2;
    return {
      key: `${l.from.key}-${l.to.key}`,
      color: l.color,
      d: `M${sx},${sy0}C${mx},${sy0} ${mx},${ty0} ${tx},${ty0}L${tx},${ty1}C${mx},${ty1} ${mx},${sy1} ${sx},${sy1}Z`,
    };
  });

  return (
    <div className={styles.sankeyScroll}>
      {/* Nothing is drawn in the first 20 units: left out, so the labels fit without scrolling. */}
      <svg viewBox={`20 0 ${SK_W - 20} ${SK_H}`} className={styles.sankey} role="img" aria-label={`${flow.label} income statement flow`}>
        {bands.map((b) => (
          <path key={b.key} d={b.d} fill={b.color} opacity={0.5} />
        ))}
        {nodes.map((node) => (
          <g key={node.key}>
            <rect x={node.x} y={node.y} width={NODE_W} height={node.h} fill={node.color} />
            {node.side === "top" ? (
              <text x={node.x + NODE_W / 2} y={node.y - 22} textAnchor="middle" className={styles.sankeyLabel}>
                {node.label}
                <tspan x={node.x + NODE_W / 2} dy="14" className={styles.sankeyValue}>
                  {shortMoney(node.value)}
                </tspan>
              </text>
            ) : (
              <text x={node.x + NODE_W + 8} y={node.y + node.h / 2 - 3} className={styles.sankeyLabel}>
                {node.label}
                <tspan x={node.x + NODE_W + 8} dy="14" className={styles.sankeyValue}>
                  {shortMoney(node.value)}
                </tspan>
              </text>
            )}
          </g>
        ))}
        {notes.map((note) => (
          <text
            key={note.text}
            x={note.x}
            y={note.y}
            textAnchor={note.x >= SK_W - 6 ? "end" : "start"}
            className={styles.sankeyLabel}
            style={{ fill: note.color }}
          >
            {note.text.toUpperCase()}
          </text>
        ))}
      </svg>
    </div>
  );
}

function InsiderTable({ trades }: { trades: InsiderTrade[] }) {
  const date = (d: string) =>
    new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  return (
    <div className={styles.tableScroll}>
      <table className={styles.insiderTable}>
        <thead>
          <tr>
            <th>Date</th>
            <th>Value</th>
            <th>Name</th>
            <th>Shares</th>
          </tr>
        </thead>
        <tbody>
          {trades.map((t, i) => (
            <tr key={`${t.date}-${t.name}-${i}`}>
              <td>{date(t.date)}</td>
              <td>
                <span className={t.kind === "BUY" ? styles.insiderBuy : styles.insiderSell}>{t.kind}</span>
                {t.value === null ? "—" : `$${Math.round(t.value).toLocaleString("en-US")}`}
              </td>
              <td>{t.name}</td>
              <td>{t.shares.toLocaleString("en-US")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
