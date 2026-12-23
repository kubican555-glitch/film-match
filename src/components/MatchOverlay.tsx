import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { IconHeart } from './Icons';
import type { MovieItem } from '../types';

interface Props {
  movie: MovieItem | null;
  matchCount: number;
  targetMatches: number;
  endMode: 'matches' | 'deck';
  onViewMatches: () => void;
  onContinue: () => void;
}

const FLOATING_HEARTS = [
  { x: -110, y: -140, delay: 0.05, size: 18, rotate: -18 },
  { x: 118, y: -120, delay: 0.12, size: 22, rotate: 20 },
  { x: -135, y: 10, delay: 0.18, size: 15, rotate: -12 },
  { x: 132, y: 30, delay: 0.22, size: 16, rotate: 16 },
  { x: -75, y: -195, delay: 0.28, size: 14, rotate: 10 },
  { x: 82, y: -185, delay: 0.15, size: 17, rotate: -15 },
];

export function MatchOverlay({
  movie,
  matchCount,
  targetMatches,
  endMode,
  onViewMatches,
  onContinue,
}: Props) {
  return createPortal(
    <AnimatePresence>
      {movie && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Je to match"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 80,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            paddingTop: 'max(24px, env(safe-area-inset-top))',
            paddingBottom: 'max(24px, env(safe-area-inset-bottom))',
            background: 'rgba(10, 10, 12, 0.90)',
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
            overflow: 'hidden',
          }}
        >
          <motion.div
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1.1, opacity: 1 }}
            exit={{ scale: 0.85, opacity: 0 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            style={{
              position: 'absolute',
              width: 320,
              height: 320,
              borderRadius: '50%',
              background: 'radial-gradient(circle, rgba(232, 59, 92, 0.28) 0%, transparent 70%)',
              pointerEvents: 'none',
            }}
          />

          {FLOATING_HEARTS.map((h, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: 0, y: 20, scale: 0.2, rotate: 0 }}
              animate={{
                opacity: [0, 0.9, 0.7, 0],
                x: h.x,
                y: [20, h.y, h.y - 24],
                scale: [0.2, 1.05, 0.95],
                rotate: h.rotate,
              }}
              transition={{ duration: 1.5, delay: h.delay, ease: [0.22, 1, 0.36, 1] }}
              style={{ position: 'absolute', color: 'var(--accent)', pointerEvents: 'none' }}
            >
              <IconHeart size={h.size} filled />
            </motion.div>
          ))}

          <motion.div
            initial={{ scale: 0.9, y: 24, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.94, y: 16, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            style={{
              position: 'relative',
              width: '100%',
              maxWidth: 340,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: 16,
              color: 'var(--overlay-text)',
            }}
          >
            <div
              className="tabular"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 12px',
                borderRadius: 999,
                background: 'rgba(232, 59, 92, 0.18)',
                color: 'var(--overlay-accent-soft)',
                fontSize: '0.8125rem',
                fontWeight: 600,
              }}
            >
              <IconHeart size={14} filled />
              {endMode === 'deck' ? `Shoda #${matchCount}` : `Shoda ${matchCount} z ${targetMatches}`}
            </div>

            <h2
              style={{
                fontSize: '2rem',
                fontWeight: 800,
                letterSpacing: '-0.03em',
                lineHeight: 1.1,
                color: 'var(--on-accent)',
              }}
            >
              Je to match
            </h2>

            <motion.div
              initial={{ scale: 0.8, rotate: -3, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 340, damping: 24, delay: 0.06 }}
              style={{
                position: 'relative',
                width: 192,
                aspectRatio: '2 / 3',
                borderRadius: 20,
                overflow: 'hidden',
                boxShadow: '0 24px 60px rgba(0, 0, 0, 0.75), 0 0 0 1px rgba(255,255,255,0.14)',
              }}
            >
              <img
                src={movie.poster}
                alt={movie.originalTitle || movie.title}
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: [0, 1.2, 1] }}
                transition={{ delay: 0.24, duration: 0.32 }}
                style={{
                  position: 'absolute',
                  bottom: 12,
                  right: 12,
                  width: 36,
                  height: 36,
                  borderRadius: '50%',
                  background: 'var(--accent)',
                  color: 'var(--on-accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 6px 16px rgba(0, 0, 0, 0.45)',
                }}
              >
                <IconHeart size={18} filled />
              </motion.div>
            </motion.div>

            <div>
              <div style={{ fontSize: '1.25rem', fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--on-accent)' }}>
                {movie.originalTitle || movie.title}
              </div>
              {movie.title && movie.originalTitle && movie.title !== movie.originalTitle && (
                <div style={{ fontSize: '0.875rem', color: 'rgba(245,245,247,0.68)', marginTop: 4 }}>
                  {movie.title}
                </div>
              )}
              <p style={{ fontSize: '0.875rem', color: 'rgba(245,245,247,0.68)', marginTop: 8 }}>
                Oba dva to chcete vidět.
              </p>
            </div>

            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
              <motion.button
                whileTap={{ scale: 0.98 }}
                className="btn-primary"
                onClick={onViewMatches}
              >
                Zobrazit matche ({matchCount})
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.98 }}
                onClick={onContinue}
                style={{
                  width: '100%',
                  minHeight: 48,
                  padding: '12px 16px',
                  borderRadius: 16,
                  background: 'rgba(255,255,255,0.12)',
                  color: '#ffffff',
                  fontWeight: 600,
                  fontSize: '0.9375rem',
                }}
              >
                Swipovat dál
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
