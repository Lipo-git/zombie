import * as THREE from 'three';
import './style.css';
import { AudioEngine } from './game/audio';
import { castShot, GUNS, Player } from './game/combat';
import { GameManager } from './game/gameManager';
import { LayoutEditor, flatYaw } from './game/layoutEditor';
import { loadLayout } from './game/layout';
import { buildOccluders } from './game/occluders';
import { SimController } from './game/sim';
import { XRManager } from './game/xr';
import { startCameraPreview, stopCameraPreview } from './game/cameraPreview';
import { Hud } from './ui/hud';
import type { HouseLayout } from './game/types';

type Mode = 'home' | 'menu' | 'edit' | 'align' | 'play' | 'over';

const overlay = document.getElementById('overlay') as HTMLElement;
const cameraPreview = document.createElement('video');
cameraPreview.className = 'camera-preview';
cameraPreview.setAttribute('aria-hidden', 'true');
document.body.prepend(cameraPreview);

// ---------- three.js ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x000000, 0); // transparent: the camera feed (or the dark page) shows through
renderer.xr.enabled = true;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xffffff, 0x444466, 1.4));
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 100);
const grid = new THREE.GridHelper(30, 30, 0x444455, 0x222233);
grid.visible = false;
scene.add(grid);

window.addEventListener('resize', () => {
  if (renderer.xr.isPresenting) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- state ----------
let mode: Mode = 'home';
let simulator = false;
const xr = new XRManager(renderer, overlay);
const sim = new SimController();
const audio = new AudioEngine();
const player = new Player();
let cameraStream: MediaStream | null = null;

const viewCam = (): THREE.Camera => (renderer.xr.isPresenting ? renderer.xr.getCamera() : camera);
const floorHit = (): THREE.Vector3 | null => (simulator ? sim.floorHit(camera) : xr.hit);

const editor = new LayoutEditor(scene, { floorHit, viewCamera: viewCam });

let game: GameManager | null = null;
let playRoot: THREE.Group | null = null;
let walls: THREE.Mesh | null = null;
let pendingLayout: HouseLayout | null = null;
let firing = false;
let cameraPreviewRequestId = 0;

const now = (): number => performance.now() / 1000;

// ---------- UI wiring ----------
const hud: Hud = new Hud(overlay, {
  startAR: () => void startAR(),
  startSim: () => void startSim(),
  startCameraSim: () => void startCameraSim(),
  toEdit: () => {
    mode = 'edit';
    hud.show('edit');
  },
  toAlign: () => {
    pendingLayout = loadLayout();
    if (!pendingLayout) {
      hud.toast('No valid saved layout. Use EDIT HOUSE LAYOUT first.');
      return;
    }
    mode = 'align';
    hud.show('align');
    hud.setTop('PLAY\nStand on the SAME taped X and face the SAME direction as when you set the origin. Aim at the floor, then tap ALIGN & START.');
  },
  exit: () => exitSession(),
  setOrigin: () => hud.toast(editor.setOrigin()),
  addCorner: () => hud.toast(editor.addCorner()),
  closeOutline: () => hud.toast(editor.closeOutline()),
  addDoor: () => hud.toast(editor.addOpening('door')),
  addWindow: () => hud.toast(editor.addOpening('window')),
  undo: () => hud.toast(editor.undo()),
  wider: () => hud.toast(editor.resizeLast(0.1)),
  narrower: () => hud.toast(editor.resizeLast(-0.1)),
  save: () => hud.toast(editor.save()),
  back: () => toMenu(),
  alignStart: () => doAlign(),
  fireDown: () => {
    firing = true;
  },
  fireUp: () => {
    firing = false;
  },
  reload: () => {
    if (player.startReload(now())) audio.reload();
  },
  nextGun: () => player.nextGun(),
  quit: () => toMenu(),
  repair: () => hud.toast(game?.buyRepair() ?? ''),
  heal: () => hud.toast(game?.buyHeal() ?? ''),
  ammo: () => hud.toast(game?.buyAmmo() ?? ''),
  rifle: () => hud.toast(game?.buyGun(1) ?? ''),
  shotgun: () => hud.toast(game?.buyGun(2) ?? ''),
  skip: () => game?.skipIntermission(),
  toggleMute: () => {
    audio.setMuted(!audio.muted);
    hud.setMuteLabel(audio.muted);
  },
});

player.onHurt = () => {
  hud.flash();
  audio.hurt();
};
player.onDied = () => {
  const wave = game?.wave ?? 0;
  game?.stop();
  firing = false;
  mode = 'over';
  hud.setOver(`YOU WERE OVERRUN\nSurvived to wave ${wave}`);
  hud.show('over');
};

// ---------- flow ----------
void XRManager.isSupported().then((ok) =>
  hud.setSupport(ok ? 'AR is supported on this phone.' : 'AR (WebXR) is not available here. Use Android Chrome, or try Simulator mode.'),
);

async function startAR(): Promise<void> {
  try {
    await audio.unlock();
    await xr.start(() => {
      cleanupGame();
      audio.stopAmbient();
      editor.clear();
      mode = 'home';
      hud.show('home');
    });
    simulator = false;
    audio.startAmbient();
    toMenu();
  } catch (e) {
    const name = e instanceof DOMException ? e.name : '';
    if (name === 'NotSupportedError') {
      hud.toast('AR is not supported by this browser or phone. Use Chrome on an ARCore Android phone, or choose Simulator Mode.', 6000);
    } else if (name === 'NotAllowedError') {
      hud.toast('Camera permission was denied. Allow camera access, then try START AR again.', 6000);
    } else if (name === 'SecurityError') {
      hud.toast('AR needs a secure HTTPS page. Open this app over HTTPS, then try again.', 6000);
    } else {
      hud.toast('Could not start AR on this phone. Make sure Chrome is updated and use Simulator Mode as a fallback.', 6000);
    }
  }
}

async function startSim(): Promise<void> {
  const audioReady = unlockAudio();
  beginSimulator();
  await audioReady;
}

async function startCameraSim(): Promise<void> {
  const requestId = ++cameraPreviewRequestId;
  const previewReady = startCameraPreview(cameraPreview);
  const audioReady = unlockAudio();
  beginSimulator();
  try {
    const stream = await previewReady;
    if (requestId !== cameraPreviewRequestId || !simulator) {
      stopCameraPreview(cameraPreview, stream);
      return;
    }
    cameraStream = stream;
    cameraPreview.classList.add('active');
  } catch (error) {
    if (requestId !== cameraPreviewRequestId || !simulator) return;
    const name = error instanceof DOMException ? error.name : '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      hud.toast('Camera permission was denied. Allow camera access, or use Simulator Mode without the camera.', 6000);
    } else {
      hud.toast(error instanceof Error ? error.message : 'Camera preview could not start. Simulator Mode is starting without video.', 6000);
    }
  }
  if (cameraStream) hud.toast('Camera preview is local only. It does not track movement or upload video.', 5000);
  await audioReady;
}

async function unlockAudio(): Promise<void> {
  try {
    await audio.unlock();
  } catch (error) {
    console.warn('Audio could not be enabled; continuing without sound.', error);
    hud.toast('Audio is unavailable. The simulator will continue without sound.', 5000);
  }
}

function beginSimulator(): void {
  simulator = true;
  grid.visible = true;
  sim.attach(renderer.domElement);
  audio.startAmbient();
  toMenu();
}

function exitSession(): void {
  cleanupGame();
  editor.clear();
  audio.stopAmbient();
  if (simulator) {
    cameraPreviewRequestId++;
    simulator = false;
    grid.visible = false;
    cameraPreview.classList.remove('active');
    stopCameraPreview(cameraPreview, cameraStream);
    cameraStream = null;
    mode = 'home';
    hud.show('home');
  } else {
    xr.end(); // the 'end' handler returns to home
  }
}

function toMenu(): void {
  cleanupGame();
  editor.clear();
  mode = 'menu';
  hud.show('menu');
  hud.setTop(simulator ? 'SIMULATOR MODE\nDrag to look, WASD to move.' : 'AR ZOMBIE SIEGE');
}

function cleanupGame(): void {
  firing = false;
  game?.dispose();
  game = null;
  if (playRoot) scene.remove(playRoot);
  playRoot = null;
  walls = null;
}

function doAlign(): void {
  const hit = floorHit();
  if (!hit || !pendingLayout) {
    hud.toast('No floor detected. Aim at the floor and move slowly.');
    return;
  }
  const yaw = flatYaw(viewCam());
  if (yaw === null) {
    hud.toast('Aim horizontally along a wall, not straight down or up.');
    return;
  }
  cleanupGame();
  const root = new THREE.Group();
  root.position.copy(hit);
  root.rotation.y = yaw;
  scene.add(root);
  playRoot = root;

  walls = buildOccluders(pendingLayout, simulator); // debug wireframe only in the simulator
  root.add(walls);

  player.reset();
  game = new GameManager({
    layout: pendingLayout,
    root,
    scene,
    viewCamera: viewCam,
    player,
    events: {
      message: (t) => hud.toast(t, 3000),
      sound: (name, pos) => {
        if (name === 'wave') audio.waveStart();
        else if (pos) audio.groan(pos);
      },
    },
  });
  game.start();
  mode = 'play';
  hud.show('play');
}

// ---------- per-frame ----------
const clock = new THREE.Clock();
const tmpPos = new THREE.Vector3();
const tmpDir = new THREE.Vector3();
const tmpUp = new THREE.Vector3();
const tmpRight = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();

function shoot(def: (typeof GUNS)[number]): void {
  if (!game || !walls) return;
  const cam = viewCam();
  cam.updateWorldMatrix(true, false);
  cam.getWorldPosition(tmpPos);
  cam.getWorldDirection(tmpDir);
  cam.getWorldQuaternion(tmpQuat);
  tmpRight.set(1, 0, 0).applyQuaternion(tmpQuat);
  tmpUp.set(0, 1, 0).applyQuaternion(tmpQuat);
  audio.shot(def.pellets > 1 ? 1.4 : 1);
  castShot(def, {
    origin: tmpPos.clone(),
    forward: tmpDir.clone(),
    right: tmpRight.clone(),
    up: tmpUp.clone(),
    targets: [walls, ...game.zombies.filter((z) => !z.dead).map((z) => z.proxy)],
  });
}

function hudText(): string {
  if (!game) return '';
  const g = player.gun;
  const head = game.inIntermission
    ? `Wave ${game.wave + 1} starts in ${Math.ceil(game.intermissionLeft)}s  (shop open)`
    : `Wave ${game.wave}    Zombies left: ${game.zombiesLeft}`;
  return `${head}\nHP ${Math.ceil(player.health)}    Points ${player.points}\n${player.def.name}  ${g.mag} / ${g.reserve}${player.isReloading() ? '  (reloading)' : ''}`;
}

function updateThreatArrow(): void {
  if (!game) return hud.setArrow(null);
  const cam = viewCam();
  cam.getWorldPosition(tmpPos);
  cam.getWorldDirection(tmpDir);
  tmpDir.y = 0;
  if (tmpDir.lengthSq() < 1e-4) return hud.setArrow(null);
  tmpDir.normalize();
  let best: THREE.Vector3 | null = null;
  let bestD = Infinity;
  for (const z of game.zombies) {
    if (z.dead) continue;
    const d = Math.hypot(z.group.position.x - tmpPos.x, z.group.position.z - tmpPos.z);
    if (d < bestD) {
      bestD = d;
      best = z.group.position;
    }
  }
  if (!best || bestD > 12) return hud.setArrow(null);
  const rx = best.x - tmpPos.x;
  const rz = best.z - tmpPos.z;
  const fwd = rx * tmpDir.x + rz * tmpDir.z;
  const right = rx * -tmpDir.z + rz * tmpDir.x;
  const angle = Math.atan2(right, fwd);
  hud.setArrow(Math.abs(angle) > 0.6 ? angle : null); // only when the zombie is outside your view
}

renderer.setAnimationLoop((_t, frame) => {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (simulator) sim.update(dt, camera);
  else xr.update(frame);

  const t = now();
  player.update(t);

  if (game && mode === 'play') {
    game.update(dt);
    if (firing && player.alive) {
      const def = player.tryFire(t);
      if (def) shoot(def);
    }
    hud.setTop(hudText());
    hud.setShopVisible(game.inIntermission);
    updateThreatArrow();
  } else if (mode === 'edit') {
    hud.setTop(`${editor.hint()}\nCorners: ${editor.layout.corners.length}    Doors/Windows: ${editor.layout.openings.length}`);
  }

  const cam = viewCam();
  cam.updateWorldMatrix(true, false);
  cam.getWorldPosition(tmpPos);
  cam.getWorldDirection(tmpDir);
  tmpUp.set(0, 1, 0);
  audio.updateListener(tmpPos, tmpDir, tmpUp);

  renderer.render(scene, camera);
});
