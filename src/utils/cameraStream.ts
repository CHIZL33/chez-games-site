export interface CameraStartResult {
  stream: MediaStream | null;
  error: string | null;
  isPermissionDenied: boolean;
}

/**
 * Progressive getUserMedia opener that works reliably across iOS Safari,
 * Android Chrome, desktop webcams, and embedded iframes.
 */
export async function openBestCameraStream(
  facingMode: 'environment' | 'user'
): Promise<CameraStartResult> {
  if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    const isSecure = typeof window !== 'undefined' && window.isSecureContext;
    return {
      stream: null,
      error: isSecure
        ? 'Live camera preview is blocked in this browser — tap Phone Camera below to shoot directly.'
        : 'Live camera requires HTTPS — tap Phone Camera below or open the published HTTPS link.',
      isPermissionDenied: false,
    };
  }

  const attempts: MediaStreamConstraints[] = [
    {
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1280 },
        height: { ideal: 960 },
      },
      audio: false,
    },
    {
      video: {
        facingMode,
      },
      audio: false,
    },
    {
      video: true,
      audio: false,
    },
  ];

  let lastErr: unknown = null;

  for (const constraints of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      return { stream, error: null, isPermissionDenied: false };
    } catch (err) {
      lastErr = err;
      const name = err instanceof DOMException ? err.name : '';
      // If user explicitly denied permission or iframe policy blocked camera, don't retry looser constraints
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
        return {
          stream: null,
          error:
            'Live camera was blocked by browser/preview permissions. Tap Phone Camera below to snap photos right away, or open the published site directly.',
          isPermissionDenied: true,
        };
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        return {
          stream: null,
          error: 'No camera detected on this device — use Phone Camera or Upload Photos below.',
          isPermissionDenied: false,
        };
      }
      // For OverconstrainedError, NotReadableError, AbortError, TypeError -> try next simpler constraint
    }
  }

  const errName = lastErr instanceof DOMException ? lastErr.name : '';
  return {
    stream: null,
    error:
      errName === 'NotReadableError'
        ? 'Camera is busy in another app or tab. Close other camera tabs and tap Retry, or use Phone Camera below.'
        : 'Could not start live viewfinder — tap Retry Live Camera or use Phone Camera below.',
    isPermissionDenied: false,
  };
}

/**
 * Safely binds a MediaStream to an already-mounted <video> element and waits
 * until frames are actually playing (essential for iOS Safari).
 */
export async function attachStreamToVideo(
  video: HTMLVideoElement,
  stream: MediaStream
): Promise<boolean> {
  video.muted = true;
  video.playsInline = true;
  video.autoplay = true;
  video.setAttribute('muted', '');
  video.setAttribute('playsinline', 'true');
  video.setAttribute('webkit-playsinline', 'true');

  if (video.srcObject !== stream) {
    video.srcObject = stream;
  }

  const waitForMetadata = () =>
    new Promise<void>((resolve) => {
      if (video.readyState >= 1 && video.videoWidth > 0) {
        resolve();
        return;
      }
      const timeout = window.setTimeout(resolve, 1800);
      const onReady = () => {
        window.clearTimeout(timeout);
        video.removeEventListener('loadedmetadata', onReady);
        video.removeEventListener('canplay', onReady);
        resolve();
      };
      video.addEventListener('loadedmetadata', onReady, { once: true });
      video.addEventListener('canplay', onReady, { once: true });
    });

  try {
    await video.play();
  } catch {
    // Some browsers require metadata before play resolves
    await waitForMetadata();
    try {
      await video.play();
    } catch {
      return false;
    }
  }

  await waitForMetadata();
  return true;
}

export function stopMediaStream(stream: MediaStream | null) {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // Ignore track stop errors
    }
  });
}
