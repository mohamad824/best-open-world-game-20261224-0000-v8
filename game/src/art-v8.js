(function () {
  'use strict';
  if (typeof window === 'undefined') return;
  var HD = window.HD;
  if (!HD || HD.artV8) return;
  var SUN_DIR = new THREE.Vector3(0.35, 0.34, 0.87).normalize();
  var FOG_COLOR = new THREE.Color(0xe8906a);
  var COVER = { x: -630, z: -380 };
  var state = {
    scene: null, camera: null, renderer: null,
    sky: null, hemi: null, sun: null, rim: null, warm: null,
    glowTex: null, built: null, group: null, mode: null,
    river: null, windmillBlades: null, cape: null,
    smoke: [], lanterns: [], birds: [], clouds: [],
    motes: null, petals: null, dustBase: null, petalBase: null
  };
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rr(rng, a, b) { return a + (b - a) * rng(); }
  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function hash2(x, y) { var s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  function makeTexture(c, repeat) {
    var t = new THREE.CanvasTexture(c);
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
    t.needsUpdate = true;
    return t;
  }
  function srgb(t) {
    if (THREE.SRGBColorSpace !== undefined) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function glowTexture() {
    var c = makeCanvas(128, 128), g = c.getContext('2d');
    var grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.22, 'rgba(255,244,210,0.9)');
    grd.addColorStop(0.55, 'rgba(255,190,110,0.35)');
    grd.addColorStop(1, 'rgba(255,140,60,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    return srgb(makeTexture(c));
  }
  function smokeTexture() {
    var c = makeCanvas(64, 64), g = c.getContext('2d');
    var grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,0.9)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    return makeTexture(c);
  }
  function noiseTexture() {
    var rng = mulberry32(987654321), s = 256, c = makeCanvas(s, s), g = c.getContext('2d');
    g.fillStyle = '#808080'; g.fillRect(0, 0, s, s);
    for (var i = 0; i < 12000; i++) {
      var v = Math.floor(rng() * 255);
      g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.10)';
      g.fillRect(Math.floor(rng() * s), Math.floor(rng() * s), 2, 2);
    }
    var t = makeTexture(c, 12);
    return t;
  }
  function plasterTexture() {
    var c = makeCanvas(128, 128), g = c.getContext('2d');
    g.fillStyle = '#d8c6a4'; g.fillRect(0, 0, 128, 128);
    var rng = mulberry32(4242);
    for (var i = 0; i < 700; i++) {
      g.fillStyle = 'rgba(' + Math.floor(rr(rng, 150, 220)) + ',' + Math.floor(rr(rng, 130, 200)) + ',' + Math.floor(rr(rng, 95, 160)) + ',0.16)';
      g.fillRect(Math.floor(rng() * 128), Math.floor(rng() * 128), Math.floor(rr(rng, 3, 14)), Math.floor(rr(rng, 2, 9)));
    }
    g.strokeStyle = 'rgba(90,65,45,0.18)'; g.lineWidth = 1;
    for (var j = 0; j < 18; j++) { g.beginPath(); g.moveTo(Math.floor(rng() * 128), 0); g.lineTo(Math.floor(rng() * 128), 128); g.stroke(); }
    return makeTexture(c, 2);
  }
  function shingleTexture() {
    var c = makeCanvas(128, 128), g = c.getContext('2d');
    g.fillStyle = '#7b4a3a'; g.fillRect(0, 0, 128, 128);
    var rng = mulberry32(31337);
    for (var row = 0; row < 12; row++) {
      g.fillStyle = row % 2 ? 'rgba(120,70,52,0.55)' : 'rgba(60,35,30,0.45)';
      var y = row * 10;
      for (var x = -20; x < 148; x += 24) {
        g.fillRect(x + (row % 2 ? 12 : 0), y, 22, 9);
      }
    }
    for (var k = 0; k < 500; k++) {
      g.fillStyle = 'rgba(0,0,0,0.12)';
      g.fillRect(Math.floor(rng() * 128), Math.floor(rng() * 128), 2, 2);
    }
    return makeTexture(c, 2);
  }
  function stoneTexture() {
    var c = makeCanvas(128, 128), g = c.getContext('2d');
    g.fillStyle = '#8b8478'; g.fillRect(0, 0, 128, 128);
    var rng = mulberry32(5150);
    for (var row = 0; row < 8; row++) {
      g.fillStyle = row % 2 ? 'rgba(120,112,100,0.55)' : 'rgba(65,60,54,0.4)';
      var y = row * 16;
      for (var x = -20; x < 148; x += 32) {
        g.fillRect(x + (row % 2 ? 16 : 0), y, 30, 15);
      }
    }
    for (var k = 0; k < 400; k++) {
      g.fillStyle = 'rgba(255,255,255,0.08)';
      g.fillRect(Math.floor(rng() * 128), Math.floor(rng() * 128), 3, 2);
    }
    return makeTexture(c, 2);
  }
  function woodTexture() {
    var c = makeCanvas(128, 128), g = c.getContext('2d');
    g.fillStyle = '#6b4a33'; g.fillRect(0, 0, 128, 128);
    var rng = mulberry32(808);
    for (var i = 0; i < 900; i++) {
      g.fillStyle = 'rgba(' + Math.floor(rr(rng, 40, 120)) + ',' + Math.floor(rr(rng, 25, 85)) + ',' + Math.floor(rr(rng, 15, 60)) + ',0.25)';
      g.fillRect(Math.floor(rng() * 128), Math.floor(rng() * 128), Math.floor(rr(rng, 2, 12)), 1);
    }
    return makeTexture(c, 2);
  }
  function flowerTexture() {
    var c = makeCanvas(64, 64), g = c.getContext('2d');
    g.clearRect(0, 0, 64, 64);
    g.fillStyle = '#ffffff';
    for (var i = 0; i < 5; i++) {
      var a = i / 5 * Math.PI * 2;
      g.beginPath();
      g.ellipse(32 + Math.cos(a) * 11, 32 + Math.sin(a) * 11, 9, 7, a, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#ffd35a'; g.beginPath(); g.arc(32, 32, 8, 0, Math.PI * 2); g.fill();
    return makeTexture(c);
  }
  function groundH(x, z) {
    try {
      if (HD.terrain && typeof HD.terrain.getHeight === 'function') {
        var y = HD.terrain.getHeight(x, z);
        if (typeof y === 'number' && isFinite(y)) return y + 0.32;
      }
      return 0.32;
    } catch (e) {}
    return 0.32;
  }
  function heroObj() {
    return (HD.hero && HD.hero.object) || null;
  }
  function horseObj() {
    return (HD.horse && HD.horse.object) || null;
  }
  function heroRig() {
    return (HD.hero && HD.hero.rig) || null;
  }
  function disposeGroup(g) {
    if (!g) return;
    g.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        var mats = Array.isArray(o.material) ? o.material : [o.material];
        for (var i = 0; i < mats.length; i++) {
          if (mats[i] && mats[i].map) mats[i].map.dispose();
          mats[i].dispose();
        }
      }
    });
    g.removeFromParent();
  }
  function addGlow(parent, x, y, z, scale, color, tex) {
    var mat = new THREE.SpriteMaterial({
      map: tex || state.glowTex, color: color, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    var s = new THREE.Sprite(mat);
    s.position.set(x, y, z);
    s.scale.setScalar(scale);
    parent.add(s);
    return s;
  }
  function addLantern(parent, x, y, z, phase, tex) {
    var head = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.42, 0.34),
      new THREE.MeshStandardMaterial({ color: 0x3a2a1c, emissive: 0xffb45e, emissiveIntensity: 2.2, roughness: 0.5 })
    );
    head.position.set(x, y, z);
    parent.add(head);
    var sprite = addGlow(parent, x, y + 0.1, z, 1.9, 0xffc47a, tex);
    state.lanterns.push({ mat: head.material, sprite: sprite, phase: phase || 0, base: 1.9 });
    return head;
  }
  function addSmokeSource(parent, x, y, z) {
    var mat = new THREE.SpriteMaterial({
      map: state.smokeTex, color: 0xd8d2cc, transparent: true,
      opacity: 0.0, depthWrite: false
    });
    var s = new THREE.Sprite(mat);
    s.position.set(x, y, z);
    s.scale.set(1.6, 1.6, 1.6);
    parent.add(s);
    state.smoke.push({ sprite: s, base: new THREE.Vector3(x, y, z), life: Math.random() * 0 });
  }
  function makeCloud(rng, x, y, z, s) {
    var g = new THREE.Group();
    var mat = new THREE.MeshBasicMaterial({ color: 0xffc4a8, transparent: true, opacity: 0.88, fog: false });
    var mat2 = new THREE.MeshBasicMaterial({ color: 0xff9a7a, transparent: true, opacity: 0.88, fog: false });
    var n = 5;
    for (var i = 0; i < n; i++) {
      var geo = new THREE.IcosahedronGeometry(rr(rng, 0.6, 1.6) * s, 1);
      var m = new THREE.Mesh(geo, i % 3 === 0 ? mat2 : mat);
      m.position.set(rr(rng, -3, 3) * s, rr(rng, -1.2, 1.2) * s, rr(rng, -2, 2) * s);
      m.scale.y = rr(rng, 0.45, 0.8);
      g.add(m);
    }
    g.position.set(x, y, z);
    state.clouds.push(g);
    return g;
  }
  function makeBird(rng, x, y, z) {
    var g = new THREE.Group();
    var bodyMat = new THREE.MeshStandardMaterial({ color: 0x2a2430, roughness: 0.9, side: THREE.DoubleSide });
    var wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.02, 0, 0, -1.4, 0.15, 0, -1.1, -0.45, 0], 3));
    wingGeo.setIndex([0, 1, 2]);
    wingGeo.computeVertexNormals();
    var wingL = new THREE.Mesh(wingGeo, bodyMat);
    wingL.position.x = -0.1;
    var wingR = new THREE.Mesh(wingGeo, bodyMat);
    wingR.position.x = 0.1;
    wingR.scale.x = -1;
    g.add(wingL, wingR);
    g.position.set(x, y, z);
    state.birds.push({ group: g, wingL: wingL, wingR: wingR, phase: rng() * 10, speed: rr(rng, 5, 9), center: new THREE.Vector3(x, y, z), radius: rr(rng, 18, 45), height: y });
    return g;
  }
  function buildSky() {
    var geo = new THREE.SphereGeometry(380, 64, 40);
    var mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        sunDir: { value: SUN_DIR },
        topColor: { value: new THREE.Color(0x2a1a5e) },
        midColor: { value: new THREE.Color(0xb84a7a) },
        horizonColor: { value: new THREE.Color(0xffa050) },
        sunColor: { value: new THREE.Color(0xffe0b0) }
      },
      vertexShader: [
        'varying vec3 vDir;',
        'void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 sunDir;',
        'uniform vec3 topColor;',
        'uniform vec3 midColor;',
        'uniform vec3 horizonColor;',
        'uniform vec3 sunColor;',
        'varying vec3 vDir;',
        'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
        'void main(){',
        '  vec3 d = normalize(vDir);',
        '  float h = clamp(d.y, 0.0, 1.0);',
        '  vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.18, h));',
        '  col = mix(col, topColor, smoothstep(0.12, 0.55, h));',
        '  float band = smoothstep(0.02, 0.22, 1.0 - abs(d.y - 0.03)) * 0.5;',
        '  col = mix(col, vec3(1.0, 0.48, 0.54), band * 0.35);',
        '  float sd = max(dot(d, sunDir), 0.0);',
        '  float disc = smoothstep(0.9994, 0.99975, sd);',
        '  float halo = pow(sd, 350.0) * 0.5 + pow(sd, 60.0) * 0.18 + pow(sd, 8.0) * 0.05;',
        '  col += sunColor * (disc * 2.4 + halo);',
        '  float stars = step(0.9993, hash(d.xz * 410.0 + d.y * 17.0)) * smoothstep(0.08, 0.6, h);',
        '  col += vec3(0.85, 0.9, 1.0) * stars * 0.7;',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'artV8Sky';
    mesh.frustumCulled = false;
    mesh.renderOrder = -1000;
    return mesh;
  }
  function buildGround(parent, cx, cz, radius, rng, sculpt) {
    var rings = 40, segs = 64;
    var pos = [], col = [], uv = [], idx = [];
    var cEmerald = new THREE.Color(0x1e6b3a);
    var cTeal = new THREE.Color(0x14524a);
    var cGold = new THREE.Color(0xc9a24a);
    var cDark = new THREE.Color(0x8a6238);
    var tmp = new THREE.Color();
    for (var r = 0; r <= rings; r++) {
      var rad = radius * r / rings;
      for (var s = 0; s <= segs; s++) {
        var a = (s / segs) * Math.PI * 2;
        var x = cx + Math.cos(a) * rad;
        var z = cz + Math.sin(a) * rad;
        var y = groundH(x, z);
        if (sculpt) {
          var edge = smooth(0.85, 1.0, rad / radius);
          y += edge * (1.5 + 2.2 * Math.sin(x * 0.045 + 1.2) * Math.cos(z * 0.052 - 0.4));
        }
        pos.push(x, y, z);
        var n = 0.5 + 0.5 * Math.sin(x * 0.09 + 2.0) * Math.cos(z * 0.077 - 1.1);
        var n2 = 0.5 + 0.5 * Math.sin(x * 0.021 - 0.7) * Math.cos(z * 0.027 + 1.9);
        tmp.copy(cEmerald).lerp(cTeal, n2 * 0.6).lerp(cGold, Math.pow(n, 2.0) * 0.35);
        if (rad > radius * 0.82) tmp.lerp(cDark, 0.25);
        col.push(tmp.r, tmp.g, tmp.b);
        uv.push(rad / 12, (s / segs) * Math.PI * 2 / 12);
      }
    }
    for (r = 0; r < rings; r++) {
      for (s = 0; s < segs; s++) {
        var a = r * (segs + 1) + s;
        var b = a + segs + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    var mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: noiseTexture(), roughness: 1, metalness: 0 });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.name = 'artV8Ground';
    parent.add(mesh);
    return mesh;
  }
  function buildPath(parent, cx, cz) {
    var curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx - 55, 0, cz - 70),
      new THREE.Vector3(cx - 30, 0, cz - 30),
      new THREE.Vector3(cx - 10, 0, cz - 5),
      new THREE.Vector3(cx + 18, 0, cz + 18),
      new THREE.Vector3(cx + 52, 0, cz + 48),
      new THREE.Vector3(cx + 82, 0, cz + 78)
    ], false, 'catmullrom', 0.4);
    var N = 48, w = 5.0, pos = [], col = [], idx = [];
    var cDirt = new THREE.Color(0x8a6a45), cAmber = new THREE.Color(0xb98a55);
    for (var i = 0; i <= N; i++) {
      var t = i / N;
      var p = curve.getPoint(t);
      var tan = curve.getTangent(t);
      var side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      for (var s = -1; s <= 1; s += 2) {
        var xx = p.x + side.x * w * s;
        var zz = p.z + side.z * w * s;
        pos.push(xx, groundH(xx, zz) + 0.14, zz);
        var c = cDirt.clone().lerp(cAmber, 0.5 + 0.5 * Math.sin(t * 20));
        col.push(c.r, c.g, c.b);
      }
      if (i > 0) {
        var a = (i - 1) * 2;
        idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1);
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    var mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.name = 'artV8Path';
    parent.add(mesh);
    return mesh;
  }
  function buildRiver(parent, cx, cz) {
    var curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx - 100, 0, cz + 18),
      new THREE.Vector3(cx - 45, 0, cz + 34),
      new THREE.Vector3(cx + 5, 0, cz + 30),
      new THREE.Vector3(cx + 55, 0, cz + 16),
      new THREE.Vector3(cx + 105, 0, cz - 2)
    ], false, 'catmullrom', 0.4);
    var N = 70, w = 13, pos = [], uv = [], idx = [];
    for (var i = 0; i <= N; i++) {
      var t = i / N;
      var p = curve.getPoint(t);
      var tan = curve.getTangent(t);
      var side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      for (var s = 0; s <= 12; s++) {
        var u = s / 12;
        var xx = p.x + side.x * w * (u - 0.5);
        var zz = p.z + side.z * w * (u - 0.5);
        pos.push(xx, groundH(xx, zz) + 0.18, zz);
        uv.push(u, t);
      }
      if (i > 0) {
        var a = (i - 1) * 13;
        for (var s2 = 0; s2 < 12; s2++) {
          var b = a + s2;
          idx.push(b, b + 13, b + 1, b + 1, b + 13, b + 14);
        }
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    var mat = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, sunDir: { value: SUN_DIR } },
      vertexShader: [
        'varying vec2 vUv;',
        'varying vec3 vWorld;',
        'void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }'
      ].join('\n'),
      fragmentShader: [
        'uniform float time;',
        'uniform vec3 sunDir;',
        'varying vec2 vUv;',
        'varying vec3 vWorld;',
        'void main(){',
        '  vec2 q = vUv;',
        '  float edge = smoothstep(0.0, 0.12, q.x) * smoothstep(1.0, 0.88, q.x);',
        '  float wave = sin(q.y * 90.0 - time * 2.2 + q.x * 18.0) * 0.5 + 0.5;',
        '  float spark = pow(max(0.0, sin(q.y * 140.0 - time * 3.4 + q.x * 31.0)), 28.0);',
        '  vec3 col = mix(vec3(0.02, 0.35, 0.38), vec3(0.25, 0.95, 0.95), q.x);',
        '  col += vec3(0.15, 0.6, 0.65) * wave * 0.35;',
        '  col += vec3(0.9, 1.0, 1.0) * spark * 0.8;',
        '  col += vec3(1.0) * edge * 0.55;',
        '  vec3 V = normalize(cameraPosition - vWorld);',
        '  float spec = pow(max(0.0, dot(V, normalize(sunDir))), 40.0);',
        '  col += vec3(1.0, 0.85, 0.6) * spec * 0.6;',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n'),
      side: THREE.DoubleSide
    });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'artV8River';
    parent.add(mesh);
    state.river = mesh;
    return mesh;
  }
  function buildBridge(parent, cx, cz) {
    var g = new THREE.Group();
    g.name = 'artV8Bridge';
    var stoneMat = new THREE.MeshStandardMaterial({ color: 0x8b8478, roughness: 0.95, map: stoneTexture() });
    var darkMat = new THREE.MeshStandardMaterial({ color: 0x3b3530, roughness: 0.9, map: woodTexture() });
    var plankA = new THREE.MeshStandardMaterial({ color: 0x9a6a4a, roughness: 0.9, map: woodTexture() });
    var plankB = new THREE.MeshStandardMaterial({ color: 0x7a5238, roughness: 0.9, map: woodTexture() });
    var z = cz + 30;
    var bx = cx + 26;
    g.position.set(bx, 0, z);
    g.rotation.y = 0.9;
    for (var i = 0; i <= 12; i++) {
      var t = i / 12;
      var zz = z - 14 + 28 * t;
      var y = groundH(bx, zz) + 1.0 + Math.sin(Math.PI * t) * 6.5;
      var box = new THREE.Mesh(new THREE.BoxGeometry(7, 1.2, 3.0), [stoneMat, stoneMat, i % 2 === 0 ? plankA : plankB, stoneMat, stoneMat, stoneMat]);
      box.position.set(0, y, zz - z);
      box.rotation.y = 0;
      g.add(box);
    }
    for (var side = -1; side <= 1; side += 2) {
      for (var i2 = 0; i2 <= 10; i2++) {
        var t2 = i2 / 10;
        var zz2 = z - 15 + 30 * t2;
        var y2 = groundH(bx, zz2) + 1.0 + Math.sin(Math.PI * t2) * 6.5 + 1.1;
        var rail = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 3.1), darkMat);
        rail.position.set(side * 3.55, y2, zz2 - z);
        g.add(rail);
        if (i2 % 3 === 0) {
          var post = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.6, 0.7), stoneMat);
          post.position.set(side * 3.55, y2 - 0.4, zz2 - z);
          g.add(post);
        }
      }
    }
    addLantern(g, -6.5, groundH(bx, z - 15) + 5.0, -15, 0.4);
    addLantern(g, 6.5, groundH(bx, z + 15) + 5.0, 15, 1.7);
    addLantern(g, 0, groundH(bx, z) + 9.0, 0, 2.6);
    parent.add(g);
    return g;
  }
  function makeRoof(width, depth, height) {
    var w = width / 2, d = depth / 2;
    var verts = [
      -w, 0, -d, w, 0, -d, 0, height, -d,
      -w, 0, d, w, 0, d, 0, height, d
    ];
    var idx = [0, 1, 2, 3, 5, 4, 0, 3, 5, 2, 0, 5, 1, 2, 5, 1, 5, 4, 0, 1, 4, 0, 4, 3];
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }
  function makeHouse(parent, x, z, scale, roofColor, rng) {
    var g = new THREE.Group();
    g.position.set(x, groundH(x, z), z);
    g.scale.setScalar(scale);
    var wallMat = new THREE.MeshStandardMaterial({ map: plasterTexture(), color: 0xffffff, roughness: 0.95 });
    var woodMat = new THREE.MeshStandardMaterial({ color: 0x4a3428, roughness: 0.9, map: woodTexture() });
    var roofMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.85, map: shingleTexture(), side: THREE.DoubleSide });
    var body = new THREE.Mesh(new THREE.BoxGeometry(6, 3.2, 5), wallMat);
    body.position.y = 1.6;
    g.add(body);
    var beamMat = new THREE.MeshStandardMaterial({ color: 0x3b2a20, roughness: 0.9 });
    var beam1 = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.35, 0.35), beamMat);
    beam1.position.set(0, 3.1, 0);
    g.add(beam1);
    var beam2 = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.0, 5.2), beamMat);
    beam2.position.set(0, 1.5, 0);
    g.add(beam2);
    for (var i = 0; i < 4; i++) {
      var bx = i % 2 === 0 ? -2.9 : 2.9;
      var bz = i < 2 ? -2.4 : 2.4;
      var post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.1, 0.35), beamMat);
      post.position.set(bx, 1.55, bz);
      g.add(post);
    }
    var roof = new THREE.Mesh(makeRoof(7.4, 6.6, 3.4), roofMat);
    roof.position.y = 3.3;
    g.add(roof);
    var winMat = new THREE.MeshStandardMaterial({ color: 0x2a1a12, emissive: 0xffb45e, emissiveIntensity: 2.6, roughness: 0.4 });
    var winFrame = new THREE.MeshStandardMaterial({ color: 0x2a1d16, roughness: 0.8 });
    function windowAt(wx, wy, wz, ry) {
      var w = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.6, 0.18), winMat);
      w.position.set(wx, wy, wz);
      w.rotation.y = ry;
      g.add(w);
      var f = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.9, 0.12), winFrame);
      f.position.set(wx, wy, wz - 0.12);
      f.rotation.y = ry;
      g.add(f);
      addGlow(g, wx, wy, wz + 0.5, 2.2, 0xffc47a, state.glowTex);
    }
    windowAt(-1.8, 2.3, 2.55, 0);
    windowAt(1.8, 2.3, 2.55, 0);
    var door = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.5, 0.25), woodMat);
    door.position.set(0, 1.25, 2.58);
    g.add(door);
    var doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.8, 0.15), beamMat);
    doorFrame.position.set(0, 1.4, 2.48);
    g.add(doorFrame);
    var chim = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3.0, 1.2), new THREE.MeshStandardMaterial({ color: 0x7d7468, roughness: 1, map: stoneTexture() }));
    chim.position.set(1.9, 5.1, -1.4);
    g.add(chim);
    addSmokeSource(g, 1.9, 6.7, -1.4);
    var fenceMat = new THREE.MeshStandardMaterial({ color: 0x8a7358, roughness: 1, map: woodTexture() });
    for (var f = 0; f < 6; f++) {
      var fx = -3.5 + f * 1.4;
      var postF = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.4, 0.18), fenceMat);
      postF.position.set(fx, 0.7, 3.4);
      g.add(postF);
      var railF = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 0.16), fenceMat);
      railF.position.set(fx - 0.7, 1.2, 3.4);
      g.add(railF);
    }
    var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.1, 8), new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 1, map: woodTexture() }));
    barrel.position.set(-3.0, 0.55, 2.8);
    g.add(barrel);
    var crate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), new THREE.MeshStandardMaterial({ color: 0x9a7a55, roughness: 1, map: woodTexture() }));
    crate.position.set(3.1, 0.55, 2.9);
    g.add(crate);
    var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.4, 6), fenceMat);
    pole.position.set(-2.6, 1.7, 3.0);
    g.add(pole);
    var pole2 = pole.clone();
    pole2.position.x = 2.6;
    g.add(pole2);
    var line = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 5.2, 4), new THREE.MeshBasicMaterial({ color: 0xd8d0c0 }));
    line.rotation.x = Math.PI / 2;
    line.position.set(0, 3.2, 3.0);
    g.add(line);
    var clothMat = new THREE.MeshStandardMaterial({ color: pick(rng, [0xd95a5a, 0x5a9ad9, 0xe0c05a, 0x9a6ad9]), roughness: 1, side: THREE.DoubleSide });
    for (var c = 0; c < 4; c++) {
      var cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.1), clothMat);
      cloth.position.set(-1.6 + c * 1.05, 2.9 - (c % 2) * 0.35, 3.02);
      cloth.rotation.z = 0.12;
      g.add(cloth);
    }
    addLantern(g, 3.8, 2.6, 2.8, 1.2 + rng(), state.glowTex);
    parent.add(g);
    return g;
  }
  function buildWindmill(parent, x, z, rng) {
    var g = new THREE.Group();
    g.position.set(x, groundH(x, z), z);
    var stoneMat = new THREE.MeshStandardMaterial({ color: 0x8b8478, roughness: 1, map: stoneTexture() });
    var woodMat = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 0.9, map: woodTexture() });
    var tower = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 3.4, 17, 10), stoneMat);
    tower.position.y = 8.5;
    g.add(tower);
    var cap = new THREE.Mesh(new THREE.ConeGeometry(2.8, 3.4, 10), new THREE.MeshStandardMaterial({ color: 0x6b5a4a, roughness: 1, map: shingleTexture() }));
    cap.position.y = 17.8;
    g.add(cap);
    var win = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.2), new THREE.MeshStandardMaterial({ color: 0x2a1a12, emissive: 0xffb45e, emissiveIntensity: 2.4 }));
    win.position.set(0, 10.5, 3.45);
    g.add(win);
    addGlow(g, 0, 10.5, 4.0, 3.0, 0xffc47a, state.glowTex);
    var blades = new THREE.Group();
    blades.position.y = 18.0;
    for (var b = 0; b < 4; b++) {
      var angle = b / 4 * Math.PI * 2;
      var blade = new THREE.Group();
      blade.rotation.z = angle;
      for (var s = 0; s < 3; s++) {
        var lattice = new THREE.Mesh(new THREE.BoxGeometry(0.25, 6.5, 0.18), woodMat);
        lattice.position.set(0, 3.2 + s * 1.5, 0);
        blade.add(lattice);
      }
      var spar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 7.0, 0.18), new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.9 }));
      spar.position.y = 3.5;
      blade.add(spar);
      blades.add(blade);
    }
    var hub = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 1.4, 8), woodMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.y = 0;
    blades.add(hub);
    g.add(blades);
    state.windmillBlades = blades;
    var bell = new THREE.Group();
    bell.position.y = 15.6;
    for (var a = 0; a < 8; a++) {
      var arch = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.35, 6, 12, Math.PI), woodMat);
      arch.position.y = Math.sin((a / 7) * Math.PI) * 1.2;
      arch.rotation.y = a / 7 * Math.PI * 2;
      bell.add(arch);
    }
    g.add(bell);
    addLantern(g, 4.6, 9.0, 0, 3.1, state.glowTex);
    parent.add(g);
    return g;
  }
  function makeBroadleaf(rng) {
    var g = new THREE.Group();
    var trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 1, map: woodTexture() });
    var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.46, 3.4, 7), trunkMat);
    trunk.position.y = 1.7;
    g.add(trunk);
    for (var b = 0; b < 4; b++) {
      var branch = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, 2.2, 5), trunkMat);
      branch.position.set(rr(rng, -0.8, 0.8), rr(rng, 2.2, 3.4), rr(rng, -0.8, 0.8));
      branch.rotation.z = rr(rng, -0.9, 0.9);
      branch.rotation.x = rr(rng, -0.6, 0.6);
      g.add(branch);
    }
    var colors = [0x1e7a4a, 0x147a6a, 0xd97a2e, 0x2e9a5a, 0x1e7a4a, 0x2e9a5a];
    for (var i = 0; i < 5; i++) {
      var geo = new THREE.IcosahedronGeometry(rr(rng, 1.2, 2.2), 1);
      var p = geo.attributes.position;
      for (var v = 0; v < p.count; v++) {
        var s = rr(rng, 0.78, 1.18);
        p.setXYZ(v, p.getX(v) * s, p.getY(v) * s * 0.85, p.getZ(v) * s);
      }
      geo.computeVertexNormals();
      var blob = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: pick(rng, colors), roughness: 1, flatShading: true }));
      blob.position.set(rr(rng, -1.9, 1.9), rr(rng, 2.9, 4.8), rr(rng, -1.9, 1.9));
      g.add(blob);
    }
    return g;
  }
  function makePine(rng) {
    var g = new THREE.Group();
    var trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 1 });
    var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 4.5, 6), trunkMat);
    trunk.position.y = 2.2;
    g.add(trunk);
    var colors = [0x14524a, 0x1e6b4a, 0x14524a];
    for (var i = 0; i < 4; i++) {
      var h = rr(rng, 2.6, 4.6);
      var r = rr(rng, 1.9, 3.1) * (1 - i * 0.17);
      var cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), new THREE.MeshStandardMaterial({ color: pick(rng, colors), roughness: 1, flatShading: true }));
      cone.position.y = 1.8 + i * h * 0.72 + h / 2;
      g.add(cone);
    }
    return g;
  }
  function buildTrees(parent, cx, cz, rng, count, minD, maxD, camX, camZ) {
    var cam = (camX !== undefined && camZ !== undefined) ? { x: camX, z: camZ } : (state.camera ? state.camera.position : null);
    for (var i = 0; i < count; i++) {
      var a = rng() * Math.PI * 2;
      var d = rr(rng, minD, maxD);
      var x = cx + Math.cos(a) * d;
      var z = cz + Math.sin(a) * d;
      if (Math.sqrt((x - cx) * (x - cx) + (z - cz) * (z - cz)) < 18) continue;
      if (cam) {
        var rx = x - cam.x, rz = z - cam.z;
        if (rx * rx + rz * rz < 36) continue;
        if (rz >= 0 && rz <= 30 && Math.abs(rx - rz * 0.35) < 7) continue;
      }
      if (z >= 0 && z <= 30 && Math.abs(x - z * 0.35) < 7) continue;
      var t = rng() < 0.55 ? makeBroadleaf(rng) : makePine(rng);
      var s = rr(rng, 0.75, 1.65);
      t.scale.setScalar(s);
      t.position.set(x, groundH(x, z), z);
      t.rotation.y = rng() * Math.PI * 2;
      parent.add(t);
    }
  }
  function buildGrassFlowersRocks(parent, cx, cz, rng, grassCount, flowerCount, rockCount) {
    var grassGeo = new THREE.ConeGeometry(0.075, 0.55, 3);
    var grassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
    var grass = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
    var dummy = new THREE.Object3D();
    var col = new THREE.Color();
    for (var i = 0; i < grassCount; i++) {
      var a = rng() * Math.PI * 2;
      var d = Math.sqrt(rng()) * 104;
      var x = cx + Math.cos(a) * d;
      var z = cz + Math.sin(a) * d;
      dummy.position.set(x, groundH(x, z), z);
      dummy.rotation.set(rr(rng, -0.2, 0.2), rng() * Math.PI * 2, rr(rng, -0.2, 0.2));
      dummy.scale.setScalar(rr(rng, 0.7, 1.8));
      dummy.updateMatrix();
      grass.setMatrixAt(i, dummy.matrix);
      col.setHex(pick(rng, [0x3f9a5a, 0x4fae62, 0xb9a24a, 0x2f7a5a, 0x8aa84a]));
      grass.setColorAt(i, col);
    }
    grass.instanceMatrix.needsUpdate = true;
    if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
    grass.name = 'artV8Grass';
    parent.add(grass);
    var flowerGeo = new THREE.ConeGeometry(0.17, 0.55, 5);
    var flowerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
    var flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
    for (var f = 0; f < flowerCount; f++) {
      var a2 = rng() * Math.PI * 2;
      var d2 = Math.sqrt(rng()) * (70 + rng() * 40);
      var x2 = cx + Math.cos(a2) * d2;
      var z2 = cz + Math.sin(a2) * d2;
      dummy.position.set(x2, groundH(x2, z2), z2);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.setScalar(rr(rng, 0.8, 1.8));
      dummy.updateMatrix();
      flowers.setMatrixAt(f, dummy.matrix);
      col.setHex(pick(rng, [0xe86a9a, 0xf2c94a, 0xf4f0e8, 0x9a6ad9, 0xe88a5a]));
      flowers.setColorAt(f, col);
    }
    flowers.instanceMatrix.needsUpdate = true;
    if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
    flowers.name = 'artV8Flowers';
    parent.add(flowers);
    var rockGeo = new THREE.DodecahedronGeometry(1, 0);
    var rockMat = new THREE.MeshStandardMaterial({ color: 0x6b6478, roughness: 1, flatShading: true });
    for (var r = 0; r < rockCount; r++) {
      var a3 = rng() * Math.PI * 2;
      var d3 = rr(rng, 10, 108);
      var x3 = cx + Math.cos(a3) * d3;
      var z3 = cz + Math.sin(a3) * d3;
      var rock = new THREE.Mesh(rockGeo, rockMat);
      rock.position.set(x3, groundH(x3, z3) + 0.2, z3);
      rock.scale.set(rr(rng, 0.5, 2.6), rr(rng, 0.4, 1.8), rr(rng, 0.5, 2.6));
      rock.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      parent.add(rock);
    }
    var frameMat = new THREE.MeshStandardMaterial({ color: 0x5d5668, roughness: 1, flatShading: true });
    var frames = [
      [-13, -7, 4.0, 3.2, 3.0], [14, -9, 3.6, 2.8, 2.6],
      [-15, 10, 3.2, 2.6, 3.4], [16, 12, 3.8, 3.0, 2.8]
    ];
    for (var q = 0; q < frames.length; q++) {
      var fr = new THREE.Mesh(rockGeo, frameMat);
      fr.position.set(cx + frames[q][0], groundH(cx + frames[q][0], cz + frames[q][1]) + 0.4, cz + frames[q][1]);
      fr.scale.set(frames[q][2], frames[q][3], frames[q][4]);
      fr.rotation.y = q * 1.1;
      parent.add(fr);
    }
  }
  function buildBackground(parent, cx, cz, rng) {
    var mat = new THREE.MeshStandardMaterial({ color: 0x7a5296, roughness: 1, flatShading: true, fog: false });
    var snowMat = new THREE.MeshStandardMaterial({ color: 0xf2e8ef, roughness: 1, flatShading: true, fog: false });
    for (var i = 0; i < 6; i++) {
      var a = rr(rng, -0.9, 0.9);
      var d = rr(rng, 700, 920);
      var x = cx + Math.sin(a) * d;
      var z = cz + Math.cos(a) * d;
      var h = rr(rng, 90, 150);
      var r = rr(rng, 70, 110);
      var m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), mat);
      m.position.set(x, h / 2 - 10, z);
      m.rotation.y = rng() * Math.PI;
      parent.add(m);
      var cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.36, h * 0.34, 6), snowMat);
      cap.position.set(x, h * 0.83 - 10, z);
      parent.add(cap);
    }
     for (var c = 0; c < 5; c++) {
      makeCloud(rng, cx + rr(rng, -380, 380), rr(rng, 110, 170), cz + rr(rng, 300, 560), rr(rng, 0.6, 1.1));
    }
    for (var b = 0; b < 7; b++) {
      makeBird(rng, cx + rr(rng, -220, 220), rr(rng, 22, 70), cz + rr(rng, 180, 420));
    }
  }
  function dressHero(rng) {
    var hero = heroObj();
    if (!hero) return;
    hero.scale.setScalar(1.6);
var rig = heroRig();
  if (rig) {
    if (rig.hips) rig.hips.rotation.x = -0.12;
    if (rig.torso) { rig.torso.rotation.y = 0.18; rig.torso.rotation.x = -0.10; }
    if (rig.head) { rig.head.rotation.y = -0.22; rig.head.rotation.x = -0.12; }
    if (rig.hipL) rig.hipL.rotation.x = -0.55;
    if (rig.kneeL) rig.kneeL.rotation.x = 1.15;
    if (rig.hipR) rig.hipR.rotation.x = 0.18;
    if (rig.kneeR) rig.kneeR.rotation.x = -0.18;
    if (rig.shoulderL) rig.shoulderL.rotation.z = -0.35;
    if (rig.elbowL) rig.elbowL.rotation.z = 0.55;
    if (rig.shoulderR) rig.shoulderR.rotation.z = 0.55;
    if (rig.elbowR) rig.elbowR.rotation.x = 0.5;
    if (rig.swordPivot) rig.swordPivot.rotation.z = -0.45;
    if (rig.swordPivot) {
      var bladeMat = new THREE.MeshStandardMaterial({ color: 0xdffff0, emissive: 0x88ffcc, emissiveIntensity: 1.4, roughness: 0.2, metalness: 0.8 });
      var blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.0, 0.08), bladeMat);
      blade.position.set(0, -1.0, 0);
      rig.swordPivot.add(blade);
    }
  }
  state.cape = null;
  var rim = new THREE.PointLight(0xffb066, 12, 26, 2);
  rim.position.set(0, 2.2, -3.2);
  hero.add(rim);
}
  function dressHorse() {
    var horse = horseObj();
    if (!horse) return;
    var blanketMat = new THREE.MeshStandardMaterial({ color: 0xb94a6a, roughness: 1, side: THREE.DoubleSide });
    var blanket = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.28, 1.5), blanketMat);
    blanket.position.set(0, 1.75, 0.2);
    horse.add(blanket);
    var trimMat = new THREE.MeshStandardMaterial({ color: 0xe0c05a, roughness: 0.5, metalness: 0.6 });
    var trim = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.1, 1.55), trimMat);
    trim.position.set(0, 1.62, 0.2);
    horse.add(trim);
    horse.traverse(function (o) {
      if (!o.material) return;
      var n = (o.name || '').toLowerCase();
      if (n.indexOf('mane') >= 0 || n.indexOf('tail') >= 0) {
        if (Array.isArray(o.material)) o.material[0].color.setHex(0x241a18);
        else o.material.color.setHex(0x241a18);
      }
    });
  }
  function buildParticles(parent, rng) {
    var moteCount = 280;
    var moteGeo = new THREE.BufferGeometry();
    var motePos = new Float32Array(moteCount * 3);
    state.dustBase = new Float32Array(moteCount * 3);
    for (var i = 0; i < moteCount; i++) {
      var x = COVER.x + rr(rng, -16, 16);
      var y = groundH(COVER.x, COVER.z) + rr(rng, 0.5, 9);
      var z = COVER.z + rr(rng, -16, 16);
      motePos[i * 3] = x; motePos[i * 3 + 1] = y; motePos[i * 3 + 2] = z;
      state.dustBase[i * 3] = x; state.dustBase[i * 3 + 1] = y; state.dustBase[i * 3 + 2] = z;
    }
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    var moteMat = new THREE.PointsMaterial({ map: state.glowTex, color: 0xffd27a, size: 0.32, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    state.motes = new THREE.Points(moteGeo, moteMat);
    parent.add(state.motes);
    var petalCount = 160;
    var petalGeo = new THREE.BufferGeometry();
    var petalPos = new Float32Array(petalCount * 3);
    state.petalBase = new Float32Array(petalCount * 3);
    for (var p = 0; p < petalCount; p++) {
      var a = rng() * Math.PI * 2;
      var d = rr(rng, 8, 90);
      var x = COVER.x + Math.cos(a) * d;
      var z = COVER.z + Math.sin(a) * d;
      var y = groundH(x, z) + rr(rng, 0.5, 6);
      petalPos[p * 3] = x; petalPos[p * 3 + 1] = y; petalPos[p * 3 + 2] = z;
      state.petalBase[p * 3] = x; state.petalBase[p * 3 + 1] = y; state.petalBase[p * 3 + 2] = z;
    }
    petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
    var petalMat = new THREE.PointsMaterial({ map: flowerTexture(), color: 0xff9ab0, size: 0.28, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
    state.petals = new THREE.Points(petalGeo, petalMat);
    parent.add(state.petals);
  }
  function buildSmallDressing(parent, cx, cz, rng) {
    buildGround(parent, cx, cz, 46, rng, false);
    buildTrees(parent, cx, cz, rng, 22, 10, 44);
    buildGrassFlowersRocks(parent, cx, cz, rng, 1400, 320, 26);
  }
  function addForegroundFraming(parent, cx, cz, rng) {
    var darkTeal = new THREE.MeshStandardMaterial({ color: 0x0d3b3a, roughness: 1, flatShading: true });
    var deepCrimson = new THREE.MeshStandardMaterial({ color: 0x4a0e1a, roughness: 1, flatShading: true });
    var flowerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
    var spots = [
      { x: cx - 11, z: cz - 13, h: 4.2, r: 1.5, mat: darkTeal },
      { x: cx - 3, z: cz - 14, h: 3.2, r: 1.1, mat: deepCrimson }
    ];
    for (var i = 0; i < spots.length; i++) {
      var s = spots[i];
      var silhouette = new THREE.Mesh(new THREE.ConeGeometry(s.r, s.h, 6), s.mat);
      silhouette.position.set(s.x, groundH(s.x, s.z) + s.h * 0.5, s.z);
      silhouette.rotation.y = rng() * Math.PI;
      parent.add(silhouette);
      for (var f = 0; f < 7; f++) {
        var fx = s.x + rr(rng, -3.2, 3.2);
        var fz = s.z + rr(rng, -2.6, 2.6);
        var fh = rr(rng, 0.7, 2.2);
        var flower = new THREE.Mesh(new THREE.ConeGeometry(rr(rng, 0.25, 0.6), fh, 5), flowerMat);
        flower.position.set(fx, groundH(fx, fz) + fh * 0.5, fz);
        flower.scale.set(1, 1, 1);
        parent.add(flower);
      }
    }
  }
  function buildCover(parent, cx, cz, rng) {
    buildGround(parent, cx, cz, 112, rng, true);
    buildPath(parent, cx, cz);
    buildRiver(parent, cx, cz);
    buildBridge(parent, cx, cz);
    buildVillage(parent, cx, cz, rng);
    buildWindmill(parent, cx - 18, cz + 52, rng);
    if (false) {}
    buildTrees(parent, cx, cz, rng, 46, 26, 104, cx - 7.5, cz - 9.5);
    buildGrassFlowersRocks(parent, cx, cz, rng, 4200, 650, 55);
    addForegroundFraming(parent, cx, cz, rng);
    buildBackground(parent, cx, cz, rng);
    addGlow(parent, cx + SUN_DIR.x * 520, 120 + SUN_DIR.y * 420, cz + SUN_DIR.z * 520, 90, 0xffd9a0, state.glowTex);
  }
  function buildVillage(parent, cx, cz, rng) {
    var spots = [
      [16, 24, 1.05, 0x9a4a3a], [26, 32, 1.2, 0x3a6a8a],
      [10, 36, 0.95, 0x6a4a9a], [34, 22, 1.1, 0x8a6a3a],
      [22, 44, 1.0, 0x7a4a5a]
    ];
    for (var i = 0; i < spots.length; i++) {
      makeHouse(parent, cx + spots[i][0], cz + spots[i][1], spots[i][2], spots[i][3], rng);
    }
    for (var f = 0; f < 14; f++) {
      var a = rng() * Math.PI * 2;
      var d = rr(rng, 24, 66);
      var x = cx + Math.cos(a) * d;
      var z = cz + Math.sin(a) * d;
      var t = rng() < 0.5 ? makeBroadleaf(rng) : makePine(rng);
      t.scale.setScalar(rr(rng, 0.7, 1.4));
      t.position.set(x, groundH(x, z), z);
      parent.add(t);
    }
  }
  function applyBase(scene, camera, renderer) {
    if (!scene || !camera || !renderer) return;
    try {
       scene.fog = new THREE.Fog(FOG_COLOR, 160, 1500);
      scene.background = new THREE.Color(0x2a1740);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      if (THREE.SRGBColorSpace !== undefined) renderer.outputColorSpace = THREE.SRGBColorSpace;
      else if (renderer.outputEncoding !== undefined) renderer.outputEncoding = THREE.sRGBEncoding;
      if (!state.hemi) {
        state.hemi = new THREE.HemisphereLight(0xffd9b0, 0x1f6b5e, 0.65);
        scene.add(state.hemi);
      }
      if (!state.sun) {
        state.sun = new THREE.DirectionalLight(0xffb066, 1.55);
        state.sun.target = new THREE.Object3D();
        scene.add(state.sun);
        scene.add(state.sun.target);
        state.sun.shadow.mapSize.set(2048, 2048);
        state.sun.shadow.camera.near = 20;
        state.sun.shadow.camera.far = 700;
        state.sun.shadow.camera.left = -80;
        state.sun.shadow.camera.right = 80;
        state.sun.shadow.camera.top = 80;
        state.sun.shadow.camera.bottom = -80;
        state.sun.shadow.bias = -0.0005;
        state.sun.shadow.normalBias = 0.02;
      }
      if (!state.rim) {
        state.rim = new THREE.DirectionalLight(0x8fb6ff, 0.55);
        scene.add(state.rim);
      }
      if (!state.warm) {
        state.warm = new THREE.PointLight(0xffb066, 1.0, 160, 2);
        scene.add(state.warm);
      }
      state.hemi.intensity = 0.65;
      state.sun.intensity = 1.55;
      state.rim.intensity = 0.55;
      state.warm.intensity = 1.0;
      if (!state.sky) {
        state.sky = buildSky();
        scene.add(state.sky);
      }
      if (window.HD && window.HD.sky) {
        var hdsky = window.HD.sky;
        if (hdsky.skyDome) hdsky.skyDome.visible = false;
        if (hdsky.sun) hdsky.sun.visible = false;
        if (hdsky.moon) hdsky.moon.visible = false;
      }
      if (!state.glowTex) state.glowTex = glowTexture();
      if (!state.smokeTex) state.smokeTex = smokeTexture();
      if (!state.windmillBlades) state.windmillBlades = null;
      updateLightCenter(COVER.x, COVER.z);
    } catch (e) {}
  }
  function updateLightCenter(x, z) {
    if (!state.sun || !state.rim) return;
    state.sun.position.set(x + SUN_DIR.x * 240, 240, z + SUN_DIR.z * 240);
    state.sun.target.position.set(x, 0, z);
    state.rim.position.set(x - 60, 80, z - 180);
    state.rim.target.position.set(x, 0, z);
    if (state.warm) {
      state.warm.position.set(x, 12, z - 12);
      state.warm.intensity = 1.0;
    }
  }
  function update(dt, t) {
    dt = dt || 0;
    t = t || 0;
    if (!state.scene) return;
    if (state.sky && state.camera) {
      state.sky.position.set(state.camera.position.x, state.camera.position.y - 0.6, state.camera.position.z);
    }
    if (state.river && state.river.material && state.river.material.uniforms) {
      state.river.material.uniforms.time.value = t;
    }
    if (state.windmillBlades) state.windmillBlades.rotation.z += dt * 0.55;
    if (state.cape) state.cape.rotation.z = Math.sin(t * 1.3) * 0.06;
    if (state.clouds) {
      for (var i = 0; i < state.clouds.length; i++) {
        state.clouds[i].position.x += dt * 0.55;
        if (state.clouds[i].position.x > 900) state.clouds[i].position.x = -900;
      }
    }
    if (state.lanterns) {
      for (var l = 0; l < state.lanterns.length; l++) {
        var p = state.lanterns[l];
        if (!p || !p.mat) continue;
        var f = 0.78 + 0.22 * Math.sin(t * 7.0 + (p.phase || 0));
        p.mat.emissiveIntensity = 2.2 * f;
        if (p.sprite) p.sprite.scale.setScalar(p.base * (0.9 + 0.1 * f));
      }
    }
    if (state.smoke) {
      for (var s = 0; s < state.smoke.length; s++) {
        var puff = state.smoke[s];
        if (!puff || !puff.sprite) continue;
        puff.life += dt;
        if (puff.life > 7) {
          puff.life = 0;
          puff.sprite.position.copy(puff.base);
          puff.sprite.material.opacity = 0;
        } else {
          puff.sprite.position.y = puff.base.y + puff.life * 1.1;
          puff.sprite.position.x = puff.base.x + Math.sin(puff.life * 1.7) * 0.4;
          puff.sprite.position.z = puff.base.z + Math.cos(puff.life * 1.3) * 0.4;
          puff.sprite.scale.setScalar(1.2 + puff.life * 0.55);
          puff.sprite.material.opacity = Math.max(0, 0.55 * (1 - puff.life / 7));
        }
      }
    }
    if (state.birds) {
      for (var b = 0; b < state.birds.length; b++) {
        var bird = state.birds[b];
        if (!bird || !bird.group) continue;
        var a = t * 0.05 + bird.phase;
        bird.group.position.set(
          bird.center.x + Math.cos(a) * bird.radius,
          bird.height + Math.sin(t * 0.7 + bird.phase) * 3.0,
          bird.center.z + Math.sin(a) * bird.radius
        );
        var flap = Math.sin(t * bird.speed + bird.phase) * 0.65;
        bird.wingL.rotation.z = flap;
        bird.wingR.rotation.z = -flap;
      }
    }
    if (state.motes && state.motes.geometry) {
      var pos = state.motes.geometry.attributes.position;
      for (var m = 0; m < pos.count; m++) {
        pos.setXYZ(m,
          state.dustBase[m * 3] + Math.sin(t * 0.35 + m * 0.7) * 1.6,
          state.dustBase[m * 3 + 1] + Math.sin(t * 0.6 + m * 0.4) * 0.9,
          state.dustBase[m * 3 + 2] + Math.cos(t * 0.28 + m * 0.5) * 1.6
        );
      }
      pos.needsUpdate = true;
    }
    if (state.petals && state.petals.geometry) {
      var ppos = state.petals.geometry.attributes.position;
      for (var q = 0; q < ppos.count; q++) {
        ppos.setXYZ(q,
          state.petalBase[q * 3] + Math.sin(t * 0.5 + q * 0.9) * 2.2,
          state.petalBase[q * 3 + 1] + Math.sin(t * 0.4 + q * 0.3) * 1.2,
          state.petalBase[q * 3 + 2] + Math.cos(t * 0.45 + q * 0.6) * 2.2
        );
      }
      ppos.needsUpdate = true;
    }
    if (state.lavaMats) {
      for (var li = 0; li < state.lavaMats.length; li++) {
        var lm = state.lavaMats[li];
        if (!lm || !lm.mat) continue;
        lm.mat.emissiveIntensity = lm.base * (0.82 + 0.18 * Math.sin(t * 2.4 + lm.phase));
      }
    }
    if (state.embers && state.embers.points) {
      var ep = state.embers.points.geometry.attributes.position;
      var eb = state.embers.base;
      for (var ei = 0; ei < state.embers.count; ei++) {
        var ny = ep.getY(ei) + dt * state.embers.speed;
        if (ny > state.embers.maxY) ny = state.embers.minY + (ei % 23) * 1.6;
        ep.setXYZ(ei,
          eb[ei * 3] + Math.sin(t * 0.8 + ei * 0.7) * 1.8,
          ny,
          eb[ei * 3 + 2] + Math.cos(t * 0.6 + ei * 0.9) * 1.8
        );
      }
      ep.needsUpdate = true;
    }
    if (state.ash && state.ash.points) {
      var ap = state.ash.points.geometry.attributes.position;
      var ab = state.ash.base;
      for (var ai = 0; ai < state.ash.count; ai++) {
        ap.setXYZ(ai,
          ab[ai * 3] + Math.sin(t * 0.4 + ai * 0.5) * 2.5,
          ab[ai * 3 + 1] + Math.sin(t * 0.5 + ai * 0.3) * 1.2,
          ab[ai * 3 + 2] + Math.cos(t * 0.35 + ai * 0.6) * 2.5
        );
      }
      ap.needsUpdate = true;
    }
    if (state.floatingRocks) {
      for (var ri = 0; ri < state.floatingRocks.length; ri++) {
        var r = state.floatingRocks[ri];
        if (!r || !r.mesh) continue;
        r.mesh.position.y = r.baseY + Math.sin(t * r.speed + r.phase) * r.amp;
        r.mesh.rotation.y += dt * 0.25;
      }
    }
    if (state.crystalMats) {
      for (var ci2 = 0; ci2 < state.crystalMats.length; ci2++) {
        var c = state.crystalMats[ci2];
        if (!c || !c.mat) continue;
        c.mat.emissiveIntensity = c.base * (0.8 + 0.4 * Math.sin(t * 2.6 + c.phase));
      }
    }
    if (state.bossRing) {
      state.bossRing.material.opacity = 0.42 + 0.2 * Math.sin(t * 3.0);
      state.bossRing.scale.setScalar(1 + 0.03 * Math.sin(t * 2.0));
    }
  }
  function makeBossGroundTexture() {
    var c = makeCanvas(512, 512), g = c.getContext('2d');
    g.fillStyle = '#241424'; g.fillRect(0, 0, 512, 512);
    var rng = mulberry32(90210);
    for (var i = 0; i < 1100; i++) {
      g.fillStyle = 'rgba(' + Math.floor(rr(rng, 28, 88)) + ',' + Math.floor(rr(rng, 18, 70)) + ',' + Math.floor(rr(rng, 38, 92)) + ',0.55)';
      g.fillRect(Math.floor(rng() * 512), Math.floor(rng() * 512), 2, 2);
    }
    g.strokeStyle = 'rgba(255,120,40,0.95)'; g.lineWidth = 3;
    g.shadowColor = 'rgba(255,80,20,0.95)'; g.shadowBlur = 18;
    for (var k = 0; k < 16; k++) {
      g.beginPath();
      var x = rng() * 512, y = rng() * 512;
      g.moveTo(x, y);
      for (var s = 0; s < 7; s++) { x += rr(rng, -80, 80); y += rr(rng, -80, 80); g.lineTo(x, y); }
      g.stroke();
    }
    g.shadowBlur = 0;
    return srgb(makeTexture(c, 4));
  }
  function buildBossArena(parent, cx, cz, rng) {
    var groundGeo = new THREE.PlaneGeometry(190, 190, 64, 64);
    groundGeo.rotateX(-Math.PI / 2);
    var gp = groundGeo.attributes.position;
    var cols = new Float32Array(gp.count * 3);
    var baseCol = new THREE.Color(0x3a1a2e);
    var darkCol = new THREE.Color(0x241020);
    for (var i = 0; i < gp.count; i++) {
      var x = gp.getX(i), z = gp.getZ(i);
      gp.setY(i, groundH(cx + x, cz + z) + 1.6);
      var c = baseCol.clone().lerp(darkCol, hash2(i * 0.37, i * 0.91));
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    groundGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    groundGeo.computeVertexNormals();
    var ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({
      map: makeBossGroundTexture(), vertexColors: true,       color: 0x241222, roughness: 0.95, metalness: 0.05
    }));
    ground.receiveShadow = true;
    ground.name = 'artV8BossGround';
    ground.position.set(cx, 0, cz);
    parent.add(ground);

    state.lavaMats = [];
    var lavaSpots = [[cx - 44, cz - 30, 10], [cx + 38, cz + 18, 12], [cx - 28, cz + 42, 8]];
    for (var l = 0; l < lavaSpots.length; l++) {
      var lx = lavaSpots[l][0], lz = lavaSpots[l][1], lr = lavaSpots[l][2];
      var lg = new THREE.CircleGeometry(lr, 40);
      lg.rotateX(-Math.PI / 2);
      var lm = new THREE.MeshStandardMaterial({ color: 0x2a0806, emissive: 0xff3311, emissiveIntensity: 2.2, roughness: 0.35, metalness: 0.1 });
      var lmesh = new THREE.Mesh(lg, lm);
      lmesh.position.set(lx, groundH(lx, lz) + 1.75, lz);
      lmesh.receiveShadow = true;
      parent.add(lmesh);
      state.lavaMats.push({ mat: lm, base: 2.2, phase: l * 1.7 });
      addGlow(parent, lx, groundH(lx, lz) + 2.2, lz, lr * 1.2, 0xff6a22, state.glowTex);
    }

    function addSpike(x, z, h, r, rot) {
      var m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), new THREE.MeshStandardMaterial({ color: 0x1a1020, roughness: 1, flatShading: true }));
      m.position.set(x, groundH(x, z) + h * 0.5, z);
      m.rotation.y = rot || 0;
      parent.add(m);
      return m;
    }
    for (var s = 0; s < 20; s++) {
      var a = (s / 20) * Math.PI * 2 + 0.2;
      var d = 84 + (rng() - 0.5) * 10;
      addSpike(cx + Math.cos(a) * d, cz + Math.sin(a) * d, rr(rng, 8, 20), rr(rng, 1.2, 2.8), rng() * Math.PI);
    }
    var corners = [[cx - 43, cz - 38], [cx + 46, cz - 40], [cx - 50, cz + 22], [cx + 48, cz + 28], [cx - 18, cz - 62], [cx + 34, cz - 58]];
    for (var c2 = 0; c2 < corners.length; c2++) {
      addSpike(cx + corners[c2][0], cz + corners[c2][1], rr(rng, 6, 14), rr(rng, 1.0, 2.2), rng() * Math.PI);
    }

    var crystalSpots = [];
    for (var k = 0; k < 14; k++) {
      var a2 = (k / 14) * Math.PI * 2 + 0.6;
      var d2 = 70 + rng() * 18;
      crystalSpots.push([cx + Math.cos(a2) * d2, cz + Math.sin(a2) * d2]);
    }
    crystalSpots.push([cx - 42, cz - 34], [cx + 40, cz - 30], [cx - 40, cz + 34], [cx + 34, cz + 30]);
    state.crystalMats = [];
    for (var c3 = 0; c3 < crystalSpots.length; c3++) {
      var px = crystalSpots[c3][0], pz = crystalSpots[c3][1];
      var s = rr(rng, 1.2, 3.0) * 0.55;
      var cm = new THREE.MeshStandardMaterial({
        color: 0x3a1a2e, emissive: 0xff5a1a,
        emissiveIntensity: 1.6, roughness: 0.4, flatShading: true, metalness: 0.4
      });
      var cmesh = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), cm);
      cmesh.position.set(px, groundH(px, pz) + s * 1.6, pz);
      cmesh.scale.set(s * 1.4, s * 2.8, s * 1.4);
      cmesh.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      parent.add(cmesh);
      state.crystalMats.push({ mat: cm, base: 2.0, phase: rng() * 6.28 });
    }

    function addPillar(x, z, h, w, rot) {
      var pm = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshStandardMaterial({ color: 0x2a1a2a, roughness: 1, flatShading: true }));
      pm.position.set(x, groundH(x, z) + h * 0.5, z);
      pm.rotation.y = rot || 0;
      parent.add(pm);
      return pm;
    }
    addPillar(cx + 34, cz + 34, 13, 2.4, 0.2);
    addPillar(cx + 50, cz + 42, 11, 2.0, -0.2);
    var lintel = new THREE.Mesh(new THREE.BoxGeometry(20, 2.4, 2.4), new THREE.MeshStandardMaterial({ color: 0x33202e, roughness: 1, flatShading: true }));
    lintel.position.set(cx + 42, groundH(cx + 42, cz + 38) + 14, cz + 38);
    lintel.rotation.y = 0.15;
    parent.add(lintel);
    for (var b = 0; b < 5; b++) {
      var chunk = new THREE.Mesh(new THREE.BoxGeometry(rr(rng, 2, 5), rr(rng, 1, 3), rr(rng, 2, 4)), new THREE.MeshStandardMaterial({ color: 0x2a1a2a, roughness: 1, flatShading: true }));
      chunk.position.set(cx + 28 + rng() * 30, groundH(cx + 28, cz + 30) + rr(rng, 2, 8), cz + 28 + rng() * 22);
      chunk.rotation.y = rng() * 3;
      parent.add(chunk);
    }
    var pillarSpots = [[cx + 16, cz + 46, 9], [cx + 24, cz + 56, 13], [cx + 44, cz + 52, 7], [cx + 56, cz + 60, 11], [cx + 18, cz + 70, 6], [cx + 50, cz + 72, 9]];
    for (var p = 0; p < pillarSpots.length; p++) addPillar(cx + pillarSpots[p][0], cz + pillarSpots[p][1], pillarSpots[p][2], rr(rng, 1.2, 2.2), rng() * 3);

    state.floatingRocks = [];
    for (var f = 0; f < 8; f++) {
      var fa = rng() * Math.PI * 2;
      var fd = 28 + rng() * 45;
      var fx = cx + Math.cos(fa) * fd, fz = cz + Math.sin(fa) * fd;
      var fmesh = new THREE.Mesh(new THREE.DodecahedronGeometry(rr(rng, 1.2, 2.8) * 0.6, 0), new THREE.MeshStandardMaterial({ color: 0x2a1a30, roughness: 1, flatShading: true }));
      fmesh.position.set(fx, groundH(fx, fz) + rr(rng, 8, 22), fz);
      fmesh.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      parent.add(fmesh);
      state.floatingRocks.push({ mesh: fmesh, baseY: fmesh.position.y, phase: rng() * 6.28, amp: rr(rng, 0.8, 2.2), speed: rr(rng, 0.4, 1.1) });
    }

    function makeBossPoints(count, spread, yBase, yTop, color, size, additive) {
      var geo = new THREE.BufferGeometry();
      var pos = new Float32Array(count * 3);
      var base = new Float32Array(count * 3);
      for (var i = 0; i < count; i++) {
        var x = cx + (rng() - 0.5) * spread;
        var z = cz + (rng() - 0.5) * spread;
        var y = yBase + rng() * (yTop - yBase);
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
        base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      var mat = new THREE.PointsMaterial({
        map: state.glowTex, color: color, size: size, transparent: true, opacity: 0.9,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false
      });
      var pts = new THREE.Points(geo, mat);
      parent.add(pts);
      return { points: pts, base: base, count: count, speed: 1.4 + rng() * 2.2, phase: rng() * 6.28, minY: yBase - 1, maxY: yTop + 4 };
    }
    state.embers = makeBossPoints(360, 80, 0, 34, 0xff7a2a, 0.55, true);
    state.ash = makeBossPoints(160, 90, 0, 18, 0xb8a8b8, 0.4, false);

    if (!state.bossRing) {
      var ringGeo = new THREE.RingGeometry(7, 8.5, 48);
      var ringMat = new THREE.MeshBasicMaterial({ color: 0xff6622, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
      state.bossRing = new THREE.Mesh(ringGeo, ringMat);
      state.bossRing.rotation.x = -Math.PI / 2;
      state.bossRing.position.set(cx, groundH(cx, cz) + 1.7, cz);
      parent.add(state.bossRing);
    }
  }
  function styleBossEntities() {
    var ember = null;
    if (HD.creatures && HD.creatures.bosses) {
      for (var i = 0; i < HD.creatures.bosses.length; i++) {
        if (HD.creatures.bosses[i].bossKind === 'ember') { ember = HD.creatures.bosses[i]; break; }
      }
    }
    if (!ember && HD.creatures && HD.creatures.spawnBoss) ember = HD.creatures.spawnBoss('ember', 1255, -950);
    if (ember) {
      var gx = 1255, gz = -950, gh = groundH(gx, gz);
      ember.mesh.position.set(gx, gh + 1.25, gz);
      ember.mesh.scale.setScalar(1.8);
      ember.mesh.rotation.y = Math.atan2(1243 - gx, -958 - gz);
      var rig = ember.mesh.rig;
      if (rig) {
        rig.shoulderL.rotation.x = -1.5; rig.shoulderR.rotation.x = -1.5;
        rig.shoulderL.rotation.z = -0.5; rig.shoulderR.rotation.z = 0.5;
        rig.elbowL.rotation.x = -0.3; rig.elbowR.rotation.x = -0.3;
        rig.head.rotation.x = 0;
        rig.telegraph = true;
      }
      var darkRock = new THREE.MeshStandardMaterial({ color: 0x2e2430, roughness: 1, flatShading: true, emissive: 0x000000 });
      var emberRock = new THREE.MeshStandardMaterial({ color: 0x2e2430, roughness: 1, flatShading: true, emissive: 0xff4400, emissiveIntensity: 0.35 });
      ember.mesh.traverse(function (o) {
        if (!o.material) return;
        if (rig && rig.core && (o === rig.core || o.material === rig.core.material)) return;
        var mats = Array.isArray(o.material) ? o.material : [o.material];
        var bright = false;
        for (var mi = 0; mi < mats.length; mi++) {
          var mm = mats[mi];
          if (mm && mm.emissive && mm.emissive.getHex && mm.emissive.getHex() !== 0) bright = true;
        }
        if (Array.isArray(o.material)) {
          o.material = mats.map(function (mm) { return (mm && mm.emissive && mm.emissive.getHex && mm.emissive.getHex() !== 0) ? emberRock : darkRock; });
        } else {
          o.material = bright ? emberRock : darkRock;
        }
      });
      var chestGlow = addGlow(state.group, gx, gh + 8, gz, 6, 0xff7733, state.glowTex);
      chestGlow.scale.setScalar(6);
      chestGlow.material.opacity = 0.55;
      if (!state.bossGlow) {
        state.bossGlow = new THREE.PointLight(0xff5522, 1.6, 90, 2);
        state.bossGlow.position.set(gx, gh + 10, gz);
        state.scene.add(state.bossGlow);
        state.bossRim = new THREE.DirectionalLight(0xff3fa0, 1.6);
        state.bossRim.position.set(gx + 35, 35, gz + 40);
        state.bossRim.target.position.set(gx, 8, gz);
        state.scene.add(state.bossRim);
        state.scene.add(state.bossRim.target);
      }
    }
    try {
      var golemPos = new THREE.Vector3(1255, 0, -950);
      state.scene.traverse(function (o) {
        if (!o.isMesh || !o.material) return;
        var m = Array.isArray(o.material) ? o.material[0] : o.material;
        if (!m || !m.color) return;
        var col = m.color;
        if (col.g > col.r + 0.15 && col.g > col.b + 0.1) {
          var dx = o.position.x - golemPos.x, dz = o.position.z - golemPos.z;
          if (dx*dx + dz*dz < 40*40) o.visible = false;
        }
      });
    } catch (e) {}
    var hero = heroObj();
    if (hero) {
      var hx = 1243, hz = -958, hh = groundH(hx, hz);
      if (HD.hero.position) HD.hero.position.set(hx, hh + 0.95 + 1.25, hz);
      hero.position.set(hx, hh + 0.95 + 1.25, hz);
      hero.scale.setScalar(1.35);
      hero.rotation.y = Math.atan2(1255 - hx, -950 - hz) - 0.7;
      if (!state.cape && heroRig()) dressHero(mulberry32(4242));
      hero.scale.setScalar(1.35);
    }
    state.built = 'boss';
  }
  function setupShot(mode) {
    if (!state.scene || !state.camera || !state.renderer) return null;
    applyBase(state.scene, state.camera, state.renderer);
    var m = String(mode || '').toLowerCase();
    if (m !== 'boss') {
      if (state.bossGlow && state.bossGlow.parent) state.scene.remove(state.bossGlow);
      if (state.bossRim && state.bossRim.parent) state.scene.remove(state.bossRim);
      state.bossGlow = null; state.bossRim = null; state.bossRing = null;
    }
    if (m === 'boss') {
      if (state.built !== 'boss') {
        if (state.built) { disposeGroup(state.group); state.group = null; }
        state.group = new THREE.Group();
        state.group.name = 'artV8BossArena';
        state.scene.add(state.group);
        buildBossArena(state.group, 1255, -950, mulberry32(20261225));
        styleBossEntities();
        state.built = 'boss';
      }
      if (state.scene.fog)       state.scene.fog = new THREE.Fog(0x1e0a18, 45, 560);
      var ghHero = groundH(1243, -958);
      var ghBoss = groundH(1255, -950);
      updateLightCenter(1255, -950);
      if (state.hemi) state.hemi.intensity = 0.35;
      if (state.sun) state.sun.intensity = 1.0;
      if (state.warm) { state.warm.position.set(1243, ghHero + 1.8, -962); state.warm.intensity = 1.8; state.warm.distance = 90; }
      return {
        pos: new THREE.Vector3(1220, groundH(1243, -958) + 5.5, -984),
        look: new THREE.Vector3(1251, groundH(1255, -950) + 6.5, -950)
      };
    }
    var hero = heroObj();
    if (!hero) return null;
    var hx = hero.position ? hero.position.x : 0;
    var hz = hero.position ? hero.position.z : 0;
    var hy = (hero.position && isFinite(hero.position.y)) ? hero.position.y : groundH(hx, hz);
    var rng = mulberry32(20261225);
    if (m === 'cover') {
      if (state.built && state.built !== 'cover') {
        disposeGroup(state.group);
        state.group = null;
      }
      if (state.built !== 'cover') {
        state.group = new THREE.Group();
        state.group.name = 'artV8CoverDiorama';
        state.scene.add(state.group);
        buildCover(state.group, COVER.x, COVER.z, rng);
        state.built = 'cover';
      }
      hero.position.x = COVER.x;
      hero.position.z = COVER.z;
      hero.scale.setScalar(1.9);
      dressHero(rng);
      dressHorse();
      if (HD.hero.position) HD.hero.position.set(COVER.x, hero.position.y, COVER.z);
      var camPos = new THREE.Vector3(COVER.x - 10.5, hero.position.y + 3.0, COVER.z - 14);
      var look = new THREE.Vector3(COVER.x + 3, hero.position.y + 2.4, COVER.z + 8);
      updateLightCenter(COVER.x, COVER.z);
      if (state.hemi) state.hemi.intensity = 0.65;
      if (state.sun) state.sun.intensity = 1.55;
      if (state.rim) state.rim.intensity = 0.55;
      if (state.warm) {
        state.warm.position.set(COVER.x - 3.5, hero.position.y + 1.8, COVER.z - 4.5);
        state.warm.intensity = 1.0;
        state.warm.distance = 60;
      }
      var horse = horseObj();
      if (horse) {
        horse.position.set(COVER.x + 3.4, groundH(COVER.x + 3.4, COVER.z + 2.2) + 0.95, COVER.z + 2.2);
        horse.rotation.y = -2.2;
        horse.scale.setScalar(1.25);
      }
      hero.rotation.y = Math.atan2(camPos.x - COVER.x, camPos.z - COVER.z) + 0.35;
      return { pos: camPos, look: look };
    }
    if (state.built && state.built !== 'small') {
      disposeGroup(state.group);
      state.group = null;
    }
    if (state.built !== 'small') {
      state.group = new THREE.Group();
      state.group.name = 'artV8SmallDiorama';
      state.scene.add(state.group);
      buildSmallDressing(state.group, hx, hz, rng);
      state.built = 'small';
    }
    hero.scale.setScalar(1.6);
    dressHero(rng);
    var cam2 = new THREE.Vector3(hx - 9, hy + 3.2, hz - 11);
    var look2 = new THREE.Vector3(hx + 8, hy + 1.6, hz + 5);
    var horse = horseObj();
    if (horse) {
      if (m === 'map') {
        horse.visible = false;
      } else {
        horse.position.set(hx + 5, hy, hz + 3);
        horse.rotation.y = -2.0;
        horse.scale.setScalar(1.2);
      }
    }
    if (state.hemi) state.hemi.intensity = 0.65;
    if (state.sun) state.sun.intensity = 1.55;
    if (state.renderer) state.renderer.toneMappingExposure = 1.12;
    state.scene.fog = new THREE.Fog(FOG_COLOR, 160, 1500);
    updateLightCenter(hx, hz);
    return { pos: cam2, look: look2 };
  }
  function ensureOverlay() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('artV8Grade')) return;
    var d = document.createElement('div');
    d.id = 'artV8Grade';
    d.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2;background:radial-gradient(ellipse at center, rgba(20,8,30,0) 38%, rgba(35,10,35,0.35) 72%, rgba(15,5,20,0.45) 100%),linear-gradient(180deg, rgba(255,150,90,0.05), rgba(40,10,60,0.08) 45%, rgba(10,5,20,0.175));mix-blend-mode:multiply;';
    document.body.appendChild(d);
  }
  function init(scene, camera, renderer) {
    state.scene = scene || null;
    state.camera = camera || null;
    state.renderer = renderer || null;
    applyBase(scene, camera, renderer);
    if (window.HD && window.HD.sky) {
      var hdsky = window.HD.sky;
      if (hdsky.skyDome) hdsky.skyDome.visible = false;
      if (hdsky.sun) hdsky.sun.visible = false;
      if (hdsky.moon) hdsky.moon.visible = false;
    }
    ensureOverlay();
  }
  var api = { init: init, setupShot: setupShot, update: update };
  HD.artV8 = api;
})();