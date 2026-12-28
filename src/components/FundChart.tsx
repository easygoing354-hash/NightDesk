"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Series } from "@/lib/charts";
import styles from "./Terminal.module.css";

export interface ChartSeries {
  name: string;
  color: string;
  values: Series;
  kind: "bar" | "line" | "dot";
  /** Bars with the same stack name sit on top of each other; others stand side by side. */
  stack?: string;
}

const H = 270;
const PAD = { left: 58, right: 10, top: 12, bottom: 44 };

/** Round axis steps: 1, 2, 2.5 or 5 times a power of ten. */
export function niceStep(range: number, ticks: number): number {
  const raw = range / ticks;
  const power = 10 ** Math.floor(Math.log10(raw));
  const unit = raw / power;
  const nice = unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 2.5 ? 2.5 : unit <= 5 ? 5 : 10;
  return nice * power;
}

/**
 * A quarterly chart: bars, lines or dots over five years of quarters, with a
 * hover read-out. `connect` draws a line between the first two series' dots.
 */
export function FundChart({
  labels,
  series,
  format,
  reference,
  connect,
  legend = series.length > 1,
  empty = "Not reported in this company's filings.",
}: {
  /** "Q3 FY2026" for each quarter, oldest first. */
  labels: string[];
  series: ChartSeries[];
  format: (value: number) => string;
  /** A dashed level across the chart, e.g. a median. */
  reference?: { value: number; label: string } | null;
  connect?: boolean;
  /** A key under the chart; on by default for two or more series. */
  legend?: boolean;
  /** Shown when there is nothing to draw. */
  empty?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  // Drawn at the size it's shown, so text stays the same size in every card.
  const box = useRef<HTMLDivElement>(null);
  const [W, setWidth] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(260, Math.round(entry.contentRect.width))));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const n = labels.length;
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const slot = plotW / Math.max(n, 1);

  // Stack bars and find the range the axis needs.
  const stacks = [...new Set(series.filter((s) => s.kind === "bar").map((s) => s.stack ?? s.name))];
  const all: number[] = [];
  for (const stack of stacks) {
    labels.forEach((_, i) => {
      let up = 0;
      let down = 0;
      for (const s of series.filter((x) => x.kind === "bar" && (x.stack ?? x.name) === stack)) {
        const v = s.values[i] ?? 0;
        if (v >= 0) up += v;
        else down += v;
      }
      all.push(up, down);
    });
  }
  for (const s of series) if (s.kind !== "bar") for (const v of s.values) if (v !== null) all.push(v);
  if (reference) all.push(reference.value);

  const hasData = series.some((s) => s.values.some((v) => v !== null));
  const minData = Math.min(0, ...all);
  const maxData = Math.max(0, ...all);
  const lineOnly = series.every((s) => s.kind !== "bar");
  // Lines and dots needn't start at zero (current assets of $7B–$15B), bars must.
  const low = lineOnly && minData >= 0 ? Math.min(...all.filter((v) => v !== 0), maxData) : minData;
  const step = niceStep(Math.max(maxData - low, Math.abs(maxData) * 0.1, 1e-9), 5);
  const yMin = lineOnly && minData >= 0 ? Math.max(0, Math.floor(low / step) * step - step) : Math.floor(minData / step) * step;
  const yMax = Math.ceil(maxData / step) * step || step;
  const y = (v: number) => PAD.top + plotH - ((v - yMin) / (yMax - yMin)) * plotH;
  const x = (i: number) => PAD.left + slot * i + slot / 2;
  const ticks: number[] = [];
  for (let v = yMin; v <= yMax + step / 2; v += step) ticks.push(v);

  const barWidth = (slot * 0.72) / Math.max(stacks.length, 1);
  // Too narrow for "Q1 Q2…" under every bar: years only.
  // "Q1" is about 15 pixels wide at 12px, so it needs a 22-pixel slot.
  const quarterNames = slot >= 22;

  // Fiscal years under their quarters.
  const years: { label: string; from: number; to: number }[] = [];
  labels.forEach((label, i) => {
    const year = label.split(" ")[1]?.replace("FY", "") ?? "";
    const lastYear = years.at(-1);
    if (lastYear && lastYear.label === year) lastYear.to = i;
    else years.push({ label: year, from: i, to: i });
  });

  return (
    <div ref={box} className={styles.fundChart} onMouseLeave={() => setHover(null)}>
      {!hasData ? (
        <p className={styles.fundEmpty}>{empty}</p>
      ) : (
        <>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={series.map((s) => s.name).join(", ")}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className={styles.fundGrid} />
              <text x={PAD.left - 6} y={y(t) + 3} textAnchor="end" className={styles.fundAxis}>
                {format(t)}
              </text>
            </g>
          ))}
          <line x1={PAD.left} x2={PAD.left} y1={PAD.top} y2={PAD.top + plotH} className={styles.fundBase} />
          <line x1={PAD.left} x2={W - PAD.right} y1={y(0 < yMin ? yMin : 0)} y2={y(0 < yMin ? yMin : 0)} className={styles.fundBase} />

          {hover !== null && (
            <rect x={x(hover) - slot / 2} y={PAD.top} width={slot} height={plotH} className={styles.fundHoverBand} />
          )}

          {stacks.map((stack, k) => {
            let ups = labels.map(() => 0);
            let downs = labels.map(() => 0);
            return series
              .filter((s) => s.kind === "bar" && (s.stack ?? s.name) === stack)
              .map((s) => {
                const rects = s.values.map((v, i) => {
                  if (v === null || v === 0) return null;
                  const from = v >= 0 ? ups[i] : downs[i];
                  const to = from + v;
                  const left = x(i) - (barWidth * stacks.length) / 2 + barWidth * k + 1;
                  return (
                    <rect
                      key={i}
                      x={left}
                      width={Math.max(barWidth - 2, 1)}
                      y={Math.min(y(from), y(to))}
                      height={Math.max(Math.abs(y(from) - y(to)), 1)}
                      rx={1.5}
                      fill={s.color}
                      opacity={hover === null || hover === i ? 1 : 0.55}
                    />
                  );
                });
                ups = ups.map((u, i) => u + Math.max(s.values[i] ?? 0, 0));
                downs = downs.map((d, i) => d + Math.min(s.values[i] ?? 0, 0));
                return <g key={s.name}>{rects}</g>;
              });
          })}

          {connect && series.length >= 2 &&
            labels.map((_, i) => {
              const a = series[0].values[i];
              const b = series[1].values[i];
              return a === null || b === null ? null : (
                <line key={i} x1={x(i)} x2={x(i)} y1={y(a)} y2={y(b)} className={styles.fundConnector} />
              );
            })}

          {series
            .filter((s) => s.kind !== "bar")
            .map((s) => {
              const points = s.values.map((v, i) => (v === null ? null : ([x(i), y(v)] as const)));
              const path = points
                .map((p, i) => (p ? `${i === 0 || !points[i - 1] ? "M" : "L"}${p[0]},${p[1]}` : ""))
                .join(" ");
              return (
                <g key={s.name}>
                  {s.kind === "line" && <path d={path} fill="none" stroke={s.color} strokeWidth={2} />}
                  {points.map((p, i) =>
                    p ? (
                      <rect
                        key={i}
                        x={p[0] - 4.5}
                        y={p[1] - 4.5}
                        width={9}
                        height={9}
                        transform={`rotate(45 ${p[0]} ${p[1]})`}
                        fill={s.color}
                        stroke="#0a0614"
                        strokeWidth={1.5}
                      />
                    ) : null,
                  )}
                </g>
              );
            })}

          {reference && (
            <g>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={y(reference.value)}
                y2={y(reference.value)}
                className={styles.fundReference}
              />
              <text x={PAD.left + plotW / 2} y={y(reference.value) - 5} textAnchor="middle" className={styles.fundReferenceText}>
                {reference.label}
              </text>
            </g>
          )}

          {quarterNames &&
            labels.map((label, i) => (
              <text key={label} x={x(i)} y={PAD.top + plotH + 14} textAnchor="middle" className={styles.fundAxis}>
                {label.split(" ")[0]}
              </text>
            ))}
          {years.map((yr) => (
            <g key={`${yr.label}-${yr.from}`}>
              <text x={(x(yr.from) + x(yr.to)) / 2} y={PAD.top + plotH + (quarterNames ? 32 : 18)} textAnchor="middle" className={styles.fundYear}>
                {yr.label}
              </text>
              {yr.from > 0 && (
                <line
                  x1={x(yr.from) - slot / 2}
                  x2={x(yr.from) - slot / 2}
                  y1={PAD.top + plotH}
                  y2={PAD.top + plotH + 22}
                  className={styles.fundBase}
                />
              )}
            </g>
          ))}

          {labels.map((label, i) => (
            <rect
              key={label}
              x={x(i) - slot / 2}
              y={PAD.top}
              width={slot}
              height={plotH + 30}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
              onClick={() => setHover(i)}
            />
          ))}
        </svg>

        {hover !== null && (
          <div
            className={styles.fundTip}
            style={{ left: `${(x(hover) / W) * 100}%`, transform: `translateX(${hover > n / 2 ? "-105%" : "5%"})` }}
          >
            <div className={styles.fundTipTitle}>{labels[hover]}</div>
            {series.map((s) => (
              <div key={s.name} className={styles.fundTipRow}>
                <span className={styles.fundSwatch} style={{ background: s.color }} />
                {s.name}
                <b>{s.values[hover] === null ? "—" : format(s.values[hover]!)}</b>
              </div>
            ))}
          </div>
        )}
        {legend && (
          <div className={styles.fundLegend}>
            {series.map((s) => (
              <span key={s.name}>
                <span className={styles.fundSwatch} style={{ background: s.color }} />
                {s.name}
              </span>
            ))}
          </div>
        )}
        </>
      )}
    </div>
  );
}

/** A chart's frame: title, switches, a "?" note, the chart and its key numbers. */
export function ChartCard({
  title,
  controls,
  help,
  stats,
  children,
}: {
  title: string;
  controls?: ReactNode;
  help: string;
  stats?: [string, string][];
  children: ReactNode;
}) {
  const [helpOpen, setHelpOpen] = useState(false);
  return (
    <section className={styles.chartCard}>
      <header className={styles.chartCardTop}>
        <h3>{title}</h3>
        <div className={styles.chartCardControls}>
          {controls}
          <button
            type="button"
            className={styles.chartHelpButton}
            aria-label={`What is ${title}?`}
            aria-expanded={helpOpen}
            onClick={() => setHelpOpen(!helpOpen)}
          >
            ?
          </button>
        </div>
      </header>
      {helpOpen && <p className={styles.chartHelp}>{help}</p>}
      <div className={styles.chartCardBody}>
        <div className={styles.chartCardPlot}>{children}</div>
        {stats && stats.length > 0 && (
          <dl className={styles.chartStats}>
            {stats.map(([name, value]) => (
              <div key={name} className={name.startsWith("§") ? styles.chartStatsHeading : undefined}>
                <dt>{name.replace("§", "")}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}

/** Small switch buttons in a chart's title bar. */
export function ChartSwitch<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string; color?: string }[];
  value: T | T[];
  onChange: (value: T) => void;
  label: string;
}) {
  const on = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v);
  return (
    <div className={styles.chartSwitch} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={on(o.value)}
          className={on(o.value) ? styles.chartSwitchOn : undefined}
          style={o.color ? { color: o.color } : undefined}
          onClick={() => onChange(o.value)}
        >
          {o.color && <span className={styles.fundSwatch} style={{ background: on(o.value) ? o.color : "transparent", borderColor: o.color }} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}
