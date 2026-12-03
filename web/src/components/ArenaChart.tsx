"use client";

import React, { useEffect, useRef, useState } from "react";
import { PriceTick } from "@/lib/pyth";
import { ClosedTrade, OpenPosition } from "@/lib/perp-engine";

interface ArenaChartProps {
  ticks: PriceTick[];
  position: OpenPosition | null;
  trades?: ClosedTrade[];
  decimals: number;
  symbol: string;
}

export function ArenaChart({
  ticks,
  position,
  trades = [],
  decimals,
  symbol,
}: ArenaChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  // Observe container size without ever mutating container/canvas CSS dimensions
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const update = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      setSize((prev) =>
        prev.width === w && prev.height === h ? prev : { width: w, height: h }
      );
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(container);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width < 50 || size.height < 50 || ticks.length < 2) {
      return;
    }

    const dpr = window.devicePixelRatio || 1;
    const width = size.width;
    const height = size.height;

    const targetW = Math.floor(width * dpr);
    const targetH = Math.floor(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Clear background
    ctx.fillStyle = "#0B0D12";
    ctx.fillRect(0, 0, width, height);

    const padTop = 24;
    const padBottom = 26;
    const padLeft = 14;
    const padRight = 86;
    const chartW = Math.max(100, width - padLeft - padRight);
    const chartH = Math.max(100, height - padTop - padBottom);

    // Compute visible min/max including entry & liquidation if nearby
    const prices = ticks.map((t) => t.price);
    let minP = Math.min(...prices);
    let maxP = Math.max(...prices);
    const currentPrice = prices[prices.length - 1];

    if (position) {
      minP = Math.min(minP, position.entryPrice);
      maxP = Math.max(maxP, position.entryPrice);
      const liqDist =
        Math.abs(position.liquidationPrice - currentPrice) / currentPrice;
      if (liqDist < 0.06) {
        minP = Math.min(minP, position.liquidationPrice);
        maxP = Math.max(maxP, position.liquidationPrice);
      }
    }

    const spread = Math.max(maxP - minP, currentPrice * 0.0012);
    minP -= spread * 0.18;
    maxP += spread * 0.18;

    const toY = (p: number) =>
      padTop + ((maxP - p) / (maxP - minP)) * chartH;
    const toX = (i: number) =>
      padLeft + (i / Math.max(1, ticks.length - 1)) * chartW;

    // Subtle horizontal grid lines
    const gridLines = 5;
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.lineWidth = 1;
    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "rgba(148, 163, 184, 0.7)";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";

    for (let i = 0; i <= gridLines; i++) {
      const y = padTop + (i / gridLines) * chartH;
      const pVal = maxP - (i / gridLines) * (maxP - minP);
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(padLeft + chartW, y);
      ctx.stroke();
      ctx.fillText(pVal.toFixed(decimals), padLeft + chartW + 8, y);
    }

    // Determine curve color
    const isUp = currentPrice >= prices[0];
    const lineColor = position
      ? (position.side === "LONG"
          ? currentPrice >= position.entryPrice
          : currentPrice <= position.entryPrice)
        ? "#22C55E"
        : "#F43F5E"
      : isUp
        ? "#22C55E"
        : "#F43F5E";

    // Area gradient
    const grad = ctx.createLinearGradient(0, padTop, 0, padTop + chartH);
    grad.addColorStop(
      0,
      lineColor === "#22C55E"
        ? "rgba(34, 197, 94, 0.22)"
        : "rgba(244, 63, 94, 0.22)"
    );
    grad.addColorStop(1, "rgba(11, 13, 18, 0)");

    ctx.beginPath();
    ticks.forEach((t, idx) => {
      const x = toX(idx);
      const y = toY(t.price);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.lineTo(toX(ticks.length - 1), padTop + chartH);
    ctx.lineTo(toX(0), padTop + chartH);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Main price line
    ctx.beginPath();
    ticks.forEach((t, idx) => {
      const x = toX(idx);
      const y = toY(t.price);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2.2;
    ctx.lineJoin = "round";
    ctx.stroke();

    // Draw Entry & Liquidation lines if in a position
    if (position) {
      const entryY = toY(position.entryPrice);
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = "rgba(248, 250, 252, 0.65)";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(padLeft, entryY);
      ctx.lineTo(padLeft + chartW, entryY);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = "#1E293B";
      ctx.fillRect(padLeft + 8, entryY - 10, 140, 20);
      ctx.strokeStyle = "rgba(248,250,252,0.25)";
      ctx.strokeRect(padLeft + 8, entryY - 10, 140, 20);
      ctx.fillStyle = "#F8FAFC";
      ctx.font = "600 10px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(
        `${position.side} ${position.leverage}x @ ${position.entryPrice.toFixed(decimals)}`,
        padLeft + 14,
        entryY
      );

      const rawLiqY = toY(position.liquidationPrice);
      const clampedLiqY = Math.min(
        padTop + chartH - 8,
        Math.max(padTop + 8, rawLiqY)
      );
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = "#F43F5E";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(padLeft, clampedLiqY);
      ctx.lineTo(padLeft + chartW, clampedLiqY);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = "rgba(244, 63, 94, 0.18)";
      ctx.fillRect(padLeft + 8, clampedLiqY - 10, 140, 20);
      ctx.strokeStyle = "rgba(244, 63, 94, 0.7)";
      ctx.strokeRect(padLeft + 8, clampedLiqY - 10, 140, 20);
      ctx.fillStyle = "#FDA4AF";
      ctx.font = "700 10px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText(
        `LIQ @ ${position.liquidationPrice.toFixed(decimals)}`,
        padLeft + 14,
        clampedLiqY
      );
    }

    // Plot closed trade entry/exit markers on the timeline
    const firstTime = ticks[0].time;
    const lastTime = ticks[ticks.length - 1].time;
    const findNearestIdx = (ts: number) => {
      let bestIdx = -1;
      let bestDiff = Infinity;
      for (let i = 0; i < ticks.length; i++) {
        const diff = Math.abs(ticks[i].time - ts);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestIdx = i;
        }
      }
      return bestIdx;
    };

    for (const trade of trades.slice(0, 12)) {
      if (trade.entryTime >= firstTime && trade.entryTime <= lastTime) {
        const idx = findNearestIdx(trade.entryTime);
        if (idx >= 0) {
          const x = toX(idx);
          const y = toY(trade.entryPrice);
          const isLong = trade.side === "LONG";
          ctx.beginPath();
          if (isLong) {
            ctx.moveTo(x, y - 7);
            ctx.lineTo(x - 5, y + 3);
            ctx.lineTo(x + 5, y + 3);
          } else {
            ctx.moveTo(x, y + 7);
            ctx.lineTo(x - 5, y - 3);
            ctx.lineTo(x + 5, y - 3);
          }
          ctx.closePath();
          ctx.fillStyle = isLong ? "#22C55E" : "#F43F5E";
          ctx.fill();
        }
      }

      if (trade.exitTime >= firstTime && trade.exitTime <= lastTime) {
        const idx = findNearestIdx(trade.exitTime);
        if (idx >= 0) {
          const x = toX(idx);
          const y = toY(trade.exitPrice);
          const isWin = trade.realizedPnl >= 0;
          ctx.beginPath();
          ctx.arc(x, y, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = "#090A0D";
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = trade.liquidated
            ? "#F43F5E"
            : isWin
              ? "#22C55E"
              : "#F59E0B";
          ctx.stroke();
        }
      }
    }

    // Current price beacon & right-axis tag
    const lastX = toX(ticks.length - 1);
    const lastY = toY(currentPrice);

    ctx.beginPath();
    ctx.arc(lastX, lastY, 7, 0, Math.PI * 2);
    ctx.fillStyle =
      lineColor === "#22C55E"
        ? "rgba(34, 197, 94, 0.28)"
        : "rgba(244, 63, 94, 0.28)";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(lastX, lastY, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = lineColor;
    ctx.fill();

    ctx.fillStyle = lineColor;
    ctx.fillRect(padLeft + chartW + 4, lastY - 10, padRight - 8, 20);
    ctx.fillStyle = "#090A0D";
    ctx.font = "700 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(currentPrice.toFixed(decimals), padLeft + chartW + 9, lastY);

    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.font = "700 12px system-ui, sans-serif";
    ctx.fillText(`${symbol} · LIVE PERPS FEED`, padLeft + 8, padTop + 10);

    ctx.restore();
  }, [ticks, position, trades, decimals, symbol, size]);

  return (
    <div
      ref={containerRef}
      className="relative h-[320px] w-full overflow-hidden rounded-xl border border-white/10 bg-[#0B0D12] sm:h-[380px]"
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 block h-full w-full"
      />
    </div>
  );
}
