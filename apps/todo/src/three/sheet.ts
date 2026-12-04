import { SECTION_COLORS } from '../config';

export interface SheetOptions {
  title: string;
  value?: string;
  placeholder?: string;
  /** Show colour swatches, starting at this colour. */
  color?: string;
  /** Called with the trimmed text (and colour). Return true to keep the sheet open for another entry. */
  onSubmit(text: string, color?: string): boolean | void;
  /** Also submit non-empty text when the sheet is dismissed by tapping outside. */
  submitOnDismiss?: boolean;
  deleteLabel?: string;
  onDelete?(): void;
}

/**
 * A bottom sheet with one text field, for adding and editing. The field is focused synchronously
 * inside the tap that opens it, which is what lets iOS raise the keyboard.
 */
export class Sheet {
  private root: HTMLDivElement;
  private input: HTMLInputElement;
  private heading: HTMLDivElement;
  private swatches: HTMLDivElement;
  private deleteButton: HTMLButtonElement;
  private opts: SheetOptions | null = null;
  private color: string | undefined;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'sheet-backdrop';
    this.root.innerHTML = `
      <form class="sheet" autocomplete="off">
        <div class="sheet-title"></div>
        <input class="sheet-input" maxlength="500" enterkeyhint="done" />
        <div class="sheet-swatches"></div>
        <div class="sheet-actions">
          <button type="button" class="sheet-delete"></button>
          <button type="submit" class="sheet-done">Done</button>
        </div>
      </form>`;
    parent.appendChild(this.root);
    this.input = this.root.querySelector('input')!;
    this.heading = this.root.querySelector('.sheet-title')!;
    this.swatches = this.root.querySelector('.sheet-swatches')!;
    this.deleteButton = this.root.querySelector('.sheet-delete')!;
    const form = this.root.querySelector('form')!;

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.submit(false);
    });
    this.root.addEventListener('pointerdown', (e) => {
      if (e.target === this.root) {
        e.preventDefault();
        this.dismiss();
      }
    });
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.close();
    });
    this.deleteButton.addEventListener('click', () => {
      const onDelete = this.opts?.onDelete;
      this.close();
      onDelete?.();
    });
    for (const color of SECTION_COLORS) {
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = 'sheet-swatch';
      swatch.style.background = color;
      swatch.dataset.color = color;
      swatch.addEventListener('pointerdown', (e) => e.preventDefault());
      swatch.addEventListener('click', () => this.setColor(color));
      this.swatches.appendChild(swatch);
    }
  }

  get isOpen() {
    return this.opts !== null;
  }

  open(opts: SheetOptions) {
    this.opts = opts;
    this.heading.textContent = opts.title;
    this.input.value = opts.value ?? '';
    this.input.placeholder = opts.placeholder ?? '';
    this.swatches.style.display = opts.color ? 'flex' : 'none';
    this.setColor(opts.color);
    this.deleteButton.style.visibility = opts.onDelete ? 'visible' : 'hidden';
    this.deleteButton.textContent = opts.deleteLabel ?? 'Delete';
    this.root.classList.add('open');
    this.input.focus();
    if (opts.value) this.input.select();
  }

  close() {
    this.opts = null;
    this.root.classList.remove('open');
    this.input.blur();
  }

  private setColor(color: string | undefined) {
    this.color = color;
    for (const el of this.swatches.children) {
      (el as HTMLElement).classList.toggle('selected', (el as HTMLElement).dataset.color === color);
    }
  }

  private dismiss() {
    if (this.opts?.submitOnDismiss) this.submit(true);
    else this.close();
  }

  private submit(dismissing: boolean) {
    const opts = this.opts;
    if (!opts) return;
    const text = this.input.value.trim();
    if (!text) {
      this.close();
      return;
    }
    const keepOpen = opts.onSubmit(text, this.color);
    if (keepOpen && !dismissing) {
      this.input.value = '';
      this.input.focus();
    } else {
      this.close();
    }
  }
}
