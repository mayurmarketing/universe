/* Universe — one continuous zoom from Ejipura street level to the Milky Way.
   Earth side: CesiumJS + Esri World Imagery + OpenStreetMap building footprints.
   Cosmic side: a designed scale model (real distances and sizes, illustrative positions). */
(function () {
'use strict';

var EJ = { lon: 77.6285, lat: 12.9330 };
var R_EARTH = 6371000;
var COSMOS_AT = 3.0e7;          // camera distance where the designed layer takes over
var FOV_X = 60 * Math.PI / 180; // matches Cesium's default horizontal fov

var DPR = Math.min(window.devicePixelRatio || 1, 2);
var $ = function (id) { return document.getElementById(id); };
var state = { mode: 'earth', alt: 900, yaw: 3.35, pitch: 0.22, anim: null, offX: 0, offY: 0, prim: null };

/* ---------------------------------------------------------------- skybox */
function skyBox() {
  function face(seed, band) {
    var S = 512, cv = document.createElement('canvas');
    cv.width = S; cv.height = S;
    var g = cv.getContext('2d');
    g.fillStyle = '#05070c'; g.fillRect(0, 0, S, S);
    if (band) {
      var lg = g.createLinearGradient(0, S * 0.1, 0, S * 0.9);
      lg.addColorStop(0, 'rgba(90,110,160,0)');
      lg.addColorStop(0.5, 'rgba(120,140,190,0.10)');
      lg.addColorStop(1, 'rgba(90,110,160,0)');
      g.fillStyle = lg; g.fillRect(0, 0, S, S);
    }
    var n = seed;
    for (var i = 0; i < (band ? 900 : 420); i++) {
      n = (n * 1103515245 + 12345) % 2147483648;
      var x = (n / 2147483648) * S;
      n = (n * 1103515245 + 12345) % 2147483648;
      var y = band ? S * 0.5 + (n / 2147483648 - 0.5) * S * 0.45 : (n / 2147483648) * S;
      n = (n * 1103515245 + 12345) % 2147483648;
      var a = 0.25 + (n / 2147483648) * 0.75;
      var r = a > 0.92 ? 1.5 : 0.85;
      g.fillStyle = 'rgba(255,255,255,' + a.toFixed(2) + ')';
      g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
    }
    return cv.toDataURL('image/png');
  }
  return new Cesium.SkyBox({
    sources: {
      positiveX: face(11, true), negativeX: face(29, true),
      positiveY: face(47, false), negativeY: face(71, false),
      positiveZ: face(97, false), negativeZ: face(131, false)
    }
  });
}

/* ---------------------------------------------------------------- viewer */
Cesium.Ion.defaultAccessToken = undefined;
var viewer = new Cesium.Viewer('globe', {
  baseLayer: false,
  geocoder: false, homeButton: false, sceneModePicker: false, baseLayerPicker: false,
  navigationHelpButton: false, animation: false, timeline: false, fullscreenButton: false,
  infoBox: false, selectionIndicator: false, shouldAnimate: false,
  skyBox: skyBox(),
  skyAtmosphere: new Cesium.SkyAtmosphere(),
  contextOptions: { webgl: { alpha: false, powerPreference: 'high-performance' } }
});
var scene = viewer.scene;
window.__v = viewer; window.__S = state;
scene.globe.baseColor = Cesium.Color.fromCssColorString('#0a0f18');
scene.globe.showGroundAtmosphere = true;
scene.globe.maximumScreenSpaceError = 1.4;
scene.globe.enableLighting = false;
scene.fog.enabled = true;
scene.screenSpaceCameraController.minimumZoomDistance = 30;
scene.screenSpaceCameraController.maximumZoomDistance = 4.2e7;
scene.screenSpaceCameraController.inertiaSpin = 0.7;

viewer.imageryLayers.addImageryProvider(new Cesium.UrlTemplateImageryProvider({
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  maximumLevel: 19,
  credit: new Cesium.Credit('Imagery: Esri, Maxar, Earthstar Geographics')
}));
viewer.imageryLayers.addImageryProvider(new Cesium.UrlTemplateImageryProvider({
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
  maximumLevel: 10, minimumLevel: 0, show: true
}));
(function () {
  var enu = Cesium.Transforms.eastNorthUpToFixedFrame(Cesium.Cartesian3.fromDegrees(EJ.lon, EJ.lat, 0));
  var east = Cesium.Matrix4.getColumn(enu, 0, new Cesium.Cartesian4());
  var north = Cesium.Matrix4.getColumn(enu, 1, new Cesium.Cartesian4());
  var up = Cesium.Matrix4.getColumn(enu, 2, new Cesium.Cartesian4());
  var d = new Cesium.Cartesian3(
    -(up.x + 0.45 * east.x + 0.28 * north.x),
    -(up.y + 0.45 * east.y + 0.28 * north.y),
    -(up.z + 0.45 * east.z + 0.28 * north.z));
  Cesium.Cartesian3.normalize(d, d);
  viewer.scene.light = new Cesium.DirectionalLight({ direction: d, intensity: 2.1 });
})();

/* ------------------------------------------------------------ home camera */
function goHome(animate) {
  var dest = Cesium.Cartesian3.fromDegrees(EJ.lon, EJ.lat, 560);
  var ori = { heading: 0, pitch: Cesium.Math.toRadians(-38), roll: 0 };
  if (animate) viewer.camera.flyTo({ destination: dest, orientation: ori, duration: 1.8 });
  else viewer.camera.setView({ destination: dest, orientation: ori });
}
goHome(false);

/* --------------------------------------------------------------- buildings */
function addBuildings(MD) {
  var insts = [], b = MD.b;
  for (var i = 0; i < b.length; i++) {
    var rec = b[i], h = rec[0], coords = rec.slice(1);
    try {
      var pos = Cesium.Cartesian3.fromDegreesArray(coords);
      var geom = new Cesium.PolygonGeometry({
        polygonHierarchy: new Cesium.PolygonHierarchy(pos),
        height: 0,
        extrudedHeight: h,
        vertexFormat: Cesium.PerInstanceColorAppearance.VERTEX_FORMAT
      });
      var t = Math.min(1, h / 42);
      var seed = (i * 2654435761 % 97) / 97;
      var col = Cesium.Color.fromBytes(
        196 - 34 * t + seed * 14,
        198 - 38 * t + seed * 12,
        204 - 42 * t + seed * 10
      );
      insts.push(new Cesium.GeometryInstance({
        geometry: geom,
        attributes: { color: Cesium.ColorGeometryInstanceAttribute.fromColor(col) }
      }));
    } catch (e) { /* skip a malformed footprint rather than break the batch */ }
  }
  state.prim = new Cesium.Primitive({
    geometryInstances: insts,
    appearance: new Cesium.PerInstanceColorAppearance({ flat: false, translucent: false }),
    asynchronous: true
  });
  scene.primitives.add(state.prim);
  return insts.length;
}

var BUILD_STATS = null;
(function loadBuildings() {
  var s = document.createElement('script');
  s.src = 'buildings.js';
  s.onload = function () {
    if (!window.MAPDATA) return;
    BUILD_STATS = {
      n: addBuildings(window.MAPDATA),
      total: window.MAPDATA.total,
      tagged: window.MAPDATA.tagged,
      def: window.MAPDATA.defaultHeight
    };
    if (BANDS.street.facts.length && state.mode === 'earth') render();
  };
  s.onerror = function () { /* page still works without footprints */ };
  document.head.appendChild(s);
})();

/* ------------------------------------------------------------------- POIs */
var POIS = window.POIS || [];
var NBHD = [
  { n: 'Ejipura', lat: 12.9330, lon: 77.6285, big: 1 },
  { n: 'Koramangala 4th Block', lat: 12.9327778, lon: 77.6294052 },
  { n: 'Koramangala 5th Block', lat: 12.9348429, lon: 77.6189768 },
  { n: 'Koramangala 3rd Block', lat: 12.9282918, lon: 77.6254033 },
  { n: 'Koramangala 1st Block', lat: 12.9277245, lon: 77.6327822 },
  { n: 'Viveknagar', lat: 12.9529247, lon: 77.6231374 },
  { n: 'Domlur', lat: 12.959142, lon: 77.6377909 }
];
NBHD.forEach(function (p) {
  viewer.entities.add({
    position: Cesium.Cartesian3.fromDegrees(p.lon, p.lat, 40),
    label: {
      text: p.n,
      font: (p.big ? '600 15px' : '500 13px') + ' -apple-system, system-ui, sans-serif',
      fillColor: Cesium.Color.fromCssColorString(p.big ? '#ffffff' : '#c9d6e6'),
      outlineColor: Cesium.Color.fromCssColorString('rgba(0,0,0,.85)'),
      outlineWidth: 4, style: Cesium.LabelStyle.FILL_AND_OUTLINE,
      verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
      distanceDisplayCondition: new Cesium.DistanceDisplayCondition(1200, 90000),
      disableDepthTestDistance: Number.POSITIVE_INFINITY
    }
  });
});
POIS.forEach(function (p) {
  viewer.entities.add({
    position: Cesium.Cartesian3.fromDegrees(p.lon, p.lat, 18),
    point: {
      pixelSize: 4.5, color: Cesium.Color.fromCssColorString('#ffd166'),
      outlineColor: Cesium.Color.fromCssColorString('rgba(0,0,0,.8)'), outlineWidth: 1,
      distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 4200)
    },
    label: {
      text: p.n, font: '500 12px -apple-system, system-ui, sans-serif',
      fillColor: Cesium.Color.fromCssColorString('#f2f6fb'),
      outlineColor: Cesium.Color.fromCssColorString('rgba(0,0,0,.9)'),
      outlineWidth: 3, style: Cesium.LabelStyle.FILL_AND_OUTLINE,
      verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
      pixelOffset: new Cesium.Cartesian2(0, -9),
      distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 2600),
      disableDepthTestDistance: Number.POSITIVE_INFINITY
    }
  });
});

/* ------------------------------------------------------------------ bands */
var BANDS = {
  street: { name: 'Ejipura', tag: 'real map data', facts: [] },
  area: {
    name: 'Ejipura · Koramangala', tag: 'real map data', facts: [
      'Ejipura is a locality in south Bengaluru, between Koramangala, Viveknagar and the Embassy GolfLinks business park.',
      'Every building you see is an OpenStreetMap footprint. Heights are only tagged on a few of them.',
      'Drag to spin the city, two fingers to tilt and zoom.'
    ]
  },
  city: {
    name: 'Bengaluru', tag: 'real map data', facts: [
      'Capital of Karnataka and the most populous city in south India: 8.4 million people at the 2011 census.',
      'Sits on the Deccan Plateau at about 900 m above sea level, which is why the evenings stay cool.',
      'Called the Garden City for its old parks, and the country\u2019s software capital today.'
    ]
  },
  country: {
    name: 'India', tag: 'real map data', facts: [
      'Seventh largest country by area and the most populous country in the world.',
      'Bounded by the Arabian Sea, the Bay of Bengal and the Indian Ocean, with the Himalaya across the north.',
      'The Deccan Plateau you just left covers most of the peninsula between the two coasts.'
    ]
  },
  planet: {
    name: 'Earth', tag: 'real map data', facts: [
      'Third planet from the Sun, and the only object we know of that carries life.',
      '70.8% of its crust is under water; the rest is the land you were just looking at.',
      'One rotation takes 23h 56m. Bengaluru is roughly 5.5 hours ahead of UTC.'
    ]
  },
  cosmos: { name: 'Near space', tag: 'designed scale model', facts: [] }
};

/* ------------------------------------------------------------ canvas layer */
var cv = $('cosmos'), ctx = cv.getContext('2d');
function sizeCanvas() {
  cv.width = Math.floor(window.innerWidth * DPR);
  cv.height = Math.floor(window.innerHeight * DPR);
  cv.style.width = window.innerWidth + 'px';
  cv.style.height = window.innerHeight + 'px';
}
sizeCanvas();

/* --------------------------------------------------------- cosmic objects */
var AU = 1.495978707e11, LY = 9.4607e15;
var SUN = [0, 0, 0];
var EARTH = [AU, 0, 0];
var BODIES = [
  { n: 'Sun', p: SUN, R: 6.9634e8, c: '#ffd27a', glow: 1 },
  { n: 'Mercury', p: polar(5.791e10, 0.4), R: 2.4397e6, c: '#b9b0a6' },
  { n: 'Venus', p: polar(1.0821e11, 1.95), R: 6.0518e6, c: '#e8d3a3' },
  { n: 'Earth', p: EARTH, R: 6.371e6, c: '#6fa8dc', glow: 0.35 },
  { n: 'Moon', p: add(EARTH, polar(3.844e8, 1.2, 0.09)), R: 1.7374e6, c: '#cfd3d8' },
  { n: 'Mars', p: polar(2.2794e11, 3.6), R: 3.3895e6, c: '#d98a63' },
  { n: 'Jupiter', p: polar(7.7857e11, 5.1), R: 6.9911e7, c: '#d8bd9a' },
  { n: 'Saturn', p: polar(1.43353e12, 2.55), R: 5.8232e7, c: '#e0cf9d' },
  { n: 'Uranus', p: polar(2.87246e12, 4.45), R: 2.5362e7, c: '#a8d8de' },
  { n: 'Neptune', p: polar(4.49506e12, 0.95), R: 2.4622e7, c: '#7d9fd6' },
  { n: 'Proxima Centauri', p: polar(4.0113e16, 2.9, 0.7), R: 0, c: '#ffb3a7', star: 1, sub: 'nearest star \u00b7 4.24 ly' },
  { n: 'Sirius', p: polar(8.136e16, 5.6, -0.28), R: 0, c: '#dbe9ff', star: 1, sub: 'brightest star \u00b7 8.6 ly' },
  { n: 'Galactic centre', p: polar(2.46e20, 1.1, 0.35), R: 0, c: '#ffe9b8', star: 1, sub: 'Sgr A* \u00b7 26,000 ly' }
];
function polar(d, a, inc) {
  inc = inc || 0;
  return [d * Math.cos(a) * Math.cos(inc), d * Math.sin(a) * Math.cos(inc), d * Math.sin(inc)];
}
function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }

/* star field as directions (at infinity) */
var STARS = (function () {
  var out = [], s = 1234567;
  function rnd() { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }
  for (var i = 0; i < 1300; i++) {
    var u = rnd() * 2 - 1, th = rnd() * 6.2832, r = Math.sqrt(1 - u * u);
    out.push({ d: [r * Math.cos(th), r * Math.sin(th), u], a: 0.18 + rnd() * 0.7, z: rnd() });
  }
  var N = [0.32, 0.62, 0.72], len = Math.hypot(N[0], N[1], N[2]);
  N = [N[0] / len, N[1] / len, N[2] / len];
  var A = [1, 0, 0];
  var B = [N[1] * A[2] - N[2] * A[1], N[2] * A[0] - N[0] * A[2], N[0] * A[1] - N[1] * A[0]];
  var bl = Math.hypot(B[0], B[1], B[2]); B = [B[0] / bl, B[1] / bl, B[2] / bl];
  A = [B[1] * N[2] - B[2] * N[1], B[2] * N[0] - B[0] * N[2], B[0] * N[1] - B[1] * N[0]];
  for (var j = 0; j < 2600; j++) {
    var t = rnd() * 6.2832, w = (rnd() + rnd() + rnd() - 1.5) * 0.16;
    var v = [0, 0, 0];
    for (var k = 0; k < 3; k++) v[k] = A[k] * Math.cos(t) + B[k] * Math.sin(t) + N[k] * w;
    var vl = Math.hypot(v[0], v[1], v[2]);
    out.push({ d: [v[0] / vl, v[1] / vl, v[2] / vl], a: 0.08 + rnd() * 0.4, z: rnd(), mw: 1 });
  }
  return out;
})();

/* -------------------------------------------------------------- rendering */
function projBasis() {
  var cp = Math.cos(state.pitch), sp = Math.sin(state.pitch);
  var dirCam = [cp * Math.cos(state.yaw), cp * Math.sin(state.yaw), sp];
  var cam = [EARTH[0] + dirCam[0] * state.alt, EARTH[1] + dirCam[1] * state.alt, EARTH[2] + dirCam[2] * state.alt];
  var f = [-dirCam[0], -dirCam[1], -dirCam[2]];
  var up0 = [0, 0, 1];
  var r = [f[1] * up0[2] - f[2] * up0[1], f[2] * up0[0] - f[0] * up0[2], f[0] * up0[1] - f[1] * up0[0]];
  var rl = Math.hypot(r[0], r[1], r[2]) || 1; r = [r[0] / rl, r[1] / rl, r[2] / rl];
  var u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  return { cam: cam, f: f, r: r, u: u };
}
function project(B, p, fpx, cx, cy) {
  var vx = p[0] - B.cam[0], vy = p[1] - B.cam[1], vz = p[2] - B.cam[2];
  var z = vx * B.f[0] + vy * B.f[1] + vz * B.f[2];
  if (z <= 1) return null;
  var x = vx * B.r[0] + vy * B.r[1] + vz * B.r[2];
  var y = vx * B.u[0] + vy * B.u[1] + vz * B.u[2];
  return { x: cx + (x / z) * fpx, y: cy - (y / z) * fpx, z: z };
}

function drawCosmos() {
  var W = window.innerWidth, H = window.innerHeight;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);

  var bg = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.8);
  bg.addColorStop(0, '#070b12'); bg.addColorStop(1, '#03050a');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  var fpx = (W / 2) / Math.tan(FOV_X / 2);
  var cx = W / 2 + state.offX, cy = H / 2 + state.offY;
  var B = projBasis();

  /* stars */
  for (var i = 0; i < STARS.length; i++) {
    var st = STARS[i];
    var dz = st.d[0] * B.f[0] + st.d[1] * B.f[1] + st.d[2] * B.f[2];
    if (dz <= 0.08) continue;
    var dx = st.d[0] * B.r[0] + st.d[1] * B.r[1] + st.d[2] * B.r[2];
    var dy = st.d[0] * B.u[0] + st.d[1] * B.u[1] + st.d[2] * B.u[2];
    var sx = cx + (dx / dz) * fpx, sy = cy - (dy / dz) * fpx;
    if (sx < -20 || sy < -20 || sx > W + 20 || sy > H + 20) continue;
    ctx.globalAlpha = st.a;
    ctx.fillStyle = st.mw ? '#cfd8ff' : '#ffffff';
    var rr = st.mw ? 0.55 + st.z * 0.6 : 0.4 + st.z * 0.9;
    ctx.beginPath(); ctx.arc(sx, sy, rr, 0, 6.2832); ctx.fill();
  }
  ctx.globalAlpha = 1;

  /* bodies, far to near */
  var list = [];
  for (var j = 0; j < BODIES.length; j++) {
    var o = BODIES[j];
    var pr = project(B, o.p, fpx, cx, cy);
    if (!pr) continue;
    pr.o = o;
    pr.rpx = o.R > 0 ? (o.R / pr.z) * fpx : 0;
    list.push(pr);
  }
  list.sort(function (a, b) { return b.z - a.z; });

  for (var k = 0; k < list.length; k++) {
    var it = list[k], o2 = it.o;
    var rad = Math.max(it.rpx, o2.star ? 1.4 : 1.1);
    if (o2.glow) {
      var gl = ctx.createRadialGradient(it.x, it.y, 0, it.x, it.y, Math.max(rad * 6, 26));
      gl.addColorStop(0, 'rgba(255,214,140,' + (0.5 * o2.glow) + ')');
      gl.addColorStop(0.35, 'rgba(255,190,110,' + (0.14 * o2.glow) + ')');
      gl.addColorStop(1, 'rgba(255,170,90,0)');
      ctx.fillStyle = gl;
      ctx.beginPath(); ctx.arc(it.x, it.y, Math.max(rad * 6, 26), 0, 6.2832); ctx.fill();
    }
    if (o2.star) {
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(it.x, it.y, 4.5, 0, 6.2832); ctx.stroke();
    }
    ctx.fillStyle = o2.c;
    ctx.beginPath(); ctx.arc(it.x, it.y, rad, 0, 6.2832); ctx.fill();

    /* label */
    var showLabel = it.rpx < 90 && it.x > -40 && it.x < W + 40 && it.y > -20 && it.y < H + 20;
    if (showLabel) {
      ctx.font = '500 12px -apple-system, system-ui, sans-serif';
      ctx.fillStyle = 'rgba(233,238,246,.94)';
      ctx.textAlign = 'left';
      ctx.fillText(o2.n, it.x + Math.max(rad, 6) + 8, it.y + 4);
      if (o2.sub && it.rpx < 3) {
        ctx.font = '400 10px -apple-system, system-ui, sans-serif';
        ctx.fillStyle = 'rgba(147,160,180,.9)';
        ctx.fillText(o2.sub, it.x + Math.max(rad, 6) + 8, it.y + 17);
      }
    }
  }

  /* Earth's orbit ring, only when it is big enough to read */
  if (state.alt > 6e11 && state.alt < 4e13) {
    ctx.strokeStyle = 'rgba(140,175,220,.16)'; ctx.lineWidth = 1;
    ctx.beginPath();
    var started = false;
    for (var a = 0; a < 360; a += 4) {
      var pp = project(B, polar(AU, a * Math.PI / 180), fpx, cx, cy);
      if (!pp) { started = false; continue; }
      if (!started) { ctx.moveTo(pp.x, pp.y); started = true; } else ctx.lineTo(pp.x, pp.y);
    }
    ctx.stroke();
  }
  ctx.textAlign = 'left';
}

/* ---------------------------------------------------------- cosmos control */
var drag = null, pinch = null;
function altClamp(a) { return Math.max(1.05 * COSMOS_AT, Math.min(a, 8e21)); }
function zoomBy(factor) {
  if (state.mode !== 'cosmos') return;
  state.alt = altClamp(state.alt * factor);
  state.offX *= 0.6; state.offY *= 0.6;
  if (state.alt <= 1.06 * COSMOS_AT) exitCosmos();
  render();
}
cv.addEventListener('wheel', function (e) {
  if (state.mode !== 'cosmos') return;
  e.preventDefault();
  zoomBy(Math.exp(e.deltaY * 0.0013));
}, { passive: false });
cv.addEventListener('pointerdown', function (e) {
  if (state.mode !== 'cosmos') return;
  cv.setPointerCapture(e.pointerId);
  drag = { x: e.clientX, y: e.clientY };
});
cv.addEventListener('pointermove', function (e) {
  if (!drag || state.mode !== 'cosmos') return;
  var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.x = e.clientX; drag.y = e.clientY;
  state.yaw -= dx * 0.005;
  state.pitch = Math.max(-1.45, Math.min(1.45, state.pitch + dy * 0.004));
  render();
});
cv.addEventListener('pointerup', function () { drag = null; });
cv.addEventListener('pointercancel', function () { drag = null; });
cv.addEventListener('touchmove', function (e) {
  if (state.mode !== 'cosmos' || e.touches.length !== 2) return;
  e.preventDefault();
  var d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  if (pinch) zoomBy(pinch / d);
  pinch = d;
}, { passive: false });
cv.addEventListener('touchend', function () { pinch = null; });

/* ------------------------------------------------------------ mode switch */
function enterCosmos(dist) {
  if (state.mode === 'cosmos') return;
  state.mode = 'cosmos';
  state.alt = altClamp(dist);
  state.yaw = 3.35; state.pitch = 0.24;
  state.anim = null;

  /* match the Cesium frame so the handover is invisible */
  var W = window.innerWidth, H = window.innerHeight;
  var p = null;
  try {
    var f = Cesium.SceneTransforms.worldToWindowCoordinates || Cesium.SceneTransforms.wgs84ToWindowCoordinates;
    p = f(scene, Cesium.Cartesian3.ZERO);
  } catch (e) { p = null; }
  if (p && p.x > -W && p.x < 2 * W && p.y > -H && p.y < 2 * H) {
    state.offX = p.x - W / 2; state.offY = p.y - H / 2;
  } else { state.offX = 0; state.offY = 0; }

  viewer.useDefaultRenderLoop = false;
  $('globe').style.transition = 'opacity .55s ease';
  $('globe').style.opacity = '0';
  cv.classList.add('on');
  sizeCanvas();
  render();
}
function exitCosmos() {
  if (state.mode === 'earth') return;
  state.mode = 'earth';
  cv.classList.remove('on');
  $('globe').style.opacity = '1';
  var h = Math.min(state.alt, 3.2e7);
  viewer.camera.setView({
    destination: Cesium.Cartesian3.fromDegrees(EJ.lon, EJ.lat, h),
    orientation: { heading: 0, pitch: -Math.PI / 2, roll: 0 }
  });
  viewer.useDefaultRenderLoop = true;
  viewer.resize();
  render();
}

/* --------------------------------------------------------------- the panel */
function nearestPoi(lon, lat) {
  var best = null, bd = 1e9;
  for (var i = 0; i < POIS.length; i++) {
    var p = POIS[i];
    var dy = (p.lat - lat) * 111320, dx = (p.lon - lon) * 111320 * Math.cos(lat * Math.PI / 180);
    var d = Math.hypot(dx, dy);
    if (d < bd) { bd = d; best = p; }
  }
  return best ? { p: best, d: bd } : null;
}

function bandFor(h) {
  if (h < 700) return 'street';
  if (h < 3200) return 'area';
  if (h < 160000) return 'city';
  if (h < 2.6e6) return 'country';
  return 'planet';
}

function fmtDist(m) {
  if (m < 1000) return Math.round(m) + ' m above ground';
  if (m < 1e7) return Math.round(m / 1000).toLocaleString('en-IN') + ' km out';
  if (m < 1.5e10) return (m / 1e6).toFixed(1) + ' million km out';
  if (m < 1e14) return (m / AU).toFixed(2) + ' AU from the Sun';
  var ly = m / LY;
  if (ly < 1000) return ly.toFixed(ly < 10 ? 2 : 0) + ' light years out';
  return (ly / 1000).toFixed(1) + ' thousand light years out';
}

var lastPanelKey = '';
function render() {
  if (state.mode === 'cosmos') drawCosmos();

  var h, band, name, tag, facts, note;
  if (state.mode === 'cosmos') {
    h = state.alt;
    band = 'cosmos';
    name = h < 1e9 ? 'Earth and the Moon'
      : h < 2e12 ? 'The inner solar system'
      : h < 2e13 ? 'The solar system'
      : h < 1e15 ? 'Out past Neptune'
      : h < 1e18 ? 'The nearest stars'
      : 'The Milky Way';
    tag = 'designed scale model';
    facts = [];
    if (h < 1e9) {
      facts.push('The Moon is 384,400 km out, about 30 Earths away. It is the only other place people have stood.');
      facts.push('Everything you just flew through on Earth fits inside the blue dot at the centre.');
    } else if (h < 2e13) {
      facts.push('The Sun is 149.6 million km from Earth, and light takes 8 minutes 20 seconds to cross that gap.');
      facts.push('Earth is one pixel now. Its whole orbit around the Sun is 940 million km around.');
    } else if (h < 1e15) {
      facts.push('Neptune orbits at 4.5 billion km. Sunlight takes four hours to reach it.');
      facts.push('The solar system has no edge you can see from here, only the point where the Sun\u2019s gravity stops winning.');
    } else if (h < 1e18) {
      facts.push('Proxima Centauri is the nearest star at 4.24 light years. At Voyager 1\u2019s speed that is 73,000 years.');
      facts.push('Every star you see with your eye is inside this bubble, within a few hundred light years.');
    } else {
      facts.push('The Milky Way is about 100,000 light years across and holds a few hundred billion stars.');
      facts.push('The Sun sits 26,000 light years from the centre, on the Orion arm, going round once every 230 million years.');
    }
    note = '<b>Designed, not measured.</b> Distances and sizes are real, but the planets are pinned at fixed angles and the star field and Milky Way band are drawn, not from a star catalogue. Earth below 30,000 km is real map data.';
  } else {
    var c = viewer.camera.positionCartographic;
    h = Math.max(1, c.height);
    band = bandFor(h);
    var b = BANDS[band];
    name = b.name; tag = b.tag; facts = b.facts.slice(0, 3); note = '';
    if (band === 'street') {
      var np = nearestPoi(Cesium.Math.toDegrees(c.longitude), Cesium.Math.toDegrees(c.latitude));
      if (BUILD_STATS) {
        facts.push(BUILD_STATS.total.toLocaleString('en-IN') + ' building footprints are mapped here in OpenStreetMap, extruded to their real outline.');
        facts.push('Only ' + BUILD_STATS.tagged + ' of them carry a height in the map data. The rest are drawn at a default ' + BUILD_STATS.def + ' m, so the skyline is approximate.');
      } else {
        facts.push('Loading the building footprints\u2026');
      }
      if (np) facts.push('Closest mapped place: ' + np.p.name + ', ' + (np.d < 950 ? Math.round(np.d / 10) * 10 + ' m' : (np.d / 1000).toFixed(1) + ' km') + ' away.');
      note = '<b>Real.</b> Satellite imagery and footprints from OpenStreetMap contributors (ODbL). No terrain elevation is drawn, so the ground is flat.';
    } else if (band === 'planet') {
      note = '<b>Real.</b> Satellite imagery draped on a globe. Keep zooming out and the view becomes a designed scale model above 30,000 km.';
    } else {
      note = '<b>Real.</b> Satellite imagery from Esri and Maxar, place names from OpenStreetMap.';
    }
    facts = facts.slice(0, 4);
  }

  var key = name + '|' + Math.round(Math.log10(Math.max(h, 1)) * 20) + '|' + facts.join('~');
  if (key === lastPanelKey) { updateAlt(h, tag); return; }
  lastPanelKey = key;

  $('level').textContent = name;
  $('ptitle').style.display = 'none';
  var ul = $('pfacts'); ul.innerHTML = '';
  facts.forEach(function (f) {
    var li = document.createElement('li'); li.textContent = f; ul.appendChild(li);
  });
  $('pnote').innerHTML = note;
  updateAlt(h, tag);
  markLadder(h);
}
var lastAlt = '';
var lastTag = '';
function updateAlt(h, tag) {
  var t = fmtDist(h);
  if (tag && tag !== lastTag) { lastTag = tag; }
  var line = t + (lastTag ? '  \u00b7  ' + lastTag : '');
  if (line !== lastAlt) { lastAlt = line; $('alt').textContent = line; }
}

/* ----------------------------------------------------------------- ladder */
var LADDER = [
  { id: 'ejipura', label: 'Ejipura', alt: 560, earth: 1 },
  { id: 'blr', label: 'Bengaluru', alt: 26000, earth: 1 },
  { id: 'india', label: 'India', alt: 1.7e6, earth: 1 },
  { id: 'earth', label: 'Earth', alt: 1.6e7, earth: 1 },
  { id: 'moon', label: 'Moon', alt: 9e8 },
  { id: 'sun', label: 'Sun', alt: 3.2e11 },
  { id: 'solar', label: 'Solar system', alt: 1.1e13 },
  { id: 'stars', label: 'Nearby stars', alt: 1.4e17 },
  { id: 'milky', label: 'Milky Way', alt: 6e20 }
];
var ladderEl = $('ladder');
LADDER.forEach(function (L) {
  var b = document.createElement('button');
  b.innerHTML = '<span>' + L.label + '</span><span class="dot"></span>';
  b.onclick = function () { flyLevel(L); };
  L.el = b;
  ladderEl.appendChild(b);
});
function markLadder(h) {
  var best = 0, bd = 1e30;
  for (var i = 0; i < LADDER.length; i++) {
    var d = Math.abs(Math.log10(LADDER[i].alt) - Math.log10(h));
    if (d < bd) { bd = d; best = i; }
  }
  LADDER.forEach(function (L, i) { L.el.classList.toggle('active', i === best); });
}
function flyLevel(L) {
  if (L.earth) {
    if (state.mode === 'cosmos') exitCosmos();
    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(EJ.lon, EJ.lat, L.alt),
      orientation: { heading: 0, pitch: L.alt < 2000 ? Cesium.Math.toRadians(-38) : -Math.PI / 2, roll: 0 },
      duration: 2.4
    });
  } else {
    if (state.mode !== 'cosmos') enterCosmos(COSMOS_AT * 1.02);
    state.anim = { from: Math.log(state.alt), to: Math.log(L.alt), t: 0 };
    requestAnimationFrame(animStep);
  }
}
function animStep() {
  if (!state.anim) return;
  state.anim.t = Math.min(1, state.anim.t + 0.022);
  var e = 1 - Math.pow(1 - state.anim.t, 3);
  state.alt = Math.exp(state.anim.from + (state.anim.to - state.anim.from) * e);
  state.offX *= 0.9; state.offY *= 0.9;
  render();
  if (state.anim.t < 1) requestAnimationFrame(animStep);
  else state.anim = null;
}

/* ------------------------------------------------------------------ input */
$('home').onclick = function () {
  if (state.mode === 'cosmos') exitCosmos();
  goHome(true);
};
$('zin').onclick = function () {
  if (state.mode === 'cosmos') return zoomBy(0.55);
  viewer.camera.zoomIn(Math.max(80, viewer.camera.positionCartographic.height * 0.45));
};
$('zout').onclick = function () {
  if (state.mode === 'cosmos') return zoomBy(1.8);
  viewer.camera.zoomOut(Math.max(80, viewer.camera.positionCartographic.height * 0.7));
};

var pendingCosmos = false;
scene.postRender.addEventListener(function () {
  if (state.mode !== 'earth') return;
  var h = viewer.camera.positionCartographic.height;
  if (h > COSMOS_AT) {
    if (!pendingCosmos) {
      pendingCosmos = true;
      var d = Cesium.Cartesian3.magnitude(viewer.camera.position);
      setTimeout(function () { pendingCosmos = false; enterCosmos(d); }, 0);
    }
    return;
  }
  render();
});
setInterval(function () { if (state.mode === 'earth') render(); }, 400);

window.addEventListener('resize', function () {
  sizeCanvas();
  if (state.mode === 'cosmos') render();
});

/* ------------------------------------------------------------------- boot */
setTimeout(function () {
  $('boot').classList.add('gone');
  render();
}, 1400);

})();
