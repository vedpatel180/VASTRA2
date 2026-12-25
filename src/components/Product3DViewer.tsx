import { Box, ChevronDown, ChevronUp, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

type CameraPreset = 'front' | 'side' | 'back';

interface Product3DViewerProps {
  imageUrl: string;
  productName: string;
  sku: string;
  category: string;
  fabric: string;
  colorName: string;
  colorHex: string;
  objectPosition?: string;
}

const SOFTWARE_GL_RE = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i;

function parseObjectPosition(pos?: string): { x: number; y: number } {
  if (!pos) return { x: 0.5, y: 0.5 };
  const parts = pos.trim().split(/\s+/);
  const parsePart = (raw: string | undefined, fallback: number): number => {
    if (!raw) return fallback;
    if (raw === 'left' || raw === 'top') return 0;
    if (raw === 'center') return 0.5;
    if (raw === 'right' || raw === 'bottom') return 1;
    const pct = Number.parseFloat(raw);
    return Number.isFinite(pct) ? Math.max(0, Math.min(1, pct / 100)) : fallback;
  };
  return { x: parsePart(parts[0], 0.5), y: parsePart(parts[1], 0.5) };
}

function configureCoverCrop(
  texture: THREE.Texture,
  imgWidth: number,
  imgHeight: number,
  frameAspect: number,
  objectPosition?: string,
): void {
  const imgAspect = imgWidth / Math.max(1, imgHeight);
  const pos = parseObjectPosition(objectPosition);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;

  if (imgAspect > frameAspect) {
    const repeatX = frameAspect / imgAspect;
    texture.repeat.set(repeatX, 1);
    texture.offset.set((1 - repeatX) * pos.x, 0);
  } else {
    const repeatY = imgAspect / frameAspect;
    texture.repeat.set(1, repeatY);
    // Flip Y because UV origin is bottom-left while CSS object-position Y=0 is top
    texture.offset.set(0, (1 - repeatY) * (1 - pos.y));
  }
  texture.needsUpdate = true;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.36)');
    grad.addColorStop(0.82, 'rgba(0, 0, 0, 0.08)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWeaveBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(0, y, 256, 2);
    }
    for (let x = 0; x < 256; x += 4) {
      ctx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(x, 0, 2, 256);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 8);
  return tex;
}

function createBackSpecPlaqueTexture(
  productName: string,
  sku: string,
  fabric: string,
  colorName: string,
  isCompactObject: boolean,
): THREE.CanvasTexture {
  const cw = isCompactObject ? 640 : 512;
  const ch = isCompactObject ? 496 : 640;
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = cw / 2;
    ctx.fillStyle = '#121110';
    ctx.fillRect(0, 0, cw, ch);

    // Fine bronze double border
    ctx.strokeStyle = 'rgba(199, 166, 131, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, cw - 48, ch - 48);
    ctx.strokeStyle = 'rgba(245, 242, 236, 0.14)';
    ctx.lineWidth = 1;
    ctx.strokeRect(36, 36, cw - 72, ch - 72);

    // Brand mark
    ctx.fillStyle = '#C7A683';
    ctx.font = '500 32px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('V A S T R A', cx, ch * 0.24);

    ctx.fillStyle = 'rgba(199, 166, 131, 0.65)';
    ctx.fillRect(cx - 56, ch * 0.285, 112, 1);

    // SKU
    ctx.fillStyle = '#A49E95';
    ctx.font = '500 17px monospace';
    ctx.fillText(sku.toUpperCase(), cx, ch * 0.36);

    // Product title wrapped
    ctx.fillStyle = '#F5F2EC';
    ctx.font = '400 28px Georgia, serif';
    const maxW = cw - 110;
    const words = productName.split(' ');
    const lines: string[] = [];
    let current = '';
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (ctx.measureText(candidate).width > maxW) {
        if (current) lines.push(current);
        current = w;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
    lines.slice(0, 2).forEach((line, idx) => {
      ctx.fillText(line, cx, ch * 0.48 + idx * 36);
    });

    // Edition swatch label
    ctx.fillStyle = '#C7A683';
    ctx.font = '500 14px sans-serif';
    ctx.fillText(`EDITION COLOR  ·  ${colorName.toUpperCase()}`, cx, ch * 0.68);

    // Fabric line wrapped
    ctx.fillStyle = '#A49E95';
    ctx.font = '400 16px sans-serif';
    const fWords = fabric.split(' ');
    const fLines: string[] = [];
    let fCur = '';
    for (const w of fWords) {
      const candidate = fCur ? `${fCur} ${w}` : w;
      if (ctx.measureText(candidate).width > maxW) {
        if (fCur) fLines.push(fCur);
        fCur = w;
      } else {
        fCur = candidate;
      }
    }
    if (fCur) fLines.push(fCur);
    fLines.slice(0, 2).forEach((line, idx) => {
      ctx.fillText(line, cx, ch * 0.77 + idx * 24);
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default function Product3DViewer({
  imageUrl,
  productName,
  sku,
  category,
  fabric,
  colorName,
  colorHex,
  objectPosition,
}: Product3DViewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [activePreset, setActivePreset] = useState<CameraPreset>('front');
  const [autoRotate, setAutoRotate] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(true);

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
    let textureLoadCancelled = false;

    const disposableGeoms: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];
    const disposableTex: THREE.Texture[] = [];

    const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
      disposableGeoms.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      disposableMats.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      disposableTex.push(t);
      return t;
    };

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
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 640, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.setAttribute('aria-label', `Interactive 3D showcase of ${productName}`);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0E0E0D');
    scene.fog = new THREE.Fog('#0E0E0D', 5.2, 12.2);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);

    // Environment lighting on all devices
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new RoomEnvironment();
    const envTarget = pmrem.fromScene(envScene, 0.04);
    scene.environment = envTarget.texture;
    envScene.dispose();
    pmrem.dispose();

    // Three-point warm/cool gallery lighting
    const hemi = new THREE.HemisphereLight('#C9D6E8', '#14110E', 0.55);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFF0DC', 1.85);
    keyLight.position.set(3.2, 4.6, 4.4);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 14;
      keyLight.shadow.radius = 3;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#DFC19E', 1.35);
    rimLight.position.set(-3.4, 2.8, -3.6);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight('#C7D3E6', 0.55);
    fillLight.position.set(-3.0, 1.4, 3.0);
    scene.add(fillLight);

    // Shared materials with clear roughness separation (>= 0.25 contrast between adjacent parts)
    const weaveBump = trackTex(createWeaveBumpTexture());
    const obsidianMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#11100F',
        roughness: 0.88,
        metalness: 0.08,
        envMapIntensity: 0.14,
        bumpMap: weaveBump,
        bumpScale: 0.006,
      }),
    );
    const bronzeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#C7A683',
        roughness: 0.24,
        metalness: 0.92,
        envMapIntensity: 1.0,
      }),
    );
    const darkAnodizedMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1D1B18',
        roughness: 0.56,
        metalness: 0.42,
        envMapIntensity: 0.35,
      }),
    );
    const swatchColor = new THREE.Color(colorHex || '#3E3A35');
    const fabricBackMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: swatchColor,
        roughness: 0.94,
        metalness: 0.02,
        envMapIntensity: 0.12,
        bumpMap: weaveBump,
        bumpScale: 0.016,
      }),
    );

    // Floor contact shadow plane
    const shadowTex = trackTex(createContactShadowTexture());
    const shadowPlane = new THREE.Mesh(
      trackGeom(new THREE.PlaneGeometry(5.6, 5.6)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        }),
      ),
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.002;
    scene.add(shadowPlane);

    // Subtle obsidian studio floor ring blending seamlessly into #0E0E0D backdrop (zero grey horizon seam)
    const floorRingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#0A0A09',
        roughness: 0.98,
        metalness: 0.0,
        envMapIntensity: 0.02,
      }),
    );
    const floorDisc = new THREE.Mesh(trackGeom(new THREE.CircleGeometry(9.5, 64)), floorRingMat);
    floorDisc.rotation.x = -Math.PI / 2;
    floorDisc.receiveShadow = true;
    scene.add(floorDisc);

    // Composite Studio Display Pedestal Group
    const displayGroup = new THREE.Group();
    scene.add(displayGroup);

    // 1. Stepped obsidian plinth via LatheGeometry
    const plinthPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(1.42, 0),
      new THREE.Vector2(1.42, 0.09),
      new THREE.Vector2(1.36, 0.14),
      new THREE.Vector2(1.18, 0.14),
      new THREE.Vector2(1.14, 0.24),
      new THREE.Vector2(0, 0.24),
    ];
    const plinth = new THREE.Mesh(trackGeom(new THREE.LatheGeometry(plinthPts, 48)), obsidianMat);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    displayGroup.add(plinth);

    // 2. Brushed bronze base inlay collar ring
    const baseRing = new THREE.Mesh(
      trackGeom(new THREE.TorusGeometry(1.16, 0.018, 16, 72)),
      bronzeMat,
    );
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.245;
    displayGroup.add(baseRing);

    // 3. Secondary lower bronze trim ring
    const lowerRing = new THREE.Mesh(
      trackGeom(new THREE.TorusGeometry(1.39, 0.01, 12, 72)),
      bronzeMat,
    );
    lowerRing.rotation.x = Math.PI / 2;
    lowerRing.position.y = 0.115;
    displayGroup.add(lowerRing);

    // Frame dimensions tailored to garment vs compact accessory/footwear
    const frameW = isCompactObject ? 2.15 : 1.78;
    const frameH = isCompactObject ? 1.68 : 2.38;
    const frameDepth = 0.12;
    const frameCenterY = 0.24 + 0.34 + frameH / 2;
    const frameBottomY = frameCenterY - frameH / 2;
    const frameTopY = frameCenterY + frameH / 2;

    // 4. Twin architectural riser stanchions connecting plinth to frame
    const stanchionOffset = frameW * 0.28;
    const stanchionH = frameBottomY - 0.23;
    const stanchionGeom = trackGeom(new THREE.CylinderGeometry(0.036, 0.044, stanchionH, 20));
    [-stanchionOffset, stanchionOffset].forEach((x) => {
      const post = new THREE.Mesh(stanchionGeom, darkAnodizedMat);
      post.position.set(x, 0.23 + stanchionH / 2, 0);
      post.castShadow = true;
      displayGroup.add(post);

      const collar = new THREE.Mesh(
        trackGeom(new THREE.CylinderGeometry(0.056, 0.056, 0.045, 20)),
        bronzeMat,
      );
      collar.position.set(x, 0.26, 0);
      displayGroup.add(collar);
    });

    // 5. Recessed gallery core body
    const core = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(frameW + 0.04, frameH + 0.04, frameDepth)),
      obsidianMat,
    );
    core.position.y = frameCenterY;
    core.castShadow = true;
    core.receiveShadow = true;
    displayGroup.add(core);

    // 6. Sculpted brushed bronze outer perimeter rails
    const railThick = 0.048;
    const railDepth = frameDepth + 0.05;
    const topRail = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(frameW + railThick * 2 + 0.04, railThick, railDepth)),
      bronzeMat,
    );
    topRail.position.y = frameTopY + railThick / 2 + 0.015;
    displayGroup.add(topRail);

    const bottomRail = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(frameW + railThick * 2 + 0.04, railThick, railDepth)),
      bronzeMat,
    );
    bottomRail.position.y = frameBottomY - railThick / 2 - 0.015;
    displayGroup.add(bottomRail);

    const sideRailGeom = trackGeom(new THREE.BoxGeometry(railThick, frameH + 0.04, railDepth));
    [-1, 1].forEach((side) => {
      const sideRail = new THREE.Mesh(sideRailGeom, bronzeMat);
      sideRail.position.set(side * (frameW / 2 + railThick / 2 + 0.02), frameCenterY, 0);
      displayGroup.add(sideRail);
    });

    // 7. Decorative corner fasteners (adds machined realism)
    const pinGeom = trackGeom(new THREE.CylinderGeometry(0.018, 0.018, railDepth + 0.03, 12));
    pinGeom.rotateX(Math.PI / 2);
    [
      [-1, 1],
      [1, 1],
      [-1, -1],
      [1, -1],
    ].forEach(([sx, sy]) => {
      const pin = new THREE.Mesh(pinGeom, darkAnodizedMat);
      pin.position.set(
        sx * (frameW / 2 + railThick * 0.55 + 0.02),
        frameCenterY + sy * (frameH / 2 + railThick * 0.55 + 0.015),
        0,
      );
      displayGroup.add(pin);
    });

    // 8. Front product photography face (ONLY this product's image, zero glossy glare)
    const frontMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#161513',
        roughness: 0.96,
        metalness: 0.0,
        envMapIntensity: 0.06,
      }),
    );
    const frontFace = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(frameW, frameH)), frontMat);
    frontFace.position.set(0, frameCenterY, frameDepth / 2 + 0.006);
    displayGroup.add(frontFace);

    // 9. Rear fabric swatch border + engraved product spec plaque matched to frame aspect
    const backSwatch = new THREE.Mesh(
      trackGeom(new THREE.PlaneGeometry(frameW, frameH)),
      fabricBackMat,
    );
    backSwatch.rotation.y = Math.PI;
    backSwatch.position.set(0, frameCenterY, -frameDepth / 2 - 0.006);
    displayGroup.add(backSwatch);

    const specTex = trackTex(
      createBackSpecPlaqueTexture(productName, sku, fabric, colorName, isCompactObject),
    );
    const plaqueW = frameW * 0.8;
    const plaqueH = frameH * 0.8;
    const backPlaque = new THREE.Mesh(
      trackGeom(new THREE.PlaneGeometry(plaqueW, plaqueH)),
      trackMat(
        new THREE.MeshStandardMaterial({
          map: specTex,
          roughness: 0.92,
          metalness: 0.04,
          envMapIntensity: 0.08,
        }),
      ),
    );
    backPlaque.rotation.y = Math.PI;
    backPlaque.position.set(0, frameCenterY, -frameDepth / 2 - 0.016);
    displayGroup.add(backPlaque);

    // 10. Front lower pedestal brass name bar
    const nameplate = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.68, 0.055, 0.03)),
      bronzeMat,
    );
    nameplate.position.set(0, 0.19, 1.15);
    nameplate.rotation.x = -0.22;
    displayGroup.add(nameplate);

    // Camera target presets framed with generous margin above the bottom control dock
    const targetY = frameCenterY - 0.42;
    const dist = isCompactObject ? 6.15 : 6.75;
    const presets: Record<CameraPreset, THREE.Vector3> = {
      front: new THREE.Vector3(0.85, targetY + 0.52, dist),
      side: new THREE.Vector3(dist * 0.96, targetY + 0.48, 1.25),
      back: new THREE.Vector3(-0.75, targetY + 0.52, -dist),
    };

    camera.position.copy(presets.front);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 2.8;
    controls.maxDistance = 8.8;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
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
        displayGroup.rotation.y += 0.0045;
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
        displayGroup.rotation.y = 0;
      }
      desiredCamPos = presets[preset].clone();
      requestRender();
    };
    wakeRenderRef.current = requestRender;

    // Load ONLY this product's own image as high-res sRGB texture
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      imageUrl,
      (tex) => {
        if (disposed || textureLoadCancelled) {
          tex.dispose();
          return;
        }
        trackTex(tex);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);
        const img = tex.image as HTMLImageElement | undefined;
        if (img && img.width && img.height) {
          configureCoverCrop(tex, img.width, img.height, frameW / frameH, objectPosition);
        }
        frontMat.color.set('#FFFFFF');
        frontMat.map = tex;
        frontMat.needsUpdate = true;
        setStatus('ready');
        requestRender();
      },
      undefined,
      () => {
        if (!disposed) {
          setStatus('error');
          requestRender();
        }
      },
    );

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

    // Enable gentle auto-rotate by default only on hardware GPUs
    if (!isSoftwareGl) {
      setAutoRotate(true);
    }

    requestRender();

    return () => {
      disposed = true;
      textureLoadCancelled = true;
      presetTriggerRef.current = null;
      wakeRenderRef.current = null;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(fenceTimer);
      resizeObserver.disconnect();
      controls.dispose();
      envTarget.dispose();
      disposableGeoms.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTex.forEach((t) => t.dispose());
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [imageUrl, productName, sku, category, fabric, colorName, colorHex, objectPosition, isCompactObject]);

  // Kick animation loop immediately when user toggles auto-rotate on
  useEffect(() => {
    if (autoRotate) {
      wakeRenderRef.current?.();
    }
  }, [autoRotate]);

  return (
    <div
      className={`relative w-full overflow-hidden border border-[#262421] bg-[#0E0E0D] ${
        isCompactObject ? 'aspect-[4/3]' : 'aspect-[3/4]'
      }`}
    >
      {/* Isolated WebGL canvas mount point */}
      <div ref={mountRef} className="absolute inset-0 cursor-grab active:cursor-grabbing" />

      {/* Subtle top-left helper label (no backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute top-3.5 left-3.5 flex items-center gap-2 border border-[#262421] bg-[#0C0C0B]/92 px-3 py-1.5 text-[11px] tracking-[0.06em] text-[#C7A683]">
        <Box className="h-3.5 w-3.5" strokeWidth={1.5} />
        <span>3D Studio View · Drag to rotate</span>
      </div>

      {/* Loading overlay */}
      {status === 'loading' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0E0E0D]/80">
          <p className="text-xs tracking-[0.1em] text-[#A49E95]">Preparing 3D studio...</p>
        </div>
      )}

      {/* WebGL / texture error fallback */}
      {status === 'error' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#141413] p-6 text-center">
          <Box className="h-6 w-6 text-[#C7A683]" strokeWidth={1.4} />
          <p className="text-sm font-medium text-[#F5F2EC]">3D preview unavailable on this device</p>
          <p className="text-xs text-[#A49E95]">
            Switch back to 2D Photo to inspect {productName}.
          </p>
        </div>
      )}

      {/* Unified collapsible bottom control dock (solid dark surface, zero backdrop-blur) */}
      {status !== 'error' && (
        <div className="absolute inset-x-3 bottom-3 z-10 flex flex-col items-center gap-1.5">
          {controlsOpen && (
            <div className="flex flex-wrap items-center justify-center gap-1 border border-[#262421] bg-[#0C0C0B]/94 p-1.5">
              {(['front', 'side', 'back'] as CameraPreset[]).map((preset) => (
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
