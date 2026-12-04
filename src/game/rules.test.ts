import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDrawCard,
  applyPlayCard,
  calculateCapturePoints,
  chooseBotMove,
  createDeck,
  dealInitialMatch,
  findAllValidCaptures,
  getCardScore,
  isValidCaptureSelection,
  sanitizeStateForPlayer,
} from './rules';

test('createDeck produces 52 cards with 26 red (hearts/diamonds) and 26 black (clubs/spades)', () => {
  const deck = createDeck();
  assert.equal(deck.length, 52);

  const uniqueIds = new Set(deck.map((c) => c.id));
  assert.equal(uniqueIds.size, 52);

  const red = deck.filter((c) => c.color === 'red');
  const black = deck.filter((c) => c.color === 'black');
  assert.equal(red.length, 26);
  assert.equal(black.length, 26);

  assert.equal(red.every((c) => c.suit === 'hearts' || c.suit === 'diamonds'), true);
  assert.equal(black.every((c) => c.suit === 'clubs' || c.suit === 'spades'), true);
});

test('dealInitialMatch gives 4 cards per player, 4 face-up table cards, and starts in NEED_DRAW', () => {
  for (const count of [2, 3, 4] as const) {
    const seeds = Array.from({ length: count }, (_, i) => ({
      id: `p${i + 1}`,
      name: `Player ${i + 1}`,
      isBot: i > 0,
    }));
    const state = dealInitialMatch(seeds, count, () => 0.42);
    assert.equal(state.players.length, count);
    assert.equal(state.tableCards.length, 4);
    assert.equal(state.turnPhase, 'NEED_DRAW');
    for (const player of state.players) {
      assert.equal(player.hand.length, 4);
      assert.equal(player.handCount, 4);
    }
    assert.equal(state.deck.length, 52 - count * 4 - 4);
    assert.equal(state.deckCount, state.deck.length);
  }
});

test('draw -> match keeps turn and returns to NEED_DRAW with 4 cards remaining; drop ends turn with 4 cards remaining', () => {
  const deck = createDeck();
  const byId = new Map(deck.map((c) => [c.id, c]));

  let state = dealInitialMatch(
    [
      { id: 'p1', name: 'Asha', isBot: false },
      { id: 'p2', name: 'Rohan', isBot: false },
    ],
    2
  );

  // Set deterministic table + hands + deck
  state.tableCards = [byId.get('5_hearts')!, byId.get('K_spades')!, byId.get('2_clubs')!, byId.get('9_diamonds')!];
  state.players[0].hand = [byId.get('5_clubs')!, byId.get('8_hearts')!, byId.get('3_spades')!, byId.get('4_diamonds')!];
  state.players[0].handCount = 4;
  state.deck = [byId.get('Q_hearts')!, byId.get('6_spades')!, ...state.deck.slice(2)];
  state.deckCount = state.deck.length;

  // Player 1 must pick a card from the draw pile first (4 -> 5 cards)
  assert.throws(() => applyPlayCard(state, 'p1', '5_clubs', ['5_hearts']), /draw pile/i);
  state = applyDrawCard(state, 'p1');
  assert.equal(state.turnPhase, 'PLAY_CARD');
  assert.equal(state.players[0].hand.length, 5);

  // Match 5_clubs with 5_hearts -> 4 cards remain, SAME player stays on turn in NEED_DRAW!
  state = applyPlayCard(state, 'p1', '5_clubs', ['5_hearts']);
  assert.equal(state.players[0].hand.length, 4);
  assert.equal(state.currentTurnIndex, 0);
  assert.equal(state.turnPhase, 'NEED_DRAW');
  assert.equal(state.streakCount, 1);

  // Pick another card from draw pile (4 -> 5 cards)
  state = applyDrawCard(state, 'p1');
  assert.equal(state.players[0].hand.length, 5);

  // Drop non-matching Q_hearts -> 4 cards remain in hand, turn passes to Player 2!
  state = applyPlayCard(state, 'p1', 'Q_hearts', []);
  assert.equal(state.players[0].hand.length, 4);
  assert.equal(state.currentTurnIndex, 1);
  assert.equal(state.turnPhase, 'NEED_DRAW');
  assert.equal(state.streakCount, 0);
});

test('isValidCaptureSelection allows only single exact-rank matches and rejects sums or two-card pickups', () => {
  const deck = createDeck();
  const byId = new Map(deck.map((c) => [c.id, c]));

  const seven = byId.get('7_hearts')!;
  const sevenDiamond = byId.get('7_diamonds')!;
  const three = byId.get('3_spades')!;
  const four = byId.get('4_diamonds')!;
  const sevenClub = byId.get('7_clubs')!;
  const king = byId.get('K_spades')!;
  const kingHeart = byId.get('K_hearts')!;
  const six = byId.get('6_spades')!;

  assert.equal(isValidCaptureSelection(seven, [sevenClub]), true);
  assert.equal(isValidCaptureSelection(seven, [three, four]), false);
  assert.equal(isValidCaptureSelection(seven, [sevenClub, sevenDiamond]), false);
  assert.equal(isValidCaptureSelection(seven, [sevenClub, three, four]), false);

  assert.equal(isValidCaptureSelection(king, [kingHeart]), true);
  assert.equal(isValidCaptureSelection(king, [sevenClub, six]), false);
});

test('full 2-player, 3-player, and 4-player games run cleanly to FINISHED with last drawer holding 1 card left at end', () => {
  for (const count of [2, 3, 4] as const) {
    const seeds = Array.from({ length: count }, (_, i) => ({
      id: `p${i + 1}`,
      name: `Bot ${i + 1}`,
      isBot: true,
    }));
    let state = dealInitialMatch(seeds, count, () => 0.17);

    let lastDrawerId: string | null = null;
    let lastPlayerBeforeFinish: string | null = null;
    let lastHandCountBeforeFinish = 0;

    let steps = 0;
    while (state.phase === 'PLAYING' && steps < 250) {
      const active = state.players[state.currentTurnIndex];
      if (state.turnPhase === 'NEED_DRAW' && state.deck.length > 0) {
        if (state.deck.length === 1) {
          lastDrawerId = active.id;
        }
        state = applyDrawCard(state, active.id);
      } else {
        const totalCardsInHands = state.players.reduce((sum, p) => sum + p.hand.length, 0);
        if (state.deck.length === 0 && totalCardsInHands === 1) {
          lastPlayerBeforeFinish = active.id;
          lastHandCountBeforeFinish = active.hand.length;
        }
        const move = chooseBotMove(state, active.id);
        state = applyPlayCard(
          state,
          active.id,
          move.cardId,
          move.captureCardIds,
          move.stealFromPlayerId ?? null
        );
      }
      steps++;
    }

    assert.equal(state.phase, 'FINISHED');
    assert.equal(state.deck.length, 0);
    assert.equal(state.tableCards.length, 0);
    assert.notEqual(lastDrawerId, null);
    assert.equal(lastPlayerBeforeFinish, lastDrawerId);
    assert.equal(lastHandCountBeforeFinish, 1);

    const totalCaptured = state.players.reduce((sum, p) => sum + p.captured.length, 0);
    assert.equal(totalCaptured, 52);
    assert.equal(state.winnerIds.length >= 1, true);
  }
});

test('sanitizeStateForPlayer hides deck and opponent hand cards', () => {
  const state = dealInitialMatch(
    [
      { id: 'p1', name: 'You', isBot: false },
      { id: 'p2', name: 'Friend', isBot: false },
    ],
    2
  );

  const view = sanitizeStateForPlayer(state, 'p1');
  assert.equal((view as unknown as { deck?: unknown }).deck, undefined);
  assert.equal(view.deckCount, 40);
  assert.equal(view.turnPhase, 'NEED_DRAW');
  assert.equal(view.players[0].hand.length, 4);
  assert.equal(view.players[1].hand.length, 0);
  assert.equal(view.players[1].handCount, 4);
});

test('findAllValidCaptures returns only single matching-rank cards and ignores sum combinations', () => {
  const deck = createDeck();
  const byId = new Map(deck.map((c) => [c.id, c]));
  const options = findAllValidCaptures(byId.get('8_spades')!, [
    byId.get('3_hearts')!,
    byId.get('5_clubs')!,
    byId.get('8_hearts')!,
    byId.get('8_diamonds')!,
    byId.get('K_diamonds')!,
  ]);
  assert.equal(options.length, 2);
  assert.deepEqual(
    options.map((o) => o.map((c) => c.id)),
    [['8_hearts'], ['8_diamonds']]
  );
});

test('when draw pile empties on a player, turn passes after their match/drop and last drawer holds 1 card left at end', () => {
  const deck = createDeck();
  const byId = new Map(deck.map((c) => [c.id, c]));

  let state = dealInitialMatch(
    [
      { id: 'p1', name: 'P1', isBot: false },
      { id: 'p2', name: 'P2', isBot: false },
    ],
    2
  );

  // Set 1 card remaining in draw pile, both players holding 4 cards
  state.deck = [byId.get('A_spades')!];
  state.deckCount = 1;
  state.tableCards = [byId.get('A_hearts')!, byId.get('2_clubs')!, byId.get('3_diamonds')!, byId.get('4_spades')!];
  state.players[0].hand = [byId.get('5_hearts')!, byId.get('6_clubs')!, byId.get('7_diamonds')!, byId.get('8_spades')!];
  state.players[0].handCount = 4;
  state.players[1].hand = [byId.get('9_hearts')!, byId.get('10_clubs')!, byId.get('J_diamonds')!, byId.get('Q_spades')!];
  state.players[1].handCount = 4;

  // P1 picks the last card from the draw pile (deck -> 0, P1 hand -> 5)
  state = applyDrawCard(state, 'p1');
  assert.equal(state.deck.length, 0);
  assert.equal(state.players[0].hand.length, 5);

  // Even if P1 matches (A_spades on A_hearts), draw pile is empty so turn passes to P2!
  state = applyPlayCard(state, 'p1', 'A_spades', ['A_hearts']);
  assert.equal(state.players[0].hand.length, 4);
  assert.equal(state.currentTurnIndex, 1);
  assert.equal(state.turnPhase, 'PLAY_CARD');

  // Alternate 1 play each until P2 reaches 0 cards
  for (let round = 0; round < 3; round++) {
    state = applyPlayCard(state, 'p2', state.players[1].hand[0].id, []);
    assert.equal(state.currentTurnIndex, 0);
    state = applyPlayCard(state, 'p1', state.players[0].hand[0].id, []);
    assert.equal(state.currentTurnIndex, 1);
  }

  // P2 plays their final card (1 -> 0); P1 (who picked the last draw pile card) now has 1 card left!
  state = applyPlayCard(state, 'p2', state.players[1].hand[0].id, []);
  assert.equal(state.phase, 'PLAYING');
  assert.equal(state.players[1].hand.length, 0);
  assert.equal(state.players[0].hand.length, 1);
  assert.equal(state.currentTurnIndex, 0);

  // P1 plays their final 1 card -> match finishes cleanly
  state = applyPlayCard(state, 'p1', state.players[0].hand[0].id, []);
  assert.equal(state.phase, 'FINISHED');
});

test('capturing shows only newest topCapturedCard in active play and matching another player top card picks up only matching-rank cards', () => {
  const deck = createDeck();
  const byId = new Map(deck.map((c) => [c.id, c]));

  let state = dealInitialMatch(
    [
      { id: 'p1', name: 'P1', isBot: false },
      { id: 'p2', name: 'P2', isBot: false },
    ],
    2
  );

  state.tableCards = [
    byId.get('5_hearts')!,
    byId.get('9_clubs')!,
    byId.get('K_diamonds')!,
    byId.get('2_spades')!,
  ];
  state.players[0].hand = [
    byId.get('5_spades')!,
    byId.get('9_diamonds')!,
    byId.get('3_clubs')!,
    byId.get('4_hearts')!,
  ];
  state.players[0].handCount = 4;
  state.players[1].hand = [
    byId.get('9_hearts')!,
    byId.get('J_clubs')!,
    byId.get('Q_diamonds')!,
    byId.get('8_spades')!,
  ];
  state.players[1].handCount = 4;
  state.deck = [
    byId.get('6_clubs')!,
    byId.get('7_hearts')!,
    byId.get('10_spades')!,
    byId.get('A_diamonds')!,
  ];
  state.deckCount = 4;

  // P1 draws 6_clubs, captures 5_hearts with 5_spades -> topCapturedCard is 5_spades
  state = applyDrawCard(state, 'p1');
  state = applyPlayCard(state, 'p1', '5_spades', ['5_hearts']);
  assert.equal(state.players[0].captured.length, 2);
  assert.equal(state.players[0].topCapturedCard?.id, '5_spades');

  // P1 draws 7_hearts, captures 9_clubs with 9_diamonds -> topCapturedCard updates to 9_diamonds (4 cards total, 2 matching top rank 9)
  state = applyDrawCard(state, 'p1');
  state = applyPlayCard(state, 'p1', '9_diamonds', ['9_clubs']);
  assert.equal(state.players[0].captured.length, 4);
  assert.equal(state.players[0].topCapturedCard?.id, '9_diamonds');
  assert.equal(state.players[0].topCapturedMatchCount, 2);
  assert.equal(state.players[0].score, 20);

  // Sanitized view during PLAYING exposes only the newest 1 captured card (plus capturedCount = 4, topCapturedMatchCount = 2)
  const sanitized = sanitizeStateForPlayer(state, 'p2');
  assert.equal(sanitized.players[0].captured.length, 1);
  assert.equal(sanitized.players[0].captured[0].id, '9_diamonds');
  assert.equal(sanitized.players[0].capturedCount, 4);
  assert.equal(sanitized.players[0].topCapturedMatchCount, 2);

  // P1 draws 10_spades and drops 3_clubs -> turn passes to P2
  state = applyDrawCard(state, 'p1');
  state = applyPlayCard(state, 'p1', '3_clubs', []);
  assert.equal(state.currentTurnIndex, 1);

  // P2 draws A_diamonds and picks up ONLY P1's matching 9 cards (9_clubs, 9_diamonds) using 9_hearts!
  state = applyDrawCard(state, 'p2');
  assert.throws(() => applyPlayCard(state, 'p2', '8_spades', [], 'p1'), /does not match/i);
  assert.throws(() => applyPlayCard(state, 'p2', '9_hearts', [], 'p2'), /no captured cards yet/i);

  state = applyPlayCard(state, 'p2', '9_hearts', [], 'p1');
  // P1 keeps the two 5s! New visible top card for P1 becomes 5_spades (2 × 5 = 10 pts).
  assert.equal(state.players[0].captured.length, 2);
  assert.equal(state.players[0].capturedCount, 2);
  assert.equal(state.players[0].topCapturedCard?.id, '5_spades');
  assert.equal(state.players[0].topCapturedMatchCount, 2);
  assert.equal(state.players[0].score, 10);

  // P2 gains only the two 9s + 9_hearts = 3 cards (3 × 5 = 15 pts)
  assert.equal(state.players[1].captured.length, 3);
  assert.equal(state.players[1].capturedCount, 3);
  assert.equal(state.players[1].topCapturedCard?.id, '9_hearts');
  assert.equal(state.players[1].topCapturedMatchCount, 3);
  assert.equal(state.players[1].score, 15);
  assert.equal(state.lastMove?.stolenFromPlayerId, 'p1');
  assert.equal(state.lastMove?.stolenCount, 2);

  assert.equal(state.deck.length, 0);
  assert.equal(state.currentTurnIndex, 0);
});

test('playing a hand card that matches your own newest captured card captures onto it and keeps your streak', () => {
  const deck = createDeck();
  const byId = new Map(deck.map((c) => [c.id, c]));

  let state = dealInitialMatch(
    [
      { id: 'p1', name: 'P1', isBot: false },
      { id: 'p2', name: 'P2', isBot: true },
    ],
    2
  );

  state.tableCards = [
    byId.get('5_hearts')!,
    byId.get('K_diamonds')!,
    byId.get('2_spades')!,
    byId.get('8_clubs')!,
  ];
  state.players[0].hand = [
    byId.get('5_spades')!,
    byId.get('5_clubs')!,
    byId.get('3_hearts')!,
    byId.get('4_diamonds')!,
  ];
  state.players[0].handCount = 4;
  state.players[1].hand = [
    byId.get('9_hearts')!,
    byId.get('10_clubs')!,
    byId.get('J_diamonds')!,
    byId.get('Q_spades')!,
  ];
  state.players[1].handCount = 4;
  state.deck = [
    byId.get('6_clubs')!,
    byId.get('7_hearts')!,
    byId.get('A_spades')!,
  ];
  state.deckCount = 3;

  // P1 draws 6_clubs and captures 5_hearts with 5_spades -> topCapturedCard is 5_spades (2 cards)
  state = applyDrawCard(state, 'p1');
  state = applyPlayCard(state, 'p1', '5_spades', ['5_hearts']);
  assert.equal(state.players[0].captured.length, 2);
  assert.equal(state.players[0].topCapturedCard?.id, '5_spades');
  assert.equal(state.players[0].topCapturedMatchCount, 2);

  // P1 draws 7_hearts, and plays 5_clubs onto their own newly captured 5_spades!
  state = applyDrawCard(state, 'p1');
  assert.throws(
    () => applyPlayCard(state, 'p1', '3_hearts', [], 'p1'),
    /does not match your visible captured card/i
  );

  const botChoice = chooseBotMove({ ...state, players: state.players.map((p) => ({ ...p })) }, 'p1');
  assert.equal(botChoice.cardId, '5_clubs');
  assert.equal(botChoice.stealFromPlayerId, 'p1');

  state = applyPlayCard(state, 'p1', '5_clubs', [], 'p1');
  assert.equal(state.players[0].captured.length, 3);
  assert.equal(state.players[0].capturedCount, 3);
  assert.equal(state.players[0].topCapturedCard?.id, '5_clubs');
  assert.equal(state.players[0].topCapturedMatchCount, 3);
  assert.equal(state.players[0].score, 15);
  assert.equal(state.players[0].hand.length, 4);
  assert.equal(state.lastMove?.capturedOwnPile, true);
  assert.equal(state.lastMove?.stolenFromPlayerId, undefined);
  assert.equal(state.currentTurnIndex, 0);
  assert.equal(state.turnPhase, 'NEED_DRAW');
  assert.equal(state.streakCount, 2);
});

test('rank scoring assigns A=20 (4 cards=80), K/Q/J/10=10, and 2-9=5 (4 cards=20)', () => {
  const deck = createDeck();
  assert.equal(getCardScore('A'), 20);
  for (const rank of ['K', 'Q', 'J', '10'] as const) {
    assert.equal(getCardScore(rank), 10);
  }
  for (const rank of ['2', '3', '4', '5', '6', '7', '8', '9'] as const) {
    assert.equal(getCardScore(rank), 5);
  }

  const aces = deck.filter((c) => c.rank === 'A');
  assert.equal(calculateCapturePoints(aces, false), 80);

  const sevens = deck.filter((c) => c.rank === '7');
  assert.equal(calculateCapturePoints(sevens, false), 20);

  const kings = deck.filter((c) => c.rank === 'K');
  assert.equal(calculateCapturePoints(kings, false), 40);

  // Full 52-card deck: 4×20 (80) + 16×10 (160) + 32×5 (160) = 400
  assert.equal(calculateCapturePoints(deck, false), 400);
  assert.equal(calculateCapturePoints(deck, true), 405);
});
