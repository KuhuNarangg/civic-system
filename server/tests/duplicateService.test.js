const Complaint = require('../models/Complaint');
const { cosineSimilarity, scorePair, findDuplicate } = require('../services/duplicateService');
const { makeUser } = require('./helpers');

const seed = async (reporter, overrides = {}) =>
  Complaint.create({
    title: 'Pothole',
    description: 'desc',
    category: 'pothole',
    status: 'in_review',
    location: { type: 'Point', coordinates: [77.59, 12.97] },
    reportedBy: reporter._id,
    ...overrides
  });

describe('duplicateService', () => {
  describe('cosineSimilarity', () => {
    it('is 1 for identical vectors and 0 for orthogonal', () => {
      expect(cosineSimilarity([1, 2, 3], [1, 2, 3])).toBeCloseTo(1);
      expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);
    });
    it('is 0 for mismatched/empty input', () => {
      expect(cosineSimilarity([1, 2], [1])).toBe(0);
      expect(cosineSimilarity([], [])).toBe(0);
    });
  });

  describe('scorePair', () => {
    it('weights text 0.4 and image 0.6 when both present', () => {
      const { score } = scorePair(
        { embedding: [1, 0], imageHash: '0000000000000000' },
        { embedding: [1, 0], imageHash: '0000000000000000' }
      );
      expect(score).toBeCloseTo(1); // both perfectly similar
    });
    it('returns null score when there are no content signals', () => {
      expect(scorePair({}, {}).score).toBeNull();
    });
  });

  describe('findDuplicate', () => {
    it('matches a near-identical nearby complaint above the threshold', async () => {
      const reporter = await makeUser();
      const parent = await seed(reporter, {
        embedding: [1, 0, 0],
        imageHash: 'ffffffffffffffff'
      });
      const target = await seed(reporter);

      const result = await findDuplicate(
        target,
        { embedding: [1, 0, 0], imageHash: 'ffffffffffffffff' },
        0.7
      );
      expect(result).not.toBeNull();
      expect(String(result.parent._id)).toBe(String(parent._id));
      expect(result.score).toBeGreaterThanOrEqual(0.7);
    });

    it('does not match a dissimilar complaint', async () => {
      const reporter = await makeUser();
      await seed(reporter, { embedding: [1, 0, 0], imageHash: '0000000000000000' });
      const target = await seed(reporter);

      const result = await findDuplicate(
        target,
        { embedding: [-1, 0, 0], imageHash: 'ffffffffffffffff' },
        0.7
      );
      expect(result).toBeNull();
    });

    it('falls back to geo-only matching when no content signals exist', async () => {
      const reporter = await makeUser();
      const parent = await seed(reporter);
      const target = await seed(reporter);

      const result = await findDuplicate(target, {}, 0.7);
      expect(result).not.toBeNull();
      expect(String(result.parent._id)).toBe(String(parent._id));
    });

    it('ignores complaints outside the geo radius', async () => {
      const reporter = await makeUser();
      await seed(reporter, { location: { type: 'Point', coordinates: [0, 0] } });
      const target = await seed(reporter);

      const result = await findDuplicate(target, {}, 0.7);
      expect(result).toBeNull();
    });
  });
});
