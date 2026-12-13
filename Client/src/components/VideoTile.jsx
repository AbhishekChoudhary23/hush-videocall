import { useEffect, useRef, useState } from "react";
import { MicOff } from "lucide-react";
import { hueFor, initials } from "../lib/util";

/**
 * One participant. The <video> stays mounted even while the camera is off,
 * because it is also what plays that person's audio.
 */
export default function VideoTile({ stream, name, label, self = false, mirror = self, audioOn, videoOn, connecting = false, failed = false }) {
  const ref = useRef(null);
  const [fit, setFit] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== stream) el.srcObject = stream || null;
    // Autoplay can be refused until the element is nudged; a failure here is harmless.
    if (stream) el.play?.().catch(() => {});
  }, [stream, videoOn]);

  // A tall phone video in a wide box (or the reverse) would lose most of the
  // picture to cropping, so show it whole when the shapes disagree.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => {
      const { videoWidth: vw, videoHeight: vh, clientWidth: bw, clientHeight: bh } = el;
      setFit(vw > 0 && bw > 0 && vw > vh !== bw > bh);
    };
    const ro = new ResizeObserver(check);
    ro.observe(el);
    el.addEventListener("resize", check);
    return () => {
      ro.disconnect();
      el.removeEventListener("resize", check);
    };
  }, [stream]);

  return (
    <div className="tile">
      {stream && <video ref={ref} className={[mirror && "mirror", fit && "fit"].filter(Boolean).join(" ")} autoPlay playsInline muted={self} />}
      {!videoOn && (
        <div className="tile-cover">
          <div className="avatar" style={{ "--hue": hueFor(name) }}>
            {initials(name)}
          </div>
        </div>
      )}
      <div className="tile-label">
        {!audioOn && <MicOff size={14} aria-label="Muted" />}
        <span>{label || name}</span>
        {connecting && <span className="tile-status">connecting…</span>}
        {failed && <span className="tile-status tile-failed">can&apos;t connect</span>}
      </div>
    </div>
  );
}
