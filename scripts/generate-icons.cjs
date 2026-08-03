"use strict";

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const { TAGS, TAG_MODULES } = require("../src/shared/core.js");

const ROOT = path.join(__dirname, "..");
const ASSETS = path.join(ROOT, "assets");
const LINUX_ICONS = path.join(ASSETS, "icons");
const ICON_SIZES = [16, 32, 48, 64, 128, 256, 512, 1024];

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuffer = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));
  return Buffer.concat([length, typeBuffer, data, checksum]);
}

function setPixel(pixels, size, x, y, color) {
  if (x < 0 || y < 0 || x >= size || y >= size) {
    return;
  }
  const offset = (y * size + x) * 4;
  pixels.set(color, offset);
}

function fillRoundedRect(pixels, size, left, top, right, bottom, radius, color) {
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const nearestX = Math.max(left + radius, Math.min(x, right - radius - 1));
      const nearestY = Math.max(top + radius, Math.min(y, bottom - radius - 1));
      const distanceX = x - nearestX;
      const distanceY = y - nearestY;
      if (distanceX * distanceX + distanceY * distanceY <= radius * radius) {
        setPixel(pixels, size, x, y, color);
      }
    }
  }
}

function scaled(value, size) {
  return Math.round(value * size / 1024);
}

function createRgbaIcon(size) {
  const pixels = new Uint8Array(size * size * 4);
  const teal = [8, 127, 114, 255];
  const white = [255, 255, 255, 255];
  const black = [17, 20, 22, 255];

  fillRoundedRect(
    pixels,
    size,
    scaled(36, size),
    scaled(36, size),
    scaled(988, size),
    scaled(988, size),
    Math.max(1, scaled(176, size)),
    teal
  );
  fillRoundedRect(
    pixels,
    size,
    scaled(132, size),
    scaled(132, size),
    scaled(892, size),
    scaled(892, size),
    Math.max(1, scaled(56, size)),
    white
  );

  const tagSize = 176;
  const gap = 38;
  const gridSize = tagSize * 3 + gap * 2;
  const gridStart = Math.round((1024 - gridSize) / 2);

  for (let tagRow = 0; tagRow < 3; tagRow += 1) {
    for (let tagCol = 0; tagCol < 3; tagCol += 1) {
      const tag = TAGS[tagRow * 3 + tagCol];
      const startX = gridStart + tagCol * (tagSize + gap);
      const startY = gridStart + tagRow * (tagSize + gap);

      for (let row = 0; row < TAG_MODULES; row += 1) {
        const bits = Number.parseInt(tag.slice(row * 2, row * 2 + 2), 16);
        for (let col = 0; col < TAG_MODULES; col += 1) {
          if ((bits & (1 << (7 - col))) === 0) {
            continue;
          }

          const left = scaled(startX + col * tagSize / TAG_MODULES, size);
          const top = scaled(startY + row * tagSize / TAG_MODULES, size);
          const right = scaled(startX + (col + 1) * tagSize / TAG_MODULES, size);
          const bottom = scaled(startY + (row + 1) * tagSize / TAG_MODULES, size);
          for (let y = top; y < Math.max(top + 1, bottom); y += 1) {
            for (let x = left; x < Math.max(left + 1, right); x += 1) {
              setPixel(pixels, size, x, y, black);
            }
          }
        }
      }
    }
  }

  return pixels;
}

function encodePng(size, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;

  const scanlines = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    const outputOffset = y * (size * 4 + 1);
    scanlines[outputOffset] = 0;
    Buffer.from(pixels.buffer, pixels.byteOffset + y * size * 4, size * 4)
      .copy(scanlines, outputOffset + 1);
  }

  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    pngChunk("IHDR", header),
    pngChunk("IDAT", zlib.deflateSync(scanlines, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0))
  ]);
}

function encodeIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);

  let offset = header.length + images.length * 16;
  const entries = images.map(({ size, png }) => {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    return entry;
  });

  return Buffer.concat([header, ...entries, ...images.map(({ png }) => png)]);
}

function icnsChunk(type, data) {
  const header = Buffer.alloc(8);
  header.write(type, 0, "ascii");
  header.writeUInt32BE(data.length + 8, 4);
  return Buffer.concat([header, data]);
}

function encodeIcns(imagesBySize) {
  const definitions = [
    ["icp4", 16],
    ["ic11", 32],
    ["icp5", 32],
    ["ic12", 64],
    ["icp6", 64],
    ["ic07", 128],
    ["ic13", 256],
    ["ic08", 256],
    ["ic14", 512],
    ["ic09", 512],
    ["ic10", 1024]
  ];
  const chunks = definitions.map(([type, size]) => icnsChunk(type, imagesBySize.get(size)));
  const length = 8 + chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const header = Buffer.alloc(8);
  header.write("icns", 0, "ascii");
  header.writeUInt32BE(length, 4);
  return Buffer.concat([header, ...chunks]);
}

fs.mkdirSync(LINUX_ICONS, { recursive: true });
const images = ICON_SIZES.map((size) => ({
  size,
  png: encodePng(size, createRgbaIcon(size))
}));
const imagesBySize = new Map(images.map(({ size, png }) => [size, png]));

for (const { size, png } of images) {
  fs.writeFileSync(path.join(LINUX_ICONS, `${size}x${size}.png`), png);
}
fs.writeFileSync(path.join(ASSETS, "icon.png"), imagesBySize.get(512));
fs.writeFileSync(
  path.join(ASSETS, "icon.ico"),
  encodeIco(images.filter(({ size }) => size <= 256))
);
fs.writeFileSync(path.join(ASSETS, "icon.icns"), encodeIcns(imagesBySize));
