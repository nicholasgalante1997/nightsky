import type { Cast } from '../../api/casts';

export interface CastCardProps {
  cast: Cast;
  onTagClick?: (tag: string) => void;
}

export interface CastCardViewProps {
  cast: Cast;
  optimisticPinned: boolean;
  onTagClick?: (tag: string) => void;
  onPin: () => void;
  onDelete: () => void;
}
