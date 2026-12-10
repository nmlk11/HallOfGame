import type { Game } from '../../types/models';

export const MIN_ZOOM = 0.6;
export const MAX_ZOOM = 1.5;

export interface TimelineNodeLayout {
  game: Game;
  x: number;
  y: number;
  isTop: boolean;
  year: string;
}

export interface TimelineYearMarker {
  year: string;
  x: number;
}

export interface TimelineLayout {
  nodes: TimelineNodeLayout[];
  yearMarkers: TimelineYearMarker[];
  totalWidth: number;
  canvasHeight: number;
  axisY: number;
  cardWidth: number;
  stemLength: number;
}

function getGameYear(game: Game): string {
  if (game.startDate && game.startDate.length >= 4) {
    return game.startDate.slice(0, 4);
  }
  return game.releaseYear ? String(game.releaseYear) : 'Ohne Jahr';
}

export function computeTimelineLayout(games: Game[], zoom: number): TimelineLayout {
  const clampedZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
  const nodeSpacing = Math.round(230 * clampedZoom);
  const yearGap = Math.round(68 * clampedZoom);
  const sidePadding = Math.round(160 * clampedZoom);
  const cardWidth = Math.round(Math.max(196, Math.min(300, 252 * clampedZoom)));
  const canvasHeight = Math.round(580 + (clampedZoom - 1) * 90);
  const axisY = Math.round(canvasHeight / 2);
  const waveAmp = Math.round(24 * clampedZoom);
  const stemLength = Math.round(34 + clampedZoom * 14);

  const nodes: TimelineNodeLayout[] = [];
  const yearMarkers: TimelineYearMarker[] = [];

  let cursorX = sidePadding;
  let previousYear: string | null = null;

  games.forEach((game, index) => {
    const year = getGameYear(game);
    if (index > 0) {
      cursorX += nodeSpacing;
      if (previousYear !== null && year !== previousYear) {
        cursorX += yearGap;
      }
    }

    if (year !== previousYear) {
      yearMarkers.push({
        year,
        x:
          index === 0
            ? Math.max(48, cursorX - Math.round(nodeSpacing * 0.42))
            : cursorX - Math.round((nodeSpacing + yearGap) * 0.42),
      });
      previousYear = year;
    }

    const isTop = index % 2 === 0;
    const y = axisY + (isTop ? -waveAmp : waveAmp);

    nodes.push({
      game,
      x: cursorX,
      y,
      isTop,
      year,
    });
  });

  const totalWidth =
    nodes.length > 0 ? nodes[nodes.length - 1].x + sidePadding : Math.round(640 * clampedZoom);

  return {
    nodes,
    yearMarkers,
    totalWidth,
    canvasHeight,
    axisY,
    cardWidth,
    stemLength,
  };
}

export function buildCurvePath(layout: TimelineLayout, zoom: number): string {
  const { nodes, axisY } = layout;
  if (nodes.length === 0) return '';

  const lead = Math.round(80 * zoom);
  const first = nodes[0];
  const last = nodes[nodes.length - 1];

  const startX = Math.max(24, first.x - lead);
  const endX = last.x + lead;

  const segments: string[] = [
    `M ${startX} ${axisY}`,
    `C ${startX + (first.x - startX) * 0.5} ${axisY}, ${startX + (first.x - startX) * 0.5} ${first.y}, ${first.x} ${first.y}`,
  ];

  for (let i = 1; i < nodes.length; i += 1) {
    const prev = nodes[i - 1];
    const curr = nodes[i];
    const midX = (prev.x + curr.x) / 2;
    segments.push(`C ${midX} ${prev.y}, ${midX} ${curr.y}, ${curr.x} ${curr.y}`);
  }

  segments.push(
    `C ${last.x + (endX - last.x) * 0.5} ${last.y}, ${last.x + (endX - last.x) * 0.5} ${axisY}, ${endX} ${axisY}`
  );

  return segments.join(' ');
}
