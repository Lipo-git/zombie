export type Screen = 'home' | 'menu' | 'edit' | 'align' | 'play' | 'over';

export interface Handlers {
  startAR(): void;
  startSim(): void;
  startCameraSim(): void;
  toEdit(): void;
  toAlign(): void;
  exit(): void;
  setOrigin(): void;
  addCorner(): void;
  closeOutline(): void;
  addDoor(): void;
  addWindow(): void;
  undo(): void;
  wider(): void;
  narrower(): void;
  save(): void;
  back(): void;
  alignStart(): void;
  fireDown(): void;
  fireUp(): void;
  reload(): void;
  nextGun(): void;
  quit(): void;
  repair(): void;
  heal(): void;
  ammo(): void;
  rifle(): void;
  shotgun(): void;
  skip(): void;
  toggleMute(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  parent?: HTMLElement,
  text = '',
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  parent?.appendChild(e);
  return e;
}

/** All UI is plain DOM inside #overlay (the WebXR dom-overlay root). Text is set with textContent only: no raw HTML. */
export class Hud {
  private readonly screens = new Map<Screen, HTMLElement>();
  private readonly top: HTMLElement;
  private readonly crosshair: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly flashEl: HTMLElement;
  private readonly arrow: HTMLElement;
  private readonly shop: HTMLElement;
  private readonly supportEl: HTMLElement;
  private readonly overText: HTMLElement;
  private readonly safety: HTMLInputElement;
  private readonly alignBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private toastTimer = 0;

  constructor(private readonly root: HTMLElement, private readonly h: Handlers) {
    // Taps on UI must not also count as XR "select" events.
    root.addEventListener('beforexrselect', (e) => e.preventDefault());

    this.flashEl = el('div', 'flash', root);
    this.top = el('div', 'top ui', root);
    this.crosshair = el('div', 'crosshair', root);
    this.arrow = el('div', 'arrow', root);
    this.toastEl = el('div', 'toast', root);
    this.muteBtn = el('button', 'mute ui', root, 'SOUND ON');
    this.muteBtn.addEventListener('click', () => h.toggleMute());

    // ----- home -----
    const home = this.screen('home', 'center');
    el('h1', '', home, 'AR ZOMBIE SIEGE');
    this.supportEl = el('p', 'note', home, 'Checking AR support...');
    this.button(home, 'START AR', () => h.startAR(), 'danger');
    this.button(home, 'SIMULATOR MODE', () => h.startSim());
    this.button(home, 'WEBCAM SIMULATOR', () => h.startCameraSim());
    el('p', 'note small', home, 'AR needs a compatible phone. Webcam Simulator shows your camera locally, without AR tracking or uploading video.');

    // ----- menu -----
    const menu = this.screen('menu', 'center');
    this.button(menu, 'EDIT HOUSE LAYOUT', () => h.toEdit());
    this.button(menu, 'PLAY', () => h.toAlign(), 'danger');
    this.button(menu, 'EXIT', () => h.exit());

    // ----- edit -----
    const edit = this.screen('edit', 'bottom grid');
    this.button(edit, '1. SET\nORIGIN', () => h.setOrigin());
    this.button(edit, '2. ADD\nCORNER', () => h.addCorner());
    this.button(edit, '3. CLOSE\nOUTLINE', () => h.closeOutline());
    this.button(edit, 'ADD\nDOOR', () => h.addDoor());
    this.button(edit, 'ADD\nWINDOW', () => h.addWindow());
    this.button(edit, 'UNDO', () => h.undo());
    this.button(edit, 'LAST ONE\nWIDER +', () => h.wider());
    this.button(edit, 'LAST ONE\nNARROWER -', () => h.narrower());
    this.button(edit, 'SAVE', () => h.save(), 'good');
    this.button(edit, 'BACK', () => h.back());

    // ----- align (with safety checklist) -----
    const align = this.screen('align', 'bottom');
    const box = el('div', 'safety ui', align);
    const label = el('label', '', box);
    this.safety = el('input', '', label);
    this.safety.type = 'checkbox';
    el('span', '', label, ' I cleared my room: no obstacles, no stairs nearby, I will not run, kids and pets are away.');
    const row = el('div', 'grid', align);
    this.alignBtn = this.button(row, 'ALIGN &\nSTART', () => h.alignStart(), 'danger');
    this.button(row, 'BACK', () => h.back());
    this.alignBtn.disabled = true;
    this.safety.addEventListener('change', () => (this.alignBtn.disabled = !this.safety.checked));

    // ----- play -----
    const play = this.screen('play', 'play');
    const fire = el('button', 'fire ui', play, 'FIRE');
    fire.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      h.fireDown();
    });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) fire.addEventListener(ev, () => h.fireUp());
    const bottom = el('div', 'bottom grid', play);
    this.button(bottom, 'RELOAD', () => h.reload());
    this.button(bottom, 'NEXT GUN', () => h.nextGun());
    this.button(bottom, 'QUIT', () => h.quit());

    this.shop = el('div', 'shop grid ui', play);
    this.button(this.shop, 'REPAIR\n30 pts', () => h.repair());
    this.button(this.shop, 'HEAL\n20 pts', () => h.heal());
    this.button(this.shop, 'AMMO\n20 pts', () => h.ammo());
    this.button(this.shop, 'RIFLE\n150 pts', () => h.rifle());
    this.button(this.shop, 'SHOTGUN\n250 pts', () => h.shotgun());
    this.button(this.shop, 'START\nWAVE', () => h.skip(), 'danger');

    // ----- game over -----
    const over = this.screen('over', 'center dim');
    this.overText = el('h1', '', over);
    this.button(over, 'BACK TO MENU', () => h.back());

    this.show('home');
  }

  private screen(name: Screen, cls: string): HTMLElement {
    const s = el('div', `screen ${cls}`, this.root);
    this.screens.set(name, s);
    return s;
  }

  private button(parent: HTMLElement, label: string, onClick: () => void, variant = ''): HTMLButtonElement {
    const b = el('button', `btn ui ${variant}`, parent, label);
    b.addEventListener('click', onClick);
    return b;
  }

  show(name: Screen): void {
    this.screens.forEach((s, n) => s.classList.toggle('hidden', n !== name));
    const showAim = name === 'edit' || name === 'align' || name === 'play';
    this.crosshair.classList.toggle('hidden', !showAim);
    this.top.classList.toggle('hidden', name === 'home' || name === 'over');
    this.muteBtn.classList.toggle('hidden', name === 'home');
    if (name !== 'play') {
      this.shop.classList.add('hidden');
      this.arrow.classList.add('hidden');
    }
    if (name === 'align') {
      this.safety.checked = false;
      this.alignBtn.disabled = true;
    }
  }

  setSupport(text: string): void {
    this.supportEl.textContent = text;
  }
  setTop(text: string): void {
    this.top.textContent = text;
  }
  setOver(text: string): void {
    this.overText.textContent = text;
  }
  setMuteLabel(muted: boolean): void {
    this.muteBtn.textContent = muted ? 'SOUND OFF' : 'SOUND ON';
  }
  setShopVisible(v: boolean): void {
    this.shop.classList.toggle('hidden', !v);
  }

  toast(text: string, ms = 2600): void {
    if (!text) return;
    this.toastEl.textContent = text;
    this.toastEl.classList.add('on');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('on'), ms);
  }

  flash(): void {
    this.flashEl.classList.remove('go');
    void this.flashEl.offsetWidth; // restart the CSS animation
    this.flashEl.classList.add('go');
  }

  /** Angle in radians relative to where the player looks (positive = right), or null to hide. */
  setArrow(angle: number | null): void {
    if (angle === null) {
      this.arrow.classList.add('hidden');
      return;
    }
    this.arrow.classList.remove('hidden');
    this.arrow.style.transform = `translate(-50%, -50%) rotate(${(angle * 180) / Math.PI}deg) translateY(-32vh)`;
  }
}
