import React, { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import {
  ArrowDown,
  Instagram,
  RotateCcw,
  ScanEye,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SceneEngine, XRayTelemetry } from './webgl/SceneEngine';
import { TriTechLogo } from './components/TriTechLogo';
import { Preloader } from './components/Preloader';
import { XRayCursorHUD } from './components/XRayCursorHUD';
import { CipherText } from './components/CipherText';
import {
  DualLayerXRayCard,
  ShowcaseCardData,
} from './components/DualLayerXRayCard';
import { ProjectConfigurator } from './components/ProjectConfigurator';
import { soundEngine } from './utils/soundEngine';

gsap.registerPlugin(ScrollTrigger);

const STAGE_NAV = [
  { id: 'hero', code: '01', label: 'STUDIO' },
  { id: 'software', code: '02', label: 'SOFTWARE' },
  { id: 'automation', code: '03', label: 'IA & BOTS' },
  { id: 'hardware', code: '04', label: 'HARDWARE' },
  { id: 'ecosystem', code: '05', label: 'CASES' },
  { id: 'contact', code: '06', label: 'CONTATO' },
];

export const App: React.FC = () => {
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const bgVideoRef = useRef<HTMLVideoElement>(null);
  const engineRef = useRef<SceneEngine | null>(null);
  const lenisRef = useRef<Lenis | null>(null);

  const [booted, setBooted] = useState(false);
  const [audioOn, setAudioOn] = useState(false);
  const [xrayPinned, setXrayPinned] = useState(false);
  const [preselectedPillar, setPreselectedPillar] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<XRayTelemetry>({
    active: false,
    componentLabel: 'LENTE X-RAY // PASSE O CURSOR NO PRODUTO',
    metricLabel: 'INSPEÇÃO INTERNA EM TEMPO REAL',
    stageIndex: 0,
    flipTooltipLeft: false,
    overForegroundUI: false,
  });

  const handlePreloaderDone = useCallback(() => {
    setBooted(true);
  }, []);

  // Initialize Three.js WebGL Engine + Lenis Smooth Inertial Scroll + GSAP ScrollTrigger
  useEffect(() => {
    const container = canvasContainerRef.current;
    if (!container) return;

    const engine = new SceneEngine(container, (nextTelemetry) => {
      setTelemetry(nextTelemetry);
    });
    engineRef.current = engine;

    const isTouchDevice =
      window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

    // Cache maxScroll to prevent forced DOM layout reflow on every scroll tick
    let cachedMaxScroll = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight
    );
    const updateMaxScroll = () => {
      cachedMaxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
    };
    window.addEventListener('resize', updateMaxScroll, { passive: true });
    window.addEventListener('orientationchange', updateMaxScroll, { passive: true });

    // Use native 120Hz OS momentum scrolling on iOS/Android; smooth Lenis wheel on desktop
    let lenis: Lenis | null = null;
    let onGsapTick: ((time: number) => void) | null = null;

    const handleNativeTouchScroll = () => {
      ScrollTrigger.update();
      engine.setScrollProgress(window.scrollY / cachedMaxScroll);
    };

    if (!isTouchDevice) {
      lenis = new Lenis({
        lerp: 0.1,
        smoothWheel: true,
        wheelMultiplier: 1.0,
      });
      lenisRef.current = lenis;

      lenis.on('scroll', ({ scroll }: { scroll: number }) => {
        ScrollTrigger.update();
        engine.setScrollProgress(scroll / cachedMaxScroll);
      });

      onGsapTick = (time: number) => {
        lenis?.raf(time * 1000);
      };
      gsap.ticker.add(onGsapTick);
      gsap.ticker.lagSmoothing(0);
    } else {
      window.addEventListener('scroll', handleNativeTouchScroll, { passive: true });
    }

    // Ensure iOS Safari background video starts reliably (and unlocks on first touch if Low Power Mode pauses autoplay)
    const videoEl = bgVideoRef.current;
    const ensureVideoPlay = () => {
      if (!videoEl) return;
      videoEl.muted = true;
      videoEl.play().catch(() => {});
    };
    ensureVideoPlay();
    window.addEventListener('touchstart', ensureVideoPlay, { once: true, passive: true });

    // Lightweight GPU-composited section reveals (avoids continuous scrub style thrash)
    const panels = gsap.utils.toArray<HTMLElement>('[data-scroll-panel]');
    panels.forEach((panel) => {
      gsap.fromTo(
        panel,
        { opacity: 0, y: 24 },
        {
          opacity: 1,
          y: 0,
          duration: 0.6,
          ease: 'power3.out',
          force3D: true,
          scrollTrigger: {
            trigger: panel,
            start: 'top 84%',
            toggleActions: 'play none none reverse',
          },
        }
      );
    });

    return () => {
      window.removeEventListener('resize', updateMaxScroll);
      window.removeEventListener('orientationchange', updateMaxScroll);
      window.removeEventListener('scroll', handleNativeTouchScroll);
      window.removeEventListener('touchstart', ensureVideoPlay);
      if (onGsapTick) gsap.ticker.remove(onGsapTick);
      ScrollTrigger.getAll().forEach((t) => t.kill());
      lenis?.destroy();
      lenisRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const scrollToSection = (id: string, pillarToSelect?: string) => {
    soundEngine.playHoverTick(700);
    if (pillarToSelect) {
      setPreselectedPillar(pillarToSelect);
    }
    const target = document.getElementById(id);
    if (!target) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(target, { duration: 1.4 });
    } else {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleToggleAudio = () => {
    const active = soundEngine.toggle();
    setAudioOn(active);
  };

  const handleTogglePinnedXRay = () => {
    soundEngine.playHoverTick(760);
    if (engineRef.current) {
      setXrayPinned(engineRef.current.togglePinnedXRay());
    }
  };

  const showcaseCards: ShowcaseCardData[] = [
    {
      id: 'case-web',
      index: '01',
      category: 'SITES & SISTEMAS',
      title: 'Presença Digital &',
      serifAccent: 'alta conversão.',
      summary:
        'Seu cliente viu o post no Instagram. E depois? Criamos landing pages cinematográficas, portfólios de luxo e sistemas web sob medida que transformam atenção em vendas.',
      metrics: [
        { value: '< 0.8s', label: 'CARREGAMENTO EDGE' },
        { value: '+280%', label: 'RETENÇÃO & LEADS' },
      ],
      outerVisual: {
        badge: 'PORTFÓLIO & SAAS',
        headline: 'Seu cliente viu o post. E depois?',
        subline: 'Design editorial escuro, animações 3D fluidas e jornada focada em fechamento.',
        accentHex: '#D8F29D',
        uiLines: ['UI/UX Sob Medida', 'SEO Técnico 100', 'Painel Admin'],
      },
      innerXRay: {
        layerTitle: 'REACT + EDGE API + ANALYTICS',
        architectureNodes: ['TypeScript', 'WebGL 60fps', 'SSR / Edge CDN', 'PIX / Stripe'],
        codeSnippet: [
          'export async function deployPipeline() {',
          '  await edgeCache.warm({ region: "gru1" });',
          '  return { lighthouse: 100, status: "LIVE" };',
          '}',
        ],
      },
      onSelectScope: () => scrollToSection('contact', 'software'),
    },
    {
      id: 'case-ai',
      index: '02',
      category: 'CHATBOTS & IA',
      title: 'Atendimento Neural &',
      serifAccent: 'automação 24/7.',
      summary:
        'Agentes inteligentes para WhatsApp, Instagram e Web que qualificam leads na hora, tiram dúvidas complexas, agendam reuniões e atualizam seu CRM sem intervenção manual.',
      metrics: [
        { value: '24 / 7', label: 'OPERAÇÃO AUTÔNOMA' },
        { value: '1.1s', label: 'TEMPO DE RESPOSTA' },
      ],
      outerVisual: {
        badge: 'WHATSAPP + IA',
        headline: 'Zero leads perdidos de madrugada.',
        subline: 'Conversas naturais com contexto do seu negócio e repasse inteligente para humanos.',
        accentHex: '#5EEAD4',
        uiLines: ['Triagem IA', 'Agendamento Auto', 'Sync CRM'],
      },
      innerXRay: {
        layerTitle: 'LLM ROUTER + WEBHOOK ENGINE',
        architectureNodes: ['WhatsApp API', 'RAG Context', 'CRM Webhook', 'Anti-Hallucination'],
        codeSnippet: [
          'onMessage(async (lead) => {',
          '  const intent = await neuralClassifier(lead);',
          '  return crm.createDeal({ score: 98, intent });',
          '});',
        ],
      },
      onSelectScope: () => scrollToSection('contact', 'automation'),
    },
    {
      id: 'case-hw',
      index: '03',
      category: 'HARDWARE & INFRA',
      title: 'Engenharia Térmica &',
      serifAccent: 'performance pura.',
      summary:
        'Manutenção especializada de computadores e notebooks corporativos ou gamers: diagnóstico eletrônico, otimização térmica, upgrades NVMe/RAM e montagem de workstations.',
      metrics: [
        { value: '-18°C', label: 'REDUÇÃO TÉRMICA MÉDIA' },
        { value: '100%', label: 'ESTABILIDADE SOB CARGA' },
      ],
      outerVisual: {
        badge: 'LABORATÓRIO PRO',
        headline: 'Máquinas rápidas como no primeiro dia.',
        subline: 'Limpeza técnica detalhada, pasta térmica premium e calibração completa de sistema.',
        accentHex: '#F59E0B',
        uiLines: ['Curva Térmica', 'Upgrade SSD/RAM', 'Checkup VRM'],
      },
      innerXRay: {
        layerTitle: 'DIAGNÓSTICO TÉRMICO & I/O',
        architectureNodes: ['Thermal Grizzly', 'NVMe Gen4/5', 'BIOS Tuning', 'Stress Test 100%'],
        codeSnippet: [
          '[DIAGNOSTIC_PASS] CPU_PACKAGE: 41°C (IDLE)',
          '[STORAGE_IO] READ: 7,340 MB/s // HEALTH: 100%',
          '[SYSTEM_OS] KERNEL & DRIVERS // OPTIMIZED',
        ],
      },
      onSelectScope: () => scrollToSection('contact', 'hardware'),
    },
  ];

  return (
    <div className="relative min-h-screen bg-[#050706] text-[#F4F7F2]">
      {!booted ? <Preloader onComplete={handlePreloaderDone} /> : null}

      {/* Custom Atmospheric Cyber Studio Video Background with Subtle Mouse Parallax */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#050706]"
      >
        <div
          className="h-full w-full will-change-transform transition-transform duration-700 ease-out"
          style={{
            transform: 'translate3d(var(--bg-px, 0px), var(--bg-py, 0px), 0) scale(1.04)',
          }}
        >
          <video
            ref={bgVideoRef}
            src="/hero-bg.mp4"
            poster="/hero-bg.jpg?v=2"
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            disablePictureInPicture
            className="h-full w-full object-cover object-center transition-opacity duration-700"
            style={{
              opacity: telemetry.stageIndex === 0 ? 1 : 0.16,
            }}
          />
        </div>
      </div>

      {/* Fixed Full-Viewport Transparent 3D WebGL Canvas */}
      <div
        ref={canvasContainerRef}
        className="fixed inset-0 z-[5] h-[100dvh] w-screen overflow-hidden"
      />

      {/* Subtle Atmospheric Vignette Edges (keeps center 3D crystal clear!) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, transparent 52%, rgba(5, 7, 6, 0.72) 100%)',
        }}
      />

      {/* Edolus-Style Floating Cursor X-Ray Reticle */}
      <XRayCursorHUD telemetry={telemetry} />

      {/* Persistent Minimal Edolus-Inspired Top Tactical Bar (iOS Dynamic Island & Notch Safe) */}
      <header
        data-ui-interactive
        className="pt-safe-header fixed top-0 right-0 left-0 z-40 border-b border-white/[0.06] bg-[#050706]/88 md:backdrop-blur-[4px]"
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 pb-3 sm:px-8">
          {/* Brand Logo */}
          <button
            type="button"
            aria-label="TriTech Devs"
            onClick={() => scrollToSection('hero')}
            onMouseEnter={() => soundEngine.playHoverTick(600)}
            className="flex items-center gap-2 text-[#F4F7F2] transition-opacity hover:opacity-85"
          >
            <TriTechLogo size={26} withWordmark accentThirdSlice />
          </button>

          {/* Center Stage Telemetry Pills */}
          <nav
            aria-label="Seções da experiência"
            className="hidden items-center gap-1 rounded-full border border-white/10 bg-black/40 p-1 lg:flex"
          >
            {STAGE_NAV.map((item, idx) => {
              const isActive = telemetry.stageIndex === idx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className={`rounded-full px-3 py-1 font-mono-tech text-[10px] tracking-[0.18em] uppercase transition-all ${
                    isActive
                      ? 'bg-[#D8F29D] font-semibold text-[#050706]'
                      : 'text-white/55 hover:text-white'
                  }`}
                >
                  {item.code} · {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Controls: X-Ray Pin, Edolus |||| AUDIO Toggle & CTA */}
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={handleTogglePinnedXRay}
              title="Fixar ou alternar lente Raio-X"
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-2.5 py-1.5 font-mono-tech text-[10px] tracking-[0.16em] uppercase transition-all sm:px-3 ${
                xrayPinned || telemetry.active
                  ? 'border-[#D8F29D]/70 bg-[#D8F29D]/15 text-[#D8F29D]'
                  : 'border-white/15 bg-white/[0.03] text-white/75 hover:border-white/35'
              }`}
            >
              <ScanEye className="h-3.5 w-3.5" />
              <span>X-RAY</span>
            </button>

            <button
              type="button"
              onClick={handleToggleAudio}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.03] px-3 py-1.5 font-mono-tech text-[10px] tracking-[0.2em] text-white/80 uppercase transition-colors hover:border-[#D8F29D]/50 hover:text-[#D8F29D]"
            >
              <span className="flex h-3 items-end gap-[2px]">
                {[0, 150, 300, 100].map((delay, i) => (
                  <span
                    key={i}
                    className={`w-[2px] bg-[#D8F29D] transition-all ${
                      audioOn ? 'eq-bar-active h-3' : 'h-1 opacity-45'
                    }`}
                    style={audioOn ? { animationDelay: `${delay}ms` } : undefined}
                  />
                ))}
              </span>
              <span className="hidden md:inline">AUDIO</span>
              {audioOn ? (
                <Volume2 className="h-3.5 w-3.5 text-[#D8F29D] md:hidden" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-white/50 md:hidden" />
              )}
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('contact')}
              className="hud-corners rounded bg-[#D8F29D]/12 px-3.5 py-1.5 font-mono-tech text-[10px] font-semibold tracking-[0.2em] text-[#D8F29D] uppercase transition-all hover:bg-[#D8F29D] hover:text-[#050706]"
            >
              ORÇAMENTO
            </button>
          </div>
        </div>
      </header>

      {/* Persistent Subtle Bottom Viewport HUD Telemetry Bar */}
      <div className="pointer-events-none fixed right-0 bottom-0 left-0 z-30 hidden items-center justify-between px-8 py-4 font-mono-tech text-[10px] tracking-[0.2em] text-white/40 uppercase md:flex">
        <div className="flex items-center gap-3">
          <span className="text-[#D8F29D]">+</span>
          <span>
            STAGE {String(telemetry.stageIndex + 1).padStart(2, '0')} // 06
          </span>
          <span className="text-white/20">|</span>
          <span className={telemetry.active ? 'text-[#5EEAD4]' : 'text-white/45'}>
            {telemetry.componentLabel}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span>@TRITECH_DEVS</span>
          <span className="text-[#D8F29D]">+</span>
        </div>
      </div>

      {/* Mobile Bottom X-Ray Telemetry Pill (visible on iOS & Android when scanning internals) */}
      {telemetry.active && !telemetry.overForegroundUI ? (
        <div className="pb-safe-bottom pointer-events-none fixed right-4 bottom-2 left-4 z-30 flex justify-center md:hidden">
          <div className="rounded-lg border border-[#D8F29D]/45 bg-[#050706]/92 px-3.5 py-2 text-center shadow-lg">
            <div className="font-mono-tech text-[9px] tracking-[0.2em] text-[#D8F29D] uppercase">
              ● X-RAY // {telemetry.componentLabel}
            </div>
            <div className="font-mono-tech text-[9px] tracking-[0.14em] text-[#5EEAD4]/90 uppercase">
              {telemetry.metricLabel}
            </div>
          </div>
        </div>
      ) : null}

      {/* =====================================================================
          SCROLLYTELLING FOREGROUND LAYER (pointer-events-none on empty areas
          so the user can freely inspect the 3D WebGL scene with the X-Ray cursor!)
         ===================================================================== */}
      <main className="relative z-20 pointer-events-none">
        {/* STAGE 1: HERO — 3D NOTEBOOK WITH LIVE ANIMATED SCREEN & X-RAY CURSOR */}
        <section
          id="hero"
          className="pb-safe-bottom relative flex min-h-[100dvh] flex-col justify-between px-4 pt-20 sm:px-10 md:pb-11"
        >
          {/* Top-Left Subtle Eyebrow (leaves center completely open for the 3D Notebook!) */}
          <div className="mx-auto flex w-full max-w-7xl items-start justify-between">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#D8F29D]/25 bg-[#050706]/88 px-3 py-1 font-mono-tech text-[9px] tracking-[0.18em] text-[#DCEFA8] uppercase sm:px-3.5 sm:text-[10px] sm:tracking-[0.2em]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D8F29D]" />
              <span className="hidden md:inline">
                PASSE O MOUSE NO NOTEBOOK PARA VER POR DENTRO
              </span>
              <span className="md:hidden">
                TOQUE EM X-RAY OU NO NOTEBOOK PARA VER POR DENTRO
              </span>
            </div>

            <div className="hidden text-right font-mono-tech text-[10px] tracking-[0.2em] text-white/45 uppercase sm:block">
              <div>ENGENHARIA DE SOFTWARE · IA · HARDWARE</div>
              <div className="text-[#D8F29D]/80">// EXPERIÊNCIA INTERATIVA 3D</div>
            </div>
          </div>

          {/* Center space completely open so the entire 3D Notebook, OLED Screen & Pedestal shine! */}
          <div className="flex-1" />

          {/* Bottom Hero Compact Edolus-Style Split HUD (fits 100% above the fold!) */}
          <div className="mx-auto flex w-full max-w-7xl flex-col items-start justify-between gap-4 lg:flex-row lg:items-end">
            <div
              data-ui-interactive
              className="pointer-events-auto max-w-xl rounded-xl border border-white/10 bg-[#050706]/88 px-4 py-3.5 sm:px-5 sm:py-4"
            >
              <div className="font-mono-tech text-[9px] tracking-[0.24em] text-[#D8F29D] uppercase">
                // TRITECH DEVS · ARQUITETURA COMPLETA
              </div>
              <h1 className="mt-1 font-sans text-xl font-bold tracking-tight text-[#F4F7F2] sm:text-2xl lg:text-[1.75rem] leading-tight">
                <CipherText
                  text="TECNOLOGIA SOB MEDIDA"
                  active={booted && telemetry.stageIndex === 0}
                />{' '}
                <span className="font-serif-editorial font-normal italic text-2xl text-[#D8F29D] sm:text-3xl">
                  por fora e por dentro.
                </span>
              </h1>
              <p className="mt-1.5 font-mono-tech text-[11px] leading-relaxed text-white/65">
                + SITES E SOFTWARES EXCLUSIVOS, CHATBOTS COM IA E PERFORMANCE DE HARDWARE.
              </p>
            </div>

            <div
              data-ui-interactive
              className="pointer-events-auto flex flex-wrap items-center gap-2.5"
            >
              <button
                type="button"
                onClick={() => scrollToSection('contact')}
                className="hud-corners rounded-lg bg-[#D8F29D] px-5 py-3 font-mono-tech text-[11px] font-semibold tracking-[0.18em] text-[#050706] uppercase shadow-[0_0_26px_rgba(216,242,157,0.22)] transition-transform hover:scale-[1.02]"
              >
                INICIAR PROJETO →
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('software')}
                className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#050706]/88 px-4 py-3 font-mono-tech text-[11px] tracking-[0.16em] text-[#F4F7F2] uppercase transition-colors hover:border-[#D8F29D]/50 hover:text-[#D8F29D]"
              >
                <span>MERGULHAR</span>
                <ArrowDown className="h-3.5 w-3.5 animate-bounce" />
              </button>
            </div>
          </div>
        </section>

        {/* STAGE 2: SITES & SOFTWARES SOB MEDIDA (Text Left on Desktop, Bottom Half on Mobile) */}
        <section
          id="software"
          className="relative mx-auto flex min-h-[100dvh] max-w-7xl items-end px-4 pt-[42dvh] pb-14 sm:px-10 md:min-h-[115vh] md:items-center md:py-24"
        >
          <div
            data-scroll-panel
            data-ui-interactive
            className="glass-obsidian pointer-events-auto max-w-lg rounded-2xl p-7 sm:p-9"
          >
            <div className="flex items-center justify-between gap-2 font-mono-tech text-[11px] tracking-[0.2em] text-[#5EEAD4] uppercase">
              <span>01 // SITES & SOFTWARES</span>
              <span className="whitespace-nowrap">[ X-RAY ATIVO → ]</span>
            </div>

            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-[#F4F7F2] sm:text-4xl leading-[1.1]">
              <CipherText
                text="ENGENHARIA WEB"
                active={telemetry.stageIndex === 1}
              />{' '}
              <span className="block font-serif-editorial font-normal italic text-4xl text-[#D8F29D] sm:text-5xl">
                desenhada para converter.
              </span>
            </h2>

            <p className="mt-4 text-sm leading-relaxed text-white/70 sm:text-base">
              Uma presença comum passa despercebida. Construímos sites institucionais
              interativos, landing pages de alta velocidade, dashboards e sistemas
              personalizados com código limpo e arquitetura escalável.
            </p>

            <div className="mt-6 space-y-2.5 border-t border-white/10 pt-5 font-mono-tech text-xs text-white/75">
              <div className="flex items-center gap-2.5">
                <span className="text-[#D8F29D]">+</span>
                <span>DESIGN EXCLUSIVO COM ANIMAÇÕES FLUIDAS & 3D</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-[#5EEAD4]">+</span>
                <span>SISTEMAS WEB, PAINÉIS, SAAS E INTEGRAÇÕES API</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-[#D8F29D]">+</span>
                <span>SEO TÉCNICO, SEGURANÇA E ALTA VELOCIDADE MOBILE</span>
              </div>
            </div>

            <div className="mt-7 flex items-center gap-4">
              <button
                type="button"
                onClick={() => scrollToSection('contact', 'software')}
                className="rounded-lg border border-[#D8F29D]/50 bg-[#D8F29D]/12 px-5 py-2.5 font-mono-tech text-[11px] font-semibold tracking-[0.18em] text-[#D8F29D] uppercase transition-all hover:bg-[#D8F29D] hover:text-[#050706]"
              >
                ORÇAR SITE OU SISTEMA →
              </button>
              <span className="font-mono-tech text-[10px] tracking-[0.16em] text-white/40 uppercase">
                PASSE O MOUSE NO HOLOGRAMA 3D
              </span>
            </div>
          </div>
        </section>

        {/* STAGE 3: CHATBOTS & AUTOMAÇÃO IA (3D Neural Core Left on Desktop, Upper Half on Mobile) */}
        <section
          id="automation"
          className="relative mx-auto flex min-h-[100dvh] max-w-7xl items-end justify-end px-4 pt-[42dvh] pb-14 sm:px-10 md:min-h-[115vh] md:items-center md:py-24"
        >
          <div
            data-scroll-panel
            data-ui-interactive
            className="glass-obsidian pointer-events-auto max-w-lg rounded-2xl p-7 sm:p-9"
          >
            <div className="flex items-center justify-between gap-2 font-mono-tech text-[11px] tracking-[0.2em] text-[#F59E0B] uppercase">
              <span className="whitespace-nowrap">[ ← X-RAY NÚCLEO ]</span>
              <span>02 // CHATBOTS & AUTOMAÇÃO</span>
            </div>

            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-[#F4F7F2] sm:text-4xl leading-[1.1]">
              <CipherText
                text="INTELIGÊNCIA OPERACIONAL"
                active={telemetry.stageIndex === 2}
              />{' '}
              <span className="block font-serif-editorial font-normal italic text-4xl text-[#F59E0B] sm:text-5xl">
                trabalhando 24 horas por você.
              </span>
            </h2>

            <p className="mt-4 text-sm leading-relaxed text-white/70 sm:text-base">
              Conectamos Inteligência Artificial diretamente ao seu WhatsApp,
              Instagram e sistemas internos. Seu atendimento responde em segundos,
              qualifica oportunidades, envia propostas e elimina tarefas repetitivas.
            </p>

            <div className="mt-6 grid grid-cols-3 gap-3 border-y border-white/10 py-4 text-center">
              <div>
                <div className="font-mono-tech text-xl font-bold text-[#DCEFA8]">24/7</div>
                <div className="font-mono-tech text-[9px] tracking-[0.15em] text-white/45 uppercase">
                  ATENDIMENTO
                </div>
              </div>
              <div>
                <div className="font-mono-tech text-xl font-bold text-[#F59E0B]">&lt;1.2s</div>
                <div className="font-mono-tech text-[9px] tracking-[0.15em] text-white/45 uppercase">
                  RESPOSTA IA
                </div>
              </div>
              <div>
                <div className="font-mono-tech text-xl font-bold text-[#5EEAD4]">100%</div>
                <div className="font-mono-tech text-[9px] tracking-[0.15em] text-white/45 uppercase">
                  INTEGRADO
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => scrollToSection('contact', 'automation')}
              className="mt-6 rounded-lg border border-[#F59E0B]/50 bg-[#F59E0B]/12 px-5 py-2.5 font-mono-tech text-[11px] font-semibold tracking-[0.18em] text-[#F59E0B] uppercase transition-all hover:bg-[#F59E0B] hover:text-[#050706]"
            >
              AUTOMATIZAR MEU ATENDIMENTO →
            </button>
          </div>
        </section>

        {/* STAGE 4: MANUTENÇÃO DE COMPUTADORES & HARDWARE LAB */}
        <section
          id="hardware"
          className="relative mx-auto flex min-h-[100dvh] max-w-7xl items-end px-4 pt-[42dvh] pb-14 sm:px-10 md:min-h-[115vh] md:items-center md:py-24"
        >
          <div
            data-scroll-panel
            data-ui-interactive
            className="glass-obsidian pointer-events-auto max-w-lg rounded-2xl p-7 sm:p-9"
          >
            <div className="flex items-center justify-between gap-2 font-mono-tech text-[11px] tracking-[0.2em] text-[#D8F29D] uppercase">
              <span>03 // COMPUTE_CORE & HARDWARE</span>
              <span className="whitespace-nowrap">[ DIAGNÓSTICO 3D → ]</span>
            </div>

            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-[#F4F7F2] sm:text-4xl leading-[1.1]">
              <CipherText
                text="PERFORMANCE FÍSICA"
                active={telemetry.stageIndex === 3}
              />{' '}
              <span className="block font-serif-editorial font-normal italic text-4xl text-[#5EEAD4] sm:text-5xl">
                sem gargalos térmicos.
              </span>
            </h2>

            <p className="mt-4 text-sm leading-relaxed text-white/70 sm:text-base">
              Software de ponta exige máquinas confiáveis. Cuidamos da manutenção
              completa de notebooks e computadores: limpeza interna de precisão,
              otimização de refrigeração, upgrades de SSD NVMe / memória e reparos
              especializados.
            </p>

            <div className="mt-6 space-y-2.5 border-t border-white/10 pt-5 font-mono-tech text-xs text-white/75">
              <div className="flex items-center gap-2.5">
                <span className="text-[#5EEAD4]">+</span>
                <span>LIMPEZA TÉCNICA & COMPOSTOS TÉRMICOS DE ALTA PERFORMANCE</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-[#F59E0B]">+</span>
                <span>UPGRADES DE ALTA VELOCIDADE & MONTAGEM SOB MEDIDA</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-[#D8F29D]">+</span>
                <span>FORMATAÇÃO SEGURA, BACKUP & OTIMIZAÇÃO DE SISTEMA</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => scrollToSection('contact', 'hardware')}
              className="mt-7 rounded-lg border border-[#5EEAD4]/50 bg-[#5EEAD4]/12 px-5 py-2.5 font-mono-tech text-[11px] font-semibold tracking-[0.18em] text-[#5EEAD4] uppercase transition-all hover:bg-[#5EEAD4] hover:text-[#050706]"
            >
              AGENDAR MANUTENÇÃO / UPGRADE →
            </button>
          </div>
        </section>

        {/* STAGE 5: ECOSSISTEMA & DUAL-LAYER X-RAY SHOWCASE CARDS */}
        <section
          id="ecosystem"
          className="relative mx-auto min-h-screen max-w-7xl px-5 py-28 sm:px-10"
        >
          <div data-scroll-panel className="pointer-events-auto">
            <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-end">
              <div>
                <div className="font-mono-tech text-[11px] tracking-[0.24em] text-[#D8F29D] uppercase">
                  04 // ARQUITETURA EM DUPLA CAMADA
                </div>
                <h2 className="mt-2 font-display text-3xl font-extrabold text-[#F4F7F2] sm:text-5xl">
                  Explore cada solução{' '}
                  <span className="font-serif-editorial font-normal italic text-4xl text-[#D8F29D] sm:text-6xl">
                    por dentro.
                  </span>
                </h2>
              </div>
              <p className="max-w-md font-mono-tech text-xs leading-relaxed text-white/55 uppercase">
                + PASSE O CURSOR SOBRE OS PAINÉIS ABAIXO PARA ABRIR A LENTE DE RAIO-X E
                INSPECIONAR A ENGENHARIA INTERNA DE CADA PILAR DA TRITECH.
              </p>
            </div>

            <div data-ui-interactive className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
              {showcaseCards.map((card) => (
                <DualLayerXRayCard key={card.id} data={card} />
              ))}
            </div>
          </div>
        </section>

        {/* STAGE 6: MONOLITH FINALE, INTERACTIVE CONFIGURATOR & AI SANDBOX */}
        <section
          id="contact"
          className="relative mx-auto min-h-screen max-w-7xl px-5 pt-24 pb-20 sm:px-10"
        >
          <div data-scroll-panel data-ui-interactive className="pointer-events-auto">
            <div className="mb-10 text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#D8F29D]/30 bg-[#D8F29D]/10 px-4 py-1 font-mono-tech text-[10px] tracking-[0.24em] text-[#D8F29D] uppercase">
                <span>05 // PRÓXIMO PASSO</span>
              </div>
              <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-[#F4F7F2] sm:text-5xl">
                Agora imagine o da{' '}
                <span className="font-serif-editorial font-normal italic text-4xl text-[#D8F29D] sm:text-6xl">
                  sua empresa.
                </span>
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm text-white/65 sm:text-base">
                Selecione o que você precisa abaixo ou teste nosso agente demonstrativo
                ao lado. Vamos evoluir e ajustar cada detalhe sob medida.
              </p>
            </div>

            <ProjectConfigurator preselectedPillar={preselectedPillar} />

            {/* Edolus-inspired Clean Studio Footer */}
            <footer className="mt-16 flex flex-col items-center justify-between gap-6 border-t border-white/10 pt-8 sm:flex-row">
              <div className="flex items-center gap-4">
                <TriTechLogo size={28} withWordmark accentThirdSlice />
                <span className="hidden font-mono-tech text-[11px] text-white/35 sm:inline">
                  // SITES · AUTOMAÇÃO · HARDWARE
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="https://www.instagram.com/tritech_devs"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.03] px-4 py-2 font-mono-tech text-[11px] tracking-[0.18em] text-[#F4F7F2] uppercase transition-colors hover:border-[#D8F29D]/60 hover:text-[#D8F29D]"
                >
                  <Instagram className="h-3.5 w-3.5" />
                  <span>@TRITECH_DEVS</span>
                </a>

                <button
                  type="button"
                  onClick={() => scrollToSection('hero')}
                  className="inline-flex items-center gap-2 rounded-full border border-[#D8F29D]/30 bg-[#D8F29D]/10 px-4 py-2 font-mono-tech text-[11px] tracking-[0.18em] text-[#D8F29D] uppercase transition-colors hover:bg-[#D8F29D] hover:text-[#050706]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>REINICIAR EXPERIÊNCIA</span>
                </button>
              </div>
            </footer>
          </div>
        </section>
      </main>
    </div>
  );
};

export default App;
