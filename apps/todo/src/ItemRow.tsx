import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useState } from 'react';
import type { Item } from './model';
import { deleteItem, editItem, setItemDone } from './store';

export function ItemRow({ item, sortable = true }: { item: Item; sortable?: boolean }) {
  const [editing, setEditing] = useState(false);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled: !sortable || editing,
  });

  // While dragging, the tile lifts off the card: a little bigger and tilted.
  const lift = isDragging ? ' scale(1.04) rotate(-1.5deg)' : '';
  const style = { transform: (CSS.Translate.toString(transform) ?? '') + lift, transition };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={'item' + (item.done ? ' done' : '') + (isDragging ? ' dragging' : '')}
      {...(sortable && !editing ? attributes : {})}
      {...(sortable && !editing ? listeners : {})}
    >
      <button
        className="check"
        role="checkbox"
        aria-checked={item.done}
        aria-label={item.done ? 'Mark not done' : 'Mark done'}
        onClick={() => setItemDone(item.id, !item.done)}
      >
        <span className="box">
          {item.done && (
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </span>
      </button>
      {editing ? (
        <>
          <input
            className="item-input"
            autoFocus
            defaultValue={item.text}
            maxLength={500}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              if (e.key === 'Escape') setEditing(false);
            }}
            onBlur={(e) => {
              const text = e.target.value.trim();
              if (!text) deleteItem(item.id);
              else if (text !== item.text) editItem(item.id, text);
              setEditing(false);
            }}
          />
          <button
            className="icon delete"
            aria-label="Delete item"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => deleteItem(item.id)}
          >
            ×
          </button>
        </>
      ) : (
        <span className="text" onClick={() => setEditing(true)}>
          {item.text}
        </span>
      )}
    </li>
  );
}
