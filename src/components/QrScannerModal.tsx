import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import jsQR from 'jsqr';
import { IconCamera } from './Icons';
import { BottomSheet } from './BottomSheet';

interface Props {
  open: boolean;
  onScanCode: (code: string) => void;
  onClose: () => void;
}

function extractRoomCode(raw: string): string | null {
  const trimmed = raw.trim();
  try {
    const url = new URL(trimmed);
    const param = url.searchParams.get('room');
    if (param && /^[A-Za-z0-9]{4,8}$/.test(param)) {
      return param.toUpperCase();
    }
  } catch {
    // Not a full URL; check if it's a bare room code
  }
  const bare = trimmed.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (bare.length >= 4 && bare.length <= 8) {
    return bare;
  }
  return null;
}

export function QrScannerModal({ open, onScanCode, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let stopped = false;
    setError(null);

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Tento prohlížeč nepodporuje přístup ke kameře.');
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        const tick = () => {
          if (stopped) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v && c && v.readyState === v.HAVE_ENOUGH_DATA) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height);
              const imgData = ctx.getImageData(0, 0, c.width, c.height);
              const qr = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (qr?.data) {
                const code = extractRoomCode(qr.data);
                if (code) {
                  stopped = true;
                  stream?.getTracks().forEach((t) => t.stop());
                  onScanCode(code);
                  return;
                }
              }
            }
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch {
        setError('Nepodařilo se spustit kameru. Povol přístup ke kameře v nastavení prohlížeče.');
      }
    };

    start();

    return () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open, onScanCode]);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      header={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: '1.0625rem' }}>
          <IconCamera size={20} color="var(--accent)" />
          Naskenuj QR kód
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {error ? (
          <div className="error-banner" style={{ marginBottom: 0 }}>
            {error}
          </div>
        ) : (
          <div
            style={{
              position: 'relative',
              width: '100%',
              aspectRatio: '1 / 1',
              borderRadius: 16,
              overflow: 'hidden',
              background: '#000000',
            }}
          >
            <video
              ref={videoRef}
              playsInline
              muted
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
            <canvas ref={canvasRef} aria-hidden="true" style={{ display: 'none' }} />
            <div
              style={{
                position: 'absolute',
                inset: '16%',
                border: '2px solid rgba(255, 255, 255, 0.78)',
                borderRadius: 16,
                boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.52)',
                pointerEvents: 'none',
                overflow: 'hidden',
              }}
            >
              <motion.div
                animate={{ top: ['4%', '94%', '4%'] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  height: 2,
                  background: 'linear-gradient(90deg, transparent, var(--accent), transparent)',
                  boxShadow: '0 0 10px var(--accent)',
                }}
              />
            </div>
          </div>
        )}

        <p style={{ textAlign: 'center', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
          Namiř kameru na QR kód na telefonu partnera. Připojí tě to rovnou v aplikaci.
        </p>
      </div>
    </BottomSheet>
  );
}

export default QrScannerModal;
