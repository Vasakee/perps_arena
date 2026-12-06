"use client";

import React from "react";
import {
  AlertTriangle,
  Bot,
  Play,
  Shield,
  Swords,
  TrendingUp,
  X,
} from "lucide-react";

interface HowToPlayModalProps {
  open: boolean;
  onClose: () => void;
  onStartMatch: () => void;
  onStartTour: () => void;
  playerName: string;
  onChangePlayerName: (val: string) => void;
}

export function HowToPlayModal({
  open,
  onClose,
  onStartMatch,
  onStartTour,
  playerName,
  onChangePlayerName,
}: HowToPlayModalProps) {
  if (!open) return null;

  const steps = [
    {
      num: "01",
      icon: <TrendingUp className="h-5 w-5 text-emerald-400" />,
      title: "Call the Direction: LONG or SHORT",
      body: "You start every 3-minute round with $10,000 in Arena margin on a real live Solana price chart. Think the price will go UP? Click LONG. Think it will drop? Click SHORT. Click CLOSE anytime to lock in profit or cut a loss.",
    },
    {
      num: "02",
      icon: <AlertTriangle className="h-5 w-5 text-rose-400" />,
      title: "Pick Your Leverage & Watch the Red LIQ Line",
      body: "Leverage (2x to 20x) multiplies both your gains and your losses. When you open a trade, a red dashed LIQ line appears on the chart—if the price touches it, your trade is liquidated and you lose that margin.",
    },
    {
      num: "03",
      icon: <Shield className="h-5 w-5 text-amber-400" />,
      title: "Outscore Your Opponent (Not Just Blind Gambling)",
      body: "You race an opponent on the exact same live price feed. Your Arena Score rewards profit AND discipline: huge drawdowns subtract points, while finishing with zero liquidations earns a +25 Survival Bonus.",
    },
    {
      num: "04",
      icon: <Bot className="h-5 w-5 text-sky-400" />,
      title: "Explore 'Under the Arena' Below the Game",
      body: "Scroll below the live chart to predict match winners as a spectator, switch between live Solana perp markets (SOL, BTC, ETH, WIF), check the on-chain leaderboard, or ask the AI Match Coach to grade your trades.",
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-play-title"
    >
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/15 bg-[#111318] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#0B0D12] px-6 py-4">
          <div className="flex items-center gap-3">
            <img
              src="/mascot-vex.svg"
              alt="VEX Arena Mascot"
              className="h-11 w-11 rounded-xl border border-emerald-500/40 shadow-md shadow-emerald-500/15"
            />
            <div>
              <h2
                id="how-to-play-title"
                className="text-lg font-bold text-white"
              >
                How to Play Perps Arena
              </h2>
              <p className="text-xs text-slate-400">
                Meet <strong className="text-emerald-400">VEX</strong> — your Arena Coach. Master perps in 60 seconds.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close guide"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Steps Grid */}
        <div className="grid gap-3 p-6 sm:grid-cols-2">
          {steps.map((step) => (
            <div
              key={step.num}
              className="rounded-xl border border-white/10 bg-[#0B0D12] p-4"
            >
              <div className="mb-2 flex items-center justify-between">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 border border-white/10">
                  {step.icon}
                </div>
                <span className="font-mono text-xs font-bold text-slate-500">
                  STEP {step.num}
                </span>
              </div>
              <h3 className="text-sm font-bold text-white">{step.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                {step.body}
              </p>
            </div>
          ))}
        </div>

        {/* Footer CTA with Player Name input */}
        <div className="flex flex-col gap-3 border-t border-white/10 bg-[#0B0D12] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <label
              htmlFor="guide-player-name"
              className="font-mono text-[11px] font-semibold text-slate-400 whitespace-nowrap"
            >
              Player Name:
            </label>
            <input
              id="guide-player-name"
              type="text"
              maxLength={20}
              value={playerName}
              onChange={(e) => onChangePlayerName(e.target.value)}
              placeholder="Enter your name..."
              className="h-9 w-44 rounded-lg border border-white/15 bg-[#111318] px-3 font-mono text-xs font-semibold text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => {
                onClose();
                onStartTour();
              }}
              className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-4 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
            >
              Take Interactive Tour
            </button>
            <button
              onClick={() => {
                onClose();
                onStartMatch();
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-[#090A0D] shadow-lg shadow-emerald-500/25 hover:bg-emerald-400 transition-colors cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Got It — Start Match
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
