import { useEffect, useMemo, useRef, useState } from 'react';
import { SECTION_COLORS } from './config';
import { nextMoveOff } from './model';
import { runSeeds } from './seed';
import { SectionView } from './SectionView';
import { addSection, useBoard } from './store';

/** The current time, re-read whenever a completed item is due to move off the board. */
function useNow(due: (now: number) => number | null): number {
  const [now, setNow] = useState(() => Date.now());
  const next = due(now);
  useEffect(() => {
    // Refresh at least every minute, and right when the next item is due.
    const wait = Math.min(next === null ? Infinity : next - Date.now() + 50, 60_000);
    const timer = setTimeout(() => setNow(Date.now()), Math.max(wait, 0));
    const onVisible = () => document.visibilityState === 'visible' && setNow(Date.now());
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [now, next]);
  return now;
}

export function BoardView() {
  const { sections, items, loading, error } = useBoard();
  const now = useNow((t) => nextMoveOff(items, t));
  const [adding, setAdding] = useState(false);
  const seeded = useRef(false);

  useEffect(() => {
    if (loading || seeded.current) return;
    seeded.current = true;
    runSeeds(sections).catch((err) => console.error('Import failed', err));
  }, [loading, sections]);
  const [title, setTitle] = useState('');

  const bySection = useMemo(() => {
    const map = new Map<string, typeof items>();
    for (const item of items) {
      const list = map.get(item.sectionId) ?? [];
      list.push(item);
      map.set(item.sectionId, list);
    }
    return map;
  }, [items]);

  if (error) return <p className="error center">Couldn't load the list: {error}</p>;
  if (loading) return <p className="muted center">Loading…</p>;

  const submit = () => {
    const text = title.trim();
    if (text) addSection(text, SECTION_COLORS[sections.length % SECTION_COLORS.length], sections);
    setTitle('');
    setAdding(false);
  };

  return (
    <main className="board">
      {sections.map((section) => (
        <SectionView key={section.id} section={section} items={bySection.get(section.id) ?? []} allItems={items} now={now} />
      ))}
      <div className="add-section">
        {adding ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <input
              autoFocus
              value={title}
              placeholder="Section title"
              onChange={(e) => setTitle(e.target.value)}
              onBlur={submit}
              maxLength={80}
            />
          </form>
        ) : (
          <button className="ghost" onClick={() => setAdding(true)}>
            + Add section
          </button>
        )}
      </div>
    </main>
  );
}
