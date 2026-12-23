import type { MapId } from '../sim/hotel';

export interface Theme {
  id: MapId;
  name: string;
  blurb: string;
  bg: string;
  ground: string;
  floorA: string;
  floorB: string;
  floorPattern: 'terrazzo' | 'planks';
  wall: string;
  trim: string;
  accent: string;
  accent2: string;
  rug: string;
  blankets: string[];
  sun: string;
  hemiSky: string;
  hemiGround: string;
  outside: 'beach' | 'city' | 'snow' | 'garden';
}

export const THEMES: Record<MapId, Theme> = {
  seaside: {
    id: 'seaside',
    name: 'Seaside',
    blurb: 'Sand, palms and sea breeze.',
    bg: '#8fd3ea', ground: '#d9bd8b',
    floorA: '#f6efe4', floorB: '#e9dccb', floorPattern: 'terrazzo',
    wall: '#f3e9da', trim: '#a8673f', accent: '#1f7d78', accent2: '#e0b04a', rug: '#b9573a',
    blankets: ['#2b7f7a', '#c4694a', '#cf9f3f', '#5f4a8c'],
    sun: '#fff1d6', hemiSky: '#cdefff', hemiGround: '#d9bd8b', outside: 'beach',
  },
  city: {
    id: 'city',
    name: 'City',
    blurb: 'A boutique hotel on a busy street.',
    bg: '#c9d6e3', ground: '#a9b3be',
    floorA: '#a87246', floorB: '#946038', floorPattern: 'planks',
    wall: '#f1e4d3', trim: '#3a2c24', accent: '#a23b22', accent2: '#c79a3d', rug: '#a23b22',
    blankets: ['#a8432a', '#2f4858', '#5d7f3d', '#c99b3f'],
    sun: '#fff4e6', hemiSky: '#e8f0ff', hemiGround: '#9aa5b1', outside: 'city',
  },
  lodge: {
    id: 'lodge',
    name: 'Lodge',
    blurb: 'A cozy cabin in the snowy hills.',
    bg: '#cfe3f2', ground: '#f4f8fb',
    floorA: '#8d5b3a', floorB: '#7a4c2f', floorPattern: 'planks',
    wall: '#a8713f', trim: '#5d3a22', accent: '#c0392b', accent2: '#f39c12', rug: '#c0392b',
    blankets: ['#9c3226', '#2f6135', '#c07f22', '#2a5487'],
    sun: '#ffe8cc', hemiSky: '#e3f1ff', hemiGround: '#f4f8fb', outside: 'snow',
  },
  garden: {
    id: 'garden',
    name: 'Garden',
    blurb: 'Flower beds and a quiet pond. No VIPs here.',
    bg: '#bfe6b0', ground: '#5f8a3e',
    floorA: '#c69e6c', floorB: '#b38855', floorPattern: 'planks',
    wall: '#f4eee2', trim: '#6f5236', accent: '#b34f70', accent2: '#d9b04c', rug: '#a8486a',
    blankets: ['#c26784', '#66803f', '#cfa748', '#6480b8'],
    sun: '#fff8e1', hemiSky: '#e6f7ff', hemiGround: '#7d9a5c', outside: 'garden',
  },
};
