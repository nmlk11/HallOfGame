import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  GitCommitHorizontal,
  Maximize2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api } from '../api/client';
import { GameDetailModal } from '../components/timeline/GameDetailModal';
import { HorizontalTimelineCanvas } from '../components/timeline/HorizontalTimelineCanvas';
import {
  MAX_ZOOM,
  MIN_ZOOM,
  computeTimelineLayout,
} from '../components/timeline/timelineLayout';
import { useAsyncData } from '../hooks/useAsyncData';
import {
  STATUS_META,
  TIMELINE_STATUSES,
  type Game,
  type GameStatus,
  type Platform,
} from '../types/models';

const EMPTY_GAMES: Game[] = [];
const EMPTY_PLATFORMS: Platform[] = [];

function clampZoom(value: number): number {
  const rounded = Math.round(value * 20) / 20;
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, rounded));
}

function computeAutoFitZoom(games: Game[], viewportWidth: number): number {
  if (games.length === 0 || viewportWidth <= 0) return 1;
  const baseWidth = computeTimelineLayout(games, 1).totalWidth;
  if (baseWidth <= 0) return 1;
  const ideal = (viewportWidth - 24) / baseWidth;
  // Sinnvoller Überblicks-Rahmen beim initialen Laden (gut lesbar, nicht zu klein/groß)
  const bounded = Math.max(0.7, Math.min(1.15, ideal));
  return Math.round(bounded * 20) / 20;
}

export function HorizontalTimelinePage() {
  const [statusFilter, setStatusFilter] = useState<GameStatus | ''>('');
  const [platformFilter, setPlatformFilter] = useState<number | ''>('');
  const [manualZoom, setManualZoom] = useState<number | null>(null);
  const [viewportWidth, setViewportWidth] = useState<number>(1280);
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const timelineKey = `horizontal-timeline|${statusFilter}|${platformFilter}`;
  const {
    data: games,
    loading,
    error,
    reload,
  } = useAsyncData(
    timelineKey,
    () =>
      api.games.list({
        scope: 'timeline',
        status: statusFilter,
        platformId: platformFilter,
        sortOrder: 'asc',
      }),
    EMPTY_GAMES
  );

  const { data: platforms } = useAsyncData(
    'timeline-platforms',
    () => api.platforms.list(),
    EMPTY_PLATFORMS
  );

  // Viewport-Breite für Auto-Fit-Zoom beobachten
  useEffect(() => {
    const element = wrapperRef.current;
    if (!element) return;

    const updateWidth = () => {
      setViewportWidth(element.clientWidth);
    };
    updateWidth();

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setViewportWidth(entry.contentRect.width);
        }
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const autoFitZoom = computeAutoFitZoom(games, viewportWidth);
  const zoom = manualZoom ?? autoFitZoom;
  const layout = computeTimelineLayout(games, zoom);

  // Beim initialen Laden (und Filterwechsel) standardmäßig zu den aktuellsten Spielen rechts scrollen
  useEffect(() => {
    if (loading || games.length === 0) return;
    const container = scrollContainerRef.current;
    if (!container) return;

    const frame = requestAnimationFrame(() => {
      const maxScroll = container.scrollWidth - container.clientWidth;
      if (maxScroll > 0) {
        container.scrollLeft = maxScroll;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [loading, games.length, timelineKey]);

  const handleStepZoom = useCallback(
    (delta: number) => {
      setManualZoom((prev) => clampZoom((prev ?? autoFitZoom) + delta));
    },
    [autoFitZoom]
  );

  const scrollByAmount = (amount: number) => {
    scrollContainerRef.current?.scrollBy({ left: amount, behavior: 'smooth' });
  };

  const scrollToLatest = () => {
    const container = scrollContainerRef.current;
    if (!container) return;
    container.scrollTo({
      left: Math.max(0, container.scrollWidth - container.clientWidth),
      behavior: 'smooth',
    });
  };

  const scrollToYear = (year: string) => {
    const container = scrollContainerRef.current;
    const marker = layout.yearMarkers.find((m) => m.year === year);
    if (!container || !marker) return;
    container.scrollTo({
      left: Math.max(0, marker.x - 48),
      behavior: 'smooth',
    });
  };

  const activeFilterCount = (statusFilter ? 1 : 0) + (platformFilter ? 1 : 0);

  return (
    <div ref={wrapperRef} className="space-y-4">
      {/* Kompakte Kopf- & Steuerungsleiste */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 rounded-2xl bg-base-100/90 border border-base-300 px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-primary/15 text-primary">
              <GitCommitHorizontal className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight leading-tight">
                Gaming-Zeitstrahl
              </h1>
              <p className="text-xs opacity-70">
                Chronologische Reise vom ersten Start bis zu deinen aktuellen Spielen
              </p>
            </div>
          </div>

          <span className="badge badge-neutral badge-sm font-medium">
            {games.length} {games.length === 1 ? 'Spiel' : 'Spiele'}
          </span>
        </div>

        {/* Kontrollen: Jahre, Filter, Zoom, Aktuell */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Jahres-Quickjump */}
          {layout.yearMarkers.length > 1 && (
            <div className="flex items-center gap-1 overflow-x-auto max-w-full py-0.5">
              {layout.yearMarkers.map((marker) => (
                <button
                  key={marker.year}
                  type="button"
                  onClick={() => scrollToYear(marker.year)}
                  className="btn btn-xs btn-ghost border border-base-300/80 hover:border-primary/60 font-semibold"
                  title={`Zum Jahr ${marker.year} springen`}
                >
                  {marker.year}
                </button>
              ))}
            </div>
          )}

          {/* Dezentes Status-/Plattform-Filter-Menü */}
          <div className="dropdown dropdown-end">
            <button
              type="button"
              tabIndex={0}
              className={`btn btn-sm gap-1.5 ${
                activeFilterCount > 0 ? 'btn-primary btn-soft' : 'btn-ghost border border-base-300'
              }`}
              aria-label="Filter öffnen"
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filter</span>
              {activeFilterCount > 0 && (
                <span className="badge badge-primary badge-xs">{activeFilterCount}</span>
              )}
            </button>
            <div
              tabIndex={0}
              className="dropdown-content z-30 mt-2 w-72 rounded-2xl bg-base-100 border border-base-300 shadow-xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider opacity-70">
                  Ansicht filtern
                </span>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs gap-1"
                    onClick={() => {
                      setStatusFilter('');
                      setPlatformFilter('');
                    }}
                  >
                    <RotateCcw className="w-3 h-3" />
                    Zurücksetzen
                  </button>
                )}
              </div>

              <label className="form-control w-full">
                <span className="label-text text-xs font-medium mb-1 block">Status</span>
                <select
                  className="select select-bordered select-sm w-full"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as GameStatus | '')}
                >
                  <option value="">Alle Status</option>
                  {TIMELINE_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {STATUS_META[status].label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="form-control w-full">
                <span className="label-text text-xs font-medium mb-1 block">Plattform</span>
                <select
                  className="select select-bordered select-sm w-full"
                  value={platformFilter}
                  onChange={(e) =>
                    setPlatformFilter(e.target.value ? Number(e.target.value) : '')
                  }
                >
                  <option value="">Alle Plattformen</option>
                  {platforms.map((platform) => (
                    <option key={platform.id} value={platform.id}>
                      {platform.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {/* Zoom-Steuerung */}
          <div className="flex items-center gap-1 rounded-xl bg-base-200/80 border border-base-300 px-2 py-1">
            <button
              type="button"
              className="btn btn-ghost btn-xs btn-square"
              onClick={() => handleStepZoom(-0.15)}
              disabled={zoom <= MIN_ZOOM}
              title="Herauszoomen"
              aria-label="Herauszoomen"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>

            <input
              type="range"
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              step={0.05}
              value={zoom}
              onChange={(e) => setManualZoom(clampZoom(Number(e.target.value)))}
              className="range range-xs range-primary w-20 sm:w-24"
              aria-label="Zoom-Stufe"
            />

            <button
              type="button"
              className="btn btn-ghost btn-xs btn-square"
              onClick={() => handleStepZoom(0.15)}
              disabled={zoom >= MAX_ZOOM}
              title="Hineinzoomen"
              aria-label="Hineinzoomen"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>

            <span className="text-[11px] font-mono tabular-nums w-10 text-center opacity-75">
              {Math.round(zoom * 100)}%
            </span>

            <button
              type="button"
              className="btn btn-ghost btn-xs btn-square"
              onClick={() => setManualZoom(null)}
              title="Optimalen Überblick wiederherstellen"
              aria-label="Auto-Fit Zoom"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Scroll-Pfeile & Aktuell-Sprung */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="btn btn-sm btn-ghost btn-square border border-base-300"
              onClick={() => scrollByAmount(-420)}
              title="Nach links scrollen"
              aria-label="Nach links scrollen"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-ghost btn-square border border-base-300"
              onClick={() => scrollByAmount(420)}
              title="Nach rechts scrollen"
              aria-label="Nach rechts scrollen"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary btn-outline gap-1.5"
              onClick={scrollToLatest}
              title="Zu den aktuellsten Spielen springen"
            >
              <Clock className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Aktuell</span>
            </button>
          </div>
        </div>
      </div>

      {/* Fehlerzustand */}
      {error && (
        <div role="alert" className="alert alert-error shadow-sm">
          <span>{error}</span>
          <button type="button" className="btn btn-sm btn-ghost" onClick={reload}>
            Erneut versuchen
          </button>
        </div>
      )}

      {/* Ladezustand / Leerzustand / Timeline-Canvas */}
      {loading ? (
        <div className="rounded-2xl border border-base-300 bg-base-100/80 h-[540px] flex flex-col items-center justify-center gap-3">
          <span className="loading loading-spinner loading-lg text-primary" />
          <p className="text-sm opacity-70">Zeitstrahl wird geladen…</p>
        </div>
      ) : games.length === 0 ? (
        <div className="rounded-2xl border border-base-300 bg-base-100/80 h-[420px] flex flex-col items-center justify-center text-center p-8 gap-3">
          <GitCommitHorizontal className="w-12 h-12 opacity-30" />
          <h2 className="text-lg font-bold">Keine Spiele für diesen Zeitstrahl gefunden</h2>
          <p className="text-sm opacity-70 max-w-md">
            {activeFilterCount > 0
              ? 'Für die ausgewählten Filter gibt es aktuell keine gestarteten Spiele.'
              : 'Sobald Spiele im Dashboard oder Backlog gestartet wurden, erscheinen sie hier chronologisch auf dem Zeitstrahl.'}
          </p>
          {activeFilterCount > 0 && (
            <button
              type="button"
              className="btn btn-sm btn-outline gap-1.5 mt-1"
              onClick={() => {
                setStatusFilter('');
                setPlatformFilter('');
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Filter zurücksetzen
            </button>
          )}
        </div>
      ) : (
        <HorizontalTimelineCanvas
          layout={layout}
          zoom={zoom}
          scrollContainerRef={scrollContainerRef}
          onSelectGame={setSelectedGame}
          onWheelZoom={handleStepZoom}
        />
      )}

      {/* Dezente Legende & Bedienungshinweis */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1 text-xs opacity-70">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-info" />
            Laufend
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-primary" />
            Story
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-success" />
            100%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-warning" />
            Pausiert
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-error" />
            Abgebrochen
          </span>
        </div>

        <span>Ziehen oder Scrollen zum Navigieren · Strg/Cmd + Mausrad zum Zoomen · Klick für Details</span>
      </div>

      {/* Reines Lese-Detail-Modal */}
      <GameDetailModal game={selectedGame} onClose={() => setSelectedGame(null)} />
    </div>
  );
}
