import type { RefObject } from 'react';

export interface ComposeViewProps {
  body: string;
  isPending: boolean;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onBodyChange: (value: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onSubmit: () => void;
}
