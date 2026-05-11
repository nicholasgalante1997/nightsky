import { useEffect, useRef } from 'react';

import { useCastFeed } from '../../hooks/useCasts';
import { CastCard } from '../CastCard';

interface Props {
  q?: string;
  tag?: string;
  onTagClick?: (tag: string) => void;
}

export function Stream({ q, tag, onTagClick }: Props) {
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

  if (isPending) return <p className="stream__status">Loading…</p>;
  if (isError) return <p className="stream__status">Failed to load casts.</p>;

  const casts = data.pages.flatMap((p) => p.casts);

  return (
    <div className="stream">
      {casts.length === 0 && <p className="stream__empty">No casts yet.</p>}
      {casts.map((cast) => (
        <CastCard key={cast.id} cast={cast} onTagClick={onTagClick} />
      ))}
      <div ref={sentinelRef} className="stream__sentinel" aria-hidden="true" />
      {isFetchingNextPage && <p className="stream__status">Loading more…</p>}
    </div>
  );
}
