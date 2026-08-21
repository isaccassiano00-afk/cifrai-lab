import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
  }
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const name = Buffer.from(type)
  const length = Buffer.alloc(4)
  const checksum = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])))
  return Buffer.concat([length, name, data, checksum])
}

function insideRoundedRect(x, y, left, top, width, height, radius) {
  const nearestX = Math.max(left + radius, Math.min(x, left + width - radius))
  const nearestY = Math.max(top + radius, Math.min(y, top + height - radius))
  return (x - nearestX) ** 2 + (y - nearestY) ** 2 <= radius ** 2
}

function createIcon(size) {
  const rows = Buffer.alloc((size * 4 + 1) * size)
  const scale = size / 512
  const colors = { background: [10, 15, 28], panel: [17, 25, 41], accent: [88, 228, 208] }
  const bars = [[172, 220, 24, 72], [220, 166, 24, 180], [268, 194, 24, 124], [316, 232, 24, 48]]
  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (size * 4 + 1)
    rows[rowStart] = 0
    for (let x = 0; x < size; x += 1) {
      const base = rowStart + 1 + x * 4
      const logicalX = x / scale
      const logicalY = y / scale
      let color = colors.background
      if (insideRoundedRect(logicalX, logicalY, 92, 92, 328, 328, 88)) color = colors.panel
      for (const [left, top, width, height] of bars) {
        if (insideRoundedRect(logicalX, logicalY, left, top, width, height, 12)) color = colors.accent
      }
      rows[base] = color[0]
      rows[base + 1] = color[1]
      rows[base + 2] = color[2]
      rows[base + 3] = 255
    }
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8
  header[9] = 6
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  return Buffer.concat([signature, chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}

for (const size of [192, 512]) writeFileSync(`public/icons/icon-${size}.png`, createIcon(size))
