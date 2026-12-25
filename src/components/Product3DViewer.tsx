import { Box, ChevronDown, ChevronUp, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildProduct3DModel, createAssetTracker } from '../lib/product3dBuilders';

type CameraPreset = 'front' | 'side' | 'back' | 'detail';

interface Product3DViewerProps {
  slug: string;
  productName: string;
  sku: string;
  category: string;
  fabric: string;
  colorName: string;
  colorHex: string;
  // Kept optional for compatibility with ProductDetailView call sites
  imageUrl?: string;
  objectPosition?: string;
}

const SOFTWARE_GL_RE = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i;

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 16, 128, 128, 124);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.82)');
    grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.42)');
    grad.addColorStop(0.82, 'rgba(0, 0, 0, 0.08)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default function Product3DViewer({
  slug,
  productName,
  sku,
  category,
  colorName,
  colorHex,
}: Product3DViewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [activePreset, setActivePreset] = useState<CameraPreset>('front');
  const [autoRotate, setAutoRotate] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(true);
  const [modelBadge, setModelBadge] = useState('Interactive 3D Model');

  const presetTriggerRef = useRef<((preset: CameraPreset) => void) | null>(null);
  const wakeRenderRef = useRef<(() => void) | null>(null);
  const autoRotateRef = useRef(false);

  const isCompactObject = category === 'Accessories' || category === 'Footwear';

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    setStatus('loading');
    let disposed = false;
    let rafId = 0;
    let fenceTimer = 0;

    const tracker = createAssetTracker();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setStatus('error');
      return;
    }

    const gl = renderer.getContext();
    let rendererStr = '';
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      rendererStr = dbg
        ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
        : String(gl.getParameter(gl.RENDERER) || '');
    } catch {
      rendererStr = '';
    }
    const isSoftwareGl = SOFTWARE_GL_RE.test(rendererStr);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.9;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 640, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.setAttribute('aria-label', `Interactive 3D model of ${productName}`);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0C0C0B');
    scene.fog = new THREE.Fog('#0C0C0B', 4.6, 11.5);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);

    // Subtle luxury studio environment lighting
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new RoomEnvironment();
    const envTarget = pmrem.fromScene(envScene, 0.04);
    scene.environment = envTarget.texture;
    envScene.dispose();
    pmrem.dispose();

    // Sculpted high-contrast three-point atelier lighting (no ivory blowout!)
    const hemi = new THREE.HemisphereLight('#CBD5E6', '#161310', 0.44);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFEAD2', 1.48);
    keyLight.position.set(3.8, 4.9, 3.6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 14;
      keyLight.shadow.radius = 3;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#DFB98C', 1.25);
    rimLight.position.set(-3.4, 3.1, -3.4);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight('#B8C6DC', 0.36);
    fillLight.position.set(-3.2, 1.5, 2.8);
    scene.add(fillLight);

    // Low-reflectance obsidian floor blending seamlessly into #0C0C0B (zero grey band)
    const floorDisc = new THREE.Mesh(
      tracker.geom(new THREE.CircleGeometry(10, 64)),
      tracker.mat(
        new THREE.MeshBasicMaterial({
          color: '#0C0C0B',
        }),
      ),
    );
    floorDisc.rotation.x = -Math.PI / 2;
    floorDisc.position.y = -0.14;
    floorDisc.receiveShadow = true;
    scene.add(floorDisc);

    // Build genuine procedural 3D product sculpture
    const built = buildProduct3DModel(tracker, {
      slug,
      name: productName,
      category,
      colorHex,
      colorName,
    });
    setModelBadge(built.objectLabel);

    const turntable = new THREE.Group();
    scene.add(turntable);

    // Soft radial contact shadow directly beneath the turntable
    const shadowTex = tracker.texture(createContactShadowTexture());
    const shadowPlane = new THREE.Mesh(
      tracker.geom(new THREE.PlaneGeometry(built.plinthRadius * 3.8, built.plinthRadius * 3.8)),
      tracker.mat(
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          opacity: 0.88,
          depthWrite: false,
        }),
      ),
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.135;
    turntable.add(shadowPlane);

    // Sleek minimal obsidian pedestal disc (supports object without framing/cropping it!)
    const plinthPts = [
      new THREE.Vector2(0, -0.14),
      new THREE.Vector2(built.plinthRadius + 0.08, -0.14),
      new THREE.Vector2(built.plinthRadius + 0.08, -0.07),
      new THREE.Vector2(built.plinthRadius, 0),
      new THREE.Vector2(0, 0),
    ];
    const plinthMat = tracker.mat(
      new THREE.MeshStandardMaterial({
        color: '#121110',
        roughness: 0.86,
        metalness: 0.08,
        envMapIntensity: 0.14,
      }),
    );
    const plinth = new THREE.Mesh(tracker.geom(new THREE.LatheGeometry(plinthPts, 64)), plinthMat);
    plinth.receiveShadow = true;
    turntable.add(plinth);

    // Razor-thin brushed bronze turntable rim
    const bronzeRimMat = tracker.mat(
      new THREE.MeshStandardMaterial({
        color: '#C7A683',
        roughness: 0.24,
        metalness: 0.92,
        envMapIntensity: 1.0,
      }),
    );
    const rimRing = new THREE.Mesh(
      tracker.geom(new THREE.TorusGeometry(built.plinthRadius + 0.012, 0.012, 14, 72)),
      bronzeRimMat,
    );
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.y = 0.002;
    turntable.add(rimRing);

    // Mount the actual 3D product directly onto the turntable top (y = 0)
    turntable.add(built.group);

    // Smart camera presets framing full 3D object + plinth cleanly above bottom dock
    const targetY = built.targetY - 0.14;
    const dist = built.distance * 1.1;
    const presets: Record<CameraPreset, THREE.Vector3> = {
      front: new THREE.Vector3(dist * 0.24, targetY + dist * 0.16, dist),
      side: new THREE.Vector3(dist * 0.98, targetY + dist * 0.12, dist * 0.18),
      back: new THREE.Vector3(-dist * 0.22, targetY + dist * 0.16, -dist),
      detail: new THREE.Vector3(dist * 0.18, targetY + dist * 0.18, dist * 0.62),
    };

    camera.position.copy(presets.front);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = dist * 0.42;
    controls.maxDistance = dist * 1.95;
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.target.set(0, targetY, 0);
    controls.update();

    let desiredCamPos: THREE.Vector3 | null = null;
    let drawScheduled = false;
    let needsMoreFrames = false;

    const doDraw = () => {
      drawScheduled = false;
      if (disposed) return;

      let moving = false;
      if (desiredCamPos) {
        if (isSoftwareGl) {
          camera.position.copy(desiredCamPos);
          desiredCamPos = null;
        } else {
          camera.position.lerp(desiredCamPos, 0.1);
          if (camera.position.distanceTo(desiredCamPos) < 0.02) {
            camera.position.copy(desiredCamPos);
            desiredCamPos = null;
          } else {
            moving = true;
          }
        }
      }

      if (autoRotateRef.current && !isSoftwareGl && !desiredCamPos) {
        turntable.rotation.y += 0.006;
        moving = true;
      }

      const dampingChanged = controls.update();
      renderer.render(scene, camera);

      if (moving || dampingChanged) {
        needsMoreFrames = true;
      }
      if (needsMoreFrames) {
        needsMoreFrames = false;
        if (isSoftwareGl) {
          fenceTimer = window.setTimeout(() => requestRender(), 32);
        } else {
          requestRender();
        }
      }
    };

    const requestRender = () => {
      if (disposed || drawScheduled) return;
      drawScheduled = true;
      rafId = window.requestAnimationFrame(doDraw);
    };

    controls.addEventListener('change', () => requestRender());
    controls.addEventListener('start', () => {
      desiredCamPos = null;
    });

    presetTriggerRef.current = (preset: CameraPreset) => {
      setActivePreset(preset);
      if (preset === 'front') {
        turntable.rotation.y = 0;
      }
      desiredCamPos = presets[preset].clone();
      requestRender();
    };
    wakeRenderRef.current = requestRender;

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || disposed) return;
      const w = Math.max(1, Math.floor(entry.contentRect.width));
      const h = Math.max(1, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      requestRender();
    });
    resizeObserver.observe(container);

    if (!isSoftwareGl) {
      setAutoRotate(true);
    }

    setStatus('ready');
    requestRender();

    return () => {
      disposed = true;
      presetTriggerRef.current = null;
      wakeRenderRef.current = null;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(fenceTimer);
      resizeObserver.disconnect();
      controls.dispose();
      envTarget.dispose();
      tracker.disposeAll();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [slug, productName, sku, category, colorName, colorHex]);

  useEffect(() => {
    if (autoRotate) {
      wakeRenderRef.current?.();
    }
  }, [autoRotate]);

  return (
    <div
      className={`relative w-full overflow-hidden border border-[#262421] bg-[#0C0C0B] ${
        isCompactObject ? 'h-[440px] sm:h-[520px] lg:h-[560px]' : 'h-[500px] sm:h-[580px] lg:h-[630px]'
      }`}
    >
      {/* Isolated WebGL canvas mount point */}
      <div ref={mountRef} className="absolute inset-0 cursor-grab active:cursor-grabbing" />

      {/* Unobtrusive top-left badge (solid dark fill, no backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute top-3.5 left-3.5 flex items-center gap-2 border border-[#262421] bg-[#0C0C0B]/92 px-3 py-1.5 text-[11px] tracking-[0.06em] text-[#C7A683]">
        <Box className="h-3.5 w-3.5" strokeWidth={1.5} />
        <span>{modelBadge} · Drag 360°</span>
      </div>

      {/* Color indicator matching selected swatch */}
      <div className="pointer-events-none absolute top-3.5 right-3.5 flex items-center gap-2 border border-[#262421] bg-[#0C0C0B]/92 px-2.5 py-1.5 text-[10px] tracking-[0.05em] text-[#E6E2D9]">
        <span
          className="h-2.5 w-2.5 border border-white/25"
          style={{ backgroundColor: colorHex }}
          aria-hidden="true"
        />
        <span>{colorName}</span>
      </div>

      {status === 'loading' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0E0E0D]/80">
          <p className="text-xs tracking-[0.1em] text-[#A49E95]">Sculpting 3D model...</p>
        </div>
      )}

      {status === 'error' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#141413] p-6 text-center">
          <Box className="h-6 w-6 text-[#C7A683]" strokeWidth={1.4} />
          <p className="text-sm font-medium text-[#F5F2EC]">3D preview unavailable on this device</p>
          <p className="text-xs text-[#A49E95]">
            Switch back to 2D Photo to inspect {productName}.
          </p>
        </div>
      )}

      {status !== 'error' && (
        <div className="absolute inset-x-3 bottom-3 z-10 flex flex-col items-center gap-1.5">
          {controlsOpen && (
            <div className="flex flex-wrap items-center justify-center gap-1 border border-[#262421] bg-[#0C0C0B]/94 p-1.5">
              {(['front', 'side', 'back', 'detail'] as CameraPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => presetTriggerRef.current?.(preset)}
                  aria-pressed={activePreset === preset}
                  className={`h-8 px-3 text-[11px] font-medium capitalize tracking-[0.06em] transition-colors ${
                    activePreset === preset
                      ? 'bg-[#C7A683] text-[#0C0C0B]'
                      : 'text-[#E6E2D9] hover:bg-[#1C1B19]'
                  }`}
                >
                  {preset}
                </button>
              ))}

              <span className="mx-1 h-4 w-px bg-[#262421]" aria-hidden="true" />

              <button
                type="button"
                onClick={() => setAutoRotate((prev) => !prev)}
                aria-pressed={autoRotate}
                className="flex h-8 items-center gap-1.5 px-2.5 text-[11px] tracking-[0.04em] text-[#E6E2D9] transition-colors hover:bg-[#1C1B19]"
              >
                {autoRotate ? (
                  <Pause className="h-3.5 w-3.5 text-[#C7A683]" strokeWidth={1.6} />
                ) : (
                  <Play className="h-3.5 w-3.5 text-[#A49E95]" strokeWidth={1.6} />
                )}
                <span>{autoRotate ? 'Pause' : 'Spin'}</span>
              </button>

              <button
                type="button"
                onClick={() => presetTriggerRef.current?.('front')}
                aria-label="Reset 3D camera"
                className="flex h-8 items-center gap-1 px-2.5 text-[11px] tracking-[0.04em] text-[#A49E95] transition-colors hover:bg-[#1C1B19] hover:text-[#F5F2EC]"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Reset</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setControlsOpen((prev) => !prev)}
            className="flex items-center gap-1 border border-[#262421] bg-[#0C0C0B]/92 px-2.5 py-1 text-[10px] tracking-[0.08em] text-[#A49E95] transition-colors hover:border-[#C7A683]/60 hover:text-[#F5F2EC]"
          >
            {controlsOpen ? (
              <>
                <ChevronDown className="h-3 w-3" />
                <span>Hide controls</span>
              </>
            ) : (
              <>
                <ChevronUp className="h-3 w-3" />
                <span>3D controls</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
