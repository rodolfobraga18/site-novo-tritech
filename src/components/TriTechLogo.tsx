import React from 'react';

/**
 * Exact 3-slice geometric TriTech "T" polygons (normalized 0..100 x 0..108 space),
 * faithfully reconstructed from @tritech_devs official brand emblem.
 */
export const TRITECH_LOGO_POLYGONS: [number, number][][] = [
  // Slice 1: Top-left bar & upper stem tooth
  [
    [12, 22],
    [64, 22],
    [31, 48],
    [31, 41],
    [3, 41],
  ],
  // Slice 2: Top-right wing & diagonal middle blade
  [
    [72.3, 22],
    [97, 22],
    [88, 41],
    [71, 41],
    [31, 72.5],
    [31, 54.5],
  ],
  // Slice 3: Lower vertical-sided spear stem
  [
    [40, 71.9],
    [70, 48.3],
    [70, 76.5],
    [40, 93],
  ],
];

export const TRITECH_SVG_PATHS = TRITECH_LOGO_POLYGONS.map(
  (poly) =>
    poly
      .map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'} ${x} ${y}`)
      .join(' ') + ' Z'
);

interface TriTechLogoProps {
  className?: string;
  size?: number;
  withWordmark?: boolean;
  accentThirdSlice?: boolean;
  metallic?: boolean;
  animatedAssemble?: boolean;
}

export const TriTechLogo: React.FC<TriTechLogoProps> = ({
  className = '',
  size = 32,
  withWordmark = false,
  accentThirdSlice = false,
  metallic = false,
  animatedAssemble = false,
}) => {
  const gradId = React.useId();

  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <svg
        width={size}
        height={Math.round(size * 1.05)}
        viewBox="0 0 100 105"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="TriTech Logo"
        className="shrink-0 overflow-visible"
      >
        {metallic ? (
          <defs>
            <linearGradient id={gradId} x1="10%" y1="10%" x2="90%" y2="95%">
              <stop offset="0%" stopColor="#D8F29D" />
              <stop offset="42%" stopColor="#F4F7F2" />
              <stop offset="76%" stopColor="#93A390" />
              <stop offset="100%" stopColor="#DCEFA8" />
            </linearGradient>
          </defs>
        ) : null}

        {TRITECH_SVG_PATHS.map((d, idx) => {
          const fill = metallic
            ? `url(#${gradId})`
            : accentThirdSlice && idx === 2
              ? '#D8F29D'
              : 'currentColor';

          return (
            <path
              key={idx}
              d={d}
              fill={fill}
              style={
                animatedAssemble
                  ? {
                      transition: `transform 0.75s cubic-bezier(0.16, 1, 0.3, 1) ${idx * 90}ms, opacity 0.6s ease ${idx * 90}ms`,
                    }
                  : undefined
              }
            />
          );
        })}
      </svg>

      {withWordmark ? (
        <span
          aria-hidden="true"
          className="font-sans font-bold tracking-[-0.04em] text-[1.08em] leading-none"
        >
          <span className="italic">riTech</span>
          <span className="ml-1.5 font-mono-tech text-[0.54em] font-medium uppercase tracking-[0.22em] text-[#D8F29D]/80 not-italic align-middle">
            DEVS
          </span>
        </span>
      ) : null}
    </span>
  );
};
