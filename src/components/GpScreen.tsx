"use client";

import { useEffect, useRef, useState } from "react";
import {
  AreaSeries,
  ColorType,
  HistogramSeries,
  LineStyle,
  createChart,
  type Time,
} from "lightweight-charts";
import { CHART_RANGES, type ChartData, type ChartRange } from "@/lib/chart";
import { isCrypto } from "@/lib/crypto";
import { formatBig, formatPrice, formatSigned } from "@/lib/des";
import { ErrorPanel, LoadingPanel, ScreenTags, directionClass } from "./ScreenParts";
import styles from "./Terminal.module.css";
import { useApi } from "./useApi";

export const RANGE_LABEL: Record<ChartRange, string> = {
  "1D": "Today",
  "1W": "1 week",
  "1M": "1 month",
  "3M": "3 months",
  "6M": "6 months",
  YTD: "Year to date",
  "1Y": "1 year",
  "3Y": "3 years",
  "5Y": "5 years",
};

/** GP: price chart with 1D / 1M / 1Y / 5Y ranges. */
export function GpScreen({ ticker }: { ticker: string }) {
  const [range, setRange] = useState<ChartRange>("1Y");
  const state = useApi<ChartData>(
    `/api/gp/${encodeURIComponent(ticker)}?range=${range}`,
    range === "1D" ? 60_000 : undefined,
  );

  const tabs = (
    <div className={styles.tabs} role="tablist" aria-label="Chart range">
      {CHART_RANGES.map((r) => (
        <button
          key={r}
          role="tab"
          aria-selected={r === range}
          className={`${styles.tab} ${r === range ? styles.tabActive : ""}`}
          onClick={() => setRange(r)}
        >
          {r}
        </button>
      ))}
    </div>
  );

  if (state.status === "loading") {
    return (
      <div className={styles.screen}>
        <ScreenTags parts={[`${ticker} US`, "GP", "Graph price"]} />
        {tabs}
        <LoadingPanel what={`${ticker} chart`} />
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className={styles.screen}>
        {tabs}
        <ErrorPanel title={`${ticker} · GP`} message={state.message} />
      </div>
    );
  }

  const d = state.data;
  const avgVolume = d.points.reduce((sum, p) => sum + p.v, 0) / d.points.length;
  const stats: [string, string][] = [
    ["Range", RANGE_LABEL[d.range]],
    ["High", formatPrice(d.high)],
    ["Low", formatPrice(d.low)],
    [d.range === "1D" ? "Prev close" : "Start", formatPrice(d.first)],
    [d.range === "1D" ? "Avg volume / 5 min" : "Avg volume / day", formatBig(avgVolume)],
  ];

  return (
    <div className={styles.screen}>
      <ScreenTags parts={[isCrypto(d.symbol) ? d.symbol : `${d.symbol} US`, "GP", "Graph price"]} />
      <div className={styles.priceRow}>
        <span className={styles.price}>{formatPrice(d.last)}</span>
        <span className={`${styles.change} ${directionClass(d.change)}`}>
          {formatSigned(d.change)} · {formatSigned(d.changePercent, "%")}
        </span>
      </div>
      <p className={styles.asOf}>
        Change over{" "}
        {isCrypto(d.symbol) && d.range === "1D" ? "24 hours" : RANGE_LABEL[d.range].toLowerCase()}
        {d.range === "1D"
          ? isCrypto(d.symbol)
            ? " · New York time · trades around the clock"
            : " · New York time · refreshes every minute"
          : " · daily closes"}
      </p>
      {tabs}
      <PriceChart data={d} />
      <div className={styles.statGrid}>
        {stats.map(([label, value]) => (
          <div key={label}>
            <div className={styles.statLabel}>{label}</div>
            <div className={styles.statValue}>{value}</div>
          </div>
        ))}
      </div>
      <p className={styles.asOf}>
        Data: {isCrypto(d.symbol) ? "Coinbase" : d.range === "1D" ? "Twelve Data" : "Financial Modeling Prep"} · Charts:{" "}
        {/* The chart library's licence asks for this link to TradingView. */}
        <a className={styles.link} href="https://www.tradingview.com/" target="_blank" rel="noreferrer">
          TradingView Lightweight Charts
        </a>
      </p>
    </div>
  );
}

export function PriceChart({ data, className }: { data: ChartData; className?: string }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const css = getComputedStyle(document.documentElement);
    const gold = css.getPropertyValue("--gold").trim() || "#f3dca6";
    const dim = css.getPropertyValue("--dim").trim() || "#8d9aa2";

    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: dim,
        fontFamily: getComputedStyle(el).fontFamily,
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: "rgba(216, 180, 106, 0.06)" },
        horzLines: { color: "rgba(216, 180, 106, 0.06)" },
      },
      rightPriceScale: { borderColor: "rgba(216, 180, 106, 0.22)" },
      timeScale: {
        borderColor: "rgba(216, 180, 106, 0.22)",
        timeVisible: data.range === "1D" || data.range === "1W",
        secondsVisible: false,
      },
      crosshair: {
        vertLine: { color: "rgba(243, 220, 166, 0.4)", style: LineStyle.Dashed, labelBackgroundColor: "#2a2418" },
        horzLine: { color: "rgba(243, 220, 166, 0.4)", style: LineStyle.Dashed, labelBackgroundColor: "#2a2418" },
      },
      handleScroll: false,
      handleScale: false,
    });

    const area = chart.addSeries(AreaSeries, {
      lineColor: gold,
      lineWidth: 2,
      topColor: "rgba(243, 220, 166, 0.28)",
      bottomColor: "rgba(243, 220, 166, 0)",
      priceLineVisible: false,
      lastValueVisible: true,
    });
    area.setData(data.points.map((p) => ({ time: p.t as Time, value: p.c })));

    const volume = chart.addSeries(HistogramSeries, {
      priceScaleId: "volume",
      priceFormat: { type: "volume" },
      color: "rgba(141, 154, 162, 0.3)",
      lastValueVisible: false,
      priceLineVisible: false,
    });
    chart.priceScale("volume").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    volume.setData(data.points.map((p) => ({ time: p.t as Time, value: p.v })));

    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [data]);

  return <div ref={box} className={className ?? styles.chart} aria-label={`${data.symbol} price chart`} />;
}
