import { useRef, useState } from 'react';
import { Download, Hash } from 'lucide-react';
import { api } from '../api/client';
import type { IgdbGameDetails } from '../types/models';
import { GameCover } from './GameVisuals';

interface IgdbIdLookupPanelProps {
  initialIgdbId?: number | null;
  onSelectDetails: (details: IgdbGameDetails) => void;
  compact?: boolean;
}

function parseIgdbId(raw: string): number | null {
  const cleaned = raw.trim().replace(/^#/, '').trim();
  if (!/^\d+$/.test(cleaned)) {
    return null;
  }

  const parsed = Number(cleaned);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return null;
  }

  return parsed;
}

export function IgdbIdLookupPanel({
  initialIgdbId = null,
  onSelectDetails,
  compact = false,
}: IgdbIdLookupPanelProps) {
  const [inputValue, setInputValue] = useState(
    initialIgdbId != null && initialIgdbId > 0 ? String(initialIgdbId) : ''
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<IgdbGameDetails | null>(null);

  const requestCounterRef = useRef(0);

  const runLookup = async () => {
    const parsedId = parseIgdbId(inputValue);
    if (parsedId === null) {
      setError('Bitte gib eine gültige numerische IGDB-ID ein (z. B. 119133).');
      setResult(null);
      return;
    }

    const requestId = ++requestCounterRef.current;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const details = await api.igdb.getDetails(parsedId);
      if (requestId !== requestCounterRef.current) return;
      setResult(details);
    } catch (err) {
      if (requestId !== requestCounterRef.current) return;
      setError(
        err instanceof Error
          ? err.message
          : `Spiel mit IGDB-ID #${parsedId} konnte nicht geladen werden.`
      );
      setResult(null);
    } finally {
      if (requestId === requestCounterRef.current) {
        setLoading(false);
      }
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
          <Hash className="w-3.5 h-3.5" />
          <span>Spiel direkt per IGDB-ID abrufen</span>
        </div>
        <span className="text-[11px] opacity-60">z. B. 119133</span>
      </div>

      <div className="flex gap-2">
        <label className="input input-sm flex items-center gap-2 flex-1">
          <Hash className="w-4 h-4 opacity-60 shrink-0" />
          <input
            type="text"
            inputMode="numeric"
            className="grow"
            placeholder="IGDB-ID eingeben (z. B. 119133 oder #119133)..."
            value={inputValue}
            onChange={(e) => {
              setInputValue(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void runLookup();
              }
            }}
          />
          {loading && <span className="loading loading-spinner loading-xs text-primary" />}
        </label>
        <button
          type="button"
          className="btn btn-sm btn-primary"
          disabled={loading || !inputValue.trim()}
          onClick={() => void runLookup()}
        >
          Suchen
        </button>
      </div>

      {error && (
        <div role="alert" className="alert alert-error py-2 text-xs">
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="flex items-center gap-3 p-2.5 rounded-lg bg-base-100 border border-base-300">
          <GameCover
            title={result.title}
            coverImageUrl={result.coverImageUrl}
            className="w-12 h-16"
          />
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-sm truncate">{result.title}</span>
              {result.releaseYear && (
                <span className="badge badge-ghost badge-xs">{result.releaseYear}</span>
              )}
              <span className="badge badge-outline badge-xs">#{result.igdbId}</span>
            </div>
            {(result.studios.length > 0 || result.publishers.length > 0) && (
              <div className="text-[11px] opacity-75 truncate">
                {result.studios.length > 0 && (
                  <span>Studio: {result.studios.map((s) => s.name).join(', ')}</span>
                )}
                {result.studios.length > 0 && result.publishers.length > 0 && ' · '}
                {result.publishers.length > 0 && (
                  <span>Publisher: {result.publishers.map((p) => p.name).join(', ')}</span>
                )}
              </div>
            )}
            {result.platforms.length > 0 && (
              <div className="text-[11px] opacity-70 truncate">
                {result.platforms
                  .slice(0, 4)
                  .map((p) => p.name)
                  .join(', ')}
                {result.platforms.length > 4 ? ` +${result.platforms.length - 4}` : ''}
              </div>
            )}
            {result.genre && (
              <div className="text-[11px] opacity-60 truncate">{result.genre}</div>
            )}
          </div>
          <button
            type="button"
            className="btn btn-xs btn-primary gap-1 shrink-0"
            onClick={() => onSelectDetails(result)}
          >
            <Download className="w-3 h-3" />
            Übernehmen
          </button>
        </div>
      )}
    </div>
  );
}
