/**
 * Evaluation harness (Phase 3). Measures:
 *   - category classification accuracy
 *   - duplicate-detection precision/recall: geo-only baseline vs multi-signal
 *
 * Needs GEMINI_API_KEY for real numbers (it calls the live classifier and
 * embeddings). Without a key it explains how to run and exits cleanly.
 *
 * Run:  cd server && npm run evaluate
 * Point at your own labelled file:  EVAL_DATASET=/path/to/data.json npm run evaluate
 */

const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const { classifyComplaint, embedText } = require('../services/aiService');
const { cosineSimilarity } = require('../services/duplicateService');
const { accuracy, binaryPRF } = require('../services/metrics');

const DATASET =
  process.env.EVAL_DATASET || path.resolve(__dirname, '..', '..', 'evaluation', 'dataset.sample.json');
const DUP_THRESHOLD = parseFloat(process.env.DUP_THRESHOLD || '0.7');

const pct = (x) => `${(x * 100).toFixed(1)}%`;

const run = async () => {
  if (!process.env.GEMINI_API_KEY) {
    console.log('ℹ GEMINI_API_KEY is not set — cannot compute real metrics.');
    console.log('  Set a key in server/.env and re-run:  npm run evaluate');
    process.exit(0);
  }
  if (!fs.existsSync(DATASET)) {
    console.error(`✗ Dataset not found: ${DATASET}`);
    process.exit(1);
  }

  const data = JSON.parse(fs.readFileSync(DATASET, 'utf8'));
  console.log(`Dataset: ${DATASET}`);
  console.log(`Complaints: ${data.complaints.length} · Duplicate pairs: ${data.duplicatePairs.length}\n`);

  // 1. Category accuracy
  const classItems = [];
  for (const c of data.complaints) {
    // eslint-disable-next-line no-await-in-loop
    const ai = await classifyComplaint(c.title, c.description);
    classItems.push({ predicted: ai.category, actual: c.category });
  }
  const catAcc = accuracy(classItems);

  // 2. Duplicate detection — baseline (same category) vs multi-signal (text embeddings)
  const baseline = [];
  const improved = [];
  for (const pair of data.duplicatePairs) {
    const sameCategory = pair.a.category === pair.b.category;
    baseline.push({ predicted: sameCategory, actual: pair.duplicate });

    // eslint-disable-next-line no-await-in-loop
    const [ea, eb] = await Promise.all([
      embedText(`${pair.a.title}\n${pair.a.description}`),
      embedText(`${pair.b.title}\n${pair.b.description}`)
    ]);
    const sim = ea && eb ? cosineSimilarity(ea, eb) : 0;
    improved.push({ predicted: sameCategory && sim >= DUP_THRESHOLD, actual: pair.duplicate });
  }

  const basePRF = binaryPRF(baseline);
  const impPRF = binaryPRF(improved);

  console.log('── Category classification ──');
  console.log(`  accuracy: ${pct(catAcc)}\n`);
  console.log('── Duplicate detection ──');
  console.log(`  geo-only baseline : P ${pct(basePRF.precision)}  R ${pct(basePRF.recall)}  F1 ${pct(basePRF.f1)}`);
  console.log(`  multi-signal      : P ${pct(impPRF.precision)}  R ${pct(impPRF.recall)}  F1 ${pct(impPRF.f1)}`);

  process.exit(0);
};

run().catch((err) => {
  console.error('✗ Evaluation failed:', err.message);
  process.exit(1);
});
