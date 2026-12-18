"use client";

import { animate, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

/** Decimal places in the value as entered, so 2.2 counts up as 0.0 → 2.2 and 71.94 as 0.00 → 71.94. */
function decimalsOf(value: number) {
  const part = String(value).split(".")[1];
  return part ? Math.min(part.length, 2) : 0;
}

/**
 * Animated number. The page HTML always carries the real value (search engines and AI tools read that, and it is
 * what shows without JavaScript). Only when the number is still below the fold after loading does it reset to 0 and
 * count up once it scrolls into view.
 */
export function Counter({ value, prefix = "", suffix = "" }: { value: number; prefix?: string; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  const reduce = useReducedMotion();
  const [n, setN] = useState(value);
  const armed = useRef(false);
  const decimals = decimalsOf(value);

  useEffect(() => {
    const el = ref.current;
    if (reduce || !el || armed.current) return;
    if (el.getBoundingClientRect().top > window.innerHeight) {
      armed.current = true;
      setN(0);
    }
  }, [reduce]);

  useEffect(() => {
    if (!inView || !armed.current) return;
    armed.current = false;
    const factor = 10 ** decimals;
    const controls = animate(0, value, { duration: 1.4, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => setN(Math.round(v * factor) / factor) });
    return () => controls.stop();
  }, [inView, value, decimals]);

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
