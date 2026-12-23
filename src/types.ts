export interface ProviderMeta {
  id: number;
  name: string;
  color: string;
  short: string;
}

export interface GenreMeta {
  id: number;
  name: string;
}

export interface LanguageMeta {
  code: string;
  name: string;
}

export interface MoodMeta {
  id: string;
  name: string;
  keywords: string;
}

export interface MetaResponse {
  mode: 'tmdb' | 'demo';
  store: 'redis' | 'memory';
  providers: ProviderMeta[];
  movieGenres: GenreMeta[];
  tvGenres: GenreMeta[];
  languages: LanguageMeta[];
  moods: Record<string, MoodMeta[]>;
}

export interface SimilarSeed {
  id: number;
  title: string;
  originalTitle?: string;
  year?: number;
  poster?: string;
  mediaType: 'movie' | 'tv';
}

export interface SearchResultItem {
  id: number;
  mediaType: 'movie' | 'tv';
  title: string;
  originalTitle: string;
  year: number;
  rating: number;
  poster: string;
}

export interface RoomFilters {
  mediaType: 'movie' | 'tv';
  providers: number[];
  genres: number[];
  keywords: string[];
  minYear: number;
  maxYear: number;
  minRating: number;
  originalLanguage: string;
  sortBy: 'popularity.desc' | 'vote_average.desc' | 'date.desc';
  similarTo?: { id: number; title: string; mediaType: 'movie' | 'tv' } | null;
  similarToList?: { id: number; title: string; mediaType: 'movie' | 'tv' }[];
  includeWatched?: boolean;
}

export interface MovieItem {
  id: number;
  mediaType: 'movie' | 'tv';
  title: string;
  originalTitle: string;
  year: number;
  rating: number;
  overview: string;
  poster: string;
  backdrop: string | null;
  genreIds: number[];
  genres: string[];
  providers: number[];
  trailerKey: string | null;
}

export interface CastMember {
  name: string;
  character: string;
}

export interface MovieDetails {
  id: number;
  mediaType: 'movie' | 'tv';
  overview: string;
  backdrop?: string | null;
  providers: number[];
  trailerKey: string | null;
  runtime: number | null;
  seasons?: number | null;
  director?: string | null;
  cast?: CastMember[];
  imdbId?: string | null;
}

export interface RoomState {
  code: string;
  solo: boolean;
  status: 'waiting' | 'swiping' | 'completed';
  endMode: 'matches' | 'deck';
  deckSize: number;
  swipedCount: number;
  filters: RoomFilters;
  targetMatches: number;
  mode: 'tmdb' | 'demo';
  page: number;
  totalPages: number;
  playerId: string;
  isHost: boolean;
  partnerJoined: boolean;
  partnerOnline: boolean;
  partnerSwipedCount: number;
  canUndo: boolean;
  remainingMovies: MovieItem[];
  totalLoadedMovies: number;
  matches: MovieItem[];
  randomPickId: number | null;
  newMatch?: MovieItem | null;
}
