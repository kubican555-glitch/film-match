import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  IconClock,
  IconExternalLink,
  IconEye,
  IconEyeOff,
  IconFilm,
  IconPlay,
  IconStar,
  IconTv,
  IconUsers,
} from './Icons';
import type { MovieDetails, MovieItem, ProviderMeta } from '../types';
import { useExternalRatings } from '../hooks/useExternalRatings';
import { isWatched, toggleWatched } from '../utils/watched';
import { BottomSheet } from './BottomSheet';

interface Props {
  movie: MovieItem | null;
  providersMeta: ProviderMeta[];
  onClose: () => void;
  onWatchedChange?: (movie: MovieItem, nowWatched: boolean) => void;
}

export function MovieDetailModal({ movie, providersMeta, onClose, onWatchedChange }: Props) {
  const [lastMovie, setLastMovie] = useState<MovieItem | null>(movie);
  const [details, setDetails] = useState<MovieDetails | null>(null);
  const [loading, setLoading] = useState(false);
  const [backdropLoaded, setBackdropLoaded] = useState(false);
  const [watched, setWatched] = useState(false);

  useEffect(() => {
    if (movie) {
      setLastMovie(movie);
      setWatched(isWatched(movie.mediaType, movie.id));
    }
  }, [movie]);

  const activeMovie = movie || lastMovie;
  const ratings = useExternalRatings(movie);

  useEffect(() => {
    if (!movie) return;
    let active = true;
    setLoading(true);
    setDetails(null);
    setBackdropLoaded(false);
    fetch(`/api/details?type=${movie.mediaType}&id=${movie.id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active) setDetails(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [movie?.id, movie?.mediaType]);

  const activeProviderIds = details?.providers?.length
    ? details.providers
    : activeMovie?.providers || [];
  const providerBadges = providersMeta.filter((p) => activeProviderIds.includes(p.id));
  const trailerKey = details?.trailerKey || activeMovie?.trailerKey || null;
  const backdropUrl = details?.backdrop || activeMovie?.backdrop || null;

  const mainTitle = activeMovie ? activeMovie.originalTitle || activeMovie.title : '';
  const czSubtitle =
    activeMovie &&
    activeMovie.title &&
    activeMovie.originalTitle &&
    activeMovie.title !== activeMovie.originalTitle
      ? activeMovie.title
      : null;

  const csfdUrl = `https://www.csfd.cz/hledat/?q=${encodeURIComponent(mainTitle)}`;
  const imdbId = details?.imdbId || ratings?.imdbId;
  const imdbUrl = imdbId
    ? `https://www.imdb.com/title/${imdbId}/`
    : `https://www.imdb.com/find/?q=${encodeURIComponent(mainTitle)}`;

  return (
    <BottomSheet
      open={Boolean(movie)}
      onClose={onClose}
      noBodyPadding
      maxHeight="86dvh"
      header={
        <div>
          <h2
            style={{
              fontSize: '1.0625rem',
              fontWeight: 700,
              lineHeight: 1.25,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {mainTitle}
          </h2>
          {czSubtitle && (
            <div
              style={{
                fontSize: '0.8125rem',
                color: 'var(--text-muted)',
                fontWeight: 500,
                marginTop: 2,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {czSubtitle}
            </div>
          )}
        </div>
      }
    >
      {activeMovie && (
        <div>
          {(backdropUrl || loading) && (
            <div
              className="shimmer-bg"
              style={{
                position: 'relative',
                width: '100%',
                aspectRatio: '16 / 9',
                overflow: 'hidden',
              }}
            >
              {backdropUrl && (
                <motion.img
                  key={backdropUrl}
                  initial={{ opacity: 0, scale: 1.03 }}
                  animate={{ opacity: backdropLoaded ? 1 : 0, scale: backdropLoaded ? 1 : 1.03 }}
                  transition={{ duration: 0.35, ease: 'easeOut' }}
                  src={backdropUrl}
                  alt={mainTitle}
                  onLoad={() => setBackdropLoaded(true)}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
              )}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background:
                    'linear-gradient(to top, var(--surface) 0%, transparent 65%)',
                }}
              />
            </div>
          )}

          <div
            style={{
              padding: backdropUrl ? '8px 16px 24px' : '16px 16px 24px',
              paddingBottom: 'max(24px, calc(env(safe-area-inset-bottom) + 16px))',
              marginTop: backdropUrl ? -16 : 0,
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
            }}
          >
            <div>
              {czSubtitle && (
                <>
                  <h3 style={{ fontSize: '1.375rem', fontWeight: 700, lineHeight: 1.2 }}>{mainTitle}</h3>
                  <div style={{ fontSize: '0.9375rem', color: 'var(--text-muted)', fontWeight: 500, marginTop: 4 }}>
                    {czSubtitle}
                  </div>
                </>
              )}

              <div
                className="tabular"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                  color: 'var(--text-muted)',
                  fontSize: '0.875rem',
                  marginTop: 12,
                }}
              >
                <span style={{ fontWeight: 600, color: 'var(--text)' }}>{activeMovie.year || '—'}</span>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    color: 'var(--gold)',
                    fontWeight: 600,
                  }}
                >
                  <IconStar size={14} filled />
                  {activeMovie.rating.toFixed(1)}
                </span>
                {ratings?.imdbRating && (
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: 8,
                      background: 'var(--surface-2)',
                      color: 'var(--text)',
                      fontWeight: 600,
                      fontSize: '0.8125rem',
                    }}
                  >
                    <span style={{ color: 'var(--gold)' }}>IMDb</span> {ratings.imdbRating}
                  </span>
                )}
                {ratings?.rottenTomatoes && (
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: 8,
                      background: 'var(--surface-2)',
                      color: 'var(--text)',
                      fontWeight: 600,
                      fontSize: '0.8125rem',
                    }}
                  >
                    <span style={{ color: 'var(--pass)' }}>RT</span> {ratings.rottenTomatoes}
                  </span>
                )}
                {details?.runtime && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <IconClock size={14} /> {details.runtime} min
                  </span>
                )}
                {details?.seasons && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <IconTv size={14} /> {details.seasons}{' '}
                    {details.seasons === 1 ? 'série' : details.seasons < 5 ? 'série' : 'sérií'}
                  </span>
                )}
              </div>

              {activeMovie.genres.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                  {activeMovie.genres.map((g) => (
                    <span
                      key={g}
                      style={{
                        padding: '4px 12px',
                        borderRadius: 999,
                        background: 'var(--surface-2)',
                        fontSize: '0.8125rem',
                        color: 'var(--text-muted)',
                        fontWeight: 500,
                      }}
                    >
                      {g}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* ČSFD & IMDb */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <a
                href={csfdUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary"
                style={{ textDecoration: 'none' }}
              >
                ČSFD.cz
                <IconExternalLink size={16} color="var(--text-muted)" />
              </a>
              <a
                href={imdbUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary"
                style={{ textDecoration: 'none' }}
              >
                IMDb
                <IconExternalLink size={16} color="var(--text-muted)" />
              </a>
            </div>

            <button
              type="button"
              className="btn-secondary"
              style={{
                width: '100%',
                background: watched ? 'var(--accent-soft)' : undefined,
                color: watched ? 'var(--accent)' : undefined,
              }}
              onClick={() => {
                if (!activeMovie) return;
                const next = toggleWatched(activeMovie.mediaType, activeMovie.id);
                setWatched(next);
                onWatchedChange?.(activeMovie, next);
              }}
            >
              {watched ? <IconEyeOff size={18} /> : <IconEye size={18} />}
              {watched ? 'Označeno jako viděné' : 'Už jsem viděl'}
            </button>

            {providerBadges.length > 0 && (
              <div style={{ paddingTop: 12, borderTop: '1px solid var(--separator)' }}>
                <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8 }}>
                  Kde pustit v ČR
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {providerBadges.map((p) => (
                    <span key={p.id} className="provider-pill" style={{ background: p.color }}>
                      {p.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <p style={{ fontSize: '0.9375rem', lineHeight: 1.6, color: 'var(--text)' }}>
              {details?.overview || activeMovie.overview}
            </p>

            {/* Director & Cast — airy hairline section, no nested card */}
            {loading && !details ? (
              <div
                style={{
                  paddingTop: 16,
                  borderTop: '1px solid var(--separator)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div className="skeleton" style={{ width: '56%', height: 16 }} />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <div className="skeleton" style={{ width: 92, height: 28 }} />
                  <div className="skeleton" style={{ width: 108, height: 28 }} />
                  <div className="skeleton" style={{ width: 84, height: 28 }} />
                  <div className="skeleton" style={{ width: 96, height: 28 }} />
                </div>
              </div>
            ) : (
              (details?.director || (details?.cast && details.cast.length > 0)) && (
                <div
                  style={{
                    paddingTop: 16,
                    borderTop: '1px solid var(--separator)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                  }}
                >
                  {details.director && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.875rem' }}>
                      <IconFilm size={16} color="var(--text-muted)" />
                      <span style={{ color: 'var(--text-muted)' }}>
                        {activeMovie.mediaType === 'tv' ? 'Tvůrci:' : 'Režie:'}
                      </span>
                      <span style={{ fontWeight: 600, color: 'var(--text)' }}>{details.director}</span>
                    </div>
                  )}
                  {details.cast && details.cast.length > 0 && (
                    <div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          fontSize: '0.8125rem',
                          fontWeight: 600,
                          color: 'var(--text-muted)',
                          marginBottom: 8,
                        }}
                      >
                        <IconUsers size={15} />
                        Obsazení
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {details.cast.map((actor) => (
                          <span
                            key={actor.name}
                            style={{
                              padding: '4px 12px',
                              borderRadius: 8,
                              background: 'var(--surface-2)',
                              fontSize: '0.8125rem',
                              color: 'var(--text)',
                              fontWeight: 500,
                            }}
                          >
                            {actor.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            )}

            {/* Trailer */}
            <div style={{ paddingTop: 16, borderTop: '1px solid var(--separator)' }}>
              {trailerKey ? (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                      color: 'var(--text-muted)',
                      marginBottom: 12,
                    }}
                  >
                    <IconPlay size={14} />
                    Trailer
                  </div>
                  <div
                    style={{
                      position: 'relative',
                      paddingBottom: '56.25%',
                      height: 0,
                      borderRadius: 16,
                      overflow: 'hidden',
                      background: 'var(--overlay-dark)',
                    }}
                  >
                    <iframe
                      src={`https://www.youtube.com/embed/${trailerKey}`}
                      title={`Trailer: ${mainTitle}`}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', border: 0 }}
                    />
                  </div>
                </div>
              ) : loading ? (
                <div>
                  <div className="skeleton" style={{ width: 84, height: 14, marginBottom: 12 }} />
                  <div
                    className="skeleton"
                    style={{ width: '100%', aspectRatio: '16 / 9', borderRadius: 16 }}
                  />
                </div>
              ) : (
                <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)', textAlign: 'center', padding: '8px 0' }}>
                  Trailer není k dispozici.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </BottomSheet>
  );
}
