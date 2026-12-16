"use client";

import { animate, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

/** Decimal places in the value as entered, so 2.2 counts up as 0.0 → 2.2 and 71.94 as 0.00 → 71.94. */
function decimalsOf(value: number) {
  const part = String(value).split(".")[1];
  return part ? Math.min(part.length, 2) : 0;
}

export function Counter({ value, prefix = "", suffix = "" }: { value: number; prefix?: string; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  const reduce = useReducedMotion();
  const [n, setN] = useState(0);
  const decimals = decimalsOf(value);

  useEffect(() => {
    if (!inView) return;
    if (reduce) {
      // Set after mount, not during render: the server cannot know the setting, so rendering it would break hydration.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setN(value);
      return;
    }
    const factor = 10 ** decimals;
    const controls = animate(0, value, { duration: 1.4, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => setN(Math.round(v * factor) / factor) });
    return () => controls.stop();
  }, [inView, reduce, value, decimals]);

  const shown = n.toFixed(decimals);
  return (
    <span ref={ref} aria-label={`${prefix}${value}${suffix}`}>
      <span aria-hidden="true">
        {prefix}
        {shown}
        {suffix}
      </span>
    </span>
  );
}
