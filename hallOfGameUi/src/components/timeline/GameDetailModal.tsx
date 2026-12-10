import { useEffect } from 'react';
import {
  Building2,
  Calendar,
  Clock,
  Gamepad2,
  Layers,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { GameCover, HallOfFameBadge, StatusBadge } from '../GameVisuals';
import { formatDateDe, formatDateRange, type Game } from '../../types/models';

interface GameDetailModalProps {
  game: Game | null;
  onClose: () => void;
}

export function GameDetailModal({ game, onClose }: GameDetailModalProps) {
  useEffect(() => {
    if (!game) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [game, onClose]);

  if (!game) return null;

  return (
    <dialog className="modal modal-open" open aria-modal="true" aria-label={`Details zu ${game.title}`}>
      <div className="modal-box max-w-2xl bg-base-100 border border-base-300 shadow-2xl p-0 overflow-hidden">
        {/* Kopfbereich */}
        <div className="relative bg-gradient-to-br from-primary/15 via-base-200 to-secondary/10 p-6 border-b border-base-300">
          <button
            type="button"
            onClick={onClose}
            className="btn btn-sm btn-circle btn-ghost absolute top-4 right-4"
            aria-label="Details schließen"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex flex-col sm:flex-row gap-5 items-start">
            <GameCover
              title={game.title}
              coverImageUrl={game.coverImageUrl}
              className="w-28 h-40 sm:w-32 sm:h-44 shadow-lg"
            />

            <div className="flex-1 min-w-0 pr-6 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={game.status} size="badge-md" />
                <HallOfFameBadge rank={game.hallOfFameRank} />
              </div>

              <h2 className="text-2xl font-extrabold tracking-tight leading-tight">
                {game.title}
              </h2>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm opacity-80">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Calendar className="w-4 h-4 text-primary" />
                  {formatDateRange(game.startDate, game.endDate)}
                </span>
                {game.releaseYear && (
                  <span className="opacity-75">Release {game.releaseYear}</span>
                )}
              </div>

              {(game.rating !== null || game.playtimeHours !== null) && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {game.rating !== null && (
                    <span className="badge badge-outline gap-1.5 py-3 px-3 font-semibold">
                      <Star className="w-3.5 h-3.5 text-warning fill-warning" />
                      {game.rating} / 10
                    </span>
                  )}
                  {game.playtimeHours !== null && (
                    <span className="badge badge-outline gap-1.5 py-3 px-3 font-semibold">
                      <Clock className="w-3.5 h-3.5 text-info" />
                      {game.playtimeHours} Std.
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Metadaten & Notizen */}
        <div className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-base-200/70 border border-base-300/70 p-3 flex items-start gap-2.5">
              <Gamepad2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div>
                <div className="text-xs uppercase tracking-wider opacity-60">Plattform</div>
                <div className="font-semibold mt-0.5">
                  {game.platform
                    ? `${game.platform.name}${game.platform.abbreviation ? ` (${game.platform.abbreviation})` : ''}`
                    : '—'}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-base-200/70 border border-base-300/70 p-3 flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-secondary shrink-0 mt-0.5" />
              <div>
                <div className="text-xs uppercase tracking-wider opacity-60">Genre</div>
                <div className="font-semibold mt-0.5">{game.genre || '—'}</div>
              </div>
            </div>

            <div className="rounded-xl bg-base-200/70 border border-base-300/70 p-3 flex items-start gap-2.5">
              <Building2 className="w-4 h-4 text-accent shrink-0 mt-0.5" />
              <div>
                <div className="text-xs uppercase tracking-wider opacity-60">Studio</div>
                <div className="font-semibold mt-0.5">{game.studio?.name || '—'}</div>
              </div>
            </div>

            <div className="rounded-xl bg-base-200/70 border border-base-300/70 p-3 flex items-start gap-2.5">
              <Layers className="w-4 h-4 text-info shrink-0 mt-0.5" />
              <div>
                <div className="text-xs uppercase tracking-wider opacity-60">Publisher</div>
                <div className="font-semibold mt-0.5">{game.publisher?.name || '—'}</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs opacity-75">
            <div>
              <span className="font-semibold">Gestartet am:</span> {formatDateDe(game.startDate)}
            </div>
            <div>
              <span className="font-semibold">Beendet am:</span>{' '}
              {game.endDate ? formatDateDe(game.endDate) : 'Offen / Laufend'}
            </div>
          </div>

          {game.notes && (
            <div className="rounded-xl bg-base-200/60 border border-base-300 p-4">
              <div className="text-xs font-semibold uppercase tracking-wider opacity-60 mb-1.5">
                Notizen &amp; Fazit
              </div>
              <p className="text-sm leading-relaxed whitespace-pre-line">{game.notes}</p>
            </div>
          )}

          <div className="flex justify-end pt-1">
            <button type="button" className="btn btn-sm btn-neutral" onClick={onClose}>
              Schließen
            </button>
          </div>
        </div>
      </div>

      <form method="dialog" className="modal-backdrop bg-black/55 backdrop-blur-[2px]">
        <button type="button" onClick={onClose}>
          Schließen
        </button>
      </form>
    </dialog>
  );
}
