import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { TRITECH_LOGO_POLYGONS } from '../components/TriTechLogo';
import { LaptopScreenCanvas } from './LaptopScreenCanvas';
import {
  applyInnerScanShader,
  applyOuterXRayShader,
  createAnimatedPCBMaterial,
  createSharedXRayUniforms,
  XRayUniformState,
} from './xrayMaterials';
import { soundEngine } from '../utils/soundEngine';

export interface XRayTelemetry {
  active: boolean;
  componentLabel: string;
  metricLabel: string;
  stageIndex: number;
  flipTooltipLeft: boolean;
  overForegroundUI: boolean;
}

interface InspectableTarget {
  mesh: THREE.Object3D;
  rimHex: string;
  resolveSubsystem: (localPoint: THREE.Vector3) => {
    componentLabel: string;
    metricLabel: string;
  };
}

export class SceneEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;

  private laptopScreen: LaptopScreenCanvas;
  private xrayUniforms: XRayUniformState;
  private pcbMaterial: THREE.ShaderMaterial;

  private scrollProgress = 0;
  private smoothScroll = 0;

  // Normalized pointer (0..1, y=0 bottom for WebGL fragCoord match)
  private pointerUV = new THREE.Vector2(0.5, 0.5);
  private smoothPointerUV = new THREE.Vector2(0.5, 0.5);
  // NDC pointer (-1..1) for Three.js Raycaster
  private pointerNDC = new THREE.Vector2(0, 0);
  private hasPointerMoved = false;
  private overForegroundUI = false;

  private xrayStrength = 0;
  private xrayTargetStrength = 0;
  private manualXRayPinned = false;

  private raycaster = new THREE.Raycaster();
  private inspectables: InspectableTarget[] = [];

  // Animated 3D groups & parts
  private heroGroup = new THREE.Group();
  private laptopGroup = new THREE.Group();
  private lidPivot = new THREE.Group();
  private fanRotors: THREE.Object3D[] = [];

  private softwareGroup = new THREE.Group();
  private softwareLayers: THREE.Object3D[] = [];

  private neuralGroup = new THREE.Group();
  private neuralOuterMesh!: THREE.Object3D;
  private neuralInnerCore!: THREE.Object3D;
  private neuralOrbitGroup = new THREE.Group();

  private hardwareGroup = new THREE.Group();
  private hardwareFans: THREE.Object3D[] = [];

  private wavePoints!: THREE.Points;
  private waveBasePositions!: Float32Array;

  private emblemGroup = new THREE.Group();
  private ambientParticles!: THREE.Points;

  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.PointLight;
  private fillLight!: THREE.PointLight;

  private clock = new THREE.Clock();
  private rafId = 0;
  private disposed = false;

  private lastTelemetryKey = '';
  private onTelemetry?: (telemetry: XRayTelemetry) => void;

  constructor(container: HTMLElement, onTelemetry?: (telemetry: XRayTelemetry) => void) {
    this.container = container;
    this.onTelemetry = onTelemetry;

    // 1. WebGL Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    // 2. Scene & Studio Environment Reflections
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#050706');
    this.scene.fog = new THREE.FogExp2('#050706', 0.032);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.72;

    // 3. Camera
    this.camera = new THREE.PerspectiveCamera(
      40,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      140
    );
    this.camera.position.set(-0.32, 1.28, 5.6);

    // 4. Shared X-Ray Uniforms & Dynamic Textures
    this.xrayUniforms = createSharedXRayUniforms();
    this.updateDrawingBufferUniform();
    this.laptopScreen = new LaptopScreenCanvas();
    this.pcbMaterial = createAnimatedPCBMaterial();

    // 5. Build Lights & All 6 3D Stages
    this.setupLights();
    this.buildStage1HeroNotebook();
    this.buildStage2SoftwareArchitecture();
    this.buildStage3NeuralCore();
    this.buildStage4HardwareLab();
    this.buildStage5WaveField();
    this.buildStage6TriTechMonolith();
    this.buildDataFilaments();
    this.buildAmbientParticles();

    // 6. Listeners & Render Loop
    this.bindEvents();
    this.animate();
  }

  private updateDrawingBufferUniform() {
    const size = new THREE.Vector2();
    this.renderer.getDrawingBufferSize(size);
    this.xrayUniforms.uDrawingBufferSize.value.copy(size);
  }

  private setupLights() {
    const ambient = new THREE.AmbientLight('#dcefa8', 0.25);
    this.scene.add(ambient);

    // Atmospheric sage-lime key/rim light matching the user's reference photo mood
    this.keyLight = new THREE.DirectionalLight('#e8f7be', 2.2);
    this.keyLight.position.set(4.5, 6.5, 4.0);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.PointLight('#d8f29d', 8.5, 22, 1.6);
    this.rimLight.position.set(-3.6, 2.8, -2.5);
    this.scene.add(this.rimLight);

    this.fillLight = new THREE.PointLight('#5eead4', 4.5, 20, 1.6);
    this.fillLight.position.set(3.2, 1.4, 2.8);
    this.scene.add(this.fillLight);
  }

  /**
   * STAGE 1 (z = 0): Hero 3D Precision Notebook resting on a translucent mineral-glass pedestal
   * surrounded by dark volcanic pebbles, with live animated OLED screen & full 3D internal hardware X-Ray.
   */
  private buildStage1HeroNotebook() {
    this.heroGroup.position.set(0, 0, 0);
    this.scene.add(this.heroGroup);

    // A. Translucent Crystalline Jade/Mineral Pedestal Slab (inspired by reference image)
    const pedestalGeo = new THREE.BoxGeometry(5.3, 0.3, 3.85);
    const pedestalMat = new THREE.MeshPhysicalMaterial({
      color: '#1f331e',
      emissive: '#3f6224',
      emissiveIntensity: 0.42,
      metalness: 0.14,
      roughness: 0.18,
      transmission: 0.58,
      thickness: 1.5,
      ior: 1.52,
      clearcoat: 1.0,
      clearcoatRoughness: 0.14,
    });
    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.position.set(0, -0.22, 0.08);
    this.heroGroup.add(pedestal);

    // Inner glowing subsurface core plate under pedestal
    const underGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(4.8, 3.3),
      new THREE.MeshBasicMaterial({
        color: '#b7dc78',
        transparent: true,
        opacity: 0.18,
      })
    );
    underGlow.rotation.x = -Math.PI / 2;
    underGlow.position.set(0, -0.365, 0.08);
    this.heroGroup.add(underGlow);

    // Dark obsidian ground table + scattered dark volcanic/mineral pebbles (matching reference foreground)
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 28),
      new THREE.MeshStandardMaterial({
        color: '#060807',
        roughness: 0.85,
        metalness: 0.2,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.38;
    this.heroGroup.add(ground);

    const rockGeo = new THREE.DodecahedronGeometry(0.11, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#0d100e',
      roughness: 0.65,
      metalness: 0.35,
    });
    const rockCount = 58;
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < rockCount; i++) {
      // Place pebbles around pedestal perimeter (especially foreground & sides)
      const angle = (i / rockCount) * Math.PI * 2 + (i % 5) * 0.13;
      const radiusX = 2.85 + ((i * 37) % 100) * 0.022;
      const radiusZ = 2.05 + ((i * 53) % 100) * 0.018;
      const rx = Math.cos(angle) * radiusX;
      const rz = Math.sin(angle) * radiusZ + 0.35;
      const s = 0.45 + ((i * 19) % 10) * 0.11;
      dummy.position.set(rx, -0.35 + s * 0.04, rz);
      dummy.rotation.set(i * 1.1, i * 0.7, i * 0.4);
      dummy.scale.set(s * 1.3, s * 0.75, s);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    }
    this.heroGroup.add(rocks);

    // B. 3D Notebook Assembly
    this.laptopGroup.position.set(0, -0.06, 0.05);
    this.heroGroup.add(this.laptopGroup);

    // Shared Outer Materials (with GLSL X-Ray Cutaway!)
    const chassisOuterMat = applyOuterXRayShader(
      new THREE.MeshStandardMaterial({
        color: '#202423',
        metalness: 0.88,
        roughness: 0.24,
      }),
      this.xrayUniforms
    );

    const darkDeckOuterMat = applyOuterXRayShader(
      new THREE.MeshStandardMaterial({
        color: '#0c0e0e',
        metalness: 0.65,
        roughness: 0.42,
      }),
      this.xrayUniforms
    );

    const keycapOuterMat = applyOuterXRayShader(
      new THREE.MeshStandardMaterial({
        color: '#121515',
        metalness: 0.35,
        roughness: 0.55,
      }),
      this.xrayUniforms
    );

    const bezelOuterMat = applyOuterXRayShader(
      new THREE.MeshStandardMaterial({
        color: '#050606',
        metalness: 0.5,
        roughness: 0.14,
      }),
      this.xrayUniforms
    );

    const screenOuterMat = applyOuterXRayShader(
      new THREE.MeshStandardMaterial({
        color: '#000000',
        emissive: '#ffffff',
        emissiveMap: this.laptopScreen.texture,
        emissiveIntensity: 1.08,
        roughness: 0.92,
        metalness: 0.0,
        envMapIntensity: 0.03,
      }),
      this.xrayUniforms
    );

    // --- B1. Outer Laptop Base ---
    const baseW = 4.08;
    const baseH = 0.14;
    const baseD = 2.72;
    const baseChassis = new THREE.Mesh(
      new THREE.BoxGeometry(baseW, baseH, baseD),
      chassisOuterMat
    );
    baseChassis.position.set(0, baseH / 2, 0);
    this.laptopGroup.add(baseChassis);

    // Recessed dark keyboard well plate
    const wellMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.56, 0.015, 1.32),
      darkDeckOuterMat
    );
    wellMesh.position.set(0, baseH + 0.002, -0.32);
    this.laptopGroup.add(wellMesh);

    // 60 Precision Instanced Keycaps (5 rows x 12 cols)
    const keyCols = 12;
    const keyRows = 5;
    const keyGeo = new THREE.BoxGeometry(0.255, 0.022, 0.21);
    const keysInstanced = new THREE.InstancedMesh(
      keyGeo,
      keycapOuterMat,
      keyCols * keyRows
    );
    let kIdx = 0;
    for (let r = 0; r < keyRows; r++) {
      for (let c = 0; c < keyCols; c++) {
        const kx = -1.62 + c * 0.295;
        const kz = -0.84 + r * 0.255;
        dummy.position.set(kx, baseH + 0.014, kz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        keysInstanced.setMatrixAt(kIdx++, dummy.matrix);
      }
    }
    this.laptopGroup.add(keysInstanced);

    // Glass Force-Touch Trackpad
    const trackpad = new THREE.Mesh(
      new THREE.BoxGeometry(1.38, 0.008, 0.82),
      darkDeckOuterMat
    );
    trackpad.position.set(0, baseH + 0.003, 0.84);
    this.laptopGroup.add(trackpad);

    // Side USB-C / Thunderbolt port accents (visible on side edge like reference image)
    const portMat = applyOuterXRayShader(
      new THREE.MeshStandardMaterial({ color: '#040505', roughness: 0.3 }),
      this.xrayUniforms
    );
    [-0.75, -0.45, 0.85].forEach((pz) => {
      const port = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.036, 0.12), portMat);
      port.position.set(baseW / 2 + 0.002, baseH * 0.52, pz);
      this.laptopGroup.add(port);
    });

    // --- B2. INNER ENGINEERING INSIDE LAPTOP BASE (Revealed by X-Ray Cursor!) ---
    const innerBaseGroup = new THREE.Group();
    innerBaseGroup.position.set(0, baseH * 0.5, 0);
    this.laptopGroup.add(innerBaseGroup);

    const copperMat = applyInnerScanShader(
      new THREE.MeshStandardMaterial({
        color: '#d97706',
        emissive: '#451a03',
        emissiveIntensity: 0.35,
        metalness: 0.92,
        roughness: 0.2,
      }),
      this.xrayUniforms,
      '#F59E0B'
    );

    const ribMetalMat = applyInnerScanShader(
      new THREE.MeshStandardMaterial({
        color: '#64748b',
        metalness: 0.9,
        roughness: 0.28,
      }),
      this.xrayUniforms,
      '#D8F29D'
    );

    const siliconGlowMat = applyInnerScanShader(
      new THREE.MeshStandardMaterial({
        color: '#0f172a',
        emissive: '#5eead4',
        emissiveIntensity: 0.85,
        metalness: 0.8,
        roughness: 0.15,
      }),
      this.xrayUniforms,
      '#5EEAD4'
    );

    // Animated multilayer PCB motherboard
    const pcbBoard = new THREE.Mesh(
      new THREE.BoxGeometry(3.86, 0.028, 2.48),
      this.pcbMaterial
    );
    pcbBoard.position.set(0, -0.015, 0);
    innerBaseGroup.add(pcbBoard);

    // Central TriTech Neural SoC Package & Silicon Die
    const socPackage = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.045, 0.62),
      ribMetalMat
    );
    socPackage.position.set(0, 0.015, -0.34);
    innerBaseGroup.add(socPackage);

    const socDie = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.052, 0.34),
      siliconGlowMat
    );
    socDie.position.set(0, 0.018, -0.34);
    innerBaseGroup.add(socDie);

    // Twin Curved Copper Heatpipes sweeping from Center SoC to Left & Right Vapor Turbines
    [-1, 1].forEach((side) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.032, -0.34),
        new THREE.Vector3(side * 0.65, 0.034, -0.48),
        new THREE.Vector3(side * 1.38, 0.03, -0.68),
      ]);
      const pipeGeo = new THREE.TubeGeometry(curve, 20, 0.042, 10, false);
      const pipeMesh = new THREE.Mesh(pipeGeo, copperMat);
      innerBaseGroup.add(pipeMesh);

      // Spinning Vapor-Chamber Cooling Turbine Fan
      const fanHousing = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.035, 10, 28),
        ribMetalMat
      );
      fanHousing.rotation.x = Math.PI / 2;
      fanHousing.position.set(side * 1.42, 0.02, -0.68);
      innerBaseGroup.add(fanHousing);

      const rotor = new THREE.Group();
      rotor.position.set(side * 1.42, 0.02, -0.68);
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.04, 16),
        copperMat
      );
      rotor.add(hub);

      const bladeGeo = new THREE.BoxGeometry(0.28, 0.016, 0.048);
      for (let b = 0; b < 12; b++) {
        const blade = new THREE.Mesh(bladeGeo, ribMetalMat);
        const ang = (b / 12) * Math.PI * 2;
        blade.position.set(Math.cos(ang) * 0.22, 0, Math.sin(ang) * 0.22);
        blade.rotation.y = -ang + 0.35;
        blade.rotation.x = 0.25;
        rotor.add(blade);
      }
      innerBaseGroup.add(rotor);
      this.fanRotors.push(rotor);
    });

    // Segmented 6-Cell Lithium-Polymer Front Battery Array & NVMe Modules
    const batteryMat = applyInnerScanShader(
      new THREE.MeshStandardMaterial({
        color: '#111827',
        emissive: '#1e293b',
        emissiveIntensity: 0.35,
        metalness: 0.7,
        roughness: 0.32,
      }),
      this.xrayUniforms
    );
    for (let cell = 0; cell < 6; cell++) {
      const bx = -1.45 + cell * 0.58;
      const cellMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.044, 0.86),
        batteryMat
      );
      cellMesh.position.set(bx, 0.012, 0.68);
      innerBaseGroup.add(cellMesh);
    }

    // Internal Magnesium Structural Chassis Ribs
    [-1.88, -0.82, 0.82, 1.88].forEach((rx) => {
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(0.035, 0.052, 2.52),
        ribMetalMat
      );
      rib.position.set(rx, 0.012, 0);
      innerBaseGroup.add(rib);
    });

    // --- B3. Hinged Display Lid (Outer Animated OLED Screen + Inner Structural X-Ray!) ---
    this.lidPivot.position.set(0, baseH, -baseD / 2 + 0.06);
    // Open at ~103 degrees (slight backward tilt, matching reference image perspective)
    this.lidPivot.rotation.x = -0.21;
    this.laptopGroup.add(this.lidPivot);

    const lidW = 4.04;
    const lidH = 2.64;
    const lidThick = 0.095;

    // Outer Aluminum Lid Shell (Back & Perimeter Frame)
    const lidBack = new THREE.Mesh(
      new THREE.BoxGeometry(lidW, lidH, lidThick * 0.52),
      chassisOuterMat
    );
    lidBack.position.set(0, lidH / 2, -lidThick * 0.25);
    this.lidPivot.add(lidBack);

    // Front Dark Glass Bezel Frame
    const lidBezel = new THREE.Mesh(
      new THREE.BoxGeometry(lidW, lidH, lidThick * 0.48),
      bezelOuterMat
    );
    lidBezel.position.set(0, lidH / 2, lidThick * 0.24);
    this.lidPivot.add(lidBezel);

    // Active Live Animated OLED Display Plane (60fps CanvasTexture!)
    const displayPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(3.86, 2.48),
      screenOuterMat
    );
    displayPlane.position.set(0, lidH / 2 + 0.01, lidThick * 0.495);
    this.lidPivot.add(displayPlane);

    // --- B4. INNER ENGINEERING INSIDE THE DISPLAY LID (Revealed when hovering the Screen!) ---
    const lidInnerGroup = new THREE.Group();
    lidInnerGroup.position.set(0, lidH / 2, 0.002);
    this.lidPivot.add(lidInnerGroup);

    // Dark internal Mini-LED Backlight Matrix Substrate
    const matrixBack = new THREE.Mesh(
      new THREE.PlaneGeometry(3.74, 2.36),
      this.pcbMaterial
    );
    matrixBack.position.z = -0.01;
    lidInnerGroup.add(matrixBack);

    // Edolus-style Machined Diagonal X-Truss Structural Ribs behind the screen
    const diagLen = 4.15;
    [-1, 1].forEach((dir) => {
      const truss = new THREE.Mesh(
        new THREE.BoxGeometry(diagLen, 0.055, 0.024),
        ribMetalMat
      );
      truss.rotation.z = dir * 0.54;
      truss.position.z = 0.005;
      lidInnerGroup.add(truss);
    });

    // Horizontal & Vertical Display Bus Bars + Copper Ribbon Flex Cables
    const hBus = new THREE.Mesh(new THREE.BoxGeometry(3.68, 0.06, 0.026), copperMat);
    hBus.position.set(0, -0.98, 0.008);
    lidInnerGroup.add(hBus);

    [-1.1, -0.35, 0.35, 1.1].forEach((cx) => {
      const ribbon = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 2.2, 0.018),
        copperMat
      );
      ribbon.position.set(cx, 0, 0.002);
      lidInnerGroup.add(ribbon);
    });

    // Glowing Internal Wireframe TriTech "T" Holographic Core inside the Display
    const innerLogoCore = this.createExtrudedTriTechLogo(
      0.012,
      0.03,
      new THREE.MeshStandardMaterial({
        color: '#d8f29d',
        emissive: '#5eead4',
        emissiveIntensity: 1.35,
        wireframe: true,
      })
    );
    innerLogoCore.position.set(0, 0.24, 0.012);
    lidInnerGroup.add(innerLogoCore);

    // Invisible unified bounding hitbox for fast smooth Raycasting on the Hero Notebook
    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(4.35, 3.0, 3.2),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitBox.position.set(0, 1.32, -0.1);
    this.laptopGroup.add(hitBox);

    this.inspectables.push({
      mesh: hitBox,
      rimHex: '#D8F29D',
      resolveSubsystem: (localPt) => {
        if (localPt.y > 0.45) {
          return {
            componentLabel: 'OLED MATRIX // X-TRUSS & T-CON BUS',
            metricLabel: '120HZ · MINI-LED BACKPLANE',
          };
        }
        if (Math.abs(localPt.x) > 0.95 && localPt.z < 0.2) {
          return {
            componentLabel: 'COOLING // DUAL VAPOR TURBINES',
            metricLabel: '4,420 RPM · FLUXO TÉRMICO ATIVO',
          };
        }
        if (localPt.z > 0.35) {
          return {
            componentLabel: 'POWER // 6-CELL LI-PO & NVME GEN5',
            metricLabel: '99.6 Wh · 7,400 MB/S I/O',
          };
        }
        return {
          componentLabel: 'SILICON // TRITECH NEURAL CORE X1',
          metricLabel: '3.8 GHZ · ARQUITETURA INTEGRADA',
        };
      },
    });
  }

  /**
   * STAGE 2 (z = -9): Floating 3D Holographic Software Architecture Stack
   * (Frontend UI Outer Glass -> X-Ray reveals Internal API Nodes, Microservices & Database Core)
   */
  private buildStage2SoftwareArchitecture() {
    this.softwareGroup.position.set(1.45, 1.15, -9.5);
    this.softwareGroup.rotation.y = -0.32;
    this.scene.add(this.softwareGroup);

    const panelOuterMat = applyOuterXRayShader(
      new THREE.MeshStandardMaterial({
        color: '#121816',
        emissive: '#17231a',
        emissiveIntensity: 0.45,
        metalness: 0.78,
        roughness: 0.2,
      }),
      this.xrayUniforms,
      '#5EEAD4'
    );

    const uiAccentOuterMat = applyOuterXRayShader(
      new THREE.MeshStandardMaterial({
        color: '#d8f29d',
        emissive: '#d8f29d',
        emissiveIntensity: 0.55,
        metalness: 0.4,
        roughness: 0.25,
      }),
      this.xrayUniforms,
      '#5EEAD4'
    );

    const innerWireMat = applyInnerScanShader(
      new THREE.MeshStandardMaterial({
        color: '#5eead4',
        emissive: '#5eead4',
        emissiveIntensity: 1.1,
        wireframe: true,
      }),
      this.xrayUniforms,
      '#5EEAD4'
    );

    // 3 Layered Architectural Planes (UI Presentation, Logic Engine, Data Core)
    const zOffsets = [0.65, 0.0, -0.65];
    zOffsets.forEach((zo, layerIdx) => {
      const layer = new THREE.Group();
      layer.position.z = zo;

      // Outer sleek dark interface card
      const cardW = 3.1 - layerIdx * 0.22;
      const cardH = 1.95 - layerIdx * 0.14;
      const outerSlab = new THREE.Mesh(
        new THREE.BoxGeometry(cardW, cardH, 0.09),
        panelOuterMat
      );
      layer.add(outerSlab);

      // Sleek UI header bar & modular bento blocks on outer face
      const topBar = new THREE.Mesh(
        new THREE.BoxGeometry(cardW - 0.3, 0.06, 0.1),
        uiAccentOuterMat
      );
      topBar.position.set(0, cardH / 2 - 0.18, 0.005);
      layer.add(topBar);

      // Inner X-Ray Microservice Nodes & Circuit Grid enclosed inside the slab
      const innerGrid = new THREE.Mesh(
        new THREE.BoxGeometry(cardW - 0.16, cardH - 0.16, 0.045),
        this.pcbMaterial
      );
      layer.add(innerGrid);

      const nodeMesh = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.28 - layerIdx * 0.03, 1),
        innerWireMat
      );
      layer.add(nodeMesh);

      this.softwareGroup.add(layer);
      this.softwareLayers.push(layer);
    });

    // Connecting glowing data pillars linking the 3 software tiers
    const pillarMat = new THREE.MeshBasicMaterial({
      color: '#5eead4',
      transparent: true,
      opacity: 0.45,
    });
    [
      [-1.1, 0.6],
      [1.1, 0.6],
      [-1.1, -0.6],
      [1.1, -0.6],
    ].forEach(([px, py]) => {
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.012, 1.5, 8),
        pillarMat
      );
      beam.rotation.x = Math.PI / 2;
      beam.position.set(px, py, 0);
      this.softwareGroup.add(beam);
    });

    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 2.3, 1.8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.softwareGroup.add(hitBox);

    this.inspectables.push({
      mesh: hitBox,
      rimHex: '#5EEAD4',
      resolveSubsystem: (pt) =>
        pt.z > 0.2
          ? {
              componentLabel: 'FRONTEND // NEXT-GEN UI & EDGE SSR',
              metricLabel: 'LIGHTHOUSE 100 · < 45MS TTFB',
            }
          : {
              componentLabel: 'BACKEND // API GRAPH & DATABASE CLUSTER',
              metricLabel: 'ZERO-DOWNTIME · ESCALA AUTOMÁTICA',
            },
    });
  }

  /**
   * STAGE 3 (z = -21): Primary Neural Automation Core (Edolus PRIMARY NODE / REASONING homage)
   * Armored Obsidian Polyhedron -> X-Ray Cursor reveals blazing Golden-Cyan Synaptic Neural Lattice!
   */
  private buildStage3NeuralCore() {
    this.neuralGroup.position.set(-1.4, 1.05, -21.5);
    this.scene.add(this.neuralGroup);

    const armorOuterMat = applyOuterXRayShader(
      new THREE.MeshStandardMaterial({
        color: '#15191c',
        metalness: 0.9,
        roughness: 0.18,
        flatShading: true,
      }),
      this.xrayUniforms,
      '#F59E0B'
    );

    // Outer Armored Octahedral/Icosahedral Diamond Shell
    this.neuralOuterMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.42, 1),
      armorOuterMat
    );
    this.neuralGroup.add(this.neuralOuterMesh);

    // Inner Blazing Synaptic Lattice (Revealed by X-Ray Cursor!)
    const innerSynapseGroup = new THREE.Group();
    const wireBrain = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.12, 2),
      applyInnerScanShader(
        new THREE.MeshStandardMaterial({
          color: '#f59e0b',
          emissive: '#f59e0b',
          emissiveIntensity: 1.4,
          wireframe: true,
        }),
        this.xrayUniforms,
        '#F59E0B'
      )
    );
    innerSynapseGroup.add(wireBrain);

    const quantumHeart = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.58, 0),
      new THREE.MeshStandardMaterial({
        color: '#5eead4',
        emissive: '#5eead4',
        emissiveIntensity: 1.8,
        roughness: 0.1,
      })
    );
    innerSynapseGroup.add(quantumHeart);
    this.neuralInnerCore = innerSynapseGroup;
    this.neuralGroup.add(innerSynapseGroup);

    // Orbiting Autonomous Bot & CRM Satellites
    this.neuralGroup.add(this.neuralOrbitGroup);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#d8f29d',
      transparent: true,
      opacity: 0.22,
    });
    [1.95, 2.35].forEach((rad, idx) => {
      const orbitRing = new THREE.Mesh(
        new THREE.TorusGeometry(rad, 0.008, 8, 90),
        ringMat
      );
      orbitRing.rotation.x = idx === 0 ? 1.15 : -0.75;
      orbitRing.rotation.y = idx === 0 ? 0.35 : -0.4;
      this.neuralOrbitGroup.add(orbitRing);
    });

    const nodeMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#f59e0b',
      emissiveIntensity: 1.2,
    });
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const sat = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), nodeMat);
      sat.position.set(
        Math.cos(ang) * 2.05,
        Math.sin(ang * 2) * 0.55,
        Math.sin(ang) * 2.05
      );
      this.neuralOrbitGroup.add(sat);
    }

    const hitBox = new THREE.Mesh(
      new THREE.SphereGeometry(1.75, 16, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.neuralGroup.add(hitBox);

    this.inspectables.push({
      mesh: hitBox,
      rimHex: '#F59E0B',
      resolveSubsystem: () => ({
        componentLabel: 'NEURAL ENGINE // AGENTES IA & AUTOMAÇÃO 24/7',
        metricLabel: 'LATÊNCIA 0.7S · WHATSAPP + CRM + WEBHOOKS',
      }),
    });
  }

  /**
   * STAGE 4 (z = -34): // COMPUTE_CORE Hardware & Maintenance Lab
   * Precision Workstation Tower over Reflective Grid Floor + Volumetric Light Beam
   */
  private buildStage4HardwareLab() {
    this.hardwareGroup.position.set(1.4, 0.55, -34.0);
    this.hardwareGroup.rotation.y = -0.38;
    this.scene.add(this.hardwareGroup);

    // Subtle Edolus-style Server Hall Grid Floor
    const gridHelper = new THREE.GridHelper(24, 32, '#d8f29d', '#162019');
    gridHelper.position.set(-1.4, -1.65, 0);
    (gridHelper.material as THREE.Material).transparent = true;
    (gridHelper.material as THREE.Material).opacity = 0.26;
    this.hardwareGroup.add(gridHelper);

    // Volumetric Golden-Lime Backlight Cone behind Workstation
    const coneMat = new THREE.MeshBasicMaterial({
      color: '#d8f29d',
      transparent: true,
      opacity: 0.055,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const lightCone = new THREE.Mesh(new THREE.ConeGeometry(3.4, 5.5, 24, 1, true), coneMat);
    lightCone.position.set(0, 1.1, -1.2);
    this.hardwareGroup.add(lightCone);

    // Outer Workstation Chassis (with X-Ray Cutaway!)
    const towerOuterMat = applyOuterXRayShader(
      new THREE.MeshStandardMaterial({
        color: '#171a1c',
        metalness: 0.88,
        roughness: 0.24,
      }),
      this.xrayUniforms,
      '#F59E0B'
    );

    const towerShell = new THREE.Mesh(
      new THREE.BoxGeometry(1.58, 2.55, 2.15),
      towerOuterMat
    );
    this.hardwareGroup.add(towerShell);

    // Front Status Accent Bar on Outer Tower
    const frontStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 2.1, 0.05),
      applyOuterXRayShader(
        new THREE.MeshStandardMaterial({
          color: '#d8f29d',
          emissive: '#d8f29d',
          emissiveIntensity: 1.1,
        }),
        this.xrayUniforms,
        '#F59E0B'
      )
    );
    frontStrip.position.set(0.76, 0, 1.06);
    this.hardwareGroup.add(frontStrip);

    // Inner Workstation Engineering (Motherboard, Triple-Fan GPU, Copper Cooler & Liquid Tubes!)
    const innerRig = new THREE.Group();
    this.hardwareGroup.add(innerRig);

    const mobo = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 2.15, 1.82),
      this.pcbMaterial
    );
    mobo.position.set(0.42, 0.05, -0.05);
    innerRig.add(mobo);

    const copperMat = applyInnerScanShader(
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        metalness: 0.92,
        roughness: 0.18,
      }),
      this.xrayUniforms,
      '#F59E0B'
    );

    // CPU Liquid Block + Cooling Tubes
    const cpuBlock = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.18, 20),
      new THREE.MeshStandardMaterial({
        color: '#0f172a',
        emissive: '#5eead4',
        emissiveIntensity: 1.3,
      })
    );
    cpuBlock.rotation.z = Math.PI / 2;
    cpuBlock.position.set(0.28, 0.52, -0.18);
    innerRig.add(cpuBlock);

    const tubeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.22, 0.52, -0.18),
      new THREE.Vector3(-0.18, 0.72, 0.32),
      new THREE.Vector3(-0.05, 1.05, 0.72),
    ]);
    const aioTube = new THREE.Mesh(
      new THREE.TubeGeometry(tubeCurve, 18, 0.036, 10, false),
      new THREE.MeshStandardMaterial({
        color: '#5eead4',
        emissive: '#0d9488',
        emissiveIntensity: 0.65,
      })
    );
    innerRig.add(aioTube);

    // GPU Brick + Triple Spinning Cooling Fans
    const gpuBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.26, 1.56),
      copperMat
    );
    gpuBody.position.set(0.02, -0.32, 0.02);
    innerRig.add(gpuBody);

    [-0.5, 0, 0.5].forEach((fz) => {
      const fanGroup = new THREE.Group();
      fanGroup.position.set(-0.62, 0.42 - fz * 0.7, 0.96);
      // Front intake triple fans inside tower
      const bladeGeo = new THREE.BoxGeometry(0.02, 0.22, 0.055);
      for (let b = 0; b < 9; b++) {
        const blade = new THREE.Mesh(bladeGeo, copperMat);
        const a = (b / 9) * Math.PI * 2;
        blade.position.set(0, Math.cos(a) * 0.14, Math.sin(a) * 0.14);
        blade.rotation.x = a;
        fanGroup.add(blade);
      }
      // Position along front intake stack
      fanGroup.position.set(0.0, fz * 1.15, 0.92);
      fanGroup.rotation.y = Math.PI / 2;
      innerRig.add(fanGroup);
      this.hardwareFans.push(fanGroup);
    });

    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.85, 2.8, 2.4),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.hardwareGroup.add(hitBox);

    this.inspectables.push({
      mesh: hitBox,
      rimHex: '#F59E0B',
      resolveSubsystem: (pt) =>
        pt.y > 0.15
          ? {
              componentLabel: 'THERMAL // AIO LIQUID LOOP & VRM 16-PHASE',
              metricLabel: 'TEMP 39°C · PASTA TÉRMICA & AIRFLOW OTIMIZADOS',
            }
          : {
              componentLabel: 'GPU & STORAGE // DIAGNÓSTICO DE PRECISÃO',
              metricLabel: '100% ESTABILIDADE · LIMPEZA & UPGRADE PRO',
            },
    });
  }

  /**
   * STAGE 5 (z = -47): Edolus-inspired Undulating Sine-Wave Particle Field
   * shimmering beneath the Horizontal Ecosystem & Showcase Cards
   */
  private buildStage5WaveField() {
    const cols = 58;
    const rows = 36;
    const count = cols * rows;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    const cLime = new THREE.Color('#d8f29d');
    const cGold = new THREE.Color('#f59e0b');
    const cCyan = new THREE.Color('#5eead4');

    let ptr = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = (c / (cols - 1) - 0.5) * 18.0;
        const z = -47.0 + (r / (rows - 1) - 0.5) * 12.0;
        positions[ptr * 3] = x;
        positions[ptr * 3 + 1] = -1.35;
        positions[ptr * 3 + 2] = z;

        const mixT = c / cols;
        const col = mixT < 0.5 ? cLime.clone().lerp(cCyan, mixT * 2) : cCyan.clone().lerp(cGold, (mixT - 0.5) * 2);
        colors[ptr * 3] = col.r;
        colors[ptr * 3 + 1] = col.g;
        colors[ptr * 3 + 2] = col.b;
        ptr++;
      }
    }

    this.waveBasePositions = new Float32Array(positions);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.065,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.wavePoints = new THREE.Points(geo, mat);
    this.scene.add(this.wavePoints);
  }

  /**
   * STAGE 6 (z = -60): Monumental 3D Extruded TriTech "T" Monolith Finale
   */
  private buildStage6TriTechMonolith() {
    this.emblemGroup.position.set(0, 0.9, -60.0);
    this.scene.add(this.emblemGroup);

    const outerMonolithMat = applyOuterXRayShader(
      new THREE.MeshStandardMaterial({
        color: '#e5eedc',
        metalness: 0.92,
        roughness: 0.16,
      }),
      this.xrayUniforms,
      '#D8F29D'
    );

    const outerLogo3D = this.createExtrudedTriTechLogo(0.036, 0.34, outerMonolithMat);
    this.emblemGroup.add(outerLogo3D);

    // Internal Glowing X-Ray Circuit Lattice inside the 3D TriTech Monolith!
    const innerLogo3D = this.createExtrudedTriTechLogo(
      0.0345,
      0.22,
      new THREE.MeshStandardMaterial({
        color: '#d8f29d',
        emissive: '#f59e0b',
        emissiveIntensity: 1.45,
        wireframe: true,
      })
    );
    this.emblemGroup.add(innerLogo3D);

    // Subtle orbital constellation ring around monolith
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.008, 8, 100),
      new THREE.MeshBasicMaterial({
        color: '#d8f29d',
        transparent: true,
        opacity: 0.25,
      })
    );
    halo.rotation.x = 1.1;
    this.emblemGroup.add(halo);

    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 3.8, 0.9),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.emblemGroup.add(hitBox);

    this.inspectables.push({
      mesh: hitBox,
      rimHex: '#D8F29D',
      resolveSubsystem: () => ({
        componentLabel: 'TRITECH MONOLITH // SOFTWARE · IA · HARDWARE',
        metricLabel: 'PRONTO PARA INICIAR SEU PROJETO',
      }),
    });
  }

  /**
   * Extrudes the exact 3 geometric polygons of the TriTech "T" emblem into centered 3D geometry.
   */
  private createExtrudedTriTechLogo(
    scale: number,
    depth: number,
    material: THREE.Material
  ): THREE.Group {
    const group = new THREE.Group();
    TRITECH_LOGO_POLYGONS.forEach((poly) => {
      const shape = new THREE.Shape();
      poly.forEach(([px, py], i) => {
        const x = (px - 50) * scale;
        const y = (56 - py) * scale; // Flip SVG Y-down into 3D Y-up
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      });
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: depth * 0.08,
        bevelSize: scale * 0.45,
        bevelSegments: 2,
      });
      geo.translate(0, 0, -depth / 2);
      const mesh = new THREE.Mesh(geo, material);
      group.add(mesh);
    });
    return group;
  }

  /**
   * Edolus-inspired glowing curved 3D data filaments connecting every stage along the Z-axis.
   */
  private buildDataFilaments() {
    const filamentColors = ['#d8f29d', '#5eead4', '#f59e0b'];
    for (let i = 0; i < 3; i++) {
      const offset = (i - 1) * 0.65;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(offset * 0.5, 1.0, -0.6),
        new THREE.Vector3(1.45 + offset, 1.15, -9.5),
        new THREE.Vector3(-1.4 + offset, 1.05, -21.5),
        new THREE.Vector3(1.4 + offset, 0.65, -34.0),
        new THREE.Vector3(offset * 1.4, -0.4, -47.0),
        new THREE.Vector3(offset * 0.4, 0.9, -60.0),
      ]);

      const points = curve.getPoints(220);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
      const lineMat = new THREE.LineBasicMaterial({
        color: filamentColors[i],
        transparent: true,
        opacity: 0.16,
      });
      this.scene.add(new THREE.Line(lineGeo, lineMat));
    }
  }

  private buildAmbientParticles() {
    const count = 420;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 16;
      pos[i * 3 + 1] = -1.2 + Math.random() * 6.0;
      pos[i * 3 + 2] = 4.0 - Math.random() * 68.0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: '#dcefa8',
      size: 0.045,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ambientParticles = new THREE.Points(geo, mat);
    this.scene.add(this.ambientParticles);
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize, { passive: true });
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', this.handlePointerMove, { passive: true });
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth;
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.updateDrawingBufferUniform();
  };

  private handlePointerMove = (e: PointerEvent) => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const normX = (e.clientX - rect.left) / rect.width;
    const normYTop = (e.clientY - rect.top) / rect.height;

    this.pointerUV.set(normX, 1.0 - normYTop);
    this.pointerNDC.set(normX * 2 - 1, -(normYTop * 2 - 1));
    this.hasPointerMoved = true;

    const targetEl = e.target as HTMLElement | null;
    this.overForegroundUI = Boolean(targetEl?.closest?.('[data-ui-interactive]'));

    document.documentElement.style.setProperty('--cursor-x', `${e.clientX}px`);
    document.documentElement.style.setProperty('--cursor-y', `${e.clientY}px`);
  };

  public setScrollProgress(progress: number) {
    this.scrollProgress = Math.max(0, Math.min(1, progress));
  }

  public togglePinnedXRay(): boolean {
    this.manualXRayPinned = !this.manualXRayPinned;
    if (this.manualXRayPinned && !this.hasPointerMoved) {
      this.pointerUV.set(0.5, 0.52);
      this.pointerNDC.set(0, 0.04);
    }
    return this.manualXRayPinned;
  }

  private evaluateCameraKeyframes(p: number) {
    // 6 Cinematic Camera Keyframes mapped smoothly across scrollProgress 0..1
    const keyframes = [
      // 0.00: Stage 1 Hero Low-Angle 3/4 Notebook & Pedestal (Full Pedestal & Screen Framed Cleanly)
      {
        at: 0.0,
        pos: new THREE.Vector3(-0.26, 1.18, 6.15),
        look: new THREE.Vector3(0.0, 0.72, -0.35),
      },
      // 0.14: Closer zoom onto the Animated Laptop Screen before diving through!
      {
        at: 0.14,
        pos: new THREE.Vector3(0.0, 1.32, 2.55),
        look: new THREE.Vector3(0.0, 1.26, -1.2),
      },
      // 0.28: Stage 2 Floating 3D Software Architecture (offset right, text on left)
      {
        at: 0.28,
        pos: new THREE.Vector3(-0.35, 1.25, -4.4),
        look: new THREE.Vector3(0.85, 1.12, -9.5),
      },
      // 0.46: Stage 3 Primary Neural Automation Core (offset left, text on right)
      {
        at: 0.46,
        pos: new THREE.Vector3(0.45, 1.18, -16.2),
        look: new THREE.Vector3(-0.85, 1.05, -21.5),
      },
      // 0.64: Stage 4 // COMPUTE_CORE Hardware Lab (offset right, text on left)
      {
        at: 0.64,
        pos: new THREE.Vector3(-0.45, 0.88, -28.6),
        look: new THREE.Vector3(0.85, 0.55, -34.0),
      },
      // 0.80: Stage 5 Sine-Wave Ecosystem Matrix
      {
        at: 0.80,
        pos: new THREE.Vector3(0.0, 1.35, -41.5),
        look: new THREE.Vector3(0.0, -0.35, -48.0),
      },
      // 1.00: Stage 6 Monumental 3D TriTech Monolith Finale
      {
        at: 1.0,
        pos: new THREE.Vector3(0.0, 0.95, -53.8),
        look: new THREE.Vector3(0.0, 0.9, -60.0),
      },
    ];

    let i = 0;
    while (i < keyframes.length - 2 && p > keyframes[i + 1].at) {
      i++;
    }
    const k0 = keyframes[i];
    const k1 = keyframes[i + 1];
    const localT = Math.max(0, Math.min(1, (p - k0.at) / Math.max(0.0001, k1.at - k0.at)));
    // Smoothstep easing between keyframes for fluid cinematic motion
    const eased = localT * localT * (3 - 2 * localT);

    const pos = k0.pos.clone().lerp(k1.pos, eased);
    const look = k0.look.clone().lerp(k1.look, eased);

    // Subtle mouse parallax
    const px = (this.smoothPointerUV.x - 0.5) * 0.34;
    const py = (this.smoothPointerUV.y - 0.5) * 0.2;
    pos.x += px;
    pos.y += py;

    this.camera.position.copy(pos);
    this.camera.lookAt(look);

    // Keep dynamic point lights travelling near the camera so every stage has rich specular highlights
    this.rimLight.position.set(pos.x - 3.5, pos.y + 2.0, pos.z - 5.5);
    this.fillLight.position.set(pos.x + 3.4, pos.y + 0.6, pos.z - 3.0);
  }

  private animate = () => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.animate);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    // 1. Smooth scroll & pointer damping
    this.smoothScroll += (this.scrollProgress - this.smoothScroll) * Math.min(1, dt * 8.5);
    this.smoothPointerUV.lerp(this.pointerUV, Math.min(1, dt * 14));

    // 2. Update Camera along 3D Scroll Journey
    this.evaluateCameraKeyframes(this.smoothScroll);

    // 3. Raycast Inspectable 3D Products for Cursor X-Ray Cutaway Portal
    let hitTarget: InspectableTarget | null = null;
    let hitPointWorld: THREE.Vector3 | null = null;

    if ((this.hasPointerMoved || this.manualXRayPinned) && !this.overForegroundUI) {
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      const hitMeshes = this.inspectables.map((item) => item.mesh);
      const hits = this.raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0 && hits[0].distance < 16) {
        const matched = this.inspectables.find((item) => item.mesh === hits[0].object);
        if (matched) {
          hitTarget = matched;
          hitPointWorld = hits[0].point;
        }
      }
    }

    const shouldActivateXRay =
      !this.overForegroundUI && (Boolean(hitTarget) || this.manualXRayPinned);
    this.xrayTargetStrength = shouldActivateXRay ? 1.0 : 0.0;
    this.xrayStrength +=
      (this.xrayTargetStrength - this.xrayStrength) * Math.min(1, dt * 10.5);

    if (hitTarget) {
      this.xrayUniforms.uRimColor.value.set(hitTarget.rimHex);
    }

    // Update Shared GLSL Uniforms
    this.xrayUniforms.uTime.value = elapsed;
    this.xrayUniforms.uCursorUV.value.copy(this.smoothPointerUV);
    this.xrayUniforms.uXRayStrength.value = this.xrayStrength;
    this.pcbMaterial.uniforms.uTime.value = elapsed;

    // Modulate optional spatial Web Audio scanner resonance
    soundEngine.setXRayResonance(this.xrayStrength, this.smoothPointerUV.x);

    // Emit HUD Telemetry only when active state or label changes
    const stageIndex = Math.min(
      5,
      Math.floor(this.smoothScroll * 6)
    );
    let componentLabel = 'LENTE X-RAY // PASSE O CURSOR NO PRODUTO';
    let metricLabel = 'INSPEÇÃO INTERNA EM TEMPO REAL';

    if (hitTarget && hitPointWorld) {
      const localPt = hitTarget.mesh.worldToLocal(hitPointWorld.clone());
      const resolved = hitTarget.resolveSubsystem(localPt);
      componentLabel = resolved.componentLabel;
      metricLabel = resolved.metricLabel;
    } else if (this.manualXRayPinned) {
      componentLabel = 'MODO X-RAY FIXO // ATIVO';
      metricLabel = 'ARRASTE OU TOQUE PARA INSPECIONAR';
    }

    const flipTooltipLeft = this.smoothPointerUV.x > 0.54;
    const telemetryKey = `${shouldActivateXRay}|${stageIndex}|${componentLabel}|${flipTooltipLeft}|${this.overForegroundUI}`;
    if (telemetryKey !== this.lastTelemetryKey && this.onTelemetry) {
      this.lastTelemetryKey = telemetryKey;
      this.onTelemetry({
        active: shouldActivateXRay,
        componentLabel,
        metricLabel,
        stageIndex,
        flipTooltipLeft,
        overForegroundUI: this.overForegroundUI,
      });
    }

    // 4. Stage-specific 60fps Object Animations
    // Stage 1: Live OLED Laptop Screen + Spinning Internal Vapor-Chamber Fans + Subtle Lid Tilt on Scroll
    if (this.smoothScroll < 0.35) {
      this.laptopScreen.render(elapsed, this.smoothScroll, {
        x: this.smoothPointerUV.x,
        y: this.smoothPointerUV.y,
        xray: this.xrayStrength,
      });
    }
    this.lidPivot.rotation.x = -0.21 - Math.min(0.22, this.smoothScroll * 0.9);
    this.laptopGroup.rotation.y = (this.smoothPointerUV.x - 0.5) * 0.14;
    this.fanRotors.forEach((fan, idx) => {
      fan.rotation.y += dt * (idx === 0 ? 19.0 : -19.0);
    });

    // Stage 2: Breathing layered 3D Software Architecture stack
    this.softwareLayers.forEach((layer, idx) => {
      const baseZ = (1 - idx) * 0.68;
      layer.position.z = baseZ + Math.sin(elapsed * 1.4 + idx) * 0.08;
      layer.position.y = Math.cos(elapsed * 1.1 + idx * 0.8) * 0.04;
    });

    // Stage 3: Rotating Armored Neural Polyhedron & Inner Quantum Core
    this.neuralOuterMesh.rotation.y = elapsed * 0.24;
    this.neuralOuterMesh.rotation.x = Math.sin(elapsed * 0.4) * 0.18;
    this.neuralInnerCore.rotation.y = -elapsed * 0.65;
    this.neuralInnerCore.rotation.z = elapsed * 0.35;
    this.neuralOrbitGroup.rotation.y = elapsed * 0.38;

    // Stage 4: Spinning Workstation Intake Fans
    this.hardwareFans.forEach((fan) => {
      fan.rotation.x += dt * 16.0;
    });

    // Stage 5: Undulating Sine-Wave Particle Field
    const waveAttr = this.wavePoints.geometry.getAttribute(
      'position'
    ) as THREE.BufferAttribute;
    const arr = waveAttr.array as Float32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const bx = this.waveBasePositions[i];
      const bz = this.waveBasePositions[i + 2];
      arr[i + 1] =
        -1.35 +
        Math.sin(bx * 0.55 + elapsed * 1.6) * 0.32 +
        Math.cos(bz * 0.65 - elapsed * 1.2) * 0.26;
    }
    waveAttr.needsUpdate = true;

    // Stage 6: Slow Monumental Float & Tilt on 3D TriTech Monolith
    this.emblemGroup.rotation.y =
      Math.sin(elapsed * 0.55) * 0.26 + (this.smoothPointerUV.x - 0.5) * 0.32;
    this.emblemGroup.position.y = 0.9 + Math.sin(elapsed * 1.1) * 0.08;

    // 5. Render Scene
    this.renderer.render(this.scene, this.camera);
  };

  public dispose() {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerdown', this.handlePointerMove);

    this.laptopScreen.dispose();
    this.pcbMaterial.dispose();
    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
