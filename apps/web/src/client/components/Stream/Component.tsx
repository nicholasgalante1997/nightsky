import { useEffect, useRef } from 'react';

import { useCastFeed } from '../../hooks/useCasts';
import { memoize, pipeline } from '../../utils/pipeline';
import { StreamView } from './View';
import type { StreamProps } from './types';

function StreamComponent({ q, tag, onTagClick }: StreamProps) {
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isPending, isError } =
    useCastFeed({ q, tag });

  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;

    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) {
        fetchNextPage();
      }
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  const casts = data?.pages.flatMap((p) => p.casts) ?? [];

  return (
    <StreamView
      casts={casts}
      isPending={isPending}
      isError={isError}
      isFetchingNextPage={isFetchingNextPage}
      sentinelRef={sentinelRef}
      onTagClick={onTagClick}
    />
  );
}

export const Stream = pipeline(memoize)(StreamComponent);
