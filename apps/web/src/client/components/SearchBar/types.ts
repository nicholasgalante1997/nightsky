import type { RefObject } from 'react';

export interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
}

export interface SearchBarViewProps {
  draft: string;
  inputRef: RefObject<HTMLInputElement | null>;
  onDraftChange: (value: string) => void;
  onClear: () => void;
}
