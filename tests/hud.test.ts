// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { Hud, type Handlers } from '../src/ui/hud';

function makeHandlers(): Handlers {
  const names: (keyof Handlers)[] = [
    'startAR', 'startSim', 'startCameraSim', 'toEdit', 'toAlign', 'exit', 'setOrigin', 'addCorner', 'closeOutline', 'addDoor',
    'addWindow', 'undo', 'wider', 'narrower', 'save', 'back', 'alignStart', 'fireDown', 'fireUp', 'reload',
    'nextGun', 'quit', 'repair', 'heal', 'ammo', 'rifle', 'shotgun', 'skip', 'toggleMute',
  ];
  return Object.fromEntries(names.map((n) => [n, vi.fn()])) as unknown as Handlers;
}

const buttonByText = (root: HTMLElement, text: string): HTMLButtonElement => {
  const b = [...root.querySelectorAll('button')].find((x) => (x.textContent ?? '').replace(/\s+/g, ' ').trim() === text);
  if (!b) throw new Error('button not found: ' + text);
  return b as HTMLButtonElement;
};

describe('HUD wiring', () => {
  it('every button calls its handler and screens switch', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const h = makeHandlers();
    const hud = new Hud(root, h);

    const visible = () => [...root.querySelectorAll('.screen')].filter((s) => !s.classList.contains('hidden')).length;
    expect(visible()).toBe(1); // only the home screen

    const click = (label: string, handler: keyof Handlers) => {
      buttonByText(root, label).click();
      expect(h[handler]).toHaveBeenCalledTimes(1);
    };

    click('START AR', 'startAR');
    click('SIMULATOR MODE', 'startSim');
    click('WEBCAM SIMULATOR', 'startCameraSim');
    click('EDIT HOUSE LAYOUT', 'toEdit');
    click('PLAY', 'toAlign');
    click('EXIT', 'exit');
    click('1. SET ORIGIN', 'setOrigin');
    click('2. ADD CORNER', 'addCorner');
    click('3. CLOSE OUTLINE', 'closeOutline');
    click('ADD DOOR', 'addDoor');
    click('ADD WINDOW', 'addWindow');
    click('UNDO', 'undo');
    click('LAST ONE WIDER +', 'wider');
    click('LAST ONE NARROWER -', 'narrower');
    click('SAVE', 'save');
    click('RELOAD', 'reload');
    click('NEXT GUN', 'nextGun');
    click('QUIT', 'quit');
    click('REPAIR 30 pts', 'repair');
    click('HEAL 20 pts', 'heal');
    click('AMMO 20 pts', 'ammo');
    click('RIFLE 150 pts', 'rifle');
    click('SHOTGUN 250 pts', 'shotgun');
    click('START WAVE', 'skip');
    click('SOUND ON', 'toggleMute');

    hud.show('play');
    expect(visible()).toBe(1);
  });

  it('fire button reports press and release', () => {
    const root = document.createElement('div');
    const h = makeHandlers();
    new Hud(root, h);
    const fire = root.querySelector('.fire') as HTMLButtonElement;
    fire.dispatchEvent(new Event('pointerdown', { cancelable: true }));
    fire.dispatchEvent(new Event('pointerup'));
    expect(h.fireDown).toHaveBeenCalledTimes(1);
    expect(h.fireUp).toHaveBeenCalledTimes(1);
  });

  it('the safety checklist gates ALIGN & START', () => {
    const root = document.createElement('div');
    const h = makeHandlers();
    const hud = new Hud(root, h);
    hud.show('align');
    const start = buttonByText(root, 'ALIGN & START');
    expect(start.disabled).toBe(true);
    const box = root.querySelector('input[type=checkbox]') as HTMLInputElement;
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    expect(start.disabled).toBe(false);
    hud.show('menu');
    hud.show('align');
    expect(start.disabled).toBe(true); // re-entering resets the checklist
  });

  it('shows text safely (no HTML injection)', () => {
    const root = document.createElement('div');
    const hud = new Hud(root, makeHandlers());
    hud.setTop('<img src=x onerror=alert(1)>');
    hud.toast('<b>hi</b>');
    expect(root.querySelector('img')).toBeNull();
    expect(root.querySelector('b')).toBeNull();
  });

  it('prevents XR select when tapping UI', () => {
    const root = document.createElement('div');
    new Hud(root, makeHandlers());
    const ev = new Event('beforexrselect', { cancelable: true, bubbles: true });
    root.querySelector('button')!.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
  });
});
