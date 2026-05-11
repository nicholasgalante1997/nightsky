import type { RefObject } from 'react';
import type { Cast } from '../../api/casts';

export interface StreamProps {
  q?: string;
  tag?: string;
  onTagClick?: (tag: string) => void;
}

export interface StreamViewProps {
  casts: Cast[];
  isPending: boolean;
  isError: boolean;
  isFetchingNextPage: boolean;
  sentinelRef: RefObject<HTMLDivElement | null>;
  onTagClick?: (tag: string) => void;
}
