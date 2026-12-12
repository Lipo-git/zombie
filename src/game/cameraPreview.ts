export async function startCameraPreview(
  video: HTMLVideoElement,
  getUserMedia = globalThis.navigator?.mediaDevices?.getUserMedia.bind(globalThis.navigator.mediaDevices),
): Promise<MediaStream> {
  if (!getUserMedia) throw new Error('Camera preview is unavailable in this browser.');

  const stream = await getUserMedia({ video: true, audio: false });
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  try {
    await video.play();
  } catch (error) {
    stream.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
    throw error;
  }
  return stream;
}

export function stopCameraPreview(video: HTMLVideoElement, stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop());
  video.srcObject = null;
}
