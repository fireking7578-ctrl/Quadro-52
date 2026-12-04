import React from 'react';
import { RotateCcw, Play, Home, Trophy, X } from 'lucide-react';
import type { SanitizedMatchState } from '../game/types';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onExitTitle: () => void;
  canRestart: boolean;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onRestart,
  onExitTitle,
  canRestart,
}) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-sm rounded-2xl bg-[#0D2E1D] border border-amber-300/30 p-6 shadow-2xl text-[#FCFBF7]">
        <h2 id="pause-modal-title" className="font-display text-2xl font-bold text-center mb-2">
          Table Paused
        </h2>
        <p className="text-sm text-emerald-100/75 text-center mb-6">
          Cards remain dealt in position until you resume.
        </p>
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={onResume}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1B1406] font-bold transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume Match</span>
          </button>
          {canRestart && (
            <button
              type="button"
              onClick={onRestart}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>New Deal</span>
            </button>
          )}
          <button
            type="button"
            onClick={onExitTitle}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-black/30 hover:bg-black/45 text-emerald-100/90 border border-white/10 font-medium transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Back to Title</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  state: SanitizedMatchState;
  localPlayerId: string;
  canRestart: boolean;
  onPlayAgain: () => void;
  onExitTitle: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  state,
  localPlayerId,
  canRestart,
  onPlayAgain,
  onExitTitle,
}) => {
  const sortedPlayers = [...state.players].sort((a, b) => b.score - a.score);
  const localWon = state.winnerIds.includes(localPlayerId);
  const winners = state.players.filter((p) => state.winnerIds.includes(p.id));
  const headline =
    winners.length > 1
      ? `Tie Match: ${winners.map((w) => w.name).join(' & ')}`
      : localWon
        ? 'You Won the Table!'
        : `${winners[0]?.name ?? 'Opponent'} Wins`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl bg-[#0D2E1D] border border-amber-300/35 p-5 sm:p-6 shadow-2xl text-[#FCFBF7]">
        <div className="flex flex-col items-center text-center mb-5">
          <div className="w-12 h-12 rounded-full bg-amber-400/15 border border-amber-300/40 flex items-center justify-center mb-3">
            <Trophy className="w-6 h-6 text-amber-300" />
          </div>
          <h2 id="gameover-modal-title" className="font-display text-2xl sm:text-3xl font-bold">
            {headline}
          </h2>
          <p className="text-sm text-emerald-100/75 mt-1">
            All 52 cards played across <span className="tabular-nums">{state.roundNumber}</span> rounds
          </p>
        </div>

        <div className="divide-y divide-white/10 rounded-xl bg-black/25 border border-white/10 mb-6 overflow-hidden">
          {sortedPlayers.map((p, idx) => {
            const isWinner = state.winnerIds.includes(p.id);
            const acesCount = p.captured.filter((c) => c.rank === 'A').length;
            return (
              <div
                key={p.id}
                className={`flex items-center justify-between px-4 py-3 ${
                  isWinner ? 'bg-amber-400/10' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-xs text-amber-200/80 tabular-nums w-4">
                    #{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-sm truncate">
                      {p.name} {p.id === localPlayerId ? '(You)' : ''}
                    </div>
                    <div className="text-xs text-emerald-100/65 tabular-nums">
                      {p.captured.length} cards · {acesCount} aces · {p.sweeps} sweeps
                    </div>
                  </div>
                </div>
                <span className="font-mono font-bold text-lg text-amber-300 tabular-nums shrink-0">
                  {p.score} pts
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          {canRestart && (
            <button
              type="button"
              data-start="true"
              onClick={onPlayAgain}
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1B1406] font-bold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Play Again</span>
            </button>
          )}
          <button
            type="button"
            onClick={onExitTitle}
            className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Title Screen</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const RulesModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl bg-[#0D2E1D] border border-amber-300/30 p-5 sm:p-6 shadow-2xl text-[#FCFBF7]">
        <div className="flex items-center justify-between mb-4">
          <h2 id="rules-modal-title" className="font-display text-2xl font-bold">
            How to Play Quadro 52
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rules"
            className="p-2 rounded-lg text-emerald-100/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3.5 text-sm text-emerald-50/90 leading-relaxed">
          <p>
            <strong>52-Card Deck:</strong> Ranks A through K in 4 suits — Red{' '}
            <span className="text-red-400 font-semibold">♥ Hearts &amp; ♦ Diamonds</span> and Black{' '}
            <span className="font-semibold">♠ Spades &amp; ♣ Clubs</span>.
          </p>
          <p>
            <strong>The Deal (2, 3, or 4 Players):</strong> Each player receives <strong>4 private cards</strong>.{' '}
            <strong>4 cards are placed face-up</strong> on the table, and the remaining cards sit{' '}
            <strong>side-by-side face-down</strong> as the draw pile.
          </p>
          <p>
            <strong>On Your Turn:</strong> First pick <strong>1 card from the Draw Pile</strong>, then play 1 card against the face-up show cards:
          </p>
          <ul className="list-disc pl-5 space-y-1 text-emerald-100/85">
            <li>
              <strong>Match &amp; Keep Going:</strong> Match 1 show card with the exact same number or rank (e.g. 7♠ picks up 7♥, K♣ picks up K♦). While the Draw Pile has cards, matching keeps 4 cards in your hand and lets you pick another card and play again.
            </li>
            <li>
              <strong>No Match (Drop):</strong> If no card matches, drop 1 card face-up onto the table so <strong>4 cards remain in your hand</strong>, and the turn passes.
            </li>
            <li>
              <strong>Visible Captured Pile (Yours &amp; Others):</strong> Only each player’s newest captured card is shown face-up. If a card in your hand matches <strong>your own</strong> newest captured card, you can capture onto it to score it and keep going; if it matches <strong>another player’s</strong> visible captured card, you pick up their cards matching that newly captured rank!
            </li>
            <li>
              <strong>When Draw Pile Empties:</strong> Each player matches or drops 1 card per turn clockwise until all cards are played (the player who picked the last Draw Pile card plays the final 1 card at the end).
            </li>
          </ul>
          <p>
            <strong>Scoring &amp; Sweeps:</strong> <strong>A</strong> = 20 pts each (80 for 4 cards),{' '}
            <strong>K, Q, J, 10</strong> = 10 pts each, <strong>2–9</strong> = 5 pts each (20 for 4 cards), plus +5 bonus pts for sweeping the table.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1B1406] font-bold transition-colors cursor-pointer"
        >
          Got It
        </button>
      </div>
    </div>
  );
};
