/**
 * Owns the local camera and microphone.
 *
 * `stream` is a stable MediaStream object: tracks are swapped in and out of it
 * so video elements and peer connections can keep one reference for the whole
 * call. Turning the camera off stops the track, which also turns the camera
 * light off. Muting only disables the track so unmuting is instant.
 */
export class LocalMedia extends EventTarget {
  stream = new MediaStream();
  audioTrack = null;
  videoTrack = null;
  audioOn = false;
  videoOn = false;
  audioError = null;
  videoError = null;
  stopped = false;
  facing = "user"; // "user" (front) or "environment" (rear)
  canFlip = false; // more than one camera available

  /** Asks for both devices, falling back to whichever one is available. */
  async init() {
    ORIENTATION.addEventListener("change", this.#reorient);
    try {
      const both = await navigator.mediaDevices.getUserMedia({ audio: AUDIO, video: videoConstraints(this.facing) });
      if (this.stopped) return stopAll(both);
      this.#setAudioTrack(both.getAudioTracks()[0] || null);
      this.#setVideoTrack(both.getVideoTracks()[0] || null);
      this.#changed();
    } catch {
      await Promise.all([this.setAudio(true), this.setVideo(true)]);
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      this.canFlip = devices.filter((d) => d.kind === "videoinput").length > 1;
      this.#changed();
    } catch {
      /* no device list: keep the flip button hidden */
    }
  }

  /** Switches between front and rear camera, falling back to the current one. */
  async flipCamera() {
    if (this.stopped || !this.videoTrack) return;
    const next = this.facing === "user" ? "environment" : "user";
    // Many phones cannot open a second camera while the first is still running.
    this.#setVideoTrack(null);
    this.#changed();
    // Last attempt is loose, so a webcam that reports no facing mode still comes back on.
    for (const [facing, facingMode] of [[next, { exact: next }], [this.facing, this.facing]]) {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { ...videoConstraints(), facingMode } });
        if (this.stopped) return stopAll(s);
        this.facing = facing;
        this.videoError = null;
        this.#setVideoTrack(s.getVideoTracks()[0]);
        break;
      } catch (err) {
        this.videoError = describe(err, "camera");
      }
    }
    this.#changed();
  }

  async setAudio(on) {
    if (this.stopped) return;
    if (on && !this.audioTrack) {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: AUDIO });
        if (this.stopped) return stopAll(s);
        this.audioError = null;
        this.#setAudioTrack(s.getAudioTracks()[0]);
      } catch (err) {
        this.audioError = describe(err, "microphone");
      }
    } else if (this.audioTrack) {
      this.audioTrack.enabled = on;
      this.audioOn = on;
    }
    this.#changed();
  }

  async setVideo(on) {
    if (this.stopped) return;
    if (on && !this.videoTrack) {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: videoConstraints(this.facing) });
        if (this.stopped) return stopAll(s);
        this.videoError = null;
        this.#setVideoTrack(s.getVideoTracks()[0]);
      } catch (err) {
        this.videoError = describe(err, "camera");
      }
    } else if (!on && this.videoTrack) {
      this.#setVideoTrack(null);
    }
    this.#changed();
  }

  stop() {
    this.stopped = true;
    ORIENTATION.removeEventListener("change", this.#reorient);
    this.#setAudioTrack(null);
    this.#setVideoTrack(null);
    this.#changed();
  }

  #setAudioTrack(track) {
    if (this.audioTrack) {
      this.stream.removeTrack(this.audioTrack);
      this.audioTrack.stop();
    }
    this.audioTrack = track;
    this.audioOn = !!track;
    if (track) {
      this.stream.addTrack(track);
      track.addEventListener("ended", () => {
        if (this.audioTrack === track) {
          this.#setAudioTrack(null);
          this.#changed();
        }
      });
    }
  }

  /** Phone rotated: ask the camera for the new shape without restarting it. */
  #reorient = () => {
    const { width, height } = videoConstraints();
    this.videoTrack?.applyConstraints({ width, height }).catch(() => {});
  };

  #setVideoTrack(track) {
    if (this.videoTrack) {
      this.stream.removeTrack(this.videoTrack);
      this.videoTrack.stop();
    }
    this.videoTrack = track;
    this.videoOn = !!track;
    if (track) {
      this.stream.addTrack(track);
      track.addEventListener("ended", () => {
        if (this.videoTrack === track) {
          this.#setVideoTrack(null);
          this.#changed();
        }
      });
    }
  }

  #changed() {
    this.dispatchEvent(new Event("change"));
  }
}

const AUDIO = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
// Android Chrome crops to the requested shape, so a phone held upright must ask
// for a tall frame or it sends a zoomed-in landscape strip. iOS Safari already
// swaps width and height by itself, and desktop webcams are always landscape.
const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const ORIENTATION = matchMedia("(orientation: portrait)");
const MOBILE = matchMedia("(pointer: coarse)").matches;
function portrait() {
  if (!MOBILE || IOS) return false;
  return screen.orientation ? screen.orientation.type.startsWith("portrait") : matchMedia("(orientation: portrait)").matches;
}
function videoConstraints(facingMode = "user") {
  const [w, h] = portrait() ? [720, 1280] : [1280, 720];
  return { width: { ideal: w }, height: { ideal: h }, facingMode };
}

function stopAll(stream) {
  stream.getTracks().forEach((t) => t.stop());
}

function describe(err, device) {
  switch (err?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return `Permission to use the ${device} was denied. Allow it in your browser's site settings.`;
    case "NotFoundError":
    case "OverconstrainedError":
      return `No ${device} was found.`;
    case "NotReadableError":
      return `The ${device} is in use by another app.`;
    default:
      return `Could not start the ${device}.`;
  }
}
