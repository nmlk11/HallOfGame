import { useState, type FormEvent } from 'react';
import {
  Building2,
  Edit3,
  Gamepad2,
  ListChecks,
  Plus,
  Save,
  Search,
  Settings2,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { GameFormModal } from '../components/GameFormModal';
import { GameCover, HallOfFameBadge, StatusBadge } from '../components/GameVisuals';
import { useAsyncData } from '../hooks/useAsyncData';
import {
  ALL_STATUSES,
  STATUS_META,
  formatDateRange,
  type Company,
  type Game,
  type GameStatus,
  type Platform,
} from '../types/models';

type AdminTab = 'games' | 'platforms' | 'companies';

type DeleteTarget =
  | { kind: 'game'; item: Game }
  | { kind: 'platform'; item: Platform }
  | { kind: 'company'; item: Company };

const INITIAL_ADMIN_DATA: {
  games: Game[];
  platforms: Platform[];
  companies: Company[];
} = {
  games: [],
  platforms: [],
  companies: [],
};

export function AdminPage() {
  const [activeTab, setActiveTab] = useState<AdminTab>('games');

  const [gameSearch, setGameSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<GameStatus | ''>('');
  const [platformFilter, setPlatformFilter] = useState<number | ''>('');

  const adminKey = `admin|${statusFilter}|${platformFilter}|${gameSearch.trim()}`;
  const { data, loading, error, reload: loadAll } = useAsyncData(
    adminKey,
    async () => {
      const [games, platforms, companies] = await Promise.all([
        api.games.list({
          scope: 'all',
          status: statusFilter,
          platformId: platformFilter,
          search: gameSearch,
        }),
        api.platforms.list(),
        api.companies.list(),
      ]);
      return { games, platforms, companies };
    },
    INITIAL_ADMIN_DATA
  );

  const { games, platforms, companies } = data;

  // Game Modal
  const [gameModalOpen, setGameModalOpen] = useState(false);
  const [editingGame, setEditingGame] = useState<Game | null>(null);

  // Platform Modal
  const [platformModalOpen, setPlatformModalOpen] = useState(false);
  const [editingPlatform, setEditingPlatform] = useState<Platform | null>(null);

  // Company Modal
  const [companyModalOpen, setCompanyModalOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);

  // Delete Modal
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    setIsDeleting(true);
    try {
      if (deleteTarget.kind === 'game') {
        await api.games.delete(deleteTarget.item.id);
      } else if (deleteTarget.kind === 'platform') {
        await api.platforms.delete(deleteTarget.item.id);
      } else {
        await api.companies.delete(deleteTarget.item.id);
      }
      setDeleteTarget(null);
      loadAll();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Eintrag konnte nicht gelöscht werden.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-2.5">
            <Settings2 className="w-8 h-8 text-primary" />
            Admin-Übersicht
          </h1>
          <p className="text-sm opacity-75 mt-1">
            Zentrale Pflege aller Spiele (Timeline &amp; Backlog) sowie der Plattformen, Studios und
            Publisher.
          </p>
        </div>

        <div className="flex gap-2">
          {activeTab === 'games' && (
            <button
              type="button"
              className="btn btn-primary gap-2"
              onClick={() => {
                setEditingGame(null);
                setGameModalOpen(true);
              }}
            >
              <Plus className="w-4 h-4" />
              Neues Spiel
            </button>
          )}
          {activeTab === 'platforms' && (
            <button
              type="button"
              className="btn btn-primary gap-2"
              onClick={() => {
                setEditingPlatform(null);
                setPlatformModalOpen(true);
              }}
            >
              <Plus className="w-4 h-4" />
              Neue Plattform
            </button>
          )}
          {activeTab === 'companies' && (
            <button
              type="button"
              className="btn btn-primary gap-2"
              onClick={() => {
                setEditingCompany(null);
                setCompanyModalOpen(true);
              }}
            >
              <Plus className="w-4 h-4" />
              Neues Studio / Publisher
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div role="tablist" className="tabs tabs-box bg-base-100 border border-base-300 p-1.5 w-fit">
        <button
          type="button"
          role="tab"
          className={`tab gap-2 ${activeTab === 'games' ? 'tab-active font-semibold' : ''}`}
          onClick={() => setActiveTab('games')}
        >
          <ListChecks className="w-4 h-4" />
          Spiele ({games.length})
        </button>
        <button
          type="button"
          role="tab"
          className={`tab gap-2 ${activeTab === 'platforms' ? 'tab-active font-semibold' : ''}`}
          onClick={() => setActiveTab('platforms')}
        >
          <Gamepad2 className="w-4 h-4" />
          Plattformen ({platforms.length})
        </button>
        <button
          type="button"
          role="tab"
          className={`tab gap-2 ${activeTab === 'companies' ? 'tab-active font-semibold' : ''}`}
          onClick={() => setActiveTab('companies')}
        >
          <Building2 className="w-4 h-4" />
          Studios &amp; Publisher ({companies.length})
        </button>
      </div>

      {error && (
        <div role="alert" className="alert alert-error">
          <span>{error}</span>
          <button type="button" className="btn btn-sm" onClick={loadAll}>
            Erneut versuchen
          </button>
        </div>
      )}

      {/* TAB 1: SPIELE */}
      {activeTab === 'games' && (
        <div className="space-y-4">
          <div className="card bg-base-100 border border-base-300 shadow-sm">
            <div className="card-body p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
              <label className="input w-full md:col-span-2 flex items-center gap-2">
                <Search className="w-4 h-4 opacity-60" />
                <input
                  type="search"
                  className="grow"
                  placeholder="Alle Spiele durchsuchen..."
                  value={gameSearch}
                  onChange={(e) => setGameSearch(e.target.value)}
                />
              </label>

              <select
                className="select w-full"
                value={statusFilter}
                onChange={(e) => setStatusFilter((e.target.value as GameStatus) || '')}
              >
                <option value="">Alle Statuswerte</option>
                {ALL_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {STATUS_META[st].label}
                  </option>
                ))}
              </select>

              <select
                className="select w-full"
                value={platformFilter}
                onChange={(e) => setPlatformFilter(e.target.value ? Number(e.target.value) : '')}
              >
                <option value="">Alle Plattformen</option>
                {platforms.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="card bg-base-100 border border-base-300 shadow-sm overflow-x-auto">
            {loading ? (
              <div className="flex justify-center py-12">
                <span className="loading loading-spinner loading-lg text-primary" />
              </div>
            ) : games.length === 0 ? (
              <div className="p-10 text-center text-sm opacity-75">
                Keine Spiele für die gewählten Filter gefunden.
              </div>
            ) : (
              <table className="table table-zebra">
                <thead>
                  <tr>
                    <th>Spiel</th>
                    <th>Status</th>
                    <th>Plattform</th>
                    <th>Studio / Publisher</th>
                    <th>Zeitraum</th>
                    <th>Wertung / Zeit</th>
                    <th className="text-right">Aktionen</th>
                  </tr>
                </thead>
                <tbody>
                  {games.map((game) => (
                    <tr key={game.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <GameCover
                            title={game.title}
                            coverImageUrl={game.coverImageUrl}
                            className="w-10 h-14"
                          />
                          <div>
                            <div className="font-bold">{game.title}</div>
                            <div className="text-xs opacity-65">
                              {[game.genre, game.releaseYear].filter(Boolean).join(' · ') || '—'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge status={game.status} />
                          <HallOfFameBadge rank={game.hallOfFameRank} />
                        </div>
                      </td>
                      <td>
                        {game.platform ? (
                          <div>
                            <div className="font-medium text-sm">{game.platform.name}</div>
                            {game.platform.manufacturer && (
                              <div className="text-xs opacity-65">{game.platform.manufacturer}</div>
                            )}
                          </div>
                        ) : (
                          <span className="opacity-50">—</span>
                        )}
                      </td>
                      <td className="text-xs">
                        <div>{game.studio?.name ?? '—'}</div>
                        {game.publisher && (
                          <div className="opacity-65">Publ.: {game.publisher.name}</div>
                        )}
                      </td>
                      <td className="font-mono text-xs">
                        {formatDateRange(game.startDate, game.endDate)}
                      </td>
                      <td className="text-xs">
                        {game.rating != null && (
                          <div className="inline-flex items-center gap-1 text-warning font-semibold">
                            <Star className="w-3 h-3 fill-current" />
                            {game.rating}/10
                          </div>
                        )}
                        {game.playtimeHours != null && (
                          <div className="opacity-75">
                            {game.playtimeHours.toLocaleString('de-DE')} Std.
                          </div>
                        )}
                        {game.rating == null && game.playtimeHours == null && (
                          <span className="opacity-50">—</span>
                        )}
                      </td>
                      <td className="text-right">
                        <div className="join">
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs join-item gap-1"
                            onClick={() => {
                              setEditingGame(game);
                              setGameModalOpen(true);
                            }}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Bearbeiten
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs text-error join-item gap-1"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget({ kind: 'game', item: game });
                            }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Löschen
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PLATTFORMEN */}
      {activeTab === 'platforms' && (
        <div className="card bg-base-100 border border-base-300 shadow-sm overflow-x-auto">
          {platforms.length === 0 ? (
            <div className="p-10 text-center text-sm opacity-75">
              Noch keine Plattformen erfasst.
            </div>
          ) : (
            <table className="table table-zebra">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Hersteller</th>
                  <th>Kürzel</th>
                  <th>Zugeordnete Spiele</th>
                  <th className="text-right">Aktionen</th>
                </tr>
              </thead>
              <tbody>
                {platforms.map((platform) => (
                  <tr key={platform.id}>
                    <td className="font-semibold">{platform.name}</td>
                    <td>{platform.manufacturer || '—'}</td>
                    <td>
                      {platform.abbreviation ? (
                        <span className="badge badge-outline badge-sm font-mono">
                          {platform.abbreviation}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <span className="badge badge-neutral badge-sm font-mono">
                        {platform.gameCount}
                      </span>
                    </td>
                    <td className="text-right">
                      <div className="join">
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs join-item gap-1"
                          onClick={() => {
                            setEditingPlatform(platform);
                            setPlatformModalOpen(true);
                          }}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Bearbeiten
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs text-error join-item gap-1"
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteTarget({ kind: 'platform', item: platform });
                          }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Löschen
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* TAB 3: STUDIOS & PUBLISHER */}
      {activeTab === 'companies' && (
        <div className="card bg-base-100 border border-base-300 shadow-sm overflow-x-auto">
          {companies.length === 0 ? (
            <div className="p-10 text-center text-sm opacity-75">
              Noch keine Studios oder Publisher erfasst.
            </div>
          ) : (
            <table className="table table-zebra">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Rollen</th>
                  <th>Land</th>
                  <th>Zugeordnete Spiele</th>
                  <th className="text-right">Aktionen</th>
                </tr>
              </thead>
              <tbody>
                {companies.map((company) => (
                  <tr key={company.id}>
                    <td className="font-semibold">{company.name}</td>
                    <td>
                      <div className="flex gap-1.5">
                        {company.isStudio && (
                          <span className="badge badge-primary badge-outline badge-sm">Studio</span>
                        )}
                        {company.isPublisher && (
                          <span className="badge badge-secondary badge-outline badge-sm">
                            Publisher
                          </span>
                        )}
                      </div>
                    </td>
                    <td>{company.country || '—'}</td>
                    <td>
                      <span className="badge badge-neutral badge-sm font-mono">
                        {company.gameCount}
                      </span>
                    </td>
                    <td className="text-right">
                      <div className="join">
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs join-item gap-1"
                          onClick={() => {
                            setEditingCompany(company);
                            setCompanyModalOpen(true);
                          }}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Bearbeiten
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs text-error join-item gap-1"
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteTarget({ kind: 'company', item: company });
                          }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Löschen
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Modals */}
      <GameFormModal
        isOpen={gameModalOpen}
        initialGame={editingGame}
        defaultStatus="Running"
        platforms={platforms}
        companies={companies}
        onClose={() => setGameModalOpen(false)}
        onSaved={() => {
          setGameModalOpen(false);
          loadAll();
        }}
        onMasterDataCreated={loadAll}
      />

      {platformModalOpen && (
        <PlatformFormModal
          key={editingPlatform ? `plat-${editingPlatform.id}` : 'plat-new'}
          initialPlatform={editingPlatform}
          onClose={() => setPlatformModalOpen(false)}
          onSaved={() => {
            setPlatformModalOpen(false);
            loadAll();
          }}
        />
      )}

      {companyModalOpen && (
        <CompanyFormModal
          key={editingCompany ? `comp-${editingCompany.id}` : 'comp-new'}
          initialCompany={editingCompany}
          onClose={() => setCompanyModalOpen(false)}
          onSaved={() => {
            setCompanyModalOpen(false);
            loadAll();
          }}
        />
      )}

      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget?.kind === 'game'
            ? `Spiel „${deleteTarget.item.title}“ löschen?`
            : deleteTarget?.kind === 'platform'
              ? `Plattform „${deleteTarget.item.name}“ löschen?`
              : deleteTarget?.kind === 'company'
                ? `Unternehmen „${deleteTarget.item.name}“ löschen?`
                : ''
        }
        description={
          deleteTarget?.kind === 'game'
            ? 'Dieser Spieleintrag wird dauerhaft aus der Datenbank entfernt.'
            : 'Stammdaten können nur gelöscht werden, solange kein Spiel mehr darauf verweist.'
        }
        error={deleteError}
        isDeleting={isDeleting}
        onConfirm={() => void handleConfirmDelete()}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
      />
    </div>
  );
}

function PlatformFormModal({
  initialPlatform,
  onClose,
  onSaved,
}: {
  initialPlatform: Platform | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(initialPlatform?.name ?? '');
  const [manufacturer, setManufacturer] = useState(initialPlatform?.manufacturer ?? '');
  const [abbreviation, setAbbreviation] = useState(initialPlatform?.abbreviation ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Der Plattformname ist erforderlich.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        manufacturer: manufacturer.trim() || null,
        abbreviation: abbreviation.trim() || null,
      };
      if (initialPlatform) {
        await api.platforms.update(initialPlatform.id, payload);
      } else {
        await api.platforms.create(payload);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fehler beim Speichern der Plattform.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog className="modal modal-open" onClose={onClose}>
      <div className="modal-box max-w-md border border-base-300">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-lg">
            {initialPlatform ? 'Plattform bearbeiten' : 'Neue Plattform anlegen'}
          </h3>
          <button type="button" className="btn btn-sm btn-circle btn-ghost" onClick={onClose}>
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div role="alert" className="alert alert-error text-sm mb-4">
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <fieldset className="fieldset">
            <legend className="fieldset-legend">Name *</legend>
            <input
              type="text"
              className="input w-full"
              required
              maxLength={100}
              placeholder="z. B. PlayStation 5"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </fieldset>

          <fieldset className="fieldset">
            <legend className="fieldset-legend">Hersteller</legend>
            <input
              type="text"
              className="input w-full"
              maxLength={100}
              placeholder="z. B. Sony"
              value={manufacturer}
              onChange={(e) => setManufacturer(e.target.value)}
            />
          </fieldset>

          <fieldset className="fieldset">
            <legend className="fieldset-legend">Kürzel</legend>
            <input
              type="text"
              className="input w-full"
              maxLength={20}
              placeholder="z. B. PS5"
              value={abbreviation}
              onChange={(e) => setAbbreviation(e.target.value)}
            />
          </fieldset>

          <div className="modal-action">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={submitting}>
              Abbrechen
            </button>
            <button type="submit" className="btn btn-primary gap-2" disabled={submitting}>
              <Save className="w-4 h-4" />
              Speichern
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

function CompanyFormModal({
  initialCompany,
  onClose,
  onSaved,
}: {
  initialCompany: Company | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(initialCompany?.name ?? '');
  const [isStudio, setIsStudio] = useState(initialCompany?.isStudio ?? true);
  const [isPublisher, setIsPublisher] = useState(initialCompany?.isPublisher ?? true);
  const [country, setCountry] = useState(initialCompany?.country ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Der Firmenname ist erforderlich.');
      return;
    }
    if (!isStudio && !isPublisher) {
      setError('Bitte mindestens als Studio oder als Publisher markieren.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        isStudio,
        isPublisher,
        country: country.trim() || null,
      };
      if (initialCompany) {
        await api.companies.update(initialCompany.id, payload);
      } else {
        await api.companies.create(payload);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fehler beim Speichern des Unternehmens.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog className="modal modal-open" onClose={onClose}>
      <div className="modal-box max-w-md border border-base-300">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-lg">
            {initialCompany ? 'Unternehmen bearbeiten' : 'Neues Studio / Publisher'}
          </h3>
          <button type="button" className="btn btn-sm btn-circle btn-ghost" onClick={onClose}>
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div role="alert" className="alert alert-error text-sm mb-4">
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <fieldset className="fieldset">
            <legend className="fieldset-legend">Firmenname *</legend>
            <input
              type="text"
              className="input w-full"
              required
              maxLength={150}
              placeholder="z. B. Larian Studios"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </fieldset>

          <div className="flex gap-6 py-1">
            <label className="label cursor-pointer gap-2">
              <input
                type="checkbox"
                className="checkbox checkbox-primary checkbox-sm"
                checked={isStudio}
                onChange={(e) => setIsStudio(e.target.checked)}
              />
              <span className="text-sm">Entwicklerstudio</span>
            </label>

            <label className="label cursor-pointer gap-2">
              <input
                type="checkbox"
                className="checkbox checkbox-secondary checkbox-sm"
                checked={isPublisher}
                onChange={(e) => setIsPublisher(e.target.checked)}
              />
              <span className="text-sm">Publisher</span>
            </label>
          </div>

          <fieldset className="fieldset">
            <legend className="fieldset-legend">Land (optional)</legend>
            <input
              type="text"
              className="input w-full"
              maxLength={100}
              placeholder="z. B. Belgien / Japan"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
            />
          </fieldset>

          <div className="modal-action">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={submitting}>
              Abbrechen
            </button>
            <button type="submit" className="btn btn-primary gap-2" disabled={submitting}>
              <Save className="w-4 h-4" />
              Speichern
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
