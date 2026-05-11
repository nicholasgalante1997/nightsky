import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { type Cast, CastSchema, deleteCast, updateCast } from '../api/casts';
import { SidebarNav } from '../components/SidebarNav';
import { getStoredToken } from '../hooks/useAuth';
import { relativeTime } from '../utils/time';

async function fetchCast(id: string): Promise<Cast> {
  const token = getStoredToken();
  const res = await fetch(`/api/casts/${id}`, {
    headers: { Authorization: `Bearer ${token ?? ''}` }
  });
  if (!res.ok) throw new Error(`fetchCast failed: ${res.status}`);
  return CastSchema.parse(await res.json());
}

function IconEdit() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zm17.71-10.21a1 1 0 000-1.41l-2.34-2.34a1 1 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" />
    </svg>
  );
}

function IconTrash() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" />
    </svg>
  );
}

function IconBack() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
    </svg>
  );
}

export function SingleCast() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [editBody, setEditBody] = useState('');

  const { data: cast, isPending, isError } = useQuery({
    queryKey: ['cast', id],
    queryFn: () => fetchCast(id!)
  });

  async function saveEdit() {
    if (!id) return;
    await updateCast(id, editBody);
    queryClient.invalidateQueries({ queryKey: ['cast', id] });
    queryClient.invalidateQueries({ queryKey: ['casts'] });
    setEditing(false);
  }

  async function handleDelete() {
    if (!id) return;
    await deleteCast(id);
    queryClient.invalidateQueries({ queryKey: ['casts'] });
    navigate('/');
  }

  function startEdit() {
    setEditBody(cast!.body);
    setEditing(true);
  }

  return (
    <div className="app-layout">
      <SidebarNav />

      <main className="app-main">
        <header className="feed-header">
          <button onClick={() => navigate(-1)} className="feed-header__back">
            <IconBack />
          </button>
          <h1 className="feed-title">Cast</h1>
        </header>

        {isPending && <p className="single-cast__status">Loading…</p>}
        {(isError || (!isPending && !cast)) && (
          <p className="single-cast__status">Cast not found.</p>
        )}

        {cast && (
          <div className="single-cast">
            <div className="single-cast__author">
              <div className="single-cast__author-avatar">M</div>
              <div className="single-cast__author-info">
                <span className="single-cast__display-name">Monologue</span>
                <span className="single-cast__handle">@you</span>
              </div>
            </div>

            {editing ? (
              <div className="single-cast__edit">
                <textarea
                  className="single-cast__textarea"
                  value={editBody}
                  onChange={(e) => setEditBody(e.target.value)}
                  rows={6}
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setEditing(false);
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') saveEdit();
                  }}
                />
                <div className="single-cast__edit-actions">
                  <button onClick={saveEdit} className="single-cast__btn-save">
                    Save
                  </button>
                  <button onClick={() => setEditing(false)} className="single-cast__btn-cancel">
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <p className="single-cast__body">{cast.body}</p>
            )}

            <div className="single-cast__meta">
              <span className="single-cast__timestamp">
                {relativeTime(cast.created_at)}
                {cast.edited_at && ' · edited'}
              </span>
              {cast.tags.length > 0 && (
                <div className="single-cast__tags">
                  {cast.tags.map((tag) => (
                    <span key={tag} className="single-cast__tag">
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="single-cast__actions">
              {!editing && (
                <button onClick={startEdit} className="single-cast__btn-edit">
                  <IconEdit />
                  Edit
                </button>
              )}
              <button onClick={handleDelete} className="single-cast__btn-delete">
                <IconTrash />
                Delete
              </button>
            </div>
          </div>
        )}
      </main>

      <aside className="sidebar-right" />
    </div>
  );
}
