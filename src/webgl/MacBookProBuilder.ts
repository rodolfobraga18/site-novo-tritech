import * as THREE from 'three';
import {
  applyInnerScanShader,
  applyOuterXRayShader,
  XRayUniformState,
} from './xrayMaterials';

/**
 * Helper: Creates a 2D rounded rectangle THREE.Shape centered at (0, 0).
 */
function createRoundedRectShape(
  width: number,
  height: number,
  rTopLeft: number,
  rTopRight = rTopLeft,
  rBottomRight = rTopLeft,
  rBottomLeft = rTopLeft
): THREE.Shape {
  const x = -width / 2;
  const y = -height / 2;
  const shape = new THREE.Shape();

  shape.moveTo(x + rBottomLeft, y);
  shape.lineTo(x + width - rBottomRight, y);
  if (rBottomRight > 0) {
    shape.quadraticCurveTo(x + width, y, x + width, y + rBottomRight);
  }
  shape.lineTo(x + width, y + height - rTopRight);
  if (rTopRight > 0) {
    shape.quadraticCurveTo(x + width, y + height, x + width - rTopRight, y + height);
  }
  shape.lineTo(x + rTopLeft, y + height);
  if (rTopLeft > 0) {
    shape.quadraticCurveTo(x, y + height, x, y + height - rTopLeft);
  }
  shape.lineTo(x, y + rBottomLeft);
  if (rBottomLeft > 0) {
    shape.quadraticCurveTo(x, y, x + rBottomLeft, y);
  }
  return shape;
}

/**
 * Generates a crisp procedural micro-perforated speaker grille texture (zero extra geometry!).
 */
function createSpeakerGrilleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2b2f32';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#090a0b';
  for (let y = 6; y < canvas.height - 6; y += 4) {
    for (let x = 6; x < canvas.width - 6; x += 4) {
      ctx.fillRect(x, y, 1.7, 1.7);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

interface KeyDef {
  label: string;
  sub?: string;
  units: number;
  isTouchId?: boolean;
  halfHeight?: 'top' | 'bottom';
  align?: 'left' | 'right' | 'center';
}

const MACBOOK_ROWS: KeyDef[][] = [
  // Row 0: Function row + Touch ID ring on top-right
  [
    { label: 'esc', units: 1.52, align: 'left' },
    { label: 'F1', units: 1.0 },
    { label: 'F2', units: 1.0 },
    { label: 'F3', units: 1.0 },
    { label: 'F4', units: 1.0 },
    { label: 'F5', units: 1.0 },
    { label: 'F6', units: 1.0 },
    { label: 'F7', units: 1.0 },
    { label: 'F8', units: 1.0 },
    { label: 'F9', units: 1.0 },
    { label: 'F10', units: 1.0 },
    { label: 'F11', units: 1.0 },
    { label: 'F12', units: 1.0 },
    { label: '', units: 1.0, isTouchId: true },
  ],
  // Row 1: Number row
  [
    { label: '`', sub: '~', units: 1.0 },
    { label: '1', sub: '!', units: 1.0 },
    { label: '2', sub: '@', units: 1.0 },
    { label: '3', sub: '#', units: 1.0 },
    { label: '4', sub: '$', units: 1.0 },
    { label: '5', sub: '%', units: 1.0 },
    { label: '6', sub: '^', units: 1.0 },
    { label: '7', sub: '&', units: 1.0 },
    { label: '8', sub: '*', units: 1.0 },
    { label: '9', sub: '(', units: 1.0 },
    { label: '0', sub: ')', units: 1.0 },
    { label: '-', sub: '_', units: 1.0 },
    { label: '=', sub: '+', units: 1.0 },
    { label: 'delete', units: 1.52, align: 'right' },
  ],
  // Row 2: QWERTY
  [
    { label: 'tab', units: 1.52, align: 'left' },
    { label: 'Q', units: 1.0 },
    { label: 'W', units: 1.0 },
    { label: 'E', units: 1.0 },
    { label: 'R', units: 1.0 },
    { label: 'T', units: 1.0 },
    { label: 'Y', units: 1.0 },
    { label: 'U', units: 1.0 },
    { label: 'I', units: 1.0 },
    { label: 'O', units: 1.0 },
    { label: 'P', units: 1.0 },
    { label: '[', sub: '{', units: 1.0 },
    { label: ']', sub: '}', units: 1.0 },
    { label: '\\', sub: '|', units: 1.0 },
  ],
  // Row 3: ASDF
  [
    { label: 'caps lock', units: 1.8, align: 'left' },
    { label: 'A', units: 1.0 },
    { label: 'S', units: 1.0 },
    { label: 'D', units: 1.0 },
    { label: 'F', units: 1.0 },
    { label: 'G', units: 1.0 },
    { label: 'H', units: 1.0 },
    { label: 'J', units: 1.0 },
    { label: 'K', units: 1.0 },
    { label: 'L', units: 1.0 },
    { label: ';', sub: ':', units: 1.0 },
    { label: "'", sub: '"', units: 1.0 },
    { label: 'return', units: 1.72, align: 'right' },
  ],
  // Row 4: ZXCV
  [
    { label: 'shift', units: 2.32, align: 'left' },
    { label: 'Z', units: 1.0 },
    { label: 'X', units: 1.0 },
    { label: 'C', units: 1.0 },
    { label: 'V', units: 1.0 },
    { label: 'B', units: 1.0 },
    { label: 'N', units: 1.0 },
    { label: 'M', units: 1.0 },
    { label: ',', sub: '<', units: 1.0 },
    { label: '.', sub: '>', units: 1.0 },
    { label: '/', sub: '?', units: 1.0 },
    { label: 'shift', units: 2.2, align: 'right' },
  ],
  // Row 5: Modifiers + Spacebar + Inverted-T Arrow Cluster
  [
    { label: 'fn', units: 1.0, align: 'left' },
    { label: 'control', sub: '⌃', units: 1.0 },
    { label: 'option', sub: '⌥', units: 1.0 },
    { label: 'command', sub: '⌘', units: 1.28 },
    { label: '', units: 4.96 }, // Spacebar
    { label: 'command', sub: '⌘', units: 1.28 },
    { label: 'option', sub: '⌥', units: 1.0 },
    { label: '◀', units: 1.0, halfHeight: 'bottom' },
    { label: '▲ / ▼', units: 1.0 }, // Split into top ▲ & bottom ▼ in builder!
    { label: '▶', units: 1.0, halfHeight: 'bottom' },
  ],
];

/**
 * Builds a single merged 3D BufferGeometry + crisp 1024x420 CanvasTexture for all ~79 physical
 * MacBook Pro keycaps (1 draw call total!), complete with accurate ANSI proportions, inverted-T
 * half-height arrow keys, Touch ID ring, subtle keycap rim backlight, and Apple-style legends.
 */
function buildRealisticMacBookKeyboard(
  wellW: number,
  wellD: number,
  xrayUniforms: XRayUniformState
): {
  mesh: THREE.Mesh;
  texture: THREE.CanvasTexture;
} {
  const texW = 1024;
  const texH = 420;
  const canvas = document.createElement('canvas');
  canvas.width = texW;
  canvas.height = texH;
  const ctx = canvas.getContext('2d')!;

  // Deep matte pitch-black well background
  ctx.fillStyle = '#070809';
  ctx.fillRect(0, 0, texW, texH);

  const padX = 0.055;
  const padZ = 0.055;
  const usableW = wellW - padX * 2;
  const usableD = wellD - padZ * 2;

  const rowGap = 0.032;
  const rowCount = MACBOOK_ROWS.length;
  const rowDepth = (usableD - rowGap * (rowCount - 1)) / rowCount;
  const keyH = 0.019;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  const addKeyBox = (
    cx: number,
    cz: number,
    kw: number,
    kd: number,
    label: string,
    sub?: string,
    isTouchId?: boolean,
    align: 'left' | 'right' | 'center' = 'center'
  ) => {
    // Map world (cx, cz, kw, kd) within wellW x wellD to texture UV space
    const u0 = (cx - kw / 2 + wellW / 2) / wellW;
    const u1 = (cx + kw / 2 + wellW / 2) / wellW;
    // Flip Z for canvas Y (z = -wellD/2 is top row y=0 in canvas)
    const vTopCanvas = (cz - kd / 2 + wellD / 2) / wellD;
    const vBotCanvas = (cz + kd / 2 + wellD / 2) / wellD;
    // In Three.js CanvasTexture, v=1 is top of canvas, v=0 is bottom of canvas
    const uvTop = 1 - vTopCanvas;
    const uvBot = 1 - vBotCanvas;

    // Draw crisp keycap top onto texture
    const px = v0ToPx(u0, texW);
    const py = v0ToPx(vTopCanvas, texH);
    const pw = Math.max(4, v0ToPx(u1 - u0, texW));
    const ph = Math.max(4, v0ToPx(vBotCanvas - vTopCanvas, texH));

    ctx.fillStyle = '#121417';
    ctx.strokeStyle = 'rgba(220, 239, 168, 0.14)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(px + 1, py + 1, pw - 2, ph - 2, 5);
    ctx.fill();
    ctx.stroke();

    if (isTouchId) {
      ctx.strokeStyle = 'rgba(210, 220, 218, 0.42)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px + pw / 2, py + ph / 2, Math.min(pw, ph) * 0.27, 0, Math.PI * 2);
      ctx.stroke();
    } else if (label) {
      ctx.fillStyle = 'rgba(240, 244, 242, 0.82)';
      const isWord = label.length > 1;
      ctx.font = isWord
        ? '500 11px "Space Grotesk", sans-serif'
        : '500 15px "Space Grotesk", sans-serif';

      if (sub && label.length === 1) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '500 11px "Space Grotesk", sans-serif';
        ctx.fillStyle = 'rgba(240, 244, 242, 0.62)';
        ctx.fillText(sub, px + pw / 2, py + ph * 0.31);
        ctx.font = '500 13px "Space Grotesk", sans-serif';
        ctx.fillStyle = 'rgba(240, 244, 242, 0.86)';
        ctx.fillText(label, px + pw / 2, py + ph * 0.7);
      } else if (sub) {
        // Modifier key (command ⌘, option ⌥, control ⌃)
        ctx.font = '500 11px "Space Grotesk", sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillText(sub, px + pw - 6, py + 5);
        ctx.font = '500 9.5px "Space Grotesk", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(label, px + pw / 2, py + ph - 5);
      } else if (align === 'left') {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(label, px + 7, py + ph - 6);
      } else if (align === 'right') {
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(label, px + pw - 7, py + ph - 6);
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, px + pw / 2, py + ph / 2 + 1);
      }
    }

    // Append slight-tapered 5-face 3D keycap box (top + 4 sides, bottom hidden inside well)
    const x0 = cx - kw / 2;
    const x1 = cx + kw / 2;
    const z0 = cz - kd / 2;
    const z1 = cz + kd / 2;
    const taper = 0.004;
    const tx0 = x0 + taper;
    const tx1 = x1 - taper;
    const tz0 = z0 + taper;
    const tz1 = z1 - taper;
    const y0 = 0;
    const y1 = keyH;

    // Top face
    pushQuad(
      [tx0, y1, tz1],
      [tx1, y1, tz1],
      [tx1, y1, tz0],
      [tx0, y1, tz0],
      [0, 1, 0],
      [
        [u0, uvBot],
        [u1, uvBot],
        [u1, uvTop],
        [u0, uvTop],
      ]
    );
    // Front face (+Z)
    const darkUV: [number, number] = [0.002, 0.998];
    pushQuad(
      [x0, y0, z1],
      [x1, y0, z1],
      [tx1, y1, tz1],
      [tx0, y1, tz1],
      [0, 0.18, 0.98],
      [darkUV, darkUV, darkUV, darkUV]
    );
    // Back face (-Z)
    pushQuad(
      [x1, y0, z0],
      [x0, y0, z0],
      [tx0, y1, tz0],
      [tx1, y1, tz0],
      [0, 0.18, -0.98],
      [darkUV, darkUV, darkUV, darkUV]
    );
    // Left face (-X)
    pushQuad(
      [x0, y0, z0],
      [x0, y0, z1],
      [tx0, y1, tz1],
      [tx0, y1, tz0],
      [-0.98, 0.18, 0],
      [darkUV, darkUV, darkUV, darkUV]
    );
    // Right face (+X)
    pushQuad(
      [x1, y0, z1],
      [x1, y0, z0],
      [tx1, y1, tz0],
      [tx1, y1, tz1],
      [0.98, 0.18, 0],
      [darkUV, darkUV, darkUV, darkUV]
    );
  };

  function v0ToPx(val: number, max: number) {
    return val * max;
  }

  function pushQuad(
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    n: [number, number, number],
    qUvs: [[number, number], [number, number], [number, number], [number, number]]
  ) {
    const pts = [p0, p1, p2, p3];
    for (let i = 0; i < 4; i++) {
      positions.push(pts[i][0], pts[i][1], pts[i][2]);
      normals.push(n[0], n[1], n[2]);
      uvs.push(qUvs[i][0], qUvs[i][1]);
    }
    indices.push(
      vertOffset,
      vertOffset + 1,
      vertOffset + 2,
      vertOffset,
      vertOffset + 2,
      vertOffset + 3
    );
    vertOffset += 4;
  }

  const colGap = 0.026;
  for (let r = 0; r < rowCount; r++) {
    const row = MACBOOK_ROWS[r];
    const totalUnits = row.reduce((acc, k) => acc + k.units, 0);
    const totalGaps = colGap * (row.length - 1);
    const unitW = (usableW - totalGaps) / totalUnits;

    const rowCenterZ = -usableD / 2 + rowDepth / 2 + r * (rowDepth + rowGap);
    let cursorX = -usableW / 2;

    for (let c = 0; c < row.length; c++) {
      const k = row[c];
      const kw = k.units * unitW;
      const cx = cursorX + kw / 2;

      if (k.label === '▲ / ▼') {
        const subGap = 0.014;
        const halfD = (rowDepth - subGap) / 2;
        addKeyBox(cx, rowCenterZ - halfD / 2 - subGap / 2, kw, halfD, '▲');
        addKeyBox(cx, rowCenterZ + halfD / 2 + subGap / 2, kw, halfD, '▼');
      } else if (k.halfHeight === 'bottom') {
        const subGap = 0.014;
        const halfD = (rowDepth - subGap) / 2;
        addKeyBox(cx, rowCenterZ + halfD / 2 + subGap / 2, kw, halfD, k.label);
      } else {
        addKeyBox(
          cx,
          rowCenterZ,
          kw,
          rowDepth,
          k.label,
          k.sub,
          k.isTouchId,
          k.align
        );
      }

      cursorX += kw + colGap;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const keyMat = applyOuterXRayShader(
    new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.56,
      metalness: 0.18,
    }),
    xrayUniforms
  );

  return {
    mesh: new THREE.Mesh(geo, keyMat),
    texture,
  };
}

export interface MacBookBuildResult {
  laptopGroup: THREE.Group;
  lidPivot: THREE.Group;
  fanRotors: THREE.Object3D[];
  hitBox: THREE.Mesh;
  disposables: { dispose: () => void }[];
}

/**
 * Builds a photorealistic CNC-machined Space Black MacBook Pro 16" 3D model
 * matching all 5 reference angles (rounded unibody deck, curved bottom chamfer,
 * rubber feet, front thumb notch, perforated speaker grilles, recessed matte-black
 * keyboard well with 79 realistic labeled keys + Touch ID, Force Touch trackpad,
 * MagSafe/Thunderbolt/HDMI/SDXC ports, ultra-thin rounded lid, camera notch & lens),
 * while enclosing the 3D X-Ray internal engineering cleanly inside.
 */
export function buildRealisticMacBookPro(
  xrayUniforms: XRayUniformState,
  screenTexture: THREE.Texture,
  pcbMaterial: THREE.Material,
  createExtrudedTriTechLogo: (
    scale: number,
    depth: number,
    mat: THREE.Material
  ) => THREE.Group
): MacBookBuildResult {
  const laptopGroup = new THREE.Group();
  const lidPivot = new THREE.Group();
  const fanRotors: THREE.Object3D[] = [];
  const disposables: { dispose: () => void }[] = [];
  const dummy = new THREE.Object3D();

  // Exact 16-inch MacBook Pro proportion (35.57 x 24.81 cm => 4.20 x 2.92 units)
  const baseW = 4.2;
  const baseD = 2.92;
  const baseCoreH = 0.112;
  const baseBevel = 0.024; // Total height = 0.112 + 2*0.024 = 0.160
  const totalBaseH = baseCoreH + baseBevel * 2;
  const cornerR = 0.16;

  // --- Shared PBR Outer Materials (with GLSL X-Ray Cutaway!) ---
  // Space Black / Dark Satin Titanium Anodized Aluminum (matches reference photos!)
  const spaceBlackAluminumMat = applyOuterXRayShader(
    new THREE.MeshStandardMaterial({
      color: '#32363a',
      metalness: 0.84,
      roughness: 0.3,
      envMapIntensity: 1.15,
    }),
    xrayUniforms
  );

  const matteBlackWellMat = applyOuterXRayShader(
    new THREE.MeshStandardMaterial({
      color: '#08090b',
      metalness: 0.25,
      roughness: 0.78,
    }),
    xrayUniforms
  );

  const trackpadGlassMat = applyOuterXRayShader(
    new THREE.MeshStandardMaterial({
      color: '#2b2f33',
      metalness: 0.65,
      roughness: 0.24,
      envMapIntensity: 0.95,
    }),
    xrayUniforms
  );

  const darkPortInteriorMat = applyOuterXRayShader(
    new THREE.MeshStandardMaterial({
      color: '#050607',
      metalness: 0.6,
      roughness: 0.35,
    }),
    xrayUniforms
  );

  const rubberGasketMat = applyOuterXRayShader(
    new THREE.MeshStandardMaterial({
      color: '#0b0d0e',
      metalness: 0.1,
      roughness: 0.85,
    }),
    xrayUniforms
  );

  const displayBezelGlassMat = applyOuterXRayShader(
    new THREE.MeshStandardMaterial({
      color: '#040506',
      metalness: 0.35,
      roughness: 0.15,
      envMapIntensity: 0.35,
    }),
    xrayUniforms
  );

  const screenOuterMat = applyOuterXRayShader(
    new THREE.MeshStandardMaterial({
      color: '#000000',
      emissive: '#ffffff',
      emissiveMap: screenTexture,
      emissiveIntensity: 1.08,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.03,
    }),
    xrayUniforms
  );

  // ============================================================================
  // 1. UNIBODY LOWER CHASSIS + CURVED BOTTOM BEVEL + RUBBER FEET + THUMB NOTCH
  // ============================================================================
  const footLift = 0.018;

  const basePlanShape = createRoundedRectShape(
    baseW - baseBevel * 2,
    baseD - baseBevel * 2,
    cornerR
  );
  const baseGeo = new THREE.ExtrudeGeometry(basePlanShape, {
    depth: baseCoreH,
    bevelEnabled: true,
    bevelThickness: baseBevel,
    bevelSize: baseBevel,
    bevelSegments: 3, // Smooth curved lower & upper unibody edge!
    curveSegments: 10,
  });
  // Rotate from XY extrusion to XZ horizontal slab sitting at y = footLift
  baseGeo.rotateX(Math.PI / 2);
  baseGeo.translate(0, footLift + baseCoreH + baseBevel, 0);
  disposables.push(baseGeo);

  const baseChassis = new THREE.Mesh(baseGeo, spaceBlackAluminumMat);
  laptopGroup.add(baseChassis);

  // 4 Circular Low-Profile Matte Rubber Feet underneath corners (creates realistic shadow gap!)
  const footGeo = new THREE.CylinderGeometry(0.16, 0.15, footLift + 0.008, 18);
  disposables.push(footGeo);
  const feetPositions = [
    [-baseW / 2 + 0.38, -baseD / 2 + 0.36],
    [baseW / 2 - 0.38, -baseD / 2 + 0.36],
    [-baseW / 2 + 0.38, baseD / 2 - 0.36],
    [baseW / 2 - 0.38, baseD / 2 - 0.36],
  ];
  const feetInst = new THREE.InstancedMesh(footGeo, rubberGasketMat, 4);
  feetPositions.forEach(([fx, fz], idx) => {
    dummy.position.set(fx, footLift * 0.5, fz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    feetInst.setMatrixAt(idx, dummy.matrix);
  });
  laptopGroup.add(feetInst);

  const deckTopY = footLift + totalBaseH;

  // Front-Center CNC Pill Thumb Scoop / Lip Notch (visible in Front & 3/4 reference photos!)
  const scoopShape = createRoundedRectShape(0.72, 0.052, 0.024, 0.024, 0.026, 0.026);
  const scoopGeo = new THREE.ExtrudeGeometry(scoopShape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  scoopGeo.translate(0, 0, -0.035);
  disposables.push(scoopGeo);
  const thumbScoop = new THREE.Mesh(
    scoopGeo,
    applyOuterXRayShader(
      new THREE.MeshStandardMaterial({
        color: '#1b1e21',
        metalness: 0.78,
        roughness: 0.36,
      }),
      xrayUniforms
    )
  );
  thumbScoop.position.set(0, deckTopY - 0.024, baseD / 2 - 0.012);
  laptopGroup.add(thumbScoop);

  // ============================================================================
  // 2. RECESSED MATTE-BLACK KEYBOARD WELL, 79 LABELED KEYS + SPEAKER GRILLES
  // ============================================================================
  const wellW = 3.24;
  const wellD = 1.32;
  const wellCenterZ = -0.44;

  const wellShape = createRoundedRectShape(wellW, wellD, 0.055);
  const wellPlateGeo = new THREE.ShapeGeometry(wellShape, 8);
  wellPlateGeo.rotateX(-Math.PI / 2);
  disposables.push(wellPlateGeo);

  const wellPlate = new THREE.Mesh(wellPlateGeo, matteBlackWellMat);
  wellPlate.position.set(0, deckTopY + 0.0012, wellCenterZ);
  laptopGroup.add(wellPlate);

  // 79 Realistic MacBook Pro 3D Keycaps with Legends & Touch ID (1 merged draw call!)
  const keyboard = buildRealisticMacBookKeyboard(wellW, wellD, xrayUniforms);
  keyboard.mesh.position.set(0, deckTopY + 0.0015, wellCenterZ);
  disposables.push(keyboard.mesh.geometry, keyboard.texture);
  laptopGroup.add(keyboard.mesh);

  // Left & Right Micro-Perforated Speaker Grilles flanking Keyboard Well
  const speakerTex = createSpeakerGrilleTexture();
  disposables.push(speakerTex);
  const speakerMat = applyOuterXRayShader(
    new THREE.MeshStandardMaterial({
      map: speakerTex,
      metalness: 0.72,
      roughness: 0.38,
    }),
    xrayUniforms
  );
  const grilleGeo = new THREE.PlaneGeometry(0.24, wellD - 0.08);
  grilleGeo.rotateX(-Math.PI / 2);
  disposables.push(grilleGeo);

  [-1, 1].forEach((side) => {
    const grille = new THREE.Mesh(grilleGeo, speakerMat);
    grille.position.set(side * (wellW / 2 + 0.19), deckTopY + 0.0014, wellCenterZ);
    laptopGroup.add(grille);
  });

  // ============================================================================
  // 3. LARGE FORCE-TOUCH GLASS TRACKPAD WITH CNC PERIMETER GROOVE
  // ============================================================================
  const padW = 1.62;
  const padD = 1.0;
  const padZ = 0.8;

  const padSeamShape = createRoundedRectShape(padW + 0.018, padD + 0.018, 0.052);
  const padSeamGeo = new THREE.ShapeGeometry(padSeamShape, 8);
  padSeamGeo.rotateX(-Math.PI / 2);
  disposables.push(padSeamGeo);
  const padSeam = new THREE.Mesh(padSeamGeo, darkPortInteriorMat);
  padSeam.position.set(0, deckTopY + 0.0011, padZ);
  laptopGroup.add(padSeam);

  const padShape = createRoundedRectShape(padW, padD, 0.046);
  const padGeo = new THREE.ShapeGeometry(padShape, 8);
  padGeo.rotateX(-Math.PI / 2);
  disposables.push(padGeo);
  const trackpadMesh = new THREE.Mesh(padGeo, trackpadGlassMat);
  trackpadMesh.position.set(0, deckTopY + 0.0018, padZ);
  laptopGroup.add(trackpadMesh);

  // ============================================================================
  // 4. SIDE I/O PORTS (LEFT: MagSafe 3, 2x USB-C, 3.5mm | RIGHT: HDMI, USB-C, SDXC)
  // ============================================================================
  const portY = footLift + totalBaseH * 0.56;
  const sideX = baseW / 2 - 0.004;

  const addSidePort = (
    side: -1 | 1,
    zPos: number,
    h: number,
    lenZ: number,
    isRound = false
  ) => {
    const geo = isRound
      ? new THREE.CylinderGeometry(h / 2, h / 2, 0.022, 12)
      : new THREE.BoxGeometry(0.022, h, lenZ);
    if (isRound) geo.rotateZ(Math.PI / 2);
    disposables.push(geo);
    const port = new THREE.Mesh(geo, darkPortInteriorMat);
    port.position.set(side * sideX, portY, zPos);
    laptopGroup.add(port);
  };

  // Left side ports (Photo 3): MagSafe 3, 2x Thunderbolt USB-C, Audio Jack
  addSidePort(-1, -1.02, 0.036, 0.16); // MagSafe 3
  addSidePort(-1, -0.74, 0.028, 0.11); // Thunderbolt 1
  addSidePort(-1, -0.5, 0.028, 0.11); // Thunderbolt 2
  addSidePort(-1, -0.28, 0.03, 0.03, true); // 3.5mm Audio Jack

  // Right side ports (Photo 2): HDMI, Thunderbolt USB-C, SDXC Card Slot
  addSidePort(1, -0.96, 0.034, 0.15); // HDMI
  addSidePort(1, -0.68, 0.028, 0.11); // Thunderbolt 3
  addSidePort(1, -0.34, 0.016, 0.24); // SDXC Card Slot

  // Matte-Black Cylindrical Clutch Hinge Barrel at rear deck
  const hingeGeo = new THREE.CylinderGeometry(0.052, 0.052, 3.16, 16);
  hingeGeo.rotateZ(Math.PI / 2);
  disposables.push(hingeGeo);
  const hingeBarrel = new THREE.Mesh(hingeGeo, rubberGasketMat);
  hingeBarrel.position.set(0, deckTopY - 0.015, -baseD / 2 + 0.11);
  laptopGroup.add(hingeBarrel);

  // ============================================================================
  // 5. INNER 3D HARDWARE INSIDE UNIBODY BASE (100% hermetically enclosed for X-Ray!)
  // ============================================================================
  const innerBaseGroup = new THREE.Group();
  innerBaseGroup.position.set(0, footLift + totalBaseH * 0.48, 0);
  laptopGroup.add(innerBaseGroup);

  const copperMat = applyInnerScanShader(
    new THREE.MeshStandardMaterial({
      color: '#d97706',
      emissive: '#451a03',
      emissiveIntensity: 0.35,
      metalness: 0.92,
      roughness: 0.2,
    }),
    xrayUniforms,
    '#F59E0B'
  );

  const ribMetalMat = applyInnerScanShader(
    new THREE.MeshStandardMaterial({
      color: '#64748b',
      metalness: 0.9,
      roughness: 0.28,
    }),
    xrayUniforms,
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
    xrayUniforms,
    '#5EEAD4'
  );

  const pcbBoard = new THREE.Mesh(
    new THREE.BoxGeometry(3.74, 0.024, 2.42),
    pcbMaterial
  );
  pcbBoard.position.set(0, -0.014, 0);
  innerBaseGroup.add(pcbBoard);

  const socPackage = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.04, 0.6),
    ribMetalMat
  );
  socPackage.position.set(0, 0.012, -0.34);
  innerBaseGroup.add(socPackage);

  const socDie = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.046, 0.34),
    siliconGlowMat
  );
  socDie.position.set(0, 0.016, -0.34);
  innerBaseGroup.add(socDie);

  [-1, 1].forEach((side) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.026, -0.34),
      new THREE.Vector3(side * 0.65, 0.028, -0.48),
      new THREE.Vector3(side * 1.36, 0.024, -0.68),
    ]);
    innerBaseGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.036, 8, false), copperMat)
    );

    const fanHousing = new THREE.Mesh(
      new THREE.TorusGeometry(0.4, 0.03, 8, 20),
      ribMetalMat
    );
    fanHousing.rotation.x = Math.PI / 2;
    fanHousing.position.set(side * 1.4, 0.016, -0.68);
    innerBaseGroup.add(fanHousing);

    const rotor = new THREE.Group();
    rotor.position.set(side * 1.4, 0.016, -0.68);
    rotor.add(
      new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.034, 12), copperMat)
    );

    const blades = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.26, 0.014, 0.045),
      ribMetalMat,
      10
    );
    for (let b = 0; b < 10; b++) {
      const ang = (b / 10) * Math.PI * 2;
      dummy.position.set(Math.cos(ang) * 0.21, 0, Math.sin(ang) * 0.21);
      dummy.rotation.set(0.25, -ang + 0.35, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      blades.setMatrixAt(b, dummy.matrix);
    }
    rotor.add(blades);
    innerBaseGroup.add(rotor);
    fanRotors.push(rotor);
  });

  const batteryMat = applyInnerScanShader(
    new THREE.MeshStandardMaterial({
      color: '#111827',
      emissive: '#1e293b',
      emissiveIntensity: 0.35,
      metalness: 0.7,
      roughness: 0.32,
    }),
    xrayUniforms
  );
  const batteryCells = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.48, 0.038, 0.84),
    batteryMat,
    6
  );
  for (let cell = 0; cell < 6; cell++) {
    dummy.position.set(-1.4 + cell * 0.56, 0.01, 0.68);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    batteryCells.setMatrixAt(cell, dummy.matrix);
  }
  innerBaseGroup.add(batteryCells);

  const ribOffsets = [-1.8, -0.82, 0.82, 1.8];
  const ribsInstanced = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.032, 0.044, 2.4),
    ribMetalMat,
    ribOffsets.length
  );
  ribOffsets.forEach((rx, idx) => {
    dummy.position.set(rx, 0.01, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    ribsInstanced.setMatrixAt(idx, dummy.matrix);
  });
  innerBaseGroup.add(ribsInstanced);

  // ============================================================================
  // 6. ULTRA-THIN ROUNDED DISPLAY LID + CAMERA NOTCH + LIVE OLED SCREEN
  // ============================================================================
  lidPivot.position.set(0, deckTopY - 0.01, -baseD / 2 + 0.09);
  lidPivot.rotation.x = -0.21;
  laptopGroup.add(lidPivot);

  const lidW = 4.16;
  const lidH = 2.74;
  const lidTopR = 0.15;
  const lidBotR = 0.06;

  // Watertight Ultra-Thin CNC Aluminum Lid Shell (thickness ~0.062 total!)
  const lidOuterShape = createRoundedRectShape(
    lidW - 0.024,
    lidH - 0.024,
    lidTopR,
    lidTopR,
    lidBotR,
    lidBotR
  );
  const lidShellGeo = new THREE.ExtrudeGeometry(lidOuterShape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 10,
  });
  // Spans z = -0.048 .. +0.012 (sealed rear & curved side walls!)
  lidShellGeo.translate(0, lidH / 2 + 0.03, -0.036);
  disposables.push(lidShellGeo);

  const lidAluminumMesh = new THREE.Mesh(lidShellGeo, spaceBlackAluminumMat);
  lidPivot.add(lidAluminumMesh);

  // Glossy Dark Flush TriTech "T" Emblem on the Back of the Aluminum Lid (Photo 2 homage!)
  const rearEmblem = createExtrudedTriTechLogo(
    0.0055,
    0.004,
    applyOuterXRayShader(
      new THREE.MeshStandardMaterial({
        color: '#121518',
        metalness: 0.96,
        roughness: 0.08,
      }),
      xrayUniforms
    )
  );
  rearEmblem.rotation.y = Math.PI;
  rearEmblem.position.set(0, lidH / 2 + 0.06, -0.049);
  lidPivot.add(rearEmblem);

  // Thin Matte Rubber Gasket + Glossy Black Front Glass Bezel Slab (z = +0.010 .. +0.024)
  const bezelShape = createRoundedRectShape(
    lidW - 0.018,
    lidH - 0.018,
    lidTopR,
    lidTopR,
    lidBotR,
    lidBotR
  );
  const bezelSlabGeo = new THREE.ExtrudeGeometry(bezelShape, {
    depth: 0.014,
    bevelEnabled: false,
    curveSegments: 10,
  });
  bezelSlabGeo.translate(0, lidH / 2 + 0.03, 0.01);
  disposables.push(bezelSlabGeo);
  const bezelSlab = new THREE.Mesh(bezelSlabGeo, displayBezelGlassMat);
  lidPivot.add(bezelSlab);

  // Rounded-Top Active OLED Display Screen (with normalized 0..1 UVs for screenTexture!)
  const screenW = lidW - 0.14; // Ultra-thin 3.5mm realistic MacBook Pro side & top bezels!
  const screenH = lidH - 0.18; // Slightly taller bottom chin strip like real MacBook Pro!
  const screenCenterY = lidH / 2 + 0.052;
  const screenShape = createRoundedRectShape(
    screenW,
    screenH,
    0.105,
    0.105,
    0.015,
    0.015
  );
  const screenGeo = new THREE.ShapeGeometry(screenShape, 10);
  // Normalize ShapeGeometry UVs from [-screenW/2..+screenW/2, -screenH/2..+screenH/2] to [0..1, 0..1]
  const uvAttr = screenGeo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uvAttr.count; i++) {
    const ux = (uvAttr.getX(i) + screenW / 2) / screenW;
    const uy = (uvAttr.getY(i) + screenH / 2) / screenH;
    uvAttr.setXY(i, ux, uy);
  }
  uvAttr.needsUpdate = true;
  disposables.push(screenGeo);

  const displayPlane = new THREE.Mesh(screenGeo, screenOuterMat);
  displayPlane.position.set(0, screenCenterY, 0.0252);
  lidPivot.add(displayPlane);

  // Authentic MacBook Pro Top-Center Camera Housing Notch + Tiny Glass Lens Glint!
  const notchW = 0.52;
  const notchH = 0.078;
  const notchShape = createRoundedRectShape(notchW, notchH, 0.004, 0.004, 0.028, 0.028);
  const notchGeo = new THREE.ShapeGeometry(notchShape, 6);
  disposables.push(notchGeo);
  const cameraNotch = new THREE.Mesh(notchGeo, displayBezelGlassMat);
  const notchY = screenCenterY + screenH / 2 - notchH / 2 + 0.004;
  cameraNotch.position.set(0, notchY, 0.0262);
  lidPivot.add(cameraNotch);

  // Microscopic glass webcam lens ring + green sensor dot inside the notch
  const lensGeo = new THREE.CircleGeometry(0.015, 14);
  disposables.push(lensGeo);
  const webcamLens = new THREE.Mesh(
    lensGeo,
    applyOuterXRayShader(
      new THREE.MeshStandardMaterial({
        color: '#0e1726',
        emissive: '#1e3a5f',
        emissiveIntensity: 0.65,
        roughness: 0.05,
        metalness: 0.9,
      }),
      xrayUniforms
    )
  );
  webcamLens.position.set(0, notchY, 0.027);
  lidPivot.add(webcamLens);

  const ledDotGeo = new THREE.CircleGeometry(0.0045, 8);
  disposables.push(ledDotGeo);
  const camActiveDot = new THREE.Mesh(
    ledDotGeo,
    applyOuterXRayShader(
      new THREE.MeshBasicMaterial({ color: '#4ade80' }),
      xrayUniforms
    )
  );
  camActiveDot.position.set(0.055, notchY, 0.027);
  lidPivot.add(camActiveDot);

  // ============================================================================
  // 7. INNER DISPLAY LID X-RAY HARDWARE (Enclosed strictly inside z = -0.006 .. +0.009)
  // ============================================================================
  const lidInnerGroup = new THREE.Group();
  lidInnerGroup.position.set(0, lidH / 2 + 0.03, 0.001);
  lidPivot.add(lidInnerGroup);

  const innerLidW = lidW - 0.34;
  const innerLidH = lidH - 0.34;

  const matrixBack = new THREE.Mesh(
    new THREE.PlaneGeometry(innerLidW, innerLidH),
    pcbMaterial
  );
  matrixBack.position.z = -0.004;
  lidInnerGroup.add(matrixBack);

  [-1, 1].forEach((dir) => {
    const truss = new THREE.Mesh(
      new THREE.BoxGeometry(4.05, 0.05, 0.006),
      ribMetalMat
    );
    truss.rotation.z = dir * 0.54;
    truss.position.z = 0.001;
    lidInnerGroup.add(truss);
  });

  const hBus = new THREE.Mesh(
    new THREE.BoxGeometry(innerLidW - 0.1, 0.055, 0.006),
    copperMat
  );
  hBus.position.set(0, -innerLidH / 2 + 0.16, 0.002);
  lidInnerGroup.add(hBus);

  const ribbonXs = [-1.1, -0.35, 0.35, 1.1];
  const ribbonsInstanced = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.1, innerLidH - 0.2, 0.005),
    copperMat,
    ribbonXs.length
  );
  ribbonXs.forEach((cx, idx) => {
    dummy.position.set(cx, 0, 0.0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    ribbonsInstanced.setMatrixAt(idx, dummy.matrix);
  });
  lidInnerGroup.add(ribbonsInstanced);

  const innerLogoCore = createExtrudedTriTechLogo(
    0.011,
    0.008,
    new THREE.MeshBasicMaterial({
      color: '#5eead4',
      wireframe: true,
    })
  );
  innerLogoCore.position.set(0, 0.22, 0.003);
  lidInnerGroup.add(innerLogoCore);

  // Unified invisible Raycasting Hitbox for smooth X-Ray cursor triggering
  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(4.45, 3.1, 3.3),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.set(0, 1.38, -0.08);
  laptopGroup.add(hitBox);

  return {
    laptopGroup,
    lidPivot,
    fanRotors,
    hitBox,
    disposables,
  };
}
