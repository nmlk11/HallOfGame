import type {
  Company,
  Game,
  GameQueryParams,
  HallOfFameSlot,
  IgdbGameDetails,
  IgdbSearchResult,
  IgdbStatus,
  Platform,
  PromoteToTimelinePayload,
  SaveCompanyPayload,
  SaveGamePayload,
  SavePlatformPayload,
} from '../types/models';

const rawBaseUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;
const API_BASE_URL = (rawBaseUrl?.trim() || 'http://localhost:5119/api').replace(/\/+$/, '');

export function resolveCoverUrl(coverImageUrl: string | null | undefined): string | null {
  if (!coverImageUrl) return null;
  const trimmed = coverImageUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/api/')) {
    return `${API_BASE_URL}${trimmed.slice(4)}`;
  }
  return trimmed;
}

let cachedIgdbStatusPromise: Promise<IgdbStatus> | null = null;

export class ApiError extends Error {
  public readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiError(
      `Die API unter ${API_BASE_URL} ist nicht erreichbar. Bitte prüfe, ob das Backend läuft.`,
      0
    );
  }

  if (!response.ok) {
    let errorMessage = `Anfrage fehlgeschlagen (HTTP ${response.status}).`;
    try {
      const problem = (await response.json()) as {
        detail?: string;
        title?: string;
        errors?: Record<string, string[]>;
      };
      if (problem.detail) {
        errorMessage = problem.detail;
      } else if (problem.errors) {
        const firstFieldErrors = Object.values(problem.errors).flat();
        if (firstFieldErrors.length > 0) {
          errorMessage = firstFieldErrors.join(' ');
        } else if (problem.title) {
          errorMessage = problem.title;
        }
      } else if (problem.title) {
        errorMessage = problem.title;
      }
    } catch {
      // Fallback beibehalten
    }
    throw new ApiError(errorMessage, response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export const api = {
  games: {
    list(params: GameQueryParams = {}): Promise<Game[]> {
      const searchParams = new URLSearchParams();
      if (params.scope) searchParams.set('scope', params.scope);
      if (params.status) searchParams.set('status', params.status);
      if (params.platformId) searchParams.set('platformId', String(params.platformId));
      if (params.search?.trim()) searchParams.set('search', params.search.trim());
      if (params.sortOrder) searchParams.set('sortOrder', params.sortOrder);
      const qs = searchParams.toString();
      return request<Game[]>(`/games${qs ? `?${qs}` : ''}`);
    },
    getById(id: number): Promise<Game> {
      return request<Game>(`/games/${id}`);
    },
    create(payload: SaveGamePayload): Promise<Game> {
      return request<Game>('/games', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    update(id: number, payload: SaveGamePayload): Promise<Game> {
      return request<Game>(`/games/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },
    promoteToTimeline(id: number, payload: PromoteToTimelinePayload): Promise<Game> {
      return request<Game>(`/games/${id}/promote`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },
    delete(id: number): Promise<void> {
      return request<void>(`/games/${id}`, {
        method: 'DELETE',
      });
    },
  },

  hallOfFame: {
    getSlots(): Promise<HallOfFameSlot[]> {
      return request<HallOfFameSlot[]>('/hall-of-fame');
    },
    assignSlot(rank: 1 | 2 | 3, gameId: number | null): Promise<HallOfFameSlot[]> {
      return request<HallOfFameSlot[]>(`/hall-of-fame/${rank}`, {
        method: 'PUT',
        body: JSON.stringify({ gameId }),
      });
    },
  },

  platforms: {
    list(): Promise<Platform[]> {
      return request<Platform[]>('/platforms');
    },
    create(payload: SavePlatformPayload): Promise<Platform> {
      return request<Platform>('/platforms', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    update(id: number, payload: SavePlatformPayload): Promise<Platform> {
      return request<Platform>(`/platforms/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },
    delete(id: number): Promise<void> {
      return request<void>(`/platforms/${id}`, {
        method: 'DELETE',
      });
    },
  },

  companies: {
    list(role?: 'studio' | 'publisher'): Promise<Company[]> {
      const qs = role ? `?role=${role}` : '';
      return request<Company[]>(`/companies${qs}`);
    },
    create(payload: SaveCompanyPayload): Promise<Company> {
      return request<Company>('/companies', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    update(id: number, payload: SaveCompanyPayload): Promise<Company> {
      return request<Company>(`/companies/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },
    delete(id: number): Promise<void> {
      return request<void>(`/companies/${id}`, {
        method: 'DELETE',
      });
    },
  },

  igdb: {
    status(forceRefresh = false): Promise<IgdbStatus> {
      if (!cachedIgdbStatusPromise || forceRefresh) {
        cachedIgdbStatusPromise = request<IgdbStatus>('/integrations/igdb/status').catch(() => {
          cachedIgdbStatusPromise = null;
          return { enabled: false };
        });
      }
      return cachedIgdbStatusPromise;
    },
    search(query: string, mainGamesOnly = false): Promise<IgdbSearchResult[]> {
      const params = new URLSearchParams({ query: query.trim() });
      if (mainGamesOnly) params.set('mainGamesOnly', 'true');
      return request<IgdbSearchResult[]>(`/integrations/igdb/search?${params.toString()}`);
    },
    getDetails(igdbId: number): Promise<IgdbGameDetails> {
      return request<IgdbGameDetails>(`/integrations/igdb/games/${igdbId}`);
    },
  },
};
