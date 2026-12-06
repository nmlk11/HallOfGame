import { useState, type FormEvent } from 'react';
import { Plus, Save, X } from 'lucide-react';
import { api } from '../api/client';
import {
  ALL_STATUSES,
  STATUS_META,
  isTimelineStatus,
  todayIsoDate,
  type Company,
  type Game,
  type GameStatus,
  type Platform,
  type SaveGamePayload,
} from '../types/models';
import { GameCover } from './GameVisuals';

interface GameFormModalProps {
  isOpen: boolean;
  initialGame?: Game | null;
  defaultStatus?: GameStatus;
  platforms: Platform[];
  companies: Company[];
  onClose: () => void;
  onSaved: (game: Game) => void;
  onMasterDataCreated?: () => Promise<void> | void;
}

export function GameFormModal(props: GameFormModalProps) {
  if (!props.isOpen) return null;

  const modalKey = props.initialGame
    ? `edit-${props.initialGame.id}-${props.initialGame.updatedAtUtc}`
    : `create-${props.defaultStatus ?? 'Running'}`;

  return <GameFormModalContent key={modalKey} {...props} />;
}

function GameFormModalContent({
  initialGame,
  defaultStatus = 'Running',
  platforms,
  companies,
  onClose,
  onSaved,
  onMasterDataCreated,
}: GameFormModalProps) {
  const isEdit = Boolean(initialGame);
  const initialStatus = initialGame?.status ?? defaultStatus;

  const [title, setTitle] = useState(initialGame?.title ?? '');
  const [status, setStatus] = useState<GameStatus>(initialStatus);
  const [startDate, setStartDate] = useState<string>(() => {
    if (initialGame) return initialGame.startDate ?? '';
    return isTimelineStatus(initialStatus) ? todayIsoDate() : '';
  });
  const [endDate, setEndDate] = useState<string>(initialGame?.endDate ?? '');
  const [platformId, setPlatformId] = useState<string>(
    initialGame?.platform ? String(initialGame.platform.id) : ''
  );
  const [studioId, setStudioId] = useState<string>(
    initialGame?.studio ? String(initialGame.studio.id) : ''
  );
  const [publisherId, setPublisherId] = useState<string>(
    initialGame?.publisher ? String(initialGame.publisher.id) : ''
  );
  const [releaseYear, setReleaseYear] = useState<string>(
    initialGame?.releaseYear ? String(initialGame.releaseYear) : ''
  );
  const [genre, setGenre] = useState<string>(initialGame?.genre ?? '');
  const [coverImageUrl, setCoverImageUrl] = useState<string>(initialGame?.coverImageUrl ?? '');
  const [playtimeHours, setPlaytimeHours] = useState<string>(
    initialGame?.playtimeHours != null ? String(initialGame.playtimeHours) : ''
  );
  const [rating, setRating] = useState<string>(
    initialGame?.rating != null ? String(initialGame.rating) : ''
  );
  const [notes, setNotes] = useState<string>(initialGame?.notes ?? '');

  const [localPlatforms, setLocalPlatforms] = useState<Platform[]>(platforms);
  const [localCompanies, setLocalCompanies] = useState<Company[]>(companies);

  // Inline Quick-Create Zustände
  const [showNewPlatform, setShowNewPlatform] = useState(false);
  const [newPlatformName, setNewPlatformName] = useState('');
  const [newPlatformManufacturer, setNewPlatformManufacturer] = useState('');
  const [newPlatformAbbrev, setNewPlatformAbbrev] = useState('');

  const [quickCompanyTarget, setQuickCompanyTarget] = useState<'studio' | 'publisher' | null>(null);
  const [newCompanyName, setNewCompanyName] = useState('');
  const [newCompanyBothRoles, setNewCompanyBothRoles] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requiresStartDate = isTimelineStatus(status);
  const studios = localCompanies.filter((c) => c.isStudio);
  const publishers = localCompanies.filter((c) => c.isPublisher);

  const handleStatusChange = (nextStatus: GameStatus) => {
    setStatus(nextStatus);
    if (isTimelineStatus(nextStatus) && !startDate) {
      setStartDate(todayIsoDate());
    }
    if (nextStatus === 'Backlog') {
      setStartDate('');
      setEndDate('');
    }
  };

  const handleQuickCreatePlatform = async () => {
    if (!newPlatformName.trim()) return;
    setError(null);
    try {
      const created = await api.platforms.create({
        name: newPlatformName.trim(),
        manufacturer: newPlatformManufacturer.trim() || null,
        abbreviation: newPlatformAbbrev.trim() || null,
      });
      setLocalPlatforms((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name))
      );
      setPlatformId(String(created.id));
      setNewPlatformName('');
      setNewPlatformManufacturer('');
      setNewPlatformAbbrev('');
      setShowNewPlatform(false);
      await onMasterDataCreated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Plattform konnte nicht angelegt werden.');
    }
  };

  const handleQuickCreateCompany = async () => {
    if (!newCompanyName.trim() || !quickCompanyTarget) return;
    setError(null);
    try {
      const created = await api.companies.create({
        name: newCompanyName.trim(),
        isStudio: quickCompanyTarget === 'studio' || newCompanyBothRoles,
        isPublisher: quickCompanyTarget === 'publisher' || newCompanyBothRoles,
        country: null,
      });
      setLocalCompanies((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name))
      );
      if (quickCompanyTarget === 'studio') {
        setStudioId(String(created.id));
      } else {
        setPublisherId(String(created.id));
      }
      setNewCompanyName('');
      setQuickCompanyTarget(null);
      await onMasterDataCreated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unternehmen konnte nicht angelegt werden.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Bitte gib einen Spieltitel ein.');
      return;
    }

    if (requiresStartDate && !startDate) {
      setError('Ab dem Status "Laufend" ist ein Startdatum erforderlich.');
      return;
    }

    if (startDate && endDate && endDate < startDate) {
      setError('Das Enddatum darf nicht vor dem Startdatum liegen.');
      return;
    }

    const payload: SaveGamePayload = {
      title: title.trim(),
      status,
      startDate: startDate || null,
      endDate: endDate || null,
      platformId: platformId ? Number(platformId) : null,
      studioId: studioId ? Number(studioId) : null,
      publisherId: publisherId ? Number(publisherId) : null,
      releaseYear: releaseYear ? Number(releaseYear) : null,
      genre: genre.trim() || null,
      coverImageUrl: coverImageUrl.trim() || null,
      playtimeHours: playtimeHours !== '' ? Number(playtimeHours) : null,
      rating: rating !== '' ? Number(rating) : null,
      notes: notes.trim() || null,
    };

    setSubmitting(true);
    try {
      const saved = initialGame
        ? await api.games.update(initialGame.id, payload)
        : await api.games.create(payload);
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Spiel konnte nicht gespeichert werden.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog className="modal modal-open" onClose={onClose}>
      <div className="modal-box max-w-2xl border border-base-300 max-h-[90vh]">
        <div className="flex items-center justify-between pb-3 border-b border-base-300">
          <div>
            <h3 className="font-bold text-xl">
              {isEdit ? 'Spiel bearbeiten' : 'Neues Spiel anlegen'}
            </h3>
            <p className="text-xs opacity-70 mt-0.5">{STATUS_META[status].description}</p>
          </div>
          <button type="button" className="btn btn-sm btn-circle btn-ghost" onClick={onClose}>
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div role="alert" className="alert alert-error text-sm mt-4">
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 mt-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <fieldset className="fieldset md:col-span-2">
              <legend className="fieldset-legend">Spieltitel *</legend>
              <input
                type="text"
                className="input w-full"
                placeholder="z. B. Elden Ring"
                required
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </fieldset>

            <fieldset className="fieldset">
              <legend className="fieldset-legend">Status *</legend>
              <select
                className="select w-full"
                value={status}
                onChange={(e) => handleStatusChange(e.target.value as GameStatus)}
              >
                {ALL_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </fieldset>
          </div>

          {requiresStartDate ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3 rounded-xl bg-base-200/70 border border-base-300">
              <fieldset className="fieldset">
                <legend className="fieldset-legend">Startdatum * (Pflicht ab Laufend)</legend>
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
          ) : (
            <div className="text-xs opacity-70 px-3 py-2 rounded-lg bg-base-200/60 border border-base-300">
              Im Status <strong>Backlog</strong> sind Start- und Enddatum leer. Sobald du das Spiel
              startest oder in die Timeline übernimmst, wird das Startdatum abgefragt.
            </div>
          )}

          {/* Plattform + Schnell-Anlage */}
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <fieldset className="fieldset">
                <legend className="fieldset-legend flex items-center justify-between w-full">
                  <span>Plattform</span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs gap-1 text-primary"
                    onClick={() => setShowNewPlatform((v) => !v)}
                  >
                    <Plus className="w-3 h-3" /> Neu
                  </button>
                </legend>
                <select
                  className="select w-full"
                  value={platformId}
                  onChange={(e) => setPlatformId(e.target.value)}
                >
                  <option value="">— Keine Angabe —</option>
                  {localPlatforms.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                      {p.manufacturer ? ` (${p.manufacturer})` : ''}
                    </option>
                  ))}
                </select>
              </fieldset>

              <fieldset className="fieldset">
                <legend className="fieldset-legend flex items-center justify-between w-full">
                  <span>Studio (Entwickler)</span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs gap-1 text-primary"
                    onClick={() =>
                      setQuickCompanyTarget((cur) => (cur === 'studio' ? null : 'studio'))
                    }
                  >
                    <Plus className="w-3 h-3" /> Neu
                  </button>
                </legend>
                <select
                  className="select w-full"
                  value={studioId}
                  onChange={(e) => setStudioId(e.target.value)}
                >
                  <option value="">— Keine Angabe —</option>
                  {studios.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </fieldset>

              <fieldset className="fieldset">
                <legend className="fieldset-legend flex items-center justify-between w-full">
                  <span>Publisher</span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs gap-1 text-primary"
                    onClick={() =>
                      setQuickCompanyTarget((cur) => (cur === 'publisher' ? null : 'publisher'))
                    }
                  >
                    <Plus className="w-3 h-3" /> Neu
                  </button>
                </legend>
                <select
                  className="select w-full"
                  value={publisherId}
                  onChange={(e) => setPublisherId(e.target.value)}
                >
                  <option value="">— Keine Angabe —</option>
                  {publishers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </fieldset>
            </div>

            {showNewPlatform && (
              <div className="p-3 rounded-xl bg-base-200 border border-primary/30 space-y-2">
                <div className="text-xs font-semibold text-primary">Neue Plattform anlegen</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    className="input input-sm"
                    placeholder="Name (z. B. PlayStation 5) *"
                    value={newPlatformName}
                    onChange={(e) => setNewPlatformName(e.target.value)}
                  />
                  <input
                    type="text"
                    className="input input-sm"
                    placeholder="Hersteller (z. B. Sony)"
                    value={newPlatformManufacturer}
                    onChange={(e) => setNewPlatformManufacturer(e.target.value)}
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      className="input input-sm flex-1"
                      placeholder="Kürzel (PS5)"
                      maxLength={20}
                      value={newPlatformAbbrev}
                      onChange={(e) => setNewPlatformAbbrev(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={handleQuickCreatePlatform}
                    >
                      Anlegen
                    </button>
                  </div>
                </div>
              </div>
            )}

            {quickCompanyTarget && (
              <div className="p-3 rounded-xl bg-base-200 border border-primary/30 space-y-2">
                <div className="text-xs font-semibold text-primary">
                  Neues {quickCompanyTarget === 'studio' ? 'Entwicklerstudio' : 'Publisher-Unternehmen'} anlegen
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="text"
                    className="input input-sm flex-1 min-w-48"
                    placeholder="Firmenname (z. B. FromSoftware)"
                    value={newCompanyName}
                    onChange={(e) => setNewCompanyName(e.target.value)}
                  />
                  <label className="label cursor-pointer gap-2 text-xs">
                    <input
                      type="checkbox"
                      className="checkbox checkbox-xs checkbox-primary"
                      checked={newCompanyBothRoles}
                      onChange={(e) => setNewCompanyBothRoles(e.target.checked)}
                    />
                    <span>Auch als {quickCompanyTarget === 'studio' ? 'Publisher' : 'Studio'} freischalten</span>
                  </label>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={handleQuickCreateCompany}
                  >
                    Anlegen
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Zusatzinfos */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <fieldset className="fieldset">
              <legend className="fieldset-legend">Genre</legend>
              <input
                type="text"
                className="input w-full"
                placeholder="z. B. Action-RPG"
                maxLength={100}
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
              />
            </fieldset>

            <fieldset className="fieldset">
              <legend className="fieldset-legend">Release-Jahr</legend>
              <input
                type="number"
                className="input w-full"
                placeholder="2024"
                min={1950}
                max={2100}
                value={releaseYear}
                onChange={(e) => setReleaseYear(e.target.value)}
              />
            </fieldset>

            <fieldset className="fieldset">
              <legend className="fieldset-legend">Spielzeit (Std.)</legend>
              <input
                type="number"
                step="0.5"
                min={0}
                className="input w-full"
                placeholder="45.5"
                value={playtimeHours}
                onChange={(e) => setPlaytimeHours(e.target.value)}
              />
            </fieldset>

            <fieldset className="fieldset">
              <legend className="fieldset-legend">Bewertung (1–10)</legend>
              <select
                className="select w-full"
                value={rating}
                onChange={(e) => setRating(e.target.value)}
              >
                <option value="">— Offen —</option>
                {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((val) => (
                  <option key={val} value={val}>
                    {val} / 10
                  </option>
                ))}
              </select>
            </fieldset>
          </div>

          <div className="flex items-start gap-4">
            <fieldset className="fieldset flex-1">
              <legend className="fieldset-legend">Cover-Bild URL</legend>
              <input
                type="url"
                className="input w-full"
                placeholder="https://..."
                value={coverImageUrl}
                onChange={(e) => setCoverImageUrl(e.target.value)}
              />
            </fieldset>
            <div className="pt-6">
              <GameCover
                title={title || 'Vorschau'}
                coverImageUrl={coverImageUrl.trim() || null}
                className="w-14 h-20"
              />
            </div>
          </div>

          <fieldset className="fieldset">
            <legend className="fieldset-legend">Notizen / Fazit</legend>
            <textarea
              className="textarea w-full h-20"
              placeholder="Persönliche Eindrücke, Highlights oder Notizen zum Durchlauf..."
              maxLength={2000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </fieldset>

          <div className="modal-action pt-2 border-t border-base-300">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={submitting}>
              Abbrechen
            </button>
            <button type="submit" className="btn btn-primary gap-2" disabled={submitting}>
              {submitting ? (
                <span className="loading loading-spinner loading-xs" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {isEdit ? 'Änderungen speichern' : 'Spiel anlegen'}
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
