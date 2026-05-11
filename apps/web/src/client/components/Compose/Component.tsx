import { useEffect, useRef, useState } from 'react';

import { useCreateCast } from '../../hooks/useCasts';
import { memoize, pipeline } from '../../utils/pipeline';
import { ComposeView } from './View';

function ComposeComponent() {
  const [body, setBody] = useState('');
  const { mutate, isPending } = useCreateCast();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [body]);

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      submit();
    }
    if (e.key === 'Escape') setBody('');
  }

  function submit() {
    const trimmed = body.trim();
    if (!trimmed || isPending) return;
    mutate(trimmed, { onSuccess: () => setBody('') });
  }

  return (
    <ComposeView
      body={body}
      isPending={isPending}
      textareaRef={textareaRef}
      onBodyChange={setBody}
      onKeyDown={handleKeyDown}
      onSubmit={submit}
    />
  );
}

export const Compose = pipeline(memoize)(ComposeComponent);
