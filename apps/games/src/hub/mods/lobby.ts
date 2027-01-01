// Is the game in its lobby (a start screen or a menu) or are you playing? Tim: only show the 🧩 button in the lobby.
// The games draw their own menus, so this looks for the buttons a menu has.

const MENU = /^(\W|\d)*(play|start|new (game|save|world|life)|continue|host|join|launch|enter|begin|run!|race!|cast off|let[’']?s (go|mine)|set sail|float away|kick off|resume|keep (playing|mining)|main menu|how to play|captain a|1 player|open the|new round|back to games|quit|smash!|titan mode|mega battle|prop hunt|monster mode)(?!\w)/i;

const seenOn = (b: HTMLElement, w: Window) => {
  if (!b.getClientRects().length) return false;
  const r = b.getBoundingClientRect();
  if (r.width < 24 || r.bottom < 0 || r.right < 0 || r.top > w.innerHeight || r.left > w.innerWidth) return false;
  return b.checkVisibility ? b.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : w.getComputedStyle(b).visibility !== 'hidden';
};

/** A page where you pick a level or how hard it is. */
const PICK = /🔒(?!.*⭐)|(easy|medium|normal|hard)$/i;

export function inLobby(root: ParentNode, w: Window): boolean {
  let picks = 0;
  for (const b of Array.from(root.querySelectorAll<HTMLElement>('button, [role=button], a.btn, .btn'))) {
    const text = (b.textContent ?? '').trim();
    if (text.length > 90 || !seenOn(b, w)) continue;
    if (MENU.test(text) || (PICK.test(text) && ++picks > 1)) return true;
  }
  return false;
}
