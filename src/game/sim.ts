import * as THREE from 'three';

/** Desktop/mobile-browser test mode: drag to look, WASD to move, fake floor at y = 0. */
export class SimController {
  yaw = 0;
  pitch = 0;
  readonly pos = new THREE.Vector3(0, 1.6, 0);
  private readonly keys = new Set<string>();
  private dragging = false;

  attach(dom: HTMLElement): void {
    dom.style.touchAction = 'none';
    dom.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      dom.setPointerCapture(e.pointerId);
    });
    dom.addEventListener('pointerup', () => (this.dragging = false));
    dom.addEventListener('pointercancel', () => (this.dragging = false));
    dom.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      this.yaw -= e.movementX * 0.005;
      this.pitch = Math.max(-1.3, Math.min(1.3, this.pitch - e.movementY * 0.005));
    });
    window.addEventListener('keydown', (e) => this.keys.add(e.key.toLowerCase()));
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
  }

  update(dt: number, camera: THREE.Camera): void {
    const speed = 2.0;
    const f = (this.keys.has('w') ? 1 : 0) - (this.keys.has('s') ? 1 : 0);
    const r = (this.keys.has('d') ? 1 : 0) - (this.keys.has('a') ? 1 : 0);
    this.pos.x += (-Math.sin(this.yaw) * f + Math.cos(this.yaw) * r) * speed * dt;
    this.pos.z += (-Math.cos(this.yaw) * f - Math.sin(this.yaw) * r) * speed * dt;
    camera.position.copy(this.pos);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(this.pitch, this.yaw, 0);
  }

  /** Fake hit-test: where the center-screen ray meets the floor plane y = 0. */
  floorHit(camera: THREE.Camera): THREE.Vector3 | null {
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    if (dir.y > -0.05) return null;
    const t = -camera.position.y / dir.y;
    if (t > 15) return null;
    return camera.position.clone().addScaledVector(dir, t).setY(0);
  }
}
