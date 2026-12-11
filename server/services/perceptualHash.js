const sharp = require('sharp');

// Average-hash (aHash): downscale to 8x8 grayscale, then set each bit to 1 when
// the pixel is >= the mean. Produces a 64-bit hash rendered as 16 hex chars.
const HASH_SIDE = 8;

/**
 * @param {Buffer} buffer  encoded image bytes
 * @returns {Promise<string>} 16-char hex hash
 */
const hashImage = async (buffer) => {
  const pixels = await sharp(buffer)
    .grayscale()
    .resize(HASH_SIDE, HASH_SIDE, { fit: 'fill' })
    .raw()
    .toBuffer();

  const avg = pixels.reduce((sum, v) => sum + v, 0) / pixels.length;

  let bits = '';
  for (let i = 0; i < pixels.length; i += 1) {
    bits += pixels[i] >= avg ? '1' : '0';
  }

  let hex = '';
  for (let i = 0; i < bits.length; i += 4) {
    hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  }
  return hex;
};

/**
 * Hamming distance (0–64) between two hex hashes of equal length. Returns
 * Infinity when either is missing or lengths differ.
 */
const hammingDistance = (a, b) => {
  if (!a || !b || a.length !== b.length) return Infinity;
  let distance = 0;
  for (let i = 0; i < a.length; i += 1) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) {
      distance += x & 1;
      x >>= 1;
    }
  }
  return distance;
};

module.exports = { hashImage, hammingDistance, HASH_SIDE };
