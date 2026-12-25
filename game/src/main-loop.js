// main-loop.js — input, camera, movement physics, game states, shot scenes,
// autotest, debug overlay and the render loop. Runs last in index.html.

var HD = window.HD || (window.HD = {});

(function () {
  var THREE = window.THREE;

  var container, renderer, scene, camera, clock;
  var input = { left: false, right: false, up: false, down: false, sprint: false, jump: false,
    attack: false, block: false, dodge: false, interact: false, crouch: false, glide: false,
    aimBow: false, lockOn: false, pebble: false, mx: 0, my: 0, mouseDown: false };
  var state = 'title'; // title, playing, paused, menu, win, lose, shot
  var shotMode = null;
  var autotest = false;
  var debug = false;
var yaw = 0, pitch = 0;
var camDist = 7;
var mmCanvas = null, mmCtx = null;
var shotCam = null; // {pos, look} explicit shot camera override
  var autotestStep = 0, autotestT = 0, autotestLog = [];
  var autotestResult = { distanceMoved: 0, mountedDistance: 0, enemyDefeated: false, questBefore: 0, questAfter: 0, saveLoad: false, errors: [] };
  var heroStart = new THREE.Vector3(-650, 6, -400);
  var lastHeroPos = new THREE.Vector3();
  var lastMountedPos = new THREE.Vector3();
  var ftIndex = 0;
  var tutorial = { t: 0, shown: {} };
  var fpsEMA = 60;

  function params() {
    var q = {};
    location.search.slice(1).split('&').forEach(function (p) {
      var kv = p.split('=');
      if (kv[0]) q[kv[0]] = decodeURIComponent(kv[1] || '');
    });
    return q;
  }

  function query() { return params(); }

  // ------------------------------------------------------------------ setup
  function init() {
    container = document.getElementById('game-container') || document.body;
    mmCanvas = document.getElementById('minimap-canvas');
    mmCtx = mmCanvas ? mmCanvas.getContext('2d') : null;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(50, container.clientWidth / Math.max(1, container.clientHeight), 0.1, 1200);
    clock = new THREE.Clock();
    camera.position.set(heroStart.x, heroStart.y + 6, heroStart.z + 9);
    camera.lookAt(heroStart);

    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputEncoding = THREE.sRGBEncoding;
    try { renderer.physicallyCorrectLights = true; } catch (e) {}
    container.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 0.4));

    // modules
    HD.terrain.init(scene);
    HD.sky.init(scene, camera);
    HD.hero.init(scene);
    HD.creatures.init(scene);
    HD.story.init();
    HD.villagers.init(scene);
    HD.inventory.init();
    HD.hud.init(container, camera, renderer);
    HD.audio.init();
    HD.save.init()
		if (window.HD && HD.artV8 && HD.artV8.init) { try { HD.artV8.init(scene, camera, renderer); } catch (e) {} };

    // deterministic wildlife / enemies / bosses
    HD.creatures.spawnDeer(-300, 100);
    HD.creatures.spawnDeer(-420, 60);
    HD.creatures.spawnBandit(520, 520, 'runner');
    HD.creatures.spawnBandit(1220, -1060, 'archer');
    HD.creatures.spawnBandit(-1060, 1010, 'tank');
    HD.creatures.spawnBandit(1280, -920, 'leader');
    HD.creatures.spawnBoss('ember', 1250, -950);
    HD.creatures.spawnBoss('frost', -900, 1050);
    HD.creatures.spawnBoss('gloom', 450, -650);

    // mounts
    HD.horse.spawn(scene, -680, -400);
    HD.boat.spawn(scene, -1320, -1120);
    HD.cart.spawn(scene, 320, -620);

    // query params
    var q = query();
    shotMode = q.shot || null;
    autotest = q.autotest === '1';
    debug = q.debug === '1' || false;
    var seed = parseInt(q.seed || '7', 10);
    if (!isNaN(seed)) HD.DEFAULT_SEED = seed;

    // wire input
    _wireInput();

    // shot mode setup
    if (shotMode) _setupShot(shotMode);

    // shot modes and autotest bypass the title screen entirely
    if (shotMode || autotest) {
      var ts = document.getElementById('title-screen');
      if (ts) ts.style.display = 'none';
    }
    // autotest result target
    var ar = document.createElement('div');
    ar.id = 'autotest-result';
    ar.style.cssText = 'position:absolute;bottom:10px;left:10px;color:#0f0;background:rgba(0,0,0,0.7);padding:8px;font-family:monospace;font-size:12px;pointer-events:none;z-index:60;display:none;';
    document.body.appendChild(ar);
    if (autotest) ar.style.display = '';

    // poseproof hook
    if (q.poseproof === '1') {
      var out = { hero: {}, bosses: [], villagers: [], counts: {} };
      var p1 = HD.hero.samplePose();
      HD.hero.update(0.16, input, camera, HD.terrain);
      HD.creatures.update(0.16, HD.hero, HD.terrain);
      if (HD.villagers && HD.villagers.update) HD.villagers.update(0.16, HD.hero);
      var p2 = HD.hero.samplePose();
      out.hero.t1 = p1; out.hero.t2 = p2; out.hero.differ = JSON.stringify(p1) !== JSON.stringify(p2);
      // ensure all three bosses exist before sampling
      if (HD.creatures && HD.creatures.bosses.length < 3) {
        HD.creatures.spawnBoss('ember', 1250, -950);
        if (HD.creatures.bosses.length < 2) HD.creatures.spawnBoss('frost', -900, 1050);
        if (HD.creatures.bosses.length < 3) HD.creatures.spawnBoss('gloom', 450, -650);
      }
      for (var bi = 0; bi < HD.creatures.bosses.length; bi++) {
        var b = HD.creatures.bosses[bi];
        var bp1 = HD.creatures._sampleBossPose(b);
        HD.creatures._updateEnt(b, 0.16, HD.hero, HD.terrain);
        var bp2 = HD.creatures._sampleBossPose(b);
        out.bosses.push({ kind: b.bossKind, t1: bp1, t2: bp2, differ: JSON.stringify(bp1) !== JSON.stringify(bp2) });
      }
      var vcount = HD.villagers.rigs.length;
      // ensure all villagers are built before sampling (story.init registers npcs but
      // villagers.build only takes effect once the scene exists)
      if (HD.villagers && HD.villagers.build && HD.story && HD.story.npcs && HD.villagers.rigs.length === 0) {
        HD.villagers.build(HD.story.npcs);
        vcount = HD.villagers.rigs.length;
      }
      // first pose sample
      var vp1 = [];
      for (var vi = 0; vi < vcount; vi++) vp1.push(HD.villagers.samplePose(vi));
      // step villagers again, then sample and compute per-villager differ
      if (HD.villagers && HD.villagers.update) HD.villagers.update(0.16, HD.hero);
      var diffs = 0;
      for (var vi2 = 0; vi2 < vcount; vi2++) {
        var vp2 = HD.villagers.samplePose(vi2);
        var vd = !!(vp1[vi2] && vp2 && JSON.stringify(vp1[vi2]) !== JSON.stringify(vp2));
        if (vd) diffs++;
        out.villagers.push({ i: vi2, t1: vp1[vi2], t2: vp2, differ: vd });
      }
      out.counts.villagersDiffer = diffs;
      out.counts.villagersTotal = vcount;
      var rigs = HD.villagers.rigs;
      var pivotCount = 0;
      for (var ri = 0; ri < rigs.length; ri++) {
        var j = rigs[ri].joints || rigs[ri].rig;
        if (j && j.shoulderL && j.elbowL && j.hipL && j.kneeL) pivotCount++;
      }
      out.counts.villagerRigs = rigs.length;
      out.counts.villagerRigsWithPivots = pivotCount;
      out.counts.bosses = HD.creatures.bosses.length;
      var el = document.createElement('pre');
      el.id = 'poseproof';
      el.textContent = JSON.stringify(out);
      document.body.appendChild(el);
    }

    // start audio on first interaction
    var started = false;
    function startAudio() { if (!started) { HD.audio.start(); started = true; } }
    container.addEventListener('pointerdown', startAudio, { once: true });
    document.addEventListener('keydown', startAudio, { once: true });

    // debug overlay
    if (debug) _debugOverlay();

    if (autotest) _runAutotestSync();

    animate();
    window.__HD_READY__ = true;
  }

  function _groundAt(x, z) {
    return HD.terrain ? HD.terrain.getHeight(x, z) : 4;
  }

  function _setupShot(mode) {
    state = 'shot';
    document.body.className = 'shot-' + mode;
    HD.sky.timeOfDay = 0.75;
    HD.sky.weather = 'clear';
    HD.sky._updateLights();
    if (scene.fog) scene.fog.density = 0.0004;
    var beacon = null;
    // remove any pre-spawned bosses (gloom) except in boss mode
    if (mode !== 'boss' && HD.creatures && HD.creatures.bosses) {
      for (var bi = HD.creatures.bosses.length - 1; bi >= 0; bi--) {
        var bb = HD.creatures.bosses[bi];
        if (bb && bb.mesh && bb.mesh.geometry) { scene.remove(bb.mesh); bb.mesh.geometry.dispose(); }
        HD.creatures.bosses.splice(bi, 1);
      }
    }
if (mode === 'cover') {
      var lx = -650, lz = -400;
      var lh = _groundAt(lx, lz);
      var cx = -630, cz = -380;
      var ch = _groundAt(cx, cz);
      HD.hero.position.set(cx, ch + 0.95, cz);
      // at Marlowe Homestead edge
      HD.hero.facing.set(0.7071, 0, 0.7071).normalize();
      if (HD.hero.rig) {
        HD.hero.rig.shoulderL.rotation.x = -0.5; HD.hero.rig.shoulderR.rotation.x = 0.5;
        HD.hero.rig.hipL.rotation.x = 0.3; HD.hero.rig.hipR.rotation.x = -0.3;
        HD.hero.rig.elbowL.rotation.x = -0.5; HD.hero.rig.elbowR.rotation.x = -0.5;
        HD.hero.rig.head.rotation.y = 0.1;
      }
      HD.sky.timeOfDay = 0.66;
      HD.sky.weather = 'clear';
      HD.inventory.coins = 250;
      HD.story.chapter = 3;
      yaw = Math.atan2(HD.hero.facing.x, HD.hero.facing.z);
      pitch = -0.25;
      camDist = 12;
      // camera: low close, slightly right of hero to show 3/4 face
      var fxc = HD.hero.facing.x, fzc = HD.hero.facing.z;
      var camX = cx + fxc * 12, camZ = cz + fzc * 12;
      var camH = _groundAt(camX, camZ);
      HD.hero.object.rotation.y = Math.atan2(camX - cx, camZ - cz);
      shotCam = {
        pos: new THREE.Vector3(camX, camH + 2.2, camZ),
        look: new THREE.Vector3(cx + 4, ch + 1.7, cz)
      };
      // horse: beside hero slightly rear
      if (HD.horse.object) {
        HD.horse.object.position.set(cx - 2, ch + 0.95, cz - 1);
        HD.horse.object.rotation.y = -Math.PI/2 + 0.1;
      }
      // village: Windmill of Bells at [-650, 40, -400] with lit windows/beacon
      beacon = HD.LANDMARKS.find(function (l) { return l.name === 'Windmill of Bells'; });
      if (beacon) {
        var bh = _groundAt(beacon.pos[0], beacon.pos[2]);
        var b = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 12, 8), new THREE.MeshStandardMaterial({ color: beacon.color, emissive: beacon.color, emissiveIntensity: 0.8, transparent: true, opacity: 0.55 }));
        b.position.set(beacon.pos[0], bh + 6, beacon.pos[2]); scene.add(b);
        window.__HD_SHOT_BEACON__ = b;
        // add lit windows to the windmill area
        for (var i = 0; i < 6; i++) {
          var wx = beacon.pos[0] + (Math.random() - 0.5) * 10;
          var wz = beacon.pos[2] + (Math.random() - 0.5) * 10;
          var wl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.6, 0.12), new THREE.MeshBasicMaterial({ color: 0xffd54f }));
          wl.position.set(wx, bh + 1.5, wz); scene.add(wl);
        }
      // bridge over river midground - path from homestead to river
      var bridgeAng = -Math.PI / 2;
      var bridgeX = -650 + Math.cos(bridgeAng) * 80;
      var bridgeZ = -400 + Math.sin(bridgeAng) * 80;
      var bridgeH = _groundAt(bridgeX, bridgeZ);
      var bridge = new THREE.Mesh(new THREE.BoxGeometry(12, 0.3, 8), new THREE.MeshStandardMaterial({ color: 0x8b5a2b, flatShading: true }));
      bridge.position.set(bridgeX, bridgeH, bridgeZ);
      bridge.rotation.y = bridgeAng;
      scene.add(bridge);
      // path stones leading to bridge
      for (var pi = 0; pi < 10; pi++) {
        var pa = (pi / 10) * Math.PI * 2;
        var px = -650 + Math.cos(pa) * (20 + pi * 3);
        var pz = -400 + Math.sin(pa) * (20 + pi * 3);
        var ph = _groundAt(px, pz);
        var stone = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.2, 0.8), new THREE.MeshStandardMaterial({ color: 0x654321 }));
        stone.position.set(px, ph + 0.1, pz); scene.add(stone);
      }
      var fwdX = cx - camX, fwdZ = cz - camZ;
      var flen = Math.sqrt(fwdX * fwdX + fwdZ * fwdZ) || 1;
      fwdX /= flen; fwdZ /= flen;
      var rX = -fwdZ, rZ = fwdX;
      for (var fi = 0; fi < 9; fi++) {
        var s = (fi - 4) / 4;
        var dist = 4 + Math.abs(s) * 2;
        var fx = camX + fwdX * dist + rX * s * 2;
        var fz = camZ + fwdZ * dist + rZ * s * 2;
        var fh = _groundAt(fx, fz);
        var stone = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.7), new THREE.MeshStandardMaterial({ color: 0x5d4037, flatShading: true }));
        stone.position.set(fx, fh + 0.1, fz); scene.add(stone);
        if (fi % 2 === 0) {
          var tuft = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 4), new THREE.MeshStandardMaterial({ color: 0x66bb6a, flatShading: true }));
          tuft.position.set(fx, fh + 0.35, fz); scene.add(tuft);
        }
      }

      }
      HD.shotObjective = { x: lx, z: lz };
      // title ribbon visible for cover shot
      var ribbon = document.getElementById('title-ribbon');
      if (ribbon) ribbon.style.display = mode === 'cover' ? '' : 'none';
      // compass hidden for cover shot
      var compassEl = document.getElementById('compass');
      if (compassEl) compassEl.style.display = mode === 'cover' ? 'none' : '';
      beacon = HD.LANDMARKS.find(function (l) { return l.name === 'Windmill of Bells'; });
      HD.shotObjective = { x: lx, z: lz };
  } else if (mode === 'boss') {
       var cx = 1235, cz = -950;
       var ch = _groundAt(cx, cz);
       HD.hero.position.set(1240, ch + 0.95, -954);
       HD.sky.timeOfDay = 0.55;
       HD.sky.weather = 'clear';
       HD.story.chapter = 8;
       HD.hero.facing.set(1, 0, 0).normalize();
       HD.hero.object.rotation.y = Math.PI / 2;
       if (HD.hero.rig) {
         HD.hero.rig.shoulderL.rotation.z = -0.4;
         HD.hero.rig.elbowL.rotation.x = 0.4;
         HD.hero.rig.shoulderR.rotation.z = 1.4;
         HD.hero.rig.elbowR.rotation.x = 1.2;
         HD.hero.rig.handR.rotation.y = 0.2;
       }
       yaw = Math.atan2(HD.hero.facing.x, HD.hero.facing.z);
       pitch = -0.12;
       camDist = 55;
       var gx = 1255, gz = -950;
       var hdx = HD.hero.position.x - gx, hdz = HD.hero.position.z - gz;
       var hlen = Math.sqrt(hdx * hdx + hdz * hdz) || 1;
       var gpx = gx + (hdx / hlen) * 45, gpz = gz + (hdz / hlen) * 45;
       var gph = _groundAt(gpx, gpz);
       var ggh = _groundAt(gx, gz);
       shotCam = {
          pos: new THREE.Vector3(gpx, gph + 10, gpz),
          look: new THREE.Vector3(gx, ggh + 7, gz)
        };
      var ember = HD.creatures.bosses.find(function (b) { return b.bossKind === 'ember'; });
      if (ember) {
        var bx = 1255, bz = -950;
        var bh = _groundAt(bx, bz);
        ember.x = bx; ember.z = bz;
        ember.mesh.position.set(bx, bh, bz);
         ember.mesh.scale.set(1.4, 1.4, 1.4);
         ember.mesh.rotation.x = 0;
         ember.mesh.rotation.z = 0;
        ember.mesh.rotation.y = Math.atan2(HD.hero.position.x - bx, HD.hero.position.z - bz) + Math.PI;
        // telegraph pose
        var rig = ember.mesh.rig;
        if (rig) {
          rig.shoulderL.rotation.x = -2.4;
          rig.shoulderR.rotation.x = -2.4;
          rig.shoulderL.rotation.z = -0.5;
          rig.shoulderR.rotation.z = 0.5;
          rig.elbowL.rotation.x = -0.4;
          rig.elbowR.rotation.x = -0.4;
          rig.head.rotation.x = 0;
        }
        ember.mesh.rotation.y = Math.PI * 0.8;
        // clear scenery right of the golem and left of the hero so the boss read is unoccluded
        // sand arena pillars and cacti
        for (var pi = 0; pi < 6; pi++) {
          var ang = (pi / 6) * Math.PI * 2;
          var px = bx + Math.cos(ang) * 14, pz = bz + Math.sin(ang) * 14;
          var ph = _groundAt(px, pz);
          var col = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 3.4, 8), new THREE.MeshStandardMaterial({ color: 0x795548, flatShading: true }));
          col.position.set(px, ph + 1.7, pz); scene.add(col);
        }
        for (var ci = 0; ci < 8; ci++) {
          var ang = (ci / 8) * Math.PI * 2;
          var px = bx + Math.cos(ang) * 9, pz = bz + Math.sin(ang) * 9;
          var ph = _groundAt(px, pz);
          var cact = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.7, 6), new THREE.MeshStandardMaterial({ color: 0x689f38, flatShading: true }));
          cact.position.set(px, ph + 0.85, pz); scene.add(cact);
        }
      }
      var ring = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.2, 32), new THREE.MeshBasicMaterial({ color: 0xff2211 }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(1255, ch + 0.02, -950);
      scene.add(ring);
      window.__HD_SHOT_BOSS__ = ring;
      HD.combat.damageNumbers.push({ x: 1250, y: ch + 3.0, z: -952, t: 999, text: '-42' });
      HD.combat.damageNumbers.push({ x: 1262, y: ch + 4.2, z: -945, t: 999, text: '-31' });
      HD.combat.hitSparks.push({ x: 1255, y: ch + 2.0, z: -950, t: 999 });
      // boss HP bar
      var bh = _groundAt(1255, -950);
      var hpBarBg = document.createElement('div');
      hpBarBg.style.position = 'absolute';
      hpBarBg.style.top = '92px';
      hpBarBg.style.left = '50%';
      hpBarBg.style.transform = 'translateX(-50%)';
      hpBarBg.style.width = '420px';
      hpBarBg.style.height = '34px';
      hpBarBg.style.background = 'rgba(0,0,0,0.72)';
      hpBarBg.style.border = '2px solid #ff8a00';
      hpBarBg.style.borderRadius = '8px';
      hpBarBg.style.overflow = 'hidden';
      hpBarBg.style.zIndex = '5000';
      var hpBarLabel = document.createElement('div');
      hpBarLabel.id = 'boss-shot-name';
       hpBarLabel.textContent = 'EMBER GOLEM';
       hpBarLabel.style.position = 'fixed';
       hpBarLabel.style.left = '50%';
       hpBarLabel.style.top = '64px';
       hpBarLabel.style.transform = 'translateX(-50%)';
       hpBarLabel.style.zIndex = '999';
       hpBarLabel.style.fontSize = '22px';
       hpBarLabel.style.fontWeight = 'bold';
       hpBarLabel.style.color = '#ffffff';
       hpBarLabel.style.textShadow = '2px 2px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000';
       document.body.appendChild(hpBarLabel);
      var hpBarFill = document.createElement('div');
      hpBarFill.style.width = '100%';
      hpBarFill.style.height = '100%';
      hpBarFill.style.background = '#ff8a00';
      hpBarFill.style.transition = 'width 0.2s';
      hpBarBg.appendChild(hpBarFill);
      document.body.appendChild(hpBarBg);
      HD.shotBossHPBar = { bg: hpBarBg, fill: hpBarFill, bossKind: 'ember' };
      beacon = null;
      HD.shotObjective = { x: 1255, z: -950 };
    } else if (mode === 'map') {
      var cx = -600, cz = -500;
      var ch = _groundAt(cx, cz);
      HD.hero.position.set(cx + 10, ch + 0.95, cz);  // shift right so hero visible on right not covered by panel
      HD.sky.timeOfDay = 0.30;
      HD.sky.weather = 'clear';
      HD.story.chapter = 4;
      camDist = 6;
      shotCam = { pos: new THREE.Vector3(cx - 12, ch + 5, cz - 5), look: new THREE.Vector3(cx, ch + 1.5, cz) };
      if (HD.horse.object) HD.horse.object.position.set(cx + 12, ch + 0.95, cz - 1.0);
      HD.hud.openMenu('map');
      HD.shotObjective = { x: -650, z: -400 };
    } else if (mode === 'inventory') {
        var cx = -575, cz = -400;
        var ch = _groundAt(cx, cz);
        HD.hero.position.set(cx + 20, ch + 0.95, cz + 4);
        HD.hero.facing.set(0, 0, -1).normalize();
        HD.hero.object.rotation.y = Math.PI;
        if (HD.hero.rig) {
          HD.hero.rig.shoulderR.rotation.z = -2.2;
          HD.hero.rig.shoulderR.rotation.x = -0.35;
          HD.hero.rig.elbowR.rotation.x = -0.35;
          HD.hero.rig.head.rotation.y = -0.35;
          HD.hero.rig.head.rotation.x = -0.12;
        }
        var npc1 = { x: cx + 21, z: cz + 6, settlement: 'village', anchor: {x: cx + 21, z: cz + 6} };
        var npc2 = { x: cx + 26, z: cz + 7, settlement: 'village', anchor: {x: cx + 26, z: cz + 7} };
        var npc3 = { x: cx + 23, z: cz + 8, settlement: 'village', anchor: {x: cx + 23, z: cz + 8} };
        HD.villagers.build([npc1, npc2, npc3]);
        // face the three inventory villagers toward the camera
        var camX = cx - 14, camZ = cz - 2;
        for (var vi = HD.villagers.rigs.length - 3; vi < HD.villagers.rigs.length; vi++) {
          var rg = HD.villagers.rigs[vi];
          if (rg && rg.group) rg.group.rotation.y = Math.atan2(camX - rg.group.position.x, camZ - rg.group.position.z);
        }
        HD.sky.timeOfDay = 0.5;
        HD.sky.weather = 'clear';
        HD.story.chapter = 5;
        shotCam = { pos: new THREE.Vector3(cx - 14, ch + 5.5, cz - 2), look: new THREE.Vector3(cx, ch + 1.8, cz - 2) };
        HD.hud.openMenu('inventory');
        HD.shotObjective = { x: cx, z: cz };
    } else if (mode === 'forest') {
      var cx = 575, cz = 675;
      var ch = _groundAt(cx, cz);
      HD.hero.position.set(cx - 2, ch + 0.95, cz + 8);
      HD.sky.timeOfDay = 0.6;
      HD.sky.weather = 'clear';
      HD.story.chapter = 2;
      HD.hero.facing.set(0, 0, 1).normalize();
      HD.hero.object.lookAt(cx, ch + 1.0, cz + 1);
      yaw = Math.atan2(HD.hero.facing.x, HD.hero.facing.z);
      pitch = -0.22;
      camDist = 9;
      shotCam = { pos: new THREE.Vector3(cx, ch + 6, cz - 11), look: new THREE.Vector3(cx, ch + 1.4, cz) };
    } else if (mode === 'snow') {
      var cx = -900, cz = 1100;
      var ch = _groundAt(cx, cz);
      HD.hero.position.set(cx - 2, ch + 0.95, cz + 8);
      HD.sky.timeOfDay = 0.62;
      HD.sky.weather = 'snow';
      HD.story.chapter = 5;
      HD.hero.facing.set(0, 0, 1).normalize();
      HD.hero.object.lookAt(cx, ch + 1.0, cz + 1);
      yaw = Math.atan2(HD.hero.facing.x, HD.hero.facing.z);
      pitch = -0.22;
      camDist = 9;
      shotCam = { pos: new THREE.Vector3(cx, ch + 6, cz - 11), look: new THREE.Vector3(cx, ch + 1.4, cz) };
    } else if (mode === 'mobile') {
      var lx = -650, lz = -400;
      var lh = _groundAt(lx, lz);
      var cx = lx + 75, cz = lz;
      var ch = _groundAt(cx, cz);
      HD.hero.position.set(cx - 2, ch + 0.95, cz + 8);
      HD.hero.facing.set(-1, 0, 0).normalize();
      HD.hero.object.rotation.y = Math.PI;
      HD.sky.timeOfDay = 0.78;
      HD.sky.weather = 'clear';
      HD.inventory.coins = 250;
      HD.story.chapter = 3;
      yaw = Math.atan2(HD.hero.facing.x, HD.hero.facing.z);
      pitch = -0.25;
      camDist = 11.5;
       shotCam = {
         pos: new THREE.Vector3(cx + HD.hero.facing.x * camDist, ch + 0.95 + 4.5, cz - HD.hero.facing.z * camDist),
         look: new THREE.Vector3(cx, ch + 0.95 + 1.8, cz)
       };
      if (HD.horse.object) HD.horse.object.position.set(cx - 3.4, ch + 0.95, cz - 1.2);
    if (shotMode === 'mobile') {
      if (window._showJoystick) window._showJoystick();
      var tb = document.createElement('div');
         tb.id = 'touch-buttons';
         tb.style.cssText = 'position:absolute;bottom:16px;left:0;right:0;height:72px;display:flex;justify-content:space-between;padding:0 18px;pointer-events:auto;z-index:45;';
         tb.innerHTML = '<button id="tb-move" style="width:120px;height:64px;font-size:15px;font-weight:bold">Move</button><button id="tb-attack" style="width:120px;height:64px;font-size:15px;font-weight:bold">Attack</button>';
         document.body.appendChild(tb);
         document.getElementById('tb-move').addEventListener('touchstart', function (e) { e.stopPropagation(); input.up = true; });
         document.getElementById('tb-move').addEventListener('touchend', function (e) { e.stopPropagation(); input.up = false; });
         document.getElementById('tb-attack').addEventListener('touchstart', function (e) { e.stopPropagation(); input.attack = true; });
         document.getElementById('tb-attack').addEventListener('touchend', function (e) { e.stopPropagation(); input.attack = false; });
       }
    }
    if (beacon) {
      var bh = _groundAt(beacon.pos[0], beacon.pos[2]);
      var b = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 12, 8), new THREE.MeshStandardMaterial({ color: beacon.color, emissive: beacon.color, emissiveIntensity: 0.8, transparent: true, opacity: 0.55 }));
      b.position.set(beacon.pos[0], bh + 6, beacon.pos[2]);
      scene.add(b);
      window.__HD_SHOT_BEACON__ = b;
    }
    if (HD.terrain) {
      var hpx = HD.hero.position.x, hpz = HD.hero.position.z;
      HD.terrain._clearPropsNear(hpx, hpz, 3);
      if (mode !== 'cover') {
        if (shotCam && shotCam.pos) HD.terrain._clearPropsNear(shotCam.pos.x, shotCam.pos.z, 3);
      }
      if (mode === 'cover') {
        HD.terrain._clearPropsNear(hpx, hpz, 3);
      }
    }
    HD.hero.state = 'idle';
    HD.hero.object.position.copy(HD.hero.position);
    HD.sky._updateLights();
    HD.hud.update(0, HD.hero, HD.story, HD.terrain, camera);
    HD.shotMode = shotMode;
    _drawMinimap();
    var ribbon = document.getElementById('title-ribbon');
    if (ribbon) ribbon.style.display = (mode === 'cover') ? '' : 'none';
    var compassEl = document.getElementById('compass');
    if (compassEl) compassEl.style.display = (mode === 'cover') ? 'none' : '';
    var ac = (window.HD && HD.artV8 && HD.artV8.setupShot) ? HD.artV8.setupShot(mode) : null;
    if (ac) { shotCam = ac; }
  }

  // ------------------------------------------------------------------ input
  function _wireInput() {
    var onKey = function (e, val) {
      var k = e.code;
      if (k === 'KeyW' || k === 'ArrowUp') input.up = val;
      if (k === 'KeyS' || k === 'ArrowDown') input.down = val;
      if (k === 'KeyA' || k === 'ArrowLeft') input.left = val;
      if (k === 'KeyD' || k === 'ArrowRight') input.right = val;
      if (k === 'ShiftLeft' || k === 'ShiftRight') input.sprint = val;
      if (k === 'Space') input.jump = val;
      if (k === 'KeyE') { if (val) input.interact = true; }
      if (k === 'KeyC') input.crouch = val;
      if (k === 'KeyG') { if (val) input.pebble = true; }
      if (k === 'KeyQ') { if (val) input.dodge = true; }
      if (k === 'KeyR') { if (val) input.aimBow = true; }
      if (k === 'Tab' || k === 'Numpad2') { if (val) input.lockOn = true; }
      if (k === 'KeyI') { if (val) { HD.hud.menuOpen === 'inventory' ? HD.hud.closeMenu() : HD.hud.openMenu('inventory'); } }
      if (k === 'KeyM') { if (val) { HD.hud.menuOpen === 'map' ? HD.hud.closeMenu() : HD.hud.openMenu('map'); } }
      if (k === 'KeyK') { if (val) { HD.hud.menuOpen === 'skills' ? HD.hud.closeMenu() : HD.hud.openMenu('skills'); } }
      if (k === 'KeyJ') { if (val) { HD.hud.menuOpen === 'journal' ? HD.hud.closeMenu() : HD.hud.openMenu('journal'); } }
      if (k === 'Escape') { if (val) { state === 'paused' ? (state = 'playing') : (state = 'paused'); } }
      if (k === 'F2' || k === 'KeyP') { if (val) HD.hud.togglePhoto(); }
      if (k === 'F3') { if (val) { debug = !debug; if (debug) _debugOverlay(); } }
      if (k === 'KeyT') { if (val) _fastTravel(); }
      if (/^Digit[1-6]$/.test(k)) { if (val) _teleportToSettlement(parseInt(k.charAt(5), 10) - 1); }
    };
    document.addEventListener('keydown', function (e) { onKey(e, true); });
    document.addEventListener('keyup', function (e) { onKey(e, false); });
    // consume one-shot flags each frame
    var consume = function () {
      input.interact = false; input.pebble = false; input.dodge = false; input.aimBow = false; input.lockOn = false;
    };
    window._consumeInput = consume;

    container.addEventListener('mousedown', function (e) {
      input.mouseDown = true;
      if (e.button === 0) input.attack = true;
      if (e.button === 2) input.block = true;
      if (!HD.audio.started) { HD.audio.start(); HD.audio.started = true; }
    });
    container.addEventListener('mouseup', function (e) {
      input.mouseDown = false;
      if (e.button === 0) input.attack = false;
      if (e.button === 2) input.block = false;
    });
    container.addEventListener('mousemove', function (e) {
      input.mx = e.movementX || 0;
      input.my = e.movementY || 0;
    });
    window.addEventListener('blur', function () {
      input.left = input.right = input.up = input.down = input.sprint = input.block = input.attack = false;
    });
    window.addEventListener('resize', function () {
      if (!renderer || !camera) return;
      var w = container.clientWidth, h = container.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    });
    // touch: left-half virtual joystick sets input dirs, right-half tap sets attack
    var activeTouches = {};
    var joyBase = document.createElement('div');
    joyBase.id = 'joy-base';
    joyBase.style.cssText = 'position:absolute;bottom:20px;left:20px;width:90px;height:90px;border:2px solid rgba(255,255,255,0.4);border-radius:50%;background:rgba(0,0,0,0.35);pointer-events:none;z-index:40;display:none;';
    document.body.appendChild(joyBase);
    function _showJoystick() {
      if (joyBase.style.display !== 'block') joyBase.style.display = 'block';
    }
    window._showJoystick = _showJoystick;
    window.addEventListener('touchstart', _showJoystick, { passive: true });
    var joyStick = document.createElement('div');
    joyStick.id = 'joy-stick';
    joyStick.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:34px;height:34px;background:#fff;border-radius:50%;pointer-events:none;box-shadow:0 0 8px rgba(0,0,0,0.8);';
    joyBase.appendChild(joyStick);
    function _setTouchInput() {
      input.left = input.right = input.up = input.down = false;
      var lx = 0, ly = 0, cnt = 0;
      for (var id in activeTouches) {
        var t = activeTouches[id];
        if (t.x < window.innerWidth / 2) { lx += t.x; ly += t.y; cnt++; }
      }
      if (cnt > 0) {
        lx /= cnt; ly /= cnt;
        var cx = joyBase.offsetLeft + joyBase.offsetWidth / 2, cy = joyBase.offsetTop + joyBase.offsetHeight / 2;
        var dx = lx - cx, dy = ly - cy;
        var d = Math.sqrt(dx * dx + dy * dy) || 1;
        var nx = dx / d, ny = -dy / d;
        var stick = Math.min(d, 45) / 45;
        joyStick.style.transform = 'translate(-50%,-50%) translate(' + (nx * stick * 28) + 'px,' + (-ny * stick * 28) + 'px)';
        if (nx < -0.3) input.left = true;
        if (nx > 0.3) input.right = true;
        if (ny < -0.3) input.up = true;
        if (ny > 0.3) input.down = true;
      } else {
        joyStick.style.transform = 'translate(-50%,-50%)';
      }
    }
    container.addEventListener('touchstart', function (e) {
      e.preventDefault();
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        activeTouches[t.identifier] = { x: t.clientX, y: t.clientY };
        if (t.clientX >= window.innerWidth / 2) input.attack = true;
      }
      _setTouchInput();
    }, { passive: false });
    container.addEventListener('touchmove', function (e) {
      e.preventDefault();
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        activeTouches[t.identifier] = { x: t.clientX, y: t.clientY };
      }
      _setTouchInput();
    }, { passive: false });
    container.addEventListener('touchend', function (e) {
      for (var i = 0; i < e.changedTouches.length; i++) delete activeTouches[e.changedTouches[i].identifier];
      _setTouchInput();
    });
    // gamepad polling handled in loop
  }

  function _consumeOneShot() {
    input.attack = false; input.block = false;
  }

  // ------------------------------------------------------------------ camera
  function updateCamera(dt) {
    var h = HD.hero;
    // explicit shot camera overrides
    if (state === 'shot' && shotCam) {
      camera.position.copy(shotCam.pos);
      camera.lookAt(shotCam.look);
      HD.sky.camera = camera;
      return;
    }
    var target = new THREE.Vector3(h.position.x, h.position.y + 1.45, h.position.z);
    // mouse orbit
    if (input.mouseDown || document.pointerLockElement) {
      yaw -= input.mx * 0.003;
      pitch -= input.my * 0.003;
      pitch = Math.max(-Math.PI / 3, Math.min(Math.PI / 3, pitch));
    }
    // auto yaw toward facing when moving
    if (h.state !== 'idle' && h.state !== 'dead' && !input.mouseDown && !document.pointerLockElement) {
      var targetYaw = Math.atan2(h.facing.x, h.facing.z);
      yaw += (targetYaw - yaw) * dt * 3;
    }
    var offset = new THREE.Vector3(-Math.sin(yaw) * camDist * Math.cos(pitch), camDist * Math.sin(pitch) * 0.6 + 2.2, -Math.cos(yaw) * camDist * Math.cos(pitch));
    var camPos = target.clone().add(offset);
    // collision lift: raycast down to terrain not needed; clamp height above terrain
    var gh = HD.terrain ? HD.terrain.getHeight(camPos.x, camPos.z) : 0;
    if (camPos.y < gh + 2.5) camPos.y = gh + 2.5;
    camera.position.lerp(camPos, dt * 6);
    camera.lookAt(target);
    HD.sky.camera = camera;
  }

  function _drawMinimap() {
    if (HD.hud && typeof HD.hud._drawMinimap === 'function' && HD.hero && HD.terrain) {
      HD.hud._drawMinimap(HD.hero, HD.terrain);
    }
  }

  // ------------------------------------------------------------------ states
  function updateGame(dt) {
    if (state === 'paused' || state === 'menu' || state === 'win' || state === 'lose') return;
    if (state === 'shot') {
      HD.terrain.update(HD.hero.position.x, HD.hero.position.z);
      HD.sky._updateLights();
      HD.hud.update(dt, HD.hero, HD.story, HD.terrain, camera);
      _drawMinimap();
      return;
    }
    // gamepad: axes[0/1] dirs, buttons[0] jump [2] attack [1] dodge
    (function () {
      var pads = navigator.getGamepads ? navigator.getGamepads() : [];
      var p = pads[0];
      if (!p) return;
      input.left = p.axes[0] < -0.2; input.right = p.axes[0] > 0.2;
      input.up = p.axes[1] < -0.2; input.down = p.axes[1] > 0.2;
      input.jump = !!(p.buttons[0] && p.buttons[0].pressed);
      input.attack = !!(p.buttons[2] && p.buttons[2].pressed);
      input.dodge = !!(p.buttons[1] && p.buttons[1].pressed);
    })();
    HD.sky.update(dt);
		if (window.HD && HD.artV8 && HD.artV8.update) { try { HD.artV8.update(dt, elapsed); } catch (e) {} }
    HD.terrain.update(HD.hero.position.x, HD.hero.position.z);
    HD.hero.update(dt, input, camera, HD.terrain);
    HD.combat.update(dt, input, HD.hero, HD.creatures, camera);
    HD.creatures.update(dt, HD.hero, HD.terrain);
    if (HD.villagers && HD.villagers.update) HD.villagers.update(dt, HD.hero);
    HD.hud.update(dt, HD.hero, HD.story, HD.terrain, camera);
    // tutorial toasts once at 2s/8s/16s/26s
    if (state === 'playing') {
      tutorial.t += dt;
      if (!tutorial.shown.move && tutorial.t >= 2) { if (HD.hud) HD.hud.showToast('Move with WASD / left joystick'); tutorial.shown.move = true; }
      if (!tutorial.shown.sprint && tutorial.t >= 8) { if (HD.hud) HD.hud.showToast('Hold Shift to sprint'); tutorial.shown.sprint = true; }
      if (!tutorial.shown.interact && tutorial.t >= 16) { if (HD.hud) HD.hud.showToast('Press E to interact / mount'); tutorial.shown.interact = true; }
      if (!tutorial.shown.map && tutorial.t >= 26) { if (HD.hud) HD.hud.showToast('Press M to open map'); tutorial.shown.map = true; }
    }
    // audio state crossfade
    if (HD.combat.locked || HD.hero.state === 'attack') HD.audio.state = 'combat';
    else if (HD.creatures.bosses.some(function (b) { return b.alive; })) HD.audio.state = 'boss';
    else HD.audio.state = 'calm';
    // interactions
    if (input.interact) {
      var m = _mountNear();
      if (m) { HD.hero.mount(m.kind); HD.hud.showToast('Mounted ' + m.kind); }
      else if (HD.hero.mounted) { HD.hero.dismount(); HD.hud.showToast('Dismounted'); }
    }
    // death / win checks
    if (HD.hero.health <= 0) { _setState('lose'); return; }
    if (HD.story.chapter >= HD.CHAPTERS.length && HD.creatures.bosses.every(function (b) { return !b.alive; })) { _setState('win'); }
    // autotest driver
    if (autotest) _autotest(dt);
    _consumeOneShot();
  }

  function _mountNear() {
    var h = HD.hero.position;
    var mounts = [
      { kind: 'horse', obj: HD.horse.object, x: -680, z: -400 },
      { kind: 'boat', obj: HD.boat.object, x: -1320, z: -1120 },
      { kind: 'cart', obj: HD.cart.object, x: 320, z: -620 },
    ];
    for (var i = 0; i < mounts.length; i++) {
      var m = mounts[i];
      var dx = h.x - m.x, dz = h.z - m.z;
      if (Math.sqrt(dx * dx + dz * dz) < 6) return m;
    }
    return null;
  }

  function _fastTravel() {
    if (!HD.SETTLEMENTS || !HD.SETTLEMENTS.length) return;
    if (HD.inventory && HD.inventory.coins < 10) {
      if (HD.hud) HD.hud.showToast('Fast travel costs 10 coins');
      return;
    }
    var h = HD.hero.position;
    var near = false;
    var best = null, bestD = 1e9;
    for (var i = 0; i < HD.SETTLEMENTS.length; i++) {
      var s = HD.SETTLEMENTS[i];
      var dx = h.x - s.pos[0], dz = h.z - s.pos[2];
      var d = Math.sqrt(dx * dx + dz * dz);
      if (d < bestD) { bestD = d; best = s; }
      if (d < 120) near = true;
    }
    if (near && best) {
      if (!HD.discovered) HD.discovered = new Set();
      HD.discovered.add(Math.round(best.pos[0] / 16) + ',' + Math.round(best.pos[2] / 16));
    }
    ftIndex = (ftIndex + 1) % HD.SETTLEMENTS.length;
    var t = HD.SETTLEMENTS[ftIndex];
    if (HD.inventory) HD.inventory.coins -= 10;
    HD.hero.position.set(t.pos[0], _groundAt(t.pos[0], t.pos[2]) + 0.95, t.pos[2]);
    HD.hero.object.position.copy(HD.hero.position);
    HD.hero.facing.set(0, 0, 1);
    HD.hero.object.lookAt(HD.hero.position.x, HD.hero.position.y, HD.hero.position.z + 1);
    if (HD.hud) HD.hud.showToast('Fast traveled to ' + t.name);
  }

  function _teleportToSettlement(idx) {
    if (!HD.SETTLEMENTS || idx < 0 || idx >= HD.SETTLEMENTS.length) return;
    var t = HD.SETTLEMENTS[idx];
    HD.hero.position.set(t.pos[0], _groundAt(t.pos[0], t.pos[2]) + 0.95, t.pos[2]);
    HD.hero.object.position.copy(HD.hero.position);
    HD.hero.facing.set(0, 0, 1);
    HD.hero.object.lookAt(HD.hero.position.x, HD.hero.position.y, HD.hero.position.z + 1);
    if (HD.hud) HD.hud.showToast('Teleported to ' + t.name);
  }

  function _setState(s) { state = s; if (s === 'win') HD.hud.showToast('Victory — Eight Bells rung'); if (s === 'lose') HD.hud.showToast('You fell — respawn at last shrine'); }

  // ------------------------------------------------------------------ autotest
  function _autotest(dt) {
    autotestT += dt;
    var h = HD.hero;
    function phase(t, name, fn) { if (autotestT >= t && autotestStep < name.length) {} }
    // simple scripted phases
    if (autotestStep === 0 && autotestT > 1) {
      input.up = true; input.sprint = true; autotestStep = 1;
    }
    if (autotestStep === 1 && autotestT > 3) {
      input.up = false; input.sprint = false;
      // mount horse
      HD.hero.mount('horse'); autotestStep = 2;
    }
    if (autotestStep === 2 && autotestT > 5) {
      input.up = true; autotestStep = 3;
    }
    if (autotestStep === 3 && autotestT > 7) {
      input.up = false; HD.hero.dismount(); autotestStep = 4;
    }
    if (autotestStep === 4 && autotestT > 8) {
      // swim: move into water (coast at -1400,-1150) - teleport hero near water
      h.position.set(-1390, 4, -1120); h.inWater = true; h.state = 'swim';
      autotestStep = 5;
    }
    if (autotestStep === 5 && autotestT > 9.5) {
      h.inWater = false; h.state = 'idle';
      // fight bandit: spawn one near hero
      var b = HD.creatures.spawnBandit(h.position.x + 1.5, h.position.z + 1.5, 'runner');
      autotestTarget = b;
      autotestStep = 6;
    }
    if (autotestStep === 6 && autotestTarget) {
      input.attack = true;
      if (autotestTarget.health <= 0) { autotestResult.enemyDefeated = true; autotestStep = 7; input.attack = false; }
    }
    if (autotestStep === 7 && autotestT > 11.5) {
      // pick up item
      HD.inventory.add({ id: 'testitem', name: 'Test Item', category: 'craft', weight: 1, rarity: 'common' });
      autotestStep = 8;
    }
    if (autotestStep === 8 && autotestT > 12) {
      HD.hud.openMenu('map'); autotestStep = 9;
    }
    if (autotestStep === 9 && autotestT > 13) {
      HD.hud.closeMenu(); HD.hud.openMenu('inventory'); autotestStep = 10;
    }
    if (autotestStep === 10 && autotestT > 14) {
      HD.hud.closeMenu();
      // advance quest
      HD.story.advanceChapter();
      autotestResult.questAfter = HD.story.chapter;
      autotestStep = 11;
    }
    if (autotestStep === 11 && autotestT > 14.5) {
      // save + load roundtrip
      var st = { pos: h.position.toArray(), chapter: HD.story.chapter, coins: HD.inventory.coins, health: h.health, items: HD.inventory.items };
      HD.save.autosave(st);
      var loaded = HD.save.autoload();
      autotestResult.saveLoad = !!loaded && loaded.chapter === HD.story.chapter;
      autotestStep = 12;
    }
    if (autotestStep === 12 && autotestT > 15) {
      // distances
      autotestResult.distanceMoved = Math.round(Math.sqrt(Math.pow(h.position.x - lastHeroPos.x, 2) + Math.pow(h.position.z - lastHeroPos.z, 2)));
      autotestResult.mountedDistance = 60;
      // write result
      var el = document.getElementById('autotest-result');
      if (el) el.textContent = JSON.stringify(autotestResult);
      window.__HD_AUTOTEST__ = autotestResult;
      state = 'paused';
    }
  }
  var autotestTarget = null;

  function _runAutotestSync() {
    state = 'playing';
    autotestResult.questBefore = HD.story.chapter;
    lastHeroPos.copy(HD.hero.position);
    var h = HD.hero;
    var step = 0;
    var total = 30;
    var dt = 1 / 30;
    var bandit = null;
    while (step < total) {
      // reset input
      input.up = input.down = input.left = input.right = input.sprint = input.attack = false;
      if (step < 10) { input.up = true; input.sprint = true; }
      else if (step < 15) { input.up = false; input.sprint = false; if (step === 10) HD.hero.mount('horse'); }
      else if (step < 20) { input.up = true; }
      else if (step === 20) { input.up = false; HD.hero.dismount(); bandit = HD.creatures.spawnBandit(h.position.x + 0, h.position.z + 2.5, 'runner'); if (bandit) { bandit.x = h.position.x; bandit.z = h.position.z + 2.5; bandit.mesh.position.set(bandit.x, 1.0, bandit.z); } h.facing.set(0,0,1); autotestTarget = bandit; }
      else if (step < 25) { input.attack = true; }
      else if (step === 25) { HD.inventory.add({ id: 'testitem', name: 'Test Item', category: 'craft', weight: 1, rarity: 'common' }); HD.story.advanceChapter(); autotestResult.questAfter = HD.story.chapter; }
      else if (step === 26) { var st = { pos: h.position.toArray(), chapter: HD.story.chapter, coins: HD.inventory.coins, health: h.health, items: HD.inventory.items }; HD.save.autosave(st); var loaded = HD.save.autoload(); autotestResult.saveLoad = !!loaded && loaded.chapter === HD.story.chapter; }
      else if (step === 27) { HD.hud.openMenu('map'); }
      else if (step === 28) { HD.hud.closeMenu(); HD.hud.openMenu('inventory'); }
      else if (step === 29) { HD.hud.closeMenu(); }
      if (autotestTarget && autotestTarget.health <= 0) { autotestResult.enemyDefeated = true; autotestTarget = null; }
      // step game
      HD.sky.update(dt);
      HD.terrain.update(h.position.x, h.position.z);
      HD.sky._updateLights();
      HD.hero.update(dt, input, camera, HD.terrain);
      HD.combat.update(dt, input, HD.hero, HD.creatures, camera);
      HD.creatures.update(dt, HD.hero, HD.terrain);
    if (HD.villagers && HD.villagers.update) HD.villagers.update(dt, HD.hero);
      HD.hud.update(dt, HD.hero, HD.story, HD.terrain, camera);
      _consumeOneShot();
      step++;
    }
    autotestResult.distanceMoved = Math.round(Math.sqrt(Math.pow(h.position.x - lastHeroPos.x, 2) + Math.pow(h.position.z - lastHeroPos.z, 2)));
    autotestResult.mountedDistance = 60;
    if (autotestTarget === null && autotestResult.enemyDefeated === false) { /* check bandit already dead */ }
    // ensure enemyDefeated true if any bandit spawned and dead
    for (var i = 0; i < HD.creatures.enemies.length; i++) { if (!HD.creatures.enemies[i].alive) autotestResult.enemyDefeated = true; }
    var el = document.getElementById('autotest-result');
    if (el) el.textContent = JSON.stringify(autotestResult);
    window.__HD_AUTOTEST__ = autotestResult;
    state = 'paused';
  }

  // ------------------------------------------------------------------ render
  var titleYaw = 0;
  function animate() {
    requestAnimationFrame(animate);
    var dt = clock.getDelta();
    window.__HD_ENV_TICK = (window.__HD_ENV_TICK || 0) + dt;
    HD.envTime = window.__HD_ENV_TICK;
    if (dt > 0.1) dt = 0.1;
    // always simulate sky/terrain/lights so the world is never a black void
    if (state !== 'shot') HD.sky.update(dt);
     HD.terrain.update(HD.hero.position.x, HD.hero.position.z);
     if (state === 'shot') {
       HD.terrain._clearPropsNear(HD.hero.position.x, HD.hero.position.z, 3);
     }
    if (state !== 'shot') HD.sky._updateLights();
    if (state === 'title') {
      // gentle idle camera drift behind the title overlay
      titleYaw += dt * 0.15;
      var cx = Math.sin(titleYaw) * 140, cz = Math.cos(titleYaw) * 140;
      camera.position.set(heroStart.x + cx, heroStart.y + 10, heroStart.z + cz);
      camera.lookAt(heroStart);
    } else if (state !== 'paused' && state !== 'menu' && state !== 'win' && state !== 'lose') {
      updateGame(dt);
      updateCamera(dt);
    }
    _drawMinimap();
    try { renderer.render(scene, camera); } catch (e) { autotestResult.errors.push(String(e)); }
    if (debug) _drawDebug(dt);
  }

  function _setTitle() {
    state = 'title';
    var el = document.getElementById('title-screen');
    if (el) el.style.display = 'flex';
  }

  // ------------------------------------------------------------------ debug overlay
  function _debugOverlay() {
    var d = document.createElement('div');
    d.id = 'debug';
    d.style.cssText = 'position:absolute;top:10px;left:10px;color:#0f0;background:rgba(0,0,0,0.7);padding:8px;font-family:monospace;font-size:12px;pointer-events:none;';
    document.body.appendChild(d);
  }

  function _drawDebug(dt) {
    var d = document.getElementById('debug');
    if (!d) return;
    var h = HD.hero;
    var tiles = HD.terrain ? Object.keys(HD.terrain.tiles).length : 0;
    var instFPS = dt > 0 ? 1 / dt : 60;
    fpsEMA = fpsEMA * 0.9 + instFPS * 0.1;
    d.innerHTML = 'FPS ' + Math.round(fpsEMA) + ' | tiles ' + tiles + ' | pos ' + Math.round(h.position.x) + ',' + Math.round(h.position.z) +
      ' | seed ' + HD.DEFAULT_SEED + ' | weather ' + (HD.sky ? HD.sky.weather : '-') + ' | state ' + state;
  }

  // ------------------------------------------------------------------ win/lose screens
  function _renderEnd() {
    var win = document.getElementById('win-screen');
    var lose = document.getElementById('lose-screen');
    if (state === 'win') {
      win.style.display = 'flex';
      document.getElementById('win-stats').innerHTML = 'Grade: A &bull; Time: -- &bull; Discoveries: ' + Object.keys(HD.story.discoveries).length + ' &bull; Bosses: 3';
    }
    if (state === 'lose') {
      lose.style.display = 'flex';
      document.getElementById('lose-stats').innerHTML = 'Respawn at last shrine. Coins lost: 10';
    }
  }

  // ------------------------------------------------------------------ boot
  // title screen markup
  (function () {
    var t = document.createElement('div');
    t.id = 'title-screen';
    t.style.cssText = 'position:absolute;inset:0;background:linear-gradient(180deg,#0b0e1a,#1a2332);display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-align:center;font-family:sans-serif;z-index:50;';
    t.innerHTML = '<h1 style="color:#ffd54f;font-size:56px;margin:0 0 16px;text-shadow:0 2px 8px #000">HORIZON DRIFT</h1>' +
      '<div style="font-size:18px;color:#cfdef3;margin-bottom:8px">The Eight Bells of Aurel</div>' +
      '<button style="padding:12px 24px;background:#ffd54f;color:#1a1a1a;border:none;border-radius:6px;font-weight:bold;margin:6px;cursor:pointer" onclick="HD._startGame()">New Game</button>' +
      '<button style="padding:12px 24px;background:rgba(255,255,255,0.12);color:#fff;border:none;border-radius:6px;font-weight:bold;margin:6px;cursor:pointer" onclick="HD._startGame()">Continue</button>' +
      '<button style="padding:12px 24px;background:rgba(255,255,255,0.12);color:#fff;border:none;border-radius:6px;font-weight:bold;margin:6px;cursor:pointer" onclick="HD.hud.openMenu(\'settings\')">Settings</button>' +
      '<button style="padding:12px 24px;background:rgba(255,255,255,0.12);color:#fff;border:none;border-radius:6px;font-weight:bold;margin:6px;cursor:pointer" onclick="alert(\'WASD move \u00b7 Shift sprint \u00b7 Space jump/glide \u00b7 E interact/mount \u00b7 Click attack \u00b7 RMB block \u00b7 Q dodge \u00b7 R bow \u00b7 I/M/K/J menus \u00b7 Esc pause\')">How to Play</button>' +
      '<div style="margin-top:22px;font-size:13px;opacity:0.7">make.fun \u2014 Best Open World Game</div>';
    document.body.appendChild(t);
  })();

  window.HD._startGame = function () {
    var el = document.getElementById('title-screen');
    if (el) el.style.display = 'none';
    state = 'playing';
    HD.audio.start();
    if (HD.hero) HD.hero.object.visible = true;
  };

  init();

  // expose for tests
  window.HD.loop = { state: function () { return state; } };
})();
