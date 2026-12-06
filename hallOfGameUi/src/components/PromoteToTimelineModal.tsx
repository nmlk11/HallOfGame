import { useState, type FormEvent } from 'react';
import { Play, X } from 'lucide-react';
import { api } from '../api/client';
import {
  STATUS_META,
  TIMELINE_STATUSES,
  todayIsoDate,
  type Game,
  type GameStatus,
  type Platform,
} from '../types/models';
import { GameCover } from './GameVisuals';

interface PromoteToTimelineModalProps {
  game: Game | null;
  platforms: Platform[];
  onClose: () => void;
  onPromoted: (updated: Game) => void;
}

export function PromoteToTimelineModal({
  game,
  platforms,
  onClose,
  onPromoted,
}: PromoteToTimelineModalProps) {
  if (!game) return null;

  return (
    <PromoteModalContent
      key={game.id}
      game={game}
      platforms={platforms}
      onClose={onClose}
      onPromoted={onPromoted}
    />
  );
}

function PromoteModalContent({
  game,
  platforms,
  onClose,
  onPromoted,
}: {
  game: Game;
  platforms: Platform[];
  onClose: () => void;
  onPromoted: (updated: Game) => void;
}) {
  const [status, setStatus] = useState<Exclude<GameStatus, 'Backlog'>>('Running');
  const [startDate, setStartDate] = useState<string>(() => game.startDate ?? todayIsoDate());
  const [endDate, setEndDate] = useState<string>(() => game.endDate ?? '');
  const [platformId, setPlatformId] = useState<string>(() =>
    game.platform ? String(game.platform.id) : ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!startDate) {
      setError('Bitte gib ein Startdatum an, ab wann das Spiel gespielt wird.');
      return;
    }

    if (endDate && endDate < startDate) {
      setError('Das Enddatum darf nicht vor dem Startdatum liegen.');
      return;
    }

    setSubmitting(true);
    try {
      const updated = await api.games.promoteToTimeline(game.id, {
        status,
        startDate,
        endDate: endDate || null,
        platformId: platformId ? Number(platformId) : null,
      });
      onPromoted(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fehler beim Überführen in die Timeline.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog className="modal modal-open" onClose={onClose}>
      <div className="modal-box max-w-lg border border-base-300">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-lg flex items-center gap-2">
            <Play className="w-5 h-5 text-primary" />
            In Timeline übernehmen
          </h3>
          <button type="button" className="btn btn-sm btn-circle btn-ghost" onClick={onClose}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-3 p-3 rounded-xl bg-base-200 mb-4">
          <GameCover title={game.title} coverImageUrl={game.coverImageUrl} className="w-12 h-16" />
          <div className="min-w-0">
            <div className="font-semibold truncate">{game.title}</div>
            <div className="text-xs opacity-70">
              Wechselt direkt aus dem Backlog in deinen Zeitstrahl
            </div>
          </div>
        </div>

        {error && (
          <div role="alert" className="alert alert-error text-sm mb-4">
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <fieldset className="fieldset">
              <legend className="fieldset-legend">Neuer Status *</legend>
              <select
                className="select w-full"
                value={status}
                onChange={(e) => setStatus(e.target.value as Exclude<GameStatus, 'Backlog'>)}
              >
                {TIMELINE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </fieldset>

            <fieldset className="fieldset">
              <legend className="fieldset-legend">Plattform</legend>
              <select
                className="select w-full"
                value={platformId}
                onChange={(e) => setPlatformId(e.target.value)}
              >
                <option value="">— Keine Auswahl —</option>
                {platforms.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.manufacturer ? ` (${p.manufacturer})` : ''}
                  </option>
                ))}
              </select>
            </fieldset>

            <fieldset className="fieldset">
              <legend className="fieldset-legend">Startdatum *</legend>
              <input
                type="date"
                className="input w-full"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </fieldset>

            <fieldset className="fieldset">
              <legend className="fieldset-legend">Enddatum (optional)</legend>
              <input
                type="date"
                className="input w-full"
                min={startDate || undefined}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </fieldset>
          </div>

          <div className="modal-action">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={submitting}>
              Abbrechen
            </button>
            <button type="submit" className="btn btn-primary gap-2" disabled={submitting}>
              {submitting ? (
                <span className="loading loading-spinner loading-xs" />
              ) : (
                <Play className="w-4 h-4" />
              )}
              Jetzt in Timeline starten
            </button>
          </div>
        </form>
      </div>
      <form method="dialog" className="modal-backdrop">
        <button type="button" onClick={onClose}>
          Schließen
        </button>
      </form>
    </dialog>
  );
}
