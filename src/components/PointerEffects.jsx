import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { watchPointer } from "../lib/pointerMotion";

export function PointerEffects({ theme, custom = false, wallpaper, reduced = false }) {
  const primary = useRef(null), secondary = useRef(null);
  const glow = useRef(null), ring = useRef(null), dot = useRef(null);
  useLayoutEffect(() => {
    if (reduced) return;
    return watchPointer(window, {
      primary: primary.current, secondary: secondary.current,
      glow: glow.current, ring: ring.current, dot: dot.current,
      wallpaper: wallpaper?.current,
    });
  }, [custom, reduced, wallpaper]);

  // Move prepainted gradient layers instead of repainting the entire viewport.
  const blob = color => ({
    background: `radial-gradient(closest-side, ${color}, transparent)`,
    willChange: reduced ? "auto" : "transform",
    width: custom ? "76vmax" : "64vmax",
    aspectRatio: "1",
    margin: custom ? "-38vmax" : "-32vmax",
  });
  const front = { zIndex: 2147483647, willChange: "transform" };
  return (
    <>
      <div aria-hidden="true" className={`pointer-events-none fixed inset-0 overflow-hidden ${custom ? "z-[2] mix-blend-screen" : "z-0"}`}>
        <div ref={primary} className="absolute left-1/2 top-1/2" style={blob(theme.gradBlob1)}/>
        {!custom && <div ref={secondary} className="absolute left-1/2 top-1/2" style={blob(theme.gradBlob2)}/>}
      </div>
      {!reduced && createPortal(
        <>
          <div ref={glow} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 h-96 w-96 -ml-48 -mt-48 opacity-30"
            style={{ ...front, background: `radial-gradient(closest-side,${theme.glowColor},${theme.glowColor2} 40%,transparent)` }}/>
          <div ref={ring} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 h-16 w-16 -ml-8 -mt-8 rounded-full"
            style={{ ...front, border: `1px solid ${theme.ringColor}`, boxShadow: theme.ringBoxShadow }}/>
          <div ref={dot} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 h-3 w-3 -ml-1.5 -mt-1.5 rounded-full bg-white"
            style={{ ...front, boxShadow: theme.dotShadow }}/>
        </>, document.body
      )}
    </>
  );
}
