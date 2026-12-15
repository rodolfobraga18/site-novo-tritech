import React from 'react';
import { XRayTelemetry } from '../webgl/SceneEngine';

interface XRayCursorHUDProps {
  telemetry: XRayTelemetry;
}

/**
 * Zero-jank GPU-composited Cursor Reticle & X-Ray Diagnostic Scanner HUD.
 * Avoids backdrop-blur & expensive shadows on the moving cursor layer for locked 60fps tracking.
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
      className={`pointer-events-none fixed top-0 left-0 z-30 hidden md:block will-change-transform transition-opacity duration-150 ${
        overForegroundUI ? 'opacity-0' : 'opacity-100'
      }`}
      style={{
        transform:
          'translate3d(calc(var(--cursor-x) - 50%), calc(var(--cursor-y) - 50%), 0)',
      }}
    >
      <div
        className={`relative flex items-center justify-center rounded-full transition-[width,height,border-color] duration-200 ease-out ${
          active
            ? 'h-52 w-52 border border-[#D8F29D]/60'
            : 'h-7 w-7 border border-white/30'
        }`}
      >
        <span
          className={`font-mono-tech text-[10px] leading-none ${
            active ? 'text-[#D8F29D]/80' : 'text-white/70'
          }`}
        >
          +
        </span>

        {active ? (
          <svg
            viewBox="0 0 200 200"
            className="absolute inset-0 h-full w-full animate-[spin_20s_linear_infinite] opacity-75"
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

        <div
          className={`absolute whitespace-nowrap transition-opacity duration-150 ${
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
            <div className="rounded border border-[#D8F29D]/45 bg-[#050706]/92 px-3 py-1.5">
              <div className="flex items-center gap-2 font-mono-tech text-[9px] tracking-[0.22em] text-[#D8F29D] uppercase">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#D8F29D]" />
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
            <div className="rounded-full border border-white/15 bg-[#050706]/88 px-3 py-1 font-mono-tech text-[9px] tracking-[0.2em] text-[#DCEFA8] uppercase">
              ROLE PARA EXPLORAR ↓ · PASSE NO NOTEBOOK
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
