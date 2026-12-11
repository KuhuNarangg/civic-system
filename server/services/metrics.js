// Pure evaluation metrics. No I/O so they can be unit-tested directly and
// reused by scripts/evaluate.js.

/**
 * Classification accuracy.
 * @param {Array<{ predicted: string, actual: string }>} items
 */
const accuracy = (items) => {
  if (!items.length) return 0;
  const correct = items.filter((i) => i.predicted === i.actual).length;
  return correct / items.length;
};

/**
 * Precision / recall / F1 for a binary classifier.
 * @param {Array<{ predicted: boolean, actual: boolean }>} items
 */
const binaryPRF = (items) => {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  items.forEach((i) => {
    if (i.predicted && i.actual) tp += 1;
    else if (i.predicted && !i.actual) fp += 1;
    else if (!i.predicted && i.actual) fn += 1;
    else tn += 1;
  });
  const precision = tp + fp ? tp / (tp + fp) : 0;
  const recall = tp + fn ? tp / (tp + fn) : 0;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  return { precision, recall, f1, tp, fp, fn, tn };
};

module.exports = { accuracy, binaryPRF };
