import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export class MustangStudioScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.revealTarget = 0;
    this.revealCurrent = 0;
    this.orbitYaw = 0;
    this.orbitPitch = 0;
    this.isDraggingCanvas = false;
    this.lastX = 0;
    this.lastY = 0;
    this.uploadedCar = null;
    this.clock = new THREE.Clock();

    this.cameraPresets = [
      { pos: new THREE.Vector3(4.5, 1.5, 5.4), target: new THREE.Vector3(0, 0.72, 0.1) },
      { pos: new THREE.Vector3(-2.5, 0.88, -5.1), target: new THREE.Vector3(0, 0.55, -0.5) },
      { pos: new THREE.Vector3(-4.7, 0.85, 2.85), target: new THREE.Vector3(0, 0.58, 0.2) }
    ];
    this.targetCamPos = this.cameraPresets[0].pos.clone();
    this.targetLookAt = this.cameraPresets[0].target.clone();
    this.currentLookAt = this.cameraPresets[0].target.clone();

    this._initRendererAndScene();
    this._initEnvironment();
    this._initGarageAndLights();
    this._initCar();
    this._initCloth();
    this._initParticles();
    this._bindEvents();
    this._animate();
  }

  _initRendererAndScene() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.38;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090b10);
    this.scene.fog = new THREE.FogExp2(0x090b10, 0.036);

    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    this.camera.position.copy(this.cameraPresets[0].pos);
    this.resize();
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  _initEnvironment() {
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x1b202b);

    const ceilingGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 16),
      new THREE.MeshBasicMaterial({ color: 0x3b4458, side: THREE.DoubleSide })
    );
    ceilingGlow.rotation.x = Math.PI / 2;
    ceilingGlow.position.y = 6;
    envScene.add(ceilingGlow);

    const stripMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    [Math.PI / 4, -Math.PI / 4].forEach((rotY) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(11, 0.25, 0.35), stripMat);
      strip.position.set(0, 5.2, 0);
      strip.rotation.y = rotY;
      envScene.add(strip);
    });

    const sideSoftbox = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 3),
      new THREE.MeshBasicMaterial({ color: 0x9bb2d9, side: THREE.DoubleSide })
    );
    sideSoftbox.position.set(-7, 2.2, 0);
    sideSoftbox.rotation.y = Math.PI / 2;
    envScene.add(sideSoftbox);

    const warmSoftbox = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 2.5),
      new THREE.MeshBasicMaterial({ color: 0xffcf87, side: THREE.DoubleSide })
    );
    warmSoftbox.position.set(6.5, 1.8, 3.5);
    warmSoftbox.rotation.y = -Math.PI / 2.6;
    envScene.add(warmSoftbox);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const rt = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    this.scene.environment = rt.texture;
  }

  _createWetFloorMap() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#252932';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 460; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const r = 10 + Math.random() * 48;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, Math.random() > 0.45 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.28)');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(9, 9);
    return t;
  }

  _createGlowPool(colorHex) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, colorHex);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  _initGarageAndLights() {
    const floorPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(48, 48),
      new THREE.MeshStandardMaterial({
        color: 0x161922,
        roughness: 0.14,
        metalness: 0.65,
        roughnessMap: this._createWetFloorMap()
      })
    );
    floorPlane.rotation.x = -Math.PI / 2;
    floorPlane.receiveShadow = true;
    this.scene.add(floorPlane);

    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x1d2028, roughness: 0.9, metalness: 0.08 });
    [[-6.5, 3, -5.5], [6.5, 3, -5.5], [-6.5, 3, 0], [6.5, 3, 0], [-6.5, 3, 5.5], [6.5, 3, 5.5]].forEach(([x, y, z]) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.4, 0.9), concreteMat);
      p.position.set(x, y, z);
      p.castShadow = true;
      p.receiveShadow = true;
      this.scene.add(p);
    });

    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(36, 11), concreteMat);
    backWall.position.set(0, 4.5, -11.5);
    this.scene.add(backWall);

    const ledMat = new THREE.MeshBasicMaterial({ color: 0xf8fbff });
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xdbe6ff,
      transparent: true,
      opacity: 0.045,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    [Math.PI / 4, -Math.PI / 4].forEach((rotY) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.07, 0.11), ledMat);
      bar.position.set(0, 4.75, 0);
      bar.rotation.y = rotY;
      this.scene.add(bar);

      const barRef = new THREE.Mesh(
        new THREE.BoxGeometry(8.8, 0.01, 0.16),
        new THREE.MeshBasicMaterial({ color: 0x7a88a3, transparent: true, opacity: 0.25 })
      );
      barRef.position.set(0, 0.012, 0);
      barRef.rotation.y = rotY;
      this.scene.add(barRef);

      const beam = new THREE.Mesh(new THREE.ConeGeometry(3.9, 5.6, 24, 1, true), beamMat);
      beam.position.set(0, 1.95, 0);
      this.scene.add(beam);
    });

    this.scene.add(new THREE.AmbientLight(0x4a556e, 1.1));

    const topSpot = new THREE.SpotLight(0xf4f8ff, 4.8, 26, Math.PI / 3, 0.5, 1.1);
    topSpot.position.set(0, 5.8, 1.6);
    topSpot.castShadow = true;
    topSpot.shadow.mapSize.set(1024, 1024);
    this.scene.add(topSpot);

    const frontFill = new THREE.DirectionalLight(0xffe7c2, 1.9);
    frontFill.position.set(4.5, 2.6, 5.5);
    this.scene.add(frontFill);

    const rimLight = new THREE.DirectionalLight(0xa3c0f5, 2.1);
    rimLight.position.set(-5.5, 3.4, -5.0);
    this.scene.add(rimLight);
  }

  _createPlateTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0e0e10';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#d4a138';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 240, 112);
    ctx.fillStyle = '#d4a138';
    ctx.font = 'bold 22px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CALIFORNIA', 128, 42);
    ctx.font = 'bold 42px Inter, sans-serif';
    ctx.fillText('APC 420', 128, 94);
    return new THREE.CanvasTexture(c);
  }

  _initCar() {
    this.carRoot = new THREE.Group();
    this.scene.add(this.carRoot);

    this.proceduralCar = new THREE.Group();
    this.carRoot.add(this.proceduralCar);

    this.bodyPaintMat = new THREE.MeshPhysicalMaterial({
      color: 0x1b4d3e,
      roughness: 0.2,
      metalness: 0.65,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08
    });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xeaf0f6, roughness: 0.08, metalness: 0.96 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x111722, roughness: 0.06, metalness: 0.25, clearcoat: 1.0, transparent: true, opacity: 0.88 });
    const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.7, metalness: 0.2 });
    const goldStripeMat = new THREE.MeshStandardMaterial({ color: 0xe3ac3e, roughness: 0.28, metalness: 0.78 });

    const sideProfile = new THREE.Shape();
    sideProfile.moveTo(-2.28, 0.26);
    sideProfile.lineTo(2.26, 0.26);
    sideProfile.lineTo(2.32, 0.58);
    sideProfile.lineTo(2.18, 0.78);
    sideProfile.quadraticCurveTo(1.35, 0.84, 0.65, 0.86);
    sideProfile.lineTo(0.18, 1.24);
    sideProfile.quadraticCurveTo(-0.35, 1.29, -0.78, 1.21);
    sideProfile.lineTo(-1.95, 0.88);
    sideProfile.lineTo(-2.26, 0.85);
    sideProfile.lineTo(-2.31, 0.56);
    sideProfile.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(sideProfile, {
      depth: 1.76,
      bevelEnabled: true,
      bevelSegments: 5,
      steps: 1,
      bevelSize: 0.08,
      bevelThickness: 0.08
    });
    bodyGeo.translate(0, 0, -0.88);
    bodyGeo.rotateY(-Math.PI / 2);

    const sculptedBody = new THREE.Mesh(bodyGeo, this.bodyPaintMat);
    sculptedBody.castShadow = true;
    sculptedBody.receiveShadow = true;
    this.proceduralCar.add(sculptedBody);

    const hoodBulge = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.07, 1.15), this.bodyPaintMat);
    hoodBulge.position.set(0, 0.86, 1.35);
    this.proceduralCar.add(hoodBulge);

    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.24, 0.08), darkTrimMat);
    grille.position.set(0, 0.55, 2.34);
    this.proceduralCar.add(grille);

    const ponyBadge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.03), chromeMat);
    ponyBadge.position.set(0, 0.55, 2.38);
    this.proceduralCar.add(ponyBadge);

    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.1, 0.14), chromeMat);
    frontBumper.position.set(0, 0.33, 2.39);
    this.proceduralCar.add(frontBumper);

    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.1, 0.14), chromeMat);
    rearBumper.position.set(0, 0.34, -2.37);
    this.proceduralCar.add(rearBumper);

    [-0.9, 0.9].forEach((x) => {
      const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 1.1), glassMat);
      sideWin.position.set(x, 1.04, -0.25);
      this.proceduralCar.add(sideWin);
    });

    const frontWindshield = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.42, 0.04), glassMat);
    frontWindshield.position.set(0, 1.04, 0.44);
    frontWindshield.rotation.x = -0.82;
    this.proceduralCar.add(frontWindshield);

    const rearWindow = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.04, 1.15), glassMat);
    rearWindow.position.set(0, 1.06, -1.28);
    rearWindow.rotation.x = 0.28;
    this.proceduralCar.add(rearWindow);

    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xffd584,
      emissive: 0xf5a623,
      emissiveIntensity: 3.8,
      roughness: 0.08
    });
    this.headlightGlowL = new THREE.PointLight(0xf5a623, 2.8, 8.5);
    this.headlightGlowL.position.set(-0.74, 0.57, 2.65);
    this.proceduralCar.add(this.headlightGlowL);

    this.headlightGlowR = new THREE.PointLight(0xf5a623, 2.8, 8.5);
    this.headlightGlowR.position.set(0.74, 0.57, 2.65);
    this.proceduralCar.add(this.headlightGlowR);

    [-0.75, 0.75].forEach((x) => {
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.09, 24), chromeMat);
      bezel.rotation.x = Math.PI / 2;
      bezel.position.set(x, 0.57, 2.32);
      this.proceduralCar.add(bezel);

      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.095, 24), this.headlightMat);
      hl.rotation.x = Math.PI / 2;
      hl.position.set(x, 0.57, 2.33);
      this.proceduralCar.add(hl);

      const fog = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 18), this.headlightMat);
      fog.rotation.x = Math.PI / 2;
      fog.position.set(x * 0.48, 0.55, 2.36);
      this.proceduralCar.add(fog);
    });

    const taillightMat = new THREE.MeshStandardMaterial({
      color: 0xff3b3b,
      emissive: 0xff1919,
      emissiveIntensity: 3.6,
      roughness: 0.12
    });
    const tailGlow = new THREE.PointLight(0xff1919, 2.2, 6.5);
    tailGlow.position.set(0, 0.56, -2.6);
    this.proceduralCar.add(tailGlow);

    [-0.76, -0.62, -0.48, 0.48, 0.62, 0.76].forEach((x) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.22, 0.06), taillightMat);
      bar.position.set(x, 0.58, -2.33);
      this.proceduralCar.add(bar);
    });

    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.18),
      new THREE.MeshStandardMaterial({ map: this._createPlateTexture(), roughness: 0.35 })
    );
    plate.position.set(0, 0.48, -2.35);
    plate.rotation.y = Math.PI;
    this.proceduralCar.add(plate);

    this.stripeL = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.065, 2.65), goldStripeMat);
    this.stripeL.position.set(-0.97, 0.33, 0);
    this.proceduralCar.add(this.stripeL);

    this.stripeR = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.065, 2.65), goldStripeMat);
    this.stripeR.position.set(0.97, 0.33, 0);
    this.proceduralCar.add(this.stripeR);

    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.85 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xd6dde6, roughness: 0.16, metalness: 0.94 });
    [[-0.93, 0.34, 1.38], [0.93, 0.34, 1.38], [-0.93, 0.34, -1.36], [0.93, 0.34, -1.36]].forEach(([x, y, z]) => {
      const wGroup = new THREE.Group();
      wGroup.position.set(x, y, z);

      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.25, 32), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      wGroup.add(tire);

      const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.26, 24), rimMat);
      dish.rotation.z = Math.PI / 2;
      wGroup.add(dish);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.28, 16), chromeMat);
      hub.rotation.z = Math.PI / 2;
      wGroup.add(hub);

      this.proceduralCar.add(wGroup);
    });

    this.amberPool = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 2.2),
      new THREE.MeshBasicMaterial({ map: this._createGlowPool('rgba(245,170,50,0.42)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.amberPool.rotation.x = -Math.PI / 2;
    this.amberPool.position.set(0, 0.015, 2.8);
    this.scene.add(this.amberPool);

    const redPool = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 1.8),
      new THREE.MeshBasicMaterial({ map: this._createGlowPool('rgba(255,35,35,0.34)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    redPool.rotation.x = -Math.PI / 2;
    redPool.position.set(0, 0.015, -2.7);
    this.scene.add(redPool);
  }

  _initCloth() {
    this.clothUniforms = { uTime: { value: 0 }, uReveal: { value: 0 } };
    const clothGeo = new THREE.PlaneGeometry(3.8, 6.2, 68, 88);
    clothGeo.rotateX(-Math.PI / 2);

    const clothMat = new THREE.ShaderMaterial({
      uniforms: this.clothUniforms,
      transparent: true,
      side: THREE.DoubleSide,
      vertexShader: `
        uniform float uTime;
        uniform float uReveal;
        varying vec2 vUv;
        varying float vHeight;

        void main() {
          vUv = uv;
          vec3 pos = position;

          float carMaskX = exp(-pow(abs(pos.x) / 1.24, 4.0));
          float carMaskZ = exp(-pow(abs(pos.z) / 2.58, 4.0));

          float hoodProfile = 1.02;
          float roofBump = exp(-pow((pos.z + 0.35) / 1.15, 2.0)) * 0.46;
          float baseEnvelope = (hoodProfile + roofBump) * carMaskX * carMaskZ;

          float folds = (sin(pos.x * 8.0 + uTime * 1.4) * 0.016 + cos(pos.z * 6.0 - uTime * 1.1) * 0.015) * carMaskZ;
          float waveDelay = clamp((uv.y * 0.65 + uReveal * 1.45) - 0.32, 0.0, 1.0);
          float billow = sin(uv.y * 6.5 - uTime * 5.8) * 0.25 * waveDelay;
          float lift = pow(uReveal, 1.35) * (4.8 + uv.y * 2.2) + waveDelay * 1.2;

          pos.y = max(0.05, baseEnvelope + folds) + lift + billow;
          pos.z -= pow(uReveal, 1.4) * 1.9;
          pos.x += sin(pos.z * 2.5 + uTime * 3.0) * 0.14 * uReveal;

          vHeight = pos.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uReveal;
        varying vec2 vUv;
        varying float vHeight;

        void main() {
          vec3 shadowCol = vec3(0.56, 0.58, 0.62);
          vec3 litCol = vec3(0.92, 0.93, 0.96);
          float topShade = clamp(vHeight / 1.45, 0.0, 1.0);
          float sheen = 0.06 * sin(vUv.x * 20.0 + uTime * 1.2) + 0.04 * cos(vUv.y * 16.0);
          vec3 col = mix(shadowCol, litCol, topShade) + sheen;

          float dLeft = distance(vUv, vec2(0.32, 0.86));
          float dRight = distance(vUv, vec2(0.68, 0.86));
          float glow = (exp(-dLeft * 12.0) + exp(-dRight * 12.0)) * (1.0 - smoothstep(0.0, 0.55, uReveal));
          col += vec3(1.0, 0.62, 0.15) * glow * 1.5;

          float alpha = (1.0 - smoothstep(0.72, 1.0, uReveal)) * 0.98;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `
    });

    const clothMesh = new THREE.Mesh(clothGeo, clothMat);
    clothMesh.position.set(0, 0.02, 0);
    this.scene.add(clothMesh);
  }

  _initParticles() {
    this.pCount = 170;
    this.pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(this.pCount * 3);
    for (let i = 0; i < this.pCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 14;
      pPos[i * 3 + 1] = 0.2 + Math.random() * 4.5;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 14;
    }
    this.pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const particles = new THREE.Points(
      this.pGeo,
      new THREE.PointsMaterial({
        size: 0.1,
        map: this._createGlowPool('rgba(255,240,210,0.95)'),
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.scene.add(particles);
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.resize());
    this.canvas.addEventListener('pointerdown', (e) => {
      this.isDraggingCanvas = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.isDraggingCanvas) return;
      this.orbitYaw -= (e.clientX - this.lastX) * 0.0055;
      this.orbitPitch = Math.max(-0.3, Math.min(0.45, this.orbitPitch + (e.clientY - this.lastY) * 0.004));
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
    window.addEventListener('pointerup', () => {
      this.isDraggingCanvas = false;
    });
  }

  setCameraPreset(index) {
    this.orbitYaw = 0;
    this.orbitPitch = 0;
    this.targetCamPos.copy(this.cameraPresets[index].pos);
    this.targetLookAt.copy(this.cameraPresets[index].target);
  }

  setReveal(val) {
    this.revealTarget = Math.max(0, Math.min(1, val));
  }

  setPaintColor(hex) {
    this.bodyPaintMat.color.set(hex);
  }

  setStripeVisible(visible) {
    this.stripeL.visible = visible;
    this.stripeR.visible = visible;
  }

  setLightsEnabled(enabled) {
    this.headlightMat.emissiveIntensity = enabled ? 3.8 : 0.1;
    this.headlightGlowL.intensity = enabled ? 2.8 : 0;
    this.headlightGlowR.intensity = enabled ? 2.8 : 0;
    this.amberPool.visible = enabled;
  }

  loadCustomGLB(arrayBuffer, onSuccess, onError) {
    const loader = new GLTFLoader();
    loader.parse(
      arrayBuffer,
      '',
      (gltf) => {
        if (this.uploadedCar) this.carRoot.remove(this.uploadedCar);
        this.uploadedCar = gltf.scene;
        const box = new THREE.Box3().setFromObject(this.uploadedCar);
        const size = box.getSize(new THREE.Vector3());
        const scale = 4.6 / Math.max(size.x, size.y, size.z);
        this.uploadedCar.scale.setScalar(scale);
        const scaledBox = new THREE.Box3().setFromObject(this.uploadedCar);
        const center = scaledBox.getCenter(new THREE.Vector3());
        this.uploadedCar.position.set(-center.x, -scaledBox.min.y, -center.z);
        this.uploadedCar.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        this.proceduralCar.visible = false;
        this.carRoot.add(this.uploadedCar);
        if (onSuccess) onSuccess();
      },
      () => {
        if (onError) onError();
      }
    );
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    const elapsed = this.clock.getElapsedTime();

    this.revealCurrent += (this.revealTarget - this.revealCurrent) * 0.08;
    this.clothUniforms.uTime.value = elapsed;
    this.clothUniforms.uReveal.value = this.revealCurrent;

    const posArr = this.pGeo.attributes.position.array;
    for (let i = 0; i < this.pCount; i++) {
      posArr[i * 3 + 1] += 0.0024;
      if (posArr[i * 3 + 1] > 4.8) posArr[i * 3 + 1] = 0.2;
    }
    this.pGeo.attributes.position.needsUpdate = true;

    const offset = this.targetCamPos.clone().sub(this.targetLookAt);
    const cosY = Math.cos(this.orbitYaw);
    const sinY = Math.sin(this.orbitYaw);
    const finalCamPos = {
      x: this.targetLookAt.x + offset.x * cosY - offset.z * sinY,
      y: Math.max(0.45, this.targetLookAt.y + offset.y + this.orbitPitch * 2.4),
      z: this.targetLookAt.z + offset.x * sinY + offset.z * cosY
    };

    this.camera.position.lerp(finalCamPos, 0.07);
    this.currentLookAt.lerp(this.targetLookAt, 0.07);
    this.camera.lookAt(this.currentLookAt);

    this.renderer.render(this.scene, this.camera);
  }
}
