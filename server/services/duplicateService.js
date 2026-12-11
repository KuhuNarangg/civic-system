const Complaint = require('../models/Complaint');
const { hammingDistance } = require('./perceptualHash');

// Geo gate + weighted text/image similarity. README design:
//   duplicate_score = 0.4·text_sim + 0.6·image_sim  (over available signals)
const GEO_RADIUS_M = 150;
const TEXT_WEIGHT = 0.4;
const IMAGE_WEIGHT = 0.6;
const HASH_BITS = 64;

const defaultThreshold = () => parseFloat(process.env.DUP_THRESHOLD || '0.7');

const cosineSimilarity = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
};

/**
 * Combine the available signals between a target and candidate into a single
 * score in [0,1]. Returns { score: null } when there are no content signals
 * (caller then falls back to geo-only matching).
 */
const scorePair = (target, candidate) => {
  const textSim =
    target.embedding && candidate.embedding
      ? cosineSimilarity(target.embedding, candidate.embedding)
      : null;

  const dist =
    target.imageHash && candidate.imageHash
      ? hammingDistance(target.imageHash, candidate.imageHash)
      : Infinity;
  const imageSim = Number.isFinite(dist) ? 1 - dist / HASH_BITS : null;

  let num = 0;
  let den = 0;
  if (textSim !== null) {
    num += TEXT_WEIGHT * textSim;
    den += TEXT_WEIGHT;
  }
  if (imageSim !== null) {
    num += IMAGE_WEIGHT * imageSim;
    den += IMAGE_WEIGHT;
  }
  if (den === 0) return { score: null, textSim, imageSim };
  return { score: num / den, textSim, imageSim };
};

// Active same-category complaints within GEO_RADIUS_M of the target.
const findCandidates = (complaint) => {
  const [lng, lat] = complaint.location.coordinates;
  return Complaint.find({
    location: {
      $nearSphere: { $geometry: { type: 'Point', coordinates: [lng, lat] }, $maxDistance: GEO_RADIUS_M }
    },
    category: complaint.category,
    status: { $nin: ['resolved', 'rejected'] },
    _id: { $ne: complaint._id }
  })
    .select('+embedding')
    .limit(20);
};

/**
 * Find the best duplicate parent for `complaint`.
 * `signals` carries the target's embedding/imageHash (which may not be persisted
 * on the doc yet). Falls back to geo-only matching when no content signals exist.
 *
 * @returns {Promise<{ parent: Complaint, score: number } | null>}
 */
const findDuplicate = async (complaint, signals = {}, threshold = defaultThreshold()) => {
  const candidates = await findCandidates(complaint);
  if (candidates.length === 0) return null;

  const target = {
    embedding: signals.embedding || complaint.embedding,
    imageHash: signals.imageHash || complaint.imageHash
  };

  let best = null;
  let geoOnly = null;

  for (const candidate of candidates) {
    const { score } = scorePair(target, candidate);
    if (score === null) {
      // No content signals — remember the nearest as a geo-only fallback.
      if (!geoOnly) geoOnly = { parent: candidate, score: 1 };
      continue;
    }
    if (score >= threshold && (!best || score > best.score)) {
      best = { parent: candidate, score };
    }
  }

  return best || geoOnly;
};

module.exports = {
  cosineSimilarity,
  scorePair,
  findCandidates,
  findDuplicate,
  GEO_RADIUS_M,
  TEXT_WEIGHT,
  IMAGE_WEIGHT
};
