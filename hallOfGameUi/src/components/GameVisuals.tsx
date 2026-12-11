import { useState } from 'react';
import { Gamepad2, Trophy } from 'lucide-react';
import { resolveCoverUrl } from '../api/client';
import { STATUS_META, type GameStatus } from '../types/models';

interface GameCoverProps {
  title: string;
  coverImageUrl: string | null;
  className?: string;
}

export function GameCover({ title, coverImageUrl, className = 'w-20 h-28' }: GameCoverProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const resolvedUrl = resolveCoverUrl(coverImageUrl);
  const showImage = Boolean(resolvedUrl && failedUrl !== resolvedUrl);

  if (showImage && resolvedUrl) {
    return (
      <img
        src={resolvedUrl}
        alt={`Cover von ${title}`}
        onError={() => setFailedUrl(resolvedUrl)}
        className={`${className} object-cover rounded-lg border border-base-300 bg-base-300 shrink-0`}
        loading="lazy"
      />
    );
  }

  return (
    <div
      className={`${className} rounded-lg border border-base-300 bg-gradient-to-br from-primary/25 via-base-300 to-secondary/25 flex flex-col items-center justify-center p-2 text-center shrink-0`}
      aria-label={`Platzhalter-Cover für ${title}`}
    >
      <Gamepad2 className="w-6 h-6 opacity-70 mb-1" />
      <span className="text-[10px] font-semibold leading-tight line-clamp-2 opacity-80">
        {title}
      </span>
    </div>
  );
}

export function StatusBadge({ status, size = 'badge-sm' }: { status: GameStatus; size?: string }) {
  const meta = STATUS_META[status];
  return <span className={`badge ${meta.badgeClass} ${size} font-medium`}>{meta.label}</span>;
}

export function HallOfFameBadge({ rank }: { rank: number | null }) {
  if (!rank) return null;

  const rankStyles: Record<number, { label: string; classes: string }> = {
    1: {
      label: 'Platz 1',
      classes: 'bg-amber-500/20 text-amber-300 border-amber-400/50',
    },
    2: {
      label: 'Platz 2',
      classes: 'bg-slate-400/20 text-slate-200 border-slate-300/50',
    },
    3: {
      label: 'Platz 3',
      classes: 'bg-orange-600/20 text-orange-300 border-orange-400/50',
    },
  };

  const style = rankStyles[rank];
  if (!style) return null;

  return (
    <span className={`badge badge-sm gap-1 border ${style.classes} font-semibold`}>
      <Trophy className="w-3 h-3" />
      {style.label}
    </span>
  );
}
