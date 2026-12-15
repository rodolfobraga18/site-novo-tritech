import * as THREE from 'three';

export interface XRayUniformState {
  uDrawingBufferSize: { value: THREE.Vector2 };
  uCursorUV: { value: THREE.Vector2 };
  uXRayRadius: { value: number };
  uXRayStrength: { value: number };
  uTime: { value: number };
  uRimColor: { value: THREE.Color };
}

export function createSharedXRayUniforms(): XRayUniformState {
  return {
    uDrawingBufferSize: { value: new THREE.Vector2(1920, 1080) },
    uCursorUV: { value: new THREE.Vector2(0.5, 0.5) },
    uXRayRadius: { value: 0.145 },
    uXRayStrength: { value: 0.0 },
    uTime: { value: 0.0 },
    uRimColor: { value: new THREE.Color('#D8F29D') },
  };
}

/**
 * Injects a screen-space circular X-Ray Cutaway Portal into any Three.js PBR material.
 * Fragments inside the cursor lens discard cleanly (both color & depth), exposing the
 * true 3D internal hardware engineering underneath with a luminous scanning laser rim.
 */
export function applyOuterXRayShader<T extends THREE.Material>(
  material: T,
  uniforms: XRayUniformState,
  customRimHex?: string
): T {
  const localRim = customRimHex ? { value: new THREE.Color(customRimHex) } : uniforms.uRimColor;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDrawingBufferSize = uniforms.uDrawingBufferSize;
    shader.uniforms.uCursorUV = uniforms.uCursorUV;
    shader.uniforms.uXRayRadius = uniforms.uXRayRadius;
    shader.uniforms.uXRayStrength = uniforms.uXRayStrength;
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uRimColor = localRim;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      uniform vec2 uDrawingBufferSize;
      uniform vec2 uCursorUV;
      uniform float uXRayRadius;
      uniform float uXRayStrength;
      uniform float uTime;
      uniform vec3 uRimColor;
      `
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `#include <dithering_fragment>
      if (uXRayStrength > 0.004) {
        vec2 fragUV = gl_FragCoord.xy / max(uDrawingBufferSize, vec2(1.0));
        vec2 delta = fragUV - uCursorUV;
        float aspect = uDrawingBufferSize.x / max(uDrawingBufferSize.y, 1.0);
        delta.x *= aspect;

        float activeR = uXRayRadius * uXRayStrength;
        float rimWidth = 0.015 * uXRayStrength;
        float bound = activeR + rimWidth + 0.006;

        // Fast AABB early-exit: skips atan/sin/cos/sqrt for >90% of screen pixels!
        if (abs(delta.x) < bound && abs(delta.y) < bound) {
          float angle = atan(delta.y, delta.x);
          float ripple = sin(angle * 10.0 + uTime * 3.4) * 0.002 + cos(angle * 6.0 - uTime * 2.2) * 0.0016;
          float dist = length(delta) + ripple;

          if (dist < activeR) {
            discard;
          }

          if (dist < activeR + rimWidth) {
            float t = 1.0 - smoothstep(activeR, activeR + rimWidth, dist);
            float coreLine = smoothstep(activeR + rimWidth * 0.35, activeR, dist);
            gl_FragColor.rgb += uRimColor * (t * 0.75 + coreLine * 1.45);
          }
        }
      }
      `
    );
  };

  material.customProgramCacheKey = () =>
    `outer-xray-${customRimHex ?? 'shared'}-${material.type}`;
  return material;
}

/**
 * Enhances internal hardware components with a subtle holographic scanline pulse
 * when illuminated inside the active X-Ray cursor beam.
 */
export function applyInnerScanShader<T extends THREE.Material>(
  material: T,
  uniforms: XRayUniformState,
  scanTintHex = '#5EEAD4'
): T {
  const scanColor = { value: new THREE.Color(scanTintHex) };

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDrawingBufferSize = uniforms.uDrawingBufferSize;
    shader.uniforms.uCursorUV = uniforms.uCursorUV;
    shader.uniforms.uXRayRadius = uniforms.uXRayRadius;
    shader.uniforms.uXRayStrength = uniforms.uXRayStrength;
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uScanColor = scanColor;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      uniform vec2 uDrawingBufferSize;
      uniform vec2 uCursorUV;
      uniform float uXRayRadius;
      uniform float uXRayStrength;
      uniform float uTime;
      uniform vec3 uScanColor;
      `
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `#include <dithering_fragment>
      if (uXRayStrength > 0.01) {
        vec2 fragUV = gl_FragCoord.xy / max(uDrawingBufferSize, vec2(1.0));
        vec2 delta = fragUV - uCursorUV;
        delta.x *= uDrawingBufferSize.x / max(uDrawingBufferSize.y, 1.0);
        float dist = length(delta);
        float activeR = uXRayRadius * uXRayStrength * 1.08;
        if (dist < activeR) {
          float scanline = 0.5 + 0.5 * sin(fragUV.y * 320.0 - uTime * 9.0);
          float edgeBoost = smoothstep(activeR * 0.35, activeR, dist);
          gl_FragColor.rgb += uScanColor * (scanline * 0.08 + edgeBoost * 0.14) * uXRayStrength;
        }
      }
      `
    );
  };

  material.customProgramCacheKey = () => `inner-scan-${scanTintHex}-${material.type}`;
  return material;
}

/**
 * Animated PCB Motherboard Shader Material with live glowing gold & cyan circuit pulses
 * radiating out from the central TriTech NPU/CPU die.
 */
export function createAnimatedPCBMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        // Deep emerald-obsidian solder mask substrate
        vec3 base = vec3(0.022, 0.055, 0.042);

        // Manhattan PCB trace grid
        vec2 gridUV = vUv * vec2(26.0, 18.0);
        vec2 cell = floor(gridUV);
        vec2 f = fract(gridUV);
        float rnd = hash(cell);

        float traceH = smoothstep(0.08, 0.02, abs(f.y - 0.5)) * step(0.32, rnd);
        float traceV = smoothstep(0.08, 0.02, abs(f.x - 0.5)) * step(rnd, 0.68);
        float viaPad = smoothstep(0.2, 0.11, length(f - 0.5)) * step(0.76, hash(cell + 4.2));

        float traces = clamp(traceH + traceV, 0.0, 1.0);

        // Radial data pulse traveling outward from center SoC
        vec2 centered = (vUv - 0.5) * vec2(1.5, 1.0);
        float radialDist = length(centered);
        float pulse1 = smoothstep(0.14, 0.0, abs(fract(radialDist * 2.2 - uTime * 0.65) - 0.5));
        float pulse2 = smoothstep(0.10, 0.0, abs(fract(radialDist * 3.4 - uTime * 0.95 + 0.3) - 0.5));

        vec3 copperCol = vec3(0.78, 0.56, 0.18);
        vec3 signalLime = vec3(0.85, 0.96, 0.61);
        vec3 signalCyan = vec3(0.37, 0.92, 0.83);

        vec3 col = base;
        col = mix(col, copperCol * 0.65, traces * 0.85);
        col += traces * signalLime * pulse1 * 0.95;
        col += traces * signalCyan * pulse2 * 0.75;
        col = mix(col, vec3(0.95, 0.78, 0.32), viaPad);

        // Subtle dark vignette at board edges
        float edge = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x)
                   * smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
        col *= 0.6 + 0.4 * edge;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}
