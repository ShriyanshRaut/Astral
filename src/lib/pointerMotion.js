// Only the most recent mouse position matters for each frame. Leave the
// animation queue empty when the trailing glow and ring have caught up.
export function watchPointer(browser, layers) {
  let frame = null, last = null, moved = false;
  let x, y, gx, gy, rx, ry, lastX, lastY;
  function place(layer, left, top) {
    if (layer) layer.style.transform = `translate3d(${left}px,${top}px,0)`;
  }
  function draw(now) {
    frame = null;
    const step = last === null ? 1 : Math.min(4, (now - last) * 0.06);
    last = now;
    if (moved) {
      moved = false;
      const dx = x - browser.innerWidth / 2, dy = y - browser.innerHeight / 2;
      place(layers.primary, dx, dy);
      place(layers.secondary, -dx, -dy);
      // Move at most 12px per axis within the 16px overscan. Avoid re-scaling
      // the full image and submitting subpixel changes on every mouse event.
      const wx = Math.round(24 * dx / browser.innerWidth);
      const wy = Math.round(24 * dy / browser.innerHeight);
      if (wx !== lastX || wy !== lastY) {
        place(layers.wallpaper, wx, wy);
        lastX = wx;
        lastY = wy;
      }
    }
    if (gx === undefined) {
      gx = rx = x;
      gy = ry = y;
    }
    const glow = 1 - 0.92 ** step, ring = 1 - 0.88 ** step;
    gx += (x - gx) * glow;
    gy += (y - gy) * glow;
    rx += (gx - rx) * ring;
    ry += (gy - ry) * ring;
    const settled = Math.max(Math.abs(x-gx), Math.abs(y-gy), Math.abs(x-rx), Math.abs(y-ry)) < 0.25;
    if (settled) {
      gx = rx = x;
      gy = ry = y;
      last = null;
    } else {
      frame = browser.requestAnimationFrame(draw);
    }
    place(layers.glow, gx, gy);
    place(layers.ring, rx, ry);
  }
  function move(event) {
    if (browser.document.hidden || (event.clientX === x && event.clientY === y)) return;
    x = event.clientX;
    y = event.clientY;
    moved = true;
    if (frame === null) frame = browser.requestAnimationFrame(draw);
  }
  function stop() {
    if (frame !== null) browser.cancelAnimationFrame(frame);
    frame = last = null;
    x = y = gx = gy = rx = ry = undefined;
  }
  browser.addEventListener("mousemove", move);
  browser.document.addEventListener("visibilitychange", stop);
  return () => {
    stop();
    browser.removeEventListener("mousemove", move);
    browser.document.removeEventListener("visibilitychange", stop);
  };
}
