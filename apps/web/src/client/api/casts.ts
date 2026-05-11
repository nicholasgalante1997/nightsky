import { z } from 'zod';

import { getStoredToken } from '../hooks/useAuth';

export const CastSchema = z.object({
  id: z.string(),
  body: z.string(),
  chars: z.number(),
  tags: z.array(z.string()),
  created_at: z.string(),
  edited_at: z.string().nullable(),
  pinned: z.boolean()
});

const CastsPageSchema = z.object({
  casts: z.array(CastSchema),
  next_cursor: z.string().nullable()
});

export type Cast = z.infer<typeof CastSchema>;
export type CastsPage = z.infer<typeof CastsPageSchema>;

function authHeaders(): HeadersInit {
  const token = getStoredToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token ?? ''}`
  };
}

export async function fetchCasts(params: {
  cursor?: string;
  limit?: number;
  q?: string;
  tag?: string;
  pinned?: boolean;
}): Promise<CastsPage> {
  const url = new URL('/api/casts', window.location.origin);
  if (params.cursor) url.searchParams.set('cursor', params.cursor);
  if (params.limit) url.searchParams.set('limit', String(params.limit));
  if (params.q) url.searchParams.set('q', params.q);
  if (params.tag) url.searchParams.set('tag', params.tag);
  if (params.pinned !== undefined) url.searchParams.set('pinned', String(params.pinned));

  const res = await fetch(url, { headers: authHeaders() });
  if (!res.ok) throw new Error(`fetchCasts failed: ${res.status}`);
  return CastsPageSchema.parse(await res.json());
}

export async function createCast(body: string): Promise<Cast> {
  const res = await fetch('/api/casts', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ body })
  });
  if (!res.ok) throw new Error(`createCast failed: ${res.status}`);
  return CastSchema.parse(await res.json());
}

export async function deleteCast(id: string): Promise<void> {
  const res = await fetch(`/api/casts/${id}`, {
    method: 'DELETE',
    headers: authHeaders()
  });
  if (!res.ok && res.status !== 404) throw new Error(`deleteCast failed: ${res.status}`);
}

export async function pinCast(id: string): Promise<Cast> {
  const res = await fetch(`/api/casts/${id}/pin`, {
    method: 'POST',
    headers: authHeaders()
  });
  if (!res.ok) throw new Error(`pinCast failed: ${res.status}`);
  return CastSchema.parse(await res.json());
}

export async function updateCast(id: string, body: string): Promise<Cast> {
  const res = await fetch(`/api/casts/${id}`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify({ body })
  });
  if (!res.ok) throw new Error(`updateCast failed: ${res.status}`);
  return CastSchema.parse(await res.json());
}
