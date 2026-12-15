import React, { useRef, useState } from 'react';
import { ArrowUpRight, ScanEye } from 'lucide-react';

export interface ShowcaseCardData {
  id: string;
  index: string;
  category: string;
  title: string;
  serifAccent: string;
  summary: string;
  metrics: { label: string; value: string }[];
  outerVisual: {
    badge: string;
    headline: string;
    subline: string;
    accentHex: string;
    uiLines: string[];
  };
  innerXRay: {
    layerTitle: string;
    architectureNodes: string[];
    codeSnippet: string[];
  };
  onSelectScope: () => void;
}

/**
 * Interactive Dual-Layer Card with its own localized Cursor X-Ray Cutaway Lens:
 * Moving the mouse over the card peels away the visual product UI to expose
 * the internal TriTech code, API architecture, or hardware schematic underneath!
 */
export const DualLayerXRayCard: React.FC<{ data: ShowcaseCardData }> = ({ data }) => {
  const previewRef = useRef<HTMLDivElement>(null);
  const [lens, setLens] = useState({ x: 160, y: 100, active: false });

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = previewRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setLens({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    });
  };

  return (
    <article className="glass-obsidian group relative flex flex-col justify-between rounded-2xl p-6 transition-all duration-300 hover:border-[#D8F29D]/35">
      {/* Top Meta Row */}
      <div>
        <div className="flex items-center justify-between font-mono-tech text-[11px] tracking-[0.2em] text-white/50 uppercase">
          <span>{data.index} // {data.category}</span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D8F29D]/25 bg-[#D8F29D]/10 px-2.5 py-0.5 text-[9px] text-[#D8F29D]">
            <ScanEye className="h-3 w-3" />
            RAIO-X INTERATIVO
          </span>
        </div>

        {/* Interactive Dual-Layer X-Ray Viewport inside the Card */}
        <div
          ref={previewRef}
          onPointerMove={handleMove}
          onPointerEnter={handleMove}
          onPointerLeave={() => setLens((prev) => ({ ...prev, active: false }))}
          className="relative mt-4 h-52 w-full cursor-crosshair overflow-hidden rounded-xl border border-white/10 bg-[#070B09] select-none"
        >
          {/* LAYER A: Outer Finished Product Surface */}
          <div className="absolute inset-0 flex flex-col justify-between p-5 bg-gradient-to-br from-[#0F1512] via-[#090D0B] to-[#050706]">
            <div className="flex items-center justify-between">
              <span
                className="rounded px-2 py-0.5 font-mono-tech text-[9px] font-semibold tracking-[0.18em] text-[#050706] uppercase"
                style={{ backgroundColor: data.outerVisual.accentHex }}
              >
                {data.outerVisual.badge}
              </span>
              <div className="flex gap-1.5">
                <span className="h-2 w-2 rounded-full bg-white/20" />
                <span className="h-2 w-2 rounded-full bg-white/20" />
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: data.outerVisual.accentHex }}
                />
              </div>
            </div>

            <div>
              <div className="font-serif-editorial italic text-2xl text-[#F4F7F2] leading-tight">
                {data.outerVisual.headline}
              </div>
              <p className="mt-1 text-xs text-white/55">{data.outerVisual.subline}</p>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {data.outerVisual.uiLines.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded border border-white/10 bg-white/[0.03] px-2.5 py-1.5 font-mono-tech text-[9px] text-white/70 truncate"
                >
                  {item}
                </div>
              ))}
            </div>
          </div>

          {/* LAYER B: Internal Engineering Layer revealed inside Cursor X-Ray Circle! */}
          <div
            className="pointer-events-none absolute inset-0 flex flex-col justify-between bg-[#030908] p-4 transition-opacity duration-200"
            style={{
              opacity: lens.active ? 1 : 0,
              backgroundImage:
                'radial-gradient(rgba(94, 234, 212, 0.16) 1px, transparent 0)',
              backgroundSize: '14px 14px',
              clipPath: lens.active
                ? `circle(92px at ${lens.x}px ${lens.y}px)`
                : `circle(0px at ${lens.x}px ${lens.y}px)`,
            }}
          >
            <div className="flex items-center justify-between border-b border-[#5EEAD4]/25 pb-1.5 font-mono-tech text-[9px] tracking-[0.18em] text-[#5EEAD4] uppercase">
              <span>// {data.innerXRay.layerTitle}</span>
              <span>INTERNAL_CORE</span>
            </div>

            <div className="my-1 flex flex-wrap gap-1.5">
              {data.innerXRay.architectureNodes.map((node, i) => (
                <span
                  key={i}
                  className="rounded border border-[#D8F29D]/40 bg-[#D8F29D]/15 px-2 py-0.5 font-mono-tech text-[9px] text-[#DCEFA8]"
                >
                  {node}
                </span>
              ))}
            </div>

            <div className="rounded border border-[#5EEAD4]/25 bg-black/70 p-2 font-mono-tech text-[10px] leading-relaxed text-[#5EEAD4]">
              {data.innerXRay.codeSnippet.map((line, idx) => (
                <div key={idx} className="truncate">
                  {line}
                </div>
              ))}
            </div>
          </div>

          {/* Glowing Laser Ring around Card X-Ray Portal */}
          {lens.active ? (
            <div
              className="pointer-events-none absolute h-[184px] w-[184px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#D8F29D]/80 shadow-[0_0_24px_rgba(216,242,157,0.35),inset_0_0_18px_rgba(94,234,212,0.25)]"
              style={{ left: lens.x, top: lens.y }}
            />
          ) : (
            <div className="pointer-events-none absolute right-3 bottom-2.5 rounded bg-black/60 px-2 py-0.5 font-mono-tech text-[9px] tracking-[0.16em] text-[#D8F29D]/80 uppercase backdrop-blur-sm">
              PASSE O MOUSE PARA VER POR DENTRO
            </div>
          )}
        </div>

        {/* Title & Editorial Copy */}
        <h3 className="mt-5 font-display text-xl font-bold tracking-tight text-[#F4F7F2]">
          {data.title}{' '}
          <span className="font-serif-editorial font-normal italic text-2xl text-[#D8F29D]">
            {data.serifAccent}
          </span>
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-white/65">{data.summary}</p>
      </div>

      {/* Metrics & Action */}
      <div className="mt-6 border-t border-white/10 pt-4">
        <div className="grid grid-cols-2 gap-3">
          {data.metrics.map((m, idx) => (
            <div key={idx}>
              <div className="font-mono-tech text-base font-semibold text-[#DCEFA8]">
                {m.value}
              </div>
              <div className="font-mono-tech text-[10px] tracking-[0.14em] text-white/45 uppercase">
                {m.label}
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={data.onSelectScope}
          className="mt-4 flex w-full items-center justify-between rounded-lg border border-white/12 bg-white/[0.04] px-4 py-2.5 font-mono-tech text-[11px] tracking-[0.18em] text-[#F4F7F2] uppercase transition-all hover:border-[#D8F29D]/50 hover:bg-[#D8F29D] hover:text-[#050706]"
        >
          <span>CONFIGURAR ESTE ESCOPO</span>
          <ArrowUpRight className="h-4 w-4" />
        </button>
      </div>
    </article>
  );
};
