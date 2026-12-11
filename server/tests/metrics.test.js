const { accuracy, binaryPRF } = require('../services/metrics');

describe('metrics', () => {
  describe('accuracy', () => {
    it('computes the fraction of correct labels', () => {
      expect(
        accuracy([
          { predicted: 'pothole', actual: 'pothole' },
          { predicted: 'garbage', actual: 'pothole' },
          { predicted: 'other', actual: 'other' },
          { predicted: 'other', actual: 'other' }
        ])
      ).toBeCloseTo(0.75);
    });
    it('is 0 for an empty set', () => {
      expect(accuracy([])).toBe(0);
    });
  });

  describe('binaryPRF', () => {
    it('computes precision, recall and F1', () => {
      // 2 TP, 1 FP, 1 FN → precision 2/3, recall 2/3, f1 2/3
      const res = binaryPRF([
        { predicted: true, actual: true },
        { predicted: true, actual: true },
        { predicted: true, actual: false },
        { predicted: false, actual: true },
        { predicted: false, actual: false }
      ]);
      expect(res.tp).toBe(2);
      expect(res.fp).toBe(1);
      expect(res.fn).toBe(1);
      expect(res.precision).toBeCloseTo(2 / 3);
      expect(res.recall).toBeCloseTo(2 / 3);
      expect(res.f1).toBeCloseTo(2 / 3);
    });
    it('handles no positive predictions', () => {
      const res = binaryPRF([{ predicted: false, actual: true }]);
      expect(res.precision).toBe(0);
      expect(res.recall).toBe(0);
      expect(res.f1).toBe(0);
    });
  });
});
