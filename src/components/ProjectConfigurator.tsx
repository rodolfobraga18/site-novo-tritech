import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Cpu,
  ExternalLink,
  Globe,
  Send,
  Sparkles,
} from 'lucide-react';
import { soundEngine } from '../utils/soundEngine';

interface ProjectConfiguratorProps {
  preselectedPillar?: string | null;
}

const PILLARS = [
  {
    id: 'software',
    label: 'Site ou Software Sob Medida',
    tag: 'WEB · SAAS · LANDING PAGE',
    icon: Globe,
  },
  {
    id: 'automation',
    label: 'Chatbot & Automação com IA',
    tag: 'WHATSAPP 24/7 · CRM · FLUXOS',
    icon: Bot,
  },
  {
    id: 'hardware',
    label: 'Manutenção & Upgrade Pro',
    tag: 'DIAGNÓSTICO · TÉRMICA · WORKSTATIONS',
    icon: Cpu,
  },
];

const QUICK_PROMPTS = [
  'Quero um site moderno que converta clientes',
  'Como funciona a automação no WhatsApp?',
  'Vocês fazem manutenção de PCs e notebooks?',
];

export const ProjectConfigurator: React.FC<ProjectConfiguratorProps> = ({
  preselectedPillar,
}) => {
  const [selected, setSelected] = useState<string[]>(
    preselectedPillar ? [preselectedPillar] : ['software']
  );
  const [companyName, setCompanyName] = useState('');
  const [projectNote, setProjectNote] = useState('');
  const [copied, setCopied] = useState(false);

  // Interactive Live AI Concierge Mini-Simulator with thinking + typewriter streaming
  const [chatLog, setChatLog] = useState<
    { id: number; role: 'bot' | 'user'; text: string; isStreaming?: boolean }[]
  >([
    {
      id: 0,
      role: 'bot',
      text: 'Olá! Sou o Agente Neural demonstrativo da TriTech. Escolha uma pergunta rápida abaixo para testar como automatizamos seu atendimento 24/7:',
    },
  ]);
  const [botPhase, setBotPhase] = useState<'idle' | 'thinking' | 'typing'>('idle');
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const msgIdRef = useRef(1);
  const thinkTimeoutRef = useRef<number | null>(null);
  const typeIntervalRef = useRef<number | null>(null);

  const clearBotTimers = () => {
    if (thinkTimeoutRef.current !== null) {
      window.clearTimeout(thinkTimeoutRef.current);
      thinkTimeoutRef.current = null;
    }
    if (typeIntervalRef.current !== null) {
      window.clearInterval(typeIntervalRef.current);
      typeIntervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearBotTimers();
  }, []);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [chatLog, botPhase]);

  useEffect(() => {
    if (preselectedPillar && !selected.includes(preselectedPillar)) {
      setSelected((prev) => [...prev, preselectedPillar]);
    }
  }, [preselectedPillar]);

  const togglePillar = (id: string) => {
    soundEngine.playHoverTick(680);
    setSelected((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((item) => item !== id)
          : prev
        : [...prev, id]
    );
  };

  const handleSimulatedPrompt = (prompt: string) => {
    soundEngine.playHoverTick(780);
    clearBotTimers();

    let reply = '';
    if (prompt.includes('site')) {
      reply =
        'Projetamos sites e sistemas exclusivos com performance máxima, animações 3D/interativas e foco total em transformar visitantes do Instagram/Google em orçamentos reais.';
    } else if (prompt.includes('WhatsApp')) {
      reply =
        'Nossos chatbots com IA atendem em menos de 1.2s, qualificam o cliente, respondem dúvidas técnicas, agendam horários e integram direto ao seu CRM — 24 horas por dia.';
    } else {
      reply =
        'Sim! Realizamos manutenção preventiva e corretiva de computadores e notebooks: limpeza técnica profunda, troca de pasta térmica de alta condutividade, upgrades SSD/RAM e otimização de sistema.';
    }

    const userMsgId = msgIdRef.current++;
    const botMsgId = msgIdRef.current++;

    setChatLog((prev) => [
      ...prev.filter((m) => !m.isStreaming).slice(-4),
      { id: userMsgId, role: 'user', text: prompt },
    ]);
    setBotPhase('thinking');

    // Phase 1: "Pensando / Digitando..." indicator (~850ms)
    thinkTimeoutRef.current = window.setTimeout(() => {
      thinkTimeoutRef.current = null;
      setBotPhase('typing');
      setChatLog((prev) => [
        ...prev,
        { id: botMsgId, role: 'bot', text: '', isStreaming: true },
      ]);

      // Phase 2: Letter-by-letter typewriter streaming (~18ms per character)
      let charIndex = 0;
      typeIntervalRef.current = window.setInterval(() => {
        charIndex += 1;
        const nextSlice = reply.slice(0, charIndex);
        const finished = charIndex >= reply.length;

        setChatLog((prev) =>
          prev.map((m) =>
            m.id === botMsgId
              ? { ...m, text: nextSlice, isStreaming: !finished }
              : m
          )
        );

        if (finished) {
          clearBotTimers();
          setBotPhase('idle');
        }
      }, 18);
    }, 850);
  };

  const buildBriefingMessage = () => {
    const chosenLabels = PILLARS.filter((p) => selected.includes(p.id))
      .map((p) => p.label)
      .join(' + ');
    const who = companyName.trim() ? ` (${companyName.trim()})` : '';
    const details = projectNote.trim()
      ? `\nDetalhes: ${projectNote.trim()}`
      : '';
    return `Olá TriTech Devs! Vim pelo novo site interativo${who} e gostaria de solicitar um orçamento para: ${chosenLabels}.${details}`;
  };

  const handleCopyBriefing = async () => {
    soundEngine.playHoverTick(840);
    try {
      await navigator.clipboard.writeText(buildBriefingMessage());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left 7 Cols: Scope Configurator */}
      <div className="glass-obsidian rounded-2xl p-6 sm:p-8 lg:col-span-7">
        <div className="flex items-center justify-between font-mono-tech text-[11px] tracking-[0.22em] text-[#D8F29D] uppercase">
          <span>// CONFIGURADOR DE ORÇAMENTO</span>
          <span>RESPOSTA ÁGIL</span>
        </div>

        <h3 className="mt-3 font-display text-2xl font-bold text-[#F4F7F2] sm:text-3xl">
          Monte o escopo da sua{' '}
          <span className="font-serif-editorial font-normal italic text-3xl text-[#D8F29D] sm:text-4xl">
            próxima evolução.
          </span>
        </h3>

        {/* Pillar Multi-Select */}
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            const isActive = selected.includes(pillar.id);
            return (
              <button
                key={pillar.id}
                type="button"
                onClick={() => togglePillar(pillar.id)}
                className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                  isActive
                    ? 'border-[#D8F29D] bg-[#D8F29D]/12 shadow-[0_0_25px_rgba(216,242,157,0.12)]'
                    : 'border-white/10 bg-white/[0.02] hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Icon
                    className={`h-5 w-5 ${
                      isActive ? 'text-[#D8F29D]' : 'text-white/50'
                    }`}
                  />
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded-full border text-[10px] ${
                      isActive
                        ? 'border-[#D8F29D] bg-[#D8F29D] text-[#050706]'
                        : 'border-white/25'
                    }`}
                  >
                    {isActive ? '✓' : ''}
                  </span>
                </div>
                <div className="mt-4">
                  <div className="text-sm font-semibold text-[#F4F7F2] leading-snug">
                    {pillar.label}
                  </div>
                  <div className="mt-1 font-mono-tech text-[9px] tracking-[0.16em] text-white/45 uppercase">
                    {pillar.tag}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Inputs */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block font-mono-tech text-[10px] tracking-[0.18em] text-white/50 uppercase">
              SEU NOME OU EMPRESA
            </label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Ex: Studio Alpha"
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-white/12 bg-black/45 px-3.5 py-2.5 text-base text-[#F4F7F2] placeholder:text-white/25 focus:border-[#D8F29D] focus:outline-none sm:text-sm"
            />
          </div>
          <div>
            <label className="block font-mono-tech text-[10px] tracking-[0.18em] text-white/50 uppercase">
              OBJETIVO PRINCIPAL
            </label>
            <input
              type="text"
              value={projectNote}
              onChange={(e) => setProjectNote(e.target.value)}
              placeholder="Ex: Novo site 3D + Bot no WhatsApp"
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-white/12 bg-black/45 px-3.5 py-2.5 text-base text-[#F4F7F2] placeholder:text-white/25 focus:border-[#D8F29D] focus:outline-none sm:text-sm"
            />
          </div>
        </div>

        {/* CTA Buttons */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <a
            href="https://www.instagram.com/tritech_devs"
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleCopyBriefing}
            className="hud-corners inline-flex flex-1 items-center justify-center gap-2.5 rounded-lg bg-[#D8F29D] px-5 py-3.5 font-mono-tech text-xs font-semibold tracking-[0.18em] text-[#050706] uppercase transition-transform hover:scale-[1.01] active:scale-[0.99]"
          >
            <Send className="h-4 w-4" />
            <span>SOLICITAR VIA @TRITECH_DEVS</span>
            <ExternalLink className="h-3.5 w-3.5 opacity-70" />
          </a>

          <button
            type="button"
            onClick={handleCopyBriefing}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-4 py-3.5 font-mono-tech text-[11px] tracking-[0.16em] text-[#F4F7F2] uppercase transition-colors hover:border-[#D8F29D]/50 hover:text-[#D8F29D]"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-[#D8F29D]" />
                <span>BRIEFING COPIADO!</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                <span>COPIAR BRIEFING</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Right 5 Cols: Interactive TriTech AI Bot Sandbox */}
      <div className="glass-obsidian flex flex-col justify-between rounded-2xl p-6 sm:p-7 lg:col-span-5">
        <div>
          <div className="flex items-center justify-between font-mono-tech text-[11px] tracking-[0.2em] text-[#5EEAD4] uppercase">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" />
              DEMO // AGENTE TRITECH IA
            </span>
            <span
              className={`inline-flex items-center gap-1.5 text-[10px] ${
                botPhase === 'idle' ? 'text-[#D8F29D]' : 'text-[#5EEAD4]'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full animate-pulse ${
                  botPhase === 'idle' ? 'bg-[#D8F29D]' : 'bg-[#5EEAD4]'
                }`}
              />
              {botPhase === 'thinking'
                ? 'PENSANDO...'
                : botPhase === 'typing'
                  ? 'DIGITANDO...'
                  : 'ONLINE'}
            </span>
          </div>

          <div
            ref={chatScrollRef}
            className="mt-4 flex h-56 flex-col gap-2.5 overflow-y-auto rounded-xl border border-white/10 bg-black/50 p-3.5 scroll-smooth"
          >
            {chatLog.map((msg) => (
              <div
                key={msg.id}
                className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                  msg.role === 'user'
                    ? 'ml-auto bg-[#D8F29D] font-medium text-[#050706]'
                    : 'border border-white/10 bg-white/[0.05] text-[#F4F7F2]/90'
                }`}
              >
                {msg.text}
                {msg.isStreaming ? (
                  <span
                    aria-hidden="true"
                    className="terminal-cursor ml-0.5 inline-block h-3.5 w-1.5 align-middle bg-[#D8F29D]"
                  />
                ) : null}
              </div>
            ))}

            {botPhase === 'thinking' ? (
              <div className="inline-flex w-fit items-center gap-2 rounded-xl border border-[#5EEAD4]/25 bg-white/[0.05] px-3.5 py-2.5 text-xs text-[#5EEAD4]">
                <span className="font-mono-tech text-[10px] tracking-[0.14em] uppercase">
                  Digitando
                </span>
                <span className="inline-flex items-center gap-1">
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[#D8F29D] animate-bounce"
                    style={{ animationDelay: '0ms' }}
                  />
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[#D8F29D] animate-bounce"
                    style={{ animationDelay: '150ms' }}
                  />
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[#D8F29D] animate-bounce"
                    style={{ animationDelay: '300ms' }}
                  />
                </span>
              </div>
            ) : null}
          </div>
        </div>

        <div className="mt-4">
          <div className="font-mono-tech text-[10px] tracking-[0.18em] text-white/45 uppercase">
            TESTE UM COMANDO EM TEMPO REAL:
          </div>
          <div className="mt-2 flex flex-col gap-1.5">
            {QUICK_PROMPTS.map((q, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSimulatedPrompt(q)}
                className="truncate rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-left font-mono-tech text-[11px] text-[#DCEFA8] transition-colors hover:border-[#5EEAD4]/50 hover:bg-[#5EEAD4]/10"
              >
                + {q}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
