import { useRef, useState } from "react";

const KEY_CORNER = { ArrowUp: ["top", null], ArrowDown: ["bottom", null], ArrowLeft: [null, "left"], ArrowRight: [null, "right"] };

/**
 * Small picture-in-picture tile. Drag it anywhere; on release it snaps to the
 * nearest corner. Arrow keys move it between corners too.
 */
export default function FloatingTile({ children, actions }) {
  const [corner, setCorner] = useState(["bottom", "right"]);
  const [offset, setOffset] = useState(null);
  const start = useRef(null);

  const onPointerDown = (e) => {
    if (e.button > 0 || e.target.closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY };
  };

  const onPointerMove = (e) => {
    if (start.current) setOffset({ x: e.clientX - start.current.x, y: e.clientY - start.current.y });
  };

  const onPointerUp = (e) => {
    if (!start.current) return;
    start.current = null;
    const area = e.currentTarget.parentElement.getBoundingClientRect();
    const tile = e.currentTarget.getBoundingClientRect(); // already includes the drag offset
    const midX = tile.left + tile.width / 2;
    const midY = tile.top + tile.height / 2;
    setCorner([midY < area.top + area.height / 2 ? "top" : "bottom", midX < area.left + area.width / 2 ? "left" : "right"]);
    setOffset(null);
  };

  const onKeyDown = (e) => {
    const move = KEY_CORNER[e.key];
    if (!move) return;
    e.preventDefault();
    setCorner(([v, h]) => [move[0] || v, move[1] || h]);
  };

  return (
    <div
      className={`pip pip-${corner[0]} pip-${corner[1]} ${offset ? "dragging" : ""}`}
      style={offset ? { transform: `translate(${offset.x}px, ${offset.y}px)` } : undefined}
      tabIndex={0}
      aria-label="Small video. Drag or use arrow keys to move it to another corner."
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
    >
      {children}
      {actions && <div className="pip-actions">{actions}</div>}
    </div>
  );
}
