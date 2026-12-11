const sharp = require('sharp');
const { hashImage, hammingDistance } = require('../services/perceptualHash');

// Build a 16x16 two-tone image split either vertically or horizontally.
const halves = (orientation) => {
  const w = 16;
  const h = 16;
  const buf = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 3;
      const on = orientation === 'vertical' ? x < w / 2 : y < h / 2;
      const v = on ? 0 : 255;
      buf[i] = v;
      buf[i + 1] = v;
      buf[i + 2] = v;
    }
  }
  return sharp(buf, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
};

describe('perceptualHash', () => {
  it('produces a stable 16-char hex hash for the same image', async () => {
    const img = await halves('vertical');
    const a = await hashImage(img);
    const b = await hashImage(img);
    expect(a).toBe(b);
    expect(a).toHaveLength(16);
  });

  it('gives distance 0 for identical hashes', async () => {
    const img = await halves('vertical');
    const hash = await hashImage(img);
    expect(hammingDistance(hash, hash)).toBe(0);
  });

  it('gives a large distance for structurally different images', async () => {
    const vertical = await hashImage(await halves('vertical'));
    const horizontal = await hashImage(await halves('horizontal'));
    expect(hammingDistance(vertical, horizontal)).toBeGreaterThan(0);
  });

  it('returns Infinity when a hash is missing', () => {
    expect(hammingDistance('abcd', null)).toBe(Infinity);
    expect(hammingDistance(null, 'abcd')).toBe(Infinity);
  });
});
