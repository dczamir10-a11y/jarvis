/*
 * Boris 3D part viewer: draws a triangle mesh on a 2D canvas with a painter
 * sort and flat shading. No library and no network.
 *
 * Touch and mouse:
 *   one finger / drag  -> turn the part
 *   pinch / wheel      -> zoom
 *   double tap / click -> reset the view
 */
(function (global) {
  'use strict';

  function Viewer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.mesh = null;
    this.center = [0, 0, 0];
    this.radius = 1;
    this.yaw = 0.7;
    this.pitch = 0.95;
    this.zoom = 1;
    this.pointers = new Map();
    this.pinch = 0;
    this.raf = 0;
    this.w = 0;
    this.h = 0;
    this.bind();
  }

  Viewer.prototype.bind = function () {
    var self = this, c = this.canvas;
    c.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      try { c.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      self.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (self.pointers.size === 2) self.pinch = self.pinchDist();
      c.classList.add('dragging');
    });
    c.addEventListener('pointermove', function (e) {
      var p = self.pointers.get(e.pointerId);
      if (!p) return;
      e.preventDefault();
      var dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (self.pointers.size === 1) {
        self.yaw += dx * 0.011;
        self.pitch = Math.max(-1.45, Math.min(1.45, self.pitch + dy * 0.011));
        p.x = e.clientX; p.y = e.clientY;
        self.request();
      } else {
        p.x = e.clientX; p.y = e.clientY;
        var d = self.pinchDist();
        if (self.pinch > 0 && d > 0) {
          self.zoom = Math.max(0.45, Math.min(2.6, self.zoom * (self.pinch / d)));
          self.request();
        }
        self.pinch = d;
      }
    });
    function up(e) {
      self.pointers.delete(e.pointerId);
      if (self.pointers.size < 2) self.pinch = 0;
      if (!self.pointers.size) c.classList.remove('dragging');
    }
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('lostpointercapture', up);
    c.addEventListener('wheel', function (e) {
      e.preventDefault();
      self.zoom = Math.max(0.45, Math.min(2.6, self.zoom * Math.exp(e.deltaY * 0.0012)));
      self.request();
    }, { passive: false });
    c.addEventListener('dblclick', function (e) { e.preventDefault(); self.reset(); });
    global.addEventListener('resize', function () { self.resize(); });
  };

  Viewer.prototype.pinchDist = function () {
    var pts = [];
    this.pointers.forEach(function (p) { pts.push(p); });
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  };

  Viewer.prototype.setMesh = function (mesh) {
    this.mesh = mesh;
    var mn = mesh.min, mx = mesh.max;
    this.center = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
    var dx = mx[0] - mn[0], dy = mx[1] - mn[1], dz = mx[2] - mn[2];
    var r = 0.5 * Math.sqrt(dx * dx + dy * dy + dz * dz);
    this.radius = r > 1e-6 ? r : 1;
    this.request();
  };

  Viewer.prototype.reset = function () {
    this.yaw = 0.7;
    this.pitch = 0.95;
    this.zoom = 1;
    this.request();
  };

  Viewer.prototype.resize = function () {
    var c = this.canvas;
    var rect = c.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var dpr = Math.min(2, global.devicePixelRatio || 1);
    var w = Math.max(1, Math.round(rect.width * dpr));
    var h = Math.max(1, Math.round(rect.height * dpr));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    this.w = c.width;
    this.h = c.height;
    this.render();
  };

  Viewer.prototype.request = function () {
    var self = this;
    if (this.raf) return;
    this.raf = global.requestAnimationFrame(function () {
      self.raf = 0;
      self.resizeIfNeeded();
      self.render();
    });
  };

  Viewer.prototype.resizeIfNeeded = function () {
    var c = this.canvas;
    var rect = c.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var dpr = Math.min(2, global.devicePixelRatio || 1);
    var w = Math.max(1, Math.round(rect.width * dpr));
    var h = Math.max(1, Math.round(rect.height * dpr));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    this.w = c.width;
    this.h = c.height;
  };

  Viewer.prototype.render = function () {
    var ctx = this.ctx, w = this.w, h = this.h;
    if (!ctx || !w || !h) return;
    // Background.
    var bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 8, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    bg.addColorStop(0, '#0b2743');
    bg.addColorStop(1, '#020913');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    if (!this.mesh) return;

    var tris = this.mesh.tris;
    var total = this.mesh.count || Math.floor(tris.length / 9);
    var cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    var cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    var cx = this.center[0], cy0 = this.center[1], cz = this.center[2];
    var inv = 1 / this.radius;
    var dist = 3.05 * this.zoom;
    var focal = 0.5 * Math.min(w, h) * 2.0;
    var hw = w / 2, hh = h / 2;
    // Light fixed to the screen, so turning the part shows its shape.
    var lx = -0.32, ly = 0.52, lz = 0.79;
    var ll = Math.sqrt(lx * lx + ly * ly + lz * lz);
    lx /= ll; ly /= ll; lz /= ll;
    var hx = lx, hy = ly, hz = lz + 1;
    var hl = Math.sqrt(hx * hx + hy * hy + hz * hz);
    hx /= hl; hy /= hl; hz /= hl;

    var items = [], i;
    for (i = 0; i < total; i++) {
      var o = i * 9;
      var sx = [0, 0, 0], syy = [0, 0, 0], vz = [0, 0, 0];
      var k, bad = false;
      for (k = 0; k < 3; k++) {
        var x = (tris[o + k * 3] - cx) * inv;
        var y = (tris[o + k * 3 + 1] - cy0) * inv;
        var z = (tris[o + k * 3 + 2] - cz) * inv;
        var x1 = x * cy - y * sy;
        var y1 = x * sy + y * cy;
        var y2 = y1 * cp + z * sp;
        var z2 = -y1 * sp + z * cp;
        var d = dist - z2;
        if (d < 0.05) { bad = true; break; }
        sx[k] = hw + (focal * x1) / d;
        syy[k] = hh - (focal * y2) / d;
        vz[k] = z2;
      }
      if (bad) continue;
      // View-space normal for shading.
      var ux = (tris[o + 3] - tris[o]) * inv, uy = (tris[o + 4] - tris[o + 1]) * inv, uz = (tris[o + 5] - tris[o + 2]) * inv;
      var vx = (tris[o + 6] - tris[o]) * inv, vy = (tris[o + 7] - tris[o + 1]) * inv, vz2 = (tris[o + 8] - tris[o + 2]) * inv;
      var nx = uy * vz2 - uz * vy, ny = uz * vx - ux * vz2, nz = ux * vy - uy * vx;
      // Turn the normal with the model.
      var nx1 = nx * cy - ny * sy, ny1 = nx * sy + ny * cy;
      var ny2 = ny1 * cp + nz * sp, nz1 = -ny1 * sp + nz * cp;
      var nl = Math.sqrt(nx1 * nx1 + ny2 * ny2 + nz1 * nz1);
      if (nl < 1e-9) continue;
      nx1 /= nl; ny2 /= nl; nz1 /= nl;
      var diff = nx1 * lx + ny2 * ly + nz1 * lz;
      if (diff < 0) diff = 0;
      var spec = nx1 * hx + ny2 * hy + nz1 * hz;
      spec = spec > 0 ? Math.pow(spec, 18) : 0;
      var light = 0.26 + 0.74 * diff + 0.35 * spec;
      if (light > 1.25) light = 1.25;
      var r = Math.min(255, Math.round(118 * light + 18));
      var g = Math.min(255, Math.round(196 * light + 24));
      var b = Math.min(255, Math.round(246 * light + 30));
      items.push({
        d: (dist - vz[0]) + (dist - vz[1]) + (dist - vz[2]),
        x0: sx[0], y0: syy[0], x1: sx[1], y1: syy[1], x2: sx[2], y2: syy[2],
        c: 'rgb(' + r + ',' + g + ',' + b + ')'
      });
    }
    items.sort(function (a, b) { return b.d - a.d; });
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1;
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      ctx.beginPath();
      ctx.moveTo(it.x0, it.y0);
      ctx.lineTo(it.x1, it.y1);
      ctx.lineTo(it.x2, it.y2);
      ctx.closePath();
      ctx.fillStyle = it.c;
      ctx.fill();
      ctx.strokeStyle = it.c;
      ctx.stroke();
    }
  };

  global.BorisViewer3D = function (canvas) { return new Viewer(canvas); };
})(window);
