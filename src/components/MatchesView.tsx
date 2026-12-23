import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  IconCheck,
  IconCopy,
  IconFilm,
  IconHeart,
  IconPlay,
  IconRotateCcw,
  IconShuffle,
  IconStar,
} from './Icons';
import type { MovieItem, ProviderMeta, RoomState } from '../types';
import { MovieDetailModal } from './MovieDetailModal';

interface Props {
  room: RoomState;
  providersMeta: ProviderMeta[];
  onContinue: () => void;
  onPickRandom: () => void;
  onLeave: () => void;
  onNotify: (msg: string) => void;
}

export function MatchesView({
  room,
  providersMeta,
  onContinue,
  onPickRandom,
  onLeave,
  onNotify,
}: Props) {
  const [detailMovie, setDetailMovie] = useState<MovieItem | null>(null);
  const [copiedList, setCopiedList] = useState(false);
  const [spinningId, setSpinningId] = useState<number | null>(null);
  const spinningRef = useRef(false);

  const pickedMovie = room.matches.find((m) => m.id === room.randomPickId) || null;

  const handleCopyList = async () => {
    const lines = room.matches.map(
      (m, idx) =>
        `${idx + 1}. ${m.originalTitle || m.title} (${m.year || '—'}) ★ ${m.rating.toFixed(1)}`
    );
    const text = `FilmMatch výběr:\n${lines.join('\n')}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedList(true);
      onNotify('Seznam matchů zkopírován');
      setTimeout(() => setCopiedList(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleRoulettePick = () => {
    if (spinningRef.current || room.matches.length < 2) return;
    spinningRef.current = true;
    const totalSteps = 8;
    let step = 0;

    const tick = () => {
      const candidate = room.matches[step % room.matches.length];
      setSpinningId(candidate.id);
      try {
        navigator.vibrate?.(6);
      } catch {
        // ignore
      }
      step += 1;
      if (step < totalSteps) {
        window.setTimeout(tick, 55 + step * 10);
      } else {
        setSpinningId(null);
        spinningRef.current = false;
        try {
          navigator.vibrate?.([18, 30, 18]);
        } catch {
          // ignore
        }
        onPickRandom();
      }
    };
    tick();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, paddingTop: 8, flex: 1 }}>
      <div>
        <div style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--accent)', marginBottom: 4 }}>
          {room.solo ? 'Tvůj výběr' : 'Společné shody'}
        </div>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 700 }}>
          {room.matches.length > 0
            ? room.solo
              ? `Vybral jsi ${room.matches.length} ${room.matches.length === 1 ? 'tip' : room.matches.length < 5 ? 'tipy' : 'tipů'}`
              : `Máte ${room.matches.length} ${room.matches.length === 1 ? 'match' : room.matches.length < 5 ? 'matche' : 'matchů'}`
            : room.solo
              ? 'Zatím žádné vybrané filmy'
              : 'Zatím žádné matche'}
        </h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9375rem', marginTop: 4 }}>
          {room.matches.length > 1
            ? 'Klepni na film pro detail, nebo nech vylosovat vítěze.'
            : room.matches.length === 1
              ? 'Klepni na film pro detail.'
              : 'Vrať se ke swipování a vyber si něco na večer.'}
        </p>
      </div>

      {/* Synchronized Random Winner Highlight */}
      {pickedMovie && spinningId === null && (
        <motion.button
          key={pickedMovie.id}
          initial={{ opacity: 0, scale: 0.94, y: -8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 400, damping: 26 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setDetailMovie(pickedMovie)}
          style={{
            width: '100%',
            textAlign: 'left',
            padding: 16,
            borderRadius: 20,
            background: 'var(--accent-soft)',
            border: '1.5px solid var(--accent)',
            display: 'flex',
            gap: 16,
            alignItems: 'center',
          }}
        >
          <img
            src={pickedMovie.poster}
            alt={pickedMovie.originalTitle || pickedMovie.title}
            style={{ width: 64, height: 96, objectFit: 'cover', borderRadius: 12, flexShrink: 0 }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--accent)' }}>
              Vybraný vítěz
            </div>
            <div style={{ fontSize: '1.125rem', fontWeight: 700, marginTop: 4, color: 'var(--text)' }}>
              {pickedMovie.originalTitle || pickedMovie.title}
            </div>
            {pickedMovie.title && pickedMovie.originalTitle && pickedMovie.title !== pickedMovie.originalTitle && (
              <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginTop: 2 }}>
                {pickedMovie.title}
              </div>
            )}
            <div
              className="tabular"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                fontSize: '0.8125rem',
                color: 'var(--text-muted)',
                marginTop: 8,
              }}
            >
              <span>{pickedMovie.year || '—'}</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--gold)', fontWeight: 600 }}>
                <IconStar size={13} filled />
                {pickedMovie.rating.toFixed(1)}
              </span>
            </div>
          </div>
          <span
            style={{
              width: 44,
              height: 44,
              borderRadius: '50%',
              background: 'var(--accent)',
              color: 'var(--on-accent)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <IconPlay size={18} filled />
          </span>
        </motion.button>
      )}

      {/* Matches List or Empty State */}
      {room.matches.length === 0 ? (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            padding: '40px 16px',
            gap: 12,
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              background: 'var(--surface-2)',
              color: 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <IconFilm size={24} />
          </div>
          <div style={{ fontWeight: 600, fontSize: '1rem' }}>
            {room.solo ? 'Zatím žádné vybrané tipy' : 'Žádné shody zatím'}
          </div>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', maxWidth: 260 }}>
            {room.solo
              ? 'Pokračuj ve swipování. Tituly, které označíš jako Chci vidět, se objeví tady.'
              : 'Pokračuj ve swipování. Jakmile se s partnerem potkáte na stejném titulu, objeví se tady.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
          {room.matches.map((movie, idx) => {
            const badges = providersMeta.filter((p) => movie.providers.includes(p.id));
            const isHighlighted = spinningId === movie.id;
            return (
              <motion.button
                key={movie.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{
                  opacity: 1,
                  y: 0,
                  scale: isHighlighted ? 1.015 : 1,
                }}
                transition={{ delay: spinningId ? 0 : idx * 0.03, duration: 0.16 }}
                whileTap={{ scale: 0.985 }}
                onClick={() => setDetailMovie(movie)}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '12px 8px',
                  display: 'flex',
                  gap: 16,
                  alignItems: 'center',
                  borderTop: idx === 0 ? 'none' : '1px solid var(--separator)',
                  borderRadius: isHighlighted ? 16 : 0,
                  background: isHighlighted ? 'var(--accent-soft)' : 'transparent',
                  outline: isHighlighted ? '1.5px solid var(--accent)' : 'none',
                }}
              >
                <img
                  src={movie.poster}
                  alt={movie.originalTitle || movie.title}
                  style={{ width: 56, height: 84, objectFit: 'cover', borderRadius: 10, flexShrink: 0 }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 600,
                      fontSize: '1rem',
                      color: 'var(--text)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {movie.originalTitle || movie.title}
                  </div>
                  {movie.title && movie.originalTitle && movie.title !== movie.originalTitle && (
                    <div
                      style={{
                        fontSize: '0.875rem',
                        color: 'var(--text-muted)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        marginTop: 2,
                      }}
                    >
                      {movie.title}
                    </div>
                  )}
                  <div
                    className="tabular"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      fontSize: '0.8125rem',
                      color: 'var(--text-muted)',
                      marginTop: 4,
                    }}
                  >
                    <span>{movie.year || '—'}</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--gold)', fontWeight: 600 }}>
                      <IconStar size={13} filled />
                      {movie.rating.toFixed(1)}
                    </span>
                  </div>
                  {badges.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                      {badges.map((p) => (
                        <span
                          key={p.id}
                          className="provider-pill"
                          style={{ background: p.color, padding: '2px 8px', fontSize: '0.75rem' }}
                        >
                          {p.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </motion.button>
            );
          })}
        </div>
      )}

      {/* Thumb-zone actions */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 8 }}>
        {room.matches.length >= 2 && (
          <motion.button
            whileTap={{ scale: 0.98 }}
            className="btn-primary"
            disabled={spinningId !== null}
            onClick={handleRoulettePick}
          >
            <IconShuffle size={18} />
            {spinningId !== null ? 'Losuji…' : 'Náhodně vybrat film'}
          </motion.button>
        )}

        {room.matches.length > 0 && (
          <motion.button
            whileTap={{ scale: 0.98 }}
            className="btn-secondary"
            style={{ width: '100%' }}
            onClick={handleCopyList}
          >
            {copiedList ? <IconCheck size={18} color="var(--like)" /> : <IconCopy size={18} />}
            {copiedList ? 'Seznam zkopírován' : 'Zkopírovat seznam'}
          </motion.button>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <motion.button whileTap={{ scale: 0.98 }} className="btn-secondary" onClick={onContinue}>
            <IconHeart size={18} />
            Swipovat dál
          </motion.button>
          <motion.button whileTap={{ scale: 0.98 }} className="btn-secondary" onClick={onLeave}>
            <IconRotateCcw size={18} />
            {room.solo ? 'Nový výběr' : 'Nová místnost'}
          </motion.button>
        </div>
      </div>

      <MovieDetailModal
        movie={detailMovie}
        providersMeta={providersMeta}
        onClose={() => setDetailMovie(null)}
      />
    </div>
  );
}
