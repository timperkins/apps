// Tim's page: a Settings button on the game picker. It holds how multiplayer games start and turns the music on or off.
import { getJoinMode, setJoinMode, type JoinMode } from './joinmode';
import { musicOn, setMusicOn } from './music';

export function showSettings() {
  const el = document.createElement('div');
  el.className = 'hub-dim';
  const opt = (m: JoinMode, title: string, note: string) =>
    `<label class="hub-opt"><input type="radio" name="join-mode" value="${m}"${getJoinMode() === m ? ' checked' : ''}><span><b>${title}</b><small>${note}</small></span></label>`;
  el.innerHTML = `<div class="hub-modal settings" role="dialog" aria-label="Settings">
    <h2>⚙️ Settings</h2>
    <h3>Multiplayer games</h3>
    ${opt('auto', 'Auto-join', 'Opening a multiplayer game joins an online game by itself. If there isn’t one, you host one (bots fill in where the game has them).')}
    ${opt('lobby', 'Lobby', 'Opening a multiplayer game shows its lobby, so you pick: host, join by code or join from the online list.')}
    <h3>Music</h3>
    <label class="hub-opt"><input type="checkbox" name="music"${musicOn() ? ' checked' : ''}><span><b>Play music</b><small>Music for picking a game and for the Clicker, War, Auto clicker, Peace and Party games.</small></span></label>
    <button class="hub-btn" data-a="close">Done</button>
  </div>`;
  el.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.name === 'join-mode') setJoinMode(t.value as JoinMode);
    if (t.name === 'music') setMusicOn(t.checked);
  });
  el.addEventListener('click', (e) => {
    if (e.target === el || (e.target as HTMLElement).closest('[data-a="close"]')) el.remove();
  });
  document.body.appendChild(el);
}
