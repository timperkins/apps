import { ARCHIE_SVG, CRATE_TOP, GRAB, HUB, PEGS, pegPoint, RIM } from './archie';
import { JOBS, MYSTERY, PEOPLE } from './jobs';
import { personWith } from './state';

const STEP = 360 / JOBS.length;
const slot = (i: number) => -90 + i * STEP;

/** Little drawings for each job, about 80 units wide around 0,0. */
export const ICONS: readonly string[] = [
  // Conducting: a baton and a note
  `<path d="M-30 24L20-26" stroke-width="7"/><circle cx="-31" cy="25" r="9" fill="currentColor"/><path d="M16 26V-2l20-5v26"/><ellipse cx="9" cy="27" rx="8" ry="6" fill="currentColor"/><ellipse cx="29" cy="20" rx="8" ry="6" fill="currentColor"/>`,
  // Lesson: an open book
  `<path d="M0-16q-17-13-38-8v44q21-5 38 8q17-13 38-8v-44q-21-5-38 8zM0-16v44" fill="#fff"/><path d="M-27-10q9-1 17 4M-27 3q9-1 17 4M27-10q-9-1-17 4M27 3q-9-1-17 4" stroke-width="4"/>`,
  // Game: a die
  `<rect x="-28" y="-28" width="56" height="56" rx="12" fill="#fff" transform="rotate(-10)"/><g fill="currentColor" stroke="none" transform="rotate(-10)"><circle cx="-13" cy="-13" r="6"/><circle cx="13" cy="-13" r="6"/><circle r="6"/><circle cx="-13" cy="13" r="6"/><circle cx="13" cy="13" r="6"/></g>`,
  // Treat: a cupcake
  `<path d="M-23 4l7 26h32l7-26z" fill="#fff"/><path d="M-30 4q-6-16 10-20q3-15 20-15t20 15q16 4 10 20z" fill="#ff8fb3"/><circle cy="-32" r="6" fill="#e8343f"/><path d="M-8 10l3 14M8 10l-3 14" stroke-width="4"/>`,
  // Mystery: a question mark
  `<path d="M-17-14q0-18 18-18t18 17q0 11-11 16q-7 4-7 13" stroke-width="11"/><circle cx="1" cy="30" r="7" fill="currentColor" stroke="none"/>`,
];

function wedge(i: number): string {
  const a = pegPoint(slot(i) - STEP / 2, RIM);
  const b = pegPoint(slot(i) + STEP / 2, RIM);
  return `<path d="M${HUB.x} ${HUB.y}L${a.x} ${a.y}A${RIM} ${RIM} 0 0 1 ${b.x} ${b.y}z" fill="${JOBS[i].color}" class="wedge"/>`;
}

export function wheelSvg(): string {
  const pegs = Array.from({ length: PEGS }, (_, i) => {
    const a = pegPoint(GRAB + (i * 360) / PEGS, RIM - 6);
    const b = pegPoint(GRAB + (i * 360) / PEGS, RIM + 52);
    return `<path d="M${a.x} ${a.y}L${b.x} ${b.y}" class="peg-edge"/><path d="M${a.x} ${a.y}L${b.x} ${b.y}" class="peg"/>`;
  }).join('');
  const labels = JOBS.map((job, i) => {
    const p = pegPoint(slot(i), 208);
    return `<g class="job${i === MYSTERY ? ' mystery' : ''}" data-x="${p.x}" data-y="${p.y}">
      <g class="icon" transform="translate(0 -24)">${ICONS[i]}</g><text y="46" text-anchor="middle">${job.name}</text></g>`;
  }).join('');
  const names = PEOPLE.map((name, i) => {
    const p = pegPoint(slot(i), RIM + 2);
    const w = 52 + name.length * 19;
    return `<g class="name" transform="translate(${p.x} ${p.y})"><rect x="${-w / 2}" y="-32" width="${w}" height="64" rx="14"/><text y="13" text-anchor="middle">${name}</text></g>`;
  }).join('');
  return `<svg class="stage" viewBox="-74 0 1056 944" role="img" aria-label="The job wheel, with Archie standing beside it">
    <path class="legs" d="M${HUB.x} ${HUB.y}L300 930M${HUB.x} ${HUB.y}L760 930"/>
    <path class="floor" d="M-74 932H982"/>
    <g class="spin">${pegs}<circle cx="${HUB.x}" cy="${HUB.y}" r="${RIM}" class="rim"/>${JOBS.map((_, i) => wedge(i)).join('')}
      <circle cx="${HUB.x}" cy="${HUB.y}" r="${RIM}" class="ring"/>${labels}</g>
    <circle cx="${HUB.x}" cy="${HUB.y}" r="46" class="hub"/><circle cx="${HUB.x}" cy="${HUB.y}" r="14" class="bolt"/>
    ${names}
    <g class="crate"><rect x="8" y="${CRATE_TOP + 5}" width="126" height="122" rx="4"/><path d="M8 ${CRATE_TOP + 32}h126M8 ${CRATE_TOP + 100}h126"/><text x="71" y="${CRATE_TOP + 77}" text-anchor="middle">ARCHIE</text></g>
    ${ARCHIE_SVG}
  </svg>`;
}

/** Turns the wheel to `deg` past the starting position. Labels stay upright, like Ferris wheel cars. */
export function setWheel(svg: SVGSVGElement, deg: number): void {
  svg.querySelector('.spin')!.setAttribute('transform', `rotate(${-deg} ${HUB.x} ${HUB.y})`);
  for (const g of svg.querySelectorAll<SVGGElement>('.job'))
    g.setAttribute('transform', `translate(${g.dataset.x} ${g.dataset.y}) rotate(${deg})`);
}

export function rosterHtml(turns: number, mystery: { title: string; duty: string } | null): string {
  return JOBS.map((job, j) => {
    const isMystery = j === MYSTERY;
    return `<li class="${isMystery ? 'is-mystery' : ''}">
      <span class="chip" style="background:${job.color}"><svg viewBox="-44 -44 88 88" aria-hidden="true">${ICONS[j]}</svg></span>
      <span class="who"><b>${PEOPLE[personWith(j, turns)]}</b><span>${isMystery && mystery ? mystery.title : job.name}</span>
      ${isMystery && mystery ? `<small>${mystery.duty}</small>` : ''}</span></li>`;
  }).join('');
}
