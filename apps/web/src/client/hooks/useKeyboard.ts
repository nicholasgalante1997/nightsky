import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { pinCast } from '../api/casts';

export function useGlobalKeyboard() {
  const queryClient = useQueryClient();

  useEffect(() => {
    async function handler(e: KeyboardEvent) {
      const active = document.activeElement;
      if (!active) return;
      if (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT') return;

      if (e.key === 'p' || e.key === 'P') {
        const castId = (active as HTMLElement).dataset['castId'];
        if (!castId) return;
        e.preventDefault();
        try {
          await pinCast(castId);
          queryClient.invalidateQueries({ queryKey: ['casts'] });
        } catch {
          // noop — optimistic update handled by CastCard
        }
      }
    }

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [queryClient]);
}
