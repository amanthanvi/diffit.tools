import { WidgetType } from '@codemirror/view';

/** `absent` faces lines the other side has. `pad` faces the end of a wrapped line. */
export type Kind = 'absent' | 'pad';

export class Spacer extends WidgetType {
  readonly height: number;
  readonly kind: Kind;

  constructor(height: number, kind: Kind) {
    super();
    this.height = height;
    this.kind = kind;
  }

  override eq(other: Spacer) {
    // Stricter than what counts as level, because these differences add up.
    return this.kind === other.kind && Math.abs(this.height - other.height) < EPSILON / 10;
  }

  override updateDOM(dom: HTMLElement) {
    dom.className = `spacer ${this.kind}`;
    dom.style.height = `${this.height}px`;
    return true;
  }

  override toDOM() {
    const dom = document.createElement('div');
    this.updateDOM(dom);
    return dom;
  }

  override get estimatedHeight() {
    return this.height;
  }

  override ignoreEvent() {
    return false;
  }
}

/** Heights are fractions of a pixel at some zoom levels. */
export const EPSILON = 0.1;
