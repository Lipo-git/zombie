import { describe, expect, it, vi } from 'vitest';
import { startCameraPreview, stopCameraPreview } from '../src/game/cameraPreview';

function fakeVideo() {
  return {
    muted: false,
    playsInline: false,
    srcObject: null as MediaStream | null,
    play: vi.fn().mockResolvedValue(undefined),
  } as unknown as HTMLVideoElement;
}

function fakeStream() {
  const track = { stop: vi.fn() };
  const stream = { getTracks: () => [track] } as unknown as MediaStream;
  return { stream, track };
}

describe('local camera preview', () => {
  it('requests video without audio and starts a muted inline preview', async () => {
    const video = fakeVideo();
    const { stream } = fakeStream();
    const getUserMedia = vi.fn().mockResolvedValue(stream);

    await expect(startCameraPreview(video, getUserMedia)).resolves.toBe(stream);
    expect(getUserMedia).toHaveBeenCalledWith({ video: true, audio: false });
    expect(video.srcObject).toBe(stream);
    expect(video.muted).toBe(true);
    expect(video.playsInline).toBe(true);
  });

  it('stops the camera stream when the preview is closed', async () => {
    const video = fakeVideo();
    const { stream, track } = fakeStream();
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    await startCameraPreview(video, getUserMedia);

    stopCameraPreview(video, stream);
    expect(track.stop).toHaveBeenCalledOnce();
    expect(video.srcObject).toBeNull();
  });

  it('releases the stream if video playback fails', async () => {
    const video = fakeVideo();
    const { stream, track } = fakeStream();
    video.play = vi.fn().mockRejectedValue(new Error('play failed'));

    await expect(startCameraPreview(video, vi.fn().mockResolvedValue(stream))).rejects.toThrow('play failed');
    expect(track.stop).toHaveBeenCalledOnce();
    expect(video.srcObject).toBeNull();
  });
});
