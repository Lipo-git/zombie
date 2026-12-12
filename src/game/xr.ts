import * as THREE from 'three';

/** Fallback floor point for phones without hit-test support. */
export function rayFloorIntersection(poseMatrix: THREE.Matrix4, floorY = 0): THREE.Vector3 | null {
  const origin = new THREE.Vector3().setFromMatrixPosition(poseMatrix);
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(poseMatrix);
  const direction = new THREE.Vector3(0, 0, -1).applyQuaternion(quaternion).normalize();
  if (direction.y >= -0.05) return null;
  const distance = (floorY - origin.y) / direction.y;
  if (!Number.isFinite(distance) || distance < 0) return null;
  return origin.clone().add(direction.multiplyScalar(distance));
}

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

    const configs: XRSessionInit[] = [
      { requiredFeatures: ['hit-test'], optionalFeatures: ['dom-overlay'], domOverlay: { root: this.overlay } },
      { optionalFeatures: ['dom-overlay', 'hit-test'], domOverlay: { root: this.overlay } },
      { optionalFeatures: ['dom-overlay'], domOverlay: { root: this.overlay } },
      { optionalFeatures: ['hit-test'] },
      {},
    ];

    let session: XRSession | null = null;
    let lastError: unknown = null;
    for (const config of configs) {
      try {
        session = await navigator.xr.requestSession('immersive-ar', config);
        break;
      } catch (error) {
        lastError = error;
      }
    }
    if (!session) {
      throw lastError instanceof Error ? lastError : new Error('The phone rejected the AR session configuration');
    }

    this.renderer.xr.setReferenceSpaceType('local');
    this.renderer.xr.setFramebufferScaleFactor(0.8); // lighter on phones
    await this.renderer.xr.setSession(session);

    const viewer = await session.requestReferenceSpace('viewer');
    try {
      const source = await session.requestHitTestSource?.({ space: viewer, entityTypes: ['plane'] });
      this.hitSource = source ?? null;
    } catch {
      this.hitSource = null;
    }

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
    if (!frame) return;
    const refSpace = this.renderer.xr.getReferenceSpace();
    if (!refSpace) return;

    if (!this.hitSource) {
      const viewerPose = frame.getViewerPose(refSpace);
      if (viewerPose) this.hit = rayFloorIntersection(new THREE.Matrix4().fromArray(viewerPose.transform.matrix));
      return;
    }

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
