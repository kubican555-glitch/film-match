import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { IconCheck } from './Icons';

interface Props {
  message: string | null;
}

export function Toast({ message }: Props) {
  return createPortal(
    <div
      style={{
        position: 'fixed',
        top: 'max(16px, calc(env(safe-area-inset-top) + 8px))',
        left: 0,
        right: 0,
        zIndex: 90,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        padding: '0 16px',
      }}
    >
      <AnimatePresence>
        {message && (
          <motion.div
            key={message}
            initial={{ opacity: 0, y: -20, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 480, damping: 32 }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 16px',
              borderRadius: 999,
              background: 'var(--surface-elevated)',
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
              border: '1px solid var(--separator)',
              boxShadow: 'var(--shadow-soft)',
              color: 'var(--text)',
              fontSize: '0.875rem',
              fontWeight: 600,
            }}
          >
            <span
              style={{
                width: 20,
                height: 20,
                borderRadius: '50%',
                background: 'var(--like-soft)',
                color: 'var(--like)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <IconCheck size={13} strokeWidth={2.4} />
            </span>
            {message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>,
    document.body
  );
}
