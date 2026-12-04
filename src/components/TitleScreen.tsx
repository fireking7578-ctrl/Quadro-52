import React, { useState } from 'react';
import { Users, Wifi, Ticket, Play, HelpCircle } from 'lucide-react';
import type { Card, PlayerCount } from '../game/types';
import { PlayingCard } from './PlayingCard';

const HERO_FAN_CARDS: { card: Card; rotate: number; translateY: number }[] = [
  {
    card: { id: 'A_spades', rank: 'A', suit: 'spades', color: 'black', value: 1 },
    rotate: -18,
    translateY: 16,
  },
  {
    card: { id: '2_diamonds', rank: '2', suit: 'diamonds', color: 'red', value: 2 },
    rotate: -9,
    translateY: 6,
  },
  {
    card: { id: '3_spades', rank: '3', suit: 'spades', color: 'black', value: 3 },
    rotate: 0,
    translateY: 0,
  },
  {
    card: { id: '4_hearts', rank: '4', suit: 'hearts', color: 'red', value: 4 },
    rotate: 9,
    translateY: 6,
  },
  {
    card: { id: '5_clubs', rank: '5', suit: 'clubs', color: 'black', value: 5 },
    rotate: 18,
    translateY: 16,
  },
];

interface TitleScreenProps {
  selectedPlayerCount: PlayerCount;
  onChangePlayerCount: (count: PlayerCount) => void;
  onStartQuickMatch: () => void;
  onOpenHostModal: (preferredMode: 'wifi_hotspot' | 'invite_code') => void;
  onOpenJoinModal: () => void;
  onOpenRules: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedPlayerCount,
  onChangePlayerCount,
  onStartQuickMatch,
  onOpenHostModal,
  onOpenJoinModal,
  onOpenRules,
}) => {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: nx * 12, y: ny * 8 });
  };

  return (
    <main
      onPointerMove={handlePointerMove}
      className="relative w-full h-[100dvh] overflow-hidden flex flex-col justify-between px-6 py-7 sm:px-14 sm:py-10"
    >
      {/* Felt Table Backdrop */}
      <img
        src="/src/assets/images/card_table_felt_1796319748905.jpg"
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_65%_45%,rgba(13,65,40,0.35)_0%,rgba(5,24,14,0.86)_85%)] pointer-events-none"
      />

      {/* Top corner minimal rules affordance */}
      <div className="relative z-10 flex items-center justify-between">
        <span className="text-xs font-mono tracking-widest text-amber-200/80 uppercase">
          52-Card Classic
        </span>
        <button
          type="button"
          onClick={onOpenRules}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium text-amber-100/90 hover:text-white bg-black/30 hover:bg-black/45 border border-amber-200/20 transition-colors cursor-pointer"
        >
          <HelpCircle className="w-4 h-4" />
          <span>How to Play</span>
        </button>
      </div>

      {/* Main Split Stage: Left Title Lockup & Controls over negative space, Right Interactive Card Fan */}
      <div className="relative z-10 max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center my-auto">
        <div className="lg:col-span-6 flex flex-col items-start gap-6">
          {/* Bespoke Inline SVG Title Lockup */}
          <div className="flex flex-col gap-3">
            <svg
              viewBox="0 0 385 86"
              className="w-[290px] sm:w-[375px] h-auto drop-shadow-[0_6px_18px_rgba(0,0,0,0.5)]"
              role="img"
              aria-label="Quadro 52"
            >
              <g transform="translate(2, 12)">
                <rect x="0" y="4" width="38" height="54" rx="5" fill="#FCFBF7" stroke="#E7C87D" strokeWidth="1.5" transform="rotate(-10 19 31)" />
                <rect x="14" y="0" width="38" height="54" rx="5" fill="#FCFBF7" stroke="#E7C87D" strokeWidth="1.5" transform="rotate(6 33 27)" />
                <path d="M33 17 L39 27 L33 37 L27 27 Z" fill="#DC2626" transform="rotate(6 33 27)" />
              </g>
              <text
                x="72"
                y="54"
                fill="#FCFBF7"
                fontFamily="Fraunces, Georgia, serif"
                fontWeight="700"
                fontSize="48"
                letterSpacing="-0.5"
              >
                Quadro
              </text>
              <text
                x="260"
                y="54"
                fill="#FBBF24"
                fontFamily="Fraunces, Georgia, serif"
                fontWeight="700"
                fontSize="48"
              >
                52
              </text>
              <line x1="74" y1="68" x2="318" y2="68" stroke="#E7C87D" strokeOpacity="0.45" strokeWidth="1.5" />
            </svg>
            <p className="text-sm sm:text-base text-emerald-100/85 max-w-md leading-relaxed">
              Four cards in your hand, four face-up on the felt, and the rest side-by-side face-down. Match cards of the same number or rank to sweep the table.
            </p>
          </div>

          {/* Player Count Segmented Control (2, 3, or 4 Players) */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-emerald-200/75">Table Seats</span>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-black/35 border border-white/10" role="group" aria-label="Select number of players">
              {([2, 3, 4] as PlayerCount[]).map((count) => {
                const active = selectedPlayerCount === count;
                return (
                  <button
                    key={count}
                    type="button"
                    onClick={() => onChangePlayerCount(count)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-amber-400 text-[#1B1406] shadow-sm'
                        : 'text-emerald-100/80 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span className="tabular-nums">{count} Players</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary & Multiplayer Actions (<= 3 CTA groups) */}
          <div className="flex flex-wrap items-center gap-3 w-full">
            <button
              type="button"
              data-start="true"
              onClick={onStartQuickMatch}
              className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1B1406] font-bold text-base shadow-[0_10px_24px_rgba(0,0,0,0.4)] transition-transform duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start Quick Match</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenHostModal('wifi_hotspot')}
              className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-emerald-950/75 hover:bg-emerald-900/80 text-amber-100 border border-amber-300/35 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Wifi className="w-4 h-4 text-amber-300" />
              <span>Wi-Fi / Hotspot</span>
            </button>

            <button
              type="button"
              onClick={onOpenJoinModal}
              className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-black/35 hover:bg-black/50 text-emerald-50 border border-white/15 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Ticket className="w-4 h-4 text-emerald-300" />
              <span>Invite Code</span>
            </button>
          </div>
        </div>

        {/* Right Hero Centerpiece: Interactive Fanned 5-Card Showcase */}
        <div className="lg:col-span-6 hidden sm:flex flex-col items-center justify-center py-6">
          <div
            className="relative flex items-center justify-center h-[240px] w-[360px] transition-transform duration-200 ease-out"
            style={{
              transform: `perspective(900px) rotateY(${tilt.x}deg) rotateX(${-tilt.y}deg)`,
            }}
          >
            {HERO_FAN_CARDS.map((item, idx) => (
              <div
                key={item.card.id}
                className="absolute transition-transform duration-200"
                style={{
                  transform: `translateX(${(idx - 2) * 42}px) translateY(${item.translateY}px) rotate(${item.rotate}deg)`,
                  zIndex: idx + 1,
                }}
              >
                <PlayingCard card={item.card} size="lg" />
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-3 text-xs text-emerald-100/70">
            <span className="text-red-300">♥ Hearts &amp; ♦ Diamonds (Red)</span>
            <span aria-hidden="true">·</span>
            <span>♠ Spades &amp; ♣ Clubs (Black)</span>
          </div>
        </div>
      </div>

      {/* Single flat bottom control hint */}
      <footer className="relative z-10 flex items-center justify-center">
        <p className="text-xs text-emerald-100/65 tracking-wide text-center">
          Enter Start · Click Card to Select · Click Table Cards to Capture or Drop · Esc Pause
        </p>
      </footer>
    </main>
  );
};
