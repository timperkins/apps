import type React from 'react';
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { restrictToParentElement, restrictToVerticalAxis } from './dndModifiers';
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useMemo, useState } from 'react';
import { SECTION_COLORS } from './config';
import { ItemRow } from './ItemRow';
import { partitionItems, type Item, type Section } from './model';
import { addItem, deleteSection, moveItem, updateSection } from './store';

interface Props {
  section: Section;
  items: Item[];
  allItems: Item[];
  now: number;
}

export function SectionView({ section, items, allItems, now }: Props) {
  const { board, completed } = useMemo(() => partitionItems(items, now), [items, now]);
  const [showCompleted, setShowCompleted] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // Press and hold to drag on touch screens, so a swipe still scrolls the page.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = board.findIndex((i) => i.id === active.id);
    const to = board.findIndex((i) => i.id === over.id);
    if (from >= 0 && to >= 0) moveItem(board, from, to);
  };

  const submit = () => {
    const text = draft.trim();
    if (text) addItem(section.id, text, items);
    setDraft('');
  };

  return (
    <section className="section" style={{ '--c': section.color } as React.CSSProperties}>
      <header className="section-head">
        {editing ? (
          <input
            className="section-title-input"
            autoFocus
            defaultValue={section.title}
            maxLength={80}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            onBlur={(e) => {
              const title = e.target.value.trim();
              if (title && title !== section.title) updateSection(section.id, { title });
            }}
          />
        ) : (
          <h2 onClick={() => setEditing(true)}>{section.title}</h2>
        )}
        <button className="icon" aria-label="Section settings" onClick={() => setEditing((v) => !v)}>
          {editing ? '✓' : '⋯'}
        </button>
      </header>

      {editing && (
        <div className="section-settings">
          <div className="swatches">
            {SECTION_COLORS.map((color) => (
              <button
                key={color}
                className={'swatch' + (color === section.color ? ' selected' : '')}
                style={{ background: color }}
                aria-label={`Color ${color}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => updateSection(section.id, { color })}
              />
            ))}
          </div>
          <button
            className="danger"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const count = items.length;
              const ok = window.confirm(
                count ? `Delete "${section.title}" and its ${count} item${count === 1 ? '' : 's'}?` : `Delete "${section.title}"?`,
              );
              if (ok) deleteSection(section.id, allItems);
            }}
          >
            Delete section
          </button>
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToVerticalAxis, restrictToParentElement]}
        onDragEnd={onDragEnd}
      >
        <SortableContext items={board.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          <ul className="items">
            {board.map((item) => (
              <ItemRow key={item.id} item={item} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>

      <form
        className="add-item"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input
          value={draft}
          placeholder="Add an item"
          maxLength={500}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={submit}
        />
      </form>

      <button className="completed-toggle" onClick={() => setShowCompleted((v) => !v)} disabled={!completed.length}>
        {showCompleted && completed.length ? 'Hide completed' : `Completed (${completed.length})`}
      </button>
      {showCompleted && completed.length > 0 && (
        <ul className="items completed">
          {completed.map((item) => (
            <ItemRow key={item.id} item={item} sortable={false} />
          ))}
        </ul>
      )}
    </section>
  );
}
