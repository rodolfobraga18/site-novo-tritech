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
  parentGroup: THREE.Group;
  rimHex: string;
  resolveSubsystem: (localPoint: THREE.Vector3) => {
    componentLabel: string;
    metricLabel: string;
  };
}

interface CameraKeyframe {
  at: number;
  pos: THREE.Vector3;
  look: THREE.Vector3;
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
  private waveMaterial!: THREE.ShaderMaterial;

  private scrollProgress = 0;
  private smoothScroll = 0;

  private pointerUV = new THREE.Vector2(0.5, 0.5);
  private smoothPointerUV = new THREE.Vector2(0.5, 0.5);
  private pointerNDC = new THREE.Vector2(0, 0);
  private hasPointerMoved = false;
  private overForegroundUI = false;
  private pointerDirty = true;

  private xrayStrength = 0;
  private xrayTargetStrength = 0;
  private manualXRayPinned = false;

  private raycaster = new THREE.Raycaster();
  private inspectables: InspectableTarget[] = [];
  private visibleHitMeshes: THREE.Object3D[] = [];
  private cachedHitTarget: InspectableTarget | null = null;
  private cachedHitPointWorld = new THREE.Vector3();
  private hasCachedHit = false;
  private lastRaycastTime = -1;

  // Pre-allocated scratch math vectors (zero GC allocations per frame!)
  private tmpPos = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();
  private tmpLocalPt = new THREE.Vector3();
  private tmpBufferSize = new THREE.Vector2();

  private readonly cameraKeyframes: CameraKeyframe[] = [
    {
      at: 0.0,
      pos: new THREE.Vector3(-0.26, 1.18, 6.15),
      look: new THREE.Vector3(0.0, 0.72, -0.35),
    },
    {
      at: 0.14,
      pos: new THREE.Vector3(0.0, 1.32, 2.55),
      look: new THREE.Vector3(0.0, 1.26, -1.2),
    },
    {
      at: 0.28,
      pos: new THREE.Vector3(-0.35, 1.25, -4.4),
      look: new THREE.Vector3(0.85, 1.12, -9.5),
    },
    {
      at: 0.46,
      pos: new THREE.Vector3(0.45, 1.18, -16.2),
      look: new THREE.Vector3(-0.85, 1.05, -21.5),
    },
    {
      at: 0.64,
      pos: new THREE.Vector3(-0.45, 0.88, -28.6),
      look: new THREE.Vector3(0.85, 0.55, -34.0),
    },
    {
      at: 0.8,
      pos: new THREE.Vector3(0.0, 1.35, -41.5),
      look: new THREE.Vector3(0.0, -0.35, -48.0),
    },
    {
      at: 1.0,
      pos: new THREE.Vector3(0.0, 0.95, -53.8),
      look: new THREE.Vector3(0.0, 0.9, -60.0),
    },
  ];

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

  private waveGroup = new THREE.Group();
  private emblemGroup = new THREE.Group();
  private ambientParticles!: THREE.Points;

  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.PointLight;
  private fillLight!: THREE.PointLight;

  // Dynamic DPR auto-scaler for guaranteed smooth FPS on any GPU
  private currentDpr: number;
  private fpsFrameCount = 0;
  private fpsAccumTime = 0;

  private clock = new THREE.Clock();
  private rafId = 0;
  private disposed = false;

  private lastTelemetryKey = '';
  private onTelemetry?: (telemetry: XRayTelemetry) => void;

  constructor(container: HTMLElement, onTelemetry?: (telemetry: XRayTelemetry) => void) {
    this.container = container;
    this.onTelemetry = onTelemetry;

    // Cap initial pixel ratio at 1.5 for crisp visuals at half the fragment load of 2.0
    this.currentDpr = Math.min(window.devicePixelRatio || 1, 1.5);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.setPixelRatio(this.currentDpr);
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#050706');
    this.scene.fog = new THREE.FogExp2('#050706', 0.032);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.68;

    this.camera = new THREE.PerspectiveCamera(
      40,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      85
    );
    this.camera.position.set(-0.26, 1.18, 6.15);

    this.xrayUniforms = createSharedXRayUniforms();
    this.updateDrawingBufferUniform();
    this.laptopScreen = new LaptopScreenCanvas();
    this.pcbMaterial = createAnimatedPCBMaterial();

    this.setupLights();
    this.buildStage1HeroNotebook();
    this.buildStage2SoftwareArchitecture();
    this.buildStage3NeuralCore();
    this.buildStage4HardwareLab();
    this.buildStage5WaveField();
    this.buildStage6TriTechMonolith();
    this.buildDataFilaments();
    this.buildAmbientParticles();

    this.updateStageCulling(0);
    this.bindEvents();
    this.animate();
  }

  private updateDrawingBufferUniform() {
    this.renderer.getDrawingBufferSize(this.tmpBufferSize);
    this.xrayUniforms.uDrawingBufferSize.value.copy(this.tmpBufferSize);
  }

  private setupLights() {
    const ambient = new THREE.AmbientLight('#dcefa8', 0.25);
    this.scene.add(ambient);

    this.keyLight = new THREE.DirectionalLight('#e8f7be', 2.1);
    this.keyLight.position.set(4.5, 6.5, 4.0);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.PointLight('#d8f29d', 8.0, 22, 1.6);
    this.rimLight.position.set(-3.6, 2.8, -2.5);
    this.scene.add(this.rimLight);

    this.fillLight = new THREE.PointLight('#5eead4', 4.2, 20, 1.6);
    this.fillLight.position.set(3.2, 1.4, 2.8);
    this.scene.add(this.fillLight);
  }

  /**
   * STAGE 1 (z = 0): Hero 3D Precision Notebook resting on a translucent mineral-glass pedestal.
   * NOTE: Uses single-pass transparent PBR instead of `transmission` (eliminates 2x full-scene render pass!).
   */
  private buildStage1HeroNotebook() {
    this.heroGroup.position.set(0, 0, 0);
    this.scene.add(this.heroGroup);

    // Single-pass translucent mineral-jade pedestal slab (zero double-render overhead!)
    const pedestalGeo = new THREE.BoxGeometry(5.3, 0.3, 3.85);
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: '#223a20',
      emissive: '#3b5d22',
      emissiveIntensity: 0.44,
      metalness: 0.28,
      roughness: 0.16,
      transparent: true,
      opacity: 0.78,
    });
    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.position.set(0, -0.22, 0.08);
    this.heroGroup.add(pedestal);

    // Crisp luminous mineral edge outline on pedestal
    const pedestalEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(pedestalGeo),
      new THREE.LineBasicMaterial({
        color: '#d8f29d',
        transparent: true,
        opacity: 0.28,
      })
    );
    pedestalEdges.position.copy(pedestal.position);
    this.heroGroup.add(pedestalEdges);

    // Inner glowing subsurface core plate under pedestal
    const underGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(4.85, 3.35),
      new THREE.MeshBasicMaterial({
        color: '#b7dc78',
        transparent: true,
        opacity: 0.2,
      })
    );
    underGlow.rotation.x = -Math.PI / 2;
    underGlow.position.set(0, -0.365, 0.08);
    this.heroGroup.add(underGlow);

    // Dark obsidian ground table + scattered dark volcanic pebbles (single InstancedMesh draw call)
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 26),
      new THREE.MeshStandardMaterial({
        color: '#060807',
        roughness: 0.85,
        metalness: 0.18,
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
    const rockCount = 44;
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < rockCount; i++) {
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

    // 3D Notebook Assembly
    this.laptopGroup.position.set(0, -0.06, 0.05);
    this.heroGroup.add(this.laptopGroup);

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

    // Outer Laptop Base
    const baseW = 4.08;
    const baseH = 0.14;
    const baseD = 2.72;
    const baseChassis = new THREE.Mesh(
      new THREE.BoxGeometry(baseW, baseH, baseD),
      chassisOuterMat
    );
    baseChassis.position.set(0, baseH / 2, 0);
    this.laptopGroup.add(baseChassis);

    const wellMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.56, 0.015, 1.32),
      darkDeckOuterMat
    );
    wellMesh.position.set(0, baseH + 0.002, -0.32);
    this.laptopGroup.add(wellMesh);

    // 60 Precision Instanced Keycaps (1 draw call)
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
        dummy.position.set(-1.62 + c * 0.295, baseH + 0.014, -0.84 + r * 0.255);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        keysInstanced.setMatrixAt(kIdx++, dummy.matrix);
      }
    }
    this.laptopGroup.add(keysInstanced);

    const trackpad = new THREE.Mesh(
      new THREE.BoxGeometry(1.38, 0.008, 0.82),
      darkDeckOuterMat
    );
    trackpad.position.set(0, baseH + 0.003, 0.84);
    this.laptopGroup.add(trackpad);

    // Inner Engineering inside Base (Revealed by X-Ray Cursor)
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

    const pcbBoard = new THREE.Mesh(
      new THREE.BoxGeometry(3.86, 0.028, 2.48),
      this.pcbMaterial
    );
    pcbBoard.position.set(0, -0.015, 0);
    innerBaseGroup.add(pcbBoard);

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

    [-1, 1].forEach((side) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.032, -0.34),
        new THREE.Vector3(side * 0.65, 0.034, -0.48),
        new THREE.Vector3(side * 1.38, 0.03, -0.68),
      ]);
      const pipeMesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 14, 0.042, 8, false),
        copperMat
      );
      innerBaseGroup.add(pipeMesh);

      const fanHousing = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.035, 8, 20),
        ribMetalMat
      );
      fanHousing.rotation.x = Math.PI / 2;
      fanHousing.position.set(side * 1.42, 0.02, -0.68);
      innerBaseGroup.add(fanHousing);

      const rotor = new THREE.Group();
      rotor.position.set(side * 1.42, 0.02, -0.68);
      rotor.add(
        new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12), copperMat)
      );

      // Single InstancedMesh for fan blades (1 draw call per fan!)
      const bladeGeo = new THREE.BoxGeometry(0.28, 0.016, 0.048);
      const blades = new THREE.InstancedMesh(bladeGeo, ribMetalMat, 10);
      for (let b = 0; b < 10; b++) {
        const ang = (b / 10) * Math.PI * 2;
        dummy.position.set(Math.cos(ang) * 0.22, 0, Math.sin(ang) * 0.22);
        dummy.rotation.set(0.25, -ang + 0.35, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        blades.setMatrixAt(b, dummy.matrix);
      }
      rotor.add(blades);
      innerBaseGroup.add(rotor);
      this.fanRotors.push(rotor);
    });

    // Instanced 6-cell Battery Pack (1 draw call)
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
    const batteryCells = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.5, 0.044, 0.86),
      batteryMat,
      6
    );
    for (let cell = 0; cell < 6; cell++) {
      dummy.position.set(-1.45 + cell * 0.58, 0.012, 0.68);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      batteryCells.setMatrixAt(cell, dummy.matrix);
    }
    innerBaseGroup.add(batteryCells);

    // Instanced Structural Chassis Ribs (1 draw call)
    const ribOffsets = [-1.88, -0.82, 0.82, 1.88];
    const ribsInstanced = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.035, 0.052, 2.52),
      ribMetalMat,
      ribOffsets.length
    );
    ribOffsets.forEach((rx, idx) => {
      dummy.position.set(rx, 0.012, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ribsInstanced.setMatrixAt(idx, dummy.matrix);
    });
    innerBaseGroup.add(ribsInstanced);

    // Hinged Display Lid
    this.lidPivot.position.set(0, baseH, -baseD / 2 + 0.06);
    this.lidPivot.rotation.x = -0.21;
    this.laptopGroup.add(this.lidPivot);

    const lidW = 4.04;
    const lidH = 2.64;
    const lidThick = 0.095;

    const lidBack = new THREE.Mesh(
      new THREE.BoxGeometry(lidW, lidH, lidThick * 0.52),
      chassisOuterMat
    );
    lidBack.position.set(0, lidH / 2, -lidThick * 0.25);
    this.lidPivot.add(lidBack);

    const lidBezel = new THREE.Mesh(
      new THREE.BoxGeometry(lidW, lidH, lidThick * 0.48),
      bezelOuterMat
    );
    lidBezel.position.set(0, lidH / 2, lidThick * 0.24);
    this.lidPivot.add(lidBezel);

    const displayPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(3.86, 2.48),
      screenOuterMat
    );
    displayPlane.position.set(0, lidH / 2 + 0.01, lidThick * 0.495);
    this.lidPivot.add(displayPlane);

    // Inner Display Lid Engineering (Revealed by X-Ray Cursor over the Screen)
    const lidInnerGroup = new THREE.Group();
    lidInnerGroup.position.set(0, lidH / 2, 0.002);
    this.lidPivot.add(lidInnerGroup);

    const matrixBack = new THREE.Mesh(
      new THREE.PlaneGeometry(3.74, 2.36),
      this.pcbMaterial
    );
    matrixBack.position.z = -0.01;
    lidInnerGroup.add(matrixBack);

    [-1, 1].forEach((dir) => {
      const truss = new THREE.Mesh(
        new THREE.BoxGeometry(4.15, 0.055, 0.024),
        ribMetalMat
      );
      truss.rotation.z = dir * 0.54;
      truss.position.z = 0.005;
      lidInnerGroup.add(truss);
    });

    const hBus = new THREE.Mesh(new THREE.BoxGeometry(3.68, 0.06, 0.026), copperMat);
    hBus.position.set(0, -0.98, 0.008);
    lidInnerGroup.add(hBus);

    const ribbonXs = [-1.1, -0.35, 0.35, 1.1];
    const ribbonsInstanced = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.11, 2.2, 0.018),
      copperMat,
      ribbonXs.length
    );
    ribbonXs.forEach((cx, idx) => {
      dummy.position.set(cx, 0, 0.002);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ribbonsInstanced.setMatrixAt(idx, dummy.matrix);
    });
    lidInnerGroup.add(ribbonsInstanced);

    const innerLogoCore = this.createExtrudedTriTechLogo(
      0.012,
      0.03,
      new THREE.MeshBasicMaterial({
        color: '#5eead4',
        wireframe: true,
      })
    );
    innerLogoCore.position.set(0, 0.24, 0.012);
    lidInnerGroup.add(innerLogoCore);

    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(4.35, 3.0, 3.2),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitBox.position.set(0, 1.32, -0.1);
    this.laptopGroup.add(hitBox);

    this.inspectables.push({
      mesh: hitBox,
      parentGroup: this.heroGroup,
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
   * STAGE 2 (z = -9.5): Floating 3D Holographic Software Architecture Stack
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

    const innerWireMat = new THREE.MeshBasicMaterial({
      color: '#5eead4',
      wireframe: true,
    });

    const zOffsets = [0.65, 0.0, -0.65];
    zOffsets.forEach((zo, layerIdx) => {
      const layer = new THREE.Group();
      layer.position.z = zo;

      const cardW = 3.1 - layerIdx * 0.22;
      const cardH = 1.95 - layerIdx * 0.14;
      layer.add(
        new THREE.Mesh(new THREE.BoxGeometry(cardW, cardH, 0.09), panelOuterMat)
      );

      const topBar = new THREE.Mesh(
        new THREE.BoxGeometry(cardW - 0.3, 0.06, 0.1),
        uiAccentOuterMat
      );
      topBar.position.set(0, cardH / 2 - 0.18, 0.005);
      layer.add(topBar);

      layer.add(
        new THREE.Mesh(
          new THREE.BoxGeometry(cardW - 0.16, cardH - 0.16, 0.045),
          this.pcbMaterial
        )
      );

      layer.add(
        new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.28 - layerIdx * 0.03, 1),
          innerWireMat
        )
      );

      this.softwareGroup.add(layer);
      this.softwareLayers.push(layer);
    });

    const pillarMat = new THREE.MeshBasicMaterial({
      color: '#5eead4',
      transparent: true,
      opacity: 0.45,
    });
    const pillarPositions = [
      [-1.1, 0.6],
      [1.1, 0.6],
      [-1.1, -0.6],
      [1.1, -0.6],
    ];
    const pillarInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.012, 0.012, 1.5, 6),
      pillarMat,
      pillarPositions.length
    );
    const dummy = new THREE.Object3D();
    pillarPositions.forEach(([px, py], i) => {
      dummy.position.set(px, py, 0);
      dummy.rotation.set(Math.PI / 2, 0, 0);
      dummy.updateMatrix();
      pillarInst.setMatrixAt(i, dummy.matrix);
    });
    this.softwareGroup.add(pillarInst);

    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 2.3, 1.8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.softwareGroup.add(hitBox);

    this.inspectables.push({
      mesh: hitBox,
      parentGroup: this.softwareGroup,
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
   * STAGE 3 (z = -21.5): Primary Neural Automation Core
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

    this.neuralOuterMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.42, 1),
      armorOuterMat
    );
    this.neuralGroup.add(this.neuralOuterMesh);

    const innerSynapseGroup = new THREE.Group();
    innerSynapseGroup.add(
      new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.12, 2),
        new THREE.MeshBasicMaterial({
          color: '#f59e0b',
          wireframe: true,
        })
      )
    );
    innerSynapseGroup.add(
      new THREE.Mesh(
        new THREE.OctahedronGeometry(0.58, 0),
        new THREE.MeshStandardMaterial({
          color: '#5eead4',
          emissive: '#5eead4',
          emissiveIntensity: 1.5,
          roughness: 0.12,
        })
      )
    );
    this.neuralInnerCore = innerSynapseGroup;
    this.neuralGroup.add(innerSynapseGroup);

    this.neuralGroup.add(this.neuralOrbitGroup);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#d8f29d',
      transparent: true,
      opacity: 0.22,
    });
    [1.95, 2.35].forEach((rad, idx) => {
      const orbitRing = new THREE.Mesh(
        new THREE.TorusGeometry(rad, 0.008, 6, 56),
        ringMat
      );
      orbitRing.rotation.x = idx === 0 ? 1.15 : -0.75;
      orbitRing.rotation.y = idx === 0 ? 0.35 : -0.4;
      this.neuralOrbitGroup.add(orbitRing);
    });

    const nodeMat = new THREE.MeshBasicMaterial({ color: '#f59e0b' });
    const satInst = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.11, 0),
      nodeMat,
      6
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      dummy.position.set(
        Math.cos(ang) * 2.05,
        Math.sin(ang * 2) * 0.55,
        Math.sin(ang) * 2.05
      );
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      satInst.setMatrixAt(i, dummy.matrix);
    }
    this.neuralOrbitGroup.add(satInst);

    const hitBox = new THREE.Mesh(
      new THREE.SphereGeometry(1.75, 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.neuralGroup.add(hitBox);

    this.inspectables.push({
      mesh: hitBox,
      parentGroup: this.neuralGroup,
      rimHex: '#F59E0B',
      resolveSubsystem: () => ({
        componentLabel: 'NEURAL ENGINE // AGENTES IA & AUTOMAÇÃO 24/7',
        metricLabel: 'LATÊNCIA 0.7S · WHATSAPP + CRM + WEBHOOKS',
      }),
    });
  }

  /**
   * STAGE 4 (z = -34): // COMPUTE_CORE Hardware & Maintenance Lab
   */
  private buildStage4HardwareLab() {
    this.hardwareGroup.position.set(1.4, 0.55, -34.0);
    this.hardwareGroup.rotation.y = -0.38;
    this.scene.add(this.hardwareGroup);

    const gridHelper = new THREE.GridHelper(24, 24, '#d8f29d', '#162019');
    gridHelper.position.set(-1.4, -1.65, 0);
    (gridHelper.material as THREE.Material).transparent = true;
    (gridHelper.material as THREE.Material).opacity = 0.25;
    this.hardwareGroup.add(gridHelper);

    const lightCone = new THREE.Mesh(
      new THREE.ConeGeometry(3.4, 5.5, 18, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#d8f29d',
        transparent: true,
        opacity: 0.055,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    lightCone.position.set(0, 1.1, -1.2);
    this.hardwareGroup.add(lightCone);

    const towerOuterMat = applyOuterXRayShader(
      new THREE.MeshStandardMaterial({
        color: '#171a1c',
        metalness: 0.88,
        roughness: 0.24,
      }),
      this.xrayUniforms,
      '#F59E0B'
    );

    this.hardwareGroup.add(
      new THREE.Mesh(new THREE.BoxGeometry(1.58, 2.55, 2.15), towerOuterMat)
    );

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

    const cpuBlock = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.18, 16),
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
    innerRig.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(tubeCurve, 14, 0.036, 8, false),
        new THREE.MeshStandardMaterial({
          color: '#5eead4',
          emissive: '#0d9488',
          emissiveIntensity: 0.65,
        })
      )
    );

    const gpuBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.26, 1.56),
      copperMat
    );
    gpuBody.position.set(0.02, -0.32, 0.02);
    innerRig.add(gpuBody);

    const dummy = new THREE.Object3D();
    [-0.5, 0, 0.5].forEach((fz) => {
      const fanGroup = new THREE.Group();
      const blades = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.02, 0.22, 0.055),
        copperMat,
        9
      );
      for (let b = 0; b < 9; b++) {
        const a = (b / 9) * Math.PI * 2;
        dummy.position.set(0, Math.cos(a) * 0.14, Math.sin(a) * 0.14);
        dummy.rotation.set(a, 0, 0);
        dummy.updateMatrix();
        blades.setMatrixAt(b, dummy.matrix);
      }
      fanGroup.add(blades);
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
      parentGroup: this.hardwareGroup,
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
   * STAGE 5 (z = -47): 100% GPU Vertex-Shader Animated Sine-Wave Particle Field
   * (Zero CPU loops and zero per-frame Float32Array GPU uploads!)
   */
  private buildStage5WaveField() {
    this.scene.add(this.waveGroup);
    const cols = 48;
    const rows = 30;
    const count = cols * rows;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    const cLime = new THREE.Color('#d8f29d');
    const cGold = new THREE.Color('#f59e0b');
    const cCyan = new THREE.Color('#5eead4');

    let ptr = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        positions[ptr * 3] = (c / (cols - 1) - 0.5) * 18.0;
        positions[ptr * 3 + 1] = -1.35;
        positions[ptr * 3 + 2] = -47.0 + (r / (rows - 1) - 0.5) * 12.0;

        const mixT = c / cols;
        const col =
          mixT < 0.5
            ? cLime.clone().lerp(cCyan, mixT * 2)
            : cCyan.clone().lerp(cGold, (mixT - 0.5) * 2);
        colors[ptr * 3] = col.r;
        colors[ptr * 3 + 1] = col.g;
        colors[ptr * 3 + 2] = col.b;
        ptr++;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.waveMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 color;
        varying vec3 vColor;
        uniform float uTime;
        void main() {
          vColor = color;
          vec3 p = position;
          p.y += sin(p.x * 0.55 + uTime * 1.6) * 0.32 + cos(p.z * 0.65 - uTime * 1.2) * 0.26;
          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(24.0 / max(-mvPosition.z, 1.0), 1.8, 5.5);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float alpha = smoothstep(0.5, 0.1, d) * 0.78;
          gl_FragColor = vec4(vColor, alpha);
        }
      `,
    });

    this.waveGroup.add(new THREE.Points(geo, this.waveMaterial));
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

    this.emblemGroup.add(this.createExtrudedTriTechLogo(0.036, 0.34, outerMonolithMat));

    this.emblemGroup.add(
      this.createExtrudedTriTechLogo(
        0.0345,
        0.22,
        new THREE.MeshBasicMaterial({
          color: '#f59e0b',
          wireframe: true,
        })
      )
    );

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.008, 6, 64),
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
      parentGroup: this.emblemGroup,
      rimHex: '#D8F29D',
      resolveSubsystem: () => ({
        componentLabel: 'TRITECH MONOLITH // SOFTWARE · IA · HARDWARE',
        metricLabel: 'PRONTO PARA INICIAR SEU PROJETO',
      }),
    });
  }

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
        const y = (56 - py) * scale;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      });
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: depth * 0.08,
        bevelSize: scale * 0.45,
        bevelSegments: 1,
      });
      geo.translate(0, 0, -depth / 2);
      group.add(new THREE.Mesh(geo, material));
    });
    return group;
  }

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

      const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(140));
      this.scene.add(
        new THREE.Line(
          geo,
          new THREE.LineBasicMaterial({
            color: filamentColors[i],
            transparent: true,
            opacity: 0.16,
          })
        )
      );
    }
  }

  private buildAmbientParticles() {
    const count = 240;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 16;
      pos[i * 3 + 1] = -1.2 + Math.random() * 6.0;
      pos[i * 3 + 2] = 4.0 - Math.random() * 68.0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.ambientParticles = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: '#dcefa8',
        size: 0.045,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.scene.add(this.ambientParticles);
  }

  /**
   * Frustum / Stage Distance Culling: Only render & animate groups near the current scroll window!
   */
  private updateStageCulling(p: number) {
    this.heroGroup.visible = p < 0.34;
    this.softwareGroup.visible = p > 0.06 && p < 0.52;
    this.neuralGroup.visible = p > 0.24 && p < 0.7;
    this.hardwareGroup.visible = p > 0.44 && p < 0.88;
    this.waveGroup.visible = p > 0.58;
    this.emblemGroup.visible = p > 0.72;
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
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;

    const normX = e.clientX / w;
    const normYTop = e.clientY / h;

    this.pointerUV.set(normX, 1.0 - normYTop);
    this.pointerNDC.set(normX * 2 - 1, -(normYTop * 2 - 1));
    this.hasPointerMoved = true;
    this.pointerDirty = true;

    const targetEl = e.target as HTMLElement | null;
    this.overForegroundUI = Boolean(targetEl?.closest?.('[data-ui-interactive]'));

    document.documentElement.style.setProperty('--cursor-x', `${e.clientX}px`);
    document.documentElement.style.setProperty('--cursor-y', `${e.clientY}px`);
  };

  public setScrollProgress(progress: number) {
    this.scrollProgress = Math.max(0, Math.min(1, progress));
    this.pointerDirty = true;
  }

  public togglePinnedXRay(): boolean {
    this.manualXRayPinned = !this.manualXRayPinned;
    this.pointerDirty = true;
    if (this.manualXRayPinned && !this.hasPointerMoved) {
      this.pointerUV.set(0.5, 0.52);
      this.pointerNDC.set(0, 0.04);
    }
    return this.manualXRayPinned;
  }

  private evaluateCameraKeyframes(p: number) {
    const kfs = this.cameraKeyframes;
    let i = 0;
    while (i < kfs.length - 2 && p > kfs[i + 1].at) {
      i++;
    }
    const k0 = kfs[i];
    const k1 = kfs[i + 1];
    const localT = Math.max(0, Math.min(1, (p - k0.at) / Math.max(0.0001, k1.at - k0.at)));
    const eased = localT * localT * (3 - 2 * localT);

    this.tmpPos.lerpVectors(k0.pos, k1.pos, eased);
    this.tmpLook.lerpVectors(k0.look, k1.look, eased);

    this.tmpPos.x += (this.smoothPointerUV.x - 0.5) * 0.32;
    this.tmpPos.y += (this.smoothPointerUV.y - 0.5) * 0.18;

    this.camera.position.copy(this.tmpPos);
    this.camera.lookAt(this.tmpLook);

    this.rimLight.position.set(this.tmpPos.x - 3.5, this.tmpPos.y + 2.0, this.tmpPos.z - 5.5);
    this.fillLight.position.set(this.tmpPos.x + 3.4, this.tmpPos.y + 0.6, this.tmpPos.z - 3.0);
  }

  private adaptResolutionIfNeeded(dt: number) {
    this.fpsFrameCount++;
    this.fpsAccumTime += dt;
    if (this.fpsFrameCount >= 45) {
      const avgFps = this.fpsFrameCount / Math.max(this.fpsAccumTime, 0.001);
      if (avgFps < 44 && this.currentDpr > 1.0) {
        this.currentDpr = Math.max(1.0, Number((this.currentDpr - 0.25).toFixed(2)));
        this.renderer.setPixelRatio(this.currentDpr);
        this.updateDrawingBufferUniform();
      }
      this.fpsFrameCount = 0;
      this.fpsAccumTime = 0;
    }
  }

  private animate = () => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.animate);

    // Pause GPU work when tab is backgrounded
    if (document.hidden) return;

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;
    this.adaptResolutionIfNeeded(dt);

    // 1. Smooth scroll & pointer damping
    const prevScroll = this.smoothScroll;
    this.smoothScroll += (this.scrollProgress - this.smoothScroll) * Math.min(1, dt * 10.0);
    if (Math.abs(this.smoothScroll - prevScroll) > 0.0002) {
      this.pointerDirty = true;
    }
    this.smoothPointerUV.lerp(this.pointerUV, Math.min(1, dt * 16));

    // 2. Stage visibility culling & zero-allocation camera update
    this.updateStageCulling(this.smoothScroll);
    this.evaluateCameraKeyframes(this.smoothScroll);

    // 3. Throttled Raycasting ONLY against currently visible stage hitboxes
    if (
      (this.hasPointerMoved || this.manualXRayPinned) &&
      !this.overForegroundUI &&
      (this.pointerDirty || elapsed - this.lastRaycastTime > 0.065)
    ) {
      this.pointerDirty = false;
      this.lastRaycastTime = elapsed;
      this.visibleHitMeshes.length = 0;
      for (let i = 0; i < this.inspectables.length; i++) {
        if (this.inspectables[i].parentGroup.visible) {
          this.visibleHitMeshes.push(this.inspectables[i].mesh);
        }
      }

      this.cachedHitTarget = null;
      this.hasCachedHit = false;

      if (this.visibleHitMeshes.length > 0) {
        this.raycaster.setFromCamera(this.pointerNDC, this.camera);
        const hits = this.raycaster.intersectObjects(this.visibleHitMeshes, false);
        if (hits.length > 0 && hits[0].distance < 16) {
          const hitObj = hits[0].object;
          for (let i = 0; i < this.inspectables.length; i++) {
            if (this.inspectables[i].mesh === hitObj) {
              this.cachedHitTarget = this.inspectables[i];
              this.cachedHitPointWorld.copy(hits[0].point);
              this.hasCachedHit = true;
              break;
            }
          }
        }
      }
    }

    if (this.overForegroundUI) {
      this.cachedHitTarget = null;
      this.hasCachedHit = false;
    }

    const shouldActivateXRay =
      !this.overForegroundUI && (this.hasCachedHit || this.manualXRayPinned);
    this.xrayTargetStrength = shouldActivateXRay ? 1.0 : 0.0;
    this.xrayStrength +=
      (this.xrayTargetStrength - this.xrayStrength) * Math.min(1, dt * 12.0);

    if (this.cachedHitTarget) {
      this.xrayUniforms.uRimColor.value.set(this.cachedHitTarget.rimHex);
    }

    this.xrayUniforms.uTime.value = elapsed;
    this.xrayUniforms.uCursorUV.value.copy(this.smoothPointerUV);
    this.xrayUniforms.uXRayStrength.value = this.xrayStrength;
    this.pcbMaterial.uniforms.uTime.value = elapsed;

    soundEngine.setXRayResonance(this.xrayStrength, this.smoothPointerUV.x);

    // Emit HUD Telemetry only on state/zone transitions
    const stageIndex = Math.min(5, Math.floor(this.smoothScroll * 6));
    let componentLabel = 'LENTE X-RAY // PASSE O CURSOR NO PRODUTO';
    let metricLabel = 'INSPEÇÃO INTERNA EM TEMPO REAL';

    if (this.cachedHitTarget && this.hasCachedHit) {
      this.tmpLocalPt.copy(this.cachedHitPointWorld);
      this.cachedHitTarget.mesh.worldToLocal(this.tmpLocalPt);
      const resolved = this.cachedHitTarget.resolveSubsystem(this.tmpLocalPt);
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

    // 4. Animate ONLY currently visible stages!
    if (this.heroGroup.visible) {
      this.laptopScreen.render(elapsed, this.smoothScroll, {
        x: this.smoothPointerUV.x,
        y: this.smoothPointerUV.y,
        xray: this.xrayStrength,
      });
      this.lidPivot.rotation.x = -0.21 - Math.min(0.22, this.smoothScroll * 0.9);
      this.laptopGroup.rotation.y = (this.smoothPointerUV.x - 0.5) * 0.14;
      for (let i = 0; i < this.fanRotors.length; i++) {
        this.fanRotors[i].rotation.y += dt * (i === 0 ? 19.0 : -19.0);
      }
    }

    if (this.softwareGroup.visible) {
      for (let idx = 0; idx < this.softwareLayers.length; idx++) {
        const layer = this.softwareLayers[idx];
        layer.position.z = (1 - idx) * 0.68 + Math.sin(elapsed * 1.4 + idx) * 0.08;
        layer.position.y = Math.cos(elapsed * 1.1 + idx * 0.8) * 0.04;
      }
    }

    if (this.neuralGroup.visible) {
      this.neuralOuterMesh.rotation.y = elapsed * 0.24;
      this.neuralOuterMesh.rotation.x = Math.sin(elapsed * 0.4) * 0.18;
      this.neuralInnerCore.rotation.y = -elapsed * 0.65;
      this.neuralInnerCore.rotation.z = elapsed * 0.35;
      this.neuralOrbitGroup.rotation.y = elapsed * 0.38;
    }

    if (this.hardwareGroup.visible) {
      for (let i = 0; i < this.hardwareFans.length; i++) {
        this.hardwareFans[i].rotation.x += dt * 16.0;
      }
    }

    if (this.waveGroup.visible) {
      this.waveMaterial.uniforms.uTime.value = elapsed;
    }

    if (this.emblemGroup.visible) {
      this.emblemGroup.rotation.y =
        Math.sin(elapsed * 0.55) * 0.26 + (this.smoothPointerUV.x - 0.5) * 0.32;
      this.emblemGroup.position.y = 0.9 + Math.sin(elapsed * 1.1) * 0.08;
    }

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
    this.waveMaterial.dispose();
    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
