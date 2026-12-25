// sky-and-weather.js — day-night cycle, sun/moon/stars, weather system,
// drifting clouds, birds, fireflies, falling leaves, dust, fog tint.

var HD = window.HD || (window.HD = {});

(function () {
  var THREE = window.THREE;

  HD.sky = {
    scene: null,
    camera: null,
    light: null,
    hemi: null,
    sun: null,
    moon: null,
    starField: null,
    cloudGroup: null,
    birdGroup: null,
    lifeGroup: null,
    timeOfDay: 0.25, // 0..1, 0.25 dawn, 0.5 noon, 0.75 dusk, 1 night
    dayLength: 480,  // seconds per full day
    weather: 'clear',
    weatherTarget: 'clear',
    weatherTimer: 0,
    temperature: 20,
    fog: null,
    stars: [],
    birds: [],
    fireflies: [],
    leaves: [],
    dust: [],
    init: function (scene, camera) {
      this.scene = scene;
      this.camera = camera;
      this._buildLights();
      this._setFog(this.timeOfDay, this.weather);
      this._buildStars();
      this._buildClouds();
      this._buildBirds();
      this._buildLifeParticles();
      this._buildVignette();
      scene.add(camera);
      this._buildSkyDome();
    },
    _skyPalette: function (t) {
      var top, bot;
      if (t > 0.68 && t < 0.83) {
        top = new THREE.Color(0x2b4a7a);
        bot = new THREE.Color(0xff9a3c);
      } else if (t >= 0.83 || t < 0.22) {
        top = new THREE.Color(0x0b0e1a);
        bot = new THREE.Color(0x05070d);
      } else if (t < 0.4) {
        var d = (t - 0.22) / 0.18;
        top = new THREE.Color(0x2a1a3a).lerp(new THREE.Color(0x3a7bd5), d);
        bot = new THREE.Color(0x1a1022).lerp(new THREE.Color(0xcfe8ff), d);
      } else {
        top = new THREE.Color(0x3a7bd5);
        bot = new THREE.Color(0xcfe8ff);
        if (this.weather === 'sandstorm') {
          top = top.clone().lerp(new THREE.Color(0xe0b050), 0.5);
          bot = bot.clone().lerp(new THREE.Color(0xe0b050), 0.5);
        } else if (HD.terrain) {
          var b = HD.terrain._biome(HD.hero ? HD.hero.position.x : 0, HD.hero ? HD.hero.position.z : 0);
          if (b === 2) {
            top = top.clone().lerp(new THREE.Color(0xffffff), 0.25);
            bot = bot.clone().lerp(new THREE.Color(0xffffff), 0.25);
          }
        }
      }
      return { top: top, bottom: bot };
    },
    _buildSkyDome: function () {
      var scene = this.scene;
      var geo = new THREE.SphereGeometry(400, 20, 16);
      var pal = this._skyPalette(this.timeOfDay);
      this.skyUniforms = {
        topColor: { value: pal.top },
        bottomColor: { value: pal.bottom },
      };
      var mat = null;
      try {
        mat = new THREE.ShaderMaterial({
          uniforms: this.skyUniforms,
          vertexShader: [
            'varying float vH;',
            'void main(){',
            '  vH = normalize(position).y;',
            '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
            '}',
          ].join('\n'),
          fragmentShader: [
            'uniform vec3 topColor;',
            'uniform vec3 bottomColor;',
            'varying float vH;',
            'void main(){',
            '  float t = clamp(vH, 0.0, 1.0);',
            '  vec3 col = mix(bottomColor, topColor, pow(t, 0.65));',
            '  gl_FragColor = vec4(col, 1.0);',
            '}',
          ].join('\n'),
          side: THREE.BackSide,
          depthTest: true,
          depthWrite: false,
          fog: false,
          renderOrder: -1,
        });
      } catch (e) {
        mat = null;
      }
      this.skyDome = null;
      if (mat) {
        this.skyDome = new THREE.Mesh(geo, mat);
        this.skyDome.frustumCulled = false;
        this.camera.add(this.skyDome);
      } else {
        this._skyFallback(pal.top, pal.bottom);
      }
    },
    _buildVignette: function () {
      var canvas = document.createElement('canvas');
      canvas.width = 256; canvas.height = 256;
      var ctx = canvas.getContext('2d');
      var grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.6)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      var tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.ClampWrap;
      tex.wrapT = THREE.ClampWrap;
      this.vignetteMaterial = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
      this.vignette = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.vignetteMaterial);
      this.vignette.position.z = -100;
      this.vignette.scale.set(1280 / 720, 1, 1);
      this.scene.add(this.vignette);
    },
    _updateVignette: function () {
      if (this.vignette && this.vignetteMaterial) {
        this.vignetteMaterial.opacity = 0.4 + 0.1 * Math.abs(Math.sin(this.timeOfDay * Math.PI * 2));
      }
    },
    _updateSkyGradient: function (top, mid, bot) {
      var u = this.skyUniforms;
      if (u) {
        u.topColor.value.set(top);
        u.bottomColor.value.set(bot);
      }
      if (this.scene.fog) this.scene.fog.color.set(bot);
    },
    _buildLights: function () {
      var scene = this.scene;
      this.hemi = new THREE.HemisphereLight(0xffffff, 0x4444aa, 0.6);
      scene.add(this.hemi);
      this.light = new THREE.DirectionalLight(0xffffff, 0.9);
      this.light.position.set(100, 150, 60);
      this.light.castShadow = true;
       this.light.shadow.mapSize.width = 2048;
       this.light.shadow.mapSize.height = 2048;
      this.light.shadow.camera.near = 0.5;
      this.light.shadow.camera.far = 500;
      this.light.shadow.camera.left = -160;
      this.light.shadow.camera.right = 160;
      this.light.shadow.camera.top = 160;
      this.light.shadow.camera.bottom = -160;
      scene.add(this.light);
      // sun disc
      this.sun = new THREE.Mesh(new THREE.SphereGeometry(6, 10, 10), new THREE.MeshBasicMaterial({ color: 0xffee88 }));
      scene.add(this.sun);
      // moon
      this.moon = new THREE.Mesh(new THREE.SphereGeometry(5, 10, 10), new THREE.MeshBasicMaterial({ color: 0xddddff }));
      scene.add(this.moon);
    },
    _buildStars: function () {
      var pts = [];
      var seed = HD.DEFAULT_SEED;
      var r = HD.noise.makePRNG(seed + 1);
      for (var i = 0; i < 400; i++) {
        pts.push(new THREE.Vector3((r() * 2 - 1) * 1800, 300 + r() * 400, (r() * 2 - 1) * 1800));
      }
      var geo = new THREE.BufferGeometry().setFromPoints(pts);
      this.starField = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 14, transparent: true, opacity: 0.7 }));
      this.scene.add(this.starField);
    },
    _buildClouds: function () {
      var group = new THREE.Group();
      var r = HD.noise.makePRNG(HD.DEFAULT_SEED + 2);
      for (var i = 0; i < 14; i++) {
        var cloud = this._makeCloud(r);
        cloud.position.set((r() * 2 - 1) * 1500, 160 + r() * 120, (r() * 2 - 1) * 1500);
        cloud.userData.speed = 0.05 + r() * 0.1;
        cloud.userData.offset = r() * 100;
        group.add(cloud);
      }
      this.cloudGroup = group;
      this.scene.add(group);
    },
    _makeCloud: function (r) {
      var group = new THREE.Group();
      var n = 4 + Math.floor(r() * 4);
      var mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 });
      for (var i = 0; i < n; i++) {
        var s = 12 + r() * 24;
        var m = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), mat);
        m.position.set((r() * 2 - 1) * 20, r() * 12, (r() * 2 - 1) * 20);
        m.scale.setScalar(0.6 + r() * 0.8);
        group.add(m);
      }
      return group;
    },
    _buildBirds: function () {
      var group = new THREE.Group();
      this.birds = [];
      var r = HD.noise.makePRNG(HD.DEFAULT_SEED + 3);
      for (var i = 0; i < 18; i++) {
        var bird = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1, 4), new THREE.MeshBasicMaterial({ color: 0x222222 }));
        bird.position.set((r() * 2 - 1) * 1200, 90 + r() * 120, (r() * 2 - 1) * 1200);
        bird.userData = {
          vx: (r() * 2 - 1) * 0.6, vz: (r() * 2 - 1) * 0.6,
          ay: (r() * 2 - 1) * 120, phase: r() * 6,
        };
        group.add(bird);
        this.birds.push(bird);
      }
      this.birdGroup = group;
      this.scene.add(group);
    },
    _makeParticlePoints: function (count, gen, color, size) {
      var positions = new Float32Array(count * 3);
      for (var i = 0; i < count; i++) {
        var p = gen(i);
        positions[i * 3] = p.x;
        positions[i * 3 + 1] = p.y;
        positions[i * 3 + 2] = p.z;
      }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      var mat = new THREE.PointsMaterial({
        color: color,
        size: size,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      var pts = new THREE.Points(geo, mat);
      pts.userData.base = Array.prototype.slice.call(positions, 0, positions.length);
      this.scene.add(pts);
      return pts;
    },
    _buildLifeParticles: function () {
      var r = HD.noise.makePRNG((HD.DEFAULT_SEED || 7) + 11);
      function spawnAround() {
        var a = r() * Math.PI * 2;
        var rad = Math.sqrt(r()) * 900;
        return { x: Math.cos(a) * rad, y: 1 + r() * 7, z: Math.sin(a) * rad };
      }
      // dust: drifting haze in a low band near the ground
      this.dust = this._makeParticlePoints(150, function () { return spawnAround(); }, 0xcfc8b0, 0.16);
      // fireflies: glowing motes that wander
      this.fireflies = this._makeParticlePoints(90, function () { return spawnAround(); }, 0xffe14d, 0.4);
      // leaves: drift downward in the forest band
      this.leaves = this._makeParticlePoints(120, function () { return spawnAround(); }, 0x9ccc65, 0.2);
      // chimney smoke: rises from settlement chimneys
      this.chimneySmoke = this._makeParticlePoints(60, function () {
        var i = Math.floor(Math.random() * 20);
        return { x: (Math.random() - 0.5) * 200, y: 2 + Math.random() * 30, z: (Math.random() - 0.5) * 200 };
      }, 0x8f8f8f, 0.2);
      // campfire sparks: brief glowing embers
      this.campfireSparks = this._makeParticlePoints(30, function () {
        var i = Math.floor(Math.random() * 10);
        return { x: (Math.random() - 0.5) * 50, y: 1 + Math.random() * 20, z: (Math.random() - 0.5) * 50 };
      }, 0xffa726, 0.3);
    },
    // ---------------------------------------------------------------- cycle
    setTime: function (t) { this.timeOfDay = t % 1; },
    update: function (dt) {
      // advance time
      this.timeOfDay = (this.timeOfDay + dt / this.dayLength) % 1;
      this._updateLights();
      this._updateWeather(dt);
      this._updateClouds();
      this._updateBirds();
      this._updateLife();
      this._updateVignette();
      this._updateChimneySmoke();
      this._updateCampfireSparks();
    },
    _updateLights: function () {
      var t = this.timeOfDay;
      var angle = (t - 0.25) * Math.PI * 2; // sun rises at 0.25
      var h = Math.sin(angle);
      var sky, ground, sunColor, sunInt, fogColor;
      if (t > 0.68 && t < 0.83) {
        // dusk: gorgeous orange-pink
        var d = (t - 0.68) / 0.15;
        sky = new THREE.Color(0x7a2e6a).lerp(new THREE.Color(0xff8a5a), d);
        ground = new THREE.Color(0x4a2a3a).lerp(new THREE.Color(0xffcfba), d);
        sunColor = 0xff7a4a;
        sunInt = 1.0 - d * 0.5;
        fogColor = new THREE.Color(0x7a2e6a).lerp(new THREE.Color(0xffb36a), d);
      } else if (t >= 0.83 || t < 0.22) {
        // night
        var n = (t >= 0.83 ? (t - 0.83) / 0.17 : (t + 1 - 0.83) / 0.17);
        sky = new THREE.Color(0x0b0e1a).lerp(new THREE.Color(0x05070d), n);
        ground = new THREE.Color(0x111122).lerp(new THREE.Color(0x000005), n);
        sunColor = 0xddddff;
        sunInt = 0.15;
        fogColor = new THREE.Color(0x0b0e1a);
      } else if (t < 0.4) {
        // dawn
        var d = (t - 0.22) / 0.18;
        sky = new THREE.Color(0x2a1a3a).lerp(new THREE.Color(0x8ecae6), d);
        ground = new THREE.Color(0x1a1022).lerp(new THREE.Color(0xcfdef3), d);
        sunColor = 0xffd54f;
        sunInt = d;
        fogColor = new THREE.Color(0xcfdef3);
      } else {
        // day
        sky = new THREE.Color(0x8ecae6);
        ground = new THREE.Color(0xcfdef3);
        sunColor = 0xfff0b8;
        sunInt = 1.0;
        fogColor = new THREE.Color(0x8ecae6);
      }
      // weather modifies sky
      if (this.weather === 'overcast') sky = sky.clone().lerp(new THREE.Color(0x888899), 0.5);
      if (this.weather === 'fog' || this.weather === 'thunderstorm') sky = sky.clone().lerp(new THREE.Color(0x666677), 0.6);
      if (this.weather === 'snow') sky = sky.clone().lerp(new THREE.Color(0xddddff), 0.4);
      if (this.weather === 'sandstorm') sky = sky.clone().lerp(new THREE.Color(0xe0b050), 0.6);

      var hz = sky.clone().lerp(new THREE.Color(0xffd54f), 0.45);
      var pal = this._skyPalette(t);
      this._updateSkyGradient(pal.top, sky, pal.bottom);
      if (this.scene.fog) this.scene.fog.color.copy(fogColor);
      if (this.hemi) {
        this.hemi.color.copy(sky);
        this.hemi.groundColor.copy(ground);
        this.hemi.intensity = 0.5 + (0.2126 * sky.r + 0.7152 * sky.g + 0.0722 * sky.b) * 0.8;
      }

      this.light.color.setHex(sunColor);
      this.light.intensity = sunInt * (this.weather === 'thunderstorm' ? 0.4 : 1);
      this.light.position.set(Math.cos(angle) * 220, Math.max(0, Math.sin(angle)) * 200 + 40, Math.sin(angle) * 220);
      this.light.target.position.set(0, 0, 0);
      this.light.target.updateMatrixWorld();

      var vis = t >= 0.83 || t < 0.22;
      if (this.sun) { this.sun.visible = !vis; this.sun.position.copy(this.light.position).add(new THREE.Vector3(0, 40, 0)); }
      if (this.moon) { this.moon.visible = vis; this.moon.position.copy(this.light.position).add(new THREE.Vector3(0, -10, 0)); this.moon.material.color.setHex(sunColor); }
      if (this.starField) this.starField.visible = vis;
    },
    _setFog: function (t, weather) {
      var density = 0.00022;
      if (weather === 'fog') density = 0.0008;
      if (weather === 'sandstorm') density = 0.0014;
      if (weather === 'snow') density = 0.0006;
      this.scene.fog = new THREE.FogExp2(0x8ecae6, density);
      this.fog = this.scene.fog;
    },
    // ---------------------------------------------------------------- weather
    _updateWeather: function (dt) {
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        this._rollWeather();
        this.weatherTimer = 90 + Math.random() * 180;
      }
      this._setFog(this.timeOfDay, this.weather);
      // temperature survival-lite
      var targetTemp = 20;
      if (this.timeOfDay >= 0.83 || this.timeOfDay < 0.22) targetTemp = 8;
      if (this.weather === 'snow') targetTemp -= 8;
      if (this.weather === 'sandstorm') targetTemp += 6;
      this.temperature += (targetTemp - this.temperature) * dt * 0.25;
    },
    _rollWeather: function () {
      var roll = Math.random();
      var pool = ['clear', 'clear', 'clear', 'overcast', 'overcast', 'rain', 'fog'];
      var w = pool[Math.floor(roll * pool.length)];
      var b = HD.terrain ? HD.terrain._biome(HD.hero ? HD.hero.position.x : 0, HD.hero ? HD.hero.position.z : 0) : 1;
      if (b === 3 && Math.random() < 0.35) w = 'snow';
      if (b === 2 && Math.random() < 0.3) w = 'sandstorm';
      if (w === 'rain' && Math.random() < 0.25) w = 'thunderstorm';
      this.weather = w;
    },
    // ---------------------------------------------------------------- clouds / life
    _updateClouds: function () {
      if (!this.cloudGroup) return;
      var t = this.timeOfDay;
      this.cloudGroup.children.forEach(function (c) {
        c.position.x += c.userData.speed * (c.userData.offset % 2 === 0 ? 1 : -1);
        if (Math.abs(c.position.x) > 1600) c.position.x *= -1;
      });
    },
    _updateBirds: function () {
      if (!this.birdGroup) return;
      var day = this.timeOfDay > 0.28 && this.timeOfDay < 0.72;
      this.birdGroup.visible = day && this.weather !== 'thunderstorm' && this.weather !== 'sandstorm';
      this.birdGroup.children.forEach(function (b, i) {
        b.position.x += b.userData.vx;
        b.position.z += b.userData.vz;
        b.position.y = b.userData.ay + Math.sin(this.timeOfDay * 3 + i) * 12;
        b.lookAt(b.position.x + b.userData.vx, b.position.y, b.position.z + b.userData.vz);
        if (Math.abs(b.position.x) > 1400) b.userData.vx *= -1;
        if (Math.abs(b.position.z) > 1400) b.userData.vz *= -1;
      }.bind(this));
    },
    _updateLife: function (dt) {
      var t = this.timeOfDay;
      if (this.dust) {
        var dArr = this.dust.geometry.attributes.position.array;
        for (var i = 0; i < dArr.length; i += 3) {
          dArr[i] += Math.sin(t * 0.4 + i) * dt * 2;
          dArr[i + 1] = Math.max(0.4, Math.min(7, this.dust.userData.base[i + 1]));
          dArr[i + 2] += Math.cos(t * 0.3 + i) * dt * 2;
        }
        if (this.dust.geometry.attributes.position) this.dust.geometry.attributes.position.needsUpdate = true;
      }
      if (this.fireflies) {
        var fArr = this.fireflies.geometry.attributes.position.array;
        var fBase = this.fireflies.userData.base;
        for (var j = 0; j < fArr.length; j += 3) {
          fArr[j] = fBase[j] + Math.sin(t * 0.8 + j) * dt * 3;
          fArr[j + 1] = Math.max(0.3, Math.min(6, fBase[j + 1] + Math.sin(t * 0.5 + j) * 0.5));
          fArr[j + 2] = fBase[j + 2] + Math.cos(t * 0.6 + j) * dt * 3;
        }
        if (this.fireflies.geometry.attributes.position) this.fireflies.geometry.attributes.position.needsUpdate = true;
        var night = t > 0.83 || t < 0.22;
        this.fireflies.visible = night && this.weather !== 'thunderstorm';
        this.fireflies.material.opacity = 0.35 + 0.5 * Math.abs(Math.sin(t * 4));
      }
      if (this.leaves) {
        var lArr = this.leaves.geometry.attributes.position.array;
        for (var k = 0; k < lArr.length; k += 3) {
          lArr[k + 1] -= dt * 0.5;
          if (lArr[k + 1] < 0.3) lArr[k + 1] += 0.4;
          lArr[k] += Math.sin(t * 0.7 + k) * dt * 1.5;
          lArr[k + 2] += Math.cos(t * 0.4 + k) * dt * 1.5;
        }
        if (this.leaves.geometry.attributes.position) this.leaves.geometry.attributes.position.needsUpdate = true;
      }
      if (this.chimneySmoke) {
        var sArr = this.chimneySmoke.geometry.attributes.position.array;
        for (var m = 0; m < sArr.length; m += 3) {
          sArr[m + 1] += dt * 0.8;
          if (sArr[m + 1] > 35) sArr[m + 1] = 2;
          sArr[m] += Math.sin(t * 0.5 + m) * dt * 1;
          sArr[m + 2] += Math.cos(t * 0.3 + m) * dt * 1;
        }
        if (this.chimneySmoke.geometry.attributes.position) this.chimneySmoke.geometry.attributes.position.needsUpdate = true;
      }
      if (this.campfireSparks) {
        var cArr = this.campfireSparks.geometry.attributes.position.array;
        for (var n = 0; n < cArr.length; n += 3) {
          cArr[n + 1] -= dt * 1.5;
          if (cArr[n + 1] < 0.5) cArr[n + 1] = 20 + Math.random() * 20;
          cArr[n] += Math.sin(t * 1.2 + n) * dt * 2;
          cArr[n + 2] += Math.cos(t * 0.8 + n) * dt * 2;
        }
        if (this.campfireSparks.geometry.attributes.position) this.campfireSparks.geometry.attributes.position.needsUpdate = true;
      }
    },
    _updateChimneySmoke: function () {
      if (!this.chimneySmoke) return;
      var sArr = this.chimneySmoke.geometry.attributes.position.array;
      for (var i = 0; i < sArr.length; i += 3) {
        sArr[i + 1] += 0.5;
        if (sArr[i + 1] > 40) sArr[i + 1] = 2;
        sArr[i] += Math.sin(this.timeOfDay * 0.5 + i) * 0.3;
        sArr[i + 2] += Math.cos(this.timeOfDay * 0.3 + i) * 0.3;
      }
      if (this.chimneySmoke.geometry.attributes.position) this.chimneySmoke.geometry.attributes.position.needsUpdate = true;
    },
    _updateCampfireSparks: function () {
      if (!this.campfireSparks) return;
      var cArr = this.campfireSparks.geometry.attributes.position.array;
      for (var i = 0; i < cArr.length; i += 3) {
        cArr[i + 1] -= 1;
        if (cArr[i + 1] < 1) cArr[i + 1] = 15 + Math.random() * 15;
        cArr[i] += Math.sin(this.timeOfDay * 1.5 + i) * 0.5;
        cArr[i + 2] += Math.cos(this.timeOfDay * 1.0 + i) * 0.5;
        var brightness = 0.5 + 0.5 * Math.abs(Math.sin(this.timeOfDay * 3));
        this.campfireSparks.material.color.setHSL(0.08, 1, brightness);
      }
      if (this.campfireSparks.geometry.attributes.position) this.campfireSparks.geometry.attributes.position.needsUpdate = true;
    },
  };
})();
