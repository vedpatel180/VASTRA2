import * as THREE from 'three';

export interface AssetTracker {
  geoms: THREE.BufferGeometry[];
  mats: THREE.Material[];
  tex: THREE.Texture[];
  geom: <T extends THREE.BufferGeometry>(g: T) => T;
  mat: <T extends THREE.Material>(m: T) => T;
  texture: <T extends THREE.Texture>(t: T) => T;
  disposeAll: () => void;
}

export function createAssetTracker(): AssetTracker {
  const geoms: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const tex: THREE.Texture[] = [];
  return {
    geoms,
    mats,
    tex,
    geom: <T extends THREE.BufferGeometry>(g: T): T => {
      geoms.push(g);
      return g;
    },
    mat: <T extends THREE.Material>(m: T): T => {
      mats.push(m);
      return m;
    },
    texture: <T extends THREE.Texture>(t: T): T => {
      tex.push(t);
      return t;
    },
    disposeAll: () => {
      geoms.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      tex.forEach((t) => t.dispose());
    },
  };
}

export interface Product3DBuildInput {
  slug: string;
  name: string;
  category: string;
  colorHex: string;
  colorName: string;
}

export interface Product3DBuildResult {
  group: THREE.Group;
  targetY: number;
  distance: number;
  plinthRadius: number;
  objectLabel: string;
}

// ---------------------------------------------------------------------------
// Procedural Canvas PBR Textures (no external image billboards!)
// ---------------------------------------------------------------------------

function createFabricBump(
  tracker: AssetTracker,
  pattern: 'twill' | 'linen' | 'rib' | 'pebble' | 'felt' | 'chevron',
  repeatX = 6,
  repeatY = 6,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);

    if (pattern === 'twill') {
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      for (let i = -size; i < size * 2; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + size, size);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.16)';
      for (let i = -size + 3; i < size * 2; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + size, size);
        ctx.stroke();
      }
    } else if (pattern === 'linen') {
      for (let y = 0; y < size; y += 4) {
        ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.12)';
        ctx.fillRect(0, y, size, 2);
      }
      for (let x = 0; x < size; x += 5) {
        const jitter = (x * 7) % 3;
        ctx.fillStyle = x % 10 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)';
        ctx.fillRect(x, jitter, 2, size);
      }
    } else if (pattern === 'rib') {
      for (let x = 0; x < size; x += 8) {
        const g = ctx.createLinearGradient(x, 0, x + 8, 0);
        g.addColorStop(0, '#505050');
        g.addColorStop(0.5, '#d8d8d8');
        g.addColorStop(1, '#505050');
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, 8, size);
      }
    } else if (pattern === 'pebble') {
      let seed = 42;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < 1600; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const r = 1.5 + rand() * 3.0;
        const grad = ctx.createRadialGradient(x, y, 0.2, x, y, r);
        grad.addColorStop(0, 'rgba(235,235,235,0.55)');
        grad.addColorStop(0.7, 'rgba(130,130,130,0.2)');
        grad.addColorStop(1, 'rgba(40,40,40,0.3)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (pattern === 'felt') {
      let seed = 91;
      const rand = () => {
        seed = (seed * 48271) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < 2400; i++) {
        const v = Math.floor(100 + rand() * 60);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rand() * size, rand() * size, 2, 2);
      }
    } else if (pattern === 'chevron') {
      ctx.fillStyle = '#d4d4d4';
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = '#202020';
      ctx.lineWidth = 4;
      const stepX = 32;
      const stepY = 32;
      for (let y = -stepY; y < size + stepY; y += stepY) {
        ctx.beginPath();
        for (let x = -stepX; x <= size + stepX; x += stepX) {
          const py = ((Math.floor(x / stepX) % 2 === 0 ? 0 : stepY * 0.65) + y);
          if (x === -stepX) ctx.moveTo(x, py);
          else ctx.lineTo(x, py);
        }
        ctx.stroke();
      }
    }
  }
  const tex = tracker.texture(new THREE.CanvasTexture(canvas));
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

function toPbrAlbedo(hex: string, scale = 0.78): THREE.Color {
  const c = new THREE.Color(hex || '#888888');
  // Prevent light ivory/cream colors from clipping pure white under studio lighting
  const lum = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
  const factor = lum > 0.65 ? scale * 0.86 : scale;
  return c.multiplyScalar(factor);
}

// Helper to deform a Lathe/Cylinder body into natural elliptical human shoulder/waist/hip silhouette
function sculptTorsoGeometry(
  tracker: AssetTracker,
  rings: Array<{ y: number; rx: number; rz: number; flare?: number; pinch?: number }>,
  radialSegs = 44,
): THREE.BufferGeometry {
  const heightSegs = rings.length - 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= heightSegs; i++) {
    const r = rings[i];
    const v = i / heightSegs;
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const pleat = r.flare ? Math.sin(theta * 8) * r.flare : 0;
      const backPinch = r.pinch && Math.cos(theta) < 0 ? Math.cos(theta) * r.pinch : 0;
      const x = Math.sin(theta) * (r.rx + pleat);
      const z = Math.cos(theta) * (r.rz + pleat * 0.65) + backPinch;
      positions.push(x, r.y, z);
      uvs.push(u, v);
    }
  }

  for (let i = 0; i < heightSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * (radialSegs + 1) + j;
      const b = a + radialSegs + 1;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geom = tracker.geom(new THREE.BufferGeometry());
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function makeRoundedBox(
  tracker: AssetTracker,
  w: number,
  h: number,
  d: number,
  r: number,
  bevel = 0.025,
): THREE.ExtrudeGeometry {
  const hw = w / 2;
  const hh = h / 2;
  const rr = Math.min(r, hw * 0.45, hh * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + rr, -hh);
  shape.lineTo(hw - rr, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + rr);
  shape.lineTo(hw, hh - rr);
  shape.quadraticCurveTo(hw, hh, hw - rr, hh);
  shape.lineTo(-hw + rr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - rr);
  shape.lineTo(-hw, -hh + rr);
  shape.quadraticCurveTo(-hw, -hh, -hw + rr, -hh);

  const g = tracker.geom(
    new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.01, d - bevel * 2),
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 5,
      curveSegments: 16,
    }),
  );
  g.center();
  return g;
}

// Shared atelier metallic/dark materials
function createAtelierMaterials(tracker: AssetTracker) {
  const bronze = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#C7A683',
      roughness: 0.25,
      metalness: 0.92,
      envMapIntensity: 1.0,
    }),
  );
  const horn = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#1E1B18',
      roughness: 0.36,
      metalness: 0.14,
      envMapIntensity: 0.55,
    }),
  );
  const standMetal = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#1E1C19',
      roughness: 0.54,
      metalness: 0.55,
      envMapIntensity: 0.42,
    }),
  );
  const pearl = tracker.mat(
    new THREE.MeshPhysicalMaterial({
      color: '#F5EFE6',
      roughness: 0.18,
      metalness: 0.08,
      clearcoat: 0.8,
      clearcoatRoughness: 0.2,
    }),
  );
  return { bronze, horn, standMetal, pearl };
}

function addAtelierStandPole(
  tracker: AssetTracker,
  parent: THREE.Group,
  topY: number,
  bronze: THREE.Material,
  standMetal: THREE.Material,
): void {
  const poleH = Math.max(0.2, topY);
  const pole = new THREE.Mesh(
    tracker.geom(new THREE.CylinderGeometry(0.028, 0.032, poleH, 20)),
    standMetal,
  );
  pole.position.y = poleH / 2;
  pole.castShadow = true;
  parent.add(pole);

  const baseCollar = new THREE.Mesh(
    tracker.geom(new THREE.CylinderGeometry(0.075, 0.095, 0.06, 24)),
    bronze,
  );
  baseCollar.position.y = 0.03;
  parent.add(baseCollar);
}

function addNeckFinial(
  tracker: AssetTracker,
  parent: THREE.Group,
  neckY: number,
  bronze: THREE.Material,
  standMetal: THREE.Material,
): void {
  const neckCollar = new THREE.Mesh(
    tracker.geom(new THREE.CylinderGeometry(0.088, 0.112, 0.12, 28)),
    standMetal,
  );
  neckCollar.position.y = neckY;
  parent.add(neckCollar);

  const neckCap = new THREE.Mesh(
    tracker.geom(new THREE.CylinderGeometry(0.094, 0.094, 0.028, 28)),
    bronze,
  );
  neckCap.position.y = neckY + 0.065;
  parent.add(neckCap);

  const finial = new THREE.Mesh(tracker.geom(new THREE.SphereGeometry(0.048, 24, 16)), bronze);
  finial.position.y = neckY + 0.115;
  parent.add(finial);
}

function addSleevePair(
  tracker: AssetTracker,
  parent: THREE.Group,
  shoulderY: number,
  shoulderX: number,
  length: number,
  topR: number,
  cuffR: number,
  material: THREE.Material,
  accentMat: THREE.Material,
  options?: { cuffTab?: boolean; buttonCount?: number; drapeAngle?: number },
): void {
  const angle = options?.drapeAngle ?? 0.2;
  [-1, 1].forEach((side) => {
    // Root tucked smoothly inside upper torso shoulder seam so zero protruding sphere joint shows
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * (shoulderX - 0.1), shoulderY - 0.04, 0),
      new THREE.Vector3(side * (shoulderX + 0.04), shoulderY - 0.09, -0.01),
      new THREE.Vector3(side * (shoulderX + length * Math.sin(angle) * 0.62), shoulderY - length * 0.42, -0.02),
      new THREE.Vector3(side * (shoulderX + length * Math.sin(angle) * 0.9), shoulderY - length * 0.76, 0.03),
      new THREE.Vector3(side * (shoulderX + length * Math.sin(angle) * 0.94), shoulderY - length, 0.08),
    ]);
    const tube = tracker.geom(new THREE.TubeGeometry(curve, 28, topR, 20, false));
    const pos = tube.attributes.position as THREE.BufferAttribute;
    const center = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const ringIdx = Math.floor(i / 21);
      const t = ringIdx / 28;
      curve.getPointAt(Math.min(1, t), center);
      const scale = THREE.MathUtils.lerp(1.04, cuffR / topR, t);
      const dx = (pos.getX(i) - center.x) * scale;
      const dy = (pos.getY(i) - center.y) * scale;
      const dz = (pos.getZ(i) - center.z) * scale;
      pos.setXYZ(i, center.x + dx, center.y + dy, center.z + dz);
    }
    tube.computeVertexNormals();
    const sleeveMesh = new THREE.Mesh(tube, material);
    sleeveMesh.castShadow = true;
    sleeveMesh.receiveShadow = true;
    parent.add(sleeveMesh);

    // Cuff band
    const endPt = curve.getPointAt(1);
    const cuff = new THREE.Mesh(
      tracker.geom(new THREE.CylinderGeometry(cuffR * 1.05, cuffR * 1.01, 0.075, 22)),
      material,
    );
    cuff.position.copy(endPt);
    cuff.rotation.x = 0.14;
    parent.add(cuff);

    if (options?.cuffTab) {
      const tab = new THREE.Mesh(tracker.geom(new THREE.BoxGeometry(0.11, 0.032, 0.028)), material);
      tab.position.set(endPt.x, endPt.y + 0.04, endPt.z + cuffR * 0.95);
      parent.add(tab);
      const btn = new THREE.Mesh(tracker.geom(new THREE.CylinderGeometry(0.015, 0.015, 0.014, 14)), accentMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(endPt.x + side * 0.025, endPt.y + 0.04, endPt.z + cuffR * 1.15);
      parent.add(btn);
    }
    if (options?.buttonCount) {
      for (let b = 0; b < options.buttonCount; b++) {
        const btn = new THREE.Mesh(tracker.geom(new THREE.CylinderGeometry(0.013, 0.013, 0.011, 12)), accentMat);
        btn.rotation.z = Math.PI / 2;
        btn.position.set(endPt.x + side * (cuffR * 1.04), endPt.y + 0.02 + b * 0.036, endPt.z + 0.02);
        parent.add(btn);
      }
    }
  });
}

function addNotchedLapels(
  tracker: AssetTracker,
  parent: THREE.Group,
  topY: number,
  bottomY: number,
  spread: number,
  zOffset: number,
  width: number,
  mat: THREE.Material,
  edgeMat: THREE.Material,
): void {
  const drop = topY - bottomY;
  [-1, 1].forEach((side) => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(side * (width * 0.68), -0.03);
    shape.lineTo(side * (width * 1.02), -0.16);
    shape.lineTo(side * (width * 0.56), -0.21);
    shape.lineTo(side * (width * 1.08), -0.35);
    shape.quadraticCurveTo(side * (width * 0.56), -drop * 0.72, side * 0.02, -drop);
    shape.lineTo(0, -drop);
    shape.closePath();

    const geom = tracker.geom(
      new THREE.ExtrudeGeometry(shape, {
        depth: 0.022,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.006,
        bevelSegments: 3,
      }),
    );
    const lapel = new THREE.Mesh(geom, mat);
    lapel.position.set(side * (spread + 0.03), topY, zOffset);
    lapel.rotation.y = side * -0.26;
    lapel.rotation.x = -0.05;
    lapel.castShadow = true;
    parent.add(lapel);

    // Subtle crisp stitched outer lapel edge highlight so lapel reads sharply in dark wool
    const edgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * (spread + 0.03), topY, zOffset + 0.026),
      new THREE.Vector3(side * (spread + width * 0.96), topY - 0.16, zOffset + 0.022),
      new THREE.Vector3(side * (spread + width * 0.55), topY - 0.21, zOffset + 0.022),
      new THREE.Vector3(side * (spread + width * 1.02), topY - 0.35, zOffset + 0.022),
      new THREE.Vector3(side * (spread + 0.05), bottomY + 0.02, zOffset + 0.028),
    ]);
    const edge = new THREE.Mesh(
      tracker.geom(new THREE.TubeGeometry(edgeCurve, 24, 0.0045, 6, false)),
      edgeMat,
    );
    edge.rotation.y = side * -0.26;
    parent.add(edge);
  });

  // Clean sculpted collar roll framing the back & sides of the neckline
  const collarCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-spread - 0.14, topY - 0.02, zOffset - 0.09),
    new THREE.Vector3(-0.18, topY + 0.035, -0.1),
    new THREE.Vector3(0, topY + 0.05, -0.175),
    new THREE.Vector3(0.18, topY + 0.035, -0.1),
    new THREE.Vector3(spread + 0.14, topY - 0.02, zOffset - 0.09),
  ]);
  const collar = new THREE.Mesh(
    tracker.geom(new THREE.TubeGeometry(collarCurve, 28, 0.038, 14, false)),
    mat,
  );
  parent.add(collar);
}

// ---------------------------------------------------------------------------
// 1. Tailored Coat / Overcoat / Trench / Blazer Builders
// ---------------------------------------------------------------------------

function buildCoatOrTrench(
  tracker: AssetTracker,
  input: Product3DBuildInput,
  variant: 'cashmere' | 'wool' | 'trench' | 'blazer',
): Product3DBuildResult {
  const group = new THREE.Group();
  const { bronze, standMetal } = createAtelierMaterials(tracker);
  const bump = createFabricBump(tracker, variant === 'blazer' ? 'linen' : 'twill', 8, 10);

  const fabricColor = toPbrAlbedo(input.colorHex || '#2C2B29', variant === 'cashmere' ? 0.72 : 0.78);
  const mainMat = tracker.mat(
    new THREE.MeshPhysicalMaterial({
      color: fabricColor,
      roughness: variant === 'cashmere' ? 0.94 : variant === 'blazer' ? 0.9 : 0.88,
      metalness: 0.0,
      sheen: variant === 'cashmere' ? 0.28 : 0.18,
      sheenRoughness: 0.85,
      sheenColor: fabricColor.clone().offsetHSL(0, 0, 0.12),
      bumpMap: bump,
      bumpScale: variant === 'blazer' ? 0.02 : 0.018,
      envMapIntensity: 0.16,
    }),
  );

  // Slightly lighter contrasting lapel edge & tailored seam piping
  const seamMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: fabricColor.clone().offsetHSL(0, 0, 0.1),
      roughness: 0.86,
      metalness: 0.02,
      envMapIntensity: 0.18,
    }),
  );

  // Rich smoked horn button material so buttons stand out crisply on dark charcoal/espresso wool
  const coatHorn = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#463A2E',
      roughness: 0.3,
      metalness: 0.22,
      envMapIntensity: 0.75,
    }),
  );

  const innerMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: variant === 'cashmere' ? toPbrAlbedo('#CFC5B4', 0.78) : '#141312',
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.08,
    }),
  );

  const isShort = variant === 'blazer';
  const hemY = isShort ? 1.04 : 0.52;
  const shoulderY = isShort ? 2.18 : 2.28;

  addAtelierStandPole(tracker, group, shoulderY - 0.18, bronze, standMetal);
  addNeckFinial(tracker, group, shoulderY + 0.18, bronze, standMetal);

  // Smooth sculpted Milanese body shell with strong clean shoulders
  const rings = isShort
    ? [
        { y: hemY, rx: 0.42, rz: 0.25, flare: 0.012 },
        { y: 1.24, rx: 0.39, rz: 0.24 },
        { y: 1.52, rx: 0.35, rz: 0.22, pinch: 0.014 },
        { y: 1.88, rx: 0.43, rz: 0.26 },
        { y: 2.1, rx: 0.49, rz: 0.25 },
        { y: shoulderY - 0.04, rx: 0.44, rz: 0.21 },
        { y: shoulderY, rx: 0.2, rz: 0.15 },
      ]
    : [
        { y: hemY, rx: 0.55, rz: 0.33, flare: variant === 'trench' ? 0.026 : 0.014 },
        { y: 0.9, rx: 0.49, rz: 0.3, flare: variant === 'trench' ? 0.018 : 0.01 },
        { y: 1.26, rx: 0.41, rz: 0.26 },
        { y: 1.54, rx: variant === 'trench' ? 0.34 : 0.37, rz: variant === 'trench' ? 0.21 : 0.23, pinch: 0.016 },
        { y: 1.9, rx: 0.44, rz: 0.26 },
        { y: 2.16, rx: 0.51, rz: 0.25 },
        { y: shoulderY - 0.04, rx: 0.46, rz: 0.21 },
        { y: shoulderY, rx: 0.2, rz: 0.15 },
      ];

  const body = new THREE.Mesh(sculptTorsoGeometry(tracker, rings), mainMat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Subtle cream knit V-opening recessed neatly between the proud notched lapels
  const innerChestShape = new THREE.Shape();
  innerChestShape.moveTo(-0.095, 0);
  innerChestShape.lineTo(0.095, 0);
  innerChestShape.lineTo(0.01, -0.52);
  innerChestShape.lineTo(-0.01, -0.52);
  innerChestShape.closePath();
  const innerV = new THREE.Mesh(
    tracker.geom(
      new THREE.ExtrudeGeometry(innerChestShape, {
        depth: 0.012,
        bevelEnabled: false,
      }),
    ),
    innerMat,
  );
  innerV.position.set(0, shoulderY - 0.01, 0.264);
  innerV.rotation.x = -0.04;
  group.add(innerV);

  if (variant === 'cashmere') {
    const turtle = new THREE.Mesh(
      tracker.geom(new THREE.CylinderGeometry(0.105, 0.118, 0.11, 28)),
      innerMat,
    );
    turtle.position.set(0, shoulderY + 0.04, 0.01);
    group.add(turtle);
  }

  // Proud sculpted notched lapels clearly visible on the front chest (zOffset = 0.268 > chest rz 0.26!)
  const lapelDrop = isShort ? shoulderY - 0.62 : shoulderY - 0.58;
  addNotchedLapels(
    tracker,
    group,
    shoulderY - 0.02,
    lapelDrop,
    0.032,
    0.264,
    variant === 'trench' ? 0.17 : 0.155,
    mainMat,
    seamMat,
  );

  // Crisp center front overlap placket seam
  const placket = new THREE.Mesh(
    tracker.geom(new THREE.BoxGeometry(0.014, shoulderY - hemY - 0.56, 0.016)),
    seamMat,
  );
  placket.position.set(0, (hemY + lapelDrop) / 2, 0.285);
  group.add(placket);

  // Smooth tailored sleeves tucked inside shoulder caps
  addSleevePair(
    tracker,
    group,
    shoulderY - 0.12,
    0.45,
    isShort ? 0.92 : 1.04,
    0.128,
    0.092,
    mainMat,
    coatHorn,
    {
      cuffTab: variant === 'trench',
      buttonCount: variant === 'blazer' || variant === 'cashmere' ? 3 : 0,
      drapeAngle: 0.2,
    },
  );

  // Double-breasted horn buttons + tailored hip flap pockets for Cashmere coat
  if (variant === 'cashmere') {
    const btnGeom = tracker.geom(new THREE.CylinderGeometry(0.03, 0.03, 0.018, 22));
    btnGeom.rotateX(Math.PI / 2);
    const rimGeom = tracker.geom(new THREE.TorusGeometry(0.03, 0.004, 8, 22));
    [-0.105, 0.105].forEach((bx) => {
      [1.64, 1.44, 1.24].forEach((by) => {
        const z = by === 1.64 ? 0.268 : by === 1.44 ? 0.262 : 0.278;
        const btn = new THREE.Mesh(btnGeom, coatHorn);
        btn.position.set(bx, by, z);
        group.add(btn);
        const btnRim = new THREE.Mesh(rimGeom, bronze);
        btnRim.position.set(bx, by, z + 0.009);
        group.add(btnRim);
      });
    });
    // Sculpted tailored hip flap pockets
    [-0.25, 0.25].forEach((px) => {
      const flap = new THREE.Mesh(tracker.geom(new THREE.BoxGeometry(0.19, 0.052, 0.024)), mainMat);
      flap.position.set(px, 1.18, 0.238);
      flap.rotation.y = px > 0 ? 0.34 : -0.34;
      group.add(flap);
      const flapTrim = new THREE.Mesh(tracker.geom(new THREE.BoxGeometry(0.192, 0.009, 0.026)), seamMat);
      flapTrim.position.set(px, 1.158, 0.24);
      flapTrim.rotation.y = px > 0 ? 0.34 : -0.34;
      group.add(flapTrim);
    });
  } else if (variant === 'blazer') {
    const btnGeom = tracker.geom(new THREE.CylinderGeometry(0.025, 0.025, 0.016, 20));
    btnGeom.rotateX(Math.PI / 2);
    [1.46, 1.32].forEach((by) => {
      const btn = new THREE.Mesh(btnGeom, coatHorn);
      btn.position.set(0.03, by, 0.268);
      group.add(btn);
    });
    // Patch pockets
    [-0.22, 0.22].forEach((px) => {
      const pocket = new THREE.Mesh(makeRoundedBox(tracker, 0.2, 0.24, 0.028, 0.02, 0.008), mainMat);
      pocket.position.set(px, 1.22, 0.238);
      pocket.rotation.y = px > 0 ? 0.24 : -0.24;
      group.add(pocket);
    });
    // Chest welt pocket
    const welt = new THREE.Mesh(tracker.geom(new THREE.BoxGeometry(0.14, 0.032, 0.026)), seamMat);
    welt.position.set(0.21, 1.78, 0.252);
    welt.rotation.y = 0.26;
    welt.rotation.z = -0.05;
    group.add(welt);
  } else if (variant === 'trench') {
    // Sculpted waist belt + brushed brass buckle + hanging tie tail
    const beltRing = new THREE.Mesh(
      tracker.geom(new THREE.TorusGeometry(0.32, 0.042, 10, 48)),
      mainMat,
    );
    beltRing.rotation.x = Math.PI / 2;
    beltRing.scale.set(1.12, 0.78, 1);
    beltRing.position.y = 1.52;
    group.add(beltRing);

    const buckle = new THREE.Mesh(tracker.geom(new THREE.BoxGeometry(0.11, 0.11, 0.036)), bronze);
    buckle.position.set(0, 1.52, 0.28);
    group.add(buckle);

    const tail = new THREE.Mesh(tracker.geom(new THREE.BoxGeometry(0.085, 0.44, 0.026)), mainMat);
    tail.position.set(0.09, 1.29, 0.292);
    tail.rotation.z = -0.14;
    group.add(tail);

    // Shoulder storm flap
    const cape = new THREE.Mesh(
      sculptTorsoGeometry(tracker, [
        { y: 1.76, rx: 0.47, rz: 0.3 },
        { y: 1.98, rx: 0.48, rz: 0.3 },
        { y: 2.18, rx: 0.45, rz: 0.27 },
      ]),
      mainMat,
    );
    cape.position.y = 0.01;
    group.add(cape);

    // Storm collar buckle tab
    const collarTab = new THREE.Mesh(tracker.geom(new THREE.BoxGeometry(0.18, 0.045, 0.03)), mainMat);
    collarTab.position.set(0, shoulderY + 0.02, 0.21);
    group.add(collarTab);
  } else {
    // Wool overcoat welt pockets & concealed buttons
    [-0.24, 0.24].forEach((px) => {
      const flap = new THREE.Mesh(tracker.geom(new THREE.BoxGeometry(0.18, 0.038, 0.028)), seamMat);
      flap.position.set(px, 1.28, 0.256);
      flap.rotation.y = px > 0 ? 0.28 : -0.28;
      flap.rotation.z = px > 0 ? 0.22 : -0.22;
      group.add(flap);
    });
  }

  return {
    group,
    targetY: isShort ? 1.48 : 1.32,
    distance: isShort ? 4.65 : 5.6,
    plinthRadius: 0.9,
    objectLabel: '3D Garment Sculpture',
  };
}

// ---------------------------------------------------------------------------
// 2. Silk Shirt & Merino Polo Builders
// ---------------------------------------------------------------------------

function buildTop(
  tracker: AssetTracker,
  input: Product3DBuildInput,
  variant: 'silk-shirt' | 'merino-polo',
): Product3DBuildResult {
  const group = new THREE.Group();
  const { bronze, horn, pearl, standMetal } = createAtelierMaterials(tracker);
  const bump = createFabricBump(tracker, variant === 'merino-polo' ? 'rib' : 'linen', 8, 6);
  const color = new THREE.Color(input.colorHex || '#F3EFE6');

  const mat = tracker.mat(
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: variant === 'silk-shirt' ? 0.36 : 0.88,
      metalness: variant === 'silk-shirt' ? 0.06 : 0.02,
      sheen: variant === 'silk-shirt' ? 0.9 : 0.35,
      sheenRoughness: variant === 'silk-shirt' ? 0.35 : 0.8,
      sheenColor: color.clone().offsetHSL(0, 0, 0.12),
      clearcoat: variant === 'silk-shirt' ? 0.18 : 0,
      bumpMap: bump,
      bumpScale: variant === 'merino-polo' ? 0.02 : 0.005,
      envMapIntensity: variant === 'silk-shirt' ? 0.65 : 0.25,
    }),
  );

  addAtelierStandPole(tracker, group, 2.0, bronze, standMetal);
  addNeckFinial(tracker, group, 2.34, bronze, standMetal);

  const rings = [
    { y: 1.06, rx: variant === 'merino-polo' ? 0.34 : 0.42, rz: 0.23, flare: variant === 'silk-shirt' ? 0.015 : 0 },
    { y: 1.24, rx: 0.37, rz: 0.24 },
    { y: 1.54, rx: 0.38, rz: 0.24 },
    { y: 1.88, rx: 0.42, rz: 0.25 },
    { y: 2.12, rx: 0.44, rz: 0.24 },
    { y: 2.19, rx: 0.2, rz: 0.16 },
  ];
  const body = new THREE.Mesh(sculptTorsoGeometry(tracker, rings), mat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Folded collar ring
  const collar = new THREE.Mesh(
    tracker.geom(new THREE.TorusGeometry(0.185, 0.044, 14, 42)),
    mat,
  );
  collar.rotation.x = Math.PI / 2 - 0.12;
  collar.scale.set(1.06, 0.84, 1);
  collar.position.set(0, 2.21, 0.01);
  group.add(collar);

  // Front placket + buttons
  const placketLen = variant === 'merino-polo' ? 0.38 : 0.96;
  const placket = new THREE.Mesh(
    tracker.geom(new THREE.BoxGeometry(0.068, placketLen, 0.025)),
    mat,
  );
  placket.position.set(0, 2.14 - placketLen / 2, 0.242);
  group.add(placket);

  const btnMat = variant === 'silk-shirt' ? pearl : horn;
  const btnCount = variant === 'merino-polo' ? 3 : 6;
  for (let i = 0; i < btnCount; i++) {
    const btn = new THREE.Mesh(
      tracker.geom(new THREE.CylinderGeometry(0.017, 0.017, 0.012, 16)),
      btnMat,
    );
    btn.rotation.x = Math.PI / 2;
    btn.position.set(0, 2.02 - i * 0.12, 0.26);
    group.add(btn);
  }

  // Sleeves
  addSleevePair(
    tracker,
    group,
    2.04,
    0.43,
    variant === 'merino-polo' ? 0.44 : 0.92,
    variant === 'silk-shirt' ? 0.128 : 0.115,
    variant === 'silk-shirt' ? 0.088 : 0.095,
    mat,
    btnMat,
    { buttonCount: variant === 'silk-shirt' ? 1 : 0, drapeAngle: 0.3 },
  );

  // Knit ribbed hem band on polo
  if (variant === 'merino-polo') {
    const ribHem = new THREE.Mesh(
      tracker.geom(new THREE.TorusGeometry(0.32, 0.036, 12, 40)),
      mat,
    );
    ribHem.rotation.x = Math.PI / 2;
    ribHem.scale.set(1.06, 0.72, 1);
    ribHem.position.y = 1.07;
    group.add(ribHem);
  }

  return {
    group,
    targetY: 1.56,
    distance: 4.15,
    plinthRadius: 0.88,
    objectLabel: '3D Garment Sculpture',
  };
}

// ---------------------------------------------------------------------------
// 3. Bias-Cut Satin Gown Builder
// ---------------------------------------------------------------------------

function buildGown(tracker: AssetTracker, input: Product3DBuildInput): Product3DBuildResult {
  const group = new THREE.Group();
  const { bronze, standMetal } = createAtelierMaterials(tracker);
  const color = new THREE.Color(input.colorHex || '#CBB9A0');

  const satinMat = tracker.mat(
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.28,
      metalness: 0.1,
      sheen: 1.0,
      sheenRoughness: 0.3,
      sheenColor: color.clone().offsetHSL(0, 0, 0.16),
      clearcoat: 0.25,
      clearcoatRoughness: 0.32,
      envMapIntensity: 0.75,
    }),
  );

  addAtelierStandPole(tracker, group, 1.9, bronze, standMetal);
  addNeckFinial(tracker, group, 2.34, bronze, standMetal);

  const rings = [
    { y: 0.18, rx: 0.62, rz: 0.44, flare: 0.042 },
    { y: 0.56, rx: 0.5, rz: 0.36, flare: 0.028 },
    { y: 1.04, rx: 0.4, rz: 0.28, flare: 0.015 },
    { y: 1.38, rx: 0.38, rz: 0.26 },
    { y: 1.66, rx: 0.31, rz: 0.21, pinch: 0.014 },
    { y: 1.96, rx: 0.35, rz: 0.23 },
    { y: 2.08, rx: 0.32, rz: 0.21 },
  ];
  const skirt = new THREE.Mesh(sculptTorsoGeometry(tracker, rings, 56), satinMat);
  skirt.castShadow = true;
  skirt.receiveShadow = true;
  group.add(skirt);

  // Soft draped cowl neckline crescent
  const cowlCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.24, 2.09, 0.14),
    new THREE.Vector3(-0.1, 1.95, 0.23),
    new THREE.Vector3(0, 1.92, 0.245),
    new THREE.Vector3(0.1, 1.95, 0.23),
    new THREE.Vector3(0.24, 2.09, 0.14),
  ]);
  const cowl = new THREE.Mesh(
    tracker.geom(new THREE.TubeGeometry(cowlCurve, 24, 0.04, 14, false)),
    satinMat,
  );
  group.add(cowl);

  // Delicate shoulder straps
  [-1, 1].forEach((side) => {
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.22, 2.07, 0.15),
      new THREE.Vector3(side * 0.22, 2.26, 0.0),
      new THREE.Vector3(side * 0.2, 2.04, -0.17),
    ]);
    const strap = new THREE.Mesh(
      tracker.geom(new THREE.TubeGeometry(strapCurve, 18, 0.011, 8, false)),
      satinMat,
    );
    group.add(strap);
  });

  return {
    group,
    targetY: 1.24,
    distance: 5.05,
    plinthRadius: 0.96,
    objectLabel: '3D Gown Sculpture',
  };
}

// ---------------------------------------------------------------------------
// 4. Wide-Leg Pleated Trousers Builder
// ---------------------------------------------------------------------------

function buildTrousers(tracker: AssetTracker, input: Product3DBuildInput): Product3DBuildResult {
  const group = new THREE.Group();
  const { bronze, horn } = createAtelierMaterials(tracker);
  const bump = createFabricBump(tracker, 'twill', 6, 8);
  const color = new THREE.Color(input.colorHex || '#8E8276');

  const woolMat = tracker.mat(
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.88,
      metalness: 0.02,
      sheen: 0.35,
      bumpMap: bump,
      bumpScale: 0.012,
      envMapIntensity: 0.25,
    }),
  );

  // High-waisted pelvic block
  const pelvis = new THREE.Mesh(
    sculptTorsoGeometry(tracker, [
      { y: 1.56, rx: 0.42, rz: 0.24 },
      { y: 1.84, rx: 0.4, rz: 0.23 },
      { y: 2.04, rx: 0.35, rz: 0.21 },
    ]),
    woolMat,
  );
  pelvis.castShadow = true;
  group.add(pelvis);

  // Extended waistband + horn button
  const waist = new THREE.Mesh(
    tracker.geom(new THREE.TorusGeometry(0.32, 0.048, 12, 42)),
    woolMat,
  );
  waist.rotation.x = Math.PI / 2;
  waist.scale.set(1.12, 0.72, 1);
  waist.position.y = 2.05;
  group.add(waist);

  const btn = new THREE.Mesh(tracker.geom(new THREE.CylinderGeometry(0.022, 0.022, 0.018, 16)), horn);
  btn.rotation.x = Math.PI / 2;
  btn.position.set(0.03, 2.05, 0.25);
  group.add(btn);

  // Minimal bronze hanger loops above waistband
  [-0.22, 0.22].forEach((x) => {
    const clip = new THREE.Mesh(tracker.geom(new THREE.BoxGeometry(0.035, 0.14, 0.055)), bronze);
    clip.position.set(x, 2.13, 0);
    group.add(clip);
  });

  // Wide-leg twin sculpted trouser columns with crisp pleats
  [-1, 1].forEach((side) => {
    const leg = new THREE.Mesh(
      sculptTorsoGeometry(tracker, [
        { y: 0.12, rx: 0.215, rz: 0.205, flare: 0.012 },
        { y: 0.78, rx: 0.225, rz: 0.21, flare: 0.014 },
        { y: 1.48, rx: 0.23, rz: 0.215, flare: 0.012 },
        { y: 1.66, rx: 0.21, rz: 0.21 },
      ]),
      woolMat,
    );
    leg.position.set(side * 0.215, 0, 0);
    leg.castShadow = true;
    leg.receiveShadow = true;
    group.add(leg);

    // Subtle crisp forward pleat creases
    [-0.04, 0.05].forEach((px) => {
      const crease = new THREE.Mesh(
        tracker.geom(new THREE.BoxGeometry(0.016, 1.54, 0.022)),
        woolMat,
      );
      crease.position.set(side * 0.215 + px, 1.12, 0.21);
      group.add(crease);
    });
  });

  return {
    group,
    targetY: 1.12,
    distance: 4.55,
    plinthRadius: 0.86,
    objectLabel: '3D Trouser Sculpture',
  };
}

// ---------------------------------------------------------------------------
// 5. Classic Wool Felt Fedora Hat Builder
// ---------------------------------------------------------------------------

function buildFedoraHat(tracker: AssetTracker, input: Product3DBuildInput): Product3DBuildResult {
  const group = new THREE.Group();
  const bump = createFabricBump(tracker, 'felt', 6, 6);
  const feltColor = toPbrAlbedo(input.colorHex || '#E5DFD2', 0.62);

  const feltMat = tracker.mat(
    new THREE.MeshPhysicalMaterial({
      color: feltColor,
      roughness: 0.98,
      metalness: 0.0,
      sheen: 0.28,
      sheenRoughness: 0.92,
      bumpMap: bump,
      bumpScale: 0.018,
      side: THREE.DoubleSide,
      envMapIntensity: 0.12,
    }),
  );

  const ribbonMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#171615',
      roughness: 0.65,
      metalness: 0.05,
      envMapIntensity: 0.25,
    }),
  );

  // Smooth hand-blocked fedora profile
  const pts = [
    new THREE.Vector2(1.06, 0.08),
    new THREE.Vector2(0.92, 0.045),
    new THREE.Vector2(0.7, 0.03),
    new THREE.Vector2(0.56, 0.065),
    new THREE.Vector2(0.515, 0.28),
    new THREE.Vector2(0.45, 0.56),
    new THREE.Vector2(0.32, 0.66),
    new THREE.Vector2(0.1, 0.56),
    new THREE.Vector2(0.0, 0.54),
  ];

  const hatGeom = tracker.geom(new THREE.LatheGeometry(pts, 80));
  const pos = hatGeom.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const r = Math.hypot(x, z);
    z *= 1.12;
    x *= 0.96;
    if (r > 0.56) {
      const brimFactor = (r - 0.56) / 0.5;
      y -= Math.cos(Math.atan2(x, z)) * 0.1 * brimFactor;
      y += Math.pow(brimFactor, 2) * 0.065;
    }
    if (y > 0.26 && z > 0.04) {
      const crownPinch = Math.exp(-Math.pow((z - 0.34) * 4.2, 2)) * ((y - 0.26) / 0.42);
      x *= 1 - 0.28 * crownPinch;
    }
    pos.setXYZ(i, x, y, z);
  }
  hatGeom.computeVertexNormals();

  const hat = new THREE.Mesh(hatGeom, feltMat);
  hat.position.y = 0.08;
  hat.castShadow = true;
  hat.receiveShadow = true;
  group.add(hat);

  // Clean offset matte obsidian grosgrain ribbon band (zero z-fighting)
  const bandGeom = tracker.geom(new THREE.CylinderGeometry(0.525, 0.565, 0.115, 72, 1, true));
  const band = new THREE.Mesh(bandGeom, ribbonMat);
  band.scale.set(0.985, 1, 1.145);
  band.position.y = 0.21;
  group.add(band);

  // Architectural folded grosgrain side bow accent
  const bow = new THREE.Mesh(makeRoundedBox(tracker, 0.048, 0.125, 0.21, 0.015, 0.008), ribbonMat);
  bow.position.set(-0.52, 0.21, 0.08);
  bow.rotation.y = 0.16;
  group.add(bow);

  const bowKnot = new THREE.Mesh(tracker.geom(new THREE.BoxGeometry(0.06, 0.122, 0.052)), ribbonMat);
  bowKnot.position.set(-0.53, 0.21, 0.08);
  group.add(bowKnot);

  group.rotation.x = 0.1;
  group.position.y = 0.06;

  return {
    group,
    targetY: 0.36,
    distance: 3.85,
    plinthRadius: 1.25,
    objectLabel: '3D Sculpted Fedora',
  };
}

// ---------------------------------------------------------------------------
// 6. Architectural Mini Clasp Wallet Builder
// ---------------------------------------------------------------------------

function buildMiniWallet(tracker: AssetTracker, input: Product3DBuildInput): Product3DBuildResult {
  const group = new THREE.Group();
  const { bronze } = createAtelierMaterials(tracker);
  const pebble = createFabricBump(tracker, 'pebble', 3, 3);
  const leatherColor = toPbrAlbedo(input.colorHex || '#EDE8DC', 0.72);

  const leatherMat = tracker.mat(
    new THREE.MeshPhysicalMaterial({
      color: leatherColor,
      roughness: 0.62,
      metalness: 0.02,
      clearcoat: 0.08,
      bumpMap: pebble,
      bumpScale: 0.02,
      envMapIntensity: 0.25,
    }),
  );
  const espressoEdgeMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#2B211A',
      roughness: 0.42,
      metalness: 0.06,
      envMapIntensity: 0.3,
    }),
  );

  // Tilted brushed bronze presentation cradle
  const cradle = new THREE.Mesh(tracker.geom(new THREE.BoxGeometry(0.84, 0.05, 0.34)), bronze);
  cradle.position.set(0, 0.025, -0.02);
  group.add(cradle);

  const walletPivot = new THREE.Group();
  walletPivot.position.set(0, 0.62, 0.02);
  walletPivot.rotation.x = -0.2;
  group.add(walletPivot);

  const backPanel = new THREE.Mesh(makeRoundedBox(tracker, 1.04, 0.92, 0.16, 0.08, 0.03), leatherMat);
  backPanel.castShadow = true;
  backPanel.receiveShadow = true;
  walletPivot.add(backPanel);

  const edgeTrim = new THREE.Mesh(makeRoundedBox(tracker, 1.055, 0.935, 0.052, 0.08, 0.01), espressoEdgeMat);
  edgeTrim.position.z = -0.01;
  walletPivot.add(edgeTrim);

  const middleFold = new THREE.Mesh(makeRoundedBox(tracker, 1.03, 0.91, 0.11, 0.075, 0.025), leatherMat);
  middleFold.position.z = 0.11;
  walletPivot.add(middleFold);

  const flap = new THREE.Mesh(makeRoundedBox(tracker, 0.56, 0.925, 0.085, 0.06, 0.02), leatherMat);
  flap.position.set(-0.24, 0, 0.185);
  flap.castShadow = true;
  walletPivot.add(flap);

  const flapEdge = new THREE.Mesh(tracker.geom(new THREE.BoxGeometry(0.022, 0.91, 0.062)), espressoEdgeMat);
  flapEdge.position.set(0.04, 0, 0.185);
  walletPivot.add(flapEdge);

  const claspBase = new THREE.Mesh(
    tracker.geom(new THREE.CylinderGeometry(0.16, 0.165, 0.045, 48)),
    bronze,
  );
  claspBase.rotation.x = Math.PI / 2;
  claspBase.position.set(0.04, 0, 0.24);
  walletPivot.add(claspBase);

  const claspRing = new THREE.Mesh(
    tracker.geom(new THREE.TorusGeometry(0.115, 0.009, 12, 48)),
    espressoEdgeMat,
  );
  claspRing.position.set(0.04, 0, 0.264);
  walletPivot.add(claspRing);

  return {
    group,
    targetY: 0.58,
    distance: 3.4,
    plinthRadius: 0.98,
    objectLabel: '3D Leather Wallet',
  };
}

// ---------------------------------------------------------------------------
// 7. Quilted Lambskin Belt Bag Builder (with visible 3D chevron stitching!)
// ---------------------------------------------------------------------------

function buildBeltBag(tracker: AssetTracker, input: Product3DBuildInput): Product3DBuildResult {
  const group = new THREE.Group();
  const { bronze } = createAtelierMaterials(tracker);
  const chevron = createFabricBump(tracker, 'chevron', 2.4, 1.4);
  const leatherColor = toPbrAlbedo(input.colorHex || '#DFD2BC', 0.72);
  const stitchColor = leatherColor.clone().multiplyScalar(0.68);

  const bagMat = tracker.mat(
    new THREE.MeshPhysicalMaterial({
      color: leatherColor,
      roughness: 0.58,
      metalness: 0.02,
      clearcoat: 0.08,
      bumpMap: chevron,
      bumpScale: 0.045,
      envMapIntensity: 0.26,
    }),
  );

  const stitchMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: stitchColor,
      roughness: 0.85,
      metalness: 0.02,
      envMapIntensity: 0.12,
    }),
  );

  const strapMat = tracker.mat(
    new THREE.MeshPhysicalMaterial({
      color: leatherColor,
      roughness: 0.66,
      metalness: 0.02,
      envMapIntensity: 0.2,
    }),
  );

  // Subtle bronze riser stand under pouch
  const stand = new THREE.Mesh(tracker.geom(new THREE.CylinderGeometry(0.055, 0.12, 0.3, 24)), bronze);
  stand.position.set(0, 0.15, 0.08);
  group.add(stand);

  // Main quilted lambskin pouch body
  const pouch = new THREE.Mesh(makeRoundedBox(tracker, 1.24, 0.78, 0.44, 0.19, 0.1), bagMat);
  pouch.position.set(0, 0.64, 0.12);
  pouch.castShadow = true;
  pouch.receiveShadow = true;
  group.add(pouch);

  // Actual 3D straight V-shaped chevron quilting stitch seams spanning edge-to-edge across the front panel
  const chevronPts = [-0.52, -0.26, 0.0, 0.26, 0.52];
  [-0.2, -0.02, 0.16].forEach((offsetY) => {
    const ys = [0.08, -0.08, 0.08, -0.08, 0.08];
    for (let s = 0; s < chevronPts.length - 1; s++) {
      const a = new THREE.Vector3(chevronPts[s], 0.64 + offsetY + ys[s], 0.342);
      const b = new THREE.Vector3(chevronPts[s + 1], 0.64 + offsetY + ys[s + 1], 0.342);
      const dir = new THREE.Vector3().subVectors(b, a);
      const len = dir.length();
      const seg = new THREE.Mesh(
        tracker.geom(new THREE.CylinderGeometry(0.0065, 0.0065, len, 8)),
        stitchMat,
      );
      seg.position.copy(a).add(b).multiplyScalar(0.5);
      seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      group.add(seg);
    }
  });

  // Top dark recessed zipper welt + proud brushed brass zipper teeth bar + front-edge pull tab
  const zipWelt = new THREE.Mesh(tracker.geom(new THREE.BoxGeometry(0.98, 0.056, 0.095)), stitchMat);
  zipWelt.position.set(0, 1.036, 0.12);
  group.add(zipWelt);

  const zipTrack = new THREE.Mesh(tracker.geom(new THREE.BoxGeometry(0.94, 0.038, 0.056)), bronze);
  zipTrack.position.set(0, 1.062, 0.125);
  group.add(zipTrack);

  const zipSlider = new THREE.Mesh(tracker.geom(new THREE.BoxGeometry(0.068, 0.044, 0.068)), bronze);
  zipSlider.position.set(0.32, 1.068, 0.16);
  group.add(zipSlider);

  const zipPull = new THREE.Mesh(tracker.geom(new THREE.BoxGeometry(0.052, 0.145, 0.028)), bronze);
  zipPull.position.set(0.32, 1.005, 0.25);
  zipPull.rotation.x = -0.78;
  group.add(zipPull);

  // Rear-corner anchor tabs & brushed brass D-rings (swept backward cleanly so no ear sticks out)
  [-1, 1].forEach((side) => {
    const anchor = new THREE.Mesh(makeRoundedBox(tracker, 0.12, 0.22, 0.14, 0.04, 0.015), strapMat);
    anchor.position.set(side * 0.56, 0.66, -0.09);
    anchor.rotation.y = side * -0.72;
    group.add(anchor);

    const dRing = new THREE.Mesh(tracker.geom(new THREE.TorusGeometry(0.088, 0.018, 12, 28)), bronze);
    dRing.position.set(side * 0.58, 0.66, -0.17);
    dRing.rotation.y = side * -0.35;
    group.add(dRing);
  });

  // Sculpted wrap-around curved waist strap sweeping rearward directly from the rear corners
  const strapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.58, 0.66, -0.18),
    new THREE.Vector3(-0.68, 0.64, -0.52),
    new THREE.Vector3(-0.46, 0.62, -0.84),
    new THREE.Vector3(0.0, 0.62, -0.94),
    new THREE.Vector3(0.46, 0.62, -0.84),
    new THREE.Vector3(0.68, 0.64, -0.52),
    new THREE.Vector3(0.58, 0.66, -0.18),
  ]);
  const strapGeom = tracker.geom(new THREE.TubeGeometry(strapCurve, 56, 0.056, 12, false));
  const sPos = strapGeom.attributes.position as THREE.BufferAttribute;
  const pt = new THREE.Vector3();
  for (let i = 0; i < sPos.count; i++) {
    const t = Math.min(1, Math.floor(i / 13) / 56);
    strapCurve.getPointAt(t, pt);
    sPos.setY(i, pt.y + (sPos.getY(i) - pt.y) * 1.9);
    sPos.setX(i, pt.x + (sPos.getX(i) - pt.x) * 0.45);
    sPos.setZ(i, pt.z + (sPos.getZ(i) - pt.z) * 0.45);
  }
  strapGeom.computeVertexNormals();
  const strapMesh = new THREE.Mesh(strapGeom, strapMat);
  strapMesh.castShadow = true;
  group.add(strapMesh);

  // Rear brushed brass strap buckle
  const buckle = new THREE.Mesh(tracker.geom(new THREE.BoxGeometry(0.18, 0.25, 0.06)), bronze);
  buckle.position.set(0, 0.62, -0.94);
  group.add(buckle);

  return {
    group,
    targetY: 0.6,
    distance: 4.1,
    plinthRadius: 1.24,
    objectLabel: '3D Leather Belt Bag',
  };
}

// ---------------------------------------------------------------------------
// 8. Ivory Calfskin Tassel Loafers (Pair) Builder — Properly Lofted Shoe Last!
// ---------------------------------------------------------------------------

// Shared analytic loafer profile so sole, upper, collar, apron seam & tassels fit with zero gaps!
interface LoaferSlice {
  z: number;
  w: number;
  h: number;
  yBase: number;
  collarDip: number;
}

const LOAFER_SLICES: LoaferSlice[] = [
  { z: -0.78, w: 0.02, h: 0.30, yBase: 0.09, collarDip: 0.0 },
  { z: -0.72, w: 0.16, h: 0.32, yBase: 0.085, collarDip: 0.0 },
  { z: -0.56, w: 0.215, h: 0.31, yBase: 0.085, collarDip: 0.04 },
  { z: -0.34, w: 0.205, h: 0.28, yBase: 0.085, collarDip: 0.08 },
  { z: -0.10, w: 0.195, h: 0.31, yBase: 0.08, collarDip: 0.05 },
  { z: 0.12, w: 0.225, h: 0.34, yBase: 0.08, collarDip: 0.0 },
  { z: 0.34, w: 0.265, h: 0.285, yBase: 0.08, collarDip: 0.0 },
  { z: 0.58, w: 0.248, h: 0.225, yBase: 0.08, collarDip: 0.0 },
  { z: 0.78, w: 0.185, h: 0.16, yBase: 0.085, collarDip: 0.0 },
  { z: 0.90, w: 0.095, h: 0.095, yBase: 0.09, collarDip: 0.0 },
  { z: 0.94, w: 0.01, h: 0.03, yBase: 0.095, collarDip: 0.0 },
];

function sampleLoaferSlice(z: number): LoaferSlice {
  if (z <= LOAFER_SLICES[0].z) return LOAFER_SLICES[0];
  const last = LOAFER_SLICES[LOAFER_SLICES.length - 1];
  if (z >= last.z) return last;
  for (let i = 0; i < LOAFER_SLICES.length - 1; i++) {
    const a = LOAFER_SLICES[i];
    const b = LOAFER_SLICES[i + 1];
    if (z >= a.z && z <= b.z) {
      const t = (z - a.z) / (b.z - a.z);
      return {
        z,
        w: THREE.MathUtils.lerp(a.w, b.w, t),
        h: THREE.MathUtils.lerp(a.h, b.h, t),
        yBase: THREE.MathUtils.lerp(a.yBase, b.yBase, t),
        collarDip: THREE.MathUtils.lerp(a.collarDip, b.collarDip, t),
      };
    }
  }
  return last;
}

function createLoaferUpperGeometry(tracker: AssetTracker): THREE.BufferGeometry {
  const zSteps = 32;
  const radialSegs = 28;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= zSteps; i++) {
    const v = i / zSteps;
    const z = THREE.MathUtils.lerp(-0.78, 0.94, v);
    const s = sampleLoaferSlice(z);
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI; // 0 = right sole edge, PI/2 = top center, PI = left sole edge
      const x = Math.cos(theta) * s.w;
      const dome = Math.sin(theta);
      // Squared soft-moc apron across vamp front; dipped recessed opening along rear collar
      const power = z > 0.14 ? 0.72 : 0.85;
      const centerDip = Math.pow(dome, 2.2) * s.collarDip;
      const y = s.yBase + Math.max(0.02, Math.pow(dome, power) * s.h - centerDip);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let i = 0; i < zSteps; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * (radialSegs + 1) + j;
      const b = a + radialSegs + 1;
      const c = b + 1;
      const d = a + 1;
      // Outward-facing winding matching +X right, +Y up, +Z toe forward
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geom = tracker.geom(new THREE.BufferGeometry());
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function buildSingleLoafer(
  tracker: AssetTracker,
  leatherMat: THREE.Material,
  stitchMat: THREE.Material,
  soleMat: THREE.Material,
  insoleMat: THREE.Material,
): THREE.Group {
  const shoe = new THREE.Group();

  // Sole footprint derived directly from LOAFER_SLICES + clean slim 0.024 Blake-stitched welt lip
  const welt = 0.026;
  const soleShape = new THREE.Shape();
  for (let i = 0; i <= 28; i++) {
    const z = THREE.MathUtils.lerp(-0.78, 0.94, i / 28);
    const s = sampleLoaferSlice(z);
    const x = s.w + welt;
    if (i === 0) soleShape.moveTo(x, z);
    else soleShape.lineTo(x, z);
  }
  for (let i = 28; i >= 0; i--) {
    const z = THREE.MathUtils.lerp(-0.78, 0.94, i / 28);
    const s = sampleLoaferSlice(z);
    soleShape.lineTo(-(s.w + welt), z);
  }
  soleShape.closePath();

  const soleGeom = tracker.geom(
    new THREE.ExtrudeGeometry(soleShape, {
      depth: 0.056,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.008,
      bevelSegments: 2,
      curveSegments: 16,
    }),
  );
  // rotateX(Math.PI/2) maps (x, y, z) -> (x, -z, y), wait: verify!
  // We want shape Y (our Z coordinate!) to stay +Z, and extrusion depth (shape Z) to go DOWN (-Y).
  // rotateX(-Math.PI/2) maps (x, y, z) -> (x, z, -y) which flips Z. Instead rotateX(Math.PI/2) maps (x, y, z) -> (x, -z, y), so shape Y=+0.94 becomes +Z!
  soleGeom.rotateX(Math.PI / 2);
  const sole = new THREE.Mesh(soleGeom, soleMat);
  sole.position.y = 0.088;
  sole.castShadow = true;
  shoe.add(sole);

  // Stacked leather heel block sitting flush on turntable (y = 0) beneath rear sole
  const heel = new THREE.Mesh(
    tracker.geom(new THREE.CylinderGeometry(0.215, 0.2, 0.09, 24)),
    soleMat,
  );
  heel.scale.set(1.0, 1, 1.15);
  heel.position.set(0, 0.045, -0.52);
  heel.castShadow = true;
  shoe.add(heel);

  // Solid closed lofted Italian calfskin upper resting flush on top of sole (no gaps, no protruding toe ball!)
  const upper = new THREE.Mesh(createLoaferUpperGeometry(tracker), leatherMat);
  upper.castShadow = true;
  upper.receiveShadow = true;
  shoe.add(upper);

  // Dark suede recessed interior footbed tucked neatly inside rear ankle collar dip
  const opening = new THREE.Mesh(
    tracker.geom(new THREE.CylinderGeometry(0.145, 0.145, 0.03, 24)),
    insoleMat,
  );
  opening.scale.set(0.9, 1, 1.85);
  opening.position.set(0, 0.295, -0.34);
  shoe.add(opening);

  // Helper evaluating exact upper surface point for surface-hugging apron, collar rim & tassels
  const surfacePt = (xFrac: number, z: number, lift = 0.008): THREE.Vector3 => {
    const s = sampleLoaferSlice(z);
    const dome = Math.sqrt(Math.max(0.02, 1 - xFrac * xFrac));
    const power = z > 0.14 ? 0.72 : 0.85;
    const y = s.yBase + Math.pow(dome, power) * s.h + lift;
    return new THREE.Vector3(xFrac * s.w, y, z);
  };

  // Sculpted leather collar piping tracing the recessed foot opening cleanly
  const collarCurve = new THREE.CatmullRomCurve3([
    surfacePt(-0.76, -0.1, 0.004),
    surfacePt(-0.76, -0.34, 0.004),
    surfacePt(-0.72, -0.58, 0.004),
    new THREE.Vector3(0, 0.39, -0.71),
    surfacePt(0.72, -0.58, 0.004),
    surfacePt(0.76, -0.34, 0.004),
    surfacePt(0.76, -0.1, 0.004),
  ]);
  const collarRim = new THREE.Mesh(
    tracker.geom(new THREE.TubeGeometry(collarCurve, 28, 0.011, 8, false)),
    stitchMat,
  );
  shoe.add(collarRim);

  // Moc-toe apron stitched ridge hugging exact curved vamp surface
  const apronCurve = new THREE.CatmullRomCurve3([
    surfacePt(-0.68, 0.16, 0.009),
    surfacePt(-0.74, 0.36, 0.009),
    surfacePt(-0.68, 0.58, 0.009),
    surfacePt(-0.46, 0.76, 0.009),
    surfacePt(0.0, 0.81, 0.009),
    surfacePt(0.46, 0.76, 0.009),
    surfacePt(0.68, 0.58, 0.009),
    surfacePt(0.74, 0.36, 0.009),
    surfacePt(0.68, 0.16, 0.009),
  ]);
  const apron = new THREE.Mesh(
    tracker.geom(new THREE.TubeGeometry(apronCurve, 36, 0.012, 8, false)),
    stitchMat,
  );
  shoe.add(apron);

  // Curved saddle / bridle strap hugging tightly across instep (zero origin-scaling offset!)
  [-0.018, 0.0, 0.018].forEach((dz) => {
    const strapCurve = new THREE.CatmullRomCurve3([
      surfacePt(-0.92, 0.16 + dz, 0.01),
      surfacePt(-0.55, 0.145 + dz, 0.014),
      surfacePt(0.0, 0.138 + dz, 0.016),
      surfacePt(0.55, 0.145 + dz, 0.014),
      surfacePt(0.92, 0.16 + dz, 0.01),
    ]);
    const strand = new THREE.Mesh(
      tracker.geom(new THREE.TubeGeometry(strapCurve, 20, 0.014, 8, false)),
      leatherMat,
    );
    shoe.add(strand);
  });

  // Twin tight sculpted hanging calfskin tassels resting directly on the vamp slope
  [-0.055, 0.055].forEach((tx) => {
    const anchor = surfacePt(tx / 0.23, 0.22, 0.024);
    const knot = new THREE.Mesh(tracker.geom(new THREE.SphereGeometry(0.022, 12, 10)), stitchMat);
    knot.position.copy(anchor);
    shoe.add(knot);

    const tassel = new THREE.Mesh(
      tracker.geom(new THREE.CylinderGeometry(0.016, 0.036, 0.1, 14)),
      stitchMat,
    );
    tassel.position.set(tx, anchor.y - 0.026, anchor.z + 0.048);
    tassel.rotation.x = 1.08;
    tassel.castShadow = true;
    shoe.add(tassel);
  });

  return shoe;
}

function buildLoaferPair(tracker: AssetTracker, input: Product3DBuildInput): Product3DBuildResult {
  const group = new THREE.Group();
  const pebble = createFabricBump(tracker, 'pebble', 3, 3);
  const calfColor = toPbrAlbedo(input.colorHex || '#E6E0D3', 0.68);

  const leatherMat = tracker.mat(
    new THREE.MeshPhysicalMaterial({
      color: calfColor,
      roughness: 0.42,
      metalness: 0.03,
      clearcoat: 0.22,
      clearcoatRoughness: 0.34,
      bumpMap: pebble,
      bumpScale: 0.008,
      envMapIntensity: 0.28,
      side: THREE.DoubleSide,
    }),
  );
  const stitchMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: calfColor.clone().multiplyScalar(0.74),
      roughness: 0.62,
      metalness: 0.02,
      envMapIntensity: 0.18,
    }),
  );
  const soleMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#34251B',
      roughness: 0.72,
      metalness: 0.03,
      envMapIntensity: 0.14,
    }),
  );
  const insoleMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: '#2A2018',
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.08,
    }),
  );

  const left = buildSingleLoafer(tracker, leatherMat, stitchMat, soleMat, insoleMat);
  left.position.set(-0.42, 0.0, -0.04);
  left.rotation.y = 0.28;
  group.add(left);

  const right = buildSingleLoafer(tracker, leatherMat, stitchMat, soleMat, insoleMat);
  right.position.set(0.42, 0.0, 0.08);
  right.rotation.y = -0.34;
  group.add(right);

  return {
    group,
    targetY: 0.26,
    distance: 4.05,
    plinthRadius: 1.28,
    objectLabel: '3D Calfskin Loafers',
  };
}

// ---------------------------------------------------------------------------
// Dispatcher matching every single VASTRA product cleanly
// ---------------------------------------------------------------------------

export function buildProduct3DModel(
  tracker: AssetTracker,
  input: Product3DBuildInput,
): Product3DBuildResult {
  const key = `${input.slug} ${input.name}`.toLowerCase();

  if (key.includes('hat') || key.includes('fedora')) {
    return buildFedoraHat(tracker, input);
  }
  if (key.includes('wallet')) {
    return buildMiniWallet(tracker, input);
  }
  if (key.includes('belt bag') || key.includes('belt-bag')) {
    return buildBeltBag(tracker, input);
  }
  if (key.includes('loafer') || key.includes('shoe') || input.category === 'Footwear') {
    return buildLoaferPair(tracker, input);
  }
  if (key.includes('gown') || key.includes('dress') || input.category === 'Dresses') {
    return buildGown(tracker, input);
  }
  if (key.includes('trouser') || input.category === 'Trousers') {
    return buildTrousers(tracker, input);
  }
  if (key.includes('polo') || input.category === 'Knitwear') {
    return buildTop(tracker, input, 'merino-polo');
  }
  if (key.includes('shirt') || input.category === 'Shirts') {
    return buildTop(tracker, input, 'silk-shirt');
  }
  if (key.includes('trench')) {
    return buildCoatOrTrench(tracker, input, 'trench');
  }
  if (key.includes('blazer') || input.category === 'Tailoring') {
    return buildCoatOrTrench(tracker, input, 'blazer');
  }
  if (key.includes('cashmere')) {
    return buildCoatOrTrench(tracker, input, 'cashmere');
  }
  return buildCoatOrTrench(tracker, input, 'wool');
}
