import type * as THREE from 'three';

export interface TextStyle {
  font: string; // CSS font shorthand without size, e.g. "700 {size}px system-ui" uses {size}
  size: number;
  color: string;
  shadow?: string;
  doneColor?: string;
}

export type ButtonKind = 'add' | 'toggle' | 'addSection' | 'signOut';

/**
 * A visual theme for the 3D board. Every mesh factory uses the same convention: the object's origin
 * is its top-left corner, it extends to +x and -y (one world unit = one CSS pixel), and its front
 * face sits at z = 0. Checks are centred on their origin.
 */
export interface Theme {
  id: string;
  /** Page background, used for the browser chrome and behind the canvas while it loads. */
  pageBg: string;
  setup(scene: THREE.Scene, renderer: THREE.WebGLRenderer): void;
  /** Background decorations; moved each frame to follow the camera (parallax handled by the theme). */
  decor?: THREE.Object3D;
  tick?(t: number, dt: number, cameraY: number): void;
  section(w: number, h: number, color: string, index: number): THREE.Object3D;
  item(w: number, h: number, color: string, done: boolean): THREE.Object3D;
  check(size: number, color: string, done: boolean): THREE.Object3D;
  button(w: number, h: number, color: string, kind: ButtonKind): THREE.Object3D;
  title: (color: string) => TextStyle;
  header: TextStyle;
  itemText: TextStyle;
  buttonText: (color: string, kind: ButtonKind) => TextStyle;
  /** How far items and buttons sit in front of their section. */
  itemZ: number;
  /** Spring stiffness and damping for movement; lower damping overshoots more. */
  spring: { k: number; damping: number };
  /** Small idle motion for a section or item, e.g. bobbing. */
  idle?(kind: 'section' | 'item', index: number, t: number): { y: number; rz: number };
  /** Rest tilt of each section, for a hand-placed look. */
  sectionTilt?(index: number): number;
  layout?: { itemH?: number; gap?: number; pad?: number; titleH?: number; sectionGap?: number };
  toneMapping?: THREE.ToneMapping;
}
