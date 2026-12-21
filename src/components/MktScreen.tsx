"use client";

import { useState } from "react";
import { formatPrice, formatSigned } from "@/lib/des";
import { byChange, vixColourValue, type MarketQuote, type Movers, type VixQuote } from "@/lib/mkt";
import { Flash } from "./Flash";
import { ErrorPanel, LoadingPanel, ScreenTags, directionClass } from "./ScreenParts";
import styles from "./Terminal.module.css";
import { useApi } from "./useApi";

type Open = (command: string) => void;

const pct = (v: number | null) => formatSigned(v, "%");

/** MKT: indices and big ETFs, the 11 sectors, and today's biggest movers. */
export function MktScreen({ onOpen }: { onOpen: Open }) {
  const state = useApi<{ indices: MarketQuote[]; sectors: MarketQuote[]; vix: VixQuote | null }>(
    "/api/mkt",
    60_000,
  );
  const [tab, setTab] = useState<"sectors" | "movers">("sectors");

  if (state.status === "loading") return <LoadingPanel what="the market" />;
  if (state.status === "error") return <ErrorPanel title="MKT" message={state.message} />;

  return (
    <div className={styles.screen}>
      <ScreenTags parts={["MKT", "Market", "US"]} />

      <h2 className={styles.sectionTitle}>Indices &amp; big ETFs</h2>
      <div className={styles.mktTiles}>
        {state.data.indices.map((q, i) => [
          // The VIX sits right after the five big US indices.
          i === 5 && state.data.vix && <VixTile key="vix" vix={state.data.vix} />,
          <button key={q.symbol} className={styles.mktTile} onClick={() => onOpen(`${q.symbol} DES`)}>
            <span className={styles.mktTileName}>{q.name}</span>
            <span className={styles.mktTileRow}>
              <span className={styles.accent}>{q.symbol}</span>
              <Flash value={q.price} className={styles.mktTilePrice}>
                {formatPrice(q.price)}
              </Flash>
            </span>
            <span className={directionClass(q.changePercent)}>
              {pct(q.changePercent)} <span className={styles.mktTileChange}>{formatSigned(q.change)}</span>
            </span>
          </button>,
        ])}
      </div>
      <p className={styles.asOf}>
        Each index is followed through the ETF that tracks it (SPY moves with the S&amp;P 500) ·
        click one for its chart · refreshes every minute
        {state.data.vix && <> · {VIX_SOURCE[state.data.vix.source]}</>}
      </p>

      <div className={styles.tabs} role="tablist" aria-label="Sectors or movers">
        {(
          [
            ["sectors", "SECTORS"],
            ["movers", "GAINERS & LOSERS"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            role="tab"
            aria-selected={tab === value}
            className={`${styles.tab} ${tab === value ? styles.tabActive : ""}`}
            onClick={() => setTab(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "sectors" ? (
        <Sectors sectors={state.data.sectors} onOpen={onOpen} />
      ) : (
        <MoversView onOpen={onOpen} />
      )}
    </div>
  );
}

const VIX_SOURCE: Record<VixQuote["source"], string> = {
  fmp: "VIX: Financial Modeling Prep, kept 15 minutes",
  cboe: "VIX: Cboe, delayed quote, kept 15 minutes",
  vixy: "VIX: not available free, so VIXY (an ETF that follows VIX futures) is shown instead",
};

/**
 * The VIX, the market's "fear gauge". Its colours are flipped: a rising VIX
 * means a worried market (red), a falling one a calmer market (green).
 */
function VixTile({ vix }: { vix: VixQuote }) {
  const colour = directionClass(vixColourValue(vix.changePercent));
  const futures = vix.source === "vixy";
  return (
    <div
      className={styles.mktTile}
      title="The VIX is the market's fear gauge: how big a move traders expect in the S&P 500 over the next month. Up = more worried (red); down = calmer (green)."
    >
      <span className={styles.mktTileName}>
        {futures ? "VIX futures ETF (VIXY), not the VIX itself" : "Fear gauge"}
      </span>
      <span className={styles.mktTileRow}>
        <span className={styles.accent}>{futures ? "VIXY" : "VIX"}</span>
        <Flash value={vix.level} className={styles.mktTilePrice}>
          {formatPrice(vix.level)}
        </Flash>
      </span>
      <span className={colour}>
        {pct(vix.changePercent)} <span className={styles.mktTileChange}>{formatSigned(vix.change)}</span>
      </span>
    </div>
  );
}

/** The 11 sectors, best day first, as bars left (down) or right (up) of zero. */
function Sectors({ sectors, onOpen }: { sectors: MarketQuote[]; onOpen: Open }) {
  const [open, setOpen] = useState<string | null>(null);
  const sorted = byChange(sectors);
  // The longest bar is the biggest move, but never less than 1% wide.
  const scale = Math.max(1, ...sorted.map((s) => Math.abs(s.changePercent ?? 0)));

  return (
    <>
      <div className={styles.sectorList}>
        {sorted.map((s) => {
          const v = s.changePercent ?? 0;
          const width = `${(Math.abs(v) / scale) * 50}%`;
          const isOpen = open === s.symbol;
          return (
            <div key={s.symbol}>
              <button
                className={`${styles.sectorRow} ${isOpen ? styles.sectorRowOpen : ""}`}
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : s.symbol)}
              >
                <span className={styles.sectorName}>
                  <span className={styles.sectorCaret}>{isOpen ? "▾" : "▸"}</span>
                  {s.name}
                  <span className={styles.dim}> {s.symbol}</span>
                </span>
                <span className={styles.sectorBar} aria-hidden>
                  <span
                    className={`${styles.sectorFill} ${v >= 0 ? styles.sectorFillUp : styles.sectorFillDown}`}
                    style={v >= 0 ? { left: "50%", width } : { right: "50%", width }}
                  />
                </span>
                <span className={`${styles.sectorPct} ${directionClass(s.changePercent)}`}>
                  {pct(s.changePercent)}
                </span>
              </button>
              {isOpen && <SectorNames etf={s.symbol} onOpen={onOpen} />}
            </div>
          );
        })}
      </div>
      <p className={styles.asOf}>
        Each sector is followed through its SPDR ETF · click one to see its biggest companies
      </p>
    </>
  );
}

function SectorNames({ etf, onOpen }: { etf: string; onOpen: Open }) {
  const state = useApi<{ names: MarketQuote[] }>(`/api/mkt/sector/${etf}`, 60_000);
  if (state.status === "loading") return <p className={`${styles.dim} ${styles.sectorNames}`}>Loading…</p>;
  if (state.status === "error") return <p className={`${styles.down} ${styles.sectorNames}`}>{state.message}</p>;
  return (
    <div className={`${styles.tableScroll} ${styles.sectorNames}`}>
      <QuoteTable rows={state.data.names} onOpen={onOpen} />
    </div>
  );
}

function MoversView({ onOpen }: { onOpen: Open }) {
  const state = useApi<Movers>("/api/mkt/movers", 60_000);
  if (state.status === "loading") return <LoadingPanel what="today's movers" />;
  if (state.status === "error") return <ErrorPanel title="Movers" message={state.message} />;
  const { gainers, losers, companies, loading } = state.data;

  return (
    <>
      <div className={styles.moverColumns}>
        <div>
          <h2 className={styles.sectionTitle}>Biggest gainers</h2>
          {gainers.length ? (
            <QuoteTable rows={gainers} onOpen={onOpen} />
          ) : (
            <p className={styles.dim}>Nothing is up today.</p>
          )}
        </div>
        <div>
          <h2 className={styles.sectionTitle}>Biggest losers</h2>
          {losers.length ? (
            <QuoteTable rows={losers} onOpen={onOpen} />
          ) : (
            <p className={styles.dim}>Nothing is down today.</p>
          )}
        </div>
      </div>
      <p className={styles.asOf}>
        Among {companies} well-known US companies worth about $10 billion or more (each sector&apos;s
        biggest names plus popular large names) · data: Finnhub · updated every 5 minutes
        {loading > 0 && <> · {loading} more still loading, ready within a few minutes</>}
      </p>
    </>
  );
}

function QuoteTable({ rows, onOpen }: { rows: MarketQuote[]; onOpen: Open }) {
  return (
    <table className={`${styles.table} ${styles.numberTable} ${styles.mktTable}`}>
      <thead>
        <tr>
          <th>Ticker</th>
          <th>Company</th>
          <th>Last</th>
          <th>%</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.symbol}>
            <td>
              <button className={styles.tickerButton} onClick={() => onOpen(`${r.symbol} DES`)}>
                {r.symbol}
              </button>
            </td>
            <td className={styles.mktCompany}>{r.name}</td>
            <td>
              <Flash value={r.price}>{formatPrice(r.price)}</Flash>
            </td>
            <td className={directionClass(r.changePercent)}>{pct(r.changePercent)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
