import { useEffect, useRef, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { api } from '../api/client';
import type { IgdbGameDetails, IgdbSearchResult } from '../types/models';
import { GameCover } from './GameVisuals';

interface IgdbSearchPanelProps {
  initialQuery?: string;
  onSelectDetails: (details: IgdbGameDetails) => void;
  compact?: boolean;
}

export function IgdbSearchPanel({
  initialQuery = '',
  onSelectDetails,
  compact = false,
}: IgdbSearchPanelProps) {
  const [query, setQuery] = useState(initialQuery);
  const [mainGamesOnly, setMainGamesOnly] = useState(false);
  const [results, setResults] = useState<IgdbSearchResult[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const requestCounterRef = useRef(0);

  const runSearch = async (term: string, onlyMain: boolean) => {
    const trimmed = term.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setHasSearched(false);
      setError(null);
      return;
    }

    const requestId = ++requestCounterRef.current;
    setSearching(true);
    setError(null);

    try {
      const data = await api.igdb.search(trimmed, onlyMain);
      if (requestId !== requestCounterRef.current) return;
      setResults(data);
      setHasSearched(true);
    } catch (err) {
      if (requestId !== requestCounterRef.current) return;
      setError(err instanceof Error ? err.message : 'IGDB-Suche fehlgeschlagen.');
      setResults([]);
      setHasSearched(true);
    } finally {
      if (requestId === requestCounterRef.current) {
        setSearching(false);
      }
    }
  };

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return;
    }

    const handle = window.setTimeout(() => {
      void runSearch(trimmed, mainGamesOnly);
    }, 350);

    return () => window.clearTimeout(handle);
  }, [query, mainGamesOnly]);

  const handleSelect = async (igdbId: number) => {
    setLoadingId(igdbId);
    setError(null);
    try {
      const details = await api.igdb.getDetails(igdbId);
      onSelectDetails(details);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Spieldetails konnten nicht von IGDB geladen werden.');
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div
      className={`rounded-xl border border-primary/30 bg-base-200/70 ${
        compact ? 'p-3 space-y-2.5' : 'p-4 space-y-3'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold text-primary flex items-center gap-1.5">
          <Search className="w-3.5 h-3.5" />
          <span>Spiel über IGDB suchen</span>
        </div>
        <label className="label cursor-pointer gap-2 py-0 text-xs">
          <input
            type="checkbox"
            className="checkbox checkbox-xs checkbox-primary"
            checked={mainGamesOnly}
            onChange={(e) => setMainGamesOnly(e.target.checked)}
          />
          <span>Nur Hauptspiele</span>
        </label>
      </div>

      <div className="flex gap-2">
        <label className="input input-sm flex items-center gap-2 flex-1">
          <Search className="w-4 h-4 opacity-60 shrink-0" />
          <input
            type="text"
            className="grow"
            placeholder="Spieletitel eingeben (z. B. Elden Ring, Hollow Knight)..."
            value={query}
            onChange={(e) => {
              const nextValue = e.target.value;
              setQuery(nextValue);
              if (nextValue.trim().length < 2) {
                requestCounterRef.current++;
                setResults([]);
                setHasSearched(false);
                setError(null);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void runSearch(query, mainGamesOnly);
              }
            }}
          />
          {searching && <span className="loading loading-spinner loading-xs text-primary" />}
        </label>
        <button
          type="button"
          className="btn btn-sm btn-primary"
          disabled={searching || query.trim().length < 2}
          onClick={() => void runSearch(query, mainGamesOnly)}
        >
          Suchen
        </button>
      </div>

      {error && (
        <div role="alert" className="alert alert-error py-2 text-xs">
          <span>{error}</span>
        </div>
      )}

      {results.length > 0 && (
        <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
          {results.map((item) => {
            const isLoading = loadingId === item.igdbId;
            return (
              <div
                key={item.igdbId}
                className="flex items-center gap-3 p-2 rounded-lg bg-base-100 border border-base-300 hover:border-primary/50 transition-colors"
              >
                <GameCover
                  title={item.title}
                  coverImageUrl={item.coverThumbnailUrl}
                  className="w-10 h-14"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-sm truncate">{item.title}</span>
                    {item.releaseYear && (
                      <span className="badge badge-ghost badge-xs">{item.releaseYear}</span>
                    )}
                    {item.categoryLabel && (
                      <span className="badge badge-outline badge-xs">{item.categoryLabel}</span>
                    )}
                  </div>
                  {item.platforms.length > 0 && (
                    <div className="text-[11px] opacity-70 truncate mt-0.5">
                      {item.platforms.slice(0, 4).join(', ')}
                      {item.platforms.length > 4 ? ` +${item.platforms.length - 4}` : ''}
                    </div>
                  )}
                  {item.genres.length > 0 && (
                    <div className="text-[11px] opacity-60 truncate">
                      {item.genres.slice(0, 3).join(', ')}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-xs btn-primary gap-1 shrink-0"
                  disabled={loadingId !== null}
                  onClick={() => void handleSelect(item.igdbId)}
                >
                  {isLoading ? (
                    <span className="loading loading-spinner loading-xs" />
                  ) : (
                    <Download className="w-3 h-3" />
                  )}
                  Übernehmen
                </button>
              </div>
            );
          })}
        </div>
      )}

      {hasSearched && !searching && !error && results.length === 0 && (
        <div className="text-xs opacity-70 text-center py-2">
          Keine Treffer bei IGDB für „{query.trim()}“ gefunden.
        </div>
      )}
    </div>
  );
}
