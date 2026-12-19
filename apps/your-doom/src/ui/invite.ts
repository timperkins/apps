// The "play with friends" card: a QR code and room code for up to 7 more devices to join with.
import QRCode from 'qrcode';
import { joinUrl, type OnlineHost } from '../net/online';

export class InviteCard {
  readonly el: HTMLDivElement;
  private status: HTMLElement;

  constructor(private host: OnlineHost) {
    this.el = document.createElement('div');
    this.el.className = 'invite';
    this.el.innerHTML = `
      <div class="card" role="dialog" aria-label="Play with friends">
        <button class="close" type="button" aria-label="Close">✕</button>
        <h2>Play with friends</h2>
        <p>Scan this with phones or tablets to join. Up to 8 lumberjacks, each on their own device, sharing the camp and the eeeddd.</p>
        <div class="qr"><span>Making a room…</span></div>
        <p class="code"></p>
        <p class="status"></p>
      </div>`;
    this.status = this.el.querySelector('.status')!;
    this.el.querySelector('.close')!.addEventListener('click', () => this.hide());
    this.el.addEventListener('click', (e) => {
      if (e.target === this.el) this.hide();
    });
  }

  async show() {
    document.body.appendChild(this.el);
    this.refresh();
    if (this.host.code) return;
    try {
      const code = await this.host.open();
      const canvas = document.createElement('canvas');
      await QRCode.toCanvas(canvas, joinUrl(code), { width: 220, margin: 1, color: { dark: '#2b2f3a', light: '#ffffff' } });
      this.el.querySelector('.qr')!.replaceChildren(canvas);
      const codeEl = this.el.querySelector('.code')!;
      codeEl.innerHTML = `Or open <b></b> and type the code <b class="big"></b>`;
      codeEl.querySelector('b')!.textContent = `${location.host}${location.pathname}`.replace(/\/$/, '');
      codeEl.querySelector('.big')!.textContent = code;
      this.refresh();
    } catch (err) {
      console.error(err);
      this.el.querySelector('.qr')!.textContent = "Couldn't make a room. Check the internet connection and try again.";
    }
  }

  refresh() {
    const n = this.host.count;
    this.status.textContent = !this.host.code
      ? ''
      : n >= this.host.max
        ? `✅ ${n} of ${this.host.max} players: the camp is full!`
        : this.host.connected
          ? `✅ ${n} of ${this.host.max} players here. More can still join.`
          : 'Waiting for friends to join…';
  }

  hide() {
    this.el.remove();
  }
}
