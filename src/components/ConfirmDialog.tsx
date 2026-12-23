import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';

interface Props {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Potvrdit',
  cancelLabel = 'Zrušit',
  destructive = false,
  onConfirm,
  onCancel,
}: Props) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="sheet-backdrop"
          style={{ alignItems: 'flex-end', zIndex: 70 }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onCancel}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ y: 32, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 24, opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 420,
              margin: '0 auto',
              padding: '0 16px',
              paddingBottom: 'max(16px, env(safe-area-inset-bottom))',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div
              style={{
                background: 'var(--surface-elevated)',
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
                borderRadius: 16,
                border: '1px solid var(--separator)',
                overflow: 'hidden',
              }}
            >
              <div style={{ padding: '20px 20px 16px', textAlign: 'center' }}>
                <div style={{ fontWeight: 700, fontSize: '1.0625rem', color: 'var(--text)' }}>
                  {title}
                </div>
                {description && (
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginTop: 8, lineHeight: 1.45 }}>
                    {description}
                  </p>
                )}
              </div>
              <div style={{ height: 1, background: 'var(--separator)' }} />
              <motion.button
                whileTap={{ opacity: 0.7 }}
                onClick={onConfirm}
                style={{
                  width: '100%',
                  minHeight: 52,
                  padding: '12px 16px',
                  fontSize: '1rem',
                  fontWeight: 600,
                  color: destructive ? 'var(--pass)' : 'var(--accent)',
                }}
              >
                {confirmLabel}
              </motion.button>
            </div>

            <motion.button
              whileTap={{ scale: 0.98 }}
              onClick={onCancel}
              style={{
                width: '100%',
                minHeight: 52,
                padding: '12px 16px',
                borderRadius: 16,
                background: 'var(--surface)',
                border: '1px solid var(--separator)',
                fontSize: '1rem',
                fontWeight: 600,
                color: 'var(--text)',
              }}
            >
              {cancelLabel}
            </motion.button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
