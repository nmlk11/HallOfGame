import { useEffect, useRef, useState, type RefObject } from 'react';
import { Calendar, Clock, Gamepad2, Star, Trophy } from 'lucide-react';
import { GameCover, StatusBadge } from '../GameVisuals';
import { formatDateDe, type Game, type GameStatus } from '../../types/models';
import { buildCurvePath, type TimelineLayout } from './timelineLayout';

const NODE_STYLE_BY_STATUS: Record<
  GameStatus,
  { dot: string; ring: string; borderHover: string; stem: string }
> = {
  Backlog: {
    dot: 'bg-base-content/50',
    ring: 'ring-base-content/20',
    borderHover: 'hover:border-base-content/40',
    stem: 'from-base-content/40',
  },
  Running: {
    dot: 'bg-info',
    ring: 'ring-info/35',
    borderHover: 'hover:border-info/70',
    stem: 'from-info/70',
  },
  Paused: {
    dot: 'bg-warning',
    ring: 'ring-warning/30',
    borderHover: 'hover:border-warning/70',
    stem: 'from-warning/65',
  },
  Dropped: {
    dot: 'bg-error',
    ring: 'ring-error/30',
    borderHover: 'hover:border-error/70',
    stem: 'from-error/65',
  },
  Story: {
    dot: 'bg-primary',
    ring: 'ring-primary/35',
    borderHover: 'hover:border-primary/70',
    stem: 'from-primary/70',
  },
  HundredPercent: {
    dot: 'bg-success',
    ring: 'ring-success/35',
    borderHover: 'hover:border-success/70',
    stem: 'from-success/70',
  },
};

interface HorizontalTimelineCanvasProps {
  layout: TimelineLayout;
  zoom: number;
  scrollContainerRef: RefObject<HTMLDivElement | null>;
  onSelectGame: (game: Game) => void;
  onWheelZoom: (delta: number) => void;
}

export function HorizontalTimelineCanvas({
  layout,
  zoom,
  scrollContainerRef,
  onSelectGame,
  onWheelZoom,
}: HorizontalTimelineCanvasProps) {
  const [isDragging, setIsDragging] = useState(false);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startScrollLeft: 0,
    moved: false,
  });

  // Mausrad horizontal scrollen (und Ctrl/Cmd + Mausrad zoomen)
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        onWheelZoom(event.deltaY < 0 ? 0.1 : -0.1);
        return;
      }

      if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
        event.preventDefault();
        container.scrollLeft += event.deltaY;
      }
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => container.removeEventListener('wheel', handleWheel);
  }, [scrollContainerRef, onWheelZoom]);

  const handleMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const container = scrollContainerRef.current;
    if (!container) return;

    dragStateRef.current = {
      active: true,
      startX: event.clientX,
      startScrollLeft: container.scrollLeft,
      moved: false,
    };
    setIsDragging(true);
  };

  const handleMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    const container = scrollContainerRef.current;
    if (!container) return;

    const dx = event.clientX - dragStateRef.current.startX;
    if (Math.abs(dx) > 6) {
      dragStateRef.current.moved = true;
    }
    container.scrollLeft = dragStateRef.current.startScrollLeft - dx;
  };

  const endDrag = () => {
    if (!dragStateRef.current.active) return;
    dragStateRef.current.active = false;
    setIsDragging(false);
  };

  const handleCardClick = (game: Game) => {
    if (dragStateRef.current.moved) {
      dragStateRef.current.moved = false;
      return;
    }
    onSelectGame(game);
  };

  const curvePath = buildCurvePath(layout, zoom);
  const isCompact = zoom < 0.8;
  const isDetailed = zoom >= 1.15;
  const coverSizeClass = isCompact
    ? 'w-11 h-14'
    : isDetailed
      ? 'w-16 h-22'
      : 'w-13 h-18';

  const firstNode = layout.nodes[0];
  const lastNode = layout.nodes[layout.nodes.length - 1];
  const lead = Math.round(80 * zoom);
  const pathStartX = firstNode ? Math.max(24, firstNode.x - lead) : 0;
  const pathEndX = lastNode ? lastNode.x + lead : layout.totalWidth;
  const pathSpan = Math.max(1, pathEndX - pathStartX);
  const lastNodeOffsetPct = lastNode
    ? Math.min(96, Math.max(55, ((lastNode.x - pathStartX) / pathSpan) * 100))
    : 85;

  return (
    <div
      ref={scrollContainerRef}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={endDrag}
      onMouseLeave={endDrag}
      className={`timeline-scroll relative w-full overflow-x-auto overflow-y-hidden rounded-2xl border border-base-300 bg-base-100/80 shadow-inner select-none ${
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
    >
      {/* Dezentes Punktraster im Hintergrund */}
      <div
        className="relative timeline-grid-bg"
        style={{
          width: `${layout.totalWidth}px`,
          minWidth: '100%',
          height: `${layout.canvasHeight}px`,
        }}
      >
        {/* Jahres-Trennlinien & Badges */}
        {layout.yearMarkers.map((marker) => (
          <div
            key={marker.year}
            data-timeline-year={marker.year}
            className="pointer-events-none absolute top-0 bottom-0"
            style={{ left: `${marker.x}px` }}
          >
            <div className="h-full border-l border-dashed border-base-content/15" />
            <div className="absolute top-3 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-base-200/95 border border-base-300 text-xs font-bold tracking-wide text-primary shadow-sm">
              {marker.year}
            </div>
          </div>
        ))}

        {/* Geschwungene SVG-Zeitlinie */}
        <svg
          width={layout.totalWidth}
          height={layout.canvasHeight}
          className="pointer-events-none absolute inset-0 overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id="hog-timeline-gradient"
              gradientUnits="userSpaceOnUse"
              x1={pathStartX}
              y1="0"
              x2={pathEndX}
              y2="0"
            >
              <stop offset="0%" stopColor="var(--color-primary)" stopOpacity="0.65" />
              <stop offset="50%" stopColor="var(--color-secondary)" stopOpacity="0.85" />
              <stop
                offset={`${lastNodeOffsetPct.toFixed(1)}%`}
                stopColor="var(--color-accent)"
                stopOpacity="0.95"
              />
              <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {curvePath && (
            <>
              {/* Weicher Glow hinter der Linie */}
              <path
                d={curvePath}
                fill="none"
                stroke="url(#hog-timeline-gradient)"
                strokeWidth={10}
                strokeLinecap="round"
                opacity={0.16}
              />
              {/* Hauptlinie mit sanftem Fade-Out am rechten Ende */}
              <path
                d={curvePath}
                fill="none"
                stroke="url(#hog-timeline-gradient)"
                strokeWidth={3.5}
                strokeLinecap="round"
              />
            </>
          )}
        </svg>

        {/* Spiel-Knoten & Karten */}
        {layout.nodes.map((node) => {
          const { game, x, y, isTop } = node;
          const style = NODE_STYLE_BY_STATUS[game.status];

          return (
            <div key={game.id} className="contents">
              {/* Vertikale Verbindungslinie vom Knoten zur Karte */}
              <div
                className={`pointer-events-none absolute w-0.5 -translate-x-1/2 ${
                  isTop ? `bg-gradient-to-t ${style.stem} to-base-300` : `bg-gradient-to-b ${style.stem} to-base-300`
                }`}
                style={{
                  left: `${x}px`,
                  top: isTop ? `${y - layout.stemLength}px` : `${y}px`,
                  height: `${layout.stemLength}px`,
                }}
              />

              {/* Knotenpunkt auf der Zeitlinie */}
              <div
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-10"
                style={{ left: `${x}px`, top: `${y}px` }}
              >
                {game.status === 'Running' && (
                  <span className="absolute inset-0 rounded-full bg-info/60 animate-ping" />
                )}
                <span
                  className={`relative block w-4 h-4 rounded-full border-2 border-base-100 ring-4 ${style.dot} ${style.ring} shadow`}
                />
              </div>

              {/* Interaktive Spiel-Karte */}
              <button
                type="button"
                onClick={() => handleCardClick(game)}
                className={`group absolute -translate-x-1/2 z-20 text-left rounded-xl bg-base-100/95 border border-base-300 ${style.borderHover} shadow-md hover:shadow-xl transition-all duration-200 hover:-translate-y-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer`}
                style={{
                  left: `${x}px`,
                  width: `${layout.cardWidth}px`,
                  ...(isTop
                    ? { bottom: `${layout.canvasHeight - (y - layout.stemLength)}px` }
                    : { top: `${y + layout.stemLength}px` }),
                }}
                aria-label={`${game.title} – Details anzeigen`}
              >
                <div className={isCompact ? 'p-2.5' : 'p-3'}>
                  <div className="flex gap-2.5 items-start">
                    <GameCover
                      title={game.title}
                      coverImageUrl={game.coverImageUrl}
                      className={coverSizeClass}
                    />

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-start justify-between gap-1">
                        <h3
                          className={`font-bold leading-snug line-clamp-2 group-hover:text-primary transition-colors ${
                            isCompact ? 'text-xs' : 'text-sm'
                          }`}
                        >
                          {game.title}
                        </h3>
                        {game.hallOfFameRank && (
                          <span
                            className="shrink-0 text-amber-400"
                            title={`Hall of Fame Platz ${game.hallOfFameRank}`}
                          >
                            <Trophy className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        <StatusBadge
                          status={game.status}
                          size={isCompact ? 'badge-xs' : 'badge-sm'}
                        />
                      </div>

                      <div className="flex items-center gap-1 text-[11px] opacity-70 pt-0.5">
                        <Calendar className="w-3 h-3 shrink-0 text-primary/80" />
                        <span className="truncate">{formatDateDe(game.startDate)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Zusätzliche Metadaten ab Standard-/Detail-Zoom */}
                  {!isCompact && (game.platform || isDetailed) && (
                    <div className="mt-2 pt-2 border-t border-base-300/70 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] opacity-80">
                      {game.platform && (
                        <span className="inline-flex items-center gap-1 truncate max-w-full">
                          <Gamepad2 className="w-3 h-3 text-secondary shrink-0" />
                          <span className="truncate">
                            {game.platform.abbreviation || game.platform.name}
                          </span>
                        </span>
                      )}

                      {isDetailed && (
                        <div className="flex items-center gap-2 ml-auto">
                          {game.playtimeHours !== null && (
                            <span className="inline-flex items-center gap-0.5">
                              <Clock className="w-3 h-3 text-info" />
                              {game.playtimeHours}h
                            </span>
                          )}
                          {game.rating !== null && (
                            <span className="inline-flex items-center gap-0.5 font-semibold">
                              <Star className="w-3 h-3 text-warning fill-warning" />
                              {game.rating}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
