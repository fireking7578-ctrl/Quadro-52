import crypto from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  applyDrawCard,
  applyPlayCard,
  chooseBotMove,
  dealInitialMatch,
  sanitizeStateForPlayer,
  type PlayerSeed,
} from './src/game/rules.ts';
import type {
  ConnectionMode,
  LobbyPlayerInfo,
  MatchState,
  PlayerCount,
  RoomSummary,
} from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BOT_NAMES = ['Aarav', 'Mira', 'Kabir', 'Zoya'];

interface RoomMember {
  id: string;
  name: string;
  isBot: boolean;
  connected: boolean;
  socket: WebSocket | null;
}

interface RoomRecord {
  code: string;
  mode: ConnectionMode;
  maxPlayers: PlayerCount;
  hostId: string;
  members: RoomMember[];
  matchState: MatchState | null;
  botTimer: NodeJS.Timeout | null;
  createdAt: number;
  updatedAt: number;
}

const rooms = new Map<string, RoomRecord>();
const socketMeta = new WeakMap<WebSocket, { roomCode: string; playerId: string }>();

function sanitizePlayerName(raw: unknown, fallback = 'Player'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 18);
  return cleaned.length > 0 ? cleaned : fallback;
}

function parsePlayerCount(raw: unknown): PlayerCount {
  if (raw === 2 || raw === 3 || raw === 4) return raw;
  return 2;
}

function parseConnectionMode(raw: unknown): ConnectionMode {
  return raw === 'wifi_hotspot' ? 'wifi_hotspot' : 'invite_code';
}

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function getLocalHostIps(): string[] {
  const interfaces = os.networkInterfaces();
  const ips: string[] = [];
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal && !entry.address.startsWith('169.254.')) {
        ips.push(entry.address);
      }
    }
  }
  return Array.from(new Set(ips));
}

function toRoomSummary(room: RoomRecord): RoomSummary {
  const host = room.members.find((m) => m.id === room.hostId) ?? room.members[0];
  return {
    code: room.code,
    hostName: host?.name ?? 'Host',
    mode: room.mode,
    maxPlayers: room.maxPlayers,
    playerCount: room.members.length,
    phase: room.matchState ? room.matchState.phase : 'WAITING',
    createdAt: room.createdAt,
  };
}

function toLobbyPlayers(room: RoomRecord): LobbyPlayerInfo[] {
  return room.members.map((m) => ({
    id: m.id,
    name: m.name,
    isBot: m.isBot,
    connected: m.connected,
    isHost: m.id === room.hostId,
  }));
}

function sendJson(socket: WebSocket | null, payload: unknown): void {
  if (!socket || socket.readyState !== WebSocket.OPEN) return;
  socket.send(JSON.stringify(payload));
}

function broadcastRoomState(room: RoomRecord): void {
  room.updatedAt = Date.now();
  const summary = toRoomSummary(room);
  const lobbyPlayers = toLobbyPlayers(room);

  for (const member of room.members) {
    if (!member.socket) continue;
    sendJson(member.socket, {
      type: 'room:state',
      room: summary,
      hostId: room.hostId,
      viewerId: member.id,
      players: lobbyPlayers,
      matchState: room.matchState ? sanitizeStateForPlayer(room.matchState, member.id) : null,
    });
  }
}

function clearBotTimer(room: RoomRecord): void {
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = null;
  }
}

function scheduleBotTurnIfNeeded(room: RoomRecord): void {
  clearBotTimer(room);
  if (!room.matchState || room.matchState.phase !== 'PLAYING') return;

  const activeSeat = room.matchState.players[room.matchState.currentTurnIndex];
  if (!activeSeat || !activeSeat.isBot) return;

  room.botTimer = setTimeout(() => {
    room.botTimer = null;
    if (!room.matchState || room.matchState.phase !== 'PLAYING') return;
    const seat = room.matchState.players[room.matchState.currentTurnIndex];
    if (!seat || !seat.isBot) return;

    try {
      if (room.matchState.turnPhase === 'NEED_DRAW' && room.matchState.deck.length > 0) {
        room.matchState = applyDrawCard(room.matchState, seat.id);
      } else {
        const move = chooseBotMove(room.matchState, seat.id);
        room.matchState = applyPlayCard(
          room.matchState,
          seat.id,
          move.cardId,
          move.captureCardIds,
          move.stealFromPlayerId ?? null
        );
      }
      broadcastRoomState(room);
      scheduleBotTurnIfNeeded(room);
    } catch {
      // Ignore transient state changes
    }
  }, 550);
}

function removeOrDisconnectMember(socket: WebSocket): void {
  const meta = socketMeta.get(socket);
  if (!meta) return;
  socketMeta.delete(socket);

  const room = rooms.get(meta.roomCode);
  if (!room) return;

  const member = room.members.find((m) => m.id === meta.playerId);
  if (!member || member.socket !== socket) return;

  member.socket = null;
  member.connected = false;

  // If still in lobby waiting, remove member cleanly
  if (!room.matchState || room.matchState.phase === 'WAITING') {
    room.members = room.members.filter((m) => m.id !== meta.playerId);
    if (room.members.filter((m) => !m.isBot).length === 0) {
      clearBotTimer(room);
      rooms.delete(room.code);
      return;
    }
    if (room.hostId === meta.playerId) {
      const nextHost = room.members.find((m) => !m.isBot);
      if (nextHost) room.hostId = nextHost.id;
    }
  } else {
    // Update connection flag on live match seat
    const seat = room.matchState.players.find((p) => p.id === meta.playerId);
    if (seat) seat.connected = false;
  }

  broadcastRoomState(room);
}

function startMatchInRoom(room: RoomRecord, fillBots: boolean): void {
  if (fillBots) {
    let botIdx = 0;
    while (room.members.length < room.maxPlayers) {
      const baseName = BOT_NAMES[botIdx % BOT_NAMES.length];
      botIdx++;
      room.members.push({
        id: `bot_${crypto.randomUUID().slice(0, 8)}`,
        name: `${baseName} (Bot)`,
        isBot: true,
        connected: true,
        socket: null,
      });
    }
  }

  if (room.members.length < 2) {
    throw new Error('At least 2 players are required to deal cards');
  }

  const effectiveMax = (room.members.length as PlayerCount);
  room.maxPlayers = effectiveMax;

  const seeds: PlayerSeed[] = room.members.map((m) => ({
    id: m.id,
    name: m.name,
    isBot: m.isBot,
    connected: m.connected,
  }));

  room.matchState = dealInitialMatch(seeds, effectiveMax);
  broadcastRoomState(room);
  scheduleBotTurnIfNeeded(room);
}

// Cleanup stale rooms periodically
setInterval(() => {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  for (const [code, room] of rooms.entries()) {
    const anyConnected = room.members.some((m) => !m.isBot && m.connected);
    if (!anyConnected && room.updatedAt < cutoff) {
      clearBotTimer(room);
      rooms.delete(code);
    }
  }
}, 60_000);

async function bootstrap() {
  const app = express();
  app.use(express.json());

  app.get('/api/network-info', (_req, res) => {
    res.json({
      port: PORT,
      hostIps: getLocalHostIps(),
      appUrl: process.env.APP_URL || null,
    });
  });

  app.get('/api/rooms/local', (_req, res) => {
    const localRooms = Array.from(rooms.values())
      .filter((r) => r.mode === 'wifi_hotspot' && (!r.matchState || r.matchState.phase === 'WAITING'))
      .filter((r) => r.members.length < r.maxPlayers)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(toRoomSummary);
    res.json({ rooms: localRooms });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = String(req.params.code || '').toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ exists: false, joinable: false, error: 'Invitation code not found' });
      return;
    }
    const joinable =
      (!room.matchState || room.matchState.phase === 'WAITING') &&
      room.members.length < room.maxPlayers;
    res.json({
      exists: true,
      joinable,
      room: toRoomSummary(room),
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (socket) => {
    socket.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        sendJson(socket, { type: 'error', message: 'Invalid message format' });
        return;
      }

      const type = typeof msg.type === 'string' ? msg.type : '';

      try {
        if (type === 'room:create') {
          removeOrDisconnectMember(socket);
          const code = generateRoomCode();
          const playerId = crypto.randomUUID();
          const playerName = sanitizePlayerName(msg.playerName, 'Host');
          const maxPlayers = parsePlayerCount(msg.maxPlayers);
          const mode = parseConnectionMode(msg.mode);

          const room: RoomRecord = {
            code,
            mode,
            maxPlayers,
            hostId: playerId,
            members: [
              {
                id: playerId,
                name: playerName,
                isBot: false,
                connected: true,
                socket,
              },
            ],
            matchState: null,
            botTimer: null,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };
          rooms.set(code, room);
          socketMeta.set(socket, { roomCode: code, playerId });
          sendJson(socket, { type: 'room:joined', roomCode: code, playerId });
          broadcastRoomState(room);
          return;
        }

        if (type === 'room:join') {
          const code = typeof msg.code === 'string' ? msg.code.toUpperCase().trim() : '';
          const room = rooms.get(code);
          if (!room) {
            sendJson(socket, { type: 'error', message: 'Room code not found. Check the code and try again.' });
            return;
          }

          const requestedPlayerId = typeof msg.playerId === 'string' ? msg.playerId : '';
          const existingMember = requestedPlayerId
            ? room.members.find((m) => m.id === requestedPlayerId && !m.isBot)
            : undefined;

          if (existingMember) {
            removeOrDisconnectMember(socket);
            existingMember.socket = socket;
            existingMember.connected = true;
            if (room.matchState) {
              const seat = room.matchState.players.find((p) => p.id === existingMember.id);
              if (seat) seat.connected = true;
            }
            socketMeta.set(socket, { roomCode: code, playerId: existingMember.id });
            sendJson(socket, { type: 'room:joined', roomCode: code, playerId: existingMember.id });
            broadcastRoomState(room);
            return;
          }

          if (room.matchState && room.matchState.phase !== 'WAITING') {
            sendJson(socket, { type: 'error', message: 'This table has already started dealing.' });
            return;
          }

          if (room.members.length >= room.maxPlayers) {
            sendJson(socket, { type: 'error', message: 'This table is already full.' });
            return;
          }

          removeOrDisconnectMember(socket);
          const playerId = crypto.randomUUID();
          const playerName = sanitizePlayerName(msg.playerName, `Player ${room.members.length + 1}`);
          room.members.push({
            id: playerId,
            name: playerName,
            isBot: false,
            connected: true,
            socket,
          });
          socketMeta.set(socket, { roomCode: code, playerId });
          sendJson(socket, { type: 'room:joined', roomCode: code, playerId });
          broadcastRoomState(room);
          return;
        }

        const meta = socketMeta.get(socket);
        if (!meta) {
          sendJson(socket, { type: 'error', message: 'Join or create a table first.' });
          return;
        }
        const room = rooms.get(meta.roomCode);
        if (!room) {
          sendJson(socket, { type: 'error', message: 'Room no longer exists.' });
          return;
        }

        if (type === 'room:leave') {
          removeOrDisconnectMember(socket);
          sendJson(socket, { type: 'room:left' });
          return;
        }

        if (type === 'game:start') {
          if (room.hostId !== meta.playerId) {
            sendJson(socket, { type: 'error', message: 'Only the host can start the deal.' });
            return;
          }
          startMatchInRoom(room, Boolean(msg.fillBots));
          return;
        }

        if (type === 'game:restart') {
          if (room.hostId !== meta.playerId) {
            sendJson(socket, { type: 'error', message: 'Only the host can start a new deal.' });
            return;
          }
          startMatchInRoom(room, false);
          return;
        }

        if (type === 'game:draw') {
          if (!room.matchState || room.matchState.phase !== 'PLAYING') {
            sendJson(socket, { type: 'error', message: 'Match is not active.' });
            return;
          }
          room.matchState = applyDrawCard(room.matchState, meta.playerId);
          broadcastRoomState(room);
          scheduleBotTurnIfNeeded(room);
          return;
        }

        if (type === 'game:play') {
          if (!room.matchState || room.matchState.phase !== 'PLAYING') {
            sendJson(socket, { type: 'error', message: 'Match is not active.' });
            return;
          }
          const cardId = typeof msg.cardId === 'string' ? msg.cardId : '';
          const captureCardIds = Array.isArray(msg.captureCardIds)
            ? msg.captureCardIds.filter((id): id is string => typeof id === 'string')
            : [];
          const stealFromPlayerId =
            typeof msg.stealFromPlayerId === 'string' && msg.stealFromPlayerId.trim().length > 0
              ? msg.stealFromPlayerId.trim()
              : null;

          room.matchState = applyPlayCard(
            room.matchState,
            meta.playerId,
            cardId,
            captureCardIds,
            stealFromPlayerId
          );
          broadcastRoomState(room);
          scheduleBotTurnIfNeeded(room);
          return;
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to process action';
        sendJson(socket, { type: 'error', message });
      }
    });

    socket.on('close', () => {
      removeOrDisconnectMember(socket);
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Quadro 52 server listening on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
