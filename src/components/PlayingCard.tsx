import React from 'react';
import type { Card, Rank, Suit } from '../game/types';

function SuitGlyph({ suit, className = 'w-4 h-4' }: { suit: Suit; className?: string }) {
  switch (suit) {
    case 'hearts':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
        </svg>
      );
    case 'diamonds':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2L20.5 12L12 22L3.5 12L12 2Z" />
        </svg>
      );
    case 'spades':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2C9 6.2 4 10.1 4 14.3c0 2.5 1.9 4.4 4.3 4.4 1.3 0 2.4-.6 3.1-1.6-.1 1.6-.6 3.1-1.9 4.4h5c-1.3-1.3-1.8-2.8-1.9-4.4.7 1 1.8 1.6 3.1 1.6 2.4 0 4.3-1.9 4.3-4.4C20 10.1 15 6.2 12 2z" />
        </svg>
      );
    case 'clubs':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2.5a4.2 4.2 0 0 0-4.2 4.2c0 1.4.7 2.6 1.7 3.4a4.2 4.2 0 1 0-2.8 7.3c1.6 0 3-.9 3.7-2.2-.2 1.8-.8 3.6-2 4.8h7.2c-1.2-1.2-1.8-3-2-4.8.7 1.3 2.1 2.2 3.7 2.2a4.2 4.2 0 1 0-2.8-7.3c1-.8 1.7-2 1.7-3.4A4.2 4.2 0 0 0 12 2.5z" />
        </svg>
      );
  }
}

function getSuitLabel(suit: Suit): string {
  return suit.charAt(0).toUpperCase() + suit.slice(1);
}

function CenterPipArt({ rank, suit, size }: { rank: Rank; suit: Suit; size: 'sm' | 'md' | 'lg' }) {
  const isFace = rank === 'J' || rank === 'Q' || rank === 'K';
  const isAce = rank === 'A';
  const pipSize = size === 'sm' ? 'w-3.5 h-3.5' : size === 'md' ? 'w-4 h-4' : 'w-5 h-5';

  if (isAce) {
    return (
      <div className="flex items-center justify-center">
        <SuitGlyph suit={suit} className={size === 'sm' ? 'w-7 h-7' : size === 'md' ? 'w-9 h-9' : 'w-11 h-11'} />
      </div>
    );
  }

  if (isFace) {
    return (
      <div className="flex flex-col items-center justify-center gap-0.5 border border-current/20 rounded-md px-2 py-1.5 bg-current/[0.03]">
        <span className="font-display font-bold leading-none text-lg sm:text-xl">{rank}</span>
        <SuitGlyph suit={suit} className={size === 'sm' ? 'w-4 h-4' : 'w-5 h-5'} />
      </div>
    );
  }

  const num = Number(rank);
  if (num <= 5) {
    const positions: Record<number, string[]> = {
      2: ['col-span-2 justify-self-center', 'col-span-2 justify-self-center rotate-180'],
      3: ['col-span-2 justify-self-center', 'col-span-2 justify-self-center', 'col-span-2 justify-self-center rotate-180'],
      4: ['', '', 'rotate-180', 'rotate-180'],
      5: ['', '', 'col-span-2 justify-self-center -my-1', 'rotate-180', 'rotate-180'],
    };
    const items = positions[num] ?? [];
    return (
      <div className="grid grid-cols-2 gap-x-2.5 gap-y-1 place-items-center">
        {items.map((cls, i) => (
          <div key={i} className={cls}>
            <SuitGlyph suit={suit} className={pipSize} />
          </div>
        ))}
      </div>
    );
  }

  // 6..10 clean balanced emblem + numerical pip pair for instant clarity at table distance
  return (
    <div className="flex flex-col items-center justify-center gap-0.5">
      <div className="grid grid-cols-2 gap-1.5 opacity-90">
        <SuitGlyph suit={suit} className={size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
        <SuitGlyph suit={suit} className={size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
      </div>
      <span className="font-display font-bold text-base sm:text-lg leading-none my-0.5">{rank}</span>
      <div className="grid grid-cols-2 gap-1.5 opacity-90 rotate-180">
        <SuitGlyph suit={suit} className={size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
        <SuitGlyph suit={suit} className={size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
      </div>
    </div>
  );
}

export interface PlayingCardProps {
  card?: Card;
  faceDown?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  selected?: boolean;
  highlighted?: boolean;
  dimmed?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
  ariaLabel?: string;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'w-9 h-[52px] sm:w-10 sm:h-14 rounded-md',
  sm: 'w-14 h-20 sm:w-[74px] sm:h-[106px] rounded-lg',
  md: 'w-[56px] h-[82px] sm:w-[88px] sm:h-[126px] rounded-lg sm:rounded-xl',
  lg: 'w-[82px] h-[118px] sm:w-[104px] sm:h-[148px] rounded-xl',
};

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  faceDown = false,
  size = 'md',
  selected = false,
  highlighted = false,
  dimmed = false,
  disabled = false,
  onClick,
  className = '',
  ariaLabel,
}) => {
  const sizeCls = SIZE_CLASSES[size];

  if (faceDown || !card) {
    const content = (
      <div
        className={`relative select-none ${sizeCls} bg-[#FCFBF7] p-[3px] shadow-[0_6px_16px_rgba(0,0,0,0.42)] border border-black/20 ${className}`}
      >
        <div className="w-full h-full rounded-[inherit] bg-[#162A4C] border border-[#C8A45D]/60 overflow-hidden relative flex items-center justify-center">
          <svg className="w-full h-full opacity-45" viewBox="0 0 60 90" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <pattern id="card-lattice" width="12" height="12" patternUnits="userSpaceOnUse">
                <path d="M6 0L12 6L6 12L0 6Z" fill="none" stroke="#E7C87D" strokeWidth="0.8" />
                <circle cx="6" cy="6" r="1.1" fill="#E7C87D" />
              </pattern>
            </defs>
            <rect width="60" height="90" fill="url(#card-lattice)" />
          </svg>
          <div className="absolute inset-2 rounded border border-[#E7C87D]/50 flex items-center justify-center pointer-events-none">
            <div className="w-3.5 h-3.5 rotate-45 border border-[#E7C87D]/80 bg-[#0F1E38]" />
          </div>
        </div>
      </div>
    );

    if (onClick) {
      return (
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          aria-label={ariaLabel || 'Face-down card'}
          className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 transition-transform duration-150"
        >
          {content}
        </button>
      );
    }
    return content;
  }

  const isRed = card.color === 'red';
  const inkClass = isRed ? 'text-[#DC2626]' : 'text-[#111827]';
  const label = ariaLabel || `${card.rank} of ${getSuitLabel(card.suit)}`;

  const stateClasses = selected
    ? '-translate-y-2.5 sm:-translate-y-3 ring-3 ring-amber-400 shadow-[0_14px_26px_rgba(0,0,0,0.55)]'
    : highlighted
      ? '-translate-y-1.5 ring-3 ring-emerald-400 shadow-[0_10px_22px_rgba(16,185,129,0.35)] hover:-translate-y-2.5'
      : onClick && !disabled
        ? 'hover:-translate-y-2 shadow-[0_6px_16px_rgba(0,0,0,0.4)]'
        : 'shadow-[0_6px_16px_rgba(0,0,0,0.38)]';

  const cardSurface = (
    <div
      className={`relative overflow-hidden select-none ${sizeCls} bg-[#FCFBF7] ${inkClass} border border-[#E5DFD3] transition-transform duration-150 ease-out will-change-transform ${stateClasses} ${dimmed ? 'opacity-70' : ''} ${className}`}
    >
      {size === 'xs' ? (
        <>
          <div className="absolute top-1 left-1 flex items-center gap-0.5 leading-none">
            <span className="font-sans font-bold tracking-tight text-[11px]">{card.rank}</span>
            <SuitGlyph suit={card.suit} className="w-2.5 h-2.5" />
          </div>
          <div className="absolute inset-0 flex items-center justify-center pt-2 pointer-events-none">
            <SuitGlyph suit={card.suit} className="w-4 h-4 opacity-90" />
          </div>
        </>
      ) : (
        <>
          {/* Top-left corner index */}
          <div className="absolute top-1 left-1 sm:top-1.5 sm:left-1.5 flex flex-col items-center leading-none">
            <span className="font-sans font-bold tracking-tight text-[11px] sm:text-sm">
              {card.rank}
            </span>
            <SuitGlyph suit={card.suit} className="w-2.5 h-2.5 sm:w-3 sm:h-3 mt-0.5" />
          </div>

          {/* Center pip design */}
          <div className="absolute inset-0 flex items-center justify-center px-3 py-4 sm:px-4 sm:py-5 pointer-events-none">
            <div className="scale-[0.78] sm:scale-100">
              <CenterPipArt rank={card.rank} suit={card.suit} size={size === 'lg' ? 'lg' : size === 'sm' ? 'sm' : 'md'} />
            </div>
          </div>

          {/* Inverted bottom-right corner index */}
          <div className="absolute bottom-1 right-1 sm:bottom-1.5 sm:right-1.5 flex flex-col items-center leading-none rotate-180">
            <span className="font-sans font-bold tracking-tight text-[11px] sm:text-sm">
              {card.rank}
            </span>
            <SuitGlyph suit={card.suit} className="w-2.5 h-2.5 sm:w-3 sm:h-3 mt-0.5" />
          </div>
        </>
      )}

      {highlighted && !selected && (
        <span className="sr-only">Valid capture option</span>
      )}
    </div>
  );

  if (!onClick) {
    return cardSurface;
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={selected}
      className="group relative focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-300 rounded-xl cursor-pointer disabled:cursor-not-allowed"
    >
      {cardSurface}
    </button>
  );
};
