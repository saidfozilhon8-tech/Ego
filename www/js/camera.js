(function (root) {
  'use strict';
  const EG = root.EG || (root.EG = {});

  // Камера: центр (x, y) в пикселях мира и масштаб. Без зависимости от движка.
  function createCamera(worldW, worldH, maxZoom) {
    const cam = { x: worldW / 2, y: worldH / 2, zoom: 1, viewW: 1, viewH: 1, vx: 0, vy: 0 };
    cam.minZoom = () => Math.min(cam.viewW / worldW, cam.viewH / worldH);
    cam.clamp = () => {
      cam.zoom = Math.max(cam.minZoom(), Math.min(maxZoom, cam.zoom));
      const axis = (v, view, world) => {
        const half = view / cam.zoom / 2;
        return half * 2 >= world ? world / 2 : Math.max(half, Math.min(world - half, v));
      };
      cam.x = axis(cam.x, cam.viewW, worldW);
      cam.y = axis(cam.y, cam.viewH, worldH);
    };
    cam.resize = (w, h) => { cam.viewW = w; cam.viewH = h; cam.clamp(); };
    cam.toWorld = (sx, sy) => ({ x: cam.x + (sx - cam.viewW / 2) / cam.zoom, y: cam.y + (sy - cam.viewH / 2) / cam.zoom });
    cam.pan = (dx, dy) => { cam.x -= dx / cam.zoom; cam.y -= dy / cam.zoom; cam.clamp(); };
    // Масштабирование вокруг точки под пальцами.
    cam.zoomAt = (factor, sx, sy) => {
      const before = cam.toWorld(sx, sy);
      cam.zoom = Math.max(cam.minZoom(), Math.min(maxZoom, cam.zoom * factor));
      const after = cam.toWorld(sx, sy);
      cam.x += before.x - after.x; cam.y += before.y - after.y;
      cam.clamp();
    };
    cam.centerOn = (x, y, zoom) => { cam.x = x; cam.y = y; if (zoom) cam.zoom = zoom; cam.vx = cam.vy = 0; cam.clamp(); };
    cam.glide = dt => {
      if (!cam.vx && !cam.vy) return;
      cam.pan(cam.vx * dt, cam.vy * dt);
      const k = Math.pow(0.992, dt);
      cam.vx *= k; cam.vy *= k;
      if (Math.hypot(cam.vx, cam.vy) < 0.02) cam.vx = cam.vy = 0;
    };
    return cam;
  }

  EG.createCamera = createCamera;
  if (typeof module !== 'undefined') module.exports = { createCamera };
})(typeof window !== 'undefined' ? window : globalThis);
