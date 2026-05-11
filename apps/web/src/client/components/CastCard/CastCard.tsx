import { useState } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';

import { type Cast, deleteCast, pinCast } from '../../api/casts';
import { relativeTime } from '../../utils/time';

interface Props {
  cast: Cast;
  onTagClick?: (tag: string) => void;
}

function IconEdit() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zm17.71-10.21a1 1 0 000-1.41l-2.34-2.34a1 1 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" />
    </svg>
  );
}

function IconPin({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {filled ? (
        <path d="M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2z" />
      ) : (
        <path d="M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2zm0 15l-5-2.18L7 18V5h10v13z" />
      )}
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

function IconPinSmall() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2z" />
    </svg>
  );
}

export function CastCard({ cast, onTagClick }: Props) {
  const [optimisticPinned, setOptimisticPinned] = useState(cast.pinned);
  const queryClient = useQueryClient();

  async function handleDelete() {
    await deleteCast(cast.id);
    queryClient.invalidateQueries({ queryKey: ['casts'] });
  }

  async function handlePin() {
    setOptimisticPinned((p) => !p);
    try {
      await pinCast(cast.id);
      queryClient.invalidateQueries({ queryKey: ['casts'] });
    } catch {
      setOptimisticPinned(cast.pinned);
    }
  }

  return (
    <article
      className="cast-card"
      data-pinned={optimisticPinned}
      data-cast-id={cast.id}
      tabIndex={0}
    >
      <div className="cast-card__avatar">
        <div className="cast-card__avatar-circle">M</div>
      </div>

      <div className="cast-card__content">
        {optimisticPinned && (
          <div className="cast-card__pinned-label">
            <IconPinSmall />
            Pinned
          </div>
        )}

        <div className="cast-card__header">
          <span className="cast-card__display-name">Monologue</span>
          <span className="cast-card__handle">@you</span>
          <span className="cast-card__sep">·</span>
          <span className="cast-card__timestamp" title={cast.created_at}>
            {relativeTime(cast.created_at)}
            {cast.edited_at && ' (edited)'}
          </span>
        </div>

        <div className="cast-card__body">
          <Link to={`/cast/${cast.id}`} className="cast-card__body-link">
            {cast.body}
          </Link>
        </div>

        {cast.tags.length > 0 && (
          <div className="cast-card__tags">
            {cast.tags.map((tag) => (
              <button key={tag} className="cast-card__tag" onClick={() => onTagClick?.(tag)}>
                #{tag}
              </button>
            ))}
          </div>
        )}

        <div className="cast-card__actions">
          <Link to={`/cast/${cast.id}`} className="cast-card__action" title="View & edit">
            <IconEdit />
          </Link>
          <button
            className={`cast-card__action${optimisticPinned ? ' cast-card__action--pinned' : ''}`}
            onClick={handlePin}
            title={optimisticPinned ? 'Unpin' : 'Pin'}
          >
            <IconPin filled={optimisticPinned} />
          </button>
          <button
            className="cast-card__action cast-card__action--danger"
            onClick={handleDelete}
            title="Delete"
          >
            <IconTrash />
          </button>
        </div>
      </div>
    </article>
  );
}
