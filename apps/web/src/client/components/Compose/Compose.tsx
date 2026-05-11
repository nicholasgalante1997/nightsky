import { useRef, useState } from 'react';

import { useCreateCast } from '../../hooks/useCasts';

const MAX_CHARS = 500;

export function Compose() {
  const [body, setBody] = useState('');
  const { mutate, isPending } = useCreateCast();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      submit();
    }
    if (e.key === 'Escape') {
      setBody('');
    }
  }

  function submit() {
    const trimmed = body.trim();
    if (!trimmed || trimmed.length > MAX_CHARS || isPending) return;
    mutate(trimmed, { onSuccess: () => setBody('') });
  }

  const remaining = MAX_CHARS - body.length;
  const overLimit = remaining < 0;

  return (
    <div className="compose">
      <div className="compose__avatar">
        <div className="compose__avatar-circle">M</div>
      </div>

      <div className="compose__inner">
        <textarea
          ref={textareaRef}
          className="compose__textarea"
          placeholder="What's on your mind?"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={3}
          aria-label="New cast"
        />
        <div className="compose__footer">
          <span className={`compose__counter${overLimit ? ' compose__counter--over' : ''}`}>
            {remaining}
          </span>
          <button
            className="compose__submit"
            onClick={submit}
            disabled={isPending || !body.trim() || overLimit}
          >
            {isPending ? 'Posting…' : 'Cast'}
          </button>
        </div>
      </div>
    </div>
  );
}
