import React, { useEffect, useState } from 'react';

const CIPHER_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789//[]#_+-=';

interface CipherTextProps {
  text: string;
  active?: boolean;
  className?: string;
  speedMs?: number;
}

/**
 * Edolus-inspired character-scramble / cipher decode animation.
 */
export const CipherText: React.FC<CipherTextProps> = ({
  text,
  active = true,
  className = '',
  speedMs = 24,
}) => {
  const [display, setDisplay] = useState(text);

  useEffect(() => {
    if (!active) {
      setDisplay(text);
      return;
    }

    let iteration = 0;
    const totalLength = text.length;
    const step = Math.max(0.45, totalLength / 26);

    const interval = window.setInterval(() => {
      const next = text
        .split('')
        .map((char, idx) => {
          if (char === ' ' || char === '\n') return char;
          if (idx < iteration) return text[idx];
          return CIPHER_CHARS[Math.floor(Math.random() * CIPHER_CHARS.length)];
        })
        .join('');

      setDisplay(next);
      iteration += step;

      if (iteration >= totalLength) {
        setDisplay(text);
        window.clearInterval(interval);
      }
    }, speedMs);

    return () => window.clearInterval(interval);
  }, [text, active, speedMs]);

  return <span className={className}>{display}</span>;
};
