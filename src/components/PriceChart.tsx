"use client";

// The price chart drawn on the stock page (DES) and the crypto card.

import { useEffect, useRef } from "react";
import {
  AreaSeries,
  ColorType,
  HistogramSeries,
  LineStyle,
  createChart,
  type Time,
} from "lightweight-charts";
import type { ChartData, ChartRange } from "@/lib/chart";
import styles from "./Terminal.module.css";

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

export function PriceChart({ data, className }: { data: ChartData; className?: string }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const css = getComputedStyle(document.documentElement);
    const gold = css.getPropertyValue("--gold").trim() || "#ff8ad8";
    const dim = css.getPropertyValue("--dim").trim() || "#bdb4dc";

    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: dim,
        fontFamily: getComputedStyle(el).fontFamily,
        fontSize: 13,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: "rgba(255, 79, 163, 0.06)" },
        horzLines: { color: "rgba(255, 79, 163, 0.06)" },
      },
      rightPriceScale: { borderColor: "rgba(255, 79, 163, 0.22)" },
      timeScale: {
        borderColor: "rgba(255, 79, 163, 0.22)",
        timeVisible: data.range === "1D" || data.range === "1W",
        secondsVisible: false,
      },
      crosshair: {
        vertLine: { color: "rgba(255, 138, 216, 0.4)", style: LineStyle.Dashed, labelBackgroundColor: "#2a1030" },
        horzLine: { color: "rgba(255, 138, 216, 0.4)", style: LineStyle.Dashed, labelBackgroundColor: "#2a1030" },
      },
      handleScroll: false,
      handleScale: false,
    });

    const area = chart.addSeries(AreaSeries, {
      lineColor: gold,
      lineWidth: 2,
      topColor: "rgba(255, 138, 216, 0.28)",
      bottomColor: "rgba(255, 138, 216, 0)",
      priceLineVisible: false,
      lastValueVisible: true,
    });
    area.setData(data.points.map((p) => ({ time: p.t as Time, value: p.c })));

    const volume = chart.addSeries(HistogramSeries, {
      priceScaleId: "volume",
      priceFormat: { type: "volume" },
      color: "rgba(161, 151, 194, 0.3)",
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
