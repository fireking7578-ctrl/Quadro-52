import type {
  ConnectionMode,
  LobbyPlayerInfo,
  PlayerCount,
  RoomSummary,
  SanitizedMatchState,
} from './types';

export interface RoomSnapshotPayload {
  room: RoomSummary;
  hostId: string;
  viewerId?: string;
  players: LobbyPlayerInfo[];
  matchState: SanitizedMatchState | null;
}

export interface MultiplayerCallbacks {
  onConnected: () => void;
  onDisconnected: () => void;
  onJoined: (data: { roomCode: string; playerId: string }) => void;
  onRoomState: (payload: RoomSnapshotPayload) => void;
  onLeft: () => void;
  onError: (message: string) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private callbacks: MultiplayerCallbacks;
  private pendingQueue: string[] = [];
  private manualClose = false;
  private lastJoinCredentials: { code: string; playerId: string; playerName: string } | null = null;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.manualClose = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const socket = new WebSocket(wsUrl);
    this.ws = socket;

    socket.onopen = () => {
      this.callbacks.onConnected();
      while (this.pendingQueue.length > 0 && socket.readyState === WebSocket.OPEN) {
        const msg = this.pendingQueue.shift()!;
        socket.send(msg);
      }
      if (this.lastJoinCredentials) {
        this.send({
          type: 'room:join',
          code: this.lastJoinCredentials.code,
          playerId: this.lastJoinCredentials.playerId,
          playerName: this.lastJoinCredentials.playerName,
        });
      }
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data as string) as Record<string, unknown>;
        if (data.type === 'room:joined') {
          const roomCode = String(data.roomCode || '');
          const playerId = String(data.playerId || '');
          if (this.lastJoinCredentials) {
            this.lastJoinCredentials.code = roomCode;
            this.lastJoinCredentials.playerId = playerId;
          } else {
            this.lastJoinCredentials = { code: roomCode, playerId, playerName: '' };
          }
          this.callbacks.onJoined({ roomCode, playerId });
        } else if (data.type === 'room:state') {
          this.callbacks.onRoomState(data as unknown as RoomSnapshotPayload);
        } else if (data.type === 'room:left') {
          this.lastJoinCredentials = null;
          this.callbacks.onLeft();
        } else if (data.type === 'error') {
          this.callbacks.onError(String(data.message || 'Server error'));
        }
      } catch {
        // Ignore malformed server frame
      }
    };

    socket.onclose = () => {
      this.callbacks.onDisconnected();
      if (!this.manualClose && this.lastJoinCredentials) {
        setTimeout(() => {
          if (!this.manualClose) this.connect();
        }, 1200);
      }
    };
  }

  public disconnect(): void {
    this.manualClose = true;
    this.lastJoinCredentials = null;
    this.pendingQueue = [];
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  private send(payload: Record<string, unknown>): void {
    const serialized = JSON.stringify(payload);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(serialized);
    } else {
      this.pendingQueue.push(serialized);
      this.connect();
    }
  }

  public createRoom(playerName: string, maxPlayers: PlayerCount, mode: ConnectionMode): void {
    this.lastJoinCredentials = null;
    this.send({ type: 'room:create', playerName, maxPlayers, mode });
  }

  public joinRoom(code: string, playerName: string): void {
    this.lastJoinCredentials = { code: code.toUpperCase().trim(), playerId: '', playerName };
    this.send({ type: 'room:join', code: code.toUpperCase().trim(), playerName });
  }

  public leaveRoom(): void {
    this.lastJoinCredentials = null;
    this.send({ type: 'room:leave' });
  }

  public startGame(fillBots: boolean): void {
    this.send({ type: 'game:start', fillBots });
  }

  public restartGame(): void {
    this.send({ type: 'game:restart' });
  }

  public drawCard(): void {
    this.send({ type: 'game:draw' });
  }

  public playCard(
    cardId: string,
    captureCardIds: string[],
    stealFromPlayerId: string | null = null
  ): void {
    this.send({ type: 'game:play', cardId, captureCardIds, stealFromPlayerId });
  }
}
