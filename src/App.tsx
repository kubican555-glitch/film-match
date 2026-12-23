import { useCallback, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { useRoom } from './hooks/useRoom';
import { useTheme } from './hooks/useTheme';
import { HomeView } from './components/HomeView';
import { LobbyView } from './components/LobbyView';
import { SwipeDeck } from './components/SwipeDeck';
import { MatchesView } from './components/MatchesView';
import { Toast } from './components/Toast';

type ViewKey = 'home' | 'lobby' | 'swipe' | 'matches';

const VIEW_ORDER: Record<ViewKey, number> = {
  home: 0,
  lobby: 1,
  swipe: 2,
  matches: 3,
};

const screenVariants = {
  initial: (dir: number) => ({
    opacity: 0,
    x: dir >= 0 ? 48 : -48,
  }),
  animate: {
    opacity: 1,
    x: 0,
    transition: { type: 'spring' as const, stiffness: 380, damping: 34, mass: 0.85 },
  },
  exit: (dir: number) => ({
    opacity: 0,
    x: dir >= 0 ? -36 : 36,
    transition: { duration: 0.16, ease: [0.4, 0, 1, 1] as const },
  }),
};

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const {
    meta,
    room,
    loading,
    error,
    latestMatch,
    dismissMatchToast,
    createRoom,
    joinRoom,
    swipe,
    undo,
    continueSwiping,
    pickRandom,
    leaveRoom,
  } = useRoom();

  const [viewingMatchesManually, setViewingMatchesManually] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2400);
  }, []);

  const providersMeta = meta?.providers || [];

  const handleContinue = async () => {
    setViewingMatchesManually(false);
    if (room?.status === 'completed') {
      await continueSwiping();
    }
  };

  const viewKey: ViewKey = !room
    ? 'home'
    : room.status === 'waiting'
      ? 'lobby'
      : room.status === 'completed' || viewingMatchesManually
        ? 'matches'
        : 'swipe';

  const prevViewRef = useRef<ViewKey>(viewKey);
  const directionRef = useRef<number>(1);
  if (prevViewRef.current !== viewKey) {
    directionRef.current = VIEW_ORDER[viewKey] >= VIEW_ORDER[prevViewRef.current] ? 1 : -1;
    prevViewRef.current = viewKey;
  }
  const direction = directionRef.current;

  return (
    <MotionConfig reducedMotion="user">
    <main className="app-shell">
      <AnimatePresence mode="wait" custom={direction} initial={false}>
        <motion.div
          key={viewKey}
          custom={direction}
          variants={screenVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          style={{ display: 'flex', flexDirection: 'column', flex: 1 }}
        >
          {viewKey === 'home' && (
            <HomeView
              meta={meta}
              loading={loading}
              error={error}
              theme={theme}
              onToggleTheme={toggleTheme}
              onCreate={createRoom}
              onJoin={(code) => joinRoom(code)}
              onNotify={showToast}
            />
          )}

          {viewKey === 'lobby' && room && (
            <LobbyView room={room} onLeave={leaveRoom} onNotify={showToast} />
          )}

          {viewKey === 'swipe' && room && (
            <SwipeDeck
              room={room}
              providersMeta={providersMeta}
              latestMatch={latestMatch}
              onDismissMatch={dismissMatchToast}
              onSwipe={swipe}
              onUndo={undo}
              onOpenMatches={() => setViewingMatchesManually(true)}
              onLeave={leaveRoom}
            />
          )}

          {viewKey === 'matches' && room && (
            <MatchesView
              room={room}
              providersMeta={providersMeta}
              onContinue={handleContinue}
              onPickRandom={pickRandom}
              onNotify={showToast}
              onLeave={() => {
                setViewingMatchesManually(false);
                leaveRoom();
              }}
            />
          )}
        </motion.div>
      </AnimatePresence>

      <Toast message={toastMessage} />
    </main>
    </MotionConfig>
  );
}
