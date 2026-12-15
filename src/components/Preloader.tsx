import React, { useEffect, useState } from 'react';
import { TriTechLogo } from './TriTechLogo';

interface PreloaderProps {
  onComplete: () => void;
}

export const Preloader: React.FC<PreloaderProps> = ({ onComplete }) => {
  const [progress, setProgress] = useState(0);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const start = performance.now();
    const duration = 1350;
    let raf = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      // Smooth cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      setProgress(Math.round(eased * 100));

      if (t < 1) {
        raf = window.requestAnimationFrame(tick);
      } else {
        setExiting(true);
        window.setTimeout(onComplete, 520);
      }
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [onComplete]);

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#050706] px-6 py-10 transition-all duration-500 ${
        exiting ? 'pointer-events-none opacity-0 scale-[1.03]' : 'opacity-100 scale-100'
      }`}
    >
      <div className="flex w-full max-w-6xl items-center justify-between font-mono-tech text-[11px] tracking-[0.22em] text-[#F4F7F2]/45 uppercase">
        <span>TRITECH_DEVS // BOOT.SEQ</span>
        <span>SHADER X-RAY // WEBGL2</span>
      </div>

      <div className="flex flex-col items-center gap-6">
        <div className="relative flex items-center justify-center p-6">
          <div className="absolute inset-0 rounded-full bg-[#D8F29D]/10 blur-2xl" />
          <TriTechLogo size={68} metallic animatedAssemble />
        </div>

        <div className="flex flex-col items-center gap-2">
          <div className="font-mono-tech text-3xl font-semibold tracking-[0.18em] text-[#D8F29D]">
            {String(progress).padStart(3, '0')}%
          </div>
          <div className="h-[2px] w-52 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-gradient-to-r from-[#D8F29D] via-[#F4F7F2] to-[#5EEAD4] transition-all duration-75"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="mt-2 font-mono-tech text-[10px] tracking-[0.26em] text-white/45 uppercase">
            + INICIALIZANDO ARQUITETURA TRIDIMENSIONAL
          </p>
        </div>
      </div>

      <div className="flex w-full max-w-6xl items-center justify-between font-mono-tech text-[11px] tracking-[0.2em] text-[#F4F7F2]/35 uppercase">
        <span>SITES · AUTOMAÇÃO IA · HARDWARE</span>
        <span>BRASIL // ©2026</span>
      </div>
    </div>
  );
};
