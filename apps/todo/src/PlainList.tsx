import { useState } from 'react';
import { demoApi, useDemoBoard } from './demo';
import { logOut } from './firebase';
import { partitionItems } from './model';
import * as store from './store';

const DEMO = import.meta.env.DEV && new URLSearchParams(location.search).has('demo');
const api = DEMO ? demoApi : store;
const useBoardData = DEMO ? useDemoBoard : store.useBoard;

/**
 * A deliberately plain version of the list: ordinary HTML checkboxes and text inputs, no 3D and no
 * scroll handling of any kind, so iOS's own keyboard behaviour can be checked against the board.
 * It reads and writes the same data.
 */
export function PlainList() {
  const { sections, items, loading, error } = useBoardData();
  const now = Date.now();
  return (
    <div className="plain">
      {loading && <p>Loading…</p>}
      {error && <p>Couldn't load the list: {error}</p>}
      {sections.map((section) => {
        const sectionItems = items.filter((i) => i.sectionId === section.id);
        const { board } = partitionItems(sectionItems, now);
        return (
          <section key={section.id} className="plain-section">
            <h2>{section.title}</h2>
            {board.map((item) => (
              <div key={item.id} className="plain-row">
                <input type="checkbox" checked={item.done} onChange={(e) => api.setItemDone(item.id, e.target.checked)} />
                <input
                  type="text"
                  defaultValue={item.text}
                  className={item.done ? 'done' : ''}
                  onBlur={(e) => {
                    const text = e.target.value.trim();
                    if (!text) api.deleteItem(item.id);
                    else if (text !== item.text) api.editItem(item.id, text);
                  }}
                />
              </div>
            ))}
            <NewItem onAdd={(text) => api.addItem(section.id, text, sectionItems)} />
          </section>
        );
      })}
      <button className="plain-signout" onClick={() => void logOut()}>
        Sign out
      </button>
    </div>
  );
}

function NewItem({ onAdd }: { onAdd: (text: string) => void }) {
  const [text, setText] = useState('');
  const add = () => {
    if (text.trim()) onAdd(text.trim());
    setText('');
  };
  return (
    <div className="plain-row">
      <span className="plain-plus">+</span>
      <input
        type="text"
        placeholder="Add an item"
        value={text}
        enterKeyHint="done"
        onChange={(e) => setText(e.target.value)}
        onBlur={add}
        onKeyDown={(e) => e.key === 'Enter' && add()}
      />
    </div>
  );
}
