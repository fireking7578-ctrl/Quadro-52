import React, { useEffect, useMemo, useState } from 'react';
import {
  HelpCircle,
  Pause,
  Volume2,
  VolumeX,
  Sparkles,
  ArrowDownToLine,
  Layers,
} from 'lucide-react';
import {
  findAllValidCaptures,
  getCapturableTableCardIds,
  getSuitSymbol,
  isValidCaptureSelection,
} from '../game/rules';
import type { Card, PlayerSeat, SanitizedMatchState } from '../game/types';
import { PlayingCard } from './PlayingCard';

interface GameTableProps {
  state: SanitizedMatchState;
  localPlayerId: string;
  roomCode: string | null;
  isMuted: boolean;
  onDrawCard: () => void;
  onPlayCard: (
    cardId: string,
    captureCardIds: string[],
    stealFromPlayerId?: string | null
  ) => void;
  onToggleMute: () => void;
  onPause: () => void;
  onOpenRules: () => void;
}

function OpponentSeatView({
  player,
  isActive,
  compact = false,
  canSteal = false,
  onSteal,
}: {
  player: PlayerSeat;
  isActive: boolean;
  compact?: boolean;
  canSteal?: boolean;
  onSteal?: () => void;
}) {
  const capturedCount = player.capturedCount ?? player.captured.length;
  const topCaptured =
    player.topCapturedCard ??
    (player.captured.length > 0 ? player.captured[player.captured.length - 1] : null);

  return (
    <div
      className={`flex flex-col items-center gap-1 px-2.5 py-1.5 rounded-xl border transition-colors ${
        canSteal
          ? 'bg-emerald-950/90 border-emerald-400 shadow-[0_0_22px_rgba(16,185,129,0.35)]'
          : isActive
            ? 'bg-[#123A24]/90 border-amber-300/80 shadow-[0_0_20px_rgba(251,191,36,0.2)]'
            : 'bg-black/35 border-white/10'
      }`}
    >
      <div className="flex items-center gap-1.5 text-xs sm:text-sm">
        <span className="font-semibold text-[#FCFBF7] truncate max-w-[110px]">
          {player.name}
        </span>
        <span className="text-emerald-200/70" aria-hidden="true">·</span>
        <span className="font-mono font-bold text-amber-300 tabular-nums">{player.score} pts</span>
      </div>
      <div className="flex items-center gap-1.5 text-[11px] text-emerald-100/70 tabular-nums">
        <span>{capturedCount} captured</span>
        {isActive && (
          <>
            <span aria-hidden="true">·</span>
            <span className="text-amber-300 font-semibold">Playing...</span>
          </>
        )}
      </div>
      {/* Opponent's face-down hand alongside their newest captured card */}
      <div className="flex items-center gap-2 pt-0.5">
        <div className={`flex items-center ${compact ? '-space-x-4' : '-space-x-3'}`}>
          {Array.from({ length: player.handCount }).map((_, idx) => (
            <div key={idx} style={{ zIndex: idx + 1 }}>
              <PlayingCard faceDown size="xs" />
            </div>
          ))}
          {player.handCount === 0 && (
            <span className="text-[11px] text-emerald-200/50 py-1.5">0 cards left</span>
          )}
        </div>

        {topCaptured && capturedCount > 0 && (
          <div
            data-testid={`opponent-captured-${player.id}`}
            className="border-l border-white/15 pl-2 flex flex-col items-center shrink-0"
          >
            <PlayingCard
              card={topCaptured}
              size="xs"
              highlighted={canSteal}
              disabled={!canSteal}
              onClick={canSteal ? onSteal : undefined}
              ariaLabel={
                canSteal
                  ? `Take ${player.name}’s ${player.topCapturedMatchCount ?? capturedCount} matching ${topCaptured.rank} card(s)`
                  : `${player.name}’s newest captured card: ${topCaptured.rank} of ${topCaptured.suit}`
              }
            />
            <span className="-mt-2 relative z-10 px-1 rounded bg-black/85 border border-amber-300/40 font-mono text-[9px] font-bold text-amber-200 tabular-nums pointer-events-none">
              ×{capturedCount}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export const GameTable: React.FC<GameTableProps> = ({
  state,
  localPlayerId,
  roomCode,
  isMuted,
  onDrawCard,
  onPlayCard,
  onToggleMute,
  onPause,
  onOpenRules,
}) => {
  const [selectedHandCardId, setSelectedHandCardId] = useState<string | null>(null);
  const [selectedTableCardIds, setSelectedTableCardIds] = useState<string[]>([]);

  const localIdx = state.players.findIndex((p) => p.id === localPlayerId);
  const resolvedLocalIdx = localIdx === -1 ? 0 : localIdx;
  const localPlayer = state.players[resolvedLocalIdx];
  const activePlayer = state.players[state.currentTurnIndex];
  const isMyTurn = activePlayer?.id === localPlayer?.id && state.phase === 'PLAYING';
  const needsDraw = isMyTurn && state.turnPhase === 'NEED_DRAW' && state.deckCount > 0;

  // Arrange opponents clockwise starting after localPlayer
  const opponents = useMemo(() => {
    const ordered: { player: PlayerSeat; seatIndex: number }[] = [];
    for (let offset = 1; offset < state.players.length; offset++) {
      const idx = (resolvedLocalIdx + offset) % state.players.length;
      ordered.push({ player: state.players[idx], seatIndex: idx });
    }
    return ordered;
  }, [state.players, resolvedLocalIdx]);

  // Reset card selection whenever turn, turnPhase, or hand changes
  useEffect(() => {
    setSelectedHandCardId(null);
    setSelectedTableCardIds([]);
  }, [state.currentTurnIndex, state.turnPhase, state.roundNumber, localPlayer?.hand.length]);

  const selectedHandCard: Card | null =
    localPlayer?.hand.find((c) => c.id === selectedHandCardId) ?? null;

  const capturableIds = useMemo(() => {
    if (!isMyTurn || !selectedHandCard) return new Set<string>();
    return getCapturableTableCardIds(selectedHandCard, state.tableCards);
  }, [isMyTurn, selectedHandCard, state.tableCards]);

  const bestCaptureOption = useMemo(() => {
    if (!isMyTurn || !selectedHandCard) return null;
    const options = findAllValidCaptures(selectedHandCard, state.tableCards);
    return options[0] ?? null;
  }, [isMyTurn, selectedHandCard, state.tableCards]);

  const selectedTableCards = useMemo(() => {
    return state.tableCards.filter((c) => selectedTableCardIds.includes(c.id));
  }, [state.tableCards, selectedTableCardIds]);

  const isSelectionValidCapture = Boolean(
    isMyTurn &&
      selectedHandCard &&
      selectedTableCards.length > 0 &&
      isValidCaptureSelection(selectedHandCard, selectedTableCards)
  );

  const stealableOpponents = useMemo(() => {
    if (!isMyTurn || needsDraw || !selectedHandCard) return [];
    return opponents
      .map((o) => o.player)
      .filter((p) => {
        const count = p.capturedCount ?? p.captured.length;
        const top =
          p.topCapturedCard ??
          (p.captured.length > 0 ? p.captured[p.captured.length - 1] : null);
        return count > 0 && top !== null && top.rank === selectedHandCard.rank;
      });
  }, [isMyTurn, needsDraw, selectedHandCard, opponents]);

  const stealableOpponentIds = useMemo(
    () => new Set(stealableOpponents.map((p) => p.id)),
    [stealableOpponents]
  );

  const localCapturedCount =
    localPlayer?.capturedCount ?? localPlayer?.captured.length ?? 0;
  const localTopCaptured =
    localPlayer?.topCapturedCard ??
    (localPlayer && localPlayer.captured.length > 0
      ? localPlayer.captured[localPlayer.captured.length - 1]
      : null);

  const canCaptureOwnPile = Boolean(
    isMyTurn &&
      !needsDraw &&
      selectedHandCard &&
      localTopCaptured &&
      localCapturedCount > 0 &&
      localTopCaptured.rank === selectedHandCard.rank
  );

  const handleSelectHandCard = (cardId: string) => {
    if (!isMyTurn || needsDraw) return;
    if (selectedHandCardId === cardId) {
      setSelectedHandCardId(null);
      setSelectedTableCardIds([]);
    } else {
      setSelectedHandCardId(cardId);
      setSelectedTableCardIds([]);
    }
  };

  const handleToggleTableCard = (cardId: string) => {
    if (!isMyTurn || !selectedHandCard) return;
    if (!capturableIds.has(cardId)) return;
    onPlayCard(selectedHandCard.id, [cardId]);
    setSelectedHandCardId(null);
    setSelectedTableCardIds([]);
  };

  const handleConfirmCapture = () => {
    if (!isSelectionValidCapture || !selectedHandCard) return;
    onPlayCard(selectedHandCard.id, selectedTableCardIds);
    setSelectedHandCardId(null);
    setSelectedTableCardIds([]);
  };

  const handleQuickBestCapture = () => {
    if (!isMyTurn || !selectedHandCard || !bestCaptureOption) return;
    onPlayCard(
      selectedHandCard.id,
      bestCaptureOption.map((c) => c.id)
    );
    setSelectedHandCardId(null);
    setSelectedTableCardIds([]);
  };

  const handleStealOpponent = (targetPlayerId: string) => {
    if (!isMyTurn || needsDraw || !selectedHandCard) return;
    if (!stealableOpponentIds.has(targetPlayerId)) return;
    onPlayCard(selectedHandCard.id, [], targetPlayerId);
    setSelectedHandCardId(null);
    setSelectedTableCardIds([]);
  };

  const handleCaptureOwnPile = () => {
    if (!canCaptureOwnPile || !selectedHandCard || !localPlayer) return;
    onPlayCard(selectedHandCard.id, [], localPlayer.id);
    setSelectedHandCardId(null);
    setSelectedTableCardIds([]);
  };

  const handleDropToTable = () => {
    if (!isMyTurn || !selectedHandCard) return;
    onPlayCard(selectedHandCard.id, []);
    setSelectedHandCardId(null);
    setSelectedTableCardIds([]);
  };

  // Layout assignment for opponents:
  // 2P -> [top]
  // 3P -> [topLeft, topRight]
  // 4P -> [left, top, right]
  const leftOpponent = opponents.length === 3 ? opponents[0] : null;
  const topOpponents =
    opponents.length === 1
      ? [opponents[0]]
      : opponents.length === 2
        ? [opponents[0], opponents[1]]
        : [opponents[1]];
  const rightOpponent = opponents.length === 3 ? opponents[2] : null;

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden flex flex-col justify-between select-none">
      {/* Felt Table Surface */}
      <img
        src="/src/assets/images/card_table_felt_1796319748905.jpg"
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_50%_48%,rgba(12,62,38,0.18)_0%,rgba(4,20,12,0.75)_92%)] pointer-events-none"
      />

      {/* Top Perimeter HUD Dock */}
      <header className="relative z-20 shrink-0 flex items-center justify-between gap-4 px-4 py-2 sm:px-6 bg-black/40 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-display font-bold text-base sm:text-lg text-[#FCFBF7] whitespace-nowrap shrink-0">
            Quadro 52
          </span>
          <span className="text-white/25" aria-hidden="true">·</span>
          <span
            data-testid="turn-indicator"
            className={`text-xs sm:text-sm font-semibold whitespace-nowrap truncate ${
              isMyTurn ? 'text-amber-300' : 'text-emerald-100/85'
            }`}
          >
            {isMyTurn
              ? needsDraw
                ? state.streakCount > 0
                  ? 'Match Streak · Pick Card'
                  : 'Your Turn · Pick Card'
                : state.deckCount === 0
                  ? 'Your Turn · Final Cards'
                  : 'Your Turn · Play Card'
              : `${activePlayer?.name ?? 'Player'}’s Turn`}
          </span>
          <span className="hidden sm:inline text-white/25" aria-hidden="true">·</span>
          <span className="hidden sm:inline text-xs text-emerald-100/75 font-mono tabular-nums whitespace-nowrap">
            Round {state.roundNumber} · {state.deckCount} in deck
          </span>
          {roomCode && (
            <>
              <span className="hidden md:inline text-white/25" aria-hidden="true">·</span>
              <span className="hidden md:inline text-xs font-mono text-amber-200/90 whitespace-nowrap">
                Code {roomCode}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenRules();
            }}
            aria-label="How to play"
            title="How to play"
            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/15 text-emerald-50 flex items-center justify-center transition-colors cursor-pointer"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={isMuted ? 'Unmute audio (M)' : 'Mute audio (M)'}
            title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/15 text-emerald-50 flex items-center justify-center transition-colors cursor-pointer"
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-red-300" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause game (Esc)"
            title="Pause (Esc)"
            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/15 text-emerald-50 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Playfield: Opponents + Center Face-Up Table Cards + Side-by-Side Face-Down Deck */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col justify-between gap-1.5 px-2.5 py-1.5 sm:px-6 sm:py-2.5 overflow-hidden">
        {/* Top Opponents Row */}
        <div className="shrink-0 flex items-start justify-center gap-3 sm:gap-10">
          {topOpponents.map(({ player, seatIndex }) => (
            <OpponentSeatView
              key={player.id}
              player={player}
              isActive={state.currentTurnIndex === seatIndex && state.phase === 'PLAYING'}
              canSteal={stealableOpponentIds.has(player.id)}
              onSteal={() => handleStealOpponent(player.id)}
            />
          ))}
        </div>

        {/* Middle Row: Optional Left Opponent | Center Table + Side-by-Side Deck | Optional Right Opponent */}
        <div className="flex-1 min-h-0 flex items-center justify-between gap-2 sm:gap-6">
          {leftOpponent ? (
            <div className="hidden md:block shrink-0">
              <OpponentSeatView
                player={leftOpponent.player}
                isActive={state.currentTurnIndex === leftOpponent.seatIndex && state.phase === 'PLAYING'}
                compact
                canSteal={stealableOpponentIds.has(leftOpponent.player.id)}
                onSteal={() => handleStealOpponent(leftOpponent.player.id)}
              />
            </div>
          ) : (
            <div className="hidden md:block w-8" />
          )}

          {/* Center Table: 4+ Face-Up Cards alongside Face-Down Draw Deck */}
          <div className="flex-1 min-w-0 h-full min-h-0 flex flex-col items-center justify-center gap-1.5 sm:gap-2.5">
            <div className="w-full min-h-0 shrink flex items-center justify-center gap-2 sm:gap-6">
              {/* Open Face-Up Table Cards */}
              <div className="min-w-0 h-full max-h-full flex flex-col items-center justify-center gap-1 sm:gap-1.5">
                <span className="shrink-0 text-[11px] font-medium text-emerald-100/75 tracking-wide">
                  Table Cards ({state.tableCards.length} face-up)
                </span>
                <div
                  data-testid="table-cards"
                  className="min-h-0 max-h-full overflow-y-auto overscroll-contain flex flex-wrap items-center justify-center gap-1.5 sm:gap-2.5 min-h-[90px] sm:min-h-[136px] px-2 py-1.5 sm:px-3.5 sm:py-2.5 rounded-2xl bg-black/20 border border-white/10"
                >
                  {state.tableCards.length === 0 ? (
                    <span className="text-xs sm:text-sm text-emerald-100/60 px-4">
                      Table swept clear — play a card to start a new stack
                    </span>
                  ) : (
                    state.tableCards.map((card) => {
                      const isCapturable = capturableIds.has(card.id);
                      return (
                        <PlayingCard
                          key={card.id}
                          card={card}
                          size={state.tableCards.length > 7 ? 'sm' : 'md'}
                          highlighted={isCapturable}
                          disabled={!isMyTurn || !selectedHandCard || !isCapturable}
                          onClick={() => handleToggleTableCard(card.id)}
                        />
                      );
                    })
                  )}
                </div>
              </div>

              {/* Side-by-Side Face-Down Remaining Deck */}
              <div className="flex flex-col items-center gap-1 sm:gap-1.5 shrink-0" data-testid="draw-deck">
                <span className="text-[11px] font-medium text-emerald-100/75 tracking-wide flex items-center gap-1 whitespace-nowrap">
                  <Layers className="w-3 h-3" />
                  <span>{needsDraw ? 'Pick Card' : 'Draw Pile'}</span>
                </span>
                <div className="relative w-[62px] h-[88px] sm:w-[94px] sm:h-[132px] flex items-center justify-center">
                  {state.deckCount > 0 ? (
                    <>
                      {state.deckCount > 12 && (
                        <div className="absolute translate-x-1.5 translate-y-1.5 opacity-80 pointer-events-none">
                          <PlayingCard faceDown size="md" />
                        </div>
                      )}
                      {state.deckCount > 4 && (
                        <div className="absolute translate-x-0.5 translate-y-0.5 opacity-90 pointer-events-none">
                          <PlayingCard faceDown size="md" />
                        </div>
                      )}
                      {needsDraw ? (
                        <button
                          type="button"
                          onClick={onDrawCard}
                          aria-label={`Pick card from draw pile (${state.deckCount} left)`}
                          className="relative rounded-xl ring-3 ring-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.45)] hover:-translate-y-1.5 transition-transform duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-300"
                        >
                          <PlayingCard faceDown size="md" />
                          <div className="absolute inset-x-1 sm:inset-x-2 bottom-1.5 sm:bottom-2 rounded-md bg-amber-400 px-1 py-0.5 text-center shadow whitespace-nowrap">
                            <span className="font-mono text-[9px] sm:text-[11px] font-bold text-[#1B1406] tabular-nums">
                              Pick ({state.deckCount})
                            </span>
                          </div>
                        </button>
                      ) : (
                        <div className="relative">
                          <PlayingCard faceDown size="md" />
                          <div className="absolute inset-x-1 sm:inset-x-2 bottom-1.5 sm:bottom-2 rounded-md bg-black/80 border border-amber-300/40 px-1 py-0.5 text-center whitespace-nowrap">
                            <span className="font-mono text-[9px] sm:text-[11px] font-bold text-amber-200 tabular-nums">
                              {state.deckCount} left
                            </span>
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="w-[56px] h-[82px] sm:w-[88px] sm:h-[126px] rounded-xl border border-dashed border-white/20 flex items-center justify-center text-center px-1.5">
                      <span className="text-[10px] sm:text-[11px] text-emerald-100/50">Deck Empty</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Compact mobile strip for 4-player side opponents */}
            {(leftOpponent || rightOpponent) && (
              <div className="shrink-0 flex md:hidden items-center justify-center gap-2 w-full">
                {[leftOpponent, rightOpponent].map((item) => {
                  if (!item) return null;
                  const p = item.player;
                  const capCount = p.capturedCount ?? p.captured.length;
                  const matchCount = p.topCapturedMatchCount ?? capCount;
                  const topCap =
                    p.topCapturedCard ??
                    (p.captured.length > 0 ? p.captured[p.captured.length - 1] : null);
                  const canSteal = stealableOpponentIds.has(p.id);
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs ${
                        canSteal
                          ? 'bg-emerald-950/90 border-emerald-400 text-white'
                          : state.currentTurnIndex === item.seatIndex && state.phase === 'PLAYING'
                            ? 'bg-[#123A24]/90 border-amber-300/80 text-white'
                            : 'bg-black/35 border-white/10 text-emerald-100/85'
                      }`}
                    >
                      <span className="font-semibold truncate max-w-[64px]">{p.name}</span>
                      <span className="font-mono text-amber-300 tabular-nums">{p.score}p</span>
                      {topCap && capCount > 0 ? (
                        canSteal ? (
                          <button
                            type="button"
                            onClick={() => handleStealOpponent(p.id)}
                            aria-label={`Take ${p.name}’s ${matchCount} matching ${topCap.rank} card(s)`}
                            className="px-1.5 py-0.5 rounded bg-emerald-400 text-[#052012] font-bold text-[10px] cursor-pointer whitespace-nowrap"
                          >
                            Take {topCap.rank}{getSuitSymbol(topCap.suit)} ×{matchCount}
                          </button>
                        ) : (
                          <span
                            className={`px-1 py-0.5 rounded bg-[#FCFBF7] text-[10px] font-bold whitespace-nowrap ${
                              topCap.color === 'red' ? 'text-[#DC2626]' : 'text-[#111827]'
                            }`}
                          >
                            {topCap.rank}{getSuitSymbol(topCap.suit)} ×{capCount}
                          </span>
                        )
                      ) : (
                        <span className="text-[10px] text-emerald-100/60 tabular-nums">{p.handCount}c</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Turn Action Strip */}
            <div className="shrink-0 min-h-[38px] flex flex-wrap items-center justify-center gap-2 text-center">
              {isMyTurn ? (
                needsDraw ? (
                  <button
                    type="button"
                    onClick={onDrawCard}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1B1406] font-bold text-sm shadow-lg transition-colors cursor-pointer"
                  >
                    <Layers className="w-4 h-4" />
                    <span>
                      {state.streakCount > 0
                        ? 'Match! Pick Another Card from Draw Pile'
                        : 'Pick Card from Draw Pile'}
                    </span>
                  </button>
                ) : selectedHandCard ? (
                  <>
                    {isSelectionValidCapture ? (
                      <button
                        type="button"
                        onClick={handleConfirmCapture}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#052012] font-bold text-sm shadow-lg transition-colors cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>
                          Capture {selectedTableCards[0].rank}{getSuitSymbol(selectedTableCards[0].suit)}
                        </span>
                      </button>
                    ) : bestCaptureOption ? (
                      <button
                        type="button"
                        onClick={handleQuickBestCapture}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1B1406] font-bold text-sm shadow-lg transition-colors cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>
                          Capture {bestCaptureOption[0].rank}{getSuitSymbol(bestCaptureOption[0].suit)}
                        </span>
                      </button>
                    ) : null}

                    {canCaptureOwnPile && localTopCaptured && (
                      <button
                        type="button"
                        onClick={handleCaptureOwnPile}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#052012] font-bold text-sm shadow-lg transition-colors cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>
                          Capture onto Your {localTopCaptured.rank}{getSuitSymbol(localTopCaptured.suit)}
                        </span>
                      </button>
                    )}

                    {stealableOpponents.map((opp) => {
                      const oppTop =
                        opp.topCapturedCard ?? opp.captured[opp.captured.length - 1];
                      const oppMatchCount =
                        opp.topCapturedMatchCount ?? opp.capturedCount ?? opp.captured.length;
                      return (
                        <button
                          key={opp.id}
                          type="button"
                          onClick={() => handleStealOpponent(opp.id)}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#052012] font-bold text-sm shadow-lg transition-colors cursor-pointer"
                        >
                          <Sparkles className="w-4 h-4" />
                          <span>
                            Take {oppMatchCount} {oppTop.rank}
                            {getSuitSymbol(oppTop.suit)} Card{oppMatchCount > 1 ? 's' : ''} from {opp.name}
                          </span>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={handleDropToTable}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-black/50 hover:bg-black/65 text-[#FCFBF7] border border-white/20 font-semibold text-sm transition-colors cursor-pointer"
                    >
                      <ArrowDownToLine className="w-4 h-4" />
                      <span>Drop {selectedHandCard.rank}{getSuitSymbol(selectedHandCard.suit)} to Table</span>
                    </button>
                  </>
                ) : (
                  <span className="text-xs sm:text-sm text-amber-200/95 font-medium">
                    {state.deckCount === 0
                      ? 'Draw pile empty — match a table card or visible captured card, or drop 1 card'
                      : 'Match 1 table card or a visible captured card to draw & keep going, or drop 1 card'}
                  </span>
                )
              ) : (
                <span className="text-xs sm:text-sm text-emerald-100/75">
                  {state.lastMove
                    ? `${state.lastMove.playerName} played ${state.lastMove.playedCard.rank}${getSuitSymbol(state.lastMove.playedCard.suit)}${
                        state.lastMove.capturedOwnPile
                          ? ` onto their own captured pile${
                              state.deckCount > 0 &&
                              state.players[state.currentTurnIndex]?.id === state.lastMove.playerId
                                ? ' — picking again'
                                : ''
                            }`
                          : state.lastMove.stolenFromPlayerName
                            ? ` and took ${state.lastMove.stolenCount} captured card${(state.lastMove.stolenCount ?? 0) > 1 ? 's' : ''} from ${state.lastMove.stolenFromPlayerName}${
                                state.deckCount > 0 &&
                                state.players[state.currentTurnIndex]?.id === state.lastMove.playerId
                                  ? ' — picking again'
                                  : ''
                              }`
                            : state.lastMove.capturedCards.length > 0
                              ? ` and matched ${state.lastMove.capturedCards.length} card${state.lastMove.capturedCards.length > 1 ? 's' : ''}${
                                  state.lastMove.isSweep
                                    ? ' (SWEEP!)'
                                    : state.deckCount > 0 &&
                                        state.players[state.currentTurnIndex]?.id === state.lastMove.playerId
                                      ? ' — picking again'
                                      : ''
                                }`
                              : ' onto the table'
                      }`
                    : `Waiting for ${activePlayer?.name ?? 'opponent'}...`}
                </span>
              )}
            </div>
          </div>

          {rightOpponent ? (
            <div className="hidden md:block shrink-0">
              <OpponentSeatView
                player={rightOpponent.player}
                isActive={state.currentTurnIndex === rightOpponent.seatIndex && state.phase === 'PLAYING'}
                compact
                canSteal={stealableOpponentIds.has(rightOpponent.player.id)}
                onSteal={() => handleStealOpponent(rightOpponent.player.id)}
              />
            </div>
          ) : (
            <div className="hidden md:block w-8" />
          )}
        </div>

        {/* Bottom Local Player Zone */}
        <div className="shrink-0 flex flex-col items-center gap-1 sm:gap-1.5 pb-1.5 sm:pb-2.5">
          <div className="flex flex-wrap items-center justify-center gap-3 text-xs sm:text-sm">
            <span className="font-semibold text-[#FCFBF7]">
              {localPlayer?.name ?? 'You'}
            </span>
            <span className="text-white/30" aria-hidden="true">·</span>
            <span className="font-mono font-bold text-amber-300 tabular-nums" data-testid="local-score">
              {localPlayer?.score ?? 0} pts
            </span>
            <span className="text-white/30" aria-hidden="true">·</span>
            <span className="text-emerald-100/75 tabular-nums">
              {localCapturedCount} captured
            </span>
            {localPlayer && localPlayer.sweeps > 0 && (
              <>
                <span className="text-white/30" aria-hidden="true">·</span>
                <span className="text-amber-200 tabular-nums">{localPlayer.sweeps} sweeps</span>
              </>
            )}
          </div>

          <div className="flex items-center justify-center gap-2 sm:gap-4">
            <div
              data-testid="player-hand"
              className="flex items-center justify-center gap-1.5 sm:gap-3 min-h-[84px] sm:min-h-[128px]"
            >
              {localPlayer?.hand.map((card) => (
                <PlayingCard
                  key={card.id}
                  card={card}
                  size="md"
                  selected={selectedHandCardId === card.id}
                  disabled={!isMyTurn || needsDraw}
                  onClick={() => handleSelectHandCard(card.id)}
                />
              ))}
              {localPlayer?.hand.length === 0 && (
                <span className="text-xs text-emerald-100/60">No cards left in hand</span>
              )}
            </div>

            {localTopCaptured && localCapturedCount > 0 && (
              <div
                data-testid="local-captured-card"
                className="border-l border-white/15 pl-2 sm:pl-4 flex flex-col items-center shrink-0"
                title={`Your newest captured card (${localCapturedCount} total)`}
              >
                <span className="hidden sm:block text-[10px] font-medium text-emerald-100/70 mb-1">
                  {canCaptureOwnPile ? 'Match & Add' : 'Captured'}
                </span>
                <div className="sm:hidden">
                  <PlayingCard
                    card={localTopCaptured}
                    size="xs"
                    highlighted={canCaptureOwnPile}
                    disabled={!canCaptureOwnPile}
                    onClick={canCaptureOwnPile ? handleCaptureOwnPile : undefined}
                    ariaLabel={
                      canCaptureOwnPile
                        ? `Capture onto your newest ${localTopCaptured.rank} card`
                        : `Your newest captured card: ${localTopCaptured.rank} of ${localTopCaptured.suit}`
                    }
                  />
                </div>
                <div className="hidden sm:block">
                  <PlayingCard
                    card={localTopCaptured}
                    size="sm"
                    highlighted={canCaptureOwnPile}
                    disabled={!canCaptureOwnPile}
                    onClick={canCaptureOwnPile ? handleCaptureOwnPile : undefined}
                    ariaLabel={
                      canCaptureOwnPile
                        ? `Capture onto your newest ${localTopCaptured.rank} card`
                        : `Your newest captured card: ${localTopCaptured.rank} of ${localTopCaptured.suit}`
                    }
                  />
                </div>
                <span className="-mt-2 relative z-10 px-1.5 py-0.5 rounded bg-black/85 border border-amber-300/40 font-mono text-[9px] sm:text-[10px] font-bold text-amber-200 tabular-nums pointer-events-none">
                  ×{localCapturedCount}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
