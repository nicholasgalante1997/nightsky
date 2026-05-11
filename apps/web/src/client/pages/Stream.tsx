import { useCallback, useState } from 'react';

import { Compose } from '../components/Compose';
import { SearchBar } from '../components/SearchBar';
import { SidebarNav } from '../components/SidebarNav';
import { Stream as StreamFeed } from '../components/Stream';

export function Stream() {
  const [q, setQ] = useState('');
  const [tag, setTag] = useState('');

  const handleSearchChange = useCallback((next: string) => {
    setQ(next);
    if (next) setTag('');
  }, []);

  const handleTagClick = useCallback((next: string) => {
    setTag((t) => (t === next ? '' : next));
    setQ('');
  }, []);

  return (
    <div className="app-layout">
      <SidebarNav />

      <main className="app-main">
        <header className="feed-header">
          <h1 className="feed-title">Home</h1>
        </header>
        <Compose />
        <StreamFeed q={q || undefined} tag={tag || undefined} onTagClick={handleTagClick} />
      </main>

      <aside className="sidebar-right">
        <SearchBar value={q} onChange={handleSearchChange} />
        {tag && (
          <div className="sidebar-right__tag-filter">
            Filtering by <strong>#{tag}</strong>
            <button onClick={() => setTag('')} className="sidebar-right__tag-clear">
              ✕
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
