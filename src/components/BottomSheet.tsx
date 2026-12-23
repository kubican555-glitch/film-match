import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls } from 'framer-motion';
import { IconClose } from './Icons';

interface Props {
  open: boolean;
  onClose: () => void;
  header?: ReactNode;
  children: ReactNode;
  noBodyPadding?: boolean;
  maxHeight?: string;
}

export function BottomSheet({
  open,
  onClose,
  header,
  children,
  noBodyPadding = false,
  maxHeight = '86dvh',
}: Props) {
  const dragControls = useDragControls();

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="sheet-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
        >
          <motion.div
            className="sheet-panel"
            role="dialog"
            aria-modal="true"
            style={{ maxHeight }}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 420, damping: 38, mass: 0.9 }}
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.65 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 110 || info.velocity.y > 520) {
                onClose();
              }
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="sheet-header"
              onPointerDown={(e) => dragControls.start(e)}
            >
              <div className="sheet-handle-row">
                <div className="sheet-handle" />
              </div>
              <div className="sheet-header-content">
                <div style={{ flex: 1, minWidth: 0 }}>{header}</div>
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  onClick={onClose}
                  onPointerDown={(e) => e.stopPropagation()}
                  aria-label="Zavřít"
                  className="sheet-close-btn"
                >
                  <IconClose size={20} />
                </motion.button>
              </div>
            </div>

            <div
              className="sheet-body"
              style={noBodyPadding ? { padding: 0 } : undefined}
            >
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
