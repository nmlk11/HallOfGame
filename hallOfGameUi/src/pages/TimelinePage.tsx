import { useState } from 'react';
import {
  ArrowDownUp,
  Building2,
  Calendar,
  Clock,
  Edit3,
  Gamepad2,
  Layers,
  Plus,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import { api } from '../api/client';
import { GameFormModal } from '../components/GameFormModal';
import { GameCover, HallOfFameBadge, StatusBadge } from '../components/GameVisuals';
import { useAsyncData } from '../hooks/useAsyncData';
import {
  STATUS_META,
  TIMELINE_STATUSES,
  formatDateRange,
  type Company,
  type Game,
  type GameStatus,
  type Platform,
} from '../types/models';

const EMPTY_GAMES: Game[] = [];
const EMPTY_MASTER: { platforms: Platform[]; companies: Company[] } = {
  platforms: [],
  companies: [],
};

export function TimelinePage() {
  const [statusFilter, setStatusFilter] = useState<GameStatus | ''>('');
  const [platformFilter, setPlatformFilter] = useState<number | ''>('');
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingGame, setEditingGame] = useState<Game | null>(null);

  const timelineKey = `timeline|${statusFilter}|${platformFilter}|${search.trim()}|${sortOrder}`;
  const {
    data: games,
    loading,
    error,
    reload: reloadTimeline,
  } = useAsyncData(
    timelineKey,
    () =>
      api.games.list({
        scope: 'timeline',
        status: statusFilter,
        platformId: platformFilter,
        search,
        sortOrder,
      }),
    EMPTY_GAMES
  );

  const { data: masterData, reload: reloadMasterData } = useAsyncData(
    'master-data',
    async () => {
      const [platforms, companies] = await Promise.all([
        api.platforms.list(),
        api.companies.list(),
      ]);
      return { platforms, companies };
    },
    EMPTY_MASTER
  );

  const { platforms, companies } = masterData;

  const totalPlaytime = games.reduce((sum, g) => sum + (g.playtimeHours ?? 0), 0);
  const hundredPercentCount = games.filter((g) => g.status === 'HundredPercent').length;
  const runningCount = games.filter((g) => g.status === 'Running').length;

  const openCreateModal = () => {
    setEditingGame(null);
    setModalOpen(true);
  };

  const openEditModal = (game: Game) => {
    setEditingGame(game);
    setModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Kopfbereich */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-2.5">
            <Clock className="w-8 h-8 text-primary" />
            Gaming-Zeitstrahl
          </h1>
          <p className="text-sm opacity-75 mt-1">
            Chronologische Übersicht aller Spiele ab dem Status „Laufend“.
          </p>
        </div>

        <button type="button" className="btn btn-primary gap-2" onClick={openCreateModal}>
          <Plus className="w-4 h-4" />
          Spiel hinzufügen
        </button>
      </div>

      {/* Kennzahlen */}
      <div className="stats stats-vertical sm:stats-horizontal shadow bg-base-100 border border-base-300 w-full">
        <div className="stat py-4">
          <div className="stat-title">Gespielte Spiele</div>
          <div className="stat-value text-2xl text-primary">{games.length}</div>
          <div className="stat-desc">im aktuellen Filter</div>
        </div>
        <div className="stat py-4">
          <div className="stat-title">Aktuell Laufend</div>
          <div className="stat-value text-2xl text-info">{runningCount}</div>
          <div className="stat-desc">aktive Durchläufe</div>
        </div>
        <div className="stat py-4">
          <div className="stat-title">100% Komplettiert</div>
          <div className="stat-value text-2xl text-success">{hundredPercentCount}</div>
          <div className="stat-desc">vollständig abgeschlossen</div>
        </div>
        <div className="stat py-4">
          <div className="stat-title">Erfasste Spielzeit</div>
          <div className="stat-value text-2xl">
            {totalPlaytime.toLocaleString('de-DE', { maximumFractionDigits: 1 })} Std.
          </div>
          <div className="stat-desc">über alle angezeigten Titel</div>
        </div>
      </div>

      {/* Filterleiste */}
      <div className="card bg-base-100 border border-base-300 shadow-sm">
        <div className="card-body p-4 gap-3">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <label className="input w-full md:col-span-2 flex items-center gap-2">
              <Search className="w-4 h-4 opacity-60" />
              <input
                type="search"
                className="grow"
                placeholder="Titel, Studio, Publisher oder Genre suchen..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>

            <select
              className="select w-full"
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value ? Number(e.target.value) : '')}
              aria-label="Nach Plattform filtern"
            >
              <option value="">Alle Plattformen</option>
              {platforms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="btn btn-outline border-base-300 gap-2"
              onClick={() => setSortOrder((cur) => (cur === 'desc' ? 'asc' : 'desc'))}
            >
              <ArrowDownUp className="w-4 h-4" />
              {sortOrder === 'desc' ? 'Neueste zuerst' : 'Älteste zuerst'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-xs opacity-60 mr-1">Status:</span>
            <button
              type="button"
              className={`btn btn-xs ${statusFilter === '' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setStatusFilter('')}
            >
              Alle
            </button>
            {TIMELINE_STATUSES.map((st) => (
              <button
                key={st}
                type="button"
                className={`btn btn-xs ${statusFilter === st ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setStatusFilter(statusFilter === st ? '' : st)}
              >
                {STATUS_META[st].label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Fehler / Ladezustand / Zeitstrahl */}
      {error && (
        <div role="alert" className="alert alert-error">
          <span>{error}</span>
          <button type="button" className="btn btn-sm" onClick={reloadTimeline}>
            Erneut versuchen
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16">
          <span className="loading loading-spinner loading-lg text-primary" />
        </div>
      ) : games.length === 0 ? (
        <div className="card bg-base-100 border border-base-300 shadow-sm">
          <div className="card-body items-center text-center py-14">
            <div className="p-4 rounded-full bg-primary/10 text-primary mb-2">
              <Sparkles className="w-8 h-8" />
            </div>
            <h2 className="card-title text-xl">Noch keine Spiele auf dem Zeitstrahl</h2>
            <p className="text-sm opacity-75 max-w-md">
              Füge dein erstes laufendes oder durchgespieltes Spiel direkt hinzu oder übernimm einen
              Titel aus deinem Backlog.
            </p>
            <div className="card-actions mt-4">
              <button type="button" className="btn btn-primary gap-2" onClick={openCreateModal}>
                <Plus className="w-4 h-4" />
                Erstes Spiel eintragen
              </button>
            </div>
          </div>
        </div>
      ) : (
        <ul className="timeline timeline-snap-icon max-md:timeline-compact timeline-vertical">
          {games.map((game, index) => {
            const yearLabel = game.startDate ? game.startDate.slice(0, 4) : '—';
            const prevYear =
              index > 0 && games[index - 1].startDate
                ? games[index - 1].startDate!.slice(0, 4)
                : null;
            const showYearChip = yearLabel !== prevYear;

            return (
              <li key={game.id} className="grid-cols-[auto_1fr] md:grid-cols-[11rem_auto_1fr]">
                {index > 0 && <hr className="bg-primary/30" />}

                <div className="timeline-start md:text-end mb-2 md:mb-0 md:pr-4 pt-1">
                  {showYearChip && (
                    <span className="badge badge-primary badge-outline badge-sm font-mono mb-1">
                      {yearLabel}
                    </span>
                  )}
                  <div className="text-xs font-mono opacity-75 flex md:justify-end items-center gap-1">
                    <Calendar className="w-3 h-3 shrink-0" />
                    <span>{formatDateRange(game.startDate, game.endDate)}</span>
                  </div>
                </div>

                <div className="timeline-middle">
                  <div className="w-3.5 h-3.5 rounded-full bg-primary ring-4 ring-primary/20 my-1" />
                </div>

                <div className="timeline-end w-full mb-6 pl-2">
                  <article className="card bg-base-100 border border-base-300 shadow-sm hover:border-primary/40 transition-colors">
                    <div className="card-body p-4 sm:p-5">
                      <div className="flex gap-4">
                        <GameCover
                          title={game.title}
                          coverImageUrl={game.coverImageUrl}
                          className="w-20 h-28 sm:w-24 sm:h-32"
                        />

                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <h2 className="text-lg font-bold leading-snug">
                                {game.title}
                                {game.releaseYear && (
                                  <span className="text-sm font-normal opacity-60 ml-2">
                                    ({game.releaseYear})
                                  </span>
                                )}
                              </h2>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                <StatusBadge status={game.status} />
                                <HallOfFameBadge rank={game.hallOfFameRank} />
                                {game.platform && (
                                  <span
                                    className="badge badge-outline badge-sm gap-1"
                                    title={
                                      game.platform.manufacturer
                                        ? `Hersteller: ${game.platform.manufacturer}`
                                        : undefined
                                    }
                                  >
                                    <Gamepad2 className="w-3 h-3" />
                                    {game.platform.abbreviation || game.platform.name}
                                    {game.platform.manufacturer
                                      ? ` · ${game.platform.manufacturer}`
                                      : ''}
                                  </span>
                                )}
                                {game.genre && (
                                  <span className="badge badge-ghost badge-sm gap-1">
                                    <Layers className="w-3 h-3" />
                                    {game.genre}
                                  </span>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              className="btn btn-ghost btn-xs gap-1"
                              onClick={() => openEditModal(game)}
                              title="Spiel bearbeiten"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Bearbeiten
                            </button>
                          </div>

                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs opacity-80">
                            {game.studio && (
                              <span className="inline-flex items-center gap-1">
                                <Building2 className="w-3.5 h-3.5 opacity-70" />
                                <strong>Studio:</strong> {game.studio.name}
                              </span>
                            )}
                            {game.publisher && (
                              <span className="inline-flex items-center gap-1">
                                <strong>Publisher:</strong> {game.publisher.name}
                              </span>
                            )}
                            {game.playtimeHours != null && (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 opacity-70" />
                                {game.playtimeHours.toLocaleString('de-DE')} Std.
                              </span>
                            )}
                            {game.rating != null && (
                              <span className="inline-flex items-center gap-1 text-warning font-semibold">
                                <Star className="w-3.5 h-3.5 fill-current" />
                                {game.rating} / 10
                              </span>
                            )}
                          </div>

                          {game.notes && (
                            <p className="text-sm opacity-80 bg-base-200/60 rounded-lg px-3 py-2 mt-1 whitespace-pre-line">
                              {game.notes}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                </div>

                {index < games.length - 1 && <hr className="bg-primary/30" />}
              </li>
            );
          })}
        </ul>
      )}

      <GameFormModal
        isOpen={modalOpen}
        initialGame={editingGame}
        defaultStatus="Running"
        platforms={platforms}
        companies={companies}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          setModalOpen(false);
          reloadTimeline();
          reloadMasterData();
        }}
        onMasterDataCreated={reloadMasterData}
      />
    </div>
  );
}
