import * as THREE from 'three';
import type { TextStyle } from './types';

const DPR = Math.min(window.devicePixelRatio || 1, 2.5);

export interface LabelOptions {
  align?: 'left' | 'center' | 'right';
  strike?: boolean;
  done?: boolean;
}

/** A flat text label as a textured plane, origin at its top-left corner, extending to +x and -y. */
export function makeLabel(text: string, w: number, h: number, style: TextStyle, opts: LabelOptions = {}): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w * DPR));
  canvas.height = Math.max(1, Math.ceil(h * DPR));
  const ctx = canvas.getContext('2d')!;
  ctx.scale(DPR, DPR);
  ctx.font = style.font.replace('{size}', String(style.size));
  ctx.textBaseline = 'middle';
  const color = opts.done && style.doneColor ? style.doneColor : style.color;
  ctx.fillStyle = color;
  if (style.shadow) {
    ctx.shadowColor = style.shadow;
    ctx.shadowOffsetY = Math.max(1, style.size / 12);
    ctx.shadowBlur = 0;
  }
  let shown = text;
  if (ctx.measureText(shown).width > w) {
    while (shown.length > 1 && ctx.measureText(shown + '…').width > w) shown = shown.slice(0, -1);
    shown += '…';
  }
  const width = ctx.measureText(shown).width;
  const x = opts.align === 'center' ? (w - width) / 2 : opts.align === 'right' ? w - width : 0;
  ctx.fillText(shown, x, h / 2);
  if (opts.strike) {
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, style.size / 9);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 2, h / 2 + 1);
    ctx.lineTo(x + width + 2, h / 2 + 1);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const geometry = new THREE.PlaneGeometry(w, h);
  geometry.translate(w / 2, -h / 2, 0);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }));
  mesh.renderOrder = 10;
  return mesh;
}

/** A soft blurred rounded-rect texture, used for fake shadows and glows. */
export function softRectTexture(w: number, h: number, blur: number, color = '#000'): THREE.CanvasTexture {
  const pad = blur * 2;
  const scale = 0.5;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((w + pad * 2) * scale);
  canvas.height = Math.ceil((h + pad * 2) * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.filter = `blur(${blur}px)`;
  ctx.fillStyle = color;
  const r = Math.min(24, h / 2);
  ctx.beginPath();
  ctx.roundRect(pad, pad, w, h, r);
  ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A plane showing a soft rounded rect, sized to cover (w, h) plus its blur, origin top-left of (w, h). */
export function softRect(w: number, h: number, blur: number, color: string, opacity: number, additive = false): THREE.Mesh {
  const pad = blur * 2;
  const geometry = new THREE.PlaneGeometry(w + pad * 2, h + pad * 2);
  geometry.translate(w / 2, -h / 2, 0);
  const material = new THREE.MeshBasicMaterial({
    map: softRectTexture(w, h, blur, color),
    transparent: true,
    opacity,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  return new THREE.Mesh(geometry, material);
}

export function disposeObject(obj: THREE.Object3D) {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (material) {
      for (const m of Array.isArray(material) ? material : [material]) {
        const map = (m as THREE.MeshBasicMaterial).map;
        if (map) map.dispose();
        m.dispose();
      }
    }
  });
}
