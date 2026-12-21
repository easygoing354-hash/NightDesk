"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { ExplainerData } from "@/lib/explainer";
import { SceneView } from "./ExpScenes";
import { ErrorPanel, LoadingPanel, ScreenTags } from "./ScreenParts";
import styles from "./Terminal.module.css";
import { useApi } from "./useApi";

/**
 * EXP: the latest quarterly report as an earnings presentation, one slide at a
 * time. `active` is false for a panel the command bar is not talking to, so the
 * arrow keys only turn the slides of the active panel.
 */
export function ExpScreen({
  ticker,
  active = true,
}: {
  ticker: string;
  active?: boolean;
}) {
  const state = useApi<ExplainerData>(`/api/exp/${encodeURIComponent(ticker)}`);

  if (state.status === "loading")
    return <LoadingPanel what={`${ticker} earnings presentation`} />;
  if (state.status === "error") {
    return <ErrorPanel title={`${ticker} · EXP`} message={state.message} />;
  }
  // A new stock starts again on slide 1.
  return (
    <Presentation key={state.data.symbol} data={state.data} active={active} />
  );
}

const FOOTNOTE =
  "Data: SEC filings (10-Q, 10-K, 8-K) · analysts' estimates from Alpha Vantage (else Finnhub), as on the stock page · an explainer, not investment advice";

/** How far a slide's text and pictures may shrink, step by step, to fit. */
const FIT_STEPS = [1, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6];

/** True when something on the slide would need a scroll bar or is cut off. */
function overflows(slide: HTMLElement): boolean {
  const body = slide.querySelector<HTMLElement>("[data-slide-body]");
  const graph = slide.querySelector<HTMLElement>("[data-slide-graph]");
  const text = slide.querySelector<HTMLElement>("[data-slide-text]");
  if (!body || !graph || !text) return false;
  const over = (el: HTMLElement) => el.scrollHeight > el.clientHeight + 1;
  if (over(slide) || over(body) || over(text) || over(graph)) return true;
  // Text under the graph (a narrow pane): the graph keeps at least 40% of the room.
  const stacked = getComputedStyle(body).gridTemplateRows.split(" ").length > 1;
  return stacked && graph.clientHeight < body.clientHeight * 0.4;
}

/**
 * Shrinks the slide (the `--fit` size step) until everything fits its frame
 * with no scrolling; tried again whenever the frame changes size.
 */
function useFitSlide(slide: RefObject<HTMLDivElement | null>, index: number) {
  useLayoutEffect(() => {
    const el = slide.current;
    const frame = el?.parentElement;
    if (!el || !frame) return;
    const fit = () => {
      const chosen =
        FIT_STEPS.find((step) => {
          el.style.setProperty("--fit", String(step));
          return !overflows(el);
        }) ?? FIT_STEPS[FIT_STEPS.length - 1];
      el.style.setProperty("--fit", String(chosen));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(frame);
    // The display font can arrive after the first fit and change sizes.
    document.fonts?.ready.then(fit);
    return () => observer.disconnect();
  }, [slide, index]);
}

function Presentation({
  data,
  active,
}: {
  data: ExplainerData;
  active: boolean;
}) {
  const slides = data.scenes;
  const [index, setIndex] = useState(0);
  // Which way the last move went, so the new slide comes in from that side.
  const [forward, setForward] = useState(true);
  const slide = slides[index];
  const slideRef = useRef<HTMLDivElement>(null);
  useFitSlide(slideRef, index);
  const first = index === 0;
  const last = index === slides.length - 1;

  const goTo = (i: number) => {
    if (i < 0 || i >= slides.length || i === index) return;
    setForward(i > index);
    setIndex(i);
  };

  // ← and → turn the slides, but only while the command bar is empty, so
  // typing and editing a command still works.
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      const focused = document.activeElement;
      const bar =
        document.querySelector<HTMLInputElement>("[data-command-bar]");
      if (bar && bar.value !== "") return;
      if (
        focused !== bar &&
        (focused instanceof HTMLInputElement ||
          focused instanceof HTMLTextAreaElement ||
          focused instanceof HTMLSelectElement)
      ) {
        return;
      }
      e.preventDefault();
      const next = e.key === "ArrowRight" ? index + 1 : index - 1;
      if (next < 0 || next >= slides.length) return;
      setForward(next > index);
      setIndex(next);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, index, slides.length]);

  return (
    <div className={`${styles.screen} ${styles.expScreen}`}>
      <ScreenTags
        parts={[`${data.symbol} US`, "EXP", "Earnings presentation"]}
      />

      <section
        className={styles.slideFrame}
        aria-roledescription="slideshow"
        aria-label={`${data.symbol} earnings presentation`}
      >
        <button
          className={`${styles.slideArrow} ${styles.slideArrowPrev}`}
          onClick={() => goTo(index - 1)}
          disabled={first}
          aria-label="Previous slide"
        >
          ‹
        </button>

        {/* Keyed by slide, so it slides in and the graph draws itself once. */}
        <div
          key={index}
          ref={slideRef}
          className={`${styles.slide} ${forward ? styles.slideInNext : styles.slideInPrev}`}
          aria-roledescription="slide"
          aria-label={`Slide ${index + 1} of ${slides.length}`}
        >
          <div className={styles.slideHeader}>
            {data.symbol} · {data.quarter} · Slide {index + 1} of{" "}
            {slides.length}
          </div>
          <h2 className={styles.slideTitle}>{slide.title}</h2>
          <div className={styles.slideBody} data-slide-body>
            <div className={styles.slideGraph} data-slide-graph>
              <SceneView scene={slide} />
            </div>
            <p className={styles.slideText} data-slide-text>{slide.caption}</p>
          </div>
        </div>

        <button
          className={`${styles.slideArrow} ${styles.slideArrowNext}`}
          onClick={() => goTo(index + 1)}
          disabled={last}
          aria-label="Next slide"
        >
          ›
        </button>
      </section>

      <div className={styles.slideFoot}>
        <nav className={styles.slideDots} aria-label="Slides">
          {slides.map((s, i) => (
            <button
              key={i}
              className={`${styles.slideDot} ${i === index ? styles.slideDotActive : ""}`}
              aria-current={i === index ? "step" : undefined}
              aria-label={`Slide ${i + 1}: ${s.title}`}
              title={`${i + 1}. ${s.title}`}
              onClick={() => goTo(i)}
            />
          ))}
        </nav>

        <p className={styles.asOf} title={FOOTNOTE}>
          {FOOTNOTE}
        </p>
      </div>
    </div>
  );
}
