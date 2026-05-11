import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { deleteCast, pinCast } from '../../api/casts';
import { memoize, pipeline } from '../../utils/pipeline';
import { CastCardView } from './View';
import type { CastCardProps } from './types';

function CastCardComponent({ cast, onTagClick }: CastCardProps) {
  const [optimisticPinned, setOptimisticPinned] = useState(cast.pinned);
  const queryClient = useQueryClient();

  async function onDelete() {
    await deleteCast(cast.id);
    queryClient.invalidateQueries({ queryKey: ['casts'] });
  }

  async function onPin() {
    setOptimisticPinned((p) => !p);
    try {
      await pinCast(cast.id);
      queryClient.invalidateQueries({ queryKey: ['casts'] });
    } catch {
      setOptimisticPinned(cast.pinned);
    }
  }

  return (
    <CastCardView
      cast={cast}
      optimisticPinned={optimisticPinned}
      onTagClick={onTagClick}
      onPin={onPin}
      onDelete={onDelete}
    />
  );
}

export const CastCard = pipeline(memoize)(CastCardComponent);
