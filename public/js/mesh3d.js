/*
 * Boris 3D part mesh: turns a simple shape list from the server into a
 * triangle mesh for the 3D viewer and for an STL file.
 *
 * Shape format (all sizes in mm, every shape centred on its own origin):
 *   { shapes: [
 *     { op: 'add'|'cut', type: 'box', size: [x,y,z], at: [x,y,z], rot: [rx,ry,rz] },
 *     { op: 'add'|'cut', type: 'cylinder', r, h, at, rot },
 *     { op: 'add'|'cut', type: 'sphere', r, at, rot }
 *   ] }
 * "at" and "rot" are optional (default 0). "rot" is in degrees, applied X
 * then Y then Z. A "cut" shape is removed from what was added before it.
 *
 * The add/cut step is a plain BSP boolean (the classic csg.js method), so
 * holes and cut-outs become real, closed mesh triangles.
 */
(function (global) {
  'use strict';

  var EPS = 1e-5;
  var MIN = 0.2;
  var MAX = 600;

  function V(x, y, z) { return { x: x, y: y, z: z }; }
  function copy(a) { return { x: a.x, y: a.y, z: a.z }; }
  function sub(a, b) { return V(a.x - b.x, a.y - b.y, a.z - b.z); }
  function scale(a, s) { return V(a.x * s, a.y * s, a.z * s); }
  function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
  function cross(a, b) { return V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
  function norm(a) {
    var l = Math.sqrt(dot(a, a)) || 1;
    return V(a.x / l, a.y / l, a.z / l);
  }

  // ---- plane and polygon ------------------------------------------------
  function Plane(n, w) { this.n = n; this.w = w; }
  Plane.fromPoints = function (a, b, c) {
    var n = cross(sub(b, a), sub(c, a));
    var len = Math.sqrt(dot(n, n));
    if (len < 1e-9) return null;
    n = scale(n, 1 / len);
    return new Plane(n, dot(n, a));
  };
  Plane.prototype.flip = function () {
    this.n = scale(this.n, -1);
    this.w = -this.w;
  };
  // Split one convex polygon by this plane into the four output lists.
  Plane.prototype.splitPolygon = function (poly, coFront, coBack, front, back) {
    var vs = poly.vs, n = vs.length, types = [], kind = 0, i;
    for (i = 0; i < n; i++) {
      var t = dot(this.n, vs[i]) - this.w;
      var type = t < -EPS ? 2 : t > EPS ? 1 : 0;
      kind |= type;
      types.push(type);
    }
    if (kind === 0) {
      if (dot(this.n, poly.plane.n) > 0) coFront.push(poly); else coBack.push(poly);
      return;
    }
    if (kind === 1) { front.push(poly); return; }
    if (kind === 2) { back.push(poly); return; }
    var f = [], b = [];
    for (i = 0; i < n; i++) {
      var j = (i + 1) % n;
      var ti = types[i], tj = types[j];
      var vi = vs[i], vj = vs[j];
      if (ti !== 2) f.push(vi);
      if (ti !== 1) b.push(vi);
      if ((ti | tj) === 3) {
        var den = dot(this.n, sub(vj, vi));
        if (Math.abs(den) > 1e-12) {
          var s = (this.w - dot(this.n, vi)) / den;
          var m = V(vi.x + (vj.x - vi.x) * s, vi.y + (vj.y - vi.y) * s, vi.z + (vj.z - vi.z) * s);
          f.push(m);
          b.push(copy(m));
        }
      }
    }
    if (f.length >= 3) front.push({ vs: cleanVs(f), plane: new Plane(poly.plane.n, poly.plane.w) });
    if (b.length >= 3) back.push({ vs: cleanVs(b), plane: new Plane(poly.plane.n, poly.plane.w) });
  };

  // Remove repeated points so split fragments stay simple polygons.
  function cleanVs(vs) {
    var out = [];
    for (var i = 0; i < vs.length; i++) {
      var p = vs[i], q = out[out.length - 1];
      if (q && Math.abs(p.x - q.x) < 1e-7 && Math.abs(p.y - q.y) < 1e-7 && Math.abs(p.z - q.z) < 1e-7) continue;
      out.push(p);
    }
    if (out.length > 2) {
      var a = out[0], z = out[out.length - 1];
      if (Math.abs(a.x - z.x) < 1e-7 && Math.abs(a.y - z.y) < 1e-7 && Math.abs(a.z - z.z) < 1e-7) out.pop();
    }
    return out;
  }

  function polygon(vs) {
    var plane = Plane.fromPoints(vs[0], vs[1], vs[2]);
    if (!plane) return null;
    return { vs: vs, plane: plane };
  }
  function clonePoly(p) {
    return { vs: p.vs.map(copy), plane: new Plane(p.plane.n, p.plane.w) };
  }
  function flipPoly(p) {
    p.vs.reverse();
    p.plane.flip();
  }
  function cleanPoly(p) {
    var vs = cleanVs(p.vs);
    var plane = vs.length >= 3 ? Plane.fromPoints(vs[0], vs[1], vs[2]) : null;
    if (!plane) return null;
    return { vs: vs, plane: plane };
  }

  // ---- BSP tree ---------------------------------------------------------
  function Node(polys) {
    this.plane = null;
    this.front = null;
    this.back = null;
    this.polygons = [];
    if (polys && polys.length) this.build(polys);
  }
  Node.prototype.clone = function () {
    var n = new Node();
    n.plane = this.plane ? new Plane(copy(this.plane.n), this.plane.w) : null;
    n.polygons = this.polygons.map(clonePoly);
    n.front = this.front ? this.front.clone() : null;
    n.back = this.back ? this.back.clone() : null;
    return n;
  };
  Node.prototype.invert = function () {
    var i;
    for (i = 0; i < this.polygons.length; i++) flipPoly(this.polygons[i]);
    if (this.plane) this.plane.flip();
    if (this.front) this.front.invert();
    if (this.back) this.back.invert();
    var t = this.front;
    this.front = this.back;
    this.back = t;
  };
  Node.prototype.clipPolygons = function (polys) {
    if (!this.plane) return polys.slice();
    var front = [], back = [], i;
    for (i = 0; i < polys.length; i++) this.plane.splitPolygon(polys[i], front, back, front, back);
    if (this.front) front = this.front.clipPolygons(front);
    if (this.back) back = this.back.clipPolygons(back); else back = [];
    return front.concat(back);
  };
  Node.prototype.clipTo = function (bsp) {
    this.polygons = bsp.clipPolygons(this.polygons);
    if (this.front) this.front.clipTo(bsp);
    if (this.back) this.back.clipTo(bsp);
  };
  Node.prototype.allPolygons = function () {
    var out = this.polygons.slice();
    if (this.front) out = out.concat(this.front.allPolygons());
    if (this.back) out = out.concat(this.back.allPolygons());
    return out;
  };
  Node.prototype.build = function (polys) {
    if (!polys || !polys.length) return;
    if (!this.plane) this.plane = new Plane(copy(polys[0].plane.n), polys[0].plane.w);
    var front = [], back = [], i;
    for (i = 0; i < polys.length; i++) this.plane.splitPolygon(polys[i], this.polygons, this.polygons, front, back);
    if (front.length) {
      if (!this.front) this.front = new Node();
      this.front.build(front);
    }
    if (back.length) {
      if (!this.back) this.back = new Node();
      this.back.build(back);
    }
  };

  function Csg(node) { this.node = node || new Node(); }
  Csg.prototype.union = function (b) {
    var a = new Csg(this.node.clone());
    var bb = new Csg(b.node.clone());
    a.node.clipTo(bb.node);
    bb.node.clipTo(a.node);
    bb.node.invert();
    bb.node.clipTo(a.node);
    bb.node.invert();
    a.node.build(bb.node.allPolygons());
    return a;
  };
  Csg.prototype.subtract = function (b) {
    var a = new Csg(this.node.clone());
    var bb = new Csg(b.node.clone());
    a.node.invert();
    a.node.clipTo(bb.node);
    bb.node.clipTo(a.node);
    bb.node.invert();
    bb.node.clipTo(a.node);
    bb.node.invert();
    a.node.build(bb.node.allPolygons());
    a.node.invert();
    return a;
  };

  // ---- primitives (centred on the origin, outward-facing) ---------------
  function quad(a, b, c, d) { return [a, b, c, d]; }

  function boxPolys(sx, sy, sz) {
    var x = sx / 2, y = sy / 2, z = sz / 2;
    var P = [
      V(x, -y, -z), V(x, y, -z), V(x, y, z), V(x, -y, z),
      V(-x, -y, -z), V(-x, y, -z), V(-x, y, z), V(-x, -y, z)
    ];
    var faces = [
      quad(P[0], P[1], P[2], P[3]),
      quad(P[4], P[7], P[6], P[5]),
      quad(P[5], P[6], P[2], P[1]),
      quad(P[4], P[0], P[3], P[7]),
      quad(P[7], P[3], P[2], P[6]),
      quad(P[4], P[5], P[1], P[0])
    ];
    var out = [], i;
    for (i = 0; i < faces.length; i++) {
      var pl = polygon(faces[i]);
      if (pl) out.push(pl);
    }
    return out;
  }

  function cylinderPolys(r, h, seg) {
    var hz = h / 2, out = [], ring = [], i;
    for (i = 0; i < seg; i++) {
      var a = (2 * Math.PI * i) / seg;
      ring.push({ x: r * Math.cos(a), y: r * Math.sin(a) });
    }
    for (i = 0; i < seg; i++) {
      var p0 = ring[i], p1 = ring[(i + 1) % seg];
      var pl = polygon([V(p0.x, p0.y, -hz), V(p1.x, p1.y, -hz), V(p1.x, p1.y, hz), V(p0.x, p0.y, hz)]);
      if (pl) out.push(pl);
      var top = polygon([V(0, 0, hz), V(p0.x, p0.y, hz), V(p1.x, p1.y, hz)]);
      if (top) out.push(top);
      var bot = polygon([V(0, 0, -hz), V(p1.x, p1.y, -hz), V(p0.x, p0.y, -hz)]);
      if (bot) out.push(bot);
    }
    return out;
  }

  function spherePolys(r) {
    var slices = 16, stacks = 10, out = [], i, j;
    function pt(a, t) {
      var rr = r * Math.cos(t);
      return V(rr * Math.cos(a), rr * Math.sin(a), r * Math.sin(t));
    }
    for (i = 0; i < stacks; i++) {
      var t0 = -Math.PI / 2 + (Math.PI * i) / stacks;
      var t1 = -Math.PI / 2 + (Math.PI * (i + 1)) / stacks;
      for (j = 0; j < slices; j++) {
        var a0 = (2 * Math.PI * j) / slices;
        var a1 = (2 * Math.PI * (j + 1)) / slices;
        var vs;
        if (i === 0) vs = [V(0, 0, -r), pt(a1, t1), pt(a0, t1)];
        else if (i === stacks - 1) vs = [pt(a0, t0), pt(a1, t0), V(0, 0, r)];
        else vs = [pt(a0, t0), pt(a1, t0), pt(a1, t1), pt(a0, t1)];
        var pl = polygon(vs);
        if (pl) out.push(pl);
      }
    }
    return out;
  }

  // ---- shape list -> mesh -----------------------------------------------
  function num(v, d) {
    var n = Number(v);
    return Number.isFinite(n) ? n : d;
  }
  function rotatePoint(v, rx, ry, rz) {
    var c, s, t;
    if (rx) { c = Math.cos(rx * Math.PI / 180); s = Math.sin(rx * Math.PI / 180); t = v.y * c - v.z * s; v.z = v.y * s + v.z * c; v.y = t; }
    if (ry) { c = Math.cos(ry * Math.PI / 180); s = Math.sin(ry * Math.PI / 180); t = v.x * c + v.z * s; v.z = -v.x * s + v.z * c; v.x = t; }
    if (rz) { c = Math.cos(rz * Math.PI / 180); s = Math.sin(rz * Math.PI / 180); t = v.x * c - v.y * s; v.y = v.x * s + v.y * c; v.x = t; }
    return v;
  }
  function primitivePolys(s) {
    if (!s || typeof s !== 'object') return null;
    var type = String(s.type || '').toLowerCase();
    var polys = null;
    if (type === 'box') {
      var sz = Array.isArray(s.size) ? s.size : [];
      var sx = num(sz[0], 0), sy = num(sz[1], 0), szz = num(sz[2], 0);
      if (!(sx >= MIN && sx <= MAX && sy >= MIN && sy <= MAX && szz >= MIN && szz <= MAX)) return null;
      polys = boxPolys(sx, sy, szz);
    } else if (type === 'cylinder') {
      var cr = num(s.r, 0), ch = num(s.h, 0);
      if (!(cr >= MIN && cr <= MAX && ch >= MIN && ch <= MAX)) return null;
      polys = cylinderPolys(cr, ch, 40);
    } else if (type === 'sphere') {
      var sr = num(s.r, 0);
      if (!(sr >= MIN && sr <= MAX)) return null;
      polys = spherePolys(sr);
    } else {
      return null;
    }
    var at = Array.isArray(s.at) ? s.at : [0, 0, 0];
    var rot = Array.isArray(s.rot) ? s.rot : [0, 0, 0];
    var ax = num(at[0], 0), ay = num(at[1], 0), az = num(at[2], 0);
    var rx = num(rot[0], 0), ry = num(rot[1], 0), rz = num(rot[2], 0);
    var out = [], i, j;
    for (i = 0; i < polys.length; i++) {
      var vs = polys[i].vs;
      var moved = [];
      for (j = 0; j < vs.length; j++) {
        var v = rotatePoint(copy(vs[j]), rx, ry, rz);
        v.x += ax; v.y += ay; v.z += az;
        moved.push(v);
      }
      var pl = polygon(moved);
      if (pl) out.push(pl);
    }
    return out;
  }

  function buildMesh(shape) {
    var list = shape && Array.isArray(shape.shapes) ? shape.shapes : [];
    if (!list.length) return null;
    var acc = null, i, k;
    for (i = 0; i < Math.min(list.length, 40); i++) {
      var s = list[i];
      var polys = primitivePolys(s);
      if (!polys || !polys.length) continue;
      var csg = new Csg(new Node(polys));
      if (s.op === 'cut') {
        if (acc) acc = acc.subtract(csg);
      } else {
        acc = acc ? acc.union(csg) : csg;
      }
    }
    if (!acc) return null;
    var out = acc.node.allPolygons();
    var raw = [], tris = [], min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    function track(p) {
      if (p.x < min[0]) min[0] = p.x;
      if (p.y < min[1]) min[1] = p.y;
      if (p.z < min[2]) min[2] = p.z;
      if (p.x > max[0]) max[0] = p.x;
      if (p.y > max[1]) max[1] = p.y;
      if (p.z > max[2]) max[2] = p.z;
    }
    for (i = 0; i < out.length; i++) {
      var poly = cleanPoly(out[i]);
      if (!poly) continue;
      var vs = poly.vs;
      for (k = 1; k < vs.length - 1; k++) {
        var a = vs[0], b = vs[k], c = vs[k + 1];
        var cr = cross(sub(b, a), sub(c, a));
        if (Math.sqrt(dot(cr, cr)) < 1e-8) continue;
        raw.push([a.x, a.y, a.z], [b.x, b.y, b.z], [c.x, c.y, c.z]);
        tris.push([raw.length - 3, raw.length - 2, raw.length - 1]);
        track(a); track(b); track(c);
      }
    }
    if (!tris.length) return null;
    // Weld points that are the same, then close T-junctions so the mesh is
    // watertight for a 3D printer.
    var welded = weldPoints(raw, 1e-3);
    var mapped = [];
    for (i = 0; i < tris.length; i++) {
      var mt = [welded.remap[tris[i][0]], welded.remap[tris[i][1]], welded.remap[tris[i][2]]];
      if (mt[0] === mt[1] || mt[1] === mt[2] || mt[0] === mt[2]) continue;
      mapped.push(mt);
    }
    var fixed = stitchTJunctions(mapped, welded.verts, 2e-3);
    var pts = new Float32Array(fixed.length * 9), n = 0;
    for (i = 0; i < fixed.length; i++) {
      var t = fixed[i];
      var p0 = welded.verts[t[0]], p1 = welded.verts[t[1]], p2 = welded.verts[t[2]];
      if (!p0 || !p1 || !p2) continue;
      pts[n * 9] = p0[0]; pts[n * 9 + 1] = p0[1]; pts[n * 9 + 2] = p0[2];
      pts[n * 9 + 3] = p1[0]; pts[n * 9 + 4] = p1[1]; pts[n * 9 + 5] = p1[2];
      pts[n * 9 + 6] = p2[0]; pts[n * 9 + 7] = p2[1]; pts[n * 9 + 8] = p2[2];
      n++;
    }
    if (!n) return null;
    return { tris: pts.slice(0, n * 9), count: n, min: min, max: max };
  }

  // Join points that are closer than tol (CSG pieces repeat the same corner).
  function weldPoints(points, tol) {
    var cell = tol * 8, grid = new Map(), verts = [], remap = [], i;
    function cellKey(cx, cy, cz) { return cx + ',' + cy + ',' + cz; }
    for (i = 0; i < points.length; i++) {
      var p = points[i];
      var cx = Math.floor(p[0] / cell), cy = Math.floor(p[1] / cell), cz = Math.floor(p[2] / cell);
      var found = -1, dx, dy, dz;
      for (dx = -1; dx <= 1 && found < 0; dx++) {
        for (dy = -1; dy <= 1 && found < 0; dy++) {
          for (dz = -1; dz <= 1 && found < 0; dz++) {
            var list = grid.get(cellKey(cx + dx, cy + dy, cz + dz));
            if (!list) continue;
            for (var j = 0; j < list.length; j++) {
              var q = verts[list[j]];
              if (Math.abs(q[0] - p[0]) <= tol && Math.abs(q[1] - p[1]) <= tol && Math.abs(q[2] - p[2]) <= tol) {
                found = list[j];
                break;
              }
            }
          }
        }
      }
      if (found < 0) {
        found = verts.length;
        verts.push(p);
        var k = cellKey(cx, cy, cz);
        var bucket = grid.get(k);
        if (bucket) bucket.push(found); else grid.set(k, [found]);
      }
      remap.push(found);
    }
    return { verts: verts, remap: remap };
  }

  // A BSP cut leaves long edges next to chains of short edges (T-junctions).
  // Add the missing points on the long edges and split those triangles so
  // every edge is shared by exactly two triangles.
  function stitchTJunctions(tris, verts, tol) {
    var edgeCount = new Map(), i, k;
    function ekey(a, b) { return a < b ? a + '_' + b : b + '_' + a; }
    for (i = 0; i < tris.length; i++) {
      var t0 = tris[i];
      for (k = 0; k < 3; k++) {
        var key = ekey(t0[k], t0[(k + 1) % 3]);
        edgeCount.set(key, (edgeCount.get(key) || 0) + 1);
      }
    }
    var openEdges = 0;
    var boundary = [];
    var seen = new Set();
    edgeCount.forEach(function (c, key) {
      if (c !== 1) return;
      openEdges++;
      var parts = key.split('_');
      var a = Number(parts[0]), b = Number(parts[1]);
      if (!seen.has(a)) { seen.add(a); boundary.push(a); }
      if (!seen.has(b)) { seen.add(b); boundary.push(b); }
    });
    if (!openEdges) return tris;
    var out = [];
    for (i = 0; i < tris.length; i++) {
      var t = tris[i];
      var ring = [], added = false;
      for (k = 0; k < 3; k++) {
        var a2 = t[k], b2 = t[(k + 1) % 3];
        ring.push(a2);
        if (edgeCount.get(ekey(a2, b2)) !== 1) continue;
        var pa = verts[a2], pb = verts[b2];
        var abx = pb[0] - pa[0], aby = pb[1] - pa[1], abz = pb[2] - pa[2];
        var l2 = abx * abx + aby * aby + abz * abz;
        if (l2 < 1e-12) continue;
        var hits = [];
        for (var j = 0; j < boundary.length; j++) {
          var v = boundary[j];
          if (v === a2 || v === b2) continue;
          var pv = verts[v];
          var s = ((pv[0] - pa[0]) * abx + (pv[1] - pa[1]) * aby + (pv[2] - pa[2]) * abz) / l2;
          if (s <= 1e-4 || s >= 1 - 1e-4) continue;
          var dx = pv[0] - pa[0] - s * abx, dy = pv[1] - pa[1] - s * aby, dz = pv[2] - pa[2] - s * abz;
          if (dx * dx + dy * dy + dz * dz > tol * tol) continue;
          hits.push({ v: v, s: s });
        }
        if (hits.length) {
          hits.sort(function (p, q) { return p.s - q.s; });
          for (var h = 0; h < hits.length; h++) ring.push(hits[h].v);
          added = true;
        }
      }
      if (!added) { out.push(t); continue; }
      earClip(ring, verts, out, tol);
    }
    return out;
  }

  // Triangulate a convex ring. Skip zero-area ears (points on one edge) and
  // ears whose new diagonal would run through another point of the ring.
  function earClip(ring, verts, out, tol) {
    var list = ring.slice();
    var minCross = 1e-6; // cross length is twice the area, in square mm
    var onEdge = tol > 0 ? tol : 2e-3;
    while (list.length > 3) {
      var clipped = false, n = list.length, i, j;
      for (i = 0; i < n; i++) {
        var ia = list[(i - 1 + n) % n], ib = list[i], ic = list[(i + 1) % n];
        var a = verts[ia], b = verts[ib], c = verts[ic];
        var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        var vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        var cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
        if (Math.sqrt(cx * cx + cy * cy + cz * cz) < minCross) continue;
        // Does the diagonal (a -> c) pass through another point of the ring?
        var ax = c[0] - a[0], ay = c[1] - a[1], az = c[2] - a[2];
        var l2 = ax * ax + ay * ay + az * az;
        var blocked = false;
        if (l2 > 1e-12) {
          for (j = 0; j < n; j++) {
            var v = verts[list[j]];
            if (list[j] === ia || list[j] === ic) continue;
            var s = ((v[0] - a[0]) * ax + (v[1] - a[1]) * ay + (v[2] - a[2]) * az) / l2;
            if (s <= 1e-4 || s >= 1 - 1e-4) continue;
            var dx = v[0] - a[0] - s * ax, dy = v[1] - a[1] - s * ay, dz = v[2] - a[2] - s * az;
            if (dx * dx + dy * dy + dz * dz <= onEdge * onEdge) { blocked = true; break; }
          }
        }
        if (blocked) continue;
        out.push([ia, ib, ic]);
        list.splice(i, 1);
        clipped = true;
        break;
      }
      if (!clipped) break;
    }
    if (list.length === 3) {
      var pa = verts[list[0]], pb = verts[list[1]], pc = verts[list[2]];
      var ax = pb[0] - pa[0], ay = pb[1] - pa[1], az = pb[2] - pa[2];
      var bx = pc[0] - pa[0], by = pc[1] - pa[1], bz = pc[2] - pa[2];
      var nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      if (Math.sqrt(nx * nx + ny * ny + nz * nz) >= minCross) out.push([list[0], list[1], list[2]]);
    }
  }

  // ---- STL (binary, millimetres) ----------------------------------------
  function stlBuffer(name, mesh) {
    var tris = mesh.tris, n = Math.floor(tris.length / 9);
    var buf = new ArrayBuffer(84 + n * 50);
    var dv = new DataView(buf);
    var label = String(name || 'part').replace(/[^\x20-\x7e]/g, ' ').slice(0, 79);
    for (var i = 0; i < label.length; i++) dv.setUint8(i, label.charCodeAt(i));
    dv.setUint32(80, n, true);
    var o = 84;
    for (var t = 0; t < n; t++) {
      var i0 = t * 9;
      var ax = tris[i0], ay = tris[i0 + 1], az = tris[i0 + 2];
      var bx = tris[i0 + 3], by = tris[i0 + 4], bz = tris[i0 + 5];
      var cx = tris[i0 + 6], cy = tris[i0 + 7], cz = tris[i0 + 8];
      var ux = bx - ax, uy = by - ay, uz = bz - az;
      var vx = cx - ax, vy = cy - ay, vz = cz - az;
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      var l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= l; ny /= l; nz /= l;
      dv.setFloat32(o, nx, true); dv.setFloat32(o + 4, ny, true); dv.setFloat32(o + 8, nz, true);
      dv.setFloat32(o + 12, ax, true); dv.setFloat32(o + 16, ay, true); dv.setFloat32(o + 20, az, true);
      dv.setFloat32(o + 24, bx, true); dv.setFloat32(o + 28, by, true); dv.setFloat32(o + 32, bz, true);
      dv.setFloat32(o + 36, cx, true); dv.setFloat32(o + 40, cy, true); dv.setFloat32(o + 44, cz, true);
      dv.setUint16(o + 48, 0, true);
      o += 50;
    }
    return buf;
  }
  function stlBinary(name, mesh) {
    return new Blob([stlBuffer(name, mesh)], { type: 'model/stl' });
  }

  global.BorisMesh3D = {
    buildMesh: buildMesh,
    stlBuffer: stlBuffer,
    stlBinary: stlBinary
  };
  // Node (the server) can load this file too: require() gets the same object.
  if (typeof module !== 'undefined' && module.exports) module.exports = global.BorisMesh3D;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
