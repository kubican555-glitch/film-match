import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
  type MotionValue,
} from 'framer-motion';
import {
  IconArrowLeft,
  IconChevronDown,
  IconClose,
  IconEye,
  IconHeart,
  IconInfo,
  IconRotateCcw,
  IconStar,
} from './Icons';
import type { MovieItem, ProviderMeta, RoomState } from '../types';
import { prefetchExternalRatings, useExternalRatings } from '../hooks/useExternalRatings';
import { loadWatchedKeys, markWatched, watchedKey } from '../utils/watched';
import { MovieDetailModal } from './MovieDetailModal';
import { MatchOverlay } from './MatchOverlay';
import { ConfirmDialog } from './ConfirmDialog';

interface Props {
  room: RoomState;
  providersMeta: ProviderMeta[];
  latestMatch: MovieItem | null;
  onDismissMatch: () => void;
  onSwipe: (movieId: number, dir: 'like' | 'pass') => void;
  onUndo: () => void;
  onOpenMatches: () => void;
  onLeave: () => void;
}

interface CardProps {
  movie: MovieItem;
  providersMeta: ProviderMeta[];
  depth: number; // 0 = top, 1 = second, 2 = third
  dragX: MotionValue<number>;
  dragProgress: MotionValue<number>;
  undoFromDir: 'like' | 'pass' | null;
  onSwipe: (dir: 'like' | 'pass') => void;
  onOpenDetail: () => void;
}

const preloadedPosters = new Set<string>();

function preloadPosters(movies: MovieItem[]) {
  for (const m of movies) {
    if (m.poster && !preloadedPosters.has(m.poster)) {
      preloadedPosters.add(m.poster);
      const img = new Image();
      img.src = m.poster;
    }
  }
}

function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // ignore on unsupported browsers
  }
}

const cardExitVariants = {
  exit: (dir: 'like' | 'pass' | null) => ({
    x: dir === 'like' ? 520 : dir === 'pass' ? -520 : 0,
    y: dir ? 55 : 0,
    rotate: dir === 'like' ? 24 : dir === 'pass' ? -24 : 0,
    opacity: 0,
    transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] as const },
  }),
};

function SwipeCard({
  movie,
  providersMeta,
  depth,
  dragX: parentDragX,
  dragProgress,
  undoFromDir,
  onSwipe,
  onOpenDetail,
}: CardProps) {
  const isTop = depth === 0;
  const isDraggingRef = useRef(false);
  const lastTapRef = useRef<number>(0);
  const singleTapTimerRef = useRef<number | null>(null);
  const [showHeartBurst, setShowHeartBurst] = useState(false);
  const [posterLoaded, setPosterLoaded] = useState(() => preloadedPosters.has(movie.poster));
  const cardX = useMotionValue(0);
  const cardY = useMotionValue(0);

  // Clean up any pending single-tap timer on unmount
  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current) window.clearTimeout(singleTapTimerRef.current);
    };
  }, []);

  // Sync this card's x movement into the deck's shared dragX while it is the top card
  useEffect(() => {
    if (!isTop) return;
    const unsubscribe = cardX.on('change', (latest) => {
      parentDragX.set(latest);
    });
    return () => {
      unsubscribe();
    };
  }, [isTop, cardX, parentDragX]);

  // Top card reactive transforms
  const rotate = useTransform(cardX, [-260, 0, 260], [-18, 0, 18]);
  const likeOpacity = useTransform(cardX, [24, 115], [0, 1]);
  const passOpacity = useTransform(cardX, [-115, -24], [1, 0]);
  const upHintOpacity = useTransform(cardY, [-85, -18], [1, 0]);
  const likeTint = useTransform(cardX, [0, 160], [0, 0.24]);
  const passTint = useTransform(cardX, [-160, 0], [0.24, 0]);

  // Background cards anchor at the bottom edge (50% 100%) so y = 14 / 28 cleanly peeks out below
  const baseScale = depth === 1 ? 0.94 : 0.88;
  const targetScale = depth === 1 ? 1 : 0.94;
  const baseY = depth === 1 ? 14 : 28;
  const targetY = depth === 1 ? 0 : 14;
  const baseDim = depth === 1 ? 0.36 : 0.58;
  const targetDim = depth === 1 ? 0 : 0.36;

  const behindScale = useTransform(dragProgress, [0, 1], [baseScale, targetScale]);
  const behindY = useTransform(dragProgress, [0, 1], [baseY, targetY]);
  const behindDim = useTransform(dragProgress, [0, 1], [baseDim, targetDim]);

  const ratings = useExternalRatings(depth <= 1 ? movie : null);
  const providerBadges = providersMeta.filter((p) => movie.providers.includes(p.id));

  // If this card just came back via Undo, swoop it back in from the side
  const initialAnim =
    isTop && undoFromDir
      ? {
          x: undoFromDir === 'like' ? 380 : -380,
          y: 35,
          rotate: undoFromDir === 'like' ? 18 : -18,
          scale: 0.94,
          opacity: 0.6,
        }
      : false;

  const handleCardTap = () => {
    if (!isTop || isDraggingRef.current) return;
    const now = Date.now();
    if (now - lastTapRef.current < 260) {
      // Double tap -> Like with heart burst!
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = 0;
      setShowHeartBurst(true);
      vibrate([12, 24, 18]);
      window.setTimeout(() => {
        onSwipe('like');
      }, 240);
    } else {
      lastTapRef.current = now;
      singleTapTimerRef.current = window.setTimeout(() => {
        singleTapTimerRef.current = null;
        onOpenDetail();
      }, 240);
    }
  };

  const metaParts: string[] = [];
  if (movie.genres.length > 0) metaParts.push(movie.genres.slice(0, 2).join(', '));
  if (movie.year > 0) metaParts.push(String(movie.year));

  return (
    <motion.div
      variants={cardExitVariants}
      className="shimmer-bg"
      style={{
        position: 'absolute',
        inset: 0,
        borderRadius: 24,
        overflow: 'hidden',
        boxShadow: isTop
          ? '0 22px 48px rgba(0, 0, 0, 0.72), inset 0 0 0 0.5px rgba(255, 255, 255, 0.1)'
          : '0 14px 30px rgba(0, 0, 0, 0.65), inset 0 0 0 0.5px rgba(255, 255, 255, 0.16)',
        transformOrigin: isTop ? '50% 80%' : '50% 100%',
        x: isTop ? cardX : 0,
        y: isTop ? cardY : behindY,
        rotate: isTop ? rotate : 0,
        scale: isTop ? 1 : behindScale,
        zIndex: 10 - depth,
        cursor: isTop ? 'grab' : 'default',
        touchAction: 'none',
        willChange: 'transform',
        pointerEvents: isTop ? 'auto' : 'none',
      }}
      initial={initialAnim}
      animate={isTop ? { x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 } : undefined}
      exit="exit"
      transition={{ type: 'spring', stiffness: 360, damping: 30, mass: 0.85 }}
      drag={isTop ? true : false}
      dragDirectionLock
      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
      dragElastic={{ left: 0.95, right: 0.95, top: 0.55, bottom: 0.12 }}
      dragTransition={{ bounceStiffness: 420, bounceDamping: 30 }}
      whileDrag={{ cursor: 'grabbing' }}
      onDragStart={() => {
        isDraggingRef.current = true;
        if (singleTapTimerRef.current) {
          window.clearTimeout(singleTapTimerRef.current);
          singleTapTimerRef.current = null;
        }
      }}
      onDragEnd={(_, info) => {
        setTimeout(() => {
          isDraggingRef.current = false;
        }, 70);
        // Swipe up -> open movie detail sheet
        if (
          (info.offset.y < -75 || info.velocity.y < -460) &&
          Math.abs(info.offset.x) < 90
        ) {
          vibrate(8);
          onOpenDetail();
          return;
        }
        if (info.offset.x > 95 || info.velocity.x > 460) {
          onSwipe('like');
        } else if (info.offset.x < -95 || info.velocity.x < -460) {
          onSwipe('pass');
        }
      }}
      onClick={handleCardTap}
    >
      <img
        src={movie.poster}
        alt={movie.originalTitle || movie.title}
        draggable={false}
        onLoad={() => {
          preloadedPosters.add(movie.poster);
          setPosterLoaded(true);
        }}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: 'block',
          opacity: posterLoaded ? 1 : 0,
          transition: 'opacity 0.3s ease-out',
        }}
      />

      {/* Base readability gradient */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(to top, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.52) 34%, rgba(0,0,0,0.0) 64%, rgba(0,0,0,0.22) 100%)',
          pointerEvents: 'none',
        }}
      />

      {/* Physical depth dimming on background cards */}
      {!isTop && (
        <motion.div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'var(--overlay-dark)',
            opacity: behindDim,
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Subtle Tinder green/red color tint & stamps while dragging */}
      {isTop && (
        <>
          <motion.div
            style={{
              opacity: likeTint,
              position: 'absolute',
              inset: 0,
              background: 'linear-gradient(135deg, rgba(48,209,88,0.85) 0%, transparent 55%)',
              pointerEvents: 'none',
            }}
          />
          <motion.div
            style={{
              opacity: passTint,
              position: 'absolute',
              inset: 0,
              background: 'linear-gradient(225deg, rgba(255,69,58,0.85) 0%, transparent 55%)',
              pointerEvents: 'none',
            }}
          />

          {/* CHCI / NE stamps */}
          <motion.div
            style={{
              opacity: likeOpacity,
              position: 'absolute',
              top: 26,
              left: 20,
              padding: '5px 13px',
              borderRadius: 10,
              border: '2.5px solid var(--card-like)',
              color: 'var(--card-like)',
              fontWeight: 800,
              fontSize: '1.2rem',
              letterSpacing: '0.04em',
              transform: 'rotate(-12deg)',
              background: 'rgba(0,0,0,0.4)',
              backdropFilter: 'blur(6px)',
              pointerEvents: 'none',
            }}
          >
            CHCI
          </motion.div>
          <motion.div
            style={{
              opacity: passOpacity,
              position: 'absolute',
              top: 26,
              right: 20,
              padding: '5px 13px',
              borderRadius: 10,
              border: '2.5px solid var(--card-pass)',
              color: 'var(--card-pass)',
              fontWeight: 800,
              fontSize: '1.2rem',
              letterSpacing: '0.04em',
              transform: 'rotate(12deg)',
              background: 'rgba(0,0,0,0.4)',
              backdropFilter: 'blur(6px)',
              pointerEvents: 'none',
            }}
          >
            NE
          </motion.div>

          {/* Swipe-up detail indicator */}
          <motion.div
            style={{
              opacity: upHintOpacity,
              position: 'absolute',
              top: 22,
              left: '50%',
              x: '-50%',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '5px 12px',
              borderRadius: 999,
              background: 'rgba(18, 18, 20, 0.78)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              color: 'var(--card-ink)',
              fontWeight: 600,
              fontSize: '0.78rem',
              letterSpacing: '0.04em',
              pointerEvents: 'none',
            }}
          >
            <IconChevronDown size={14} style={{ transform: 'rotate(180deg)' }} /> Detail
          </motion.div>
        </>
      )}

      {/* Double-tap heart burst */}
      <AnimatePresence>
        {showHeartBurst && (
          <motion.div
            initial={{ opacity: 0, scale: 0.35 }}
            animate={{ opacity: [0, 1, 1, 0], scale: [0.35, 1.25, 1.05, 1.4] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              pointerEvents: 'none',
              zIndex: 5,
            }}
          >
            <div
              style={{
                width: 96,
                height: 96,
                borderRadius: '50%',
                background: 'rgba(0, 0, 0, 0.42)',
                backdropFilter: 'blur(8px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--accent)',
                boxShadow: '0 12px 32px rgba(232, 59, 92, 0.45)',
              }}
            >
              <IconHeart size={48} filled />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Single unified sleek rating pill (top right) */}
      {isTop && (
        <div
          style={{
            position: 'absolute',
            top: 14,
            right: 14,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '6px 11px',
            borderRadius: 999,
            background: 'rgba(18, 18, 20, 0.72)',
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)',
            fontSize: '0.78rem',
            fontWeight: 600,
            color: 'var(--card-ink)',
            pointerEvents: 'none',
          }}
        >
          {ratings?.imdbRating && (
            <>
              <span>
                <span style={{ color: 'var(--card-gold)', fontWeight: 700 }}>IMDb</span> {ratings.imdbRating}
              </span>
              <span style={{ opacity: 0.3 }}>·</span>
            </>
          )}
          {ratings?.rottenTomatoes && (
            <>
              <span>
                <span style={{ color: 'var(--card-pass)', fontWeight: 700 }}>RT</span> {ratings.rottenTomatoes}
              </span>
              <span style={{ opacity: 0.3 }}>·</span>
            </>
          )}
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <IconStar size={13} color="var(--card-gold)" filled /> {movie.rating.toFixed(1)}
          </span>
        </div>
      )}

      {/* Bottom movie info */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          padding: '20px 20px 22px',
          pointerEvents: 'none',
        }}
      >
        {providerBadges.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
            {providerBadges.slice(0, 4).map((p) => (
              <span
                key={p.id}
                className="provider-pill"
                style={{
                  background: 'rgba(255,255,255,0.16)',
                  backdropFilter: 'blur(8px)',
                  WebkitBackdropFilter: 'blur(8px)',
                }}
              >
                {p.short}
              </span>
            ))}
          </div>
        )}

        <h2
          style={{
            fontSize: '1.6rem',
            fontWeight: 700,
            lineHeight: 1.12,
            letterSpacing: '-0.025em',
            color: 'var(--card-ink)',
          }}
        >
          {movie.originalTitle || movie.title}
        </h2>

        {movie.title && movie.originalTitle && movie.title !== movie.originalTitle && (
          <div style={{ fontSize: '0.9rem', color: 'rgba(255,255,255,0.74)', fontWeight: 500, marginTop: 2 }}>
            {movie.title}
          </div>
        )}

        {metaParts.length > 0 && (
          <div style={{ fontSize: '0.8rem', color: 'rgba(235,235,245,0.62)', fontWeight: 500, marginTop: 5 }}>
            {metaParts.join(' · ')}
          </div>
        )}

        <p
          style={{
            fontSize: '0.85rem',
            color: 'rgba(235,235,245,0.78)',
            marginTop: 8,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
            lineHeight: 1.44,
          }}
        >
          {movie.overview}
        </p>
      </div>
    </motion.div>
  );
}

export function SwipeDeck({
  room,
  providersMeta,
  latestMatch,
  onDismissMatch,
  onSwipe,
  onUndo,
  onOpenMatches,
  onLeave,
}: Props) {
  const [detailMovie, setDetailMovie] = useState<MovieItem | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [exitDirection, setExitDirection] = useState<'like' | 'pass' | null>(null);
  const [undoFromDir, setUndoFromDir] = useState<'like' | 'pass' | null>(null);
  const lastDirStack = useRef<Array<'like' | 'pass'>>([]);

  // Shared drag MotionValue driving background cards & reactive bottom buttons
  const dragX = useMotionValue(0);
  const dragProgress = useTransform(dragX, [-170, 0, 170], [1, 0, 1]);
  const likeBtnScale = useTransform(dragX, [0, 140], [1, 1.18]);
  const passBtnScale = useTransform(dragX, [-140, 0], [1.18, 1]);

  const visibleMovies = room.remainingMovies.slice(0, 3);
  const topMovie = visibleMovies[0] || null;

  // Reset shared dragX whenever the top card changes
  useEffect(() => {
    dragX.set(0);
  }, [topMovie?.id, dragX]);

  // Preload posters + prefetch IMDb & Rotten Tomatoes ratings for the next 5 cards
  useEffect(() => {
    if (room.remainingMovies.length > 0) {
      const upcoming = room.remainingMovies.slice(0, 5);
      preloadPosters(upcoming);
      prefetchExternalRatings(upcoming.slice(0, 4));
    }
  }, [room.remainingMovies]);

  // Haptic celebration when a match arrives
  useEffect(() => {
    if (latestMatch) vibrate([25, 40, 25]);
  }, [latestMatch]);

  const triggerSwipe = useCallback(
    (movieId: number, dir: 'like' | 'pass') => {
      vibrate(dir === 'like' ? 14 : 8);
      setUndoFromDir(null);
      lastDirStack.current.push(dir);
      setExitDirection(dir);
      onSwipe(movieId, dir);
    },
    [onSwipe]
  );

  const [watchedKeys, setWatchedKeys] = useState<Set<string>>(() => loadWatchedKeys());

  const handleUndo = useCallback(() => {
    vibrate(10);
    const prevDir = lastDirStack.current.pop() || 'pass';
    setUndoFromDir(prevDir);
    onUndo();
  }, [onUndo]);

  const handleMarkWatched = useCallback(
    (movie: MovieItem) => {
      vibrate(12);
      const next = markWatched(movie.mediaType, movie.id);
      setWatchedKeys(next);
      triggerSwipe(movie.id, 'pass');
    },
    [triggerSwipe]
  );

  // If user didn't opt into showing watched movies, skip them in the visual deck
  const includeWatched = Boolean(room.filters?.includeWatched);
  const deckMovies = includeWatched
    ? visibleMovies
    : room.remainingMovies.filter((m) => !watchedKeys.has(watchedKey(m.mediaType, m.id))).slice(0, 3);
  const activeTopMovie = deckMovies[0] || null;

  // Keyboard shortcuts (Left = pass, Right = like, Up = detail, Z = undo)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (detailMovie || latestMatch || confirmLeave || !topMovie) return;
      if (e.key === 'ArrowRight') triggerSwipe(topMovie.id, 'like');
      if (e.key === 'ArrowLeft') triggerSwipe(topMovie.id, 'pass');
      if (e.key === 'ArrowUp') setDetailMovie(topMovie);
      if ((e.key === 'z' || e.key === 'Z') && room.canUndo) handleUndo();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [detailMovie, latestMatch, confirmLeave, topMovie, triggerSwipe, handleUndo, room.canUndo]);

  const partnerDiff =
    !room.solo && room.partnerJoined
      ? (room.partnerSwipedCount || 0) - (room.swipedCount || 0)
      : null;

  const progressRatio =
    room.endMode === 'deck'
      ? Math.min(1, (room.swipedCount || 0) / Math.max(1, room.deckSize))
      : Math.min(1, room.matches.length / Math.max(1, room.targetMatches));

  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', flex: 1, gap: 10 }}>
      {/* Ambient blurred poster glow behind the deck (Apple Music / Now Playing style) */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: -60,
          zIndex: 0,
          pointerEvents: 'none',
          overflow: 'hidden',
        }}
      >
        <AnimatePresence mode="sync">
          {topMovie?.poster && (
            <motion.img
              key={topMovie.id}
              src={topMovie.poster}
              alt=""
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.24 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.65, ease: 'easeInOut' }}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                filter: 'blur(72px) saturate(1.4)',
                transform: 'scale(1.15)',
              }}
            />
          )}
        </AnimatePresence>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'radial-gradient(circle at 50% 42%, transparent 0%, var(--bg) 78%)',
          }}
        />
      </div>

      {/* Top Bar with 44px touch targets */}
      <div style={{ position: 'relative', zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          <motion.button
            whileTap={{ scale: 0.92 }}
            onClick={() => setConfirmLeave(true)}
            aria-label="Opustit místnost"
            className="icon-btn"
          >
            <IconArrowLeft size={20} />
          </motion.button>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '1rem', fontWeight: 700, letterSpacing: '-0.01em', lineHeight: 1.2 }}>
              {room.solo ? 'Sólo' : room.code}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.8125rem', color: 'var(--text-muted)', marginTop: 2 }}>
              {room.solo ? (
                <span>{room.filters.mediaType === 'tv' ? 'Seriály' : 'Filmy'}</span>
              ) : (
                <>
                  <span
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      background: room.partnerOnline ? 'var(--like)' : 'var(--gold)',
                      flexShrink: 0,
                    }}
                  />
                  <span>{room.partnerOnline ? 'Partner online' : 'Připojen'}</span>
                  {partnerDiff !== null && (
                    <motion.span
                      key={partnerDiff}
                      initial={{ opacity: 0, scale: 0.85 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="tabular"
                      style={{
                        color:
                          partnerDiff === 0
                            ? 'var(--like)'
                            : partnerDiff > 0
                              ? 'var(--text)'
                              : 'var(--text-muted)',
                        fontWeight: 600,
                      }}
                    >
                      · {partnerDiff === 0 ? 'Stejný film' : partnerDiff > 0 ? `+${partnerDiff}` : `${partnerDiff}`}
                    </motion.span>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          {room.endMode === 'deck' && (
            <div
              className="tabular"
              style={{
                minHeight: 44,
                padding: '0 12px',
                borderRadius: 999,
                background: 'var(--surface-2)',
                display: 'inline-flex',
                alignItems: 'center',
                fontSize: '0.8125rem',
                fontWeight: 600,
                color: 'var(--text-muted)',
              }}
            >
              {Math.min((room.swipedCount || 0) + 1, room.deckSize)} / {room.deckSize}
            </div>
          )}
          <motion.button
            whileTap={{ scale: 0.94 }}
            key={room.matches.length}
            animate={room.matches.length > 0 ? { scale: [1, 1.08, 1] } : {}}
            transition={{ duration: 0.28 }}
            onClick={onOpenMatches}
            className="tabular"
            style={{
              minHeight: 44,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '0 16px',
              borderRadius: 999,
              background: room.matches.length > 0 ? 'var(--accent)' : 'var(--surface-2)',
              color: room.matches.length > 0 ? 'var(--on-accent)' : 'var(--text)',
              fontWeight: 600,
              fontSize: '0.875rem',
            }}
          >
            <IconHeart size={16} filled={room.matches.length > 0} />
            {room.endMode === 'deck'
              ? room.matches.length
              : `${room.matches.length} / ${room.targetMatches}`}
          </motion.button>
        </div>
      </div>

      {/* Thin progress bar */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          height: 3,
          width: '100%',
          borderRadius: 999,
          background: 'var(--separator)',
          overflow: 'hidden',
          marginBottom: 4,
        }}
      >
        <motion.div
          initial={false}
          animate={{ width: `${Math.round(progressRatio * 100)}%` }}
          transition={{ type: 'spring', stiffness: 280, damping: 32 }}
          style={{
            height: '100%',
            borderRadius: 999,
            background: room.endMode === 'deck' ? 'var(--text)' : 'var(--accent)',
          }}
        />
      </div>

      {/* 3-card Tinder Deck */}
      <div style={{ position: 'relative', zIndex: 2, flex: 1, minHeight: 420, marginBottom: 32 }}>
        {activeTopMovie ? (
          <AnimatePresence custom={exitDirection}>
            {[...deckMovies].reverse().map((movie) => {
              const depth = deckMovies.findIndex((m) => m.id === movie.id);
              return (
                <SwipeCard
                  key={movie.id}
                  movie={movie}
                  providersMeta={providersMeta}
                  depth={depth}
                  dragX={dragX}
                  dragProgress={dragProgress}
                  undoFromDir={depth === 0 ? undoFromDir : null}
                  onSwipe={(dir) => triggerSwipe(movie.id, dir)}
                  onOpenDetail={() => setDetailMovie(movie)}
                />
              );
            })}
          </AnimatePresence>
        ) : (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="glass-panel"
            style={{
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              padding: 24,
              gap: 16,
            }}
          >
            <h3 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Došly filmy v balíčku</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9375rem', lineHeight: 1.5, maxWidth: 280 }}>
              Prošli jste všechny tituly pro zadané filtry. Podívej se na dosavadní matche nebo zkus širší výběr.
            </p>
            <button className="btn-primary" onClick={onOpenMatches}>
              Zobrazit matche ({room.matches.length})
            </button>
          </motion.div>
        )}
      </div>

      {/* Bottom Controls reactive to dragX */}
      <div style={{ position: 'relative', zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, padding: '4px 0' }}>
        <motion.button
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.88 }}
          className="action-circle small"
          disabled={!room.canUndo}
          onClick={handleUndo}
          aria-label="Zpět"
          title="Vrátit tah"
        >
          <IconRotateCcw size={20} />
        </motion.button>

        <motion.button
          style={{ scale: activeTopMovie ? passBtnScale : 1 }}
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.88 }}
          className="action-circle pass"
          disabled={!activeTopMovie}
          onClick={() => activeTopMovie && triggerSwipe(activeTopMovie.id, 'pass')}
          aria-label="Ne"
        >
          <IconClose size={28} strokeWidth={2.2} />
        </motion.button>

        <motion.button
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.88 }}
          className="action-circle small"
          disabled={!activeTopMovie}
          onClick={() => activeTopMovie && handleMarkWatched(activeTopMovie)}
          aria-label="Už jsem viděl"
          title="Už jsem viděl"
        >
          <IconEye size={20} />
        </motion.button>

        <motion.button
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.88 }}
          className="action-circle small"
          disabled={!activeTopMovie}
          onClick={() => activeTopMovie && setDetailMovie(activeTopMovie)}
          aria-label="Detail"
          title="Detail filmu"
        >
          <IconInfo size={20} />
        </motion.button>

        <motion.button
          style={{ scale: activeTopMovie ? likeBtnScale : 1 }}
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.88 }}
          className="action-circle like"
          disabled={!activeTopMovie}
          onClick={() => activeTopMovie && triggerSwipe(activeTopMovie.id, 'like')}
          aria-label="Chci vidět"
        >
          <IconHeart size={26} filled />
        </motion.button>
      </div>

      {/* Native iOS Bottom Sheet Detail */}
      <MovieDetailModal
        movie={detailMovie}
        providersMeta={providersMeta}
        onClose={() => setDetailMovie(null)}
        onWatchedChange={(movie, nowWatched) => {
          setWatchedKeys(loadWatchedKeys());
          if (nowWatched && activeTopMovie?.id === movie.id) {
            setDetailMovie(null);
            triggerSwipe(movie.id, 'pass');
          }
        }}
      />

      {/* Full-screen Tinder Match Overlay */}
      <MatchOverlay
        movie={!room.solo ? latestMatch : null}
        matchCount={room.matches.length}
        targetMatches={room.targetMatches}
        endMode={room.endMode}
        onViewMatches={() => {
          onDismissMatch();
          onOpenMatches();
        }}
        onContinue={onDismissMatch}
      />

      {/* Native iOS Confirm Dialog for leaving active session */}
      <ConfirmDialog
        open={confirmLeave}
        title={room.solo ? 'Ukončit výběr?' : 'Opustit místnost?'}
        description={
          room.solo
            ? 'Dosud vybrané tituly najdeš uložené v záložce Historie.'
            : 'Odpojíš se z aktuální místnosti. Dosavadní matche zůstanou v Historii.'
        }
        confirmLabel={room.solo ? 'Ukončit' : 'Opustit místnost'}
        cancelLabel="Zůstat"
        destructive
        onConfirm={() => {
          setConfirmLeave(false);
          onLeave();
        }}
        onCancel={() => setConfirmLeave(false)}
      />
    </div>
  );
}
