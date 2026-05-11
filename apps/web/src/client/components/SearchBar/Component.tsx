import { useEffect, useRef, useState } from 'react';

import { memoize, pipeline } from '../../utils/pipeline';
import { SearchBarView } from './View';
import type { SearchBarProps } from './types';

const DEBOUNCE_MS = 300;

function SearchBarComponent({ value, onChange }: SearchBarProps) {
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  useEffect(() => {
    const id = setTimeout(() => onChange(draft), DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [draft, onChange]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'INPUT'
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  function onClear() {
    setDraft('');
    onChange('');
  }

  return (
    <SearchBarView
      draft={draft}
      inputRef={inputRef}
      onDraftChange={setDraft}
      onClear={onClear}
    />
  );
}

export const SearchBar = pipeline(memoize)(SearchBarComponent);
