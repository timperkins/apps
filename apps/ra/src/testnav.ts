// The bar along the top of every test page (test mode, units, design lab,
// UI kit, audio): back to the game, and a link to each test page with the
// one you're on lit. Call mountTestNav() from a page's script; it puts
// itself first in the page. To add a test page, add it to PAGES.
//
// In test mode (the game itself) the bar floats over the top of the map, and
// --testnav-h (its height) moves the game's own buttons down out from under it.
import './testnav.css';

export const PAGES: { href: string; label: string; title: string }[] = [
  { href: '/test', label: 'Test mode', title: 'Play a game on your own, with test tools' },
  { href: '/units/', label: 'Units', title: 'Every unit and building, from every angle' },
  { href: '/design/', label: 'Design lab', title: 'New looks for one unit or building, beside the current one' },
  { href: '/ui/', label: 'UI kit', title: 'Every part of the interface, in each design on the table' },
  { href: '/audio/', label: 'Audio', title: 'Every sound, spoken line and music loop' },
];

// The site's root, relative to this page (pages live one folder down), so
// links work on preview channels as well as at the domain's root.
const ROOT = '../';
const norm = (p: string) => p.replace(/index\.html$/, '').replace(/\/+$/, '');
const here = (href: string) => norm(location.pathname).endsWith(norm(href));

export function mountTestNav(o: { overGame?: boolean } = {}): HTMLElement {
  const bar = document.createElement('nav');
  bar.className = 'testnav';
  bar.setAttribute('aria-label', 'Test pages');
  const home = document.createElement('a');
  home.className = 'tn-home';
  home.href = ROOT;
  home.textContent = '‹ RA';
  home.title = 'Back to the game';
  const links = document.createElement('div');
  links.className = 'tn-pages';
  for (const p of PAGES) {
    const a = document.createElement('a');
    a.href = ROOT + p.href.replace(/^\//, '');
    a.textContent = p.label;
    a.title = p.title;
    if (here(p.href)) a.setAttribute('aria-current', 'page');
    links.append(a);
  }
  bar.append(home, links);
  document.body.prepend(bar);
  if (o.overGame) {
    bar.classList.add('over-game');
    const fitBar = () => document.documentElement.style.setProperty('--testnav-h', `${bar.offsetHeight}px`);
    fitBar();
    window.addEventListener('resize', fitBar);
  }
  return bar;
}
