"use client";

// The drawings for each EXP slide. Every scene is an SVG picture whose bars
// rise, drop or grow in turn, with the numbers written on the picture itself.
// Each picture is drawn to the size of its box in screen pixels, so it fills
// the room on the slide and every label shows at its real size (14px or more).

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { formatBig } from "@/lib/des";
import type { Scene, Step } from "@/lib/explainer";
import styles from "./Terminal.module.css";

/** The drawing's size in screen pixels: each picture is drawn to fit its box exactly. */
interface Box {
  w: number;
  h: number;
}

// Text sizes are real screen pixels (the drawing is never scaled), see .expSmall etc.
const CHAR = 8.4; // width of one 14px IBM Plex Mono character
const LINE = 17; // line spacing of a wrapped 14px label
/** Room under the axis for a label of `lines` lines. */
const labelRoom = (lines: number) => 26 + (lines - 1) * LINE;

const money = (v: number) => `${v < 0 ? "−" : ""}$${formatBig(Math.abs(v))}`;
const signedMoney = (v: number) => `${v < 0 ? "−" : "+"}$${formatBig(Math.abs(v))}`;
const delay = (s: number): CSSProperties => ({ animationDelay: `${s}s` });

/** Splits a label into short lines so it fits under a bar. */
function wrap(text: string, max = 12): string[] {
  // A word too long for one line breaks after its hyphens ("2024-12-31" → "2024-" "12-31").
  const words = text
    .split(" ")
    .flatMap((w) => (w.length > max && w.includes("-") ? w.split(/(?<=-)/) : [w]));
  return words.reduce<string[]>((lines, word) => {
    const lastLine = lines.at(-1);
    const joined = lastLine?.endsWith("-") ? `${lastLine}${word}` : `${lastLine} ${word}`;
    if (lastLine !== undefined && joined.length <= max) {
      return [...lines.slice(0, -1), joined];
    }
    return [...lines, word];
  }, []);
}

/** How many characters fit across `width` pixels (at least 4). */
const fits = (width: number) => Math.max(4, Math.floor(width / CHAR));
/** The most lines any of these labels wraps to. */
const mostLines = (labels: string[], max: number) => Math.max(1, ...labels.map((l) => wrap(l, max).length));

function Label({ x, y, text, className = styles.expSmall, max }: { x: number; y: number; text: string; className?: string; max?: number }) {
  return (
    <text x={x} y={y} textAnchor="middle" className={className}>
      {wrap(text, max).map((line, i) => (
        <tspan key={i} x={x} dy={i === 0 ? 0 : LINE}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

/** Maps money to height between `top` and `base`, keeping room for losses below zero. */
function scale(values: number[], top: number, base: number) {
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const span = hi - lo || 1;
  return (v: number) => base - ((v - lo) / span) * (base - top);
}

/**
 * An SVG that fills its box and is drawn in screen pixels, so it uses all the
 * room on the slide and its labels keep their size. Drawn once the box is known.
 */
function Picture({ label, children }: { label: string; children: (box: Box) => ReactNode }) {
  const ref = useRef<SVGSVGElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Reports the first size straight away (before the slide is painted), then any change.
    const observer = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      const w = Math.round(r.width);
      const h = Math.round(r.height);
      setBox((b) => (b && b.w === w && b.h === h ? b : w > 0 && h > 0 ? { w, h } : b));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <svg ref={ref} viewBox={box ? `0 0 ${box.w} ${box.h}` : undefined} role="img" aria-label={label}>
      {box && children(box)}
    </svg>
  );
}

/** A headline number, written in full straight away (no count-up). */
function figureText(value: number, format: "money" | "perShare" | "percent"): string {
  return format === "money" ? money(value) : format === "perShare" ? `$${value.toFixed(2)}` : `${value.toFixed(1)}%`;
}

function Intro({ scene }: { scene: Extract<Scene, { kind: "intro" }> }) {
  return (
    <div className={styles.expIntro}>
      {scene.figures.map((f, i) => (
        <div key={f.label} className={styles.expFigure} style={delay(i * 0.1)}>
          <span className={styles.statLabel}>{f.label}</span>
          <b className={f.value < 0 ? styles.down : undefined}>
            {figureText(f.value, f.format)}
          </b>
          {f.change !== null && (
            <span className={f.change >= 0 ? styles.up : styles.down}>
              {f.change >= 0 ? "▲" : "▼"} {Math.abs(f.change).toFixed(1)}% vs a year before
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

function Growth({ scene }: { scene: Extract<Scene, { kind: "growth" }> }) {
  const [before, now] = scene.bars;
  const change = before.value !== 0 ? ((now.value - before.value) / Math.abs(before.value)) * 100 : 0;
  return (
    <Picture label={scene.caption}>
      {({ w: W, h: H }) => {
        const barW = Math.max(60, Math.min(150, W * 0.2));
        const max = fits(barW + 40);
        const base = H - labelRoom(mostLines(scene.bars.map((b) => b.label), max));
        const y = scale(scene.bars.map((b) => b.value), 84, base);
        return (
          <>
            <line x1={W * 0.08} x2={W * 0.92} y1={y(0)} y2={y(0)} className={styles.expAxis} />
            {scene.bars.map((b, i) => {
              const cx = W * (i === 0 ? 0.32 : 0.68);
              return (
                <g key={b.label}>
                  <rect
                    x={cx - barW / 2}
                    y={Math.min(y(b.value), y(0))}
                    width={barW}
                    height={Math.abs(y(0) - y(b.value))}
                    className={`${i === 0 ? styles.expBarDim : styles.expBarGold} ${styles.expRise}`}
                    style={delay(i * 0.5)}
                  />
                  <text x={cx} y={y(b.value) - 12} textAnchor="middle" className={`${styles.expValue} ${styles.expFade}`} style={delay(0.4 + i * 0.5)}>
                    {money(b.value)}
                  </text>
                  <Label x={cx} y={y(0) + 22} text={b.label} max={max} />
                </g>
              );
            })}
            <text x={W / 2} y={44} textAnchor="middle" className={`${styles.expBig} ${change >= 0 ? styles.expUp : styles.expDown} ${styles.expFade}`} style={delay(1.3)}>
              {change >= 0 ? "▲" : "▼"} {Math.abs(change).toFixed(1)}%
            </text>
          </>
        );
      }}
    </Picture>
  );
}

/** Bars that walk from one total to the next: sales → costs → profit, or cash in → spent → left. */
function Steps({ scene }: { scene: Extract<Scene, { kind: "steps" }> }) {
  const levels: { from: number; to: number; step: Step }[] = scene.steps.reduce<
    { from: number; to: number; step: Step }[]
  >((acc, step) => {
    const running = acc.at(-1)?.to ?? 0;
    return [...acc, step.total ? { from: 0, to: step.value, step } : { from: running, to: running + step.value, step }];
  }, []);
  return (
    <Picture label={scene.caption}>
      {({ w: W, h: H }) => {
        const slot = (W - 40) / levels.length;
        const width = Math.min(110, slot * 0.6);
        const max = fits(slot - 6);
        const base = H - labelRoom(mostLines(levels.map((l) => l.step.label), max));
        const y = scale(levels.flatMap((l) => [l.from, l.to]), 36, base);
        return (
          <>
            <line x1={10} x2={W - 10} y1={y(0)} y2={y(0)} className={styles.expAxis} />
            {levels.map((l, i) => {
              const x = 20 + i * slot + (slot - width) / 2;
              const top = Math.min(y(l.from), y(l.to));
              const falling = !l.step.total && l.step.value < 0;
              const tone = l.step.total
                ? l.to < 0
                  ? styles.expBarDown
                  : styles.expBarGold
                : falling
                  ? styles.expBarDown
                  : styles.expBarUp;
              const next = levels[i + 1];
              return (
                <g key={l.step.label}>
                  <rect
                    x={x}
                    y={top}
                    width={width}
                    height={Math.max(2, Math.abs(y(l.from) - y(l.to)))}
                    className={`${tone} ${falling ? styles.expDrop : styles.expRise}`}
                    style={delay(i * 0.45)}
                  />
                  {next && !next.step.total && (
                    <line
                      x1={x + width}
                      x2={x + slot}
                      y1={y(l.to)}
                      y2={y(l.to)}
                      className={`${styles.expConnector} ${styles.expFade}`}
                      style={delay(i * 0.45 + 0.3)}
                    />
                  )}
                  <text
                    x={x + width / 2}
                    y={top - 10}
                    textAnchor="middle"
                    className={`${l.step.total ? styles.expValue : styles.expSmallValue} ${styles.expFade}`}
                    style={delay(i * 0.45 + 0.3)}
                  >
                    {l.step.total ? money(l.step.value) : signedMoney(l.step.value)}
                  </text>
                  <Label x={x + width / 2} y={Math.max(y(0), y(l.from), y(l.to)) + 22} text={l.step.label} max={max} />
                </g>
              );
            })}
          </>
        );
      }}
    </Picture>
  );
}

function Margins({ scene }: { scene: Extract<Scene, { kind: "margins" }> }) {
  return (
    <Picture label={scene.caption}>
      {({ w: W, h: H }) => {
        const left = 190;
        const span = W - left - 80;
        const x = (v: number) => (Math.max(0, Math.min(100, v)) / 100) * span;
        const rowH = (H - 44) / Math.max(1, scene.rows.length);
        const bar = Math.max(14, Math.min(26, rowH - 30));
        return (
          <>
            <rect x={left} y={10} width={14} height={14} className={styles.expBarGold} />
            <text x={left + 22} y={22} className={styles.expSmall}>
              {scene.nowLabel}
            </text>
            {scene.yearAgoLabel && (
              <>
                <rect x={left + 150} y={14} width={14} height={6} className={styles.expBarDim} />
                <text x={left + 172} y={22} className={styles.expSmall}>
                  {scene.yearAgoLabel}
                </text>
              </>
            )}
            {scene.rows.map((r, i) => {
              const top = 44 + i * rowH + Math.max(0, (rowH - bar - 26) / 2);
              const mid = top + bar / 2 + 6;
              return (
                <g key={r.label}>
                  <text x={left - 16} y={mid} textAnchor="end" className={styles.expLabel}>
                    {r.label}
                  </text>
                  <rect x={left} y={top} width={span} height={bar} className={styles.expTrack} />
                  <rect x={left} y={top} width={x(r.now)} height={bar} className={`${styles.expBarGold} ${styles.expGrow}`} style={delay(i * 0.4)} />
                  {r.yearAgo !== null && (
                    <rect x={left} y={top + bar + 6} width={x(r.yearAgo)} height={7} className={`${styles.expBarDim} ${styles.expGrow}`} style={delay(i * 0.4 + 0.2)} />
                  )}
                  <text x={left + x(r.now) + 10} y={mid} className={`${styles.expValue} ${styles.expFade}`} style={delay(i * 0.4 + 0.6)}>
                    {r.now.toFixed(1)}%
                  </text>
                  {r.yearAgo !== null && (
                    <text x={left + x(r.yearAgo) + 10} y={top + bar + 16} className={`${styles.expSmall} ${styles.expFade}`} style={delay(i * 0.4 + 0.7)}>
                      {r.yearAgo.toFixed(1)}%
                    </text>
                  )}
                </g>
              );
            })}
          </>
        );
      }}
    </Picture>
  );
}

function Beat({ scene }: { scene: Extract<Scene, { kind: "beat" }> }) {
  const good = scene.verdict !== "Miss";
  const bars = [
    { label: "Expected EPS", value: scene.estimate, className: styles.expBarOutline },
    { label: "Reported EPS", value: scene.actual, className: good ? styles.expBarUp : styles.expBarDown },
  ];
  return (
    <Picture label={scene.caption}>
      {({ w: W, h: H }) => {
        const sx = W / 640;
        const barW = Math.min(130, 100 * sx);
        const max = fits(barW + 50);
        const base = H - labelRoom(mostLines(bars.map((b) => b.label), max));
        const y = scale([scene.actual, scene.estimate], 44, base);
        return (
          <>
            <line x1={60 * sx} x2={400 * sx} y1={y(0)} y2={y(0)} className={styles.expAxis} />
            {bars.map((b, i) => {
              const cx = (140 + i * 160) * sx;
              return (
                <g key={b.label}>
                  <rect
                    x={cx - barW / 2}
                    y={Math.min(y(b.value), y(0))}
                    width={barW}
                    height={Math.abs(y(0) - y(b.value))}
                    className={`${b.className} ${styles.expRise}`}
                    style={delay(i * 0.7)}
                  />
                  <text x={cx} y={y(b.value) - 12} textAnchor="middle" className={`${styles.expValue} ${styles.expFade}`} style={delay(0.4 + i * 0.7)}>
                    ${b.value.toFixed(2)}
                  </text>
                  <Label x={cx} y={y(0) + 22} text={b.label} max={max} />
                </g>
              );
            })}
            <text x={W - 6} y={H / 2 + 20} textAnchor="end" className={`${styles.expVerdict} ${scene.verdict === "In line" ? styles.expVerdictLong : ""} ${good ? styles.expUp : styles.expDown} ${styles.expStamp}`} style={delay(1.6)}>
              {scene.verdict.toUpperCase()}
            </text>
          </>
        );
      }}
    </Picture>
  );
}

function Trend({ scene }: { scene: Extract<Scene, { kind: "trend" }> }) {
  const values = [...scene.revenue, ...scene.netIncome].filter((v): v is number => v !== null);
  return (
    <Picture label={scene.caption}>
      {({ w: W, h: H }) => {
        const n = scene.labels.length;
        const slot = (W - 40) / n;
        const width = slot * 0.6;
        const max = fits(slot - 4);
        const base = H - labelRoom(mostLines(scene.labels, max));
        const y = scale(values, 58, base);
        const cx = (i: number) => 20 + i * slot + slot / 2;
        // Each sales number needs about 7 characters of room; when the bars are
        // too close for that, every other one is written (always the latest).
        const everyOther = slot < 7 * CHAR;
        const points = scene.netIncome
          .map((v, i) => (v === null ? null : `${cx(i)},${y(v)}`))
          .filter(Boolean)
          .join(" ");
        return (
          <>
            <line x1={10} x2={W - 10} y1={y(0)} y2={y(0)} className={styles.expAxis} />
            {scene.revenue.map((v, i) =>
              v === null ? null : (
                <g key={scene.labels[i]}>
                  <rect
                    x={cx(i) - width / 2}
                    y={Math.min(y(v), y(0))}
                    width={width}
                    height={Math.abs(y(0) - y(v))}
                    className={`${i === n - 1 ? styles.expBarGold : styles.expBarDim} ${styles.expRise}`}
                    style={delay(i * 0.18)}
                  />
                  {(!everyOther || (n - 1 - i) % 2 === 0) && (
                    <text x={cx(i)} y={y(v) - 8} textAnchor="middle" className={`${styles.expTiny} ${styles.expFade}`} style={delay(i * 0.18 + 0.3)}>
                      {money(v)}
                    </text>
                  )}
                  <Label x={cx(i)} y={y(0) + 22} text={scene.labels[i]} max={max} />
                </g>
              ),
            )}
            <polyline points={points} pathLength={1} className={`${styles.expLine} ${styles.expDraw}`} style={delay(1.6)} />
            {scene.netIncome.map((v, i) =>
              v === null ? null : (
                <circle key={i} cx={cx(i)} cy={y(v)} r={4.5} className={`${styles.expDot} ${styles.expFade}`} style={delay(1.6 + i * 0.12)} />
              ),
            )}
            <rect x={30} y={10} width={14} height={14} className={styles.expBarDim} />
            <text x={52} y={22} className={styles.expSmall}>
              Sales
            </text>
            <line x1={120} x2={144} y1={17} y2={17} className={styles.expLine} />
            <circle cx={132} cy={17} r={4} className={styles.expDot} />
            <text x={152} y={22} className={styles.expSmall}>
              Profit
            </text>
          </>
        );
      }}
    </Picture>
  );
}

function Deals({ scene }: { scene: Extract<Scene, { kind: "deals" }> }) {
  const years = scene.years;
  const any = years.some((y) => y.value > 0);
  const top = Math.max(...years.map((y) => y.value), 1);
  return (
    <div className={styles.expDealsScene}>
      <Picture label={scene.caption}>
        {({ w: W, h: H }) => {
          const slot = Math.min(190, (W - 40) / Math.max(years.length, 1));
          const left = (W - slot * years.length) / 2;
          const width = slot * 0.55;
          const max = fits(slot - 6);
          const base = H - labelRoom(mostLines(years.map((yr) => yr.label), max));
          const y = (v: number) => base - (Math.max(0, v) / top) * (base - 66);
          return (
            <>
              <text x={20} y={22} className={styles.expLabel}>
                Cash paid for other companies, each fiscal year
              </text>
              <line x1={10} x2={W - 10} y1={base} y2={base} className={styles.expAxis} />
              {any ? (
                years.map((yr, i) => {
                  const cx = left + i * slot + slot / 2;
                  return (
                    <g key={yr.label}>
                      <rect
                        x={cx - width / 2}
                        y={y(yr.value)}
                        width={width}
                        height={base - y(yr.value)}
                        className={`${yr.partial ? styles.expBarDim : styles.expBarGold} ${styles.expRise}`}
                        style={delay(i * 0.35)}
                      />
                      <text x={cx} y={y(yr.value) - 10} textAnchor="middle" className={`${styles.expValue} ${styles.expFade}`} style={delay(i * 0.35 + 0.4)}>
                        {money(yr.value)}
                      </text>
                      <Label x={cx} y={base + 22} text={yr.label} max={max} />
                    </g>
                  );
                })
              ) : (
                <text x={W / 2} y={H / 2} textAnchor="middle" className={`${styles.expValue} ${styles.expFade}`}>
                  {years.length === 0 ? "Not reported as its own line" : "No cash spent on acquisitions"}
                </text>
              )}
            </>
          );
        }}
      </Picture>
      {scene.deals.length > 0 && (
        <p className={styles.expDeals}>
          <span>Deal notices (8-K):</span>
          {scene.deals.map((d) => (
            <a
              key={d.url}
              className={styles.link}
              href={d.url}
              target="_blank"
              rel="noreferrer"
              aria-label={`Completed deal filed ${d.date} (SEC 8-K)`}
            >
              {d.date} ↗
            </a>
          ))}
        </p>
      )}
    </div>
  );
}

export function SceneView({ scene }: { scene: Scene }) {
  switch (scene.kind) {
    case "intro":
      return <Intro scene={scene} />;
    case "growth":
      return <Growth scene={scene} />;
    case "steps":
      return <Steps scene={scene} />;
    case "margins":
      return <Margins scene={scene} />;
    case "beat":
      return <Beat scene={scene} />;
    case "trend":
      return <Trend scene={scene} />;
    case "deals":
      return <Deals scene={scene} />;
  }
}
