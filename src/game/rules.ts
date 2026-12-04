import type {
  Card,
  CardColor,
  GamePhase,
  MatchState,
  PlayerCount,
  PlayerSeat,
  Rank,
  SanitizedMatchState,
  Suit,
} from './types';

export const SUITS: readonly Suit[] = ['hearts', 'diamonds', 'clubs', 'spades'];
export const RANKS: readonly Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export function getSuitColor(suit: Suit): CardColor {
  return suit === 'hearts' || suit === 'diamonds' ? 'red' : 'black';
}

export function getSuitSymbol(suit: Suit): string {
  switch (suit) {
    case 'hearts':
      return '♥';
    case 'diamonds':
      return '♦';
    case 'clubs':
      return '♣';
    case 'spades':
      return '♠';
  }
}

export function getRankValue(rank: Rank): number {
  switch (rank) {
    case 'A':
      return 1;
    case 'J':
      return 11;
    case 'Q':
      return 12;
    case 'K':
      return 13;
    default:
      return Number(rank);
  }
}

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    const color = getSuitColor(suit);
    for (const rank of RANKS) {
      deck.push({
        id: `${rank}_${suit}`,
        rank,
        suit,
        color,
        value: getRankValue(rank),
      });
    }
  }
  return deck;
}

export function shuffleDeck(cards: Card[], rng: () => number = Math.random): Card[] {
  const copy = [...cards];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface PlayerSeed {
  id: string;
  name: string;
  isBot: boolean;
  connected?: boolean;
}

export function dealInitialMatch(
  playerSeeds: PlayerSeed[],
  maxPlayers: PlayerCount,
  rng: () => number = Math.random
): MatchState {
  if (playerSeeds.length !== maxPlayers) {
    throw new Error(`Expected ${maxPlayers} players, received ${playerSeeds.length}`);
  }

  const shuffled = shuffleDeck(createDeck(), rng);
  let cursor = 0;

  const players: PlayerSeat[] = playerSeeds.map((seed) => {
    const hand = shuffled.slice(cursor, cursor + 4);
    cursor += 4;
    return {
      id: seed.id,
      name: seed.name,
      isBot: seed.isBot,
      connected: seed.connected ?? true,
      hand,
      handCount: hand.length,
      captured: [],
      capturedCount: 0,
      topCapturedCard: null,
      topCapturedMatchCount: 0,
      score: 0,
      sweeps: 0,
    };
  });

  // 4 cards face-up on the table showing their numbers
  const tableCards = shuffled.slice(cursor, cursor + 4);
  cursor += 4;

  // Remaining cards put side-by-side face-down
  const deck = shuffled.slice(cursor);

  return {
    deck,
    deckCount: deck.length,
    tableCards,
    players,
    maxPlayers,
    currentTurnIndex: 0,
    turnPhase: deck.length > 0 ? 'NEED_DRAW' : 'PLAY_CARD',
    streakCount: 0,
    roundNumber: 1,
    lastCapturerIndex: null,
    lastMove: null,
    phase: 'PLAYING',
    winnerIds: [],
  };
}

export function applyDrawCard(state: MatchState, playerId: string): MatchState {
  if (state.phase !== 'PLAYING') {
    throw new Error('Match is not currently in progress');
  }
  if (state.turnPhase !== 'NEED_DRAW') {
    throw new Error('Play a card before drawing again');
  }
  const playerIdx = state.currentTurnIndex;
  const currentPlayer = state.players[playerIdx];
  if (!currentPlayer || currentPlayer.id !== playerId) {
    throw new Error('It is not this player’s turn');
  }
  if (state.deck.length === 0) {
    return {
      ...state,
      turnPhase: 'PLAY_CARD',
    };
  }

  const drawnCard = state.deck[0];
  const nextDeck = state.deck.slice(1);
  const nextPlayers = state.players.map((p, idx) => {
    if (idx !== playerIdx) {
      return { ...p, hand: [...p.hand], captured: [...p.captured] };
    }
    const nextHand = [...p.hand, drawnCard];
    const topCap = p.captured.length > 0 ? p.captured[p.captured.length - 1] : null;
    return {
      ...p,
      hand: nextHand,
      handCount: nextHand.length,
      captured: [...p.captured],
      capturedCount: p.captured.length,
      topCapturedCard: topCap,
      topCapturedMatchCount: topCap ? p.captured.filter((c) => c.rank === topCap.rank).length : 0,
    };
  });

  return {
    ...state,
    deck: nextDeck,
    deckCount: nextDeck.length,
    players: nextPlayers,
    turnPhase: 'PLAY_CARD',
  };
}

export function isValidCaptureSelection(playedCard: Card, selectedTableCards: Card[]): boolean {
  if (selectedTableCards.length !== 1) return false;
  return selectedTableCards[0].rank === playedCard.rank;
}

export function findAllValidCaptures(playedCard: Card, tableCards: Card[]): Card[][] {
  if (tableCards.length === 0) return [];
  return tableCards
    .filter((c) => c.rank === playedCard.rank)
    .map((c) => [c]);
}

export function getCapturableTableCardIds(playedCard: Card, tableCards: Card[]): Set<string> {
  const validIds = new Set<string>();
  const captures = findAllValidCaptures(playedCard, tableCards);
  for (const option of captures) {
    for (const card of option) {
      validIds.add(card.id);
    }
  }
  return validIds;
}

export function getCardScore(rank: Rank): number {
  if (rank === 'A') return 20;
  if (rank === 'K' || rank === 'Q' || rank === 'J' || rank === '10') return 10;
  return 5;
}

export function calculateCapturePoints(cards: Card[], isSweep: boolean): number {
  let pts = 0;
  for (const card of cards) {
    pts += getCardScore(card.rank);
  }
  if (isSweep) {
    pts += 5; // +5 bonus for clearing the table
  }
  return pts;
}

export function applyPlayCard(
  state: MatchState,
  playerId: string,
  cardId: string,
  captureCardIds: string[] = [],
  stealFromPlayerId: string | null = null
): MatchState {
  if (state.phase !== 'PLAYING') {
    throw new Error('Match is not currently in progress');
  }
  if (state.turnPhase === 'NEED_DRAW' && state.deck.length > 0) {
    throw new Error('Pick a card from the draw pile first');
  }

  const playerIdx = state.currentTurnIndex;
  const currentPlayer = state.players[playerIdx];
  if (!currentPlayer || currentPlayer.id !== playerId) {
    throw new Error('It is not this player’s turn');
  }

  const cardIdx = currentPlayer.hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) {
    throw new Error('Card is not in player’s hand');
  }

  const playedCard = currentPlayer.hand[cardIdx];

  if (stealFromPlayerId && captureCardIds.length > 0) {
    throw new Error('Cannot capture table cards and another player’s pile in the same play');
  }

  // Validate unique capture card IDs exist on the table
  const uniqueCaptureIds = new Set(captureCardIds);
  if (uniqueCaptureIds.size !== captureCardIds.length) {
    throw new Error('Duplicate capture cards specified');
  }

  const capturedCards: Card[] = [];
  for (const capId of captureCardIds) {
    const found = state.tableCards.find((c) => c.id === capId);
    if (!found) {
      throw new Error('Selected capture card is not on the table');
    }
    capturedCards.push(found);
  }

  if (capturedCards.length > 0 && !isValidCaptureSelection(playedCard, capturedCards)) {
    throw new Error('Selected table cards do not form a valid capture');
  }

  let stealTargetIdx = -1;
  let isOwnPileCapture = false;
  if (stealFromPlayerId) {
    stealTargetIdx = state.players.findIndex((p) => p.id === stealFromPlayerId);
    if (stealTargetIdx === -1) {
      throw new Error('Target player not found');
    }
    const targetPlayer = state.players[stealTargetIdx];
    const targetTop =
      targetPlayer.captured.length > 0
        ? targetPlayer.captured[targetPlayer.captured.length - 1]
        : null;
    if (stealFromPlayerId === playerId) {
      if (!targetTop) {
        throw new Error('You have no captured cards yet');
      }
      if (targetTop.rank !== playedCard.rank) {
        throw new Error('Played card does not match your visible captured card');
      }
      isOwnPileCapture = true;
    } else {
      if (!targetTop) {
        throw new Error('Target player has no captured cards');
      }
      if (targetTop.rank !== playedCard.rank) {
        throw new Error('Played card does not match that player’s visible captured card');
      }
    }
  }

  const nextPlayers = state.players.map((p, idx) => {
    const topCap = p.captured.length > 0 ? p.captured[p.captured.length - 1] : null;
    const matchCount = topCap ? p.captured.filter((c) => c.rank === topCap.rank).length : 0;
    if (idx !== playerIdx) {
      return {
        ...p,
        hand: [...p.hand],
        captured: [...p.captured],
        capturedCount: p.captured.length,
        topCapturedCard: topCap,
        topCapturedMatchCount: matchCount,
      };
    }
    const nextHand = p.hand.filter((c) => c.id !== cardId);
    return {
      ...p,
      hand: nextHand,
      handCount: nextHand.length,
      captured: [...p.captured],
      capturedCount: p.captured.length,
      topCapturedCard: topCap,
      topCapturedMatchCount: matchCount,
    };
  });

  let nextTableCards = [...state.tableCards];
  let nextLastCapturerIndex = state.lastCapturerIndex;
  let pointsEarned = 0;
  let isSweep = false;
  let stolenFromPlayerName: string | undefined;
  let stolenCount: number | undefined;
  const isSteal = stealTargetIdx !== -1 && !isOwnPileCapture;
  const isMatch = capturedCards.length > 0 || isSteal || isOwnPileCapture;

  if (isOwnPileCapture) {
    const gained = [playedCard];
    pointsEarned = calculateCapturePoints(gained, false);
    nextPlayers[playerIdx].captured.push(...gained);
    nextPlayers[playerIdx].capturedCount = nextPlayers[playerIdx].captured.length;
    nextPlayers[playerIdx].topCapturedCard = playedCard;
    nextPlayers[playerIdx].topCapturedMatchCount = nextPlayers[playerIdx].captured.filter(
      (c) => c.rank === playedCard.rank
    ).length;
    nextPlayers[playerIdx].score =
      calculateCapturePoints(nextPlayers[playerIdx].captured, false) +
      nextPlayers[playerIdx].sweeps * 5;
    nextLastCapturerIndex = playerIdx;
  } else if (isSteal) {
    const targetSeat = nextPlayers[stealTargetIdx];
    const targetTop = targetSeat.captured[targetSeat.captured.length - 1];
    // Pick up ONLY the cards from that player that match the newly captured card's rank
    const matchingCards = targetSeat.captured.filter((c) => c.rank === targetTop.rank);
    const remainingCards = targetSeat.captured.filter((c) => c.rank !== targetTop.rank);

    stolenFromPlayerName = targetSeat.name;
    stolenCount = matchingCards.length;

    const remainingTop =
      remainingCards.length > 0 ? remainingCards[remainingCards.length - 1] : null;
    targetSeat.captured = remainingCards;
    targetSeat.capturedCount = remainingCards.length;
    targetSeat.topCapturedCard = remainingTop;
    targetSeat.topCapturedMatchCount = remainingTop
      ? remainingCards.filter((c) => c.rank === remainingTop.rank).length
      : 0;
    targetSeat.score =
      calculateCapturePoints(remainingCards, false) + targetSeat.sweeps * 5;

    // Place matching cards + playedCard so playedCard sits on top as newest captured card
    const gained = [...matchingCards, playedCard];
    pointsEarned = calculateCapturePoints(gained, false);
    nextPlayers[playerIdx].captured.push(...gained);
    nextPlayers[playerIdx].capturedCount = nextPlayers[playerIdx].captured.length;
    nextPlayers[playerIdx].topCapturedCard = playedCard;
    nextPlayers[playerIdx].topCapturedMatchCount = nextPlayers[playerIdx].captured.filter(
      (c) => c.rank === playedCard.rank
    ).length;
    nextPlayers[playerIdx].score =
      calculateCapturePoints(nextPlayers[playerIdx].captured, false) +
      nextPlayers[playerIdx].sweeps * 5;
    nextLastCapturerIndex = playerIdx;
  } else if (capturedCards.length > 0) {
    nextTableCards = nextTableCards.filter((c) => !uniqueCaptureIds.has(c.id));
    const remainingOtherHandCards = nextPlayers.reduce((sum, p) => sum + p.hand.length, 0);
    const hasMoreCardsToPlay = state.deck.length > 0 || remainingOtherHandCards > 0;
    isSweep = nextTableCards.length === 0 && hasMoreCardsToPlay;

    // Place matched table card + playedCard so playedCard sits on top as newest captured card
    const gained = [...capturedCards, playedCard];
    pointsEarned = calculateCapturePoints(gained, isSweep);

    nextPlayers[playerIdx].captured.push(...gained);
    nextPlayers[playerIdx].capturedCount = nextPlayers[playerIdx].captured.length;
    nextPlayers[playerIdx].topCapturedCard = playedCard;
    nextPlayers[playerIdx].topCapturedMatchCount = nextPlayers[playerIdx].captured.filter(
      (c) => c.rank === playedCard.rank
    ).length;
    if (isSweep) {
      nextPlayers[playerIdx].sweeps += 1;
    }
    nextPlayers[playerIdx].score =
      calculateCapturePoints(nextPlayers[playerIdx].captured, false) +
      nextPlayers[playerIdx].sweeps * 5;
    nextLastCapturerIndex = playerIdx;
  } else {
    nextTableCards.push(playedCard);
  }

  const nextDeck = [...state.deck];
  let nextPhase: GamePhase = state.phase;
  let winnerIds: string[] = [];
  let nextTurnIndex = playerIdx;
  let nextTurnPhase: 'NEED_DRAW' | 'PLAY_CARD' = nextDeck.length > 0 ? 'NEED_DRAW' : 'PLAY_CARD';
  let nextStreakCount = isMatch ? state.streakCount + 1 : 0;
  let nextRoundNumber = state.roundNumber;

  const allHandsEmpty = nextPlayers.every((p) => p.hand.length === 0);

  if (allHandsEmpty && nextDeck.length === 0) {
    // End of match: award remaining table cards to last capturer
    if (nextTableCards.length > 0 && nextLastCapturerIndex !== null) {
      const winnerSeat = nextPlayers[nextLastCapturerIndex];
      winnerSeat.captured.push(...nextTableCards);
      winnerSeat.capturedCount = winnerSeat.captured.length;
      const finalTop =
        winnerSeat.captured.length > 0
          ? winnerSeat.captured[winnerSeat.captured.length - 1]
          : null;
      winnerSeat.topCapturedCard = finalTop;
      winnerSeat.topCapturedMatchCount = finalTop
        ? winnerSeat.captured.filter((c) => c.rank === finalTop.rank).length
        : 0;
      winnerSeat.score =
        calculateCapturePoints(winnerSeat.captured, false) + winnerSeat.sweeps * 5;
      nextTableCards = [];
    }
    nextPhase = 'FINISHED';
    const maxScore = Math.max(...nextPlayers.map((p) => p.score));
    winnerIds = nextPlayers.filter((p) => p.score === maxScore).map((p) => p.id);
  } else if (isMatch && nextDeck.length > 0) {
    // Matched a show card or took an opponent's pile while draw pile has cards: pick again
    nextTurnIndex = playerIdx;
    nextTurnPhase = 'NEED_DRAW';
  } else {
    // Either dropped a card OR draw pile is empty: pass turn to the next player with cards
    for (let offset = 1; offset <= nextPlayers.length; offset++) {
      const candidateIdx = (playerIdx + offset) % nextPlayers.length;
      if (nextPlayers[candidateIdx].hand.length > 0 || nextDeck.length > 0) {
        nextTurnIndex = candidateIdx;
        if (candidateIdx <= playerIdx) nextRoundNumber += 1;
        break;
      }
    }
    nextTurnPhase = nextDeck.length > 0 ? 'NEED_DRAW' : 'PLAY_CARD';
    if (!isMatch || nextDeck.length === 0) {
      nextStreakCount = 0;
    }
  }

  return {
    deck: nextDeck,
    deckCount: nextDeck.length,
    tableCards: nextTableCards,
    players: nextPlayers,
    maxPlayers: state.maxPlayers,
    currentTurnIndex: nextTurnIndex,
    turnPhase: nextTurnPhase,
    streakCount: nextStreakCount,
    roundNumber: nextRoundNumber,
    lastCapturerIndex: nextLastCapturerIndex,
    lastMove: {
      playerId: currentPlayer.id,
      playerName: currentPlayer.name,
      playedCard,
      capturedCards,
      ...(isSteal && stealFromPlayerId
        ? {
            stolenFromPlayerId: stealFromPlayerId,
            stolenFromPlayerName,
            stolenCount,
          }
        : {}),
      ...(isOwnPileCapture ? { capturedOwnPile: true } : {}),
      isSweep,
      pointsEarned,
      timestamp: Date.now(),
    },
    phase: nextPhase,
    winnerIds,
  };
}

export function chooseBotMove(
  state: MatchState,
  botId: string
): { cardId: string; captureCardIds: string[]; stealFromPlayerId?: string } {
  const bot = state.players.find((p) => p.id === botId);
  if (!bot || bot.hand.length === 0) {
    throw new Error('Bot has no cards to play');
  }

  let bestMove: {
    cardId: string;
    captureCardIds: string[];
    stealFromPlayerId?: string;
    score: number;
  } | null = null;

  for (const card of bot.hand) {
    // Check capturing onto bot's own visible newly captured card
    if (bot.captured.length > 0) {
      const ownTop = bot.captured[bot.captured.length - 1];
      if (ownTop.rank === card.rank) {
        const score = calculateCapturePoints([card], false);
        if (!bestMove || score > bestMove.score) {
          bestMove = {
            cardId: card.id,
            captureCardIds: [],
            stealFromPlayerId: botId,
            score,
          };
        }
      }
    }

    // Check stealing matching-rank cards from another player if visible top card matches
    for (const opponent of state.players) {
      if (opponent.id === botId || opponent.captured.length === 0) continue;
      const topCard = opponent.captured[opponent.captured.length - 1];
      if (topCard.rank === card.rank) {
        const matchingCards = opponent.captured.filter((c) => c.rank === topCard.rank);
        const score = calculateCapturePoints([...matchingCards, card], false);
        if (!bestMove || score > bestMove.score) {
          bestMove = {
            cardId: card.id,
            captureCardIds: [],
            stealFromPlayerId: opponent.id,
            score,
          };
        }
      }
    }

    // Check table card matches
    const options = findAllValidCaptures(card, state.tableCards);
    for (const option of options) {
      const wouldSweep =
        state.tableCards.length === option.length &&
        (state.deck.length > 0 || state.players.some((p) => p.hand.length > (p.id === botId ? 1 : 0)));
      const score = calculateCapturePoints([card, ...option], wouldSweep);
      if (!bestMove || score > bestMove.score) {
        bestMove = {
          cardId: card.id,
          captureCardIds: option.map((c) => c.id),
          score,
        };
      }
    }
  }

  if (bestMove) {
    return {
      cardId: bestMove.cardId,
      captureCardIds: bestMove.captureCardIds,
      ...(bestMove.stealFromPlayerId ? { stealFromPlayerId: bestMove.stealFromPlayerId } : {}),
    };
  }

  // Otherwise drop lowest-value card first (prefer 2-9 over 10/J/Q/K, and avoid dropping Aces)
  const dropSorted = [...bot.hand].sort((a, b) => {
    const aPenalty = getCardScore(a.rank) * 100 + a.value;
    const bPenalty = getCardScore(b.rank) * 100 + b.value;
    return aPenalty - bPenalty;
  });

  return { cardId: dropSorted[0].id, captureCardIds: [] };
}

export function sanitizeStateForPlayer(
  state: MatchState,
  viewerPlayerId: string
): SanitizedMatchState {
  return {
    deckCount: state.deck.length,
    tableCards: state.tableCards,
    players: state.players.map((p) => {
      const topCapturedCard =
        p.captured.length > 0 ? p.captured[p.captured.length - 1] : null;
      return {
        ...p,
        hand: p.id === viewerPlayerId ? p.hand : [],
        handCount: p.hand.length,
        // During active play, only expose the newly captured top card (plus total & matching count)
        captured: state.phase === 'FINISHED' ? p.captured : topCapturedCard ? [topCapturedCard] : [],
        capturedCount: p.captured.length,
        topCapturedCard,
        topCapturedMatchCount: topCapturedCard
          ? p.captured.filter((c) => c.rank === topCapturedCard.rank).length
          : 0,
      };
    }),
    maxPlayers: state.maxPlayers,
    currentTurnIndex: state.currentTurnIndex,
    turnPhase: state.turnPhase,
    streakCount: state.streakCount,
    roundNumber: state.roundNumber,
    lastCapturerIndex: state.lastCapturerIndex,
    lastMove: state.lastMove,
    phase: state.phase,
    winnerIds: state.winnerIds,
  };
}
