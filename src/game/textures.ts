import * as THREE from 'three';
import { TruckTelemetry } from './types';

function configureColorTexture(
  tex: THREE.CanvasTexture,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function configureDataTexture(
  tex: THREE.CanvasTexture,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = maxAnisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export interface RoadPBRSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createRoadPBRTextures(maxAnisotropy: number): RoadPBRSet {
  const size = 1024;
  // 1. Albedo Color Map (1024x1024 photorealistic Indian highway asphalt)
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#23272e';
  ctx.fillRect(0, 0, size, size);

  // Layered realistic bitumen aggregate & stone micro-speckle
  for (let i = 0; i < 34000; i++) {
    const x = (i * 137 + (i % 29) * 19) % size;
    const y = (i * 389 + Math.floor(i / 11) * 53) % size;
    const v = 24 + ((i * 17) % 34);
    const warm = (i % 5 === 0) ? 4 : 0;
    ctx.fillStyle = `rgb(${v + warm},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, i % 7 === 0 ? 3 : 2, i % 9 === 0 ? 3 : 2);
  }

  // Subtle longitudinal asphalt paver joints & dark oil-stained wheel tracks
  const drawTrack = (cx: number, w: number, alpha: number) => {
    const g = ctx.createLinearGradient(cx - w, 0, cx + w, 0);
    g.addColorStop(0, 'rgba(10,12,16,0)');
    g.addColorStop(0.5, `rgba(10,12,16,${alpha})`);
    g.addColorStop(1, 'rgba(10,12,16,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - w, 0, w * 2, size);
  };
  drawTrack(240, 88, 0.32);
  drawTrack(390, 88, 0.28);
  drawTrack(634, 88, 0.28);
  drawTrack(784, 88, 0.32);

  // Center bitumen seam
  ctx.fillStyle = 'rgba(12,14,18,0.42)';
  ctx.fillRect(509, 0, 6, size);

  // Natural Himalayan dusty gravel shoulders with irregular organic inner edge
  ctx.fillStyle = '#534c40';
  ctx.fillRect(0, 0, 52, size);
  ctx.fillRect(size - 52, 0, 52, size);
  for (let i = 0; i < 4200; i++) {
    const side = i % 2 === 0 ? 0 : size - 68;
    const x = side + ((i * 31) % 68);
    const y = (i * 193) % size;
    const v = 64 + ((i * 13) % 42);
    ctx.fillStyle = `rgba(${v + 16},${v + 8},${v - 4},0.55)`;
    ctx.fillRect(x, y, 4, 3);
  }

  // Crisp weathered white Indian NH edge markings
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(68, 0, 15, size);
  ctx.fillRect(size - 83, 0, 15, size);

  // Dashed amber-yellow mountain highway center divider + reflective road studs
  ctx.fillStyle = '#f59e0b';
  for (let y = 24; y < size; y += 256) {
    ctx.fillRect(501, y, 22, 140);
    // Subtle cat's-eye reflector between dashes
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(506, y + 188, 12, 10);
    ctx.fillStyle = '#f59e0b';
  }

  // Realistic weathered micro-cracks & tar repair lines
  ctx.strokeStyle = 'rgba(12,14,18,0.55)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(96, 210);
  ctx.lineTo(240, 224);
  ctx.lineTo(395, 206);
  ctx.moveTo(610, 740);
  ctx.lineTo(790, 762);
  ctx.lineTo(920, 748);
  ctx.stroke();

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  // 2. Bump Map (512x512 linear surface aggregate micro-relief)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 18000; i++) {
    const x = (i * 89) % 512;
    const y = (i * 227 + (i % 17) * 19) % 512;
    const v = 90 + ((i * 37) % 85);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(x, y, 2, 2);
  }
  // Recessed cracks in bump
  bctx.strokeStyle = '#303030';
  bctx.lineWidth = 2;
  bctx.beginPath();
  bctx.moveTo(48, 105);
  bctx.lineTo(120, 112);
  bctx.lineTo(198, 103);
  bctx.moveTo(305, 370);
  bctx.lineTo(395, 381);
  bctx.stroke();

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = maxAnisotropy;

  // 3. Roughness Map (512x512: smoother polished wheel ruts & puddle patches, rough gravel edges!)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 512;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#d4d4d4';
  rctx.fillRect(0, 0, 512, 512);
  // Rough gravel shoulders
  rctx.fillStyle = '#f5f5f5';
  rctx.fillRect(0, 0, 32, 512);
  rctx.fillRect(480, 0, 32, 512);
  // Smoother polished wheel tracks (glossy reflections when wet!)
  const rGrad1 = rctx.createLinearGradient(85, 0, 215, 0);
  rGrad1.addColorStop(0, 'rgba(120,120,120,0)');
  rGrad1.addColorStop(0.5, 'rgba(90,90,90,0.55)');
  rGrad1.addColorStop(1, 'rgba(120,120,120,0)');
  rctx.fillStyle = rGrad1;
  rctx.fillRect(85, 0, 130, 512);

  const rGrad2 = rctx.createLinearGradient(295, 0, 425, 0);
  rGrad2.addColorStop(0, 'rgba(120,120,120,0)');
  rGrad2.addColorStop(0.5, 'rgba(90,90,90,0.55)');
  rGrad2.addColorStop(1, 'rgba(120,120,120,0)');
  rctx.fillStyle = rGrad2;
  rctx.fillRect(295, 0, 130, 512);

  // Subtle natural puddle variation ellipses
  for (let i = 0; i < 16; i++) {
    const px = 70 + ((i * 97) % 372);
    const py = (i * 151) % 512;
    const gr = rctx.createRadialGradient(px, py, 6, px, py, 36 + (i % 3) * 14);
    gr.addColorStop(0, 'rgba(55,55,55,0.45)');
    gr.addColorStop(1, 'rgba(55,55,55,0)');
    rctx.fillStyle = gr;
    rctx.beginPath();
    rctx.arc(px, py, 50, 0, Math.PI * 2);
    rctx.fill();
  }

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAnisotropy;

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  return createRoadPBRTextures(maxAnisotropy).map;
}

export function createTerrainTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#47573b';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 11000; i++) {
    const x = (i * 113) % 512;
    const y = (i * 251 + (i % 19) * 13) % 512;
    const w = 2 + (i % 7);
    const h = 2 + ((i * 3) % 6);
    const pick = i % 6;
    if (pick === 0) ctx.fillStyle = 'rgba(66, 86, 48, 0.5)';
    else if (pick === 1) ctx.fillStyle = 'rgba(104, 88, 64, 0.36)';
    else if (pick === 2) ctx.fillStyle = 'rgba(48, 64, 38, 0.48)';
    else if (pick === 3) ctx.fillStyle = 'rgba(124, 110, 84, 0.28)';
    else if (pick === 4) ctx.fillStyle = 'rgba(78, 94, 56, 0.42)';
    else ctx.fillStyle = 'rgba(52, 56, 46, 0.35)';
    ctx.fillRect(x, y, w, h);
  }

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy, 56, 56);
}

export function createRockTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5a5650';
  ctx.fillRect(0, 0, 512, 512);

  // Sedimentary Himalayan granite strata
  for (let y = 0; y < 512; y += 12) {
    const v = 74 + ((y * 19) % 34);
    ctx.fillStyle = `rgba(${v},${v - 2},${v - 6},0.35)`;
    ctx.fillRect(0, y, 512, 6 + (y % 7));
  }

  for (let i = 0; i < 5500; i++) {
    const x = (i * 67) % 512;
    const y = (i * 131) % 512;
    const v = 64 + ((i * 23) % 50);
    ctx.fillStyle = `rgb(${v},${v - 3},${v - 7})`;
    ctx.fillRect(x, y, 3 + (i % 9), 2 + (i % 5));
  }

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy, 6, 3);
}

export function createTrailerBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 256);
  for (let x = 0; x < 512; x += 12) {
    ctx.fillStyle = '#c8c8c8';
    ctx.fillRect(x, 0, 5, 256);
    ctx.fillStyle = '#484848';
    ctx.fillRect(x + 5, 0, 3, 256);
  }
  return configureDataTexture(new THREE.CanvasTexture(canvas), maxAnisotropy, 1, 1);
}

export function createTireBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#303030';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#e0e0e0';
  for (let y = 0; y < 256; y += 24) {
    ctx.fillRect(10, y + 3, 52, 16);
    ctx.fillRect(74, y + 10, 48, 15);
    ctx.fillRect(134, y + 3, 48, 15);
    ctx.fillRect(194, y + 10, 52, 16);
  }
  return configureDataTexture(new THREE.CanvasTexture(canvas), maxAnisotropy, 1, 6);
}

export function createFuelStationCanopyTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  // Authentic IndianOil-style highway diesel canopy fascia (Saffron Orange + White + Deep Navy)
  ctx.fillStyle = '#f26522';
  ctx.fillRect(0, 0, 1024, 126);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 126, 1024, 16);
  ctx.fillStyle = '#003366';
  ctx.fillRect(0, 142, 1024, 50);

  // Top metallic bevel sheen
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(0, 0, 1024, 12);

  // IndianOil-style twin circular emblems on left & right
  for (const cx of [104, 920]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, 66, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f26522';
    ctx.beginPath();
    ctx.arc(cx, 66, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#003366';
    ctx.fillRect(cx - 34, 54, 68, 24);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('IOCL', cx, 67);
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 58px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('IndianOil  ·  HIGHWAY DIESEL', 512, 64);

  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 24px "JetBrains Mono", monospace';
  ctx.fillText('24×7 XTRAMILE DIESEL  ·  SERVO LUBE  ·  HEAVY TRUCK BAY', 512, 167);

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy);
}

export function createFuelPriceTotemTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#002752';
  ctx.fillRect(0, 0, 512, 1024);

  // Header brand block
  ctx.fillStyle = '#f26522';
  ctx.fillRect(16, 16, 480, 174);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 58px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('IndianOil', 256, 76);
  ctx.fillStyle = '#002752';
  ctx.fillRect(58, 118, 396, 44);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 26px "Chakra Petch", sans-serif';
  ctx.fillText('NH-3 HIMALAYA DIESEL', 256, 141);

  const drawRow = (y: number, label: string, price: string, unit: string, ledColor: string) => {
    ctx.fillStyle = '#070b12';
    ctx.fillRect(28, y, 456, 148);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(28, y, 456, 148);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 34px "Chakra Petch", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, 50, y + 48);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 22px "JetBrains Mono", monospace';
    ctx.fillText(unit, 50, y + 104);

    ctx.fillStyle = ledColor;
    ctx.font = 'bold 64px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(price, 464, y + 84);
  };

  drawRow(220, 'DIESEL', '90.00', '₹ / LITRE', '#22c55e');
  drawRow(395, 'XP95 PETROL', '96.72', '₹ / LITRE', '#f59e0b');
  drawRow(570, 'XTRAMILE', '93.40', '₹ / LITRE', '#38bdf8');
  drawRow(745, 'DEF ADBLUE', '58.00', '₹ / LITRE', '#facc15');

  // Bottom 24 HRS OPEN strip
  ctx.fillStyle = '#15803d';
  ctx.fillRect(28, 922, 456, 76);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('24×7 OPEN · TRUCK DIESEL', 256, 962);

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy);
}

export function createFuelDispenserFaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 256, 512);

  // Top IndianOil orange header on pump
  ctx.fillStyle = '#f26522';
  ctx.fillRect(0, 0, 256, 70);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('IndianOil DIESEL', 128, 36);

  // Digital LCD readout screen
  ctx.fillStyle = '#091521';
  ctx.fillRect(20, 86, 216, 174);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 86, 216, 174);

  const lcdLine = (y: number, label: string, val: string, col: string) => {
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 14px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(label, 34, y);
    ctx.fillStyle = col;
    ctx.font = 'bold 26px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(val, 222, y + 6);
  };
  lcdLine(118, 'SALE ₹', '4,500.00', '#22c55e');
  lcdLine(174, 'LITRES', '50.00', '#38bdf8');
  lcdLine(228, 'RATE', '90.00', '#fbbf24');

  // Keypad & Grade badges
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(28, 282, 200, 74);
  ctx.fillStyle = '#15803d';
  ctx.fillRect(36, 294, 88, 50);
  ctx.fillStyle = '#f26522';
  ctx.fillRect(132, 294, 88, 50);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DIESEL', 80, 320);
  ctx.fillText('XTRA', 176, 320);

  // Lower navy steel cabinet panel
  ctx.fillStyle = '#003366';
  ctx.fillRect(14, 376, 228, 122);
  ctx.fillStyle = '#f26522';
  ctx.fillRect(14, 376, 228, 12);

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy);
}

export function createStationShopTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#003366';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.fillStyle = '#f26522';
  ctx.fillRect(0, 194, 1024, 38);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 232, 1024, 24);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 62px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('IndianOil  ·  SWAGAT HIGHWAY MART', 512, 86);

  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 28px "JetBrains Mono", monospace';
  ctx.fillText('SERVO DIESEL OIL  |  FREE AIR  |  DRIVER RESTROOM  |  CHAI', 512, 150);

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy);
}

export function createTollPlazaBannerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#14532d';
  ctx.fillRect(0, 0, 1024, 192);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 1004, 172);

  ctx.fillStyle = '#facc15';
  ctx.fillRect(24, 24, 210, 144);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 42px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FASTag', 129, 76);
  ctx.font = 'bold 24px "JetBrains Mono", monospace';
  ctx.fillText('NHAI INDIA', 129, 126);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px "Chakra Petch", sans-serif';
  ctx.fillText('NH-3 HIMALAYAN TOLL PLAZA', 610, 74);

  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 28px "JetBrains Mono", monospace';
  ctx.fillText('HEAVY TRUCKS & TRAILERS  ·  DRIVE SLOW 20 KM/H', 610, 134);

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy);
}

export function createGrilleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#11151c';
  ctx.fillRect(0, 0, 512, 256);

  // Horizontal louvered slats
  for (let y = 12; y < 244; y += 16) {
    ctx.fillStyle = '#242b38';
    ctx.fillRect(16, y, 480, 7);
    ctx.fillStyle = '#090b10';
    ctx.fillRect(16, y + 7, 480, 4);
  }

  // Signature Volvo diagonal chrome bar
  ctx.strokeStyle = '#d1d5db';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(42, 232);
  ctx.lineTo(470, 24);
  ctx.stroke();

  // Center emblem circle
  ctx.fillStyle = '#1e3a8a';
  ctx.beginPath();
  ctx.arc(256, 128, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#e5e7eb';
  ctx.stroke();

  // VOLVO text bar
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(202, 114, 108, 28);
  ctx.strokeStyle = '#f3f4f6';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(202, 114, 108, 28);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VOLVO', 256, 129);

  // FH16 500 badge on upper right
  ctx.fillStyle = '#e5e7eb';
  ctx.font = 'bold 22px "Chakra Petch", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('FH16  500', 480, 46);

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy);
}

export function createTrailerSideTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Clean metallic white-silver insulated container body
  ctx.fillStyle = '#e8ecf1';
  ctx.fillRect(0, 0, 1024, 512);

  // Vertical corrugated panel ribs
  for (let x = 0; x < 1024; x += 24) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.06)';
    ctx.fillRect(x, 0, 6, 512);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(x + 6, 0, 3, 512);
  }

  // Indian highway tricolor-inspired bold stripe band
  ctx.fillStyle = '#ea580c'; // saffron
  ctx.fillRect(0, 352, 1024, 24);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 376, 1024, 16);
  ctx.fillStyle = '#15803d'; // forest green
  ctx.fillRect(0, 392, 1024, 24);

  // Lower charcoal skirt
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 422, 1024, 90);

  // Reflective conspicuity tape along bottom rail
  for (let x = 20; x < 1000; x += 48) {
    ctx.fillStyle = x % 96 === 20 ? '#ef4444' : '#f8fafc';
    ctx.fillRect(x, 434, 34, 10);
  }

  // Bold Fleet Typography
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 74px "Chakra Petch", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('HIMALAYA EXPRESS', 64, 175);

  ctx.fillStyle = '#b91c1c';
  ctx.font = 'bold 34px "Chakra Petch", sans-serif';
  ctx.fillText('ALL INDIA NATIONAL PERMIT  ·  VOLVO LOGISTICS', 68, 232);

  ctx.fillStyle = '#475569';
  ctx.font = '600 24px "JetBrains Mono", monospace';
  ctx.fillText('HEAVY CARGO DIVISION  |  FH16-500 SERIES', 68, 286);

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy);
}

export function createTrailerRearTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#dfe5ec';
  ctx.fillRect(0, 0, 512, 512);

  // Double door seam & locking bars
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, 476, 476);
  ctx.beginPath();
  ctx.moveTo(256, 18);
  ctx.lineTo(256, 494);
  ctx.stroke();

  // Locking rods
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(195, 24, 10, 464);
  ctx.fillRect(307, 24, 10, 464);

  // Authentic Indian truck rear banner
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(34, 48, 444, 62);
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 34px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HORN  OK  PLEASE', 256, 80);

  ctx.fillStyle = '#b91c1c';
  ctx.font = 'bold 26px "Chakra Petch", sans-serif';
  ctx.fillText('KEEP DISTANCE · ALL INDIA PERMIT', 256, 146);

  // Red-yellow diagonal safety chevrons at bottom
  ctx.save();
  ctx.beginPath();
  ctx.rect(28, 396, 456, 68);
  ctx.clip();
  ctx.fillStyle = '#facc15';
  ctx.fillRect(28, 396, 456, 68);
  ctx.fillStyle = '#dc2626';
  for (let x = -40; x < 540; x += 44) {
    ctx.beginPath();
    ctx.moveTo(x, 464);
    ctx.lineTo(x + 22, 464);
    ctx.lineTo(x + 56, 396);
    ctx.lineTo(x + 34, 396);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy);
}

export function createTireTreadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#17191d';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#252830';
  for (let y = 0; y < 256; y += 24) {
    ctx.fillRect(10, y + 3, 52, 16);
    ctx.fillRect(74, y + 10, 48, 15);
    ctx.fillRect(134, y + 3, 48, 15);
    ctx.fillRect(194, y + 10, 52, 16);
  }

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy, 1, 6);
}

export function createSignTexture(
  line1: string,
  line2: string,
  bgColor = '#14532d',
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 12;
  ctx.strokeRect(12, 12, 488, 232);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 48px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(line1, 256, 98);

  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 34px "JetBrains Mono", monospace';
  ctx.fillText(line2, 256, 168);

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 22, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0,0,0,0.72)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.38)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCabinLeatherTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b1f27';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle fine leather grain pebble pattern
  for (let i = 0; i < 3600; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97 + (i % 13) * 19) % 256;
    const v = 22 + ((i * 11) % 16);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle Volvo contrast stitching seam along top edge
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(0, 14);
  ctx.lineTo(256, 14);
  ctx.stroke();

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy, 3, 2);
}

export function createSeatFabricTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#202630';
  ctx.fillRect(0, 0, 256, 256);

  // Diamond-quilted heavy truck seat center weave
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1.5;
  for (let i = -256; i < 512; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }

  // Subtle amber Volvo FH16 seat piping stripe
  ctx.fillStyle = 'rgba(245, 158, 11, 0.45)';
  ctx.fillRect(10, 0, 4, 256);
  ctx.fillRect(242, 0, 4, 256);

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy, 1, 2);
}

export class DynamicDashboardTexture {
  public canvas: HTMLCanvasElement;
  public ctx: CanvasRenderingContext2D;
  public texture: THREE.CanvasTexture;
  private lastDraw = 0;

  constructor(maxAnisotropy: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 384;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = maxAnisotropy;
  }

  public update(t: TruckTelemetry, nowMs: number): void {
    if (nowMs - this.lastDraw < 40) return;
    this.lastDraw = nowMs;

    const ctx = this.ctx;
    // Deep OLED black Volvo FH16 Digital Instrument Panel
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 384);
    bgGrad.addColorStop(0, '#090e18');
    bgGrad.addColorStop(1, '#04070d');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1024, 384);

    // Metallic outer cluster trim
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 1012, 372);

    // Subtle top telltale bar background
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(18, 16, 988, 52);

    // Left Turn Signal Telltale
    const leftOn = (t.lights.leftIndicator || t.lights.hazards) && t.indicatorBlinkOn;
    ctx.fillStyle = leftOn ? '#22c55e' : '#1e293b';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('◀', 72, 42);

    // Right Turn Signal Telltale
    const rightOn = (t.lights.rightIndicator || t.lights.hazards) && t.indicatorBlinkOn;
    ctx.fillStyle = rightOn ? '#22c55e' : '#1e293b';
    ctx.fillText('▶', 952, 42);

    // Headlight Status Badge (OFF / LOW / HIGH)
    const hlColor =
      t.lights.headlights === 2 ? '#3b82f6' : t.lights.headlights === 1 ? '#22c55e' : '#334155';
    ctx.fillStyle = hlColor;
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.fillText(
      t.lights.headlights === 2 ? 'HIGH BEAM' : t.lights.headlights === 1 ? 'LOW BEAM' : 'LIGHTS OFF',
      250,
      42
    );

    // Center Volvo FH16 500 Header
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 22px "Chakra Petch", sans-serif';
    ctx.fillText('VOLVO  FH16  500', 512, 42);

    // Transmission / VEB+ Engine Brake Status Telltale
    if (t.engineBrakeActive) {
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 20px "JetBrains Mono", monospace';
      ctx.fillText('VEB+ ENG BRAKE', 770, 42);
    } else if (t.gear < 0) {
      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 20px "JetBrains Mono", monospace';
      ctx.fillText('REVERSE CAM', 770, 42);
    } else {
      ctx.fillStyle = t.transmissionMode === 'manual' ? '#fbbf24' : '#10b981';
      ctx.font = 'bold 20px "JetBrains Mono", monospace';
      ctx.fillText(t.transmissionMode === 'manual' ? '10-SPD MANUAL' : 'I-SHIFT AUTO', 770, 42);
    }

    // LEFT MAIN DIAL: Speedometer (0–120 km/h)
    this.drawDial(
      206,
      224,
      132,
      t.speedKmh / 120,
      `${Math.round(t.speedKmh)}`,
      'KM/H',
      '#38bdf8',
      false
    );

    // RIGHT MAIN DIAL: RPM Tachometer (0–2500 RPM with Volvo green eco-zone & redline)
    const rpmNorm = Math.min(1, t.rpm / 2500);
    this.drawDial(
      818,
      224,
      132,
      rpmNorm,
      `${Math.round(t.rpm)}`,
      'RPM',
      rpmNorm > 0.8 ? '#ef4444' : '#f59e0b',
      true
    );

    // CENTER MULTI-FUNCTION TELEMETRY SCREEN
    ctx.fillStyle = '#0c1322';
    ctx.fillRect(368, 86, 288, 276);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.strokeRect(368, 86, 288, 276);

    // Big 10-Speed Gear / Reverse / Neutral Indicator Box
    const isRev = t.gear < 0;
    const isNeutral = t.gear === 0;
    ctx.fillStyle = isRev
      ? 'rgba(239,68,68,0.2)'
      : isNeutral
      ? 'rgba(148,163,184,0.16)'
      : 'rgba(245,158,11,0.15)';
    ctx.fillRect(384, 98, 256, 86);
    ctx.fillStyle = isRev ? '#f87171' : isNeutral ? '#e2e8f0' : '#fbbf24';
    ctx.font = t.gearLabel.length > 2 ? 'bold 46px "Chakra Petch", sans-serif' : 'bold 58px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(t.gearLabel, 448, 144);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 18px "Chakra Petch", sans-serif';
    ctx.textAlign = 'left';
    const rangeTxt = isRev
      ? 'REVERSE'
      : isNeutral
      ? 'NEUTRAL'
      : t.gear <= 5
      ? 'LOW RANGE'
      : 'HIGH RANGE';
    ctx.fillText(rangeTxt, 504, 122);

    if (t.shiftHint === 'up') {
      ctx.fillStyle = '#22c55e';
      ctx.font = 'bold 16px "JetBrains Mono", monospace';
      ctx.fillText('▲ SHIFT UP', 504, 147);
    } else if (t.shiftHint === 'down') {
      ctx.fillStyle = '#f97316';
      ctx.font = 'bold 16px "JetBrains Mono", monospace';
      ctx.fillText('▼ SHIFT DOWN', 504, 147);
    } else {
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 15px "JetBrains Mono", monospace';
      ctx.fillText(`${t.fuelConsumptionLph.toFixed(1)} L/H`, 504, 147);
    }

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 14px "JetBrains Mono", monospace';
    ctx.fillText(`${t.odometerKm.toFixed(1)} KM`, 504, 171);

    // 1. FUEL LEVEL GAUGE (with Liters)
    this.drawGaugeBar(
      384,
      202,
      256,
      'DIESEL',
      `${Math.round(t.fuelLitersRemaining)}L (${Math.round(t.fuelPct)}%)`,
      t.fuelPct / 100,
      t.fuelPct < 20 ? '#ef4444' : '#22c55e'
    );

    // 2. ENGINE TEMPERATURE GAUGE (°C)
    const tempNorm = Math.max(0, Math.min(1, (t.engineTempC - 55) / 60));
    this.drawGaugeBar(
      384,
      254,
      256,
      'ENG TEMP',
      `${Math.round(t.engineTempC)}°C`,
      tempNorm,
      t.engineTempC > 99 ? '#ef4444' : '#f59e0b'
    );

    // 3. AIR BRAKE PRESSURE GAUGE (BAR)
    this.drawGaugeBar(
      384,
      306,
      256,
      'AIR BRAKE',
      `${t.airPressureBar.toFixed(1)} BAR`,
      Math.min(1, t.airPressureBar / 10),
      t.airPressureBar < 6.0 ? '#ef4444' : '#38bdf8'
    );

    this.texture.needsUpdate = true;
  }

  private drawGaugeBar(
    x: number,
    y: number,
    w: number,
    label: string,
    valText: string,
    norm: number,
    color: string
  ): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 16px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(label, x, y);

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'right';
    ctx.fillText(valText, x + w, y);

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x, y + 22, w, 14);
    ctx.fillStyle = color;
    ctx.fillRect(x, y + 22, Math.max(4, w * Math.max(0, Math.min(1, norm))), 14);
  }

  private drawDial(
    cx: number,
    cy: number,
    r: number,
    valueNorm: number,
    valueText: string,
    label: string,
    accent: string,
    isRpm: boolean
  ): void {
    const ctx = this.ctx;
    const startAngle = Math.PI * 0.78;
    const endAngle = Math.PI * 2.22;
    const span = endAngle - startAngle;
    const clamped = Math.max(0, Math.min(1, valueNorm));

    // Dial housing
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#0c1322';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#334155';
    ctx.stroke();

    // Base arc track
    ctx.beginPath();
    ctx.arc(cx, cy, r - 16, startAngle, endAngle);
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();

    // Volvo green eco band & redline on RPM gauge
    if (isRpm) {
      ctx.beginPath();
      ctx.arc(cx, cy, r - 16, startAngle + span * 0.4, startAngle + span * 0.62);
      ctx.lineWidth = 12;
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.35)';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, r - 16, startAngle + span * 0.8, endAngle);
      ctx.lineWidth = 12;
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.4)';
      ctx.stroke();
    }

    // Live active arc
    const needleAngle = startAngle + span * clamped;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 16, startAngle, needleAngle);
    ctx.lineWidth = 12;
    ctx.strokeStyle = accent;
    ctx.stroke();

    // Crisp dial tick marks
    for (let i = 0; i <= 12; i++) {
      const a = startAngle + (span * i) / 12;
      const inner = i % 2 === 0 ? r - 34 : r - 26;
      const outer = r - 9;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
      ctx.lineWidth = i % 2 === 0 ? 3.5 : 2;
      ctx.strokeStyle = isRpm && i >= 10 ? '#ef4444' : '#cbd5e1';
      ctx.stroke();
    }

    // Needle
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(needleAngle) * (r - 26), cy + Math.sin(needleAngle) * (r - 26));
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#f97316';
    ctx.stroke();

    // Center metallic cap
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();

    // Crisp digital readout inside dial
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(valueText, cx, cy + 56);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 18px "Chakra Petch", sans-serif';
    ctx.fillText(label, cx, cy + 92);
  }

  public dispose(): void {
    this.texture.dispose();
  }
}

export class DynamicInfotainmentTexture {
  public canvas: HTMLCanvasElement;
  public ctx: CanvasRenderingContext2D;
  public texture: THREE.CanvasTexture;
  private lastDraw = 0;

  constructor(maxAnisotropy: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 320;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = maxAnisotropy;
  }

  public update(t: TruckTelemetry, headingRad: number, nowMs: number): void {
    if (nowMs - this.lastDraw < 140) return;
    this.lastDraw = nowMs;

    const ctx = this.ctx;
    ctx.fillStyle = '#09111f';
    ctx.fillRect(0, 0, 512, 320);

    // Top Volvo Sidestream Header
    ctx.fillStyle = '#132038';
    ctx.fillRect(0, 0, 512, 54);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 22px "Chakra Petch", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('VOLVO NAVI · NH-3 HIMALAYAS', 20, 28);

    const h = Math.floor(t.timeOfDay) % 24;
    const m = Math.floor((t.timeOfDay - Math.floor(t.timeOfDay)) * 60);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`, 492, 28);

    // Stylized GPS highway corridor preview
    ctx.fillStyle = '#0f1c2e';
    ctx.fillRect(20, 72, 236, 224);
    ctx.strokeStyle = '#1e3a5f';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 72, 236, 224);

    // Grid lines
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 1;
    for (let gx = 60; gx < 256; gx += 40) {
      ctx.beginPath();
      ctx.moveTo(gx, 72);
      ctx.lineTo(gx, 296);
      ctx.stroke();
    }
    for (let gy = 112; gy < 296; gy += 40) {
      ctx.beginPath();
      ctx.moveTo(20, gy);
      ctx.lineTo(256, gy);
      ctx.stroke();
    }

    // Highway route curve & live truck arrow
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(138, 284);
    ctx.quadraticCurveTo(138 - t.steerAngleNorm * 52, 180, 138 - t.steerAngleNorm * 78, 86);
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(138, 178);
    ctx.lineTo(122, 212);
    ctx.lineTo(138, 204);
    ctx.lineTo(154, 212);
    ctx.closePath();
    ctx.fill();

    // Right Telemetry Panel
    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('CURRENT ZONE', 276, 88);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 21px "Chakra Petch", sans-serif';
    ctx.fillText(t.zoneName.slice(0, 21), 276, 116);

    const deg = (((-headingRad * 180) / Math.PI) % 360 + 360) % 360;
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const compass = dirs[Math.round(deg / 45) % 8];

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('HEADING / GRADE', 276, 158);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 22px "JetBrains Mono", monospace';
    ctx.fillText(
      `${compass} ${Math.round(deg)}°  |  ${t.slopePct >= 0 ? '+' : ''}${t.slopePct.toFixed(1)}%`,
      276,
      186
    );

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('WEATHER / STATUS', 276, 228);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 20px "Chakra Petch", sans-serif';
    const statusLine = t.mission.active
      ? `${t.weather.toUpperCase()} · ${Math.round(t.mission.distanceRemainingM)}m`
      : `${t.weather.toUpperCase()} · READY`;
    ctx.fillText(statusLine, 276, 256);

    this.texture.needsUpdate = true;
  }

  public dispose(): void {
    this.texture.dispose();
  }
}

export function createServiceRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#262b33';
  ctx.fillRect(0, 0, size, size);

  // Fine asphalt stone aggregate
  for (let i = 0; i < 14000; i++) {
    const x = (i * 97 + (i % 19) * 13) % size;
    const y = (i * 223 + Math.floor(i / 7) * 31) % size;
    const v = 28 + ((i * 19) % 30);
    ctx.fillStyle = `rgb(${v + 2},${v + 3},${v + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle tire track darkening
  const g1 = ctx.createLinearGradient(110, 0, 210, 0);
  g1.addColorStop(0, 'rgba(10,12,16,0)');
  g1.addColorStop(0.5, 'rgba(10,12,16,0.28)');
  g1.addColorStop(1, 'rgba(10,12,16,0)');
  ctx.fillStyle = g1;
  ctx.fillRect(110, 0, 100, size);

  const g2 = ctx.createLinearGradient(302, 0, 402, 0);
  g2.addColorStop(0, 'rgba(10,12,16,0)');
  g2.addColorStop(0.5, 'rgba(10,12,16,0.28)');
  g2.addColorStop(1, 'rgba(10,12,16,0)');
  ctx.fillStyle = g2;
  ctx.fillRect(302, 0, 100, size);

  // Dusty gravel outer shoulders
  ctx.fillStyle = '#4f483d';
  ctx.fillRect(0, 0, 26, size);
  ctx.fillRect(size - 26, 0, 26, size);

  // Solid crisp white edge lines
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(34, 0, 12, size);
  ctx.fillRect(size - 46, 0, 12, size);

  // Dashed white lane guide down center
  ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
  for (let y = 24; y < size; y += 128) {
    ctx.fillRect(size * 0.5 - 5, y, 10, 62);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createConcreteForecourtTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Realistic Indian highway concrete slab base
  ctx.fillStyle = '#6c737d';
  ctx.fillRect(0, 0, size, size);

  // Concrete aggregate speckle & subtle brushing variation
  for (let i = 0; i < 16000; i++) {
    const x = (i * 113 + (i % 23) * 11) % size;
    const y = (i * 271 + Math.floor(i / 13) * 29) % size;
    const v = 90 + ((i * 29) % 44);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 4},0.48)`;
    ctx.fillRect(x, y, 3, 2);
  }

  // Subtle oil/tire weathering patches
  for (let i = 0; i < 10; i++) {
    const px = 40 + ((i * 137) % 432);
    const py = 40 + ((i * 199) % 432);
    const gr = ctx.createRadialGradient(px, py, 4, px, py, 34 + (i % 3) * 12);
    gr.addColorStop(0, 'rgba(38,42,48,0.24)');
    gr.addColorStop(1, 'rgba(38,42,48,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(px, py, 50, 0, Math.PI * 2);
    ctx.fill();
  }

  // Concrete expansion joint grid lines (4x4 slabs per tile)
  ctx.strokeStyle = 'rgba(30, 35, 42, 0.58)';
  ctx.lineWidth = 3;
  for (let p = 0; p <= size; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Subtle bevel highlight next to joints
  ctx.strokeStyle = 'rgba(220, 226, 234, 0.22)';
  ctx.lineWidth = 1.5;
  for (let p = 3; p < size; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy, 4, 6);
}

export function createRoadArrowTexture(
  variant: 'straight' | 'leftFuel' | 'rightExit' | 'dieselBay',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (variant === 'straight') {
    ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
    // Stem
    ctx.fillRect(224, 210, 64, 240);
    // Arrowhead pointing UP (-Z when placed flat)
    ctx.beginPath();
    ctx.moveTo(256, 48);
    ctx.lineTo(132, 222);
    ctx.lineTo(380, 222);
    ctx.closePath();
    ctx.fill();
  } else if (variant === 'leftFuel') {
    // Glowing amber-white curved left exit arrow + FUEL text
    ctx.fillStyle = 'rgba(250, 204, 21, 0.95)';
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.95)';
    ctx.lineWidth = 54;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(310, 450);
    ctx.quadraticCurveTo(310, 260, 178, 175);
    ctx.stroke();

    // Diagonal left arrowhead
    ctx.beginPath();
    ctx.moveTo(86, 118);
    ctx.lineTo(232, 110);
    ctx.lineTo(148, 252);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.font = 'bold 74px "Chakra Petch", sans-serif';
    ctx.fillText('FUEL', 300, 472);
  } else if (variant === 'rightExit') {
    ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.94)';
    ctx.lineWidth = 52;
    ctx.beginPath();
    ctx.moveTo(200, 450);
    ctx.quadraticCurveTo(200, 260, 334, 175);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(426, 118);
    ctx.lineTo(280, 110);
    ctx.lineTo(364, 252);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(250, 204, 21, 0.96)';
    ctx.font = 'bold 68px "Chakra Petch", sans-serif';
    ctx.fillText('NH-3', 210, 472);
  } else {
    // Diesel Truck Bay stencil
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.92)';
    ctx.lineWidth = 14;
    ctx.strokeRect(36, 26, 440, 460);

    ctx.fillStyle = 'rgba(250, 204, 21, 0.95)';
    ctx.font = 'bold 74px "Chakra Petch", sans-serif';
    ctx.fillText('DIESEL', 256, 155);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.font = 'bold 54px "Chakra Petch", sans-serif';
    ctx.fillText('TRUCK BAY', 256, 250);
    ctx.fillStyle = 'rgba(34, 197, 94, 0.96)';
    ctx.font = 'bold 48px "Chakra Petch", sans-serif';
    ctx.fillText('STOP HERE', 256, 365);
  }

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy);
}

export function createCurbTexture(maxAnisotropy: number, yellowBlack = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const colA = yellowBlack ? '#facc15' : '#f1f5f9';
  const colB = '#18181b';

  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? colA : colB;
    ctx.fillRect(i * 64, 0, 64, 64);
  }
  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy, 12, 1);
}

export function createLuxuryPlateTexture(
  regText: string,
  commercialYellow = false,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = commercialYellow ? '#facc15' : '#f8fafc';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);

  // Indian HSRP blue IND strip on left
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(4, 4, 34, 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('IND', 21, 44);
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(21, 20, 6, 0, Math.PI * 2);
  ctx.fill();

  // Crisp embossed registration characters
  ctx.fillStyle = '#090d16';
  ctx.font = 'bold 28px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(regText, 146, 34);

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy);
}

export function createCoachLiveryTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  // Pearl white / silver metallic luxury coach body
  const grad = ctx.createLinearGradient(0, 0, 0, 384);
  grad.addColorStop(0, '#f1f5f9');
  grad.addColorStop(0.58, '#e2e8f0');
  grad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 384);

  // Dark panoramic tinted glass band along upper deck
  ctx.fillStyle = '#09111f';
  ctx.fillRect(28, 34, 968, 138);
  // Subtle glass reflection diagonal sheen
  const sheen = ctx.createLinearGradient(0, 34, 1024, 172);
  sheen.addColorStop(0, 'rgba(148,163,184,0.06)');
  sheen.addColorStop(0.35, 'rgba(226,232,240,0.22)');
  sheen.addColorStop(0.5, 'rgba(56,189,248,0.08)');
  sheen.addColorStop(1, 'rgba(226,232,240,0.16)');
  ctx.fillStyle = sheen;
  ctx.fillRect(28, 34, 968, 138);

  // Window mullions & subtle interior headrest silhouettes
  for (let x = 148; x < 960; x += 112) {
    ctx.fillStyle = '#04070d';
    ctx.fillRect(x, 34, 8, 138);
    // Warm luxury interior headrests visible behind glass
    ctx.fillStyle = 'rgba(180, 145, 95, 0.28)';
    ctx.fillRect(x - 86, 106, 26, 44);
    ctx.fillRect(x - 44, 106, 26, 44);
  }

  // Sweeping royal navy + metallic gold ribbon wave below windows
  ctx.fillStyle = '#0f294a';
  ctx.beginPath();
  ctx.moveTo(0, 184);
  ctx.bezierCurveTo(320, 176, 680, 224, 1024, 194);
  ctx.lineTo(1024, 264);
  ctx.bezierCurveTo(680, 286, 320, 236, 0, 250);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.moveTo(0, 250);
  ctx.bezierCurveTo(320, 236, 680, 286, 1024, 264);
  ctx.lineTo(1024, 278);
  ctx.bezierCurveTo(680, 300, 320, 250, 0, 264);
  ctx.closePath();
  ctx.fill();

  // Luggage compartment panel seams
  ctx.strokeStyle = 'rgba(15,23,42,0.28)';
  ctx.lineWidth = 3;
  for (let x = 180; x <= 840; x += 165) {
    ctx.beginPath();
    ctx.moveTo(x, 268);
    ctx.lineTo(x, 376);
    ctx.stroke();
  }

  // Executive Coach Typography
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HIMALAYA ROYAL COACH  ·  MULTI-AXLE AC', 512, 224);

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy);
}

export function createTrafficCargoTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Metallic slate-blue modern container panel
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 512, 256);

  // Corrugated steel vertical ribs
  for (let x = 0; x < 512; x += 16) {
    ctx.fillStyle = 'rgba(15,23,42,0.08)';
    ctx.fillRect(x, 0, 5, 256);
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.fillRect(x + 5, 0, 3, 256);
  }

  // Deep navy logistics band + amber stripe
  ctx.fillStyle = '#1e3a5f';
  ctx.fillRect(0, 146, 512, 66);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 212, 512, 14);

  // Reflective conspicuity tape
  for (let x = 12; x < 500; x += 32) {
    ctx.fillStyle = x % 64 === 12 ? '#ef4444' : '#ffffff';
    ctx.fillRect(x, 232, 22, 8);
  }

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 42px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BHARAT FREIGHT', 256, 78);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 22px "JetBrains Mono", monospace';
  ctx.fillText('EXPRESS LOGISTICS · NATIONAL PERMIT', 256, 179);

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy);
}

export function createMountainBusLiveryTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8f5ec';
  ctx.fillRect(0, 0, 1024, 384);

  // Tinted mountain passenger windows band
  ctx.fillStyle = '#0c1626';
  ctx.fillRect(26, 36, 972, 132);
  const sheen = ctx.createLinearGradient(0, 36, 1024, 168);
  sheen.addColorStop(0, 'rgba(255,255,255,0.05)');
  sheen.addColorStop(0.45, 'rgba(226,232,240,0.22)');
  sheen.addColorStop(1, 'rgba(255,255,255,0.08)');
  ctx.fillStyle = sheen;
  ctx.fillRect(26, 36, 972, 132);

  for (let x = 132; x < 960; x += 106) {
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(x, 36, 7, 132);
    ctx.fillStyle = 'rgba(217, 119, 6, 0.25)';
    ctx.fillRect(x - 76, 104, 24, 44);
    ctx.fillRect(x - 40, 104, 24, 44);
  }

  // Indian State Transport crimson + saffron-gold highway livery
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, 178, 1024, 82);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 260, 1024, 22);
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(0, 282, 1024, 28);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 310, 1024, 74);

  for (let x = 20; x < 1004; x += 48) {
    ctx.fillStyle = x % 96 === 20 ? '#ef4444' : '#ffffff';
    ctx.fillRect(x, 356, 30, 10);
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 38px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HIMACHAL EXPRESS  ·  HRTC DELUXE', 512, 219);

  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 18px "JetBrains Mono", monospace';
  ctx.fillText('MANALI — SHIMLA — DEVPRAYAG  |  NH-3 MOUNTAIN SERVICE', 512, 296);

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy);
}

export function createChevronBoardTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 242);

  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.moveTo(56, 36);
  ctx.lineTo(132, 36);
  ctx.lineTo(212, 128);
  ctx.lineTo(132, 220);
  ctx.lineTo(56, 220);
  ctx.lineTo(136, 128);
  ctx.closePath();
  ctx.fill();

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAnisotropy);
}

export function createWaterfallTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, 'rgba(186, 230, 253, 0.05)');
  grad.addColorStop(0.18, 'rgba(186, 230, 253, 0.72)');
  grad.addColorStop(0.5, 'rgba(240, 249, 255, 0.94)');
  grad.addColorStop(0.82, 'rgba(186, 230, 253, 0.72)');
  grad.addColorStop(1, 'rgba(186, 230, 253, 0.05)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  for (let i = 0; i < 160; i++) {
    const x = 22 + ((i * 53) % 212);
    const y = (i * 97) % 512;
    const h = 44 + (i % 5) * 26;
    const w = 3 + (i % 5) * 2;
    const bright = i % 3 === 0 ? 'rgba(255,255,255,0.75)' : 'rgba(125,211,252,0.52)';
    ctx.fillStyle = bright;
    ctx.fillRect(x, y, w, h);
    if (y + h > 512) {
      ctx.fillRect(x, 0, w, y + h - 512);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2.5);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createTunnelVaultTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#3c424b';
  ctx.fillRect(0, 0, 512, 512);

  const crownGrad = ctx.createLinearGradient(0, 0, 512, 0);
  crownGrad.addColorStop(0.0, '#64748b');
  crownGrad.addColorStop(0.14, '#525b68');
  crownGrad.addColorStop(0.5, '#2b3038');
  crownGrad.addColorStop(0.86, '#525b68');
  crownGrad.addColorStop(1.0, '#64748b');
  ctx.fillStyle = crownGrad;
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 62, 512);
  ctx.fillRect(450, 0, 62, 512);

  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(24, 0, 12, 512);
  ctx.fillRect(476, 0, 12, 512);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(0, y, 512, 5);
  }
  for (let i = 0; i < 6500; i++) {
    const x = (i * 83) % 512;
    const y = (i * 197) % 512;
    const v = 50 + ((i * 29) % 45);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.22)`;
    ctx.fillRect(x, y, 3, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}



