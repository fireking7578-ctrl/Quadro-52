import { useCallback, useEffect, useRef, useState } from 'react';
import { GameTable } from './components/GameTable';
import { MultiplayerLobbyModal } from './components/MultiplayerLobbyModal';
import { GameOverModal, PauseModal, RulesModal } from './components/StatusModals';
import { TitleScreen } from './components/TitleScreen';
import { MultiplayerClient, type RoomSnapshotPayload } from './game/multiplayerClient';
import {
  applyDrawCard,
  applyPlayCard,
  chooseBotMove,
  dealInitialMatch,
  sanitizeStateForPlayer,
} from './game/rules';
import { soundEngine } from './game/sound';
import type {
  ConnectionMode,
  LobbyPlayerInfo,
  MatchState,
  PlayerCount,
  RoomSummary,
  SanitizedMatchState,
} from './game/types';

type AppScreenState = 'title' | 'playing' | 'paused' | 'gameover';

const BOT_NAMES = ['Aarav', 'Mira', 'Kabir'];

export default function App() {
  const [screen, setScreen] = useState<AppScreenState>('title');
  const [selectedPlayerCount, setSelectedPlayerCount] = useState<PlayerCount>(4);
  const [isMuted, setIsMuted] = useState(false);
  const [showRules, setShowRules] = useState(false);

  // Solo / Bot match state
  const [soloMatch, setSoloMatch] = useState<MatchState | null>(null);
  const localSoloId = 'local_you';

  // Multiplayer room & match state
  const [lobbyOpen, setLobbyOpen] = useState(false);
  const [lobbyTab, setLobbyTab] = useState<'create' | 'join'>('create');
  const [lobbyMode, setLobbyMode] = useState<ConnectionMode>('wifi_hotspot');
  const [prefillJoinCode, setPrefillJoinCode] = useState('');
  const [activeRoom, setActiveRoom] = useState<RoomSummary | null>(null);
  const [activePlayers, setActivePlayers] = useState<LobbyPlayerInfo[]>([]);
  const [mpPlayerId, setMpPlayerId] = useState<string | null>(null);
  const [mpHostId, setMpHostId] = useState<string | null>(null);
  const [mpMatchState, setMpMatchState] = useState<SanitizedMatchState | null>(null);
  const [wsError, setWsError] = useState<string | null>(null);

  const mpClientRef = useRef<MultiplayerClient | null>(null);
  const soloBotTimerRef = useRef<number | null>(null);

  const isMultiplayer = Boolean(activeRoom && mpMatchState);
  const activeSanitizedState: SanitizedMatchState | null = isMultiplayer
    ? mpMatchState
    : soloMatch
      ? sanitizeStateForPlayer(soloMatch, localSoloId)
      : null;

  const activeLocalPlayerId = isMultiplayer ? (mpPlayerId ?? '') : localSoloId;

  // Sync document.body.dataset.state for predictable game shell state
  useEffect(() => {
    document.body.dataset.state = screen;
  }, [screen]);

  const clearSoloBotTimer = useCallback(() => {
    if (soloBotTimerRef.current !== null) {
      window.clearTimeout(soloBotTimerRef.current);
      soloBotTimerRef.current = null;
    }
  }, []);

  const startSoloMatch = useCallback(
    (count: PlayerCount) => {
      clearSoloBotTimer();
      setActiveRoom(null);
      setMpMatchState(null);
      setLobbyOpen(false);
      const seeds = [
        { id: localSoloId, name: 'You', isBot: false },
        ...Array.from({ length: count - 1 }, (_, i) => ({
          id: `bot_${i + 1}`,
          name: BOT_NAMES[i % BOT_NAMES.length],
          isBot: true,
        })),
      ];
      const fresh = dealInitialMatch(seeds, count);
      setSoloMatch(fresh);
      setScreen('playing');
      soundEngine.playDealTick();
    },
    [clearSoloBotTimer]
  );

  // Check URL parameters (?autostart=1 or ?join=CODE) on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const joinParam = params.get('join');
    const autostartParam = params.get('autostart');

    if (joinParam) {
      setPrefillJoinCode(joinParam.toUpperCase().trim());
      setLobbyTab('join');
      setLobbyOpen(true);
    } else if (autostartParam === '1') {
      startSoloMatch(4);
    }
  }, [startSoloMatch]);

  // Initialize WebSocket multiplayer client lazily
  const ensureMpClient = useCallback((): MultiplayerClient => {
    if (mpClientRef.current) return mpClientRef.current;

    const client = new MultiplayerClient({
      onConnected: () => {
        setWsError(null);
      },
      onDisconnected: () => {},
      onJoined: ({ playerId }) => {
        setMpPlayerId(playerId);
        setWsError(null);
      },
      onRoomState: (payload: RoomSnapshotPayload) => {
        setActiveRoom(payload.room);
        setActivePlayers(payload.players);
        setMpHostId(payload.hostId);
        if (payload.viewerId) {
          setMpPlayerId(payload.viewerId);
        }
        if (payload.matchState) {
          setMpMatchState(payload.matchState);
          setLobbyOpen(false);
          if (payload.matchState.phase === 'FINISHED') {
            setScreen('gameover');
            soundEngine.playVictoryFanfare();
          } else {
            setScreen((prev) => (prev === 'paused' ? 'paused' : 'playing'));
          }
        } else {
          setMpMatchState(null);
        }
      },
      onLeft: () => {
        setActiveRoom(null);
        setActivePlayers([]);
        setMpPlayerId(null);
        setMpHostId(null);
        setMpMatchState(null);
        setScreen('title');
      },
      onError: (msg) => {
        setWsError(msg);
      },
    });
    client.connect();
    mpClientRef.current = client;
    return client;
  }, []);

  // Cleanup WebSocket and timers on unmount
  useEffect(() => {
    return () => {
      clearSoloBotTimer();
      mpClientRef.current?.disconnect();
    };
  }, [clearSoloBotTimer]);

  // Solo Bot Turn Scheduler
  useEffect(() => {
    clearSoloBotTimer();
    if (isMultiplayer || screen !== 'playing' || !soloMatch || soloMatch.phase !== 'PLAYING') {
      return;
    }

    const activeSeat = soloMatch.players[soloMatch.currentTurnIndex];
    if (!activeSeat || !activeSeat.isBot) return;

    soloBotTimerRef.current = window.setTimeout(() => {
      setSoloMatch((prev) => {
        if (!prev || prev.phase !== 'PLAYING') return prev;
        const seat = prev.players[prev.currentTurnIndex];
        if (!seat || !seat.isBot) return prev;
        if (prev.turnPhase === 'NEED_DRAW' && prev.deck.length > 0) {
          soundEngine.playDealTick();
          return applyDrawCard(prev, seat.id);
        }
        const move = chooseBotMove(prev, seat.id);
        const next = applyPlayCard(
          prev,
          seat.id,
          move.cardId,
          move.captureCardIds,
          move.stealFromPlayerId ?? null
        );
        if (next.lastMove?.capturedCards.length || next.lastMove?.stolenFromPlayerId) {
          soundEngine.playCaptureChime(next.lastMove.isSweep);
        } else {
          soundEngine.playCardSnap();
        }
        if (next.phase === 'FINISHED') {
          setScreen('gameover');
          soundEngine.playVictoryFanfare();
        }
        return next;
      });
    }, 520);

    return () => clearSoloBotTimer();
  }, [isMultiplayer, screen, soloMatch, clearSoloBotTimer]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = soundEngine.toggleMute();
    setIsMuted(nextMuted);
  }, []);

  // Keyboard shortcuts across screens
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (inInput) return;

      if (screen === 'title' && !lobbyOpen && !showRules && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        startSoloMatch(selectedPlayerCount);
        return;
      }

      if (e.key === 'm' || e.key === 'M') {
        handleToggleMute();
        return;
      }

      if ((e.key === 'Escape' || e.key === 'p' || e.key === 'P') && !showRules && !lobbyOpen) {
        if (screen === 'playing') {
          setScreen('paused');
        } else if (screen === 'paused') {
          setScreen('playing');
        }
        return;
      }

      if ((e.key === 'r' || e.key === 'R') && !isMultiplayer && (screen === 'playing' || screen === 'gameover')) {
        startSoloMatch(selectedPlayerCount);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [screen, lobbyOpen, showRules, selectedPlayerCount, isMultiplayer, startSoloMatch, handleToggleMute]);

  const handleDrawCard = () => {
    soundEngine.playDealTick();
    if (isMultiplayer) {
      mpClientRef.current?.drawCard();
      return;
    }

    setSoloMatch((prev) => {
      if (!prev || prev.phase !== 'PLAYING') return prev;
      return applyDrawCard(prev, localSoloId);
    });
  };

  const handlePlayCard = (
    cardId: string,
    captureCardIds: string[],
    stealFromPlayerId: string | null = null
  ) => {
    if (isMultiplayer) {
      if (captureCardIds.length > 0 || stealFromPlayerId) {
        soundEngine.playCaptureChime(false);
      } else {
        soundEngine.playCardSnap();
      }
      mpClientRef.current?.playCard(cardId, captureCardIds, stealFromPlayerId);
      return;
    }

    setSoloMatch((prev) => {
      if (!prev || prev.phase !== 'PLAYING') return prev;
      const next = applyPlayCard(prev, localSoloId, cardId, captureCardIds, stealFromPlayerId);
      if (next.lastMove?.capturedCards.length || next.lastMove?.stolenFromPlayerId) {
        soundEngine.playCaptureChime(next.lastMove.isSweep);
      } else {
        soundEngine.playCardSnap();
      }
      if (next.phase === 'FINISHED') {
        setScreen('gameover');
        soundEngine.playVictoryFanfare();
      }
      return next;
    });
  };

  const handleRestartMatch = () => {
    if (isMultiplayer) {
      mpClientRef.current?.restartGame();
    } else {
      startSoloMatch(selectedPlayerCount);
    }
  };

  const handleExitToTitle = () => {
    clearSoloBotTimer();
    if (activeRoom) {
      mpClientRef.current?.leaveRoom();
    }
    setSoloMatch(null);
    setActiveRoom(null);
    setMpMatchState(null);
    setScreen('title');
  };

  const canControlRestart = !isMultiplayer || (mpPlayerId !== null && mpPlayerId === mpHostId);

  return (
    <>
      {screen === 'title' && (
        <TitleScreen
          selectedPlayerCount={selectedPlayerCount}
          onChangePlayerCount={setSelectedPlayerCount}
          onStartQuickMatch={() => startSoloMatch(selectedPlayerCount)}
          onOpenHostModal={(preferredMode) => {
            setLobbyTab('create');
            setLobbyMode(preferredMode);
            setWsError(null);
            setLobbyOpen(true);
          }}
          onOpenJoinModal={() => {
            setLobbyTab('join');
            setWsError(null);
            setLobbyOpen(true);
          }}
          onOpenRules={() => setShowRules(true)}
        />
      )}

      {(screen === 'playing' || screen === 'paused' || screen === 'gameover') && activeSanitizedState && (
        <GameTable
          state={activeSanitizedState}
          localPlayerId={activeLocalPlayerId}
          roomCode={activeRoom?.code ?? null}
          isMuted={isMuted}
          onDrawCard={handleDrawCard}
          onPlayCard={handlePlayCard}
          onToggleMute={handleToggleMute}
          onPause={() => setScreen('paused')}
          onOpenRules={() => setShowRules(true)}
        />
      )}

      {screen === 'paused' && (
        <PauseModal
          canRestart={canControlRestart}
          onResume={() => setScreen('playing')}
          onRestart={handleRestartMatch}
          onExitTitle={handleExitToTitle}
        />
      )}

      {screen === 'gameover' && activeSanitizedState && (
        <GameOverModal
          state={activeSanitizedState}
          localPlayerId={activeLocalPlayerId}
          canRestart={canControlRestart}
          onPlayAgain={handleRestartMatch}
          onExitTitle={handleExitToTitle}
        />
      )}

      {lobbyOpen && (
        <MultiplayerLobbyModal
          initialTab={lobbyTab}
          initialMode={lobbyMode}
          initialCode={prefillJoinCode}
          defaultPlayerCount={selectedPlayerCount}
          activeRoom={activeRoom}
          activePlayers={activePlayers}
          localPlayerId={mpPlayerId}
          hostId={mpHostId}
          wsError={wsError}
          onClearError={() => setWsError(null)}
          onCreateRoom={(name, count, mode) => {
            const client = ensureMpClient();
            client.createRoom(name, count, mode);
          }}
          onJoinRoom={(code, name) => {
            const client = ensureMpClient();
            client.joinRoom(code, name);
          }}
          onLeaveRoom={() => {
            mpClientRef.current?.leaveRoom();
            setLobbyOpen(false);
          }}
          onStartMatch={(fillBots) => {
            mpClientRef.current?.startGame(fillBots);
          }}
          onClose={() => setLobbyOpen(false)}
        />
      )}

      {showRules && <RulesModal onClose={() => setShowRules(false)} />}
    </>
  );
}
