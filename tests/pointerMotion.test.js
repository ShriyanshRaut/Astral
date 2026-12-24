import test from "node:test";
import assert from "node:assert/strict";
import { watchPointer } from "../src/lib/pointerMotion.js";

function fixture() {
  const pending = new Map();
  let id = 0, now = 0;
  const browser = Object.assign(new EventTarget(), {
    document: new EventTarget(), innerWidth: 1000, innerHeight: 500,
    requestAnimationFrame(fn) { pending.set(id, fn); return id++; },
    cancelAnimationFrame(key) { pending.delete(key); },
  });
  const layers = Object.fromEntries(["primary","secondary","wallpaper","dot","glow","ring"]
    .map(key => [key, { style: {} }]));
  const stop = watchPointer(browser, layers);
  function tick() {
    now += 1000 / 60;
    const callbacks = [...pending.values()];
    pending.clear();
    for (const cb of callbacks) cb(now);
  }
  function move(clientX,clientY) {
    browser.dispatchEvent(Object.assign(new Event("mousemove"), {clientX,clientY}));
  }
  return { pending, browser, layers, tick, move, stop };
}

test("pointer batches bursts, moves the wallpaper once per frame and sleeps at rest", () => {
  const { move, tick, pending, layers, stop } = fixture();
  assert.equal(pending.size, 0);
  for (let x = 0; x <= 750; x++) move(x,125);
  assert.equal(pending.size,1);
  assert.equal(layers.wallpaper.style.transform,undefined);
  tick();
  assert.equal(layers.dot.style.transform,"translate3d(750px,125px,0)");
  assert.equal(layers.wallpaper.style.transform,"translate3d(6px,-6px,0) scale(1.06)");
  assert.equal(layers.secondary.style.transform,"translate3d(-250px,125px,0)");
  assert.equal(pending.size,0);
  move(10,25);
  tick();
  assert.equal(pending.size,1);
  for (let i=0;i<150 && pending.size;i++) tick();
  assert.equal(pending.size,0);
  assert.equal(layers.ring.style.transform,layers.dot.style.transform);
  move(10,25);
  assert.equal(pending.size,0);
  stop();
});

test("hidden pages cancel frames and unmounted cursors ignore events", () => {
  const { move, browser, pending, stop } = fixture();
  move(2,3);
  browser.document.hidden = true;
  browser.document.dispatchEvent(new Event("visibilitychange"));
  move(4,5);
  assert.equal(pending.size,0);
  browser.document.hidden = false;
  move(6,7);
  assert.equal(pending.size,1);
  stop();
  move(7,8);
  assert.equal(pending.size,0);
});
