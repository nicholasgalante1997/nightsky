import type { ComposeViewProps } from './types';

export function ComposeView({
  body,
  isPending,
  textareaRef,
  onBodyChange,
  onKeyDown,
  onSubmit
}: ComposeViewProps) {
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
          onChange={(e) => onBodyChange(e.target.value)}
          onKeyDown={onKeyDown}
          rows={3}
          aria-label="New cast"
        />
        <div className="compose__footer">
          <span className="compose__hint">⌘ Enter to post</span>
          <button
            className="compose__submit"
            onClick={onSubmit}
            disabled={isPending || !body.trim()}
          >
            {isPending ? 'Posting…' : 'Cast'}
          </button>
        </div>
      </div>
    </div>
  );
}
