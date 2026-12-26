import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.resolve('public/icons');
fs.mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(size, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * size * 4, (y + 1) * size * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 6 });

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, min = 0, max = 1) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mixColor(c1, c2, t) {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
    Math.round(lerp(c1[3], c2[3], t)),
  ];
}

function blendOver(dst, src) {
  const sa = src[3] / 255;
  const da = dst[3] / 255;
  const oa = sa + da * (1 - sa);
  if (oa <= 0) return [0, 0, 0, 0];
  return [
    Math.round((src[0] * sa + dst[0] * da * (1 - sa)) / oa),
    Math.round((src[1] * sa + dst[1] * da * (1 - sa)) / oa),
    Math.round((src[2] * sa + dst[2] * da * (1 - sa)) / oa),
    Math.round(oa * 255),
  ];
}

function hexSDF(px, py, r) {
  const kx = -0.866025404;
  const ky = 0.5;
  const kz = 0.577350269;
  let x = Math.abs(px);
  let y = Math.abs(py);
  const dot = 2.0 * Math.min(kx * x + ky * y, 0.0);
  x -= dot * kx;
  y -= dot * ky;
  x -= clamp(x, -kz * r, kz * r);
  y -= r;
  return Math.hypot(x, y) * Math.sign(y);
}

function renderIcon(size, maskable = false) {
  const buf = Buffer.alloc(size * size * 4);
  const scale = maskable ? 0.78 : 0.94;
  const center = size / 2;
  const goldLight = [253, 230, 138, 255];
  const goldDark = [180, 83, 9, 255];
  const bgTop = [23, 45, 110, 255];
  const bgMid = [11, 23, 60, 255];
  const bgEdge = [5, 10, 28, 255];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5 - center) / (size * 0.5);
      const ny = (y + 0.5 - center) / (size * 0.5);

      // Rounded rect mask for non-maskable icons
      let cornerAlpha = 1;
      if (!maskable) {
        const cr = 0.22;
        const qx = Math.abs(nx) - (1 - cr);
        const qy = Math.abs(ny) - (1 - cr);
        const sd = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - cr;
        cornerAlpha = clamp(1 - sd * size * 0.5, 0, 1);
      }

      if (cornerAlpha <= 0) continue;

      // Radial background
      const dist = Math.hypot(nx, ny + 0.12);
      let col = dist < 0.65
        ? mixColor(bgTop, bgMid, dist / 0.65)
        : mixColor(bgMid, bgEdge, clamp((dist - 0.65) / 0.65, 0, 1));

      const sx = nx / scale;
      const sy = ny / scale;

      // Outer subtle gold ring
      const outerRing = Math.abs(Math.hypot(sx, sy) - 0.84) - 0.012;
      if (outerRing < 0.015) {
        const a = clamp(1 - (outerRing + 0.005) / 0.02, 0, 1) * 0.38;
        col = blendOver(col, [251, 191, 36, Math.round(a * 255)]);
      }

      // Hexagon frame (rotated 90deg)
      const hOuter = hexSDF(sy, sx, 0.64);
      if (hOuter < 0.015) {
        const a = clamp(1 - hOuter / 0.015, 0, 1);
        const hexFill = [13, 29, 74, Math.round(a * 255)];
        col = blendOver(col, hexFill);

        // Inner royal facet
        const hInner = hexSDF(sy, sx, 0.52);
        if (hInner < 0.015) {
          const ia = clamp(1 - hInner / 0.015, 0, 1);
          col = blendOver(col, [37, 99, 235, Math.round(ia * 60)]);
        }

        // Gold border along hexagon edge
        const borderDist = Math.abs(hOuter + 0.018) - 0.022;
        if (borderDist < 0.012) {
          const ba = clamp(1 - borderDist / 0.012, 0, 1);
          const gt = clamp((sx + sy + 1.2) / 2.4, 0, 1);
          const g = mixColor(goldLight, goldDark, gt);
          g[3] = Math.round(ba * 255);
          col = blendOver(col, g);
        }
      }

      // Two interlinked "minds" circles (left and right)
      const leftDist = Math.hypot(sx + 0.22, sy);
      const rightDist = Math.hypot(sx - 0.22, sy);
      const drawRing = (d) => {
        if (d < 0.23) {
          const fillA = clamp(1 - (d - 0.19) / 0.02, 0, 1);
          col = blendOver(col, [9, 21, 56, Math.round(fillA * 225)]);
        }
        const ringSd = Math.abs(d - 0.21) - 0.036;
        if (ringSd < 0.012) {
          const ra = clamp(1 - ringSd / 0.012, 0, 1);
          const gt = clamp((sx + sy + 0.8) / 1.6, 0, 1);
          const g = mixColor(goldLight, goldDark, gt);
          g[3] = Math.round(ra * 255);
          col = blendOver(col, g);
        }
      };
      drawRing(leftDist);
      drawRing(rightDist);

      // Center bonding diamond spark
      const dDiamond = Math.abs(sx) * 1.15 + Math.abs(sy) * 0.8 - 0.13;
      if (dDiamond < 0.012) {
        const da = clamp(1 - dDiamond / 0.012, 0, 1);
        const g = mixColor(goldLight, [245, 158, 11, 255], clamp((sy + 0.14) / 0.28, 0, 1));
        g[3] = Math.round(da * 255);
        col = blendOver(col, g);
      }

      // Top four-point sparkle
      const spX = Math.abs(sx);
      const spY = Math.abs(sy + 0.37);
      const sparkle = Math.min(spX * 3.8 + spY, spY * 3.8 + spX) - 0.13;
      if (sparkle < 0.012) {
        const sa = clamp(1 - sparkle / 0.012, 0, 1);
        col = blendOver(col, [254, 243, 199, Math.round(sa * 255)]);
      }

      // Bottom four-point sparkle
      const bsX = Math.abs(sx);
      const bsY = Math.abs(sy - 0.37);
      const bSparkle = Math.min(bsX * 3.8 + bsY, bsY * 3.8 + bsX) - 0.09;
      if (bSparkle < 0.012) {
        const sa = clamp(1 - bSparkle / 0.012, 0, 1);
        col = blendOver(col, [251, 191, 36, Math.round(sa * 240)]);
      }

      col[3] = Math.round(col[3] * cornerAlpha);
      const idx = (y * size + x) * 4;
      buf[idx] = col[0];
      buf[idx + 1] = col[1];
      buf[idx + 2] = col[2];
      buf[idx + 3] = col[3];
    }
  }
  return encodePNG(size, buf);
}

fs.writeFileSync(path.join(outDir, 'icon-192.png'), renderIcon(192, false));
fs.writeFileSync(path.join(outDir, 'icon-512.png'), renderIcon(512, false));
fs.writeFileSync(path.join(outDir, 'icon-maskable-512.png'), renderIcon(512, true));
console.log('Generated QuizBond PWA icons in public/icons/');
