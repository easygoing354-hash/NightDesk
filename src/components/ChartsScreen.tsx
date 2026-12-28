"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import {
  SHOWN_QUARTERS,
  before,
  change,
  deriveCharts,
  divide,
  last,
  type ChartsData,
  type Series,
} from "@/lib/charts";
import { isTicker } from "@/lib/commands";
import { isCrypto } from "@/lib/crypto";
import { formatPrice, type DesData } from "@/lib/des";
import { ChartCard, ChartSwitch, FundChart, type ChartSeries } from "./FundChart";
import { ErrorPanel, LoadingPanel } from "./ScreenParts";
import styles from "./Terminal.module.css";
import { useApi } from "./useApi";

type Open = (command: string) => void;
const NO_PRICES = "Share prices couldn't be loaded, so this can't be worked out right now.";

type Mode = "quarterly" | "ttm";

// Validated to stay tellable apart, colour-blind included, on the dark panels.
const GREEN = "#20a95d";
const BLUE = "#3299b8";
const AMBER = "#cf7f26";
const PINK = "#e8478f";
const RED = "#d9534a";

const MODES: { value: Mode; label: string }[] = [
  { value: "quarterly", label: "Quarterly" },
  { value: "ttm", label: "Trailing 12 Mo" },
];

// ---- number formats ----

function money(v: number): string {
  const abs = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(abs >= 1e11 ? 0 : abs >= 1e10 ? 1 : 2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(abs >= 1e8 ? 0 : 1)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(0)}K`;
  return `${sign}$${abs.toFixed(abs < 10 && abs !== 0 ? 2 : 0)}`;
}
const count = (v: number) => money(v).replace("$", "");
const dollars = (v: number) => `${v < 0 ? "-" : ""}$${Math.abs(v).toFixed(2)}`;
const pct = (v: number) => `${v.toFixed(Math.abs(v) < 10 && v !== 0 ? 1 : 0)}%`;
const times = (v: number) => v.toFixed(1);
const show = (v: number | null, f: (v: number) => string) => (v === null || !Number.isFinite(v) ? "—" : f(v));
const signed = (v: number | null, f: (v: number) => string) =>
  v === null ? "—" : `${v > 0 ? "+" : ""}${f(v)}`;

/** CH: five years of a company's quarterly figures as charts. */
export function ChartsScreen({ ticker, onOpen }: { ticker: string; onOpen: Open }) {
  const state = useApi<ChartsData>(`/api/charts/${encodeURIComponent(ticker)}`);
  // BTC and ETH are also the tickers of stock-market funds: don't show a fund's price for a coin.
  const des = useApi<DesData>(isCrypto(ticker) ? null : `/api/des/${encodeURIComponent(ticker)}`, 60_000);
  const live = des.status === "ready" ? des.data : null;

  return (
    <div className={`${styles.screen} ${styles.chartsScreen}`}>
      <ChartsHeader
        ticker={ticker}
        des={live}
        yearStart={state.status === "ready" ? state.data.yearStartPrice : null}
        onOpen={onOpen}
      />
      {state.status === "loading" && <LoadingPanel what={`${ticker}'s filings`} />}
      {state.status === "error" && <ErrorPanel title={`${ticker} · CH`} message={state.message} />}
      {state.status === "ready" && (
        // Today's live price, when known, for the current P/E and yields.
        <Charts data={live?.price ? { ...state.data, price: live.price } : state.data} />
      )}
    </div>
  );
}

function ChartsHeader({
  ticker,
  des,
  yearStart,
  onOpen,
}: {
  ticker: string;
  des: DesData | null;
  yearStart: number | null;
  onOpen: Open;
}) {
  const [search, setSearch] = useState("");
  function submit(e: FormEvent) {
    e.preventDefault();
    const symbol = search.trim().toUpperCase();
    if (isTicker(symbol)) {
      setSearch("");
      onOpen(`${symbol} CH`);
    }
  }
  const ytd = des && yearStart ? ((des.price - yearStart) / yearStart) * 100 : null;
  const low = des?.week52Low ?? null;
  const high = des?.week52High ?? null;
  const at = des && low !== null && high !== null && high > low ? Math.min(1, Math.max(0, (des.price - low) / (high - low))) : null;
  const tone = (v: number | null) => (v === null ? "" : v >= 0 ? styles.up : styles.down);

  return (
    <header className={styles.chartsHeader}>
      <div className={styles.chartsHeaderLogo}>
        {des?.logo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={des.logo} alt={`${des.name} logo`} />
        )}
      </div>
      <form className={styles.projSearch} onSubmit={submit} role="search">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="SEARCH STOCK"
          aria-label="Search stock"
          spellCheck={false}
        />
        <button type="submit" aria-label="Open charts">
          ⌕
        </button>
      </form>
      <div className={styles.chartsHeaderName}>
        <b>{ticker}</b>
        {des?.name && <span> · {des.name}</span>}
      </div>
      <div className={styles.chartsHeaderPrice}>{des ? `$${formatPrice(des.price)}` : "—"}</div>
      <div className={styles.chartsHeaderMoves}>
        <span className={tone(des?.changePercent ?? null)}>
          {des?.changePercent != null ? `${des.changePercent >= 0 ? "▲" : "▼"} ${signed(des.changePercent, (v) => v.toFixed(2))}% TODAY` : "— TODAY"}
        </span>
        <span className={tone(ytd)}>
          {ytd !== null ? `${ytd >= 0 ? "▲" : "▼"} ${signed(ytd, (v) => v.toFixed(2))}% YTD` : "— YTD"}
        </span>
      </div>
      <div className={styles.chartsRange}>
        <div className={styles.chartsRangeTop}>
          <span>{low !== null ? formatPrice(low) : "—"}</span>
          <span>52-WEEK RANGE</span>
          <span>{high !== null ? formatPrice(high) : "—"}</span>
        </div>
        <div className={styles.chartsRangeBar}>
          {at !== null && <span className={styles.chartsRangeMark} style={{ left: `${at * 100}%` }} />}
        </div>
      </div>
    </header>
  );
}

function Charts({ data }: { data: ChartsData }) {
  const [revenueMode, setRevenueMode] = useState<Mode>("ttm");
  const [epsMode, setEpsMode] = useState<Mode>("ttm");
  const [cashMode, setCashMode] = useState<Mode>("ttm");
  const [perShare, setPerShare] = useState(false);
  const [operatingMode, setOperatingMode] = useState<Mode>("ttm");
  const [margins, setMargins] = useState(["gross", "operating", "fcf", "net"]);
  const [returns, setReturns] = useState(["roe", "roic", "roa"]);

  const d = deriveCharts(data);
  const s = data.series;
  // Only the last five years are drawn; the year before feeds the 12-month sums.
  const cut = (values: Series) => values.slice(-SHOWN_QUARTERS);
  const labels = data.labels.slice(-SHOWN_QUARTERS);
  const hasPrices = data.prices.some((p) => p !== null);
  const pick = (mode: Mode, quarterly: Series, ttm: Series) => cut(mode === "ttm" ? ttm : quarterly);
  const toggle = (list: string[], set: (v: string[]) => void) => (v: string) =>
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const fcfShown = perShare ? divide(cashMode === "ttm" ? d.ttm.fcf : d.fcf, s.shares) : cashMode === "ttm" ? d.ttm.fcf : d.fcf;
  const ocfShown = perShare
    ? divide(cashMode === "ttm" ? d.ttm.operatingCashFlow : s.operatingCashFlow, s.shares)
    : cashMode === "ttm"
      ? d.ttm.operatingCashFlow
      : s.operatingCashFlow;
  const lastFcf = last(d.ttm.fcf);
  const lastOcf = last(d.ttm.operatingCashFlow);
  // The newest quarter only: an old figure would pass for today's.
  const liquidity = d.liquidity.at(-1) ?? null;
  const debt = d.debt.at(-1) ?? null;
  const shares = last(s.shares);
  const netCash = !d.debtUnknown && (liquidity !== null || debt !== null) ? (liquidity ?? 0) - (debt ?? 0) : null;
  const versus = (now: number | null, med: number | null) => change(med, now);
  const capexTtm = last(d.ttm.capex);
  const revenueTtm = last(d.ttm.revenue);
  const rndTtm = d.ttm.rnd.at(-1) ?? null;

  const marginSeries: (ChartSeries & { key: string })[] = [
    { key: "gross", name: "Gross", color: GREEN, values: cut(d.margins.gross), kind: "line" },
    { key: "operating", name: "Operating", color: BLUE, values: cut(d.margins.operating), kind: "line" },
    { key: "fcf", name: "FCF", color: AMBER, values: cut(d.margins.fcf), kind: "line" },
    { key: "net", name: "Net", color: PINK, values: cut(d.margins.net), kind: "line" },
  ];
  const returnSeries: (ChartSeries & { key: string })[] = [
    { key: "roe", name: "ROE", color: GREEN, values: cut(d.roe), kind: "line" },
    { key: "roic", name: "ROIC", color: BLUE, values: cut(d.roic), kind: "line" },
    { key: "roa", name: "ROA", color: PINK, values: cut(d.roa), kind: "line" },
  ];

  return (
    <>
      <SectionTitle>Performance</SectionTitle>
      <div className={styles.chartGrid}>
        <ChartCard
          title={revenueMode === "ttm" ? "Revenue TTM" : "Revenue"}
          controls={<ChartSwitch label="Period" options={MODES} value={revenueMode} onChange={setRevenueMode} />}
          help="Revenue (sales) each quarter, or added up over the last 12 months, which smooths out seasons."
        >
          <FundChart
            labels={labels}
            format={money}
            series={[{ name: "Revenue", color: "#e8a640", kind: "bar", values: pick(revenueMode, s.revenue, d.ttm.revenue) }]}
          />
        </ChartCard>

        <ChartCard
          title="Margins"
          controls={
            <ChartSwitch
              label="Margins shown"
              options={marginSeries.map((m) => ({ value: m.key, label: `${m.name} (%)`, color: m.color }))}
              value={margins}
              onChange={toggle(margins, setMargins)}
            />
          }
          help="How much of each sales dollar is left: after the cost of the product (gross), after running the business (operating), as free cash, and as profit (net). Each quarter on its own."
          stats={[
            ["§3-year average", ""],
            ["Gross", show(d.averageMargins.gross, pct)],
            ["Operating", show(d.averageMargins.operating, pct)],
            ["FCF", show(d.averageMargins.fcf, pct)],
            ["Net", show(d.averageMargins.net, pct)],
          ]}
        >
          <FundChart labels={labels} format={pct} legend={false} series={marginSeries.filter((m) => margins.includes(m.key))} />
        </ChartCard>

        <ChartCard
          title="Earnings per share"
          controls={<ChartSwitch label="Period" options={MODES} value={epsMode} onChange={setEpsMode} />}
          help="Profit per share (diluted, as reported). The 12-month figure adds up the last four quarters."
        >
          <FundChart
            labels={labels}
            format={dollars}
            series={[{ name: "EPS", color: "#3fd46a", kind: "bar", values: pick(epsMode, s.eps, d.ttm.eps) }]}
          />
        </ChartCard>

        <ChartCard
          title={perShare ? "Cash flow per share" : "Free & operating cash flow"}
          controls={
            <>
              <ChartSwitch
                label="Per share"
                options={[{ value: "per", label: "Per share" }]}
                value={perShare ? ["per"] : []}
                onChange={() => setPerShare(!perShare)}
              />
              <ChartSwitch label="Period" options={MODES} value={cashMode} onChange={setCashMode} />
            </>
          }
          help="Operating cash flow is the cash the business brings in. Free cash flow is what's left after spending on buildings and equipment (capital spending): money the company can return, save or invest."
          stats={[
            ["§Current", ""],
            ["TTM FCF", show(lastFcf, money)],
            ["FCF / OCF", show(lastFcf !== null && lastOcf ? (lastFcf / lastOcf) * 100 : null, pct)],
            ["FCF yield", show(d.fcfYield, pct)],
            ["§3-year growth a year", ""],
            ["FCF", show(d.fcfGrowth3y, pct)],
            ["Op. CF", show(d.operatingCashGrowth3y, pct)],
          ]}
        >
          <FundChart
            labels={labels}
            format={perShare ? dollars : money}
            series={[
              { name: "Free cash flow", color: AMBER, kind: "bar", values: cut(fcfShown) },
              { name: "Operating cash flow", color: GREEN, kind: "bar", values: cut(ocfShown) },
            ]}
          />
        </ChartCard>
      </div>

      <SectionTitle>Financial health</SectionTitle>
      <div className={styles.chartGrid}>
        <ChartCard
          title="Current assets vs current liabilities"
          help="Current assets (cash and things turned into cash within a year) against bills due within a year. A current ratio above 1 means the short-term bills are covered."
          stats={[
            ["§Current", ""],
            ["Assets", show(last(s.currentAssets), money)],
            ["Liabilities", show(last(s.currentLiabilities), money)],
            ["Working capital", show(last(d.workingCapital), money)],
            ["Current ratio", show(last(d.currentRatio), (v) => `${v.toFixed(2)}x`)],
          ]}
        >
          <FundChart
            labels={labels}
            format={money}
            connect
            series={[
              { name: "Current assets", color: GREEN, kind: "dot", values: cut(s.currentAssets) },
              { name: "Current liabilities", color: RED, kind: "dot", values: cut(s.currentLiabilities) },
            ]}
          />
        </ChartCard>

        <ChartCard
          title="Cash / marketable securities / debt"
          help="Cash and short-term investments (stacked) against borrowed money (debt due soon plus long-term debt). Net cash is the first minus the second."
          stats={[
            ["Liquidity", show(liquidity, money)],
            ["Debt", show(debt, money)],
            ["Net cash", signed(netCash, money)],
            ["Net cash / share", show(netCash !== null && shares ? netCash / shares : null, dollars)],
            ["Debt / FCF", show(debt !== null && lastFcf && lastFcf > 0 ? debt / lastFcf : null, (v) => `${v.toFixed(1)}x`)],
          ]}
        >
          <FundChart
            labels={labels}
            format={money}
            series={[
              { name: "Cash", color: GREEN, kind: "bar", stack: "liquid", values: cut(s.cash) },
              { name: "Securities", color: BLUE, kind: "bar", stack: "liquid", values: cut(s.securities) },
              { name: "Debt", color: RED, kind: "bar", stack: "debt", values: cut(d.debt) },
            ]}
          />
        </ChartCard>

        <ChartCard
          title="Shares outstanding"
          help="The average number of shares (diluted) each quarter. Falling means the company buys back stock, so each share owns more; rising means new shares dilute owners."
          stats={[
            ["Shares", show(shares, count)],
            ["Change 1y", show(change(before(s.shares, 4), shares), pct)],
            ["Change 3y", show(change(before(s.shares, 12), shares), pct)],
            ["Buyback yield", show(d.buybackYield, pct)],
          ]}
        >
          <FundChart
            labels={labels}
            format={count}
            series={[{ name: "Shares", color: "#a497c9", kind: "bar", values: cut(s.shares) }]}
          />
        </ChartCard>

        <ChartCard title="Shareholder equity" help="What the company owns minus what it owes: the owners' share of the balance sheet. Buybacks can shrink it.">
          <FundChart
            labels={labels}
            format={money}
            series={[{ name: "Equity", color: "#3b7fe0", kind: "bar", values: cut(s.equity) }]}
          />
        </ChartCard>
      </div>

      <SectionTitle>Valuation &amp; profitability</SectionTitle>
      <div className={styles.chartGrid}>
        <ChartCard
          title="Historical P/E ratio"
          help="Price ÷ earnings per share over the last 12 months, at each quarter's end: how many years of profit the share price paid for. Blank when the company lost money. The line is the median of the last 4 years."
          stats={[
            ["Current PE", show(d.currentPe, times)],
            ["4y median", show(d.peMedian, times)],
            ["vs median", signed(versus(d.currentPe, d.peMedian), pct)],
          ]}
        >
          <FundChart
            labels={labels}
            format={times}
            reference={d.peMedian !== null ? { value: d.peMedian, label: `4y MEDIAN ${d.peMedian.toFixed(2)}` } : null}
            empty={hasPrices ? "Not shown: no 12-month profit in these years." : NO_PRICES}
            series={[{ name: "P/E", color: "#7a4fe0", kind: "bar", values: cut(d.pe) }]}
          />
        </ChartCard>

        <ChartCard
          title="Historical P/FCF"
          help="Price ÷ free cash flow per share over the last 12 months. Like P/E, but with cash instead of accounting profit. The line is the median of the last 4 years."
          stats={[
            ["Current P/FCF", show(d.currentPfcf, times)],
            ["4y median", show(d.pfcfMedian, times)],
            ["vs median", signed(versus(d.currentPfcf, d.pfcfMedian), pct)],
            ["FCF yield", show(d.fcfYield, pct)],
          ]}
        >
          <FundChart
            labels={labels}
            format={times}
            reference={d.pfcfMedian !== null ? { value: d.pfcfMedian, label: `4y MEDIAN ${d.pfcfMedian.toFixed(2)}` } : null}
            empty={hasPrices ? "Not shown: no 12-month free cash flow above zero in these years." : NO_PRICES}
            series={[{ name: "P/FCF", color: "#b99af0", kind: "bar", values: cut(d.pfcf) }]}
          />
        </ChartCard>

        <ChartCard
          title="Operating income"
          controls={<ChartSwitch label="Period" options={MODES} value={operatingMode} onChange={setOperatingMode} />}
          help="Profit from the business itself, before interest and taxes."
        >
          <FundChart
            labels={labels}
            format={money}
            series={[
              { name: "Operating income", color: "#8fd43a", kind: "bar", values: pick(operatingMode, s.operatingIncome, d.ttm.operatingIncome) },
            ]}
          />
        </ChartCard>
      </div>

      <SectionTitle>Returns &amp; capital allocation</SectionTitle>
      <div className={styles.chartGrid}>
        <ChartCard
          title="Returns on capital"
          controls={
            <ChartSwitch
              label="Returns shown"
              options={returnSeries.map((r) => ({ value: r.key, label: r.name, color: r.color }))}
              value={returns}
              onChange={toggle(returns, setReturns)}
            />
          }
          help="12-month profit as a % of: shareholders' equity (ROE), total assets (ROA), and the money invested by owners and lenders less cash (ROIC, using operating profit after a 21% tax). Higher means each dollar works harder."
          stats={[
            ["ROE (TTM)", show(last(d.roe), pct)],
            ["ROIC (TTM)", show(d.roic.at(-1) ?? null, pct)],
            ["ROA (TTM)", show(last(d.roa), pct)],
          ]}
        >
          <FundChart labels={labels} format={pct} legend={false} series={returnSeries.filter((r) => returns.includes(r.key))} />
        </ChartCard>

        <ChartCard
          title="Capital returned to shareholders"
          help="Cash paid out each quarter as share buybacks and dividends. Shareholder yield is the last 12 months' total as a % of the company's market value."
          stats={[
            ["TTM returned", show(last(d.ttm.buybacks) !== null || last(d.ttm.dividends) !== null ? (last(d.ttm.buybacks) ?? 0) + (last(d.ttm.dividends) ?? 0) : null, money)],
            ["Shareholder yield", show(d.buybackYield !== null || d.dividendYield !== null ? (d.buybackYield ?? 0) + (d.dividendYield ?? 0) : null, pct)],
            ["Buyback / Div", `${show(d.buybackYield, pct)} / ${show(d.dividendYield, pct)}`],
          ]}
        >
          <FundChart
            labels={labels}
            format={money}
            series={[
              { name: "Buybacks", color: "#a497c9", kind: "bar", stack: "returned", values: cut(s.buybacks) },
              { name: "Dividends", color: AMBER, kind: "bar", stack: "returned", values: cut(s.dividends) },
            ]}
          />
        </ChartCard>

        <ChartCard
          title="CapEx & R&D intensity"
          help="Spending on buildings and equipment (CapEx) and on research (R&D), each as a % of that quarter's revenue."
          stats={[
            ["CapEx (TTM)", show(capexTtm, money)],
            ["CapEx % rev", show(capexTtm !== null && revenueTtm ? (capexTtm / revenueTtm) * 100 : null, pct)],
            // Only R&D reported for the latest quarters: a company that stopped reporting it shows "—".
            ["R&D % rev", show(rndTtm !== null && rndTtm > 0 && revenueTtm ? (rndTtm / revenueTtm) * 100 : null, pct)],
            ["4y avg CapEx", show(averageOf(cut(d.capexIntensity).slice(-16)), pct)],
          ]}
        >
          <FundChart
            labels={labels}
            format={pct}
            series={[
              { name: "CapEx", color: AMBER, kind: "line", values: cut(d.capexIntensity) },
              { name: "R&D", color: BLUE, kind: "line", values: cut(d.rndIntensity) },
            ]}
          />
        </ChartCard>
      </div>

      <p className={styles.asOf}>
        Quarterly figures from SEC filings (fourth quarter = full year minus the first three) · prices at each quarter&apos;s end
        from FMP · fiscal years · no analyst forecasts (not in the free data)
      </p>
    </>
  );
}

function averageOf(values: Series): number | null {
  const found = values.filter((v): v is number => v !== null);
  return found.length ? found.reduce((a, b) => a + b, 0) / found.length : null;
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className={styles.chartSection}>{children}</h2>;
}
