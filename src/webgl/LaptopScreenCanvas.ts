import * as THREE from 'three';
import { TRITECH_LOGO_POLYGONS } from '../components/TriTechLogo';

/**
 * High-performance OLED screen texture renderer for the 3D Hero Notebook.
 * Optimizations:
 * - Crisp 1024x664 resolution (60% fewer pixels uploaded vs 1600x1040, same visual clarity)
 * - generateMipmaps = false (eliminates expensive per-frame GPU mipmap pyramid rebuild)
 * - Zero ctx.shadowBlur & zero 170-line scanline fillRect loops
 * - Throttled internally to ~20 Hz (50ms) so animations stay silky while cutting GPU upload load by ~90%
 */
export class LaptopScreenCanvas {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private width: number;
  private height: number;
  private scale: number;
  private minInterval: number;
  private lastRenderTime = -1;
  private cachedTimeStr = '';
  private lastClockSecond = -1;

  constructor(isMobile = false) {
    this.width = isMobile ? 768 : 1024;
    this.height = isMobile ? 498 : 664;
    this.scale = this.width / 1600;
    this.minInterval = isMobile ? 0.068 : 0.05; // ~15Hz on mobile, ~20Hz on desktop

    this.canvas = document.createElement('canvas');
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    const ctx = this.canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      throw new Error('Could not initialize 2D context for laptop screen');
    }
    this.ctx = ctx;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.generateMipmaps = false;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;

    this.render(0, 0, { x: 0.5, y: 0.5, xray: 0 }, true);
  }

  public render(
    time: number,
    scrollProgress: number,
    pointer: { x: number; y: number; xray: number },
    force = false
  ) {
    // Throttle canvas redraws & GPU texture upload
    if (!force && time - this.lastRenderTime < this.minInterval) {
      return;
    }
    this.lastRenderTime = time;

    const { ctx } = this;
    const w = 1600;
    const h = 1040;

    ctx.save();
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);

    // 1. Deep Pitch-Black OLED Base
    ctx.fillStyle = '#040605';
    ctx.fillRect(0, 0, w, h);

    // Subtle reactive ambient glow behind logo
    const glowX = w * (0.5 + (pointer.x - 0.5) * 0.08);
    const glowY = h * (0.35 + Math.sin(time * 0.9) * 0.015);
    const aura = ctx.createRadialGradient(glowX, glowY, 18, glowX, glowY, 390);
    aura.addColorStop(0, 'rgba(216, 242, 157, 0.14)');
    aura.addColorStop(0.45, 'rgba(130, 175, 95, 0.045)');
    aura.addColorStop(1, 'rgba(4, 6, 5, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    // 2. Top macOS-Style Menu Bar Flanking the Center MacBook Camera Notch!
    // Subtle dark translucent menu strip across top 46px
    ctx.fillStyle = 'rgba(14, 20, 17, 0.55)';
    ctx.fillRect(0, 0, w, 46);
    ctx.fillStyle = 'rgba(220, 239, 168, 0.1)';
    ctx.fillRect(0, 46, w, 1);

    // Left of Camera Notch: Brand + Active Studio Pill
    ctx.font = '600 17px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(220, 239, 168, 0.9)';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('TRITECH·DEVS // STUDIO', 46, 24);

    ctx.fillStyle = '#DCEFA8';
    ctx.fillRect(326, 11, 108, 24);
    ctx.fillStyle = '#050706';
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('01 · STUDIO', 380, 24);

    // Right of Camera Notch (x > 920): Live Telemetry Pill + Frame Counter
    const activePulse = 0.5 + 0.5 * Math.sin(time * 1.6);
    const pillW = 248;
    const pillH = 24;
    const pillX = w - 46 - 110 - pillW;
    const pillY = 11;
    ctx.fillStyle = 'rgba(220, 239, 168, 0.08)';
    ctx.strokeStyle = 'rgba(220, 239, 168, 0.26)';
    ctx.lineWidth = 1.2;
    ctx.fillRect(pillX, pillY, pillW, pillH);
    ctx.strokeRect(pillX, pillY, pillW, pillH);

    ctx.font = '600 12.5px "JetBrains Mono", monospace';
    ctx.fillStyle = pointer.xray > 0.15 ? '#5EEAD4' : '#DCEFA8';
    ctx.textAlign = 'center';
    ctx.fillText(
      pointer.xray > 0.15
        ? 'X-RAY // INTERNAL ON'
        : `CORE // SYS ${Math.round(88 + activePulse * 12)}% · ONLINE`,
      pillX + pillW / 2,
      24
    );

    const frameIndex = String(
      Math.min(999, Math.floor(scrollProgress * 900 + ((time * 4) % 24)))
    ).padStart(3, '0');
    ctx.font = '600 17px "JetBrains Mono", monospace';
    ctx.fillStyle = '#DCEFA8';
    ctx.textAlign = 'right';
    ctx.fillText(`P ${frameIndex}`, w - 46, 24);

    // Whisper-subtle diagonal anti-reflective glass sheen across upper-right corner
    const glassSheen = ctx.createLinearGradient(w * 0.55, 0, w, h * 0.48);
    glassSheen.addColorStop(0, 'rgba(255, 255, 255, 0.026)');
    glassSheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.008)');
    glassSheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glassSheen;
    ctx.fillRect(w * 0.45, 0, w * 0.55, h * 0.55);

    // 3. Center Animated TriTech 3-Slice Emblem + Orbital Arcs
    const centerX = w * 0.5;
    const centerY = h * 0.34 + Math.sin(time * 1.5) * 6;

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.strokeStyle = 'rgba(220, 239, 168, 0.16)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 178, time * 0.45, time * 0.45 + Math.PI * 0.68);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(94, 234, 212, 0.15)';
    ctx.beginPath();
    ctx.arc(0, 0, 198, -time * 0.32 + Math.PI, -time * 0.32 + Math.PI * 1.55);
    ctx.stroke();

    ctx.fillStyle = 'rgba(220, 239, 168, 0.42)';
    ctx.font = '400 16px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('+', -214, 0);
    ctx.fillText('+', 214, 0);
    ctx.restore();

    // Draw TriTech 3-slice geometric "T" with liquid-chrome + pale-lime light sweep (no slow shadowBlur!)
    const logoScale = 3.05;
    const originX = centerX - 50 * logoScale;
    const originY = centerY - 56 * logoScale;

    const sweepOffset = Math.sin(time * 1.35) * 90;
    const metalGrad = ctx.createLinearGradient(
      originX + sweepOffset,
      originY,
      originX + 100 * logoScale - sweepOffset * 0.5,
      originY + 105 * logoScale
    );
    metalGrad.addColorStop(0, '#E5F7B2');
    metalGrad.addColorStop(0.28, '#FFFFFF');
    metalGrad.addColorStop(0.55, '#9BA996');
    metalGrad.addColorStop(0.78, '#DCEFA8');
    metalGrad.addColorStop(1, '#263024');

    TRITECH_LOGO_POLYGONS.forEach((poly, sliceIdx) => {
      const wave = Math.sin(time * 2.1 - sliceIdx * 0.85) * 3.8;
      const dx = wave * 0.78;
      const dy = -wave * 0.62;

      ctx.beginPath();
      for (let i = 0; i < poly.length; i++) {
        const sx = originX + poly[i][0] * logoScale + dx;
        const sy = originY + poly[i][1] * logoScale + dy;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();

      ctx.fillStyle = metalGrad;
      ctx.fill();

      ctx.strokeStyle =
        sliceIdx === 2 ? 'rgba(220, 239, 168, 0.8)' : 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    });

    // Side bracket micro-annotations
    ctx.textAlign = 'center';
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(220, 239, 168, 0.92)';
    ctx.fillText('[T · 01]', w * 0.21, centerY - 10);
    ctx.font = '500 14px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(244, 247, 242, 0.65)';
    ctx.fillText('TRI-TECH // TRÊS PILARES.', w * 0.21, centerY + 14);

    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(220, 239, 168, 0.92)';
    ctx.fillText('[IA · 02]', w * 0.79, centerY - 10);
    ctx.font = '500 14px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(244, 247, 242, 0.65)';
    ctx.fillText('CÓDIGO, AUTOMAÇÃO & HARDWARE.', w * 0.79, centerY + 14);

    // 4. Lower-Half Bold Stacked Editorial Typography Block
    const startX = 56;
    const baseLineY = 638;
    const lineHeight = 72;
    const activePillar = Math.floor((time * 0.45) % 3);

    const drawEditorialLine = (
      segments: {
        text: string;
        style?: 'bold' | 'serif' | 'badge';
        pillarIndex?: number;
        underline?: boolean;
      }[],
      y: number,
      indentX = 0
    ) => {
      let cursorX = startX + indentX;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        const isHighlighted =
          seg.pillarIndex !== undefined && seg.pillarIndex === activePillar;

        if (seg.style === 'serif') {
          ctx.font = 'italic 400 72px "Instrument Serif", Georgia, serif';
          ctx.fillStyle = isHighlighted ? '#FFFFFF' : '#DCEFA8';
        } else if (seg.style === 'badge') {
          ctx.font = '500 44px "JetBrains Mono", monospace';
          ctx.fillStyle = isHighlighted ? '#5EEAD4' : 'rgba(220, 239, 168, 0.8)';
        } else {
          ctx.font = '700 63px "Space Grotesk", sans-serif';
          ctx.fillStyle = '#DCEFA8';
        }

        ctx.fillText(seg.text, cursorX, y);
        const measured = ctx.measureText(seg.text).width;

        if (seg.underline) {
          ctx.fillStyle = isHighlighted ? '#FFFFFF' : 'rgba(220, 239, 168, 0.65)';
          ctx.fillRect(cursorX, y + 7, measured, isHighlighted ? 3.5 : 2);
        }

        cursorX += measured + (seg.style === 'badge' ? 14 : 12);
      }
      return cursorX;
    };

    drawEditorialLine(
      [
        { text: 'SOMOS A' },
        { text: 'TRITECH.', style: 'serif', underline: true },
        { text: 'ENGENHARIA DIGITAL' },
      ],
      baseLineY
    );

    drawEditorialLine(
      [
        { text: 'CRIANDO' },
        { text: 'SITES & SOFTWARES', style: 'serif', pillarIndex: 0, underline: true },
        { text: '①', style: 'badge', pillarIndex: 0 },
        { text: 'SOB MEDIDA,' },
      ],
      baseLineY + lineHeight
    );

    drawEditorialLine(
      [
        { text: 'ESCALANDO OPERAÇÕES COM' },
        { text: 'CHATBOTS & IA', style: 'serif', pillarIndex: 1, underline: true },
        { text: '②', style: 'badge', pillarIndex: 1 },
      ],
      baseLineY + lineHeight * 2
    );

    const endCursorX = drawEditorialLine(
      [
        { text: 'E PERFORMANCE EM' },
        { text: 'HARDWARE', style: 'serif', pillarIndex: 2, underline: true },
        { text: '③', style: 'badge', pillarIndex: 2 },
      ],
      baseLineY + lineHeight * 3,
      290
    );

    if (Math.sin(time * 5.5) > 0) {
      ctx.fillStyle = '#DCEFA8';
      ctx.fillRect(endCursorX + 4, baseLineY + lineHeight * 3 - 48, 22, 52);
    }

    // 5. Bottom Corner Micro-Telemetry (cache clock string per second!)
    const sec = Math.floor(Date.now() / 1000);
    if (sec !== this.lastClockSecond) {
      this.lastClockSecond = sec;
      this.cachedTimeStr = new Date().toLocaleTimeString('pt-BR', { hour12: false });
    }
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(220, 239, 168, 0.8)';
    ctx.textAlign = 'left';
    ctx.fillText(`BRASIL_SP // ${this.cachedTimeStr}`, 56, h - 38);

    const waveBaseX = 365;
    for (let i = 0; i < 16; i++) {
      const barH = 5 + Math.abs(Math.sin(time * 3.8 + i * 0.55)) * 14;
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(94, 234, 212, 0.68)' : 'rgba(220, 239, 168, 0.48)';
      ctx.fillRect(waveBaseX + i * 8, h - 34 - barH, 4, barH);
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(220, 239, 168, 0.8)';
    ctx.fillText('©2026 TRITECH_DEVS', w - 56, h - 38);

    ctx.restore();
    this.texture.needsUpdate = true;
  }

  public dispose() {
    this.texture.dispose();
  }
}
