import * as THREE from 'three';

export interface PbrTexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

const cache = new Map<string, unknown>();

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

// Deterministic fast PRNG for crisp consistent procedural surface grain
function seededRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Realistic corrugated kraft cardboard with fiber grain, flute lines, packing tape & handling stencils */
export function getCardboardTextures(): PbrTexturePair {
  const key = 'cardboard';
  if (cache.has(key)) return cache.get(key) as PbrTexturePair;

  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);
  const rand = seededRng(4201);

  // Base warm kraft cardboard
  ctx.fillStyle = '#C9965B';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  // Corrugated horizontal flute ribbing
  for (let y = 0; y < 256; y += 6) {
    ctx.fillStyle = 'rgba(92, 58, 24, 0.08)';
    ctx.fillRect(0, y, 256, 2);
    bctx.fillStyle = '#999999';
    bctx.fillRect(0, y, 256, 3);
    bctx.fillStyle = '#686868';
    bctx.fillRect(0, y + 3, 256, 3);
  }

  // Organic kraft wood-pulp fibers
  for (let i = 0; i < 1600; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const alpha = 0.04 + rand() * 0.08;
    ctx.fillStyle = rand() > 0.5 ? `rgba(74,46,18,${alpha})` : `rgba(240,214,174,${alpha})`;
    ctx.fillRect(x, y, 1 + rand() * 4, 1);
  }

  // Edge crease borders
  ctx.strokeStyle = 'rgba(72,44,18,0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 252);

  // Packing tape strip across center seam
  ctx.fillStyle = 'rgba(222, 189, 138, 0.78)';
  ctx.fillRect(0, 114, 256, 28);
  ctx.strokeStyle = 'rgba(130, 96, 52, 0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0, 114, 256, 28);
  bctx.fillStyle = '#B8B8B8';
  bctx.fillRect(0, 114, 256, 28);

  // White shipping barcode label in top-right corner
  ctx.fillStyle = '#F7F4EC';
  ctx.fillRect(156, 24, 76, 52);
  ctx.fillStyle = '#1C1B18';
  for (let bx = 164; bx < 224; bx += 4) {
    ctx.fillRect(bx, 34, rand() > 0.45 ? 2 : 1, 24);
  }
  ctx.fillRect(164, 63, 44, 4);

  // Black stencil "UP" arrows in bottom-left
  ctx.fillStyle = 'rgba(28,27,24,0.68)';
  ctx.fillRect(24, 218, 42, 4);
  for (const ax of [34, 54]) {
    ctx.beginPath();
    ctx.moveTo(ax, 192);
    ctx.lineTo(ax - 7, 204);
    ctx.lineTo(ax + 7, 204);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(ax - 2, 204, 4, 10);
  }

  const pair = {
    map: finalizeTexture(c, true),
    bumpMap: finalizeTexture(b, false),
  };
  cache.set(key, pair);
  return pair;
}

/** Poured industrial warehouse concrete slab with expansion joints & subtle aggregate grain */
export function getConcreteTextures(repeatX = 4, repeatY = 2): PbrTexturePair {
  const key = `concrete-${repeatX}-${repeatY}`;
  if (cache.has(key)) return cache.get(key) as PbrTexturePair;

  const [c, ctx] = makeCanvas(512, 512);
  const [b, bctx] = makeCanvas(512, 512);
  const rand = seededRng(7711);

  ctx.fillStyle = '#DFD9CC';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);

  // Subtle concrete troweling blotches
  for (let i = 0; i < 65; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 24 + rand() * 68;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const dark = rand() > 0.5;
    g.addColorStop(0, dark ? 'rgba(130,122,108,0.08)' : 'rgba(255,252,245,0.10)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Fine mineral aggregate speckles
  for (let i = 0; i < 4500; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const shade = Math.floor(110 + rand() * 60);
    ctx.fillStyle = `rgba(${shade},${shade - 4},${shade - 10},0.16)`;
    ctx.fillRect(x, y, 1.5, 1.5);
    const bv = Math.floor(105 + rand() * 50);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }

  // Expansion joint grid lines
  ctx.strokeStyle = 'rgba(104,97,85,0.28)';
  ctx.lineWidth = 2;
  bctx.strokeStyle = '#383838';
  bctx.lineWidth = 3;
  for (const pos of [0, 256]) {
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, 512);
    ctx.moveTo(0, pos);
    ctx.lineTo(512, pos);
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo(pos, 0);
    bctx.lineTo(pos, 512);
    bctx.moveTo(0, pos);
    bctx.lineTo(512, pos);
    bctx.stroke();
  }

  const pair = {
    map: finalizeTexture(c, true, repeatX, repeatY),
    bumpMap: finalizeTexture(b, false, repeatX, repeatY),
  };
  cache.set(key, pair);
  return pair;
}

/** Gritty dark tarmac asphalt with painted yellow lane markings */
export function getAsphaltTextures(repeatX = 3, repeatY = 1): PbrTexturePair {
  const key = `asphalt-${repeatX}-${repeatY}`;
  if (cache.has(key)) return cache.get(key) as PbrTexturePair;

  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);
  const rand = seededRng(9123);

  ctx.fillStyle = '#34322E';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#7C7C7C';
  bctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 4200; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const v = Math.floor(32 + rand() * 58);
    ctx.fillStyle = `rgba(${v},${v},${v - 2},0.5)`;
    ctx.fillRect(x, y, 2, 2);
    const bv = Math.floor(70 + rand() * 115);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }

  // Painted dashed highway yellow stripe down center
  ctx.fillStyle = 'rgba(232, 180, 56, 0.85)';
  ctx.fillRect(24, 122, 84, 12);
  ctx.fillRect(148, 122, 84, 12);
  // Subtle edge shoulder lines
  ctx.fillStyle = 'rgba(244, 241, 234, 0.45)';
  ctx.fillRect(0, 14, 256, 5);
  ctx.fillRect(0, 237, 256, 5);

  const pair = {
    map: finalizeTexture(c, true, repeatX, repeatY),
    bumpMap: finalizeTexture(b, false, repeatX, repeatY),
  };
  cache.set(key, pair);
  return pair;
}

/** Natural timber woodgrain planks for Euro-pallets */
export function getWoodPalletTextures(): PbrTexturePair {
  const key = 'wood-pallet';
  if (cache.has(key)) return cache.get(key) as PbrTexturePair;

  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);
  const rand = seededRng(5512);

  ctx.fillStyle = '#B88952';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#888888';
  bctx.fillRect(0, 0, 256, 256);

  // Horizontal planks with gaps
  for (let p = 0; p < 5; p++) {
    const y0 = p * 51;
    ctx.fillStyle = p % 2 === 0 ? '#BD8E57' : '#AD7F49';
    ctx.fillRect(0, y0, 256, 44);
    ctx.fillStyle = '#4E361B';
    ctx.fillRect(0, y0 + 44, 256, 7);
    bctx.fillStyle = '#2A2A2A';
    bctx.fillRect(0, y0 + 44, 256, 7);

    // Fine woodgrain streaks
    for (let g = 0; g < 18; g++) {
      const gy = y0 + rand() * 42;
      ctx.fillStyle = `rgba(82,50,18,${0.08 + rand() * 0.1})`;
      ctx.fillRect(0, gy, 256, 1.5);
    }
    // Nail heads
    for (const nx of [22, 128, 234]) {
      ctx.fillStyle = '#3A3832';
      ctx.beginPath();
      ctx.arc(nx, y0 + 22, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const pair = {
    map: finalizeTexture(c, true),
    bumpMap: finalizeTexture(b, false),
  };
  cache.set(key, pair);
  return pair;
}

/** Industrial black/amber safety chevron hazard stripe */
export function getHazardStripeTexture(repeatX = 6): THREE.CanvasTexture {
  const key = `hazard-${repeatX}`;
  if (cache.has(key)) return cache.get(key) as THREE.CanvasTexture;

  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#E5A124';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#1C1B18';
  for (let x = -128; x < 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 16, 0);
    ctx.lineTo(x - 16 + 128, 128);
    ctx.lineTo(x - 32 + 128, 128);
    ctx.closePath();
    ctx.fill();
  }
  const tex = finalizeTexture(c, true, repeatX, 1);
  cache.set(key, tex);
  return tex;
}

/** Architectural corrugated cladding / brushed steel machinery texture */
export function getMetalPanelTextures(baseHex: string, repeatX = 2, repeatY = 1): PbrTexturePair {
  const key = `metal-${baseHex}-${repeatX}-${repeatY}`;
  if (cache.has(key)) return cache.get(key) as PbrTexturePair;

  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);
  const rand = seededRng(baseHex.split('').reduce((a, ch) => a + ch.charCodeAt(0) * 31, 17));

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  // Vertical architectural metal corrugation ribs
  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.fillRect(x, 0, 5, 256);
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fillRect(x + 7, 0, 5, 256);

    bctx.fillStyle = '#B8B8B8';
    bctx.fillRect(x, 0, 6, 256);
    bctx.fillStyle = '#505050';
    bctx.fillRect(x + 6, 0, 6, 256);
  }

  // Horizontal panel seam + rivets
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 126, 256, 3);
  for (let x = 8; x < 256; x += 32) {
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(x, 120, 2, 0, Math.PI * 2);
    ctx.arc(x, 134, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Brushed grain
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(rand() * 256, rand() * 256, 1, 14);
  }

  const pair = {
    map: finalizeTexture(c, true, repeatX, repeatY),
    bumpMap: finalizeTexture(b, false, repeatX, repeatY),
  };
  cache.set(key, pair);
  return pair;
}

/** Glossy white adhesive label spool roll with printed Label & Co. stripes */
export function getLabelRollTexture(): THREE.CanvasTexture {
  const key = 'label-roll';
  if (cache.has(key)) return cache.get(key) as THREE.CanvasTexture;

  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#F7F5EF';
  ctx.fillRect(0, 0, 256, 128);
  for (let x = 8; x < 256; x += 42) {
    ctx.fillStyle = '#265C9B';
    ctx.fillRect(x, 14, 32, 100);
    ctx.fillStyle = '#FDFBF7';
    ctx.fillRect(x + 4, 22, 24, 52);
    ctx.fillStyle = '#C84B24';
    ctx.fillRect(x + 6, 82, 20, 18);
  }
  const tex = finalizeTexture(c, true, 2, 1);
  cache.set(key, tex);
  return tex;
}

/** Crisp painted highway billboard face texture directly rendered on the 3D billboard mesh */
export function getBillboardTexture(tier: 'none' | 'trade' | 'campaign'): THREE.CanvasTexture {
  const key = `billboard-${tier}`;
  if (cache.has(key)) return cache.get(key) as THREE.CanvasTexture;

  const [c, ctx] = makeCanvas(512, 256);
  const grad = ctx.createLinearGradient(0, 0, 512, 256);
  if (tier === 'campaign') {
    grad.addColorStop(0, '#C84B24');
    grad.addColorStop(1, '#8D280E');
  } else if (tier === 'trade') {
    grad.addColorStop(0, '#D4831A');
    grad.addColorStop(1, '#98520A');
  } else {
    grad.addColorStop(0, '#46433D');
    grad.addColorStop(1, '#292723');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Architectural diagonal accent slash
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.moveTo(350, 0);
  ctx.lineTo(512, 0);
  ctx.lineTo(512, 256);
  ctx.lineTo(270, 256);
  ctx.closePath();
  ctx.fill();

  // Inner frame
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 484, 228);

  // Typography
  ctx.fillStyle = '#FDFBF7';
  ctx.font = 'bold 22px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText('LABEL & CO. MARKETING', 36, 60);

  ctx.font = 'bold 46px system-ui, -apple-system, sans-serif';
  const headline =
    tier === 'campaign'
      ? 'NATIONAL CAMPAIGN'
      : tier === 'trade'
      ? 'TRADE PROMO'
      : 'ORGANIC DEMAND';
  ctx.fillText(headline, 36, 134);

  // Metric pill
  ctx.fillStyle = 'rgba(28,27,24,0.65)';
  ctx.fillRect(36, 162, 260, 52);
  ctx.fillStyle = '#4CC38A';
  ctx.font = 'bold 28px ui-monospace, SFMono-Regular, monospace';
  const stat =
    tier === 'campaign'
      ? '+13% LIFT · ₺10.5k'
      : tier === 'trade'
      ? '+7% LIFT · ₺4.5k'
      : '0% LIFT · ₺0';
  ctx.fillText(stat, 50, 198);

  const tex = finalizeTexture(c, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cache.set(key, tex);
  return tex;
}

/** Sculpted Anatolian topographic terrain texture (hypsometric elevation + mountains + steppe) */
export function getAnatoliaTerrainTextures(): PbrTexturePair {
  const key = 'anatolia-terrain';
  if (cache.has(key)) return cache.get(key) as PbrTexturePair;

  const [c, ctx] = makeCanvas(512, 256);
  const [b, bctx] = makeCanvas(512, 256);
  const rand = seededRng(2026);

  // Base warm Anatolian lowland steppe
  const baseGrad = ctx.createLinearGradient(0, 0, 512, 0);
  baseGrad.addColorStop(0, '#9BB38A'); // Lush Marmara/Aegean west
  baseGrad.addColorStop(0.28, '#CFC29A'); // Western interior
  baseGrad.addColorStop(0.58, '#D8C59B'); // Central Anatolian plateau
  baseGrad.addColorStop(0.84, '#BFA37C'); // Eastern highlands
  baseGrad.addColorStop(1, '#B39878'); // Van/Erzurum mountains
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 256);

  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, 512, 256);

  // Black Sea northern forest belt & Kaçkar ridges
  const northGrad = ctx.createLinearGradient(0, 0, 0, 68);
  northGrad.addColorStop(0, 'rgba(66, 118, 78, 0.72)');
  northGrad.addColorStop(1, 'rgba(66, 118, 78, 0)');
  ctx.fillStyle = northGrad;
  ctx.fillRect(0, 0, 512, 68);

  // Taurus southern mountain range
  const southGrad = ctx.createLinearGradient(0, 190, 0, 256);
  southGrad.addColorStop(0, 'rgba(138, 120, 88, 0)');
  southGrad.addColorStop(1, 'rgba(104, 126, 86, 0.55)');
  ctx.fillStyle = southGrad;
  ctx.fillRect(0, 190, 512, 66);

  // Organic topographic mountain hill lumps (bump + subtle shaded relief)
  const mountainBelts: [number, number, number, number][] = [
    [340, 52, 70, 0.35], // Kaçkar / Trabzon ridges
    [435, 95, 78, 0.45], // Erzurum / Agri highlands
    [458, 148, 65, 0.4], // Van mountains
    [220, 200, 80, 0.32], // Taurus range
    [300, 145, 55, 0.25], // Erciyes / Kayseri
    [135, 90, 52, 0.22], // Uludag / NW hills
  ];
  for (const [mx, my, mr, strength] of mountainBelts) {
    const g = ctx.createRadialGradient(mx, my, 4, mx, my, mr);
    g.addColorStop(0, `rgba(246, 240, 228, ${strength})`);
    g.addColorStop(0.55, `rgba(155, 132, 98, ${strength * 0.75})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);

    const bg = bctx.createRadialGradient(mx, my, 4, mx, my, mr);
    bg.addColorStop(0, '#FFFFFF');
    bg.addColorStop(1, 'rgba(112,112,112,0)');
    bctx.fillStyle = bg;
    bctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
  }

  // Subtle contour grid lines + natural ground texture speckles
  for (let i = 0; i < 3200; i++) {
    const x = rand() * 512;
    const y = rand() * 256;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,250,235,0.09)' : 'rgba(72,58,38,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  const pair = {
    map: finalizeTexture(c, true),
    bumpMap: finalizeTexture(b, false),
  };
  pair.map.wrapS = pair.map.wrapT = THREE.ClampToEdgeWrapping;
  pair.bumpMap.wrapS = pair.bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  cache.set(key, pair);
  return pair;
}

/** Seamless ocean water wave pattern for animated shimmering Mediterranean/Black Sea */
export function getWaterTextures(): PbrTexturePair {
  const key = 'water-waves';
  if (cache.has(key)) return cache.get(key) as PbrTexturePair;

  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);
  const rand = seededRng(3344);

  ctx.fillStyle = '#9DB7C2';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  // Soft overlapping caustic wave crests
  for (let i = 0; i < 120; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const w = 16 + rand() * 44;
    const h = 3 + rand() * 6;
    ctx.fillStyle = rand() > 0.45 ? 'rgba(225, 242, 248, 0.14)' : 'rgba(65, 102, 118, 0.12)';
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    ctx.fill();

    bctx.fillStyle = rand() > 0.5 ? 'rgba(220,220,220,0.35)' : 'rgba(40,40,40,0.35)';
    bctx.beginPath();
    bctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    bctx.fill();
  }

  const pair = {
    map: finalizeTexture(c, true, 16, 12),
    bumpMap: finalizeTexture(b, false, 16, 12),
  };
  cache.set(key, pair);
  return pair;
}
