export type GameStatus =
  | 'Backlog'
  | 'Running'
  | 'Paused'
  | 'Dropped'
  | 'Story'
  | 'HundredPercent';

export interface PlatformSummary {
  id: number;
  name: string;
  manufacturer: string | null;
  abbreviation: string | null;
}

export interface Platform extends PlatformSummary {
  gameCount: number;
}

export interface SavePlatformPayload {
  name: string;
  manufacturer: string | null;
  abbreviation: string | null;
}

export interface CompanySummary {
  id: number;
  name: string;
  isStudio: boolean;
  isPublisher: boolean;
  country: string | null;
}

export interface Company extends CompanySummary {
  gameCount: number;
}

export interface SaveCompanyPayload {
  name: string;
  isStudio: boolean;
  isPublisher: boolean;
  country: string | null;
}

export interface Game {
  id: number;
  title: string;
  status: GameStatus;
  startDate: string | null;
  endDate: string | null;
  platform: PlatformSummary | null;
  studio: CompanySummary | null;
  publisher: CompanySummary | null;
  releaseYear: number | null;
  genre: string | null;
  coverImageUrl: string | null;
  playtimeHours: number | null;
  rating: number | null;
  notes: string | null;
  hallOfFameRank: number | null;
  createdAtUtc: string;
  updatedAtUtc: string;
  igdbId: number | null;
  hasCoverBlob: boolean;
}

export interface SaveGamePayload {
  title: string;
  status: GameStatus;
  startDate: string | null;
  endDate: string | null;
  platformId: number | null;
  studioId: number | null;
  publisherId: number | null;
  releaseYear: number | null;
  genre: string | null;
  coverImageUrl: string | null;
  playtimeHours: number | null;
  rating: number | null;
  notes: string | null;
  igdbId?: number | null;
  studioNameToCreate?: string | null;
  publisherNameToCreate?: string | null;
  removeCover?: boolean;
}

export interface IgdbStatus {
  enabled: boolean;
}

export interface IgdbSearchResult {
  igdbId: number;
  title: string;
  releaseYear: number | null;
  coverThumbnailUrl: string | null;
  categoryLabel: string | null;
  platforms: string[];
  genres: string[];
}

export interface IgdbCompanySuggestion {
  name: string;
  matchedCompanyId: number | null;
  matchedAsRole: boolean;
}

export interface IgdbPlatformSuggestion {
  name: string;
  abbreviation: string | null;
  matchedPlatformId: number | null;
}

export interface IgdbGameDetails {
  igdbId: number;
  title: string;
  releaseYear: number | null;
  genre: string | null;
  coverImageUrl: string | null;
  studios: IgdbCompanySuggestion[];
  publishers: IgdbCompanySuggestion[];
  platforms: IgdbPlatformSuggestion[];
}

export interface PromoteToTimelinePayload {
  status: Exclude<GameStatus, 'Backlog'>;
  startDate: string;
  endDate: string | null;
  platformId: number | null;
}

export interface HallOfFameSlot {
  rank: 1 | 2 | 3;
  game: Game | null;
}

export type GameScope = 'timeline' | 'backlog' | 'all';

export interface GameQueryParams {
  scope?: GameScope;
  status?: GameStatus | '';
  platformId?: number | '';
  search?: string;
  sortOrder?: 'desc' | 'asc';
}

export const TIMELINE_STATUSES: Exclude<GameStatus, 'Backlog'>[] = [
  'Running',
  'Paused',
  'Dropped',
  'Story',
  'HundredPercent',
];

export const ALL_STATUSES: GameStatus[] = ['Backlog', ...TIMELINE_STATUSES];

export const STATUS_META: Record<
  GameStatus,
  { label: string; badgeClass: string; description: string }
> = {
  Backlog: {
    label: 'Backlog',
    badgeClass: 'badge-ghost',
    description: 'Auf der Wunschliste / noch nicht gestartet',
  },
  Running: {
    label: 'Laufend',
    badgeClass: 'badge-info',
    description: 'Wird aktuell aktiv gespielt',
  },
  Paused: {
    label: 'Pausiert',
    badgeClass: 'badge-warning',
    description: 'Vorübergehend pausiert',
  },
  Dropped: {
    label: 'Abgebrochen',
    badgeClass: 'badge-error',
    description: 'Vorzeitig beendet / abgebrochen',
  },
  Story: {
    label: 'Story',
    badgeClass: 'badge-primary',
    description: 'Hauptstory abgeschlossen',
  },
  HundredPercent: {
    label: '100%',
    badgeClass: 'badge-success',
    description: 'Vollständig komplettiert (100%)',
  },
};

export function isTimelineStatus(status: GameStatus): boolean {
  return status !== 'Backlog';
}

export function formatDateDe(isoDate: string | null): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export function formatDateRange(startDate: string | null, endDate: string | null): string {
  if (!startDate && !endDate) return 'Noch nicht gestartet';
  if (startDate && endDate) {
    return startDate === endDate
      ? formatDateDe(startDate)
      : `${formatDateDe(startDate)} – ${formatDateDe(endDate)}`;
  }
  if (startDate) return `seit ${formatDateDe(startDate)}`;
  return `bis ${formatDateDe(endDate)}`;
}

export function todayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
