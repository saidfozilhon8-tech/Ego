(function (root) {
  'use strict';
  const EG = root.EG || (root.EG = {});

  // Жесты: перетаскивание, щипок двумя пальцами, касание для выбора, колесо мыши.
  EG.attachInput = function (element, camera, onTap) {
    const points = new Map();
    let moved = 0, multi = false, last = 0;
    const local = e => { const r = element.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const pair = () => {
      const [a, b] = [...points.values()];
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
    };
    element.addEventListener('pointerdown', e => {
      element.setPointerCapture(e.pointerId);
      points.set(e.pointerId, local(e));
      camera.vx = camera.vy = 0;
      if (points.size === 1) { moved = 0; multi = false; last = e.timeStamp; }
      else multi = true;
    });
    element.addEventListener('pointermove', e => {
      const old = points.get(e.pointerId);
      if (!old) return;
      const now = local(e);
      if (points.size === 1) {
        const dx = now.x - old.x, dy = now.y - old.y, dt = Math.max(8, e.timeStamp - last);
        last = e.timeStamp;
        moved += Math.hypot(dx, dy);
        camera.pan(dx, dy);
        camera.vx = dx / dt; camera.vy = dy / dt;
        points.set(e.pointerId, now);
      } else if (points.size === 2) {
        const before = pair();
        points.set(e.pointerId, now);
        const after = pair();
        camera.pan(after.x - before.x, after.y - before.y);
        if (before.d > 0) camera.zoomAt(after.d / before.d, after.x, after.y);
      }
    });
    const up = e => {
      if (!points.delete(e.pointerId)) return;
      if (points.size) { camera.vx = camera.vy = 0; return; }
      if (multi || e.timeStamp - last > 80) camera.vx = camera.vy = 0;
      if (!multi && moved < 10 && e.type === 'pointerup') { camera.vx = camera.vy = 0; onTap(local(e)); }
    };
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', up);
    element.addEventListener('wheel', e => {
      e.preventDefault();
      const p = local(e);
      camera.zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, p.x, p.y);
    }, { passive: false });
  };
})(typeof window !== 'undefined' ? window : globalThis);
