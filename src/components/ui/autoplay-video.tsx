"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Muted, looping video that plays only while it is on screen and pauses when scrolled away (browsers allow autoplay
 * only when muted). The file is not downloaded until the card comes near the viewport. A button turns sound on/off;
 * unmuting one video mutes the others. Visitors who prefer reduced motion get a paused video with controls instead.
 */
export function AutoplayVideo({ src, title, className = "" }: { src: string; title: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  const [muted, setMuted] = useState(true);
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    // Read after mount: the server cannot know the setting, so rendering it would break hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReduce(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  // Start loading the file shortly before the card scrolls into view.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "300px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Play while at least 40% visible, pause otherwise.
  useEffect(() => {
    const el = ref.current;
    if (!el || !near || reduce) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) el.play().catch(() => {});
        else el.pause();
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [near, reduce]);

  // Only one video plays with sound at a time.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onOther = (e: Event) => {
      if ((e as CustomEvent<HTMLVideoElement>).detail !== el) {
        el.muted = true;
        setMuted(true);
      }
    };
    window.addEventListener("autoplay-video:unmute", onOther);
    return () => window.removeEventListener("autoplay-video:unmute", onOther);
  }, []);

  function toggleSound() {
    const el = ref.current;
    if (!el) return;
    const next = !el.muted;
    el.muted = next;
    setMuted(next);
    if (!next) {
      window.dispatchEvent(new CustomEvent("autoplay-video:unmute", { detail: el }));
      el.play().catch(() => {});
    }
  }

  return (
    <div className={`relative overflow-hidden rounded-[var(--radius-card)] bg-forest-900 ${className}`}>
      <video
        ref={ref}
        src={near ? src : undefined}
        muted
        loop
        playsInline
        preload={near ? "metadata" : "none"}
        controls={reduce}
        aria-label={title}
        className="absolute inset-0 size-full object-cover"
      />
      {!reduce && (
        <button
          type="button"
          onClick={toggleSound}
          aria-pressed={!muted}
          aria-label={muted ? `Turn sound on: ${title}` : `Turn sound off: ${title}`}
          className="absolute right-3 bottom-3 grid size-10 place-items-center rounded-full bg-black/55 text-white backdrop-blur transition hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-300"
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M11 5 6 9H2v6h4l5 4V5z" />
            {muted ? (
              <>
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </>
            ) : (
              <>
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </>
            )}
          </svg>
        </button>
      )}
    </div>
  );
}
