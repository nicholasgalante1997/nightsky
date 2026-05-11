import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import { createCast, fetchCasts, type CastsPage } from '../api/casts';

const CASTS_KEY = (params: { q?: string; tag?: string }) => ['casts', params] as const;

export function useCastFeed(params: { q?: string; tag?: string } = {}) {
  return useInfiniteQuery({
    queryKey: CASTS_KEY(params),
    queryFn: ({ pageParam }) =>
      fetchCasts({ ...params, cursor: pageParam as string | undefined }),
    getNextPageParam: (last: CastsPage) => last.next_cursor ?? undefined,
    initialPageParam: undefined as string | undefined
  });
}

export function useCreateCast() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createCast,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['casts'] });
    }
  });
}
