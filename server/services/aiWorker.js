const Complaint = require('../models/Complaint');
const { classifyComplaint, embedText } = require('./aiService');
const { hashImage } = require('./perceptualHash');
const { findDuplicate } = require('./duplicateService');
const { routeComplaint } = require('./routingService');
const { writeAudit } = require('./auditService');
const { fetchImageBuffer } = require('../utils/fetchImage');
const logger = require('../config/logger');

/**
 * Background processing for one complaint: multimodal classify + spam check →
 * text embedding + perceptual hash → multi-signal duplicate detection → routing.
 * Idempotent-ish: skips complaints already `done`. On error marks `failed` so
 * the sweep retries.
 */
const processComplaint = async (complaintId) => {
  // Atomically claim the job so concurrent runs (submit's setImmediate + the
  // sweep, or overlapping sweeps) can't double-process the same complaint.
  const complaint = await Complaint.findOneAndUpdate(
    { _id: complaintId, aiStatus: { $in: ['queued', 'failed'] } },
    { $set: { aiStatus: 'processing' } },
    { new: true }
  ).select('+embedding');
  if (!complaint) return null;

  try {
    // Fetch the photo once (worker runs after the upload buffer is gone).
    let imageBuffer = null;
    if (complaint.imageUrl) {
      try {
        imageBuffer = await fetchImageBuffer(complaint.imageUrl);
      } catch (err) {
        logger.warn({ err, complaint: complaintId }, 'Could not fetch complaint image');
      }
    }

    // 1. Classify (multimodal when an image is available) + spam check.
    const ai = await classifyComplaint(complaint.title, complaint.description, imageBuffer);
    if (complaint.autoCategory) complaint.category = ai.category;
    complaint.severity = ai.severity;
    complaint.severityReason = ai.severityReason;
    complaint.priorityNote = ai.priorityNote;
    complaint.isSpam = !!ai.isSpam;
    complaint.spamReason = ai.spamReason || '';

    // 2. Embedding + perceptual hash (best-effort).
    const embedding = await embedText(`${complaint.title}\n${complaint.description}`);
    if (embedding) complaint.embedding = embedding;
    if (imageBuffer) {
      try {
        complaint.imageHash = await hashImage(imageBuffer);
      } catch (err) {
        logger.warn({ err, complaint: complaintId }, 'Perceptual hashing failed');
      }
    }

    // 3. Duplicate detection (skip spam).
    if (!complaint.isSpam) {
      const dup = await findDuplicate(complaint, {
        embedding: complaint.embedding,
        imageHash: complaint.imageHash
      });
      if (dup) {
        complaint.isDuplicate = true;
        complaint.parentComplaintId = dup.parent._id;
        complaint.duplicateScore = dup.score;
      }
    }

    complaint.aiProcessed = true;
    complaint.aiStatus = 'done';
    await complaint.save();

    // Keep the parent's upvotes/upvotedBy consistent (atomic) for duplicates.
    if (complaint.isDuplicate && complaint.parentComplaintId) {
      await Complaint.updateOne({ _id: complaint.parentComplaintId }, [
        { $set: { upvotedBy: { $setUnion: ['$upvotedBy', [complaint.reportedBy]] } } },
        { $set: { upvotes: { $size: '$upvotedBy' } } }
      ]);
    }

    // 4. Route (skip spam and duplicates). routeComplaint saves + audits itself.
    if (!complaint.isSpam && !complaint.isDuplicate) {
      await routeComplaint(complaint);
    }

    await writeAudit({
      action: 'ai_processed',
      complaint: complaint._id,
      meta: {
        category: complaint.category,
        isSpam: complaint.isSpam,
        isDuplicate: complaint.isDuplicate,
        duplicateScore: complaint.duplicateScore
      }
    });

    return complaint;
  } catch (err) {
    logger.error({ err, complaint: complaintId }, 'AI processing failed');
    await Complaint.updateOne({ _id: complaintId }, { $set: { aiStatus: 'failed' } });
    return null;
  }
};

/** Process a batch of queued/failed complaints (safety-net sweep). */
const processQueued = async (limit = 10) => {
  const docs = await Complaint.find({ aiStatus: { $in: ['queued', 'failed'] } })
    .select('_id')
    .limit(limit);
  for (const d of docs) {
    // eslint-disable-next-line no-await-in-loop
    await processComplaint(d._id);
  }
  return docs.length;
};

/** Start the in-process AI sweep (server entrypoint only). */
const startAiScheduler = () => {
  const intervalMs = parseInt(process.env.AI_SWEEP_INTERVAL_MS || '15000', 10);
  logger.info(`AI worker scheduler started (every ${intervalMs}ms)`);
  const timer = setInterval(() => {
    processQueued().catch((err) => logger.error({ err }, 'AI sweep failed'));
  }, intervalMs);
  if (timer.unref) timer.unref();
  return timer;
};

module.exports = { processComplaint, processQueued, startAiScheduler };
