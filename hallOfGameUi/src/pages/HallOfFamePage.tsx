import { useState } from 'react';
import { Award, Clock, Gamepad2, Search, Star, Trash2, Trophy, X } from 'lucide-react';
import { api } from '../api/client';
import { GameCover, StatusBadge } from '../components/GameVisuals';
import { useAsyncData } from '../hooks/useAsyncData';
import { formatDateRange, type Game, type HallOfFameSlot } from '../types/models';

const PODIUM_CONFIG: Record<
  1 | 2 | 3,
  {
    title: string;
    subtitle: string;
    borderClass: string;
    headerGradient: string;
    badgeClass: string;
    orderClass: string;
  }
> = {
  1: {
    title: 'Platz 1 · Gold',
    subtitle: 'Absolutes Lieblingsspiel aller Zeiten',
    borderClass: 'border-amber-400/60 shadow-amber-500/10 shadow-lg',
    headerGradient: 'from-amber-500/25 via-yellow-500/10 to-transparent text-amber-300',
    badgeClass: 'bg-amber-500 text-slate-950',
    orderClass: 'lg:order-2 lg:-mt-4',
  },
  2: {
    title: 'Platz 2 · Silber',
    subtitle: 'Zweiter Ehrenplatz',
    borderClass: 'border-slate-300/50',
    headerGradient: 'from-slate-400/25 via-slate-400/5 to-transparent text-slate-200',
    badgeClass: 'bg-slate-300 text-slate-950',
    orderClass: 'lg:order-1',
  },
  3: {
    title: 'Platz 3 · Bronze',
    subtitle: 'Dritter Ehrenplatz',
    borderClass: 'border-orange-400/50',
    headerGradient: 'from-orange-500/25 via-orange-500/5 to-transparent text-orange-300',
    badgeClass: 'bg-orange-400 text-slate-950',
    orderClass: 'lg:order-3',
  },
};

const INITIAL_HOF_DATA: { slots: HallOfFameSlot[]; timelineGames: Game[] } = {
  slots: [
    { rank: 1, game: null },
    { rank: 2, game: null },
    { rank: 3, game: null },
  ],
  timelineGames: [],
};

export function HallOfFamePage() {
  const { data, loading, error, reload } = useAsyncData(
    'hall-of-fame',
    async () => {
      const [slots, timelineGames] = await Promise.all([
        api.hallOfFame.getSlots(),
        api.games.list({ scope: 'timeline' }),
      ]);
      return { slots, timelineGames };
    },
    INITIAL_HOF_DATA
  );

  const [actionError, setActionError] = useState<string | null>(null);
  const [selectingRank, setSelectingRank] = useState<1 | 2 | 3 | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [savingRank, setSavingRank] = useState<1 | 2 | 3 | null>(null);

  const { slots, timelineGames } = data;

  const handleAssign = async (rank: 1 | 2 | 3, gameId: number | null) => {
    setSavingRank(rank);
    setActionError(null);
    try {
      await api.hallOfFame.assignSlot(rank, gameId);
      setSelectingRank(null);
      setPickerSearch('');
      reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Platz konnte nicht aktualisiert werden.');
    } finally {
      setSavingRank(null);
    }
  };

  const filteredCandidates = timelineGames.filter((g) => {
    if (!pickerSearch.trim()) return true;
    const q = pickerSearch.toLowerCase();
    return (
      g.title.toLowerCase().includes(q) ||
      (g.platform?.name.toLowerCase().includes(q) ?? false) ||
      (g.studio?.name.toLowerCase().includes(q) ?? false)
    );
  });

  const visibleError = actionError ?? error;

  return (
    <div className="space-y-8">
      <div className="text-center max-w-2xl mx-auto space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 text-xs font-semibold">
          <Trophy className="w-3.5 h-3.5" />
          Persönliche Top 3
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Hall of Fame</h1>
        <p className="text-sm opacity-75">
          Küre deine 3 absoluten Lieblingsspiele aus deiner Timeline. Ein Spiel auf einem anderen
          Podiumsplatz wechselt beim Auswählen automatisch auf den neuen Rang.
        </p>
      </div>

      {visibleError && (
        <div role="alert" className="alert alert-error">
          <span>{visibleError}</span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setActionError(null);
              reload();
            }}
          >
            Neu laden
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16">
          <span className="loading loading-spinner loading-lg text-primary" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch pt-2">
          {([1, 2, 3] as const).map((rank) => {
            const slot = slots.find((s) => s.rank === rank) ?? { rank, game: null };
            const cfg = PODIUM_CONFIG[rank];
            const game = slot.game;
            const isBusy = savingRank === rank;

            return (
              <section
                key={rank}
                className={`card bg-base-100 border-2 ${cfg.borderClass} ${cfg.orderClass} overflow-hidden`}
              >
                <div
                  className={`px-5 py-4 bg-gradient-to-r ${cfg.headerGradient} border-b border-base-300 flex items-center justify-between`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-6 h-6 rounded-full text-xs font-black inline-flex items-center justify-center ${cfg.badgeClass}`}
                      >
                        #{rank}
                      </span>
                      <h2 className="font-bold text-base">{cfg.title}</h2>
                    </div>
                    <p className="text-xs opacity-75 mt-0.5">{cfg.subtitle}</p>
                  </div>
                  <Award className="w-6 h-6 opacity-80" />
                </div>

                <div className="card-body p-5 justify-between gap-5">
                  {game ? (
                    <div className="space-y-4">
                      <div className="flex gap-4">
                        <GameCover
                          title={game.title}
                          coverImageUrl={game.coverImageUrl}
                          className="w-24 h-36"
                        />
                        <div className="flex-1 min-w-0 space-y-2">
                          <h3 className="font-extrabold text-lg leading-snug">{game.title}</h3>
                          <div className="flex flex-wrap gap-1.5">
                            <StatusBadge status={game.status} />
                            {game.platform && (
                              <span className="badge badge-outline badge-sm gap-1">
                                <Gamepad2 className="w-3 h-3" />
                                {game.platform.abbreviation || game.platform.name}
                              </span>
                            )}
                          </div>

                          <div className="text-xs opacity-80 space-y-1 pt-1">
                            {game.studio && <div>Studio: {game.studio.name}</div>}
                            {game.publisher && game.publisher.id !== game.studio?.id && (
                              <div>Publisher: {game.publisher.name}</div>
                            )}
                            <div className="font-mono opacity-75">
                              {formatDateRange(game.startDate, game.endDate)}
                            </div>
                          </div>

                          <div className="flex items-center gap-3 pt-1 text-xs">
                            {game.rating != null && (
                              <span className="inline-flex items-center gap-1 text-warning font-bold">
                                <Star className="w-3.5 h-3.5 fill-current" />
                                {game.rating} / 10
                              </span>
                            )}
                            {game.playtimeHours != null && (
                              <span className="inline-flex items-center gap-1 opacity-80">
                                <Clock className="w-3.5 h-3.5" />
                                {game.playtimeHours.toLocaleString('de-DE')} Std.
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {game.notes && (
                        <blockquote className="text-xs italic opacity-85 bg-base-200/70 rounded-lg p-3 border-l-2 border-primary">
                          „{game.notes}“
                        </blockquote>
                      )}
                    </div>
                  ) : (
                    <div className="py-10 text-center space-y-2 opacity-75">
                      <Trophy className="w-10 h-10 mx-auto opacity-30" />
                      <div className="font-semibold">Platz {rank} ist noch frei</div>
                      <p className="text-xs">
                        Wähle eines deiner gespielten Spiele aus der Timeline aus.
                      </p>
                    </div>
                  )}

                  <div className="card-actions justify-between items-center pt-3 border-t border-base-300">
                    {game ? (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm text-error gap-1"
                        disabled={isBusy}
                        onClick={() => void handleAssign(rank, null)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Freigeben
                      </button>
                    ) : (
                      <span />
                    )}

                    <button
                      type="button"
                      className="btn btn-primary btn-sm gap-1.5"
                      disabled={isBusy}
                      onClick={() => {
                        setPickerSearch('');
                        setSelectingRank(rank);
                      }}
                    >
                      <Trophy className="w-3.5 h-3.5" />
                      {game ? 'Spiel wechseln' : 'Spiel auswählen'}
                    </button>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Auswahl-Modal für einen Podiumsplatz */}
      {selectingRank && (
        <dialog className="modal modal-open" onClose={() => setSelectingRank(null)}>
          <div className="modal-box max-w-xl border border-base-300">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-lg">
                Spiel für {PODIUM_CONFIG[selectingRank].title} wählen
              </h3>
              <button
                type="button"
                className="btn btn-sm btn-circle btn-ghost"
                onClick={() => setSelectingRank(null)}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="input w-full flex items-center gap-2 mb-4">
              <Search className="w-4 h-4 opacity-60" />
              <input
                type="search"
                className="grow"
                placeholder="Timeline-Spiele durchsuchen..."
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
              />
            </label>

            {timelineGames.length === 0 ? (
              <div className="text-center py-8 text-sm opacity-75">
                Es befinden sich noch keine Spiele auf dem Zeitstrahl. Nur gestartete Spiele
                (mindestens Status „Laufend“) können in die Hall of Fame aufgenommen werden.
              </div>
            ) : filteredCandidates.length === 0 ? (
              <div className="text-center py-8 text-sm opacity-75">
                Kein passendes Timeline-Spiel gefunden.
              </div>
            ) : (
              <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                {filteredCandidates.map((candidate) => {
                  const isCurrentSlot = candidate.hallOfFameRank === selectingRank;
                  return (
                    <div
                      key={candidate.id}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-base-200/70 hover:bg-base-200 border border-base-300"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <GameCover
                          title={candidate.title}
                          coverImageUrl={candidate.coverImageUrl}
                          className="w-10 h-14"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-sm truncate">{candidate.title}</div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            <StatusBadge status={candidate.status} size="badge-xs" />
                            {candidate.platform && (
                              <span className="text-xs opacity-70">{candidate.platform.name}</span>
                            )}
                            {candidate.hallOfFameRank && (
                              <span className="badge badge-warning badge-xs">
                                Aktuell Platz {candidate.hallOfFameRank}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        className={`btn btn-sm ${isCurrentSlot ? 'btn-disabled' : 'btn-primary'}`}
                        disabled={isCurrentSlot || savingRank !== null}
                        onClick={() => void handleAssign(selectingRank, candidate.id)}
                      >
                        {isCurrentSlot ? 'Bereits gewählt' : 'Auswählen'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="modal-action">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setSelectingRank(null)}
              >
                Schließen
              </button>
            </div>
          </div>
          <form method="dialog" className="modal-backdrop">
            <button type="button" onClick={() => setSelectingRank(null)}>
              Schließen
            </button>
          </form>
        </dialog>
      )}
    </div>
  );
}
