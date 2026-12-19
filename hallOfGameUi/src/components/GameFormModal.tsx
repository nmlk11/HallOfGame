import { useEffect, useState, type FormEvent } from 'react';
import { Check, Database, Hash, Plus, RefreshCw, Save, Sparkles, Trash2, X } from 'lucide-react';
import { api } from '../api/client';
import {
  ALL_STATUSES,
  STATUS_META,
  isTimelineStatus,
  todayIsoDate,
  type Company,
  type Game,
  type GameStatus,
  type IgdbCompanySuggestion,
  type IgdbGameDetails,
  type IgdbPlatformSuggestion,
  type Platform,
  type SaveGamePayload,
} from '../types/models';
import { GameCover } from './GameVisuals';
import { IgdbIdLookupPanel } from './IgdbIdLookupPanel';
import { IgdbSearchPanel } from './IgdbSearchPanel';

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

  const [igdbEnabled, setIgdbEnabled] = useState<boolean>(false);
  const [igdbStatusLoaded, setIgdbStatusLoaded] = useState<boolean>(false);
  const [inputMode, setInputMode] = useState<'igdb' | 'igdb-id' | 'manual'>('manual');
  const [showEditIgdbSearch, setShowEditIgdbSearch] = useState<boolean>(false);
  const [editIgdbMode, setEditIgdbMode] = useState<'igdb' | 'igdb-id'>(
    initialGame?.igdbId ? 'igdb-id' : 'igdb'
  );
  const [igdbImportedTitle, setIgdbImportedTitle] = useState<string | null>(null);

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
  const [igdbId, setIgdbId] = useState<number | null>(initialGame?.igdbId ?? null);

  // Cover-Zustand: bestehender DB-Blob vs. neue externe URL vs. entfernt
  const [existingCoverUrl, setExistingCoverUrl] = useState<string | null>(
    initialGame?.hasCoverBlob ? initialGame.coverImageUrl : null
  );
  const [coverImageUrl, setCoverImageUrl] = useState<string>(
    initialGame && !initialGame.hasCoverBlob ? (initialGame.coverImageUrl ?? '') : ''
  );
  const [removeCover, setRemoveCover] = useState<boolean>(false);

  const [playtimeHours, setPlaytimeHours] = useState<string>(
    initialGame?.playtimeHours != null ? String(initialGame.playtimeHours) : ''
  );
  const [rating, setRating] = useState<string>(
    initialGame?.rating != null ? String(initialGame.rating) : ''
  );
  const [notes, setNotes] = useState<string>(initialGame?.notes ?? '');

  const [localPlatforms, setLocalPlatforms] = useState<Platform[]>(platforms);
  const [localCompanies, setLocalCompanies] = useState<Company[]>(companies);

  // IGDB-Vorschläge & Auto-Anlage
  const [studioNameToCreate, setStudioNameToCreate] = useState<string | null>(null);
  const [publisherNameToCreate, setPublisherNameToCreate] = useState<string | null>(null);
  const [studioSuggestions, setStudioSuggestions] = useState<IgdbCompanySuggestion[]>([]);
  const [publisherSuggestions, setPublisherSuggestions] = useState<IgdbCompanySuggestion[]>([]);
  const [platformSuggestions, setPlatformSuggestions] = useState<IgdbPlatformSuggestion[]>([]);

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

  useEffect(() => {
    let active = true;
    void api.igdb.status().then((res) => {
      if (!active) return;
      setIgdbEnabled(res.enabled);
      setIgdbStatusLoaded(true);
      if (!isEdit && res.enabled) {
        setInputMode('igdb');
      }
    });
    return () => {
      active = false;
    };
  }, [isEdit]);

  const requiresStartDate = isTimelineStatus(status);
  const studios = localCompanies.filter((c) => c.isStudio);
  const publishers = localCompanies.filter((c) => c.isPublisher);

  const applyCompanySuggestion = (
    role: 'studio' | 'publisher',
    suggestion: IgdbCompanySuggestion
  ) => {
    const localMatch = localCompanies.find(
      (c) =>
        (suggestion.matchedCompanyId && c.id === suggestion.matchedCompanyId) ||
        c.name.toLowerCase() === suggestion.name.toLowerCase()
    );

    const hasRequiredRole =
      role === 'studio' ? Boolean(localMatch?.isStudio) : Boolean(localMatch?.isPublisher);

    if (localMatch && hasRequiredRole) {
      if (role === 'studio') {
        setStudioId(String(localMatch.id));
        setStudioNameToCreate(null);
      } else {
        setPublisherId(String(localMatch.id));
        setPublisherNameToCreate(null);
      }
    } else {
      if (role === 'studio') {
        setStudioId('');
        setStudioNameToCreate(suggestion.name);
      } else {
        setPublisherId('');
        setPublisherNameToCreate(suggestion.name);
      }
    }
  };

  const handleApplyIgdbDetails = (details: IgdbGameDetails) => {
    setError(null);
    setIgdbId(details.igdbId);
    setTitle(details.title);
    if (details.releaseYear != null) {
      setReleaseYear(String(details.releaseYear));
    }
    if (details.genre) {
      setGenre(details.genre);
    }
    if (details.coverImageUrl) {
      setCoverImageUrl(details.coverImageUrl);
      setRemoveCover(false);
    }

    setStudioSuggestions(details.studios);
    if (details.studios.length > 0) {
      applyCompanySuggestion('studio', details.studios[0]);
    } else {
      setStudioNameToCreate(null);
    }

    setPublisherSuggestions(details.publishers);
    if (details.publishers.length > 0) {
      applyCompanySuggestion('publisher', details.publishers[0]);
    } else {
      setPublisherNameToCreate(null);
    }

    setPlatformSuggestions(details.platforms);
    if (!platformId) {
      const matchedPlatforms = details.platforms.filter((p) => p.matchedPlatformId !== null);
      if (matchedPlatforms.length === 1 && matchedPlatforms[0].matchedPlatformId) {
        setPlatformId(String(matchedPlatforms[0].matchedPlatformId));
      }
    }

    setIgdbImportedTitle(details.title);
    setShowEditIgdbSearch(false);
  };

  const handlePlatformSuggestionClick = (suggestion: IgdbPlatformSuggestion) => {
    const matched = localPlatforms.find(
      (p) =>
        (suggestion.matchedPlatformId && p.id === suggestion.matchedPlatformId) ||
        p.name.toLowerCase() === suggestion.name.toLowerCase()
    );

    if (matched) {
      setPlatformId(String(matched.id));
      setShowNewPlatform(false);
      return;
    }

    setNewPlatformName(suggestion.name);
    setNewPlatformAbbrev(suggestion.abbreviation ?? '');
    setNewPlatformManufacturer('');
    setShowNewPlatform(true);
  };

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
        setStudioNameToCreate(null);
      } else {
        setPublisherId(String(created.id));
        setPublisherNameToCreate(null);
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

    const trimmedNewCoverUrl = coverImageUrl.trim();
    const effectiveCoverUrl = removeCover
      ? null
      : trimmedNewCoverUrl || existingCoverUrl || null;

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
      coverImageUrl: effectiveCoverUrl,
      playtimeHours: playtimeHours !== '' ? Number(playtimeHours) : null,
      rating: rating !== '' ? Number(rating) : null,
      notes: notes.trim() || null,
      igdbId,
      studioNameToCreate: studioId ? null : studioNameToCreate,
      publisherNameToCreate: publisherId ? null : publisherNameToCreate,
      removeCover,
    };

    const willAutoCreateCompany = Boolean(
      payload.studioNameToCreate || payload.publisherNameToCreate
    );

    setSubmitting(true);
    try {
      const saved = initialGame
        ? await api.games.update(initialGame.id, payload)
        : await api.games.create(payload);
      if (willAutoCreateCompany) {
        await onMasterDataCreated?.();
      }
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Spiel konnte nicht gespeichert werden.');
    } finally {
      setSubmitting(false);
    }
  };

  const previewCoverUrl = removeCover
    ? null
    : coverImageUrl.trim() || existingCoverUrl || null;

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

        {/* Modus-Umschalter beim Neuanlegen (wenn IGDB aktiviert ist) */}
        {!isEdit && igdbStatusLoaded && igdbEnabled && (
          <div className="mt-4 space-y-3">
            <div role="tablist" className="tabs tabs-box tabs-sm w-fit">
              <button
                type="button"
                role="tab"
                className={`tab gap-1.5 ${inputMode === 'igdb' ? 'tab-active font-semibold' : ''}`}
                onClick={() => setInputMode('igdb')}
              >
                <Sparkles className="w-3.5 h-3.5" />
                IGDB-Suche
              </button>
              <button
                type="button"
                role="tab"
                className={`tab gap-1.5 ${inputMode === 'igdb-id' ? 'tab-active font-semibold' : ''}`}
                onClick={() => setInputMode('igdb-id')}
              >
                <Hash className="w-3.5 h-3.5" />
                IGDB-ID
              </button>
              <button
                type="button"
                role="tab"
                className={`tab ${inputMode === 'manual' ? 'tab-active font-semibold' : ''}`}
                onClick={() => setInputMode('manual')}
              >
                Manuell
              </button>
            </div>

            {inputMode === 'igdb' && (
              <IgdbSearchPanel onSelectDetails={handleApplyIgdbDetails} />
            )}

            {inputMode === 'igdb-id' && (
              <IgdbIdLookupPanel onSelectDetails={handleApplyIgdbDetails} />
            )}
          </div>
        )}

        {/* Nachladen im Bearbeiten-Modus (wenn IGDB aktiviert ist) */}
        {isEdit && igdbStatusLoaded && igdbEnabled && (
          <div className="mt-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                className="btn btn-xs btn-outline btn-primary gap-1.5"
                onClick={() => setShowEditIgdbSearch((v) => !v)}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {showEditIgdbSearch
                  ? 'IGDB-Suche schließen'
                  : 'Daten / Cover über IGDB nachladen'}
              </button>
              {igdbId && (
                <span className="badge badge-ghost badge-xs">IGDB-ID #{igdbId}</span>
              )}
            </div>

            {showEditIgdbSearch && (
              <div className="space-y-2">
                <div role="tablist" className="tabs tabs-box tabs-xs w-fit">
                  <button
                    type="button"
                    role="tab"
                    className={`tab gap-1 ${editIgdbMode === 'igdb' ? 'tab-active font-semibold' : ''}`}
                    onClick={() => setEditIgdbMode('igdb')}
                  >
                    <Sparkles className="w-3 h-3" />
                    IGDB-Suche
                  </button>
                  <button
                    type="button"
                    role="tab"
                    className={`tab gap-1 ${editIgdbMode === 'igdb-id' ? 'tab-active font-semibold' : ''}`}
                    onClick={() => setEditIgdbMode('igdb-id')}
                  >
                    <Hash className="w-3 h-3" />
                    IGDB-ID
                  </button>
                </div>

                {editIgdbMode === 'igdb' ? (
                  <IgdbSearchPanel
                    initialQuery={title}
                    onSelectDetails={handleApplyIgdbDetails}
                    compact
                  />
                ) : (
                  <IgdbIdLookupPanel
                    initialIgdbId={igdbId}
                    onSelectDetails={handleApplyIgdbDetails}
                    compact
                  />
                )}
              </div>
            )}
          </div>
        )}

        {igdbImportedTitle && (
          <div className="alert alert-success alert-soft py-2 text-xs mt-3 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Check className="w-4 h-4 shrink-0" />
              <span>
                Metadaten für <strong>{igdbImportedTitle}</strong> von IGDB übernommen. Ergänze bei
                Bedarf Status, Datum &amp; Plattform und speichere das Spiel.
              </span>
            </span>
          </div>
        )}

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

          {/* Plattform, Studio, Publisher + Schnell-Anlage */}
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
              <fieldset className="fieldset min-w-0">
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
                  className="select w-full min-w-0"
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
                {platformSuggestions.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1.5 min-w-0">
                    {platformSuggestions.slice(0, 6).map((p) => {
                      const localMatch = localPlatforms.find(
                        (lp) =>
                          (p.matchedPlatformId && lp.id === p.matchedPlatformId) ||
                          lp.name.toLowerCase() === p.name.toLowerCase()
                      );
                      const isSelected = Boolean(localMatch && platformId === String(localMatch.id));
                      return (
                        <button
                          key={p.name}
                          type="button"
                          className={`badge badge-xs max-w-full cursor-pointer gap-1 ${
                            isSelected
                              ? 'badge-primary'
                              : localMatch
                                ? 'badge-outline badge-primary'
                                : 'badge-ghost'
                          }`}
                          title={
                            localMatch
                              ? `Plattform "${localMatch.name}" auswählen`
                              : `Plattform "${p.name}" neu anlegen`
                          }
                          onClick={() => handlePlatformSuggestionClick(p)}
                        >
                          {localMatch ? null : <Plus className="w-2.5 h-2.5 shrink-0" />}
                          <span className="truncate">{p.abbreviation || p.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </fieldset>

              <fieldset className="fieldset min-w-0">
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
                  className="select w-full min-w-0"
                  value={studioId}
                  onChange={(e) => {
                    setStudioId(e.target.value);
                    if (e.target.value) setStudioNameToCreate(null);
                  }}
                >
                  <option value="">— Keine Angabe —</option>
                  {studios.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {studioNameToCreate && !studioId && (
                  <div
                    className="mt-1.5 flex items-center justify-between gap-1 px-2 py-1 rounded-md bg-primary/15 border border-primary/30 text-[11px] min-w-0 w-full overflow-hidden"
                    title={`Wird beim Speichern neu angelegt: ${studioNameToCreate}`}
                  >
                    <span className="truncate min-w-0 flex-1">
                      Neu: <strong>{studioNameToCreate}</strong>
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs btn-circle h-4 w-4 min-h-0 shrink-0"
                      onClick={() => setStudioNameToCreate(null)}
                      title="Verwerfen"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
                {studioSuggestions.length > 1 && (
                  <div className="flex flex-wrap gap-1 mt-1.5 min-w-0">
                    {studioSuggestions.map((s) => {
                      const isActive =
                        (studioNameToCreate?.toLowerCase() === s.name.toLowerCase() && !studioId) ||
                        Boolean(
                          studioId &&
                            localCompanies.some(
                              (c) =>
                                String(c.id) === studioId &&
                                c.name.toLowerCase() === s.name.toLowerCase()
                            )
                        );
                      return (
                        <button
                          key={s.name}
                          type="button"
                          title={s.name}
                          className={`badge badge-xs max-w-full cursor-pointer ${
                            isActive
                              ? 'badge-primary'
                              : 'badge-outline hover:badge-primary'
                          }`}
                          onClick={() => applyCompanySuggestion('studio', s)}
                        >
                          <span className="truncate">{s.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </fieldset>

              <fieldset className="fieldset min-w-0">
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
                  className="select w-full min-w-0"
                  value={publisherId}
                  onChange={(e) => {
                    setPublisherId(e.target.value);
                    if (e.target.value) setPublisherNameToCreate(null);
                  }}
                >
                  <option value="">— Keine Angabe —</option>
                  {publishers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {publisherNameToCreate && !publisherId && (
                  <div
                    className="mt-1.5 flex items-center justify-between gap-1 px-2 py-1 rounded-md bg-primary/15 border border-primary/30 text-[11px] min-w-0 w-full overflow-hidden"
                    title={`Wird beim Speichern neu angelegt: ${publisherNameToCreate}`}
                  >
                    <span className="truncate min-w-0 flex-1">
                      Neu: <strong>{publisherNameToCreate}</strong>
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs btn-circle h-4 w-4 min-h-0 shrink-0"
                      onClick={() => setPublisherNameToCreate(null)}
                      title="Verwerfen"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
                {publisherSuggestions.length > 1 && (
                  <div className="flex flex-wrap gap-1 mt-1.5 min-w-0">
                    {publisherSuggestions.map((p) => {
                      const isActive =
                        (publisherNameToCreate?.toLowerCase() === p.name.toLowerCase() &&
                          !publisherId) ||
                        Boolean(
                          publisherId &&
                            localCompanies.some(
                              (c) =>
                                String(c.id) === publisherId &&
                                c.name.toLowerCase() === p.name.toLowerCase()
                            )
                        );
                      return (
                        <button
                          key={p.name}
                          type="button"
                          title={p.name}
                          className={`badge badge-xs max-w-full cursor-pointer ${
                            isActive
                              ? 'badge-primary'
                              : 'badge-outline hover:badge-primary'
                          }`}
                          onClick={() => applyCompanySuggestion('publisher', p)}
                        >
                          <span className="truncate">{p.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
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
                  Neues{' '}
                  {quickCompanyTarget === 'studio' ? 'Entwicklerstudio' : 'Publisher-Unternehmen'}{' '}
                  anlegen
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
                    <span>
                      Auch als {quickCompanyTarget === 'studio' ? 'Publisher' : 'Studio'}{' '}
                      freischalten
                    </span>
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

          {/* Cover-Art & DB-Blob-Status */}
          <div className="flex items-start gap-4">
            <fieldset className="fieldset flex-1">
              <legend className="fieldset-legend flex items-center justify-between w-full">
                <span>Cover-Bild URL (wird in DB gespeichert)</span>
                {previewCoverUrl && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs gap-1 text-error"
                    onClick={() => {
                      setCoverImageUrl('');
                      setExistingCoverUrl(null);
                      setRemoveCover(true);
                    }}
                  >
                    <Trash2 className="w-3 h-3" /> Entfernen
                  </button>
                )}
              </legend>
              <input
                type="url"
                className="input w-full"
                placeholder={
                  existingCoverUrl && !removeCover
                    ? 'Neue Bild-URL zum Ersetzen eingeben (optional)...'
                    : 'https://...'
                }
                value={coverImageUrl}
                onChange={(e) => {
                  setCoverImageUrl(e.target.value);
                  if (e.target.value.trim()) {
                    setRemoveCover(false);
                  }
                }}
              />
              {existingCoverUrl && !coverImageUrl.trim() && !removeCover ? (
                <span className="text-[11px] opacity-70 flex items-center gap-1 mt-1">
                  <Database className="w-3 h-3 text-success" />
                  Cover ist als Blob in der Datenbank gespeichert.
                </span>
              ) : coverImageUrl.trim() ? (
                <span className="text-[11px] opacity-70 flex items-center gap-1 mt-1">
                  <Database className="w-3 h-3 text-primary" />
                  Bild wird beim Speichern heruntergeladen und in der Datenbank gesichert.
                </span>
              ) : null}
            </fieldset>
            <div className="pt-6">
              <GameCover
                title={title || 'Vorschau'}
                coverImageUrl={previewCoverUrl}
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
