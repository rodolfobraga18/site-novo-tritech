import React from 'react';
import { XRayTelemetry } from '../webgl/SceneEngine';

interface XRayCursorHUDProps {
  telemetry: XRayTelemetry;
}

/**
 * Edolus-inspired Floating Cursor Reticle & X-Ray Diagnostic Scanner HUD.
 * Automatically flips tooltip left when cursor approaches the right half of the screen,
 * and hides cleanly when interacting with foreground UI cards/controls.
 */
export const XRayCursorHUD: React.FC<XRayCursorHUDProps> = ({ telemetry }) => {
  const {
    active,
    componentLabel,
    metricLabel,
    stageIndex,
    flipTooltipLeft,
    overForegroundUI,
  } = telemetry;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed top-0 left-0 z-30 hidden md:block will-change-transform transition-opacity duration-200 ${
        overForegroundUI ? 'opacity-0' : 'opacity-100'
      }`}
      style={{
        transform:
          'translate3d(calc(var(--cursor-x) - 50%), calc(var(--cursor-y) - 50%), 0)',
      }}
    >
      {/* Scanner Ring encircling the WebGL X-Ray Portal */}
      <div
        className={`relative flex items-center justify-center rounded-full transition-all duration-300 ease-out ${
          active
            ? 'h-52 w-52 border border-[#D8F29D]/55 bg-[#D8F29D]/[0.02] shadow-[0_0_40px_rgba(216,242,157,0.14)]'
            : 'h-7 w-7 border border-white/30 bg-white/[0.03]'
        }`}
      >
        {/* Center Crosshair */}
        <span
          className={`font-mono-tech text-[10px] leading-none transition-opacity duration-200 ${
            active ? 'text-[#D8F29D]/80' : 'text-white/70'
          }`}
        >
          +
        </span>

        {/* Rotating SVG Technical Ticks when X-Ray is active */}
        {active ? (
          <svg
            viewBox="0 0 200 200"
            className="absolute inset-0 h-full w-full animate-[spin_18s_linear_infinite] opacity-75"
          >
            <circle
              cx="100"
              cy="100"
              r="94"
              fill="none"
              stroke="#D8F29D"
              strokeWidth="0.9"
              strokeDasharray="6 14"
            />
            <circle
              cx="100"
              cy="100"
              r="86"
              fill="none"
              stroke="#5EEAD4"
              strokeWidth="0.7"
              strokeDasharray="2 22"
            />
          </svg>
        ) : null}

        {/* Smart-Flipping Floating Telemetry Tag next to Cursor */}
        <div
          className={`absolute whitespace-nowrap transition-all duration-200 ${
            flipTooltipLeft ? 'right-full mr-4' : 'left-full ml-4'
          } ${
            active
              ? 'opacity-100'
              : stageIndex === 0
                ? 'opacity-85'
                : 'opacity-0'
          }`}
        >
          {active ? (
            <div className="rounded border border-[#D8F29D]/40 bg-[#050706]/90 px-3 py-1.5 backdrop-blur-md shadow-2xl">
              <div className="flex items-center gap-2 font-mono-tech text-[9px] tracking-[0.22em] text-[#D8F29D] uppercase">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#D8F29D] animate-ping" />
                <span>X-RAY // INTERNAL VIEW</span>
              </div>
              <div className="mt-0.5 font-mono-tech text-[10px] font-semibold tracking-[0.12em] text-[#F4F7F2]">
                {componentLabel}
              </div>
              <div className="font-mono-tech text-[9px] tracking-[0.15em] text-[#5EEAD4]/90">
                {metricLabel}
              </div>
            </div>
          ) : (
            <div className="rounded-full border border-white/15 bg-[#050706]/80 px-3 py-1 font-mono-tech text-[9px] tracking-[0.2em] text-[#DCEFA8] uppercase backdrop-blur-sm">
              ROLE PARA EXPLORAR ↓ · PASSE NO NOTEBOOK
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
