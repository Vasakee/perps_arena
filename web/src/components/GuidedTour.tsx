"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Play, Sparkles, X } from "lucide-react";

export interface TourStep {
  target: string; // matches data-tour="..."
  title: string;
  body: string;
  tag: string;
}

export const ARENA_TOUR_STEPS: TourStep[] = [
  {
    target: "race-bar",
    tag: "1 / 5 · THE RACE",
    title: "Your Live 1v1 Scoreboard",
    body: "You and your opponent trade the exact same live Solana price feed for 3 minutes. Watch this bar tug left and right as your Risk-Adjusted Scores battle in real time.",
  },
  {
    target: "chart",
    tag: "2 / 5 · LIVE PERPS FEED",
    title: "Real-Time Chart & Red Liquidation Line",
    body: "Prices stream in real time from live perpetuals feeds. As soon as you open a trade, your white Entry line and red dashed LIQ (liquidation) line appear right here—don't let the price hit red!",
  },
  {
    target: "controls",
    tag: "3 / 5 · EXECUTION PAD",
    title: "Pick Leverage, Size & Call the Move",
    body: "Choose 2x–20x leverage and how much of your $10,000 arena margin to commit. Click LONG if you expect price to rise, SHORT if you expect a drop, and CLOSE anytime to lock in profit.",
  },
  {
    target: "risk-score",
    tag: "4 / 5 · SKILL OVER GAMBLING",
    title: "Risk-Adjusted Arena Score",
    body: "Unlike degen 100x casinos, big drawdowns and liquidations subtract points here. Finishing a match with zero liquidations awards a +25 Survival Bonus.",
  },
  {
    target: "under-arena",
    tag: "5 / 5 · UNDER THE ARENA",
    title: "Spectator Bets, Live Perps & AI Coach",
    body: "Right below the game sits the real Solana DeFi layer: spectators can bet on match winners, you can inspect live Solana perp feeds, and the AI Coach grades your trades after every round.",
  },
];

interface GuidedTourProps {
  active: boolean;
  onClose: () => void;
  onFinishAndPlay: () => void;
}

export function GuidedTour({
  active,
  onClose,
  onFinishAndPlay,
}: GuidedTourProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);

  const step = ARENA_TOUR_STEPS[stepIdx];

  useEffect(() => {
    if (!active) {
      setStepIdx(0);
      return;
    }

    const measure = () => {
      const el = document.querySelector<HTMLElement>(
        `[data-tour="${ARENA_TOUR_STEPS[stepIdx].target}"]`
      );
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      // Re-measure after smooth scroll settles
      setRect(el.getBoundingClientRect());
    };

    measure();
    const t1 = setTimeout(measure, 300);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      clearTimeout(t1);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [active, stepIdx]);

  if (!active || !step) return null;

  const isLast = stepIdx === ARENA_TOUR_STEPS.length - 1;

  // Position tooltip smartly below or above the highlighted element
  const viewportH = typeof window !== "undefined" ? window.innerHeight : 800;
  const viewportW = typeof window !== "undefined" ? window.innerWidth : 1200;
  const cardWidth = Math.min(360, viewportW - 32);

  let top = viewportH / 2 - 110;
  let left = viewportW / 2 - cardWidth / 2;

  if (rect) {
    const spaceBelow = viewportH - rect.bottom;
    if (spaceBelow > 230) {
      top = rect.bottom + 14;
    } else if (rect.top > 230) {
      top = rect.top - 220;
    } else {
      top = Math.max(16, viewportH - 240);
    }
    left = Math.min(
      viewportW - cardWidth - 16,
      Math.max(16, rect.left + rect.width / 2 - cardWidth / 2)
    );
  }

  return (
    <div className="fixed inset-0 z-50 pointer-events-auto">
      {/* Dimmed backdrop */}
      <div
        className="fixed inset-0 bg-black/70 transition-opacity"
        onClick={onClose}
      />

      {/* Glowing spotlight cutout ring */}
      {rect && (
        <div
          className="fixed pointer-events-none rounded-2xl border-2 border-emerald-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.62),0_0_30px_rgba(34,197,94,0.45)] transition-all duration-300"
          style={{
            top: Math.max(4, rect.top - 6),
            left: Math.max(4, rect.left - 6),
            width: rect.width + 12,
            height: rect.height + 12,
          }}
        />
      )}

      {/* Floating Tour Card */}
      <div
        className="fixed z-50 rounded-2xl border border-emerald-400/40 bg-[#111318] p-5 shadow-2xl transition-all duration-300"
        style={{ top, left, width: cardWidth }}
      >
        <div className="flex items-center justify-between mb-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-emerald-400">
            <Sparkles className="h-3.5 w-3.5" />
            {step.tag}
          </span>
          <button
            onClick={onClose}
            aria-label="Exit walkthrough"
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h3 className="text-base font-bold text-white">{step.title}</h3>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
          {step.body}
        </p>

        {/* Progress dots + nav */}
        <div className="mt-4 flex items-center justify-between pt-3 border-t border-white/10">
          <div className="flex items-center gap-1.5">
            {ARENA_TOUR_STEPS.map((s, idx) => (
              <span
                key={s.target}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIdx ? "w-5 bg-emerald-400" : "w-1.5 bg-white/20"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {stepIdx > 0 && (
              <button
                onClick={() => setStepIdx((i) => i - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-white/5 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
            )}

            {isLast ? (
              <button
                onClick={() => {
                  onClose();
                  onFinishAndPlay();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-[#090A0D] hover:bg-emerald-400 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Start First Match
              </button>
            ) : (
              <button
                onClick={() => setStepIdx((i) => i + 1)}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-[#090A0D] hover:bg-slate-200 cursor-pointer"
              >
                Next
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
