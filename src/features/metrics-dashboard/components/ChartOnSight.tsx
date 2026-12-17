import { type FC, type ReactNode, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Metric } from "../domain/Entity/Metric";

// How far from the screen a chart is drawn: drawn before it shows
const AHEAD = "400px 0px";

export interface ChartOnSightProps {
  /** The height of the drawing: kept while it is not drawn. */
  height: number;
  /** The metric drawn: the one of another answer waits to be seen again. */
  drawing: Metric;
  children: ReactNode;
}

/**
 * A drawing of a chart, made when it comes near the screen. The page has
 * ten charts, below the key figures: drawn at once, they took seconds on
 * a slow computer, mostly for charts no one had scrolled to yet. Until
 * then, the chart keeps its height, so that the page does not move. A
 * drawing stays while its data stays; the data of another answer waits to
 * be seen, so that no chart of an earlier answer shows (FEA-06).
 * Everything is drawn for printing.
 */
export const ChartOnSight: FC<ChartOnSightProps> = ({
  height,
  drawing,
  children,
}) => {
  const placeRef = useRef<HTMLDivElement>(null);
  // Without the observer, as in an old browser, the chart is drawn at once
  const [isNear, setIsNear] = useState(
    () => typeof IntersectionObserver === "undefined",
  );
  const [drawn, setDrawn] = useState<Metric | null>(null);

  useEffect(() => {
    const place = placeRef.current;
    if (!place || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => setIsNear(entries.some((entry) => entry.isIntersecting)),
      { rootMargin: AHEAD },
    );
    observer.observe(place);
    // Synchronously: the page is laid out for printing right after
    const drawAll = () => flushSync(() => setIsNear(true));
    window.addEventListener("beforeprint", drawAll);
    return () => {
      observer.disconnect();
      window.removeEventListener("beforeprint", drawAll);
    };
  }, []);

  useEffect(() => {
    if (isNear) setDrawn(drawing);
  }, [isNear, drawing]);

  const isDrawn = isNear || drawn === drawing;
  return (
    <div ref={placeRef} style={isDrawn ? undefined : { height }}>
      {isDrawn ? children : null}
    </div>
  );
};
