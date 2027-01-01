// How each world looks.
import type { WorldId } from './maps';
import type { Kind } from './surfaces';

export type Prop = 'cactus' | 'rock' | 'palm' | 'jungle' | 'pine' | 'snowpine' | 'autumn' | 'dead' | 'tower' | 'crystal' | 'burnt';
export interface Theme {
  name: string;
  sky: [top: string, low: string]; clouds: number; stars?: boolean; planet?: boolean;
  /** direction the light comes from, its color and strength */
  sun: [number, number, number]; light: string; power: number; fill: number;
  fog: string; far: number;
  road: string; side: string; wall: string; wall2: string; wallKind: Kind; bands?: boolean;
  land: string; land2: string; peaks: number; snowcap?: boolean;
  liquid: 'water' | 'lava'; water: string; foam: string;
  metal: string; lamp: string;
  props: Prop[]; grass?: string;
  leaper: 'shark' | 'croc' | 'orca' | 'serpent'; biter: 'worm' | 'plant' | 'croc'; biterColor: string;
  air?: 'snow' | 'ember' | 'rain' | 'dust' | 'leaf';
}

export const THEMES: Record<WorldId, Theme> = {
  canyon: {
    name: 'Red Canyon', sky: ['#2f6fc0', '#e7c9a4'], clouds: 0.35, sun: [-0.45, 0.6, 0.55], light: '#ffe2b8', power: 3.4, fill: 0.55,
    fog: '#dcb893', far: 330, road: '#b9764a', side: '#a85c36', wall: '#b4512b', wall2: '#dd9a62', wallKind: 'rock', bands: true,
    land: '#b3613a', land2: '#d99a66', peaks: 46, liquid: 'water', water: '#1b6f74', foam: '#d9f1ea', metal: '#8f8a84', lamp: '#ffc64a',
    props: ['cactus', 'rock', 'rock'], leaper: 'croc', biter: 'worm', biterColor: '#a9683f', air: 'dust',
  },
  ocean: {
    name: 'Shark Ocean', sky: ['#1866c4', '#bfe4f5'], clouds: 0.5, sun: [-0.35, 0.75, 0.5], light: '#fff4dc', power: 3.6, fill: 0.7,
    fog: '#bfe0ee', far: 380, road: '#e0c896', side: '#d9c28f', wall: '#8b8374', wall2: '#c9b48c', wallKind: 'rock',
    land: '#3f7a2c', land2: '#7f9a4a', peaks: 26, liquid: 'water', water: '#0b7fa0', foam: '#ffffff', metal: '#9db4be', lamp: '#ffd75e',
    props: ['palm', 'palm', 'rock'], grass: '#7f9c45', leaper: 'shark', biter: 'croc', biterColor: '#4f6a2f',
  },
  jungle: {
    name: 'Hungry Jungle', sky: ['#4a93b8', '#e6efc9'], clouds: 0.55, sun: [-0.5, 0.65, 0.35], light: '#fff0c4', power: 3.6, fill: 0.8,
    fog: '#b9cf9c', far: 200, road: '#6f4c30', side: '#4d6f2a', wall: '#57483a', wall2: '#5d7a34', wallKind: 'rock',
    land: '#2f5c24', land2: '#5f8a36', peaks: 34, liquid: 'water', water: '#2f6a4a', foam: '#dbeacb', metal: '#8a7d58', lamp: '#ffe27a',
    props: ['jungle', 'jungle', 'palm'], grass: '#4d8a2a', leaper: 'croc', biter: 'plant', biterColor: '#c0243c', air: 'leaf',
  },
  snow: {
    name: 'Frozen Peaks', sky: ['#2b62ad', '#d7e6f3'], clouds: 0.45, sun: [-0.6, 0.45, 0.5], light: '#ffeedd', power: 3, fill: 0.7,
    fog: '#d3e2ef', far: 280, road: '#dfe7ef', side: '#f4f8fc', wall: '#7b8794', wall2: '#e8f0f7', wallKind: 'rock',
    land: '#e4ecf4', land2: '#8693a2', peaks: 70, snowcap: true, liquid: 'water', water: '#12516f', foam: '#f3fbff', metal: '#a9b6c4', lamp: '#8fe0ff',
    props: ['snowpine', 'snowpine', 'rock'], leaper: 'orca', biter: 'worm', biterColor: '#a9c4d6', air: 'snow',
  },
  sawmill: {
    name: 'The Sawmill', sky: ['#5b86ac', '#f3d3a0'], clouds: 0.6, sun: [-0.65, 0.4, 0.45], light: '#ffd49a', power: 3.8, fill: 0.8,
    fog: '#dcbf95', far: 230, road: '#86603d', side: '#8f7a3b', wall: '#5e4c3c', wall2: '#80673f', wallKind: 'rock',
    land: '#7d6a30', land2: '#a3672b', peaks: 30, liquid: 'water', water: '#33575a', foam: '#e9ecd9', metal: '#a59a8a', lamp: '#ff9f3d',
    props: ['autumn', 'pine', 'autumn'], grass: '#a8923f', leaper: 'croc', biter: 'worm', biterColor: '#7a4a2f', air: 'leaf',
  },
  city: {
    name: 'Neon City', sky: ['#060b22', '#3a2a5e'], clouds: 0.4, stars: true, sun: [-0.4, 0.7, 0.6], light: '#a9bcff', power: 3.4, fill: 2.2,
    fog: '#2a2350', far: 260, road: '#575c6b', side: '#555a68', wall: '#3b3f4e', wall2: '#5a6076', wallKind: 'plates',
    land: '#20222e', land2: '#2c2f3e', peaks: 2, liquid: 'water', water: '#0a1a33', foam: '#a9c9ff', metal: '#6c7590', lamp: '#ff3fa4',
    props: ['tower'], leaper: 'shark', biter: 'worm', biterColor: '#5f3a78', air: 'rain',
  },
  volcano: {
    name: 'Lava Land', sky: ['#160a0c', '#8c2f12'], clouds: 0.75, sun: [-0.5, 0.6, 0.5], light: '#ffb48a', power: 4.4, fill: 2.4,
    fog: '#4a1d12', far: 230, road: '#6b5850', side: '#463a35', wall: '#40332f', wall2: '#4b342a', wallKind: 'rock',
    land: '#241b1a', land2: '#3a2620', peaks: 62, liquid: 'lava', water: '#ff4a08', foam: '#ff9a2e', metal: '#6b5b54', lamp: '#ff7a1f',
    props: ['burnt', 'rock', 'crystal'], leaper: 'serpent', biter: 'worm', biterColor: '#4b1a12', air: 'ember',
  },
  swamp: {
    name: 'Gator Swamp', sky: ['#4c6256', '#cfd3a2'], clouds: 0.7, sun: [-0.55, 0.42, 0.45], light: '#f4e7ae', power: 3.4, fill: 0.9,
    fog: '#a3ad7d', far: 150, road: '#5b4930', side: '#59682c', wall: '#463c2b', wall2: '#5b6730', wallKind: 'rock',
    land: '#435325', land2: '#66743a', peaks: 12, liquid: 'water', water: '#3f5424', foam: '#ccd79f', metal: '#7c7356', lamp: '#d6ff5a',
    props: ['dead', 'jungle', 'dead'], grass: '#7b8a3a', leaper: 'croc', biter: 'croc', biterColor: '#46592a',
  },
  moon: {
    name: 'The Moon', sky: ['#02030a', '#0a0d1a'], clouds: 0, stars: true, planet: true, sun: [-0.6, 0.45, 0.55], light: '#ffffff', power: 4.2, fill: 1.2,
    fog: '#0a0c16', far: 480, road: '#8b8d94', side: '#9da0a6', wall: '#6d7077', wall2: '#a2a5ab', wallKind: 'rock',
    land: '#7d8087', land2: '#a9acb2', peaks: 30, liquid: 'lava', water: '#19d67a', foam: '#8dffc4', metal: '#c4c9d4', lamp: '#6affc0',
    props: ['rock', 'crystal', 'rock'], leaper: 'serpent', biter: 'worm', biterColor: '#6a4a9a',
  },
  storm: {
    name: 'Thunder Coast', sky: ['#161d2b', '#5d6d7c'], clouds: 1, sun: [-0.4, 0.7, 0.55], light: '#c3d6ee', power: 3, fill: 1,
    fog: '#53626f', far: 210, road: '#5a564f', side: '#4e5b3f', wall: '#3f444a', wall2: '#5a6361', wallKind: 'rock',
    land: '#39452f', land2: '#565c58', peaks: 52, liquid: 'water', water: '#173443', foam: '#d3e4ec', metal: '#7f8b97', lamp: '#ffe14a',
    props: ['pine', 'rock', 'dead'], grass: '#5f6d42', leaper: 'shark', biter: 'plant', biterColor: '#6b2f8f', air: 'rain',
  },
};
