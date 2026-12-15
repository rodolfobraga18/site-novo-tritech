import * as THREE from 'three';
import { TRITECH_LOGO_POLYGONS } from '../components/TriTechLogo';

/**
 * Renders the animated 60fps OLED screen inside the 3D Hero Notebook.
 * Inspired directly by the user's reference notebook showcase:
 * - Pitch-black OLED background (#050705) with atmospheric sage-lime aura
 * - Top telemetry bar (TRITECH.DEVS, active pill gauge, live P 000 frame index)
 * - Center large TriTech 3-slice geometric "T" with liquid chrome + mineral-lime shimmer
 *   flanked by [01] and [02] micro-annotations
 * - Bold oversized condensed pale-lime (#DCEFA8) editorial display block across the lower half
 *   with circled callout numerals ① ② ③ & underlined serif highlights
 * - Live São Paulo clock bottom-left & ©2026 bottom-right
 */
export class LaptopScreenCanvas {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private width = 1600;
  private height = 1040;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D context for laptop screen');
    }
    this.ctx = ctx;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.magFilter = THREE.LinearFilter;

    this.render(0, 0, { x: 0.5, y: 0.5, xray: 0 });
  }

  public render(
    time: number,
    scrollProgress: number,
    pointer: { x: number; y: number; xray: number }
  ) {
    const { ctx, width: w, height: h } = this;

    // 1. Deep Pitch-Black OLED Base
    ctx.fillStyle = '#040605';
    ctx.fillRect(0, 0, w, h);

    // Subtle reactive ambient glow behind logo shifting gently with mouse & time
    const glowX = w * (0.5 + (pointer.x - 0.5) * 0.08);
    const glowY = h * (0.35 + Math.sin(time * 0.9) * 0.015);
    const aura = ctx.createRadialGradient(glowX, glowY, 18, glowX, glowY, 390);
    aura.addColorStop(0, 'rgba(216, 242, 157, 0.14)');
    aura.addColorStop(0.45, 'rgba(130, 175, 95, 0.045)');
    aura.addColorStop(1, 'rgba(4, 6, 5, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    // Very subtle horizontal OLED scanlines
    ctx.fillStyle = 'rgba(216, 242, 157, 0.014)';
    for (let y = 0; y < h; y += 6) {
      ctx.fillRect(0, y, w, 1);
    }

    // 2. Top Minimal HUD Bar (Reference layout: top-left name, top-center pill bar, top-right P 000)
    ctx.save();
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(220, 239, 168, 0.82)';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('TRITECH·DEVS // STUDIO', 56, 48);

    // Top-center segmented status pill
    const pillW = 350;
    const pillH = 26;
    const pillX = (w - pillW) / 2;
    const pillY = 35;
    ctx.fillStyle = 'rgba(220, 239, 168, 0.08)';
    ctx.strokeStyle = 'rgba(220, 239, 168, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 4);
    ctx.fill();
    ctx.stroke();

    // Animated inner active indicator bar inside top pill
    const activePulse = 0.5 + 0.5 * Math.sin(time * 1.6);
    const innerBarW = 112;
    const innerBarX = pillX + 118 + Math.sin(time * 0.8) * 10;
    ctx.fillStyle = '#DCEFA8';
    ctx.beginPath();
    ctx.roundRect(innerBarX, pillY + 4, innerBarW, pillH - 8, 2);
    ctx.fill();

    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(220, 239, 168, 0.65)';
    ctx.fillText('CORE', pillX + 16, pillY + pillH / 2 + 1);
    ctx.fillStyle = '#050706';
    ctx.textAlign = 'center';
    ctx.fillText(
      pointer.xray > 0.15 ? 'X-RAY // ON' : `SYS // ${Math.round(88 + activePulse * 12)}%`,
      innerBarX + innerBarW / 2,
      pillY + pillH / 2 + 1
    );
    ctx.fillStyle = 'rgba(220, 239, 168, 0.65)';
    ctx.textAlign = 'right';
    ctx.fillText('ONLINE', pillX + pillW - 16, pillY + pillH / 2 + 1);

    // Top-right page/scroll telemetry counter (P 000)
    const frameIndex = String(Math.min(999, Math.floor(scrollProgress * 900 + (time * 4) % 24))).padStart(
      3,
      '0'
    );
    ctx.font = '600 19px "JetBrains Mono", monospace';
    ctx.fillStyle = '#DCEFA8';
    ctx.textAlign = 'right';
    ctx.fillText(`P ${frameIndex}`, w - 56, 48);
    ctx.restore();

    // 3. Center Animated TriTech 3-Slice Emblem + Orbital Rings + Side Annotations
    const centerX = w * 0.5;
    const centerY = h * 0.34 + Math.sin(time * 1.5) * 6;

    // Subtle animated geometric orbital arcs around logo
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.strokeStyle = 'rgba(220, 239, 168, 0.14)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(0, 0, 178, time * 0.45, time * 0.45 + Math.PI * 0.68);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(94, 234, 212, 0.13)';
    ctx.beginPath();
    ctx.arc(0, 0, 198, -time * 0.32 + Math.PI, -time * 0.32 + Math.PI * 1.55);
    ctx.stroke();

    // Small reticle crosshairs at cardinal points
    const crossDist = 214;
    ctx.fillStyle = 'rgba(220, 239, 168, 0.38)';
    ctx.font = '400 15px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('+', -crossDist, 0);
    ctx.fillText('+', crossDist, 0);
    ctx.restore();

    // Draw the 3-slice TriTech "T" logo with liquid-chrome + pale mineral-lime light sweep
    ctx.save();
    const logoScale = 3.05;
    // Center the 0..100 x 0..108 logo around (centerX, centerY)
    const originX = centerX - 50 * logoScale;
    const originY = centerY - 56 * logoScale;

    // Animated diagonal specular gradient across the logo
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

    ctx.shadowColor = 'rgba(216, 242, 157, 0.32)';
    ctx.shadowBlur = 28;

    TRITECH_LOGO_POLYGONS.forEach((poly, sliceIdx) => {
      // Subtle staggered breathing along the 38.2° diagonal slice vector!
      const wave = Math.sin(time * 2.1 - sliceIdx * 0.85) * 3.8;
      const dx = wave * 0.78;
      const dy = -wave * 0.62;

      ctx.beginPath();
      poly.forEach(([px, py], i) => {
        const sx = originX + px * logoScale + dx;
        const sy = originY + py * logoScale + dy;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.closePath();

      ctx.fillStyle = metalGrad;
      ctx.fill();

      // Crisp specular rim edge on each polygon
      ctx.strokeStyle =
        sliceIdx === 2 ? 'rgba(220, 239, 168, 0.75)' : 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    });
    ctx.restore();

    // Left & Right micro-bracket annotations flanking the logo (just like reference image!)
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(220, 239, 168, 0.9)';
    ctx.fillText('[T · 01]', w * 0.21, centerY - 10);
    ctx.font = '500 14px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(244, 247, 242, 0.62)';
    ctx.fillText('TRI-TECH // TRÊS PILARES.', w * 0.21, centerY + 14);

    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(220, 239, 168, 0.9)';
    ctx.fillText('[IA · 02]', w * 0.79, centerY - 10);
    ctx.font = '500 14px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(244, 247, 242, 0.62)';
    ctx.fillText('CÓDIGO, AUTOMAÇÃO & HARDWARE.', w * 0.79, centerY + 14);
    ctx.restore();

    // 4. Lower-Half Bold Stacked Editorial Typography Block (matching the reference laptop screen!)
    ctx.save();
    const startX = 56;
    const baseLineY = 638;
    const lineHeight = 72;

    // Active spotlight cycling across the 3 pillars ① ② ③
    const activePillar = Math.floor((time * 0.45) % 3); // 0, 1, or 2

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
      segments.forEach((seg) => {
        const isHighlighted =
          seg.pillarIndex !== undefined && seg.pillarIndex === activePillar;

        if (seg.style === 'serif') {
          ctx.font = 'italic 400 72px "Instrument Serif", Georgia, serif';
          ctx.fillStyle = isHighlighted ? '#FFFFFF' : '#DCEFA8';
        } else if (seg.style === 'badge') {
          ctx.font = '500 44px "JetBrains Mono", monospace';
          ctx.fillStyle = isHighlighted ? '#5EEAD4' : 'rgba(220, 239, 168, 0.78)';
        } else {
          ctx.font = '700 63px "Space Grotesk", sans-serif';
          ctx.fillStyle = '#DCEFA8';
        }

        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(seg.text, cursorX, y);

        const measured = ctx.measureText(seg.text).width;

        if (seg.underline) {
          ctx.fillStyle = isHighlighted
            ? '#FFFFFF'
            : 'rgba(220, 239, 168, 0.62)';
          ctx.fillRect(cursorX, y + 7, measured, isHighlighted ? 3.5 : 2);
        }

        cursorX += measured + (seg.style === 'badge' ? 14 : 12);
      });
      return cursorX;
    };

    // Line 1
    drawEditorialLine(
      [
        { text: 'SOMOS A' },
        { text: 'TRITECH.', style: 'serif', underline: true },
        { text: 'ENGENHARIA DIGITAL' },
      ],
      baseLineY
    );

    // Line 2
    drawEditorialLine(
      [
        { text: 'CRIANDO' },
        { text: 'SITES & SOFTWARES', style: 'serif', pillarIndex: 0, underline: true },
        { text: '①', style: 'badge', pillarIndex: 0 },
        { text: 'SOB MEDIDA,' },
      ],
      baseLineY + lineHeight
    );

    // Line 3
    drawEditorialLine(
      [
        { text: 'ESCALANDO OPERAÇÕES COM' },
        { text: 'CHATBOTS & IA', style: 'serif', pillarIndex: 1, underline: true },
        { text: '②', style: 'badge', pillarIndex: 1 },
      ],
      baseLineY + lineHeight * 2
    );

    // Line 4 (indented right like the reference photo's bottom line!)
    const endCursorX = drawEditorialLine(
      [
        { text: 'E PERFORMANCE EM' },
        { text: 'HARDWARE', style: 'serif', pillarIndex: 2, underline: true },
        { text: '③', style: 'badge', pillarIndex: 2 },
      ],
      baseLineY + lineHeight * 3,
      290
    );

    // Blinking block cursor at the end of line 4
    if (Math.sin(time * 5.5) > 0) {
      ctx.fillStyle = '#DCEFA8';
      ctx.fillRect(endCursorX + 4, baseLineY + lineHeight * 3 - 48, 22, 52);
    }
    ctx.restore();

    // 5. Bottom Corner Micro-Telemetry (Live BR Clock bottom-left, ©2026 bottom-right)
    ctx.save();
    const now = new Date();
    const timeStr = now.toLocaleTimeString('pt-BR', { hour12: false });
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(220, 239, 168, 0.78)';
    ctx.textAlign = 'left';
    ctx.fillText(`BRASIL_SP // ${timeStr}`, 56, h - 38);

    // Subtle live waveform bars near bottom center
    const waveBaseX = 365;
    for (let i = 0; i < 18; i++) {
      const barH = 5 + Math.abs(Math.sin(time * 3.8 + i * 0.55)) * 14;
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(94, 234, 212, 0.65)' : 'rgba(220, 239, 168, 0.45)';
      ctx.fillRect(waveBaseX + i * 8, h - 34 - barH, 4, barH);
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(220, 239, 168, 0.78)';
    ctx.fillText('©2026 TRITECH_DEVS', w - 56, h - 38);
    ctx.restore();

    this.texture.needsUpdate = true;
  }

  public dispose() {
    this.texture.dispose();
  }
}
