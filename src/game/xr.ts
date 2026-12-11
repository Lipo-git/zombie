import * as THREE from 'three';

/** Starts a WebXR AR session (Android Chrome) and provides the floor point under the crosshair. */
export class XRManager {
  /** Floor point under the center of the screen (world space), or null if no floor detected. */
  hit: THREE.Vector3 | null = null;
  private hitSource: XRHitTestSource | null = null;
  private readonly m = new THREE.Matrix4();

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly overlay: HTMLElement,
  ) {}

  static async isSupported(): Promise<boolean> {
    try {
      return !!navigator.xr && (await navigator.xr.isSessionSupported('immersive-ar'));
    } catch {
      return false;
    }
  }

  async start(onEnd: () => void): Promise<void> {
    if (!navigator.xr) throw new Error('WebXR not available');
    const session = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test'],
      optionalFeatures: ['dom-overlay'],
      domOverlay: { root: this.overlay },
    });
    this.renderer.xr.setReferenceSpaceType('local');
    this.renderer.xr.setFramebufferScaleFactor(0.8); // lighter on phones
    await this.renderer.xr.setSession(session);

    const viewer = await session.requestReferenceSpace('viewer');
    const source = await session.requestHitTestSource?.({ space: viewer, entityTypes: ['plane'] });
    this.hitSource = source ?? null;

    session.addEventListener('end', () => {
      this.hitSource = null;
      this.hit = null;
      onEnd();
    });
  }

  end(): void {
    void this.renderer.xr.getSession()?.end();
  }

  /** Call once per XR frame. */
  update(frame: XRFrame | undefined): void {
    this.hit = null;
    if (!frame || !this.hitSource) return;
    const refSpace = this.renderer.xr.getReferenceSpace();
    if (!refSpace) return;
    for (const result of frame.getHitTestResults(this.hitSource)) {
      const pose = result.getPose(refSpace);
      if (!pose) continue;
      this.m.fromArray(pose.transform.matrix);
      const upY = this.m.elements[5]; // Y axis of the hit pose = surface normal
      if (upY < 0.8) continue; // only floors (surface facing up)
      this.hit = new THREE.Vector3().setFromMatrixPosition(this.m);
      return;
    }
  }
}
