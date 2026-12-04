export type Suit = 'hearts' | 'diamonds' | 'clubs' | 'spades';
export type CardColor = 'red' | 'black';
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

export interface Card {
  id: string;
  rank: Rank;
  suit: Suit;
  color: CardColor;
  value: number;
}

export interface PlayerSeat {
  id: string;
  name: string;
  isBot: boolean;
  connected: boolean;
  hand: Card[];
  handCount: number;
  captured: Card[];
  capturedCount: number;
  topCapturedCard: Card | null;
  topCapturedMatchCount?: number;
  score: number;
  sweeps: number;
}

export interface LastMoveSummary {
  playerId: string;
  playerName: string;
  playedCard: Card;
  capturedCards: Card[];
  stolenFromPlayerId?: string;
  stolenFromPlayerName?: string;
  stolenCount?: number;
  capturedOwnPile?: boolean;
  isSweep: boolean;
  pointsEarned: number;
  timestamp: number;
}

export type GamePhase = 'WAITING' | 'PLAYING' | 'FINISHED';
export type TurnPhase = 'NEED_DRAW' | 'PLAY_CARD';
export type PlayerCount = 2 | 3 | 4;
export type ConnectionMode = 'wifi_hotspot' | 'invite_code';

export interface MatchState {
  deck: Card[];
  deckCount: number;
  tableCards: Card[];
  players: PlayerSeat[];
  maxPlayers: PlayerCount;
  currentTurnIndex: number;
  turnPhase: TurnPhase;
  streakCount: number;
  roundNumber: number;
  lastCapturerIndex: number | null;
  lastMove: LastMoveSummary | null;
  phase: GamePhase;
  winnerIds: string[];
}

export interface SanitizedMatchState extends Omit<MatchState, 'deck'> {
  deckCount: number;
}

export interface RoomSummary {
  code: string;
  hostName: string;
  mode: ConnectionMode;
  maxPlayers: PlayerCount;
  playerCount: number;
  phase: GamePhase;
  createdAt: number;
}

export interface LobbyPlayerInfo {
  id: string;
  name: string;
  isBot: boolean;
  connected: boolean;
  isHost: boolean;
}

export interface NetworkInfo {
  port: number;
  hostIps: string[];
  appUrl: string | null;
}
