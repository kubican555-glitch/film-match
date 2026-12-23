import { useState } from 'react';
import { motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import { IconArrowLeft, IconCheck, IconCopy, IconLoader } from './Icons';
import type { RoomState } from '../types';
import { ConfirmDialog } from './ConfirmDialog';

interface Props {
  room: RoomState;
  onLeave: () => void;
  onNotify: (msg: string) => void;
}

export function LobbyView({ room, onLeave, onNotify }: Props) {
  const [copied, setCopied] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const joinUrl = `${window.location.origin}/?room=${room.code}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      onNotify('Odkaz na místnost zkopírován');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, flex: 1 }}>
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <motion.button
          whileTap={{ scale: 0.96 }}
          className="btn-secondary"
          onClick={() => setConfirmLeave(true)}
        >
          <IconArrowLeft size={18} />
          Zpět
        </motion.button>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          gap: 24,
          paddingBottom: 24,
        }}
      >
        <div style={{ maxWidth: 320 }}>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 700 }}>Ukaž partnerovi QR kód</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9375rem', marginTop: 8 }}>
            Stačí naskenovat foťákem v mobilu nebo přímo v aplikaci.
          </p>
        </div>

        <div
          style={{
            background: 'var(--qr-bg)',
            padding: 16,
            borderRadius: 24,
            boxShadow: 'var(--shadow-soft)',
            border: '1px solid var(--separator)',
          }}
        >
          <QRCodeSVG value={joinUrl} size={208} level="M" />
        </div>

        <div>
          <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', fontWeight: 500 }}>
            Kód místnosti
          </div>
          <div
            className="tabular"
            style={{
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
              fontSize: '2rem',
              fontWeight: 700,
              letterSpacing: '0.2em',
              color: 'var(--text)',
              marginTop: 4,
            }}
          >
            {room.code}
          </div>
        </div>

        <div style={{ width: '100%', maxWidth: 320, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <motion.button
            whileTap={{ scale: 0.98 }}
            className="btn-secondary"
            style={{ width: '100%' }}
            onClick={handleCopy}
          >
            {copied ? <IconCheck size={18} color="var(--like)" /> : <IconCopy size={18} />}
            {copied ? 'Zkopírováno' : 'Kopírovat odkaz'}
          </motion.button>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              color: 'var(--text-muted)',
              fontSize: '0.875rem',
            }}
          >
            <IconLoader size={16} className="spin" />
            Čekám na připojení partnera…
          </div>
        </div>
      </motion.div>

      <ConfirmDialog
        open={confirmLeave}
        title="Zrušit místnost?"
        description="QR kód a místnost se zavřou a vrátíš se do hlavního menu."
        confirmLabel="Zrušit místnost"
        cancelLabel="Čekat dál"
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
