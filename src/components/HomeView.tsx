import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  IconCheck,
  IconChevronDown,
  IconClose,
  IconCopy,
  IconEye,
  IconEyeOff,
  IconFilm,
  IconHistory,
  IconLoader,
  IconMoon,
  IconPlus,
  IconQrCode,
  IconRotateCcw,
  IconSearch,
  IconSliders,
  IconStar,
  IconSun,
  IconTrash,
  IconTv,
  IconUser,
  IconUsers,
} from './Icons';
import type { MetaResponse, MovieItem, RoomFilters, SearchResultItem, SimilarSeed } from '../types';
import type { ThemeMode } from '../hooks/useTheme';
import { clearHistory, deleteHistoryEntry, loadHistory, type HistoryEntry } from '../utils/history';
import { clearWatched, getWatchedCount } from '../utils/watched';
import { MovieDetailModal } from './MovieDetailModal';
import { ConfirmDialog } from './ConfirmDialog';

const QrScannerModal = lazy(() => import('./QrScannerModal'));

type TabKey = 'create' | 'join' | 'history';
const TAB_ORDER: Record<TabKey, number> = { create: 0, join: 1, history: 2 };

const tabVariants = {
  initial: (dir: number) => ({ opacity: 0, x: dir >= 0 ? 20 : -20 }),
  animate: {
    opacity: 1,
    x: 0,
    transition: { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.75 },
  },
  exit: (dir: number) => ({
    opacity: 0,
    x: dir >= 0 ? -16 : 16,
    transition: { duration: 0.14 },
  }),
};

interface Props {
  meta: MetaResponse | null;
  loading: boolean;
  error: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onCreate: (
    filters: RoomFilters,
    targetMatches: number,
    solo: boolean,
    endMode: 'matches' | 'deck',
    deckSize: number
  ) => void;
  onJoin: (code: string) => void;
  onNotify: (msg: string) => void;
}

export function HomeView({
  meta,
  loading,
  error,
  theme,
  onToggleTheme,
  onCreate,
  onJoin,
  onNotify,
}: Props) {
  const [tab, setTab] = useState<TabKey>('create');
  const prevTabRef = useRef<TabKey>('create');
  const tabDirRef = useRef<number>(1);
  if (prevTabRef.current !== tab) {
    tabDirRef.current = TAB_ORDER[tab] >= TAB_ORDER[prevTabRef.current] ? 1 : -1;
    prevTabRef.current = tab;
  }
  const tabDir = tabDirRef.current;

  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [historyFilter, setHistoryFilter] = useState<'all' | 'couple' | 'solo'>('all');
  const [copiedEntryId, setCopiedEntryId] = useState<string | null>(null);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);

  const [scannerMounted, setScannerMounted] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [detailMovie, setDetailMovie] = useState<MovieItem | null>(null);

  const [solo, setSolo] = useState<boolean>(false);
  const [mediaType, setMediaType] = useState<'movie' | 'tv'>('movie');
  const [providers, setProviders] = useState<number[]>([]);
  const [genres, setGenres] = useState<number[]>([]);
  const [selectedMoodIds, setSelectedMoodIds] = useState<string[]>([]);
  const [minYearText, setMinYearText] = useState<string>('2010');
  const [maxYearText, setMaxYearText] = useState<string>('2026');
  const [minRating, setMinRating] = useState<number>(6.5);
  const [originalLanguage, setOriginalLanguage] = useState<string>('');
  const [sortBy, setSortBy] = useState<'popularity.desc' | 'vote_average.desc' | 'date.desc'>(
    'popularity.desc'
  );
  const [endMode, setEndMode] = useState<'matches' | 'deck'>('matches');
  const [targetMatches, setTargetMatches] = useState<number>(3);
  const [deckSize, setDeckSize] = useState<number>(20);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [joinCode, setJoinCode] = useState('');
  const [matchingCount, setMatchingCount] = useState<number | null>(null);
  const [counting, setCounting] = useState<boolean>(false);

  // "Similar to movies I type" state (up to 3 seeds for smart intersection)
  const [similarSeeds, setSimilarSeeds] = useState<SimilarSeed[]>([]);
  const [similarQuery, setSimilarQuery] = useState<string>('');
  const [similarResults, setSimilarResults] = useState<SearchResultItem[]>([]);
  const [searchingSimilar, setSearchingSimilar] = useState<boolean>(false);

  // Watched movies visibility toggle
  const [includeWatched, setIncludeWatched] = useState<boolean>(false);
  const [watchedCount, setWatchedCount] = useState<number>(() => getWatchedCount());

  const genreList = mediaType === 'tv' ? meta?.tvGenres || [] : meta?.movieGenres || [];

  const availableMoods = (() => {
    if (!meta?.moods) return [];
    const list = [];
    const seen = new Set<string>();
    const keys = genres.length > 0 ? genres.map(String) : ['general'];
    for (const key of keys) {
      for (const mood of meta.moods[key] || []) {
        if (!seen.has(mood.id)) {
          seen.add(mood.id);
          list.push(mood);
        }
      }
    }
    return list.length > 0 ? list : meta.moods.general || [];
  })();

  const toggleItem = (list: number[], id: number, setter: (v: number[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const toggleMood = (id: string) => {
    setSelectedMoodIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleMediaTypeChange = (next: 'movie' | 'tv') => {
    setMediaType(next);
    setGenres([]);
    setSelectedMoodIds([]);
    setSimilarSeeds([]);
    setSimilarQuery('');
    setSimilarResults([]);
  };

  // Debounced search for seed movie/TV show (disabled once 3 seeds selected)
  useEffect(() => {
    if (tab !== 'create' || similarSeeds.length >= 3) {
      setSimilarResults([]);
      setSearchingSimilar(false);
      return;
    }
    const q = similarQuery.trim();
    if (q.length < 2) {
      setSimilarResults([]);
      setSearchingSimilar(false);
      return;
    }

    let active = true;
    setSearchingSimilar(true);
    const timer = setTimeout(() => {
      fetch(`/api/search?type=${mediaType}&q=${encodeURIComponent(q)}`)
        .then((r) => (r.ok ? r.json() : { results: [] }))
        .then((data) => {
          if (active) {
            const list = Array.isArray(data?.results) ? data.results : [];
            const selectedIds = new Set(similarSeeds.map((s) => s.id));
            setSimilarResults(list.filter((item: SearchResultItem) => !selectedIds.has(item.id)));
          }
        })
        .catch(() => {
          if (active) setSimilarResults([]);
        })
        .finally(() => {
          if (active) setSearchingSimilar(false);
        });
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [tab, mediaType, similarQuery, similarSeeds]);

  const clampYear = (raw: string, fallback: number) => {
    const parsed = parseInt(raw, 10);
    if (Number.isNaN(parsed)) return fallback;
    return Math.max(1950, Math.min(2026, parsed));
  };

  const resetAdvanced = () => {
    setProviders([]);
    setOriginalLanguage('');
    setSortBy('popularity.desc');
    setMinYearText('2010');
    setMaxYearText('2026');
    setMinRating(6.5);
    setEndMode('matches');
    setTargetMatches(3);
    setDeckSize(20);
  };

  const advancedCount =
    (providers.length > 0 ? 1 : 0) +
    (originalLanguage ? 1 : 0) +
    (sortBy !== 'popularity.desc' ? 1 : 0) +
    (minYearText !== '2010' || maxYearText !== '2026' ? 1 : 0) +
    (minRating !== 6.5 ? 1 : 0) +
    (endMode !== 'matches' || targetMatches !== 3 ? 1 : 0);

  // Live debounced count of matching movies/shows
  useEffect(() => {
    if (tab !== 'create') return;
    let active = true;
    setCounting(true);

    const timer = setTimeout(() => {
      const minY = clampYear(minYearText, 2000);
      const maxY = Math.max(minY, clampYear(maxYearText, 2026));
      const keywords = availableMoods
        .filter((m) => selectedMoodIds.includes(m.id))
        .map((m) => m.keywords);

      fetch('/api/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          countOnly: true,
          filters: {
            mediaType,
            providers,
            genres,
            keywords,
            minYear: minY,
            maxYear: maxY,
            minRating,
            originalLanguage,
            sortBy,
            similarTo: similarSeeds[0]
              ? {
                  id: similarSeeds[0].id,
                  title: similarSeeds[0].originalTitle || similarSeeds[0].title,
                  mediaType: similarSeeds[0].mediaType,
                }
              : null,
            similarToList: similarSeeds.map((s) => ({
              id: s.id,
              title: s.originalTitle || s.title,
              mediaType: s.mediaType,
            })),
            includeWatched,
          },
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (active && data && typeof data.totalResults === 'number') {
            setMatchingCount(data.totalResults);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (active) setCounting(false);
        });
    }, 350);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    tab,
    mediaType,
    providers,
    genres,
    selectedMoodIds,
    minYearText,
    maxYearText,
    minRating,
    originalLanguage,
    sortBy,
    similarSeeds,
    includeWatched,
    meta,
  ]);

  const handleSubmitCreate = () => {
    if (matchingCount === 0) return;
    const minY = clampYear(minYearText, 2000);
    const maxY = Math.max(minY, clampYear(maxYearText, 2026));
    const keywords = availableMoods
      .filter((m) => selectedMoodIds.includes(m.id))
      .map((m) => m.keywords);

    onCreate(
      {
        mediaType,
        providers,
        genres,
        keywords,
        minYear: minY,
        maxYear: maxY,
        minRating,
        originalLanguage,
        sortBy,
        similarTo: similarSeeds[0]
          ? {
              id: similarSeeds[0].id,
              title: similarSeeds[0].originalTitle || similarSeeds[0].title,
              mediaType: similarSeeds[0].mediaType,
            }
          : null,
        similarToList: similarSeeds.map((s) => ({
          id: s.id,
          title: s.originalTitle || s.title,
          mediaType: s.mediaType,
        })),
        includeWatched,
      },
      targetMatches,
      solo,
      endMode,
      deckSize
    );
  };

  const handleSubmitJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (joinCode.trim().length >= 4) {
      onJoin(joinCode.trim());
    }
  };

  const handleOpenScanner = () => {
    setScannerMounted(true);
    setShowScanner(true);
  };

  const handleCopyHistoryEntry = async (entry: HistoryEntry) => {
    const lines = entry.matches.map(
      (m, idx) =>
        `${idx + 1}. ${m.originalTitle || m.title} (${m.year || '—'}) ★ ${m.rating.toFixed(1)}`
    );
    const label = entry.solo ? 'Sólo výběr' : `Ve dvou (${entry.id})`;
    const text = `FilmMatch – ${label}:\n${lines.join('\n')}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedEntryId(entry.id);
      onNotify('Seznam z historie zkopírován');
      setTimeout(() => setCopiedEntryId(null), 2000);
    } catch {
      // ignore
    }
  };

  const handleDeleteEntry = (id: string) => {
    setHistory(deleteHistoryEntry(id));
    onNotify('Záznam smazán');
  };

  const filteredHistory = history.filter((entry) => {
    if (historyFilter === 'solo') return entry.solo;
    if (historyFilter === 'couple') return !entry.solo;
    return true;
  });

  const formatDate = (ts: number) => {
    try {
      return new Intl.DateTimeFormat('cs-CZ', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(ts));
    } catch {
      return '';
    }
  };

  const countLabel = (() => {
    if (counting && matchingCount === null) return 'Hledám tituly…';
    if (matchingCount === 0) return 'Žádné tituly pro toto nastavení';
    if (matchingCount === null) return '';
    const noun = mediaType === 'tv' ? 'seriálů' : 'filmů';
    return `${matchingCount.toLocaleString('cs-CZ')} ${noun}`;
  })();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, flex: 1 }}>
      {/* Clean Editorial Header */}
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          paddingTop: 4,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 700, letterSpacing: '-0.03em' }}>
              FilmMatch
            </h1>
            {meta?.mode === 'demo' && <span className="badge-demo">Demo</span>}
          </div>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginTop: 2 }}>
            Vyberte si na večer bez hádání
          </p>
        </div>

        <motion.button
          whileTap={{ scale: 0.92 }}
          onClick={onToggleTheme}
          className="icon-btn"
          aria-label={theme === 'dark' ? 'Přepnout na světlý režim' : 'Přepnout na tmavý režim'}
          title={theme === 'dark' ? 'Světlý režim' : 'Tmavý režim'}
        >
          {theme === 'dark' ? <IconSun size={20} /> : <IconMoon size={20} />}
        </motion.button>
      </header>

      {/* Primary Navigation Segmented Control */}
      <nav className="segmented outer" role="tablist" aria-label="Hlavní navigace" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
        {(
          [
            { key: 'create', label: 'Nový výběr', icon: IconPlus },
            { key: 'join', label: 'Připojit', icon: IconQrCode },
            { key: 'history', label: 'Historie', icon: IconHistory },
          ] as const
        ).map(({ key, label, icon: Icon }) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setTab(key);
                if (key === 'history') {
                  setHistory(loadHistory());
                  setWatchedCount(getWatchedCount());
                }
              }}
              className={`segmented-btn ${active ? 'active' : ''}`}
            >
              {active && (
                <motion.span
                  layoutId="home-main-tab-pill"
                  className="segmented-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                />
              )}
              <Icon size={17} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {error && tab !== 'history' && <div className="error-banner" role="alert">{error}</div>}

      {/* Tab Content */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <AnimatePresence mode="wait" custom={tabDir} initial={false}>
          {tab === 'create' && (
            <motion.div
              key="create"
              custom={tabDir}
              variants={tabVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              style={{ display: 'flex', flexDirection: 'column', flex: 1 }}
            >
              {/* Mode & MediaType — clean side-by-side controls, no wrapper card */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingBottom: 20 }}>
                <div className="segmented" style={{ gridTemplateColumns: '1fr 1fr' }}>
                  <button
                    type="button"
                    onClick={() => setSolo(false)}
                    className={`segmented-btn ${!solo ? 'active' : ''}`}
                  >
                    {!solo && (
                      <motion.span
                        layoutId="mode-pill"
                        className="segmented-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      />
                    )}
                    <IconUsers size={17} />
                    Ve dvou
                  </button>
                  <button
                    type="button"
                    onClick={() => setSolo(true)}
                    className={`segmented-btn ${solo ? 'active' : ''}`}
                  >
                    {solo && (
                      <motion.span
                        layoutId="mode-pill"
                        className="segmented-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      />
                    )}
                    <IconUser size={17} />
                    Sólo
                  </button>
                </div>

                <div className="segmented" style={{ gridTemplateColumns: '1fr 1fr' }}>
                  <button
                    type="button"
                    onClick={() => handleMediaTypeChange('movie')}
                    className={`segmented-btn ${mediaType === 'movie' ? 'active' : ''}`}
                  >
                    {mediaType === 'movie' && (
                      <motion.span
                        layoutId="media-pill"
                        className="segmented-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      />
                    )}
                    <IconFilm size={17} />
                    Filmy
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMediaTypeChange('tv')}
                    className={`segmented-btn ${mediaType === 'tv' ? 'active' : ''}`}
                  >
                    {mediaType === 'tv' && (
                      <motion.span
                        layoutId="media-pill"
                        className="segmented-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      />
                    )}
                    <IconTv size={17} />
                    Seriály
                  </button>
                </div>
              </div>

              {/* Similar to movies/shows (optional, up to 3 seeds) */}
              <section className="section-block">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
                  <span className="section-heading">
                    Podobné {mediaType === 'tv' ? 'seriálům' : 'filmům'}
                  </span>
                  <span className="section-hint tabular">
                    {similarSeeds.length > 0 ? `${similarSeeds.length} / 3 vybráno` : 'Volitelné, až 3'}
                  </span>
                </div>

                {similarSeeds.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: similarSeeds.length < 3 ? 12 : 0 }}>
                    {similarSeeds.map((seed) => (
                      <div
                        key={seed.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 12,
                          padding: 8,
                          borderRadius: 16,
                          background: 'var(--accent-soft)',
                          border: '1px solid var(--accent)',
                        }}
                      >
                        {seed.poster && (
                          <img
                            src={seed.poster}
                            alt={seed.title}
                            style={{ width: 40, height: 56, objectFit: 'cover', borderRadius: 8, flexShrink: 0 }}
                          />
                        )}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontWeight: 600,
                              fontSize: '0.9375rem',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {seed.originalTitle || seed.title}
                          </div>
                          <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginTop: 2 }}>
                            {seed.year ? `${seed.year} · ` : ''}
                            {similarSeeds.length > 1 ? 'Průnik podobných' : 'Hledám podobné tituly'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSimilarSeeds((prev) => prev.filter((s) => s.id !== seed.id))}
                          className="icon-btn"
                          aria-label={`Odebrat ${seed.title}`}
                        >
                          <IconClose size={18} />
                        </button>
                      </div>
                    ))}
                    <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', lineHeight: 1.4, marginTop: 2 }}>
                      Doporučení se řídí podle vybraných titulů. Obecné filtry jsou dočasně skryté.
                    </p>
                  </div>
                )}

                {similarSeeds.length < 3 && (
                  <div style={{ position: 'relative' }}>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <span
                        style={{
                          position: 'absolute',
                          left: 14,
                          color: 'var(--text-muted)',
                          pointerEvents: 'none',
                          display: 'flex',
                        }}
                      >
                        {searchingSimilar ? (
                          <IconLoader size={18} className="spin" />
                        ) : (
                          <IconSearch size={18} />
                        )}
                      </span>
                      <input
                        type="text"
                        className="input-field"
                        value={similarQuery}
                        onChange={(e) => setSimilarQuery(e.target.value)}
                        placeholder={
                          similarSeeds.length > 0
                            ? `Přidat další ${mediaType === 'tv' ? 'seriál' : 'film'} (${similarSeeds.length}/3)…`
                            : mediaType === 'tv'
                              ? 'Napiš seriál (např. Breaking Bad, Dark)…'
                              : 'Napiš film (např. Interstellar, Inception)…'
                        }
                        style={{ paddingLeft: 42, paddingRight: similarQuery ? 44 : 14 }}
                      />
                      {similarQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setSimilarQuery('');
                            setSimilarResults([]);
                          }}
                          aria-label="Vymazat hledání"
                          style={{
                            position: 'absolute',
                            right: 0,
                            width: 44,
                            height: 44,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: 'var(--text-muted)',
                          }}
                        >
                          <IconClose size={18} />
                        </button>
                      )}
                    </div>

                    {similarResults.length > 0 && (
                      <div
                        style={{
                          position: 'relative',
                          zIndex: 30,
                          marginTop: 8,
                          borderRadius: 16,
                          background: 'var(--surface)',
                          border: '1px solid var(--separator)',
                          boxShadow: 'var(--shadow-soft)',
                          maxHeight: 280,
                          overflowY: 'auto',
                        }}
                      >
                        {similarResults.map((item, idx) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setSimilarSeeds((prev) =>
                                prev.length >= 3 || prev.some((s) => s.id === item.id)
                                  ? prev
                                  : [
                                      ...prev,
                                      {
                                        id: item.id,
                                        title: item.title,
                                        originalTitle: item.originalTitle,
                                        mediaType: item.mediaType,
                                        year: item.year,
                                        poster: item.poster,
                                      },
                                    ]
                              );
                              setSimilarQuery('');
                              setSimilarResults([]);
                            }}
                            style={{
                              width: '100%',
                              minHeight: 56,
                              padding: '8px 12px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 12,
                              textAlign: 'left',
                              borderTop: idx === 0 ? 'none' : '1px solid var(--separator)',
                            }}
                          >
                            <img
                              src={item.poster}
                              alt={item.title}
                              style={{ width: 32, height: 48, objectFit: 'cover', borderRadius: 6, flexShrink: 0 }}
                            />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div
                                style={{
                                  fontWeight: 600,
                                  fontSize: '0.9375rem',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                }}
                              >
                                {item.originalTitle || item.title}
                              </div>
                              <div
                                className="tabular"
                                style={{
                                  fontSize: '0.8125rem',
                                  color: 'var(--text-muted)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 8,
                                }}
                              >
                                {item.year ? <span>{item.year}</span> : null}
                                {item.rating > 0 && (
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--gold)' }}>
                                    <IconStar size={12} filled />
                                    {item.rating.toFixed(1)}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </section>

              {similarSeeds.length > 0 ? (
                <section className="section-block">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <span className="section-heading">
                      {solo ? 'Počet vybraných tipů' : 'Cíl společných matchů'}
                    </span>
                    <span className="tabular" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                      {targetMatches}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    step={1}
                    value={targetMatches}
                    onChange={(e) => setTargetMatches(Number(e.target.value))}
                    style={{ width: '100%' }}
                  />
                </section>
              ) : (
                <>
                  {/* Genres */}
                  <section className="section-block">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
                      <span className="section-heading">Žánry</span>
                      {genres.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setGenres([]);
                            setSelectedMoodIds([]);
                          }}
                          style={{
                            minHeight: 32,
                            padding: '0 4px',
                            fontSize: '0.8125rem',
                            color: 'var(--accent)',
                            fontWeight: 600,
                          }}
                        >
                          Vymazat ({genres.length})
                        </button>
                      )}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {genreList.length === 0 ? (
                        <>
                          <div className="skeleton" style={{ width: 88, height: 44, borderRadius: 999 }} />
                          <div className="skeleton" style={{ width: 104, height: 44, borderRadius: 999 }} />
                          <div className="skeleton" style={{ width: 76, height: 44, borderRadius: 999 }} />
                          <div className="skeleton" style={{ width: 96, height: 44, borderRadius: 999 }} />
                        </>
                      ) : (
                        genreList.map((g) => {
                          const active = genres.includes(g.id);
                          return (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() => toggleItem(genres, g.id, setGenres)}
                              className={`chip ${active ? 'active' : ''}`}
                            >
                              {g.name}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </section>

                  {/* Atmosphere / Moods */}
                  {availableMoods.length > 0 && (
                    <section className="section-block">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
                        <span className="section-heading">Atmosféra a podžánr</span>
                        {selectedMoodIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedMoodIds([])}
                            style={{
                              minHeight: 32,
                              padding: '0 4px',
                              fontSize: '0.8125rem',
                              color: 'var(--accent)',
                              fontWeight: 600,
                            }}
                          >
                            Vymazat ({selectedMoodIds.length})
                          </button>
                        )}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {availableMoods.map((m) => {
                          const active = selectedMoodIds.includes(m.id);
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => toggleMood(m.id)}
                              className={`chip ${active ? 'active' : ''}`}
                            >
                              {m.name}
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* Advanced Filters Accordion */}
                  <section className="section-block">
                    <button
                      type="button"
                      onClick={() => setShowAdvanced((v) => !v)}
                      style={{
                        width: '100%',
                        minHeight: 44,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: '0.9375rem' }}>
                        <IconSliders size={18} color="var(--text-muted)" />
                        Další filtry
                        {advancedCount > 0 && (
                          <span
                            className="tabular"
                            style={{
                              padding: '2px 8px',
                              borderRadius: 999,
                              background: 'var(--accent-soft)',
                              color: 'var(--accent)',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                            }}
                          >
                            {advancedCount}
                          </span>
                        )}
                      </span>
                      <IconChevronDown
                        size={18}
                        color="var(--text-muted)"
                        style={{
                          transform: showAdvanced ? 'rotate(180deg)' : 'rotate(0deg)',
                          transition: 'transform 0.2s ease',
                        }}
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {showAdvanced && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.22, ease: 'easeInOut' }}
                          style={{ overflow: 'hidden' }}
                        >
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 20, paddingTop: 16 }}>
                            {/* Streaming providers */}
                            {meta?.providers && meta.providers.length > 0 && (
                              <div>
                                <div className="section-heading" style={{ marginBottom: 8 }}>
                                  Streamovací služby
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                  {meta.providers.map((p) => {
                                    const active = providers.includes(p.id);
                                    return (
                                      <button
                                        key={p.id}
                                        type="button"
                                        onClick={() => toggleItem(providers, p.id, setProviders)}
                                        className={`chip ${active ? 'active' : ''}`}
                                      >
                                        {p.name}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {/* Original Language */}
                            {meta?.languages && meta.languages.length > 0 && (
                              <div>
                                <div className="section-heading" style={{ marginBottom: 8 }}>
                                  Jazyk originálu
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                  {meta.languages.map((lang) => {
                                    const active = originalLanguage === lang.code;
                                    return (
                                      <button
                                        key={lang.code || 'all'}
                                        type="button"
                                        onClick={() => setOriginalLanguage(lang.code)}
                                        className={`chip ${active ? 'active' : ''}`}
                                      >
                                        {lang.name}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {/* Sort */}
                            <div>
                              <div className="section-heading" style={{ marginBottom: 8 }}>
                                Řazení
                              </div>
                              <div className="segmented" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
                                {(
                                  [
                                    { value: 'popularity.desc', label: 'Populární' },
                                    { value: 'vote_average.desc', label: 'Nejlépe hodn.' },
                                    { value: 'date.desc', label: 'Nejnovější' },
                                  ] as const
                                ).map((opt) => (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => setSortBy(opt.value)}
                                    className={`segmented-btn ${sortBy === opt.value ? 'active' : ''}`}
                                    style={{ fontSize: '0.8125rem' }}
                                  >
                                    {sortBy === opt.value && (
                                      <motion.span
                                        layoutId="sort-pill"
                                        className="segmented-pill"
                                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                                      />
                                    )}
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Year Range */}
                            <div>
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                                <div>
                                  <label htmlFor="filter-year-from" className="section-hint" style={{ display: 'block', marginBottom: 6 }}>
                                    Rok od
                                  </label>
                                  <input
                                    id="filter-year-from"
                                    type="text"
                                    inputMode="numeric"
                                    className="input-field tabular"
                                    value={minYearText}
                                    onChange={(e) => setMinYearText(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
                                    placeholder="2010"
                                  />
                                </div>
                                <div>
                                  <label htmlFor="filter-year-to" className="section-hint" style={{ display: 'block', marginBottom: 6 }}>
                                    Rok do
                                  </label>
                                  <input
                                    id="filter-year-to"
                                    type="text"
                                    inputMode="numeric"
                                    className="input-field tabular"
                                    value={maxYearText}
                                    onChange={(e) => setMaxYearText(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
                                    placeholder="2026"
                                  />
                                </div>
                              </div>
                              {minYearText.length === 4 && maxYearText.length === 4 && Number(minYearText) > Number(maxYearText) && (
                                <p role="alert" style={{ marginTop: 6, fontSize: 12, fontWeight: 600, color: 'var(--pass)' }}>
                                  Rok od nemůže být větší než rok do.
                                </p>
                              )}
                            </div>

                            {/* Min Rating */}
                            <div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                                <label htmlFor="filter-min-rating" className="section-heading">Minimální hodnocení</label>
                                <span className="tabular" style={{ fontWeight: 700, color: 'var(--gold)' }}>
                                  {minRating.toFixed(1)}
                                </span>
                              </div>
                              <input
                                id="filter-min-rating"
                                type="range"
                                min={0}
                                max={8.5}
                                step={0.5}
                                value={minRating}
                                onChange={(e) => setMinRating(Number(e.target.value))}
                                style={{ width: '100%' }}
                              />
                            </div>

                            {/* End Mode */}
                            <div>
                              <div className="section-heading" style={{ marginBottom: 8 }}>
                                Kdy ukončit výběr
                              </div>
                              <div className="segmented" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 12 }}>
                                <button
                                  type="button"
                                  onClick={() => setEndMode('matches')}
                                  className={`segmented-btn ${endMode === 'matches' ? 'active' : ''}`}
                                >
                                  {endMode === 'matches' && (
                                    <motion.span
                                      layoutId="endmode-pill"
                                      className="segmented-pill"
                                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                                    />
                                  )}
                                  {solo ? 'Počet tipů' : 'Počet matchů'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEndMode('deck')}
                                  className={`segmented-btn ${endMode === 'deck' ? 'active' : ''}`}
                                >
                                  {endMode === 'deck' && (
                                    <motion.span
                                      layoutId="endmode-pill"
                                      className="segmented-pill"
                                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                                    />
                                  )}
                                  Počet karet
                                </button>
                              </div>

                              {endMode === 'matches' ? (
                                <div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                                    <span className="section-hint">
                                      {solo ? 'Cíl vybraných tipů' : 'Cíl společných matchů'}
                                    </span>
                                    <span className="tabular" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                                      {targetMatches}
                                    </span>
                                  </div>
                                  <input
                                    type="range"
                                    min={1}
                                    max={10}
                                    step={1}
                                    value={targetMatches}
                                    onChange={(e) => setTargetMatches(Number(e.target.value))}
                                    style={{ width: '100%' }}
                                  />
                                </div>
                              ) : (
                                <div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                                    <span className="section-hint">Počet karet v balíčku</span>
                                    <span className="tabular" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                                      {deckSize}
                                    </span>
                                  </div>
                                  <input
                                    type="range"
                                    min={5}
                                    max={40}
                                    step={5}
                                    value={deckSize}
                                    onChange={(e) => setDeckSize(Number(e.target.value))}
                                    style={{ width: '100%' }}
                                  />
                                </div>
                              )}
                            </div>

                            {advancedCount > 0 && (
                              <button
                                type="button"
                                onClick={resetAdvanced}
                                className="btn-secondary"
                                style={{ width: '100%' }}
                              >
                                <IconRotateCcw size={16} />
                                Obnovit výchozí filtry
                              </button>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </section>
                </>
              )}

              {/* Include already watched toggle */}
              <section className="section-block" style={{ paddingBottom: 16 }}>
                <button
                  type="button"
                  onClick={() => setIncludeWatched((v) => !v)}
                  style={{
                    width: '100%',
                    minHeight: 44,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 500, fontSize: '0.9375rem', color: 'var(--text)' }}>
                    {includeWatched ? (
                      <IconEye size={18} color="var(--accent)" />
                    ) : (
                      <IconEyeOff size={18} color="var(--text-muted)" />
                    )}
                    Zahrnout i už viděné
                  </span>
                  <span
                    className="tabular"
                    style={{
                      padding: '4px 12px',
                      borderRadius: 999,
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                      background: includeWatched ? 'var(--accent-soft)' : 'var(--surface-2)',
                      color: includeWatched ? 'var(--accent)' : 'var(--text-muted)',
                    }}
                  >
                    {includeWatched ? 'Ano' : 'Ne'}
                    {watchedCount > 0 ? ` (${watchedCount})` : ''}
                  </span>
                </button>
              </section>

              {/* Sticky thumb-zone primary CTA with live movie count */}
              <div
                style={{
                  position: 'sticky',
                  bottom: 0,
                  zIndex: 20,
                  marginTop: 'auto',
                  marginLeft: -16,
                  marginRight: -16,
                  marginBottom: -16,
                  padding: '12px 16px max(16px, env(safe-area-inset-bottom))',
                  background: 'var(--surface-elevated)',
                  backdropFilter: 'blur(20px)',
                  WebkitBackdropFilter: 'blur(20px)',
                  borderTop: '1px solid var(--separator)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div
                  className="tabular"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    fontSize: '0.8125rem',
                    fontWeight: 500,
                    color: matchingCount === 0 ? 'var(--pass)' : 'var(--text-muted)',
                    minHeight: 20,
                  }}
                >
                  {counting && <IconLoader size={14} className="spin" />}
                  <span>{countLabel}</span>
                </div>

                <motion.button
                  whileTap={{ scale: 0.985 }}
                  type="button"
                  className="btn-primary"
                  disabled={loading || matchingCount === 0}
                  onClick={handleSubmitCreate}
                >
                  {loading ? (
                    <>
                      <IconLoader size={18} className="spin" />
                      Připravuji výběr…
                    </>
                  ) : solo ? (
                    'Začít vybírat'
                  ) : (
                    'Vytvořit místnost a QR kód'
                  )}
                </motion.button>
              </div>
            </motion.div>
          )}

          {tab === 'join' && (
            <motion.div
              key="join"
              custom={tabDir}
              variants={tabVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: 24,
                padding: '16px 0 32px',
              }}
            >
              <div style={{ textAlign: 'center' }}>
                <h2 style={{ fontSize: '1.375rem', fontWeight: 700 }}>Připojit se k partnerovi</h2>
                <p style={{ fontSize: '0.9375rem', color: 'var(--text-muted)', marginTop: 8 }}>
                  Naskenuj QR kód z jeho telefonu, nebo opiš 6místný kód místnosti.
                </p>
              </div>

              <motion.button
                whileTap={{ scale: 0.98 }}
                type="button"
                className="btn-primary"
                onClick={handleOpenScanner}
              >
                <IconQrCode size={20} />
                Naskenovat QR kód
              </motion.button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: 'var(--text-tertiary)', fontSize: '0.8125rem' }}>
                <div style={{ flex: 1, height: 1, background: 'var(--separator)' }} />
                <span>nebo zadej kód</span>
                <div style={{ flex: 1, height: 1, background: 'var(--separator)' }} />
              </div>

              <form onSubmit={handleSubmitJoin} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <input
                  type="text"
                  className="input-code"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                  placeholder="ABC123"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                />
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  className="btn-secondary"
                  style={{ width: '100%', minHeight: 52 }}
                  disabled={loading || joinCode.trim().length < 4}
                >
                  {loading ? (
                    <>
                      <IconLoader size={18} className="spin" />
                      Připojuji…
                    </>
                  ) : (
                    'Připojit se k místnosti'
                  )}
                </motion.button>
              </form>
            </motion.div>
          )}

          {tab === 'history' && (
            <motion.div
              key="history"
              custom={tabDir}
              variants={tabVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              style={{ display: 'flex', flexDirection: 'column', gap: 16, flex: 1 }}
            >
              {history.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div className="segmented" style={{ gridTemplateColumns: '1fr 1fr 1fr', flex: 1 }}>
                    {(
                      [
                        { key: 'all', label: 'Vše' },
                        { key: 'couple', label: 'Ve dvou' },
                        { key: 'solo', label: 'Sólo' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setHistoryFilter(opt.key)}
                        className={`segmented-btn ${historyFilter === opt.key ? 'active' : ''}`}
                      >
                        {historyFilter === opt.key && (
                          <motion.span
                            layoutId="history-filter-pill"
                            className="segmented-pill"
                            transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                          />
                        )}
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmClearHistory(true)}
                    className="icon-btn"
                    aria-label="Smazat celou historii"
                    title="Smazat vše"
                  >
                    <IconTrash size={18} color="var(--pass)" />
                  </button>
                </div>
              )}

              {watchedCount > 0 && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '12px 16px',
                    borderRadius: 16,
                    background: 'var(--surface)',
                    border: '1px solid var(--separator-subtle)',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                    <IconEye size={17} />
                    <span>
                      Už viděné: <strong className="tabular" style={{ color: 'var(--text)' }}>{watchedCount}</strong>
                    </span>
                  </span>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ minHeight: 36, padding: '4px 12px', fontSize: '0.8125rem' }}
                    onClick={() => {
                      clearWatched();
                      setWatchedCount(0);
                      onNotify('Seznam viděných filmů vymazán');
                    }}
                  >
                    Vymazat
                  </button>
                </div>
              )}

              {filteredHistory.length === 0 ? (
                <div
                  style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    padding: '48px 16px',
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
                    <IconHistory size={24} />
                  </div>
                  <div style={{ fontWeight: 600, fontSize: '1.0625rem' }}>
                    {history.length === 0 ? 'Historie je zatím prázdná' : 'V tomto filtru nic není'}
                  </div>
                  <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', maxWidth: 260 }}>
                    {history.length === 0
                      ? 'Jakmile najdeš první matche, uloží se sem přehledně i s odkazem na detail.'
                      : 'Zkus přepnout filtr na Vše.'}
                  </p>
                  {history.length === 0 && (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setTab('create')}
                      style={{ marginTop: 8 }}
                    >
                      Vytvořit první výběr
                    </button>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {filteredHistory.map((entry, entryIdx) => (
                    <div
                      key={entry.id}
                      style={{
                        padding: '16px 0',
                        borderTop: entryIdx === 0 ? 'none' : '1px solid var(--separator)',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          marginBottom: 12,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              padding: '4px 10px',
                              borderRadius: 999,
                              background: entry.solo ? 'var(--surface-2)' : 'var(--accent-soft)',
                              color: entry.solo ? 'var(--text-muted)' : 'var(--accent)',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                            }}
                          >
                            {entry.solo ? <IconUser size={13} /> : <IconUsers size={13} />}
                            {entry.solo ? 'Sólo' : `Ve dvou · ${entry.id}`}
                          </span>
                          <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                            {formatDate(entry.updatedAt)}
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <button
                            type="button"
                            onClick={() => handleCopyHistoryEntry(entry)}
                            className="icon-btn"
                            aria-label="Zkopírovat seznam"
                          >
                            {copiedEntryId === entry.id ? (
                              <IconCheck size={17} color="var(--like)" />
                            ) : (
                              <IconCopy size={17} />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteEntry(entry.id)}
                            className="icon-btn"
                            aria-label="Smazat záznam"
                          >
                            <IconTrash size={17} color="var(--text-muted)" />
                          </button>
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {entry.matches.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() =>
                              setDetailMovie({
                                ...m,
                                overview: '',
                                backdrop: null,
                                genreIds: [],
                                genres: [],
                                providers: [],
                                trailerKey: null,
                              })
                            }
                            style={{
                              width: '100%',
                              minHeight: 56,
                              padding: '6px 8px',
                              borderRadius: 12,
                              display: 'flex',
                              alignItems: 'center',
                              gap: 12,
                              textAlign: 'left',
                              background: 'var(--surface)',
                              border: '1px solid var(--separator-subtle)',
                            }}
                          >
                            <img
                              src={m.poster}
                              alt={m.originalTitle || m.title}
                              style={{ width: 36, height: 52, objectFit: 'cover', borderRadius: 8, flexShrink: 0 }}
                            />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div
                                style={{
                                  fontWeight: 600,
                                  fontSize: '0.9375rem',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                }}
                              >
                                {m.originalTitle || m.title}
                              </div>
                              <div
                                className="tabular"
                                style={{
                                  fontSize: '0.8125rem',
                                  color: 'var(--text-muted)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 8,
                                  marginTop: 2,
                                }}
                              >
                                <span>{m.year || '—'}</span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: 'var(--gold)' }}>
                                  <IconStar size={12} filled />
                                  {m.rating.toFixed(1)}
                                </span>
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Lazy QR Scanner Modal */}
      {scannerMounted &&
        createPortal(
          <Suspense fallback={null}>
            <QrScannerModal
              open={showScanner}
              onScanCode={(code) => {
                setShowScanner(false);
                setJoinCode(code);
                onJoin(code);
              }}
              onClose={() => setShowScanner(false)}
            />
          </Suspense>,
          document.body
        )}

      <MovieDetailModal
        movie={detailMovie}
        providersMeta={meta?.providers || []}
        onClose={() => setDetailMovie(null)}
      />

      <ConfirmDialog
        open={confirmClearHistory}
        title="Smazat celou historii?"
        description="Všechny uložené matche a sólo výběry budou trvale odstraněny."
        confirmLabel="Smazat vše"
        cancelLabel="Zrušit"
        destructive
        onConfirm={() => {
          clearHistory();
          setHistory([]);
          setConfirmClearHistory(false);
          onNotify('Historie smazána');
        }}
        onCancel={() => setConfirmClearHistory(false)}
      />
    </div>
  );
}
