import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  Edit3,
  Gamepad2,
  Layers,
  ListTodo,
  Play,
  Plus,
  Search,
} from 'lucide-react';
import { api } from '../api/client';
import { GameFormModal } from '../components/GameFormModal';
import { GameCover } from '../components/GameVisuals';
import { PromoteToTimelineModal } from '../components/PromoteToTimelineModal';
import { useAsyncData } from '../hooks/useAsyncData';
import type { Company, Game, Platform } from '../types/models';

const EMPTY_GAMES: Game[] = [];
const EMPTY_MASTER: { platforms: Platform[]; companies: Company[] } = {
  platforms: [],
  companies: [],
};

export function BacklogPage() {
  const [platformFilter, setPlatformFilter] = useState<number | ''>('');
  const [search, setSearch] = useState('');
  const [promotedBannerTitle, setPromotedBannerTitle] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingGame, setEditingGame] = useState<Game | null>(null);
  const [promotingGame, setPromotingGame] = useState<Game | null>(null);

  const backlogKey = `backlog|${platformFilter}|${search.trim()}`;
  const {
    data: games,
    loading,
    error,
    reload: reloadBacklog,
  } = useAsyncData(
    backlogKey,
    () =>
      api.games.list({
        scope: 'backlog',
        platformId: platformFilter,
        search,
      }),
    EMPTY_GAMES
  );

  const { data: masterData, reload: reloadMasterData } = useAsyncData(
    'backlog-master',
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

  const openCreateBacklogModal = () => {
    setEditingGame(null);
    setFormOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-2.5">
            <ListTodo className="w-8 h-8 text-primary" />
            Backlog &amp; Wunschliste
            <span className="badge badge-neutral badge-lg font-mono">{games.length}</span>
          </h1>
          <p className="text-sm opacity-75 mt-1">
            Spiele, die du noch erleben möchtest – mit einem Klick direkt in den Zeitstrahl
            überführbar.
          </p>
        </div>

        <button type="button" className="btn btn-primary gap-2" onClick={openCreateBacklogModal}>
          <Plus className="w-4 h-4" />
          Spiel hinzufügen
        </button>
      </div>

      {promotedBannerTitle && (
        <div role="status" className="alert alert-success shadow-sm">
          <CheckCircle2 className="w-5 h-5" />
          <span>
            <strong>{promotedBannerTitle}</strong> wurde in deinen Zeitstrahl übernommen!
          </span>
          <div className="flex gap-2">
            <Link to="/" className="btn btn-sm btn-ghost underline">
              Zum Zeitstrahl
            </Link>
            <button
              type="button"
              className="btn btn-xs btn-ghost"
              onClick={() => setPromotedBannerTitle(null)}
            >
              Ausblenden
            </button>
          </div>
        </div>
      )}

      {/* Filter */}
      <div className="card bg-base-100 border border-base-300 shadow-sm">
        <div className="card-body p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="input w-full md:col-span-2 flex items-center gap-2">
            <Search className="w-4 h-4 opacity-60" />
            <input
              type="search"
              className="grow"
              placeholder="Wunschliste durchsuchen..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>

          <select
            className="select w-full"
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value ? Number(e.target.value) : '')}
            aria-label="Geplante Plattform filtern"
          >
            <option value="">Alle geplanten Plattformen</option>
            {platforms.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div role="alert" className="alert alert-error">
          <span>{error}</span>
          <button type="button" className="btn btn-sm" onClick={reloadBacklog}>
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
              <ListTodo className="w-8 h-8" />
            </div>
            <h2 className="card-title text-xl">Dein Backlog ist aktuell leer</h2>
            <p className="text-sm opacity-75 max-w-md">
              Halte kommende Releases oder Empfehlungen auf deiner Wunschliste fest und starte sie
              später direkt in den Zeitstrahl.
            </p>
            <div className="card-actions mt-4">
              <button
                type="button"
                className="btn btn-primary gap-2"
                onClick={openCreateBacklogModal}
              >
                <Plus className="w-4 h-4" />
                Spiel zum Backlog hinzufügen
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {games.map((game) => (
            <article
              key={game.id}
              className="card bg-base-100 border border-base-300 shadow-sm hover:border-primary/40 transition-colors"
            >
              <div className="card-body p-4 justify-between gap-4">
                <div className="flex gap-3.5">
                  <GameCover
                    title={game.title}
                    coverImageUrl={game.coverImageUrl}
                    className="w-20 h-28"
                  />

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-1">
                      <h2 className="font-bold text-base leading-snug line-clamp-2">
                        {game.title}
                      </h2>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs btn-square shrink-0"
                        title="Bearbeiten"
                        onClick={() => {
                          setEditingGame(game);
                          setFormOpen(true);
                        }}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {game.releaseYear && (
                        <span className="badge badge-ghost badge-xs">{game.releaseYear}</span>
                      )}
                      {game.platform && (
                        <span className="badge badge-outline badge-xs gap-1">
                          <Gamepad2 className="w-2.5 h-2.5" />
                          {game.platform.abbreviation || game.platform.name}
                        </span>
                      )}
                      {game.genre && (
                        <span className="badge badge-ghost badge-xs gap-1">
                          <Layers className="w-2.5 h-2.5" />
                          {game.genre}
                        </span>
                      )}
                    </div>

                    {(game.studio || game.publisher) && (
                      <div className="text-xs opacity-75 space-y-0.5 pt-0.5">
                        {game.studio && (
                          <div className="truncate flex items-center gap-1">
                            <Building2 className="w-3 h-3 shrink-0" />
                            <span>{game.studio.name}</span>
                          </div>
                        )}
                        {game.publisher && game.publisher.id !== game.studio?.id && (
                          <div className="truncate opacity-80">Publ.: {game.publisher.name}</div>
                        )}
                      </div>
                    )}

                    {game.notes && (
                      <p className="text-xs opacity-75 line-clamp-2 pt-1">{game.notes}</p>
                    )}
                  </div>
                </div>

                <div className="card-actions justify-end pt-2 border-t border-base-300/70">
                  <button
                    type="button"
                    className="btn btn-sm btn-primary w-full gap-2"
                    onClick={() => setPromotingGame(game)}
                  >
                    <Play className="w-3.5 h-3.5" />
                    In Timeline übernehmen
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <GameFormModal
        isOpen={formOpen}
        initialGame={editingGame}
        defaultStatus="Backlog"
        platforms={platforms}
        companies={companies}
        onClose={() => setFormOpen(false)}
        onSaved={(saved) => {
          setFormOpen(false);
          if (saved.status !== 'Backlog') {
            setPromotedBannerTitle(saved.title);
          }
          reloadBacklog();
          reloadMasterData();
        }}
        onMasterDataCreated={reloadMasterData}
      />

      <PromoteToTimelineModal
        game={promotingGame}
        platforms={platforms}
        onClose={() => setPromotingGame(null)}
        onPromoted={(updated) => {
          setPromotingGame(null);
          setPromotedBannerTitle(updated.title);
          reloadBacklog();
        }}
      />
    </div>
  );
}
