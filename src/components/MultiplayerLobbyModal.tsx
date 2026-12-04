import React, { useEffect, useState } from 'react';
import {
  Wifi,
  Ticket,
  Copy,
  Check,
  RefreshCw,
  Users,
  Bot,
  Play,
  ArrowLeft,
  X,
  Link2,
} from 'lucide-react';
import type {
  ConnectionMode,
  LobbyPlayerInfo,
  NetworkInfo,
  PlayerCount,
  RoomSummary,
} from '../game/types';

type LobbyTab = 'create' | 'join';

interface MultiplayerLobbyModalProps {
  initialTab: LobbyTab;
  initialMode: ConnectionMode;
  initialCode?: string;
  defaultPlayerCount: PlayerCount;
  activeRoom: RoomSummary | null;
  activePlayers: LobbyPlayerInfo[];
  localPlayerId: string | null;
  hostId: string | null;
  wsError: string | null;
  onClearError: () => void;
  onCreateRoom: (playerName: string, maxPlayers: PlayerCount, mode: ConnectionMode) => void;
  onJoinRoom: (code: string, playerName: string) => void;
  onLeaveRoom: () => void;
  onStartMatch: (fillBots: boolean) => void;
  onClose: () => void;
}

export const MultiplayerLobbyModal: React.FC<MultiplayerLobbyModalProps> = ({
  initialTab,
  initialMode,
  initialCode = '',
  defaultPlayerCount,
  activeRoom,
  activePlayers,
  localPlayerId,
  hostId,
  wsError,
  onClearError,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onStartMatch,
  onClose,
}) => {
  const [tab, setTab] = useState<LobbyTab>(initialTab);
  const [mode, setMode] = useState<ConnectionMode>(initialMode);
  const [playerName, setPlayerName] = useState('Player');
  const [maxPlayers, setMaxPlayers] = useState<PlayerCount>(defaultPlayerCount);
  const [joinCode, setJoinCode] = useState(initialCode.toUpperCase());
  const [localError, setLocalError] = useState<string | null>(null);
  const [networkInfo, setNetworkInfo] = useState<NetworkInfo | null>(null);
  const [nearbyRooms, setNearbyRooms] = useState<RoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const fetchNetworkAndRooms = async () => {
    setLoadingRooms(true);
    try {
      const [netRes, roomsRes] = await Promise.all([
        fetch('/api/network-info'),
        fetch('/api/rooms/local'),
      ]);
      if (netRes.ok) {
        const data = (await netRes.json()) as NetworkInfo;
        setNetworkInfo(data);
      }
      if (roomsRes.ok) {
        const data = (await roomsRes.json()) as { rooms: RoomSummary[] };
        setNearbyRooms(data.rooms || []);
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    fetchNetworkAndRooms();
    const timer = window.setInterval(fetchNetworkAndRooms, 4000);
    return () => window.clearInterval(timer);
  }, []);

  const copyText = async (text: string, field: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onClearError();
    const trimmed = playerName.trim();
    if (!trimmed) {
      setLocalError('Please enter your name before creating a table.');
      return;
    }
    setLocalError(null);
    onCreateRoom(trimmed, maxPlayers, mode);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onClearError();
    const trimmedName = playerName.trim();
    const cleanedCode = joinCode.toUpperCase().trim();
    if (!trimmedName) {
      setLocalError('Please enter your name.');
      return;
    }
    if (cleanedCode.length < 4) {
      setLocalError('Enter a valid invitation code (for example: Q7K4M9).');
      return;
    }
    setLocalError(null);
    onJoinRoom(cleanedCode, trimmedName);
  };

  const isHost = Boolean(localPlayerId && hostId && localPlayerId === hostId);
  const errorMessage = localError || wsError;

  const inviteUrl = activeRoom
    ? `${window.location.origin}/?join=${activeRoom.code}`
    : '';
  const lanUrls =
    networkInfo?.hostIps.map((ip) => `http://${ip}:${networkInfo.port}${activeRoom ? `/?join=${activeRoom.code}` : ''}`) ?? [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="multiplayer-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
    >
      <div className="w-full max-w-xl rounded-2xl bg-[#0C2B1B] border border-amber-300/30 p-6 shadow-2xl text-[#FCFBF7] my-auto">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 id="multiplayer-modal-title" className="font-display text-2xl font-bold">
              {activeRoom ? `Table ${activeRoom.code}` : 'Play With Friends'}
            </h2>
            <p className="text-xs text-emerald-100/70 mt-0.5">
              {activeRoom
                ? activeRoom.mode === 'wifi_hotspot'
                  ? 'Wi-Fi / Hotspot LAN Table'
                  : 'Long-Distance Invitation Table'
                : 'Connect over local Wi-Fi / Hotspot or share an invitation code'}
            </p>
          </div>
          <button
            type="button"
            onClick={activeRoom ? onLeaveRoom : onClose}
            aria-label={activeRoom ? 'Leave room and close' : 'Close multiplayer menu'}
            className="p-2 rounded-lg text-emerald-100/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mb-4 rounded-xl bg-red-950/70 border border-red-400/40 px-4 py-2.5 text-sm text-red-100"
          >
            {errorMessage}
          </div>
        )}

        {/* Waiting Room View when inside a room */}
        {activeRoom ? (
          <div className="space-y-5">
            {/* Invitation Code & Share Links */}
            <div className="rounded-xl bg-black/30 border border-amber-300/25 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs text-emerald-200/75 block">Invitation Code</span>
                  <span className="font-mono text-2xl font-bold tracking-[0.2em] text-amber-300">
                    {activeRoom.code}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copyText(activeRoom.code, 'code')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {copiedField === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedField === 'code' ? 'Copied' : 'Copy Code'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(inviteUrl, 'link')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/35 text-amber-200 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {copiedField === 'link' ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Link2 className="w-3.5 h-3.5" />}
                    <span>{copiedField === 'link' ? 'Link Copied' : 'Copy Invite Link'}</span>
                  </button>
                </div>
              </div>

              {activeRoom.mode === 'wifi_hotspot' && (
                <div className="pt-2 border-t border-white/10 text-xs text-emerald-100/80 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-200">
                    <Wifi className="w-3.5 h-3.5" />
                    <span>Same Wi-Fi / Mobile Hotspot Connection</span>
                  </div>
                  <p className="text-emerald-100/70">
                    Friends on your hotspot or Wi-Fi will see this table under <strong>Nearby Wi-Fi / Hotspot</strong>, or can open:
                  </p>
                  {lanUrls.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {lanUrls.slice(0, 2).map((url) => (
                        <button
                          key={url}
                          type="button"
                          onClick={() => copyText(url, url)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-black/40 border border-white/15 font-mono text-[11px] hover:border-amber-300/40 cursor-pointer"
                        >
                          <span>{url}</span>
                          {copiedField === url ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3 opacity-75" />}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="font-mono text-[11px] text-emerald-200/80 break-all">{inviteUrl}</p>
                  )}
                </div>
              )}
            </div>

            {/* Seated Players */}
            <div>
              <div className="flex items-center justify-between text-xs text-emerald-100/75 mb-2">
                <span>
                  Seated Players (<span className="tabular-nums">{activePlayers.length}/{activeRoom.maxPlayers}</span>)
                </span>
                <span>4 cards dealt each</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {Array.from({ length: activeRoom.maxPlayers }).map((_, idx) => {
                  const player = activePlayers[idx];
                  if (!player) {
                    return (
                      <div
                        key={`empty_${idx}`}
                        className="rounded-xl border border-dashed border-white/15 bg-black/15 px-3.5 py-3 text-xs text-emerald-100/50 flex items-center justify-between"
                      >
                        <span>Seat {idx + 1} · Waiting for friend...</span>
                      </div>
                    );
                  }
                  return (
                    <div
                      key={player.id}
                      className="rounded-xl border border-emerald-400/30 bg-emerald-950/60 px-3.5 py-3 flex items-center justify-between"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">
                          {player.name} {player.id === localPlayerId ? '(You)' : ''}
                        </div>
                        <div className="text-[11px] text-emerald-200/75">
                          {player.isHost ? 'Table Host' : player.isBot ? 'Bot Player' : 'Connected'}
                        </div>
                      </div>
                      <span className="font-mono text-xs text-emerald-300">Ready</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Host Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={onLeaveRoom}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-medium cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Leave Table</span>
              </button>

              {isHost ? (
                <div className="flex flex-wrap items-center gap-2.5">
                  {activePlayers.length < activeRoom.maxPlayers && (
                    <button
                      type="button"
                      onClick={() => onStartMatch(true)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors cursor-pointer"
                    >
                      <Bot className="w-4 h-4" />
                      <span>Fill With Bots &amp; Deal</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={activePlayers.length < 2}
                    onClick={() => onStartMatch(false)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 disabled:cursor-not-allowed text-[#1B1406] text-sm font-bold transition-colors cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Deal Cards ({activePlayers.length}P)</span>
                  </button>
                </div>
              ) : (
                <span className="text-sm text-amber-200/90 font-medium">
                  Waiting for host to deal cards...
                </span>
              )}
            </div>
          </div>
        ) : (
          /* Create or Join Tab View */
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/35 border border-white/10" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'create'}
                onClick={() => {
                  setTab('create');
                  setLocalError(null);
                }}
                className={`py-2 px-3 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                  tab === 'create' ? 'bg-amber-400 text-[#1B1406]' : 'text-emerald-100/80 hover:text-white'
                }`}
              >
                Host a Table
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'join'}
                onClick={() => {
                  setTab('join');
                  setLocalError(null);
                }}
                className={`py-2 px-3 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                  tab === 'join' ? 'bg-amber-400 text-[#1B1406]' : 'text-emerald-100/80 hover:text-white'
                }`}
              >
                Join Friend’s Table
              </button>
            </div>

            {/* Shared Player Name Input */}
            <div>
              <label htmlFor="mp-player-name" className="block text-xs font-medium text-emerald-100/80 mb-1.5">
                Your Name
              </label>
              <input
                id="mp-player-name"
                type="text"
                maxLength={18}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Enter your name"
                className="w-full rounded-xl bg-black/35 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-amber-300"
              />
            </div>

            {tab === 'create' ? (
              <form onSubmit={handleCreateSubmit} className="space-y-4">
                <div>
                  <span className="block text-xs font-medium text-emerald-100/80 mb-1.5">
                    Connection Mode
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setMode('wifi_hotspot')}
                      aria-pressed={mode === 'wifi_hotspot'}
                      className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        mode === 'wifi_hotspot'
                          ? 'bg-emerald-900/70 border-amber-300/70 text-white'
                          : 'bg-black/25 border-white/10 text-emerald-100/80 hover:bg-black/35'
                      }`}
                    >
                      <Wifi className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-sm font-semibold">Wi-Fi / Hotspot</div>
                        <div className="text-xs text-emerald-100/70 mt-0.5">
                          Auto-visible to friends on the same Wi-Fi or phone hotspot
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('invite_code')}
                      aria-pressed={mode === 'invite_code'}
                      className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        mode === 'invite_code'
                          ? 'bg-emerald-900/70 border-amber-300/70 text-white'
                          : 'bg-black/25 border-white/10 text-emerald-100/80 hover:bg-black/35'
                      }`}
                    >
                      <Ticket className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-sm font-semibold">Invitation Code</div>
                        <div className="text-xs text-emerald-100/70 mt-0.5">
                          Private 6-character code &amp; link for long-distance friends
                        </div>
                      </div>
                    </button>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-emerald-100/80 mb-1.5">
                    Number of Players
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {([2, 3, 4] as PlayerCount[]).map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setMaxPlayers(count)}
                        aria-pressed={maxPlayers === count}
                        className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                          maxPlayers === count
                            ? 'bg-amber-400 text-[#1B1406] border-amber-300'
                            : 'bg-black/25 border-white/10 text-emerald-100/80 hover:bg-black/40'
                        }`}
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span className="tabular-nums">{count} Players</span>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1B1406] font-bold text-sm transition-colors cursor-pointer"
                >
                  Create Table &amp; Get Code
                </button>
              </form>
            ) : (
              <div className="space-y-5">
                <form onSubmit={handleJoinSubmit} className="space-y-3">
                  <label htmlFor="mp-join-code" className="block text-xs font-medium text-emerald-100/80">
                    Enter Long-Distance Invitation Code
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="mp-join-code"
                      type="text"
                      maxLength={8}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="e.g. Q7K4M9"
                      className="flex-1 rounded-xl bg-black/35 border border-white/15 px-3.5 py-2.5 font-mono text-base tracking-widest uppercase text-amber-200 placeholder:text-white/30 focus:outline-none focus:border-amber-300"
                    />
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1B1406] font-bold text-sm whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Join by Code
                    </button>
                  </div>
                </form>

                {/* Nearby Wi-Fi / Hotspot Tables */}
                <div className="pt-3 border-t border-white/10">
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                      <Wifi className="w-4 h-4" />
                      <span>Nearby Wi-Fi / Hotspot Tables</span>
                    </div>
                    <button
                      type="button"
                      onClick={fetchNetworkAndRooms}
                      aria-label="Refresh nearby Wi-Fi tables"
                      className="inline-flex items-center gap-1 text-xs text-emerald-100/75 hover:text-white cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                      <span>Refresh</span>
                    </button>
                  </div>

                  {nearbyRooms.length === 0 ? (
                    <div className="rounded-xl bg-black/25 border border-white/10 px-4 py-4 text-xs text-emerald-100/65 text-center">
                      No open Wi-Fi / Hotspot tables found right now. Ask a friend to host one or enter their Invitation Code above.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-44 overflow-y-auto">
                      {nearbyRooms.map((room) => (
                        <div
                          key={room.code}
                          className="flex items-center justify-between rounded-xl bg-black/30 border border-white/15 px-3.5 py-2.5"
                        >
                          <div>
                            <div className="text-sm font-semibold">
                              {room.hostName}’s Table
                            </div>
                            <div className="text-xs text-emerald-100/70 tabular-nums">
                              Code {room.code} · {room.playerCount}/{room.maxPlayers} players
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const trimmed = playerName.trim() || 'Player';
                              onJoinRoom(room.code, trimmed);
                            }}
                            className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Join
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
