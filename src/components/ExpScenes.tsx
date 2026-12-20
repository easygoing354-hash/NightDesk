"use client";

// The drawings for each EXP slide. Every scene is an SVG picture whose bars
// rise, drop or grow in turn, with the numbers written on the picture itself.

import { useEffect, useRef, type CSSProperties } from "react";
import { formatBig } from "@/lib/des";
import type { Scene, Step } from "@/lib/explainer";
import styles from "./Terminal.module.css";

const W = 640;
const H = 360;
const BASE = 300; // where bars stand
const TOP = 84; // the highest a bar reaches (room above for the big headline)

const money = (v: number) => `${v < 0 ? "−" : ""}$${formatBig(Math.abs(v))}`;
const signedMoney = (v: number) => `${v < 0 ? "−" : "+"}$${formatBig(Math.abs(v))}`;
const delay = (s: number): CSSProperties => ({ animationDelay: `${s}s` });

/** Splits a label into short lines so it fits under a bar. */
function wrap(text: string, max = 12): string[] {
  return text.split(" ").reduce<string[]>((lines, word) => {
    const lastLine = lines.at(-1);
    if (lastLine !== undefined && `${lastLine} ${word}`.length <= max) {
      return [...lines.slice(0, -1), `${lastLine} ${word}`];
    }
    return [...lines, word];
  }, []);
}

function Label({ x, y, text, className = styles.expSmall, max }: { x: number; y: number; text: string; className?: string; max?: number }) {
  return (
    <text x={x} y={y} textAnchor="middle" className={className}>
      {wrap(text, max).map((line, i) => (
        <tspan key={i} x={x} dy={i === 0 ? 0 : 16}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

/** Maps money to height, keeping room for losses below zero. */
function scale(values: number[]) {
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const span = hi - lo || 1;
  return (v: number) => BASE - ((v - lo) / span) * (BASE - TOP);
}

/** A number that counts up from zero when the scene starts. */
export function CountUp({ value, format }: { value: number; format: "money" | "perShare" | "percent" }) {
  const ref = useRef<HTMLSpanElement>(null);
  const show = (v: number) =>
    format === "money" ? money(v) : format === "perShare" ? `$${v.toFixed(2)}` : `${v.toFixed(1)}%`;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const text = (v: number) =>
      format === "money" ? money(v) : format === "perShare" ? `$${v.toFixed(2)}` : `${v.toFixed(1)}%`;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const q = Math.min(1, Math.max(0, (now - start - 250) / 1400));
      el.textContent = text(value * (1 - (1 - q) ** 3));
      if (q < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, format]);
  return <span ref={ref}>{show(value)}</span>;
}

function Intro({ scene }: { scene: Extract<Scene, { kind: "intro" }> }) {
  return (
    <div className={styles.expIntro}>
      {scene.figures.map((f, i) => (
        <div key={f.label} className={styles.expFigure} style={delay(i * 0.3)}>
          <span className={styles.statLabel}>{f.label}</span>
          <b className={f.value < 0 ? styles.down : undefined}>
            <CountUp value={f.value} format={f.format} />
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
  const y = scale(scene.bars.map((b) => b.value));
  const [before, now] = scene.bars;
  const change = before.value !== 0 ? ((now.value - before.value) / Math.abs(before.value)) * 100 : 0;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={scene.caption}>
      <line x1={60} x2={W - 60} y1={y(0)} y2={y(0)} className={styles.expAxis} />
      {scene.bars.map((b, i) => {
        const x = 150 + i * 220;
        return (
          <g key={b.label}>
            <rect
              x={x}
              y={Math.min(y(b.value), y(0))}
              width={120}
              height={Math.abs(y(0) - y(b.value))}
              className={`${i === 0 ? styles.expBarDim : styles.expBarGold} ${styles.expRise}`}
              style={delay(i * 0.5)}
            />
            <text x={x + 60} y={y(b.value) - 12} textAnchor="middle" className={`${styles.expValue} ${styles.expFade}`} style={delay(0.4 + i * 0.5)}>
              {money(b.value)}
            </text>
            <Label x={x + 60} y={y(0) + 22} text={b.label} />
          </g>
        );
      })}
      <text x={W / 2} y={44} textAnchor="middle" className={`${styles.expBig} ${change >= 0 ? styles.expUp : styles.expDown} ${styles.expFade}`} style={delay(1.3)}>
        {change >= 0 ? "▲" : "▼"} {Math.abs(change).toFixed(1)}%
      </text>
    </svg>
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
  const y = scale(levels.flatMap((l) => [l.from, l.to]));
  const slot = (W - 60) / levels.length;
  const width = Math.min(90, slot * 0.6);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={scene.caption}>
      <line x1={20} x2={W - 20} y1={y(0)} y2={y(0)} className={styles.expAxis} />
      {levels.map((l, i) => {
        const x = 30 + i * slot + (slot - width) / 2;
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
            <Label
              x={x + width / 2}
              y={Math.max(y(0), y(l.from), y(l.to)) + 20}
              text={l.step.label}
              max={Math.max(6, Math.floor(slot / 9.5))}
            />
          </g>
        );
      })}
    </svg>
  );
}

function Margins({ scene }: { scene: Extract<Scene, { kind: "margins" }> }) {
  const left = 190;
  const span = W - left - 90;
  const x = (v: number) => (Math.max(0, Math.min(100, v)) / 100) * span;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={scene.caption}>
      <rect x={left} y={30} width={14} height={14} className={styles.expBarGold} />
      <text x={left + 22} y={42} className={styles.expSmall}>
        {scene.nowLabel}
      </text>
      {scene.yearAgoLabel && (
        <>
          <rect x={left + 150} y={34} width={14} height={6} className={styles.expBarDim} />
          <text x={left + 172} y={42} className={styles.expSmall}>
            {scene.yearAgoLabel}
          </text>
        </>
      )}
      {scene.rows.map((r, i) => {
        const top = 90 + i * 85;
        return (
          <g key={r.label}>
            <text x={left - 16} y={top + 18} textAnchor="end" className={styles.expLabel}>
              {r.label}
            </text>
            <rect x={left} y={top} width={span} height={26} className={styles.expTrack} />
            <rect x={left} y={top} width={x(r.now)} height={26} className={`${styles.expBarGold} ${styles.expGrow}`} style={delay(i * 0.4)} />
            {r.yearAgo !== null && (
              <rect x={left} y={top + 32} width={x(r.yearAgo)} height={7} className={`${styles.expBarDim} ${styles.expGrow}`} style={delay(i * 0.4 + 0.2)} />
            )}
            <text x={left + x(r.now) + 10} y={top + 19} className={`${styles.expValue} ${styles.expFade}`} style={delay(i * 0.4 + 0.6)}>
              {r.now.toFixed(1)}%
            </text>
            {r.yearAgo !== null && (
              <text x={left + x(r.yearAgo) + 10} y={top + 40} className={`${styles.expSmall} ${styles.expFade}`} style={delay(i * 0.4 + 0.7)}>
                {r.yearAgo.toFixed(1)}%
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function Beat({ scene }: { scene: Extract<Scene, { kind: "beat" }> }) {
  const y = scale([scene.actual, scene.estimate]);
  const good = scene.verdict !== "Miss";
  const bars = [
    { label: "Expected", value: scene.estimate, className: styles.expBarOutline },
    { label: "Reported", value: scene.actual, className: good ? styles.expBarUp : styles.expBarDown },
  ];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={scene.caption}>
      <line x1={60} x2={400} y1={y(0)} y2={y(0)} className={styles.expAxis} />
      {bars.map((b, i) => {
        const x = 90 + i * 160;
        return (
          <g key={b.label}>
            <rect
              x={x}
              y={Math.min(y(b.value), y(0))}
              width={100}
              height={Math.abs(y(0) - y(b.value))}
              className={`${b.className} ${styles.expRise}`}
              style={delay(i * 0.7)}
            />
            <text x={x + 50} y={y(b.value) - 12} textAnchor="middle" className={`${styles.expValue} ${styles.expFade}`} style={delay(0.4 + i * 0.7)}>
              ${b.value.toFixed(2)}
            </text>
            <Label x={x + 50} y={y(0) + 22} text={`${b.label} EPS`} />
          </g>
        );
      })}
      <text x={520} y={190} textAnchor="middle" className={`${styles.expVerdict} ${scene.verdict === "In line" ? styles.expVerdictLong : ""} ${good ? styles.expUp : styles.expDown} ${styles.expStamp}`} style={delay(1.6)}>
        {scene.verdict.toUpperCase()}
      </text>
    </svg>
  );
}

function Trend({ scene }: { scene: Extract<Scene, { kind: "trend" }> }) {
  const values = [...scene.revenue, ...scene.netIncome].filter((v): v is number => v !== null);
  const y = scale(values);
  const slot = (W - 60) / scene.labels.length;
  const width = slot * 0.6;
  const cx = (i: number) => 30 + i * slot + slot / 2;
  const points = scene.netIncome
    .map((v, i) => (v === null ? null : `${cx(i)},${y(v)}`))
    .filter(Boolean)
    .join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={scene.caption}>
      <line x1={20} x2={W - 20} y1={y(0)} y2={y(0)} className={styles.expAxis} />
      {scene.revenue.map((v, i) =>
        v === null ? null : (
          <g key={scene.labels[i]}>
            <rect
              x={cx(i) - width / 2}
              y={Math.min(y(v), y(0))}
              width={width}
              height={Math.abs(y(0) - y(v))}
              className={`${i === scene.revenue.length - 1 ? styles.expBarGold : styles.expBarDim} ${styles.expRise}`}
              style={delay(i * 0.18)}
            />
            <text x={cx(i)} y={y(v) - 8} textAnchor="middle" className={`${styles.expTiny} ${styles.expFade}`} style={delay(i * 0.18 + 0.3)}>
              {money(v)}
            </text>
            <Label x={cx(i)} y={y(0) + 20} text={scene.labels[i]} max={6} />
          </g>
        ),
      )}
      <polyline points={points} pathLength={1} className={`${styles.expLine} ${styles.expDraw}`} style={delay(1.6)} />
      {scene.netIncome.map((v, i) =>
        v === null ? null : (
          <circle key={i} cx={cx(i)} cy={y(v)} r={4.5} className={`${styles.expDot} ${styles.expFade}`} style={delay(1.6 + i * 0.12)} />
        ),
      )}
      <rect x={40} y={22} width={14} height={14} className={styles.expBarDim} />
      <text x={62} y={34} className={styles.expSmall}>
        Sales
      </text>
      <line x1={130} x2={154} y1={29} y2={29} className={styles.expLine} />
      <circle cx={142} cy={29} r={4} className={styles.expDot} />
      <text x={162} y={34} className={styles.expSmall}>
        Profit
      </text>
    </svg>
  );
}

function Deals({ scene }: { scene: Extract<Scene, { kind: "deals" }> }) {
  const years = scene.years;
  const any = years.some((y) => y.value > 0);
  const top = Math.max(...years.map((y) => y.value), 1);
  const y = (v: number) => 200 - (Math.max(0, v) / top) * 130;
  const slot = Math.min(170, (W - 60) / Math.max(years.length, 1));
  const left = (W - slot * years.length) / 2;
  const width = slot * 0.55;
  return (
    <div className={styles.expDealsScene}>
      <svg viewBox={`0 0 ${W} 250`} role="img" aria-label={scene.caption}>
        <text x={30} y={30} className={styles.expLabel}>
          Cash paid for other companies, each fiscal year
        </text>
        <line x1={20} x2={W - 20} y1={200} y2={200} className={styles.expAxis} />
        {any ? (
          years.map((yr, i) => {
            const cx = left + i * slot + slot / 2;
            return (
              <g key={yr.label}>
                <rect
                  x={cx - width / 2}
                  y={y(yr.value)}
                  width={width}
                  height={200 - y(yr.value)}
                  className={`${yr.partial ? styles.expBarDim : styles.expBarGold} ${styles.expRise}`}
                  style={delay(i * 0.35)}
                />
                <text x={cx} y={y(yr.value) - 10} textAnchor="middle" className={`${styles.expValue} ${styles.expFade}`} style={delay(i * 0.35 + 0.4)}>
                  {money(yr.value)}
                </text>
                <Label x={cx} y={222} text={yr.label} max={14} />
              </g>
            );
          })
        ) : (
          <text x={W / 2} y={130} textAnchor="middle" className={`${styles.expValue} ${styles.expFade}`}>
            {years.length === 0 ? "Not reported as its own line" : "No cash spent on acquisitions"}
          </text>
        )}
      </svg>
      {scene.deals.length > 0 && (
        <ul className={styles.expDeals}>
          {scene.deals.map((d) => (
            <li key={d.url}>
              <a className={styles.link} href={d.url} target="_blank" rel="noreferrer">
                Completed deal filed {d.date} (SEC 8-K) ↗
              </a>
            </li>
          ))}
        </ul>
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
