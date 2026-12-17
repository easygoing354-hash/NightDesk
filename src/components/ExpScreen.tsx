"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { ExplainerData } from "@/lib/explainer";
import { SceneView } from "./ExpScenes";
import { ErrorPanel, LoadingPanel, ScreenTags } from "./ScreenParts";
import styles from "./Terminal.module.css";
import { useApi } from "./useApi";

/** How long each scene stays before the next one, in milliseconds. */
const SCENE_MS = 10_000;

const prefersStill = () =>
  typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** EXP: the latest quarterly report as a short animated explainer that plays by itself. */
export function ExpScreen({ ticker }: { ticker: string }) {
  const state = useApi<ExplainerData>(`/api/exp/${encodeURIComponent(ticker)}`);

  if (state.status === "loading") return <LoadingPanel what={`${ticker} explainer`} />;
  if (state.status === "error") {
    return <ErrorPanel title={`${ticker} · EXP`} message={state.message} />;
  }
  return <Player data={state.data} />;
}

function Player({ data }: { data: ExplainerData }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(() => !prefersStill());
  const stageRef = useRef<HTMLDivElement>(null);
  const scenes = data.scenes;
  const scene = scenes[index];
  const lastScene = index === scenes.length - 1;

  // Move to the next scene when this one's time is up; stop after the last.
  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => {
      if (lastScene) setPlaying(false);
      else setIndex((i) => i + 1);
    }, SCENE_MS);
    return () => clearTimeout(id);
  }, [index, playing, lastScene]);

  const go = (i: number) => setIndex((i + scenes.length) % scenes.length);

  return (
    <div className={`${styles.screen} ${styles.expScreen}`}>
      <ScreenTags parts={[`${data.symbol} US`, "EXP", "Report explainer"]} />
      <h1 className={styles.desName}>{data.quarter}</h1>

      <div className={styles.expProgress} aria-hidden="true">
        <i
          key={`${index}-${playing}`}
          className={playing ? styles.expProgressRun : undefined}
          style={
            {
              "--from": `${(index / scenes.length) * 100}%`,
              "--to": `${((index + 1) / scenes.length) * 100}%`,
              width: `${((index + 1) / scenes.length) * 100}%`,
              animationDuration: `${SCENE_MS}ms`,
            } as CSSProperties
          }
        />
      </div>

      <div className={styles.expStageScroll} ref={stageRef}>
        <div className={styles.expStage} key={index}>
          <SceneView scene={scene} />
        </div>
      </div>

      <div className={styles.expCaption}>
        <div>
          <div className={styles.dim}>
            Scene {index + 1} of {scenes.length}
          </div>
          <h2 className={styles.expTitle}>{scene.title}</h2>
          <p>{scene.caption}</p>
        </div>
        <div className={styles.expControls}>
          <button className={styles.tab} onClick={() => go(index - 1)} aria-label="Previous scene">
            ‹
          </button>
          <button
            className={`${styles.tab} ${styles.tabActive}`}
            onClick={() => {
              if (!playing && lastScene) setIndex(0);
              setPlaying(!playing);
            }}
          >
            {playing ? "Pause" : "Play"}
          </button>
          <button className={styles.tab} onClick={() => go(index + 1)} aria-label="Next scene">
            ›
          </button>
        </div>
      </div>

      <nav className={styles.tabs} aria-label="Scenes">
        {scenes.map((s, i) => (
          <button
            key={i}
            className={`${styles.tab} ${i === index ? styles.tabActive : ""}`}
            aria-current={i === index}
            onClick={() => {
              setPlaying(false);
              setIndex(i);
              stageRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
            }}
          >
            {i + 1}. {s.title}
          </button>
        ))}
      </nav>
      <p className={styles.asOf}>
        Data: SEC filings (10-Q, 10-K, 8-K) · analysts&apos; estimates from Finnhub · an explainer, not
        investment advice
      </p>
    </div>
  );
}
