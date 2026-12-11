/**
 * AI Service — Google Gemini for classification, spam detection, text
 * embeddings and before/after resolution comparison.
 *
 * Everything degrades gracefully when GEMINI_API_KEY is unset (or on any API
 * error): classification falls back to category `other` / severity 3, embeddings
 * return null, and resolution comparison returns an empty result. Get a free key
 * at https://aistudio.google.com/app/apikey.
 */

const logger = require('../config/logger');
const { fetchImageBuffer } = require('../utils/fetchImage');

const VALID_CATEGORIES = ['pothole', 'garbage', 'water_leak', 'streetlight', 'other'];

const GEN_MODEL = () => process.env.GEMINI_MODEL || 'gemini-2.0-flash';
const EMBED_MODEL = () => process.env.GEMINI_EMBED_MODEL || 'text-embedding-004';
const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

const hasKey = () => !!process.env.GEMINI_API_KEY;

// Extract the first text part from a generateContent response.
const extractText = (data) => {
  try {
    return data.candidates[0].content.parts[0].text.trim();
  } catch {
    return '';
  }
};

// Parse a JSON object out of a model response (tolerates ```json fences).
const parseJson = (text) => {
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch {
        return null;
      }
    }
    return null;
  }
};

const callGenerate = async (parts) => {
  const url = `${API_BASE}/${GEN_MODEL()}:generateContent?key=${process.env.GEMINI_API_KEY}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 400, responseMimeType: 'application/json' }
    })
  });
  if (!response.ok) {
    const errText = await response.text();
    logger.error({ status: response.status, body: errText }, 'Gemini generate non-OK');
    return null;
  }
  return parseJson(extractText(await response.json()));
};

/**
 * Classify a complaint. When an image buffer is supplied the model runs
 * multimodally and also flags spam / irrelevant photos.
 *
 * @param {string} title
 * @param {string} description
 * @param {Buffer|null} imageBuffer
 * @param {string} [mimeType]
 */
const classifyComplaint = async (title, description, imageBuffer = null, mimeType = 'image/jpeg') => {
  const fallback = {
    category: 'other',
    severity: 3,
    severityReason: 'Default severity assigned (AI classification unavailable)',
    isSpam: false,
    spamReason: '',
    priorityNote: 'Please review manually'
  };

  if (!hasKey()) {
    logger.warn('GEMINI_API_KEY is not set; skipping AI classification');
    return fallback;
  }

  const promptText = `You are a civic issue classifier. Analyze this complaint and respond ONLY with a valid JSON object, no markdown.
${imageBuffer ? 'An image is attached. Judge whether it actually depicts a civic issue. If it is a selfie, meme, blank, screenshot or otherwise irrelevant, set "isSpam" to true.' : ''}
Complaint title: ${title}
Complaint description: ${description}
Respond with exactly this JSON structure:
{
  "category": "pothole" | "garbage" | "water_leak" | "streetlight" | "other",
  "severity": 1-5,
  "severityReason": "one sentence",
  "isSpam": false,
  "spamReason": "one sentence if spam else empty",
  "priorityNote": "one sentence for admin"
}`;

  const parts = [{ text: promptText }];
  if (imageBuffer) {
    parts.push({ inline_data: { mime_type: mimeType, data: imageBuffer.toString('base64') } });
  }

  try {
    const parsed = await callGenerate(parts);
    if (!parsed) return fallback;

    const category = VALID_CATEGORIES.includes(parsed.category) ? parsed.category : 'other';
    let severity = parseInt(parsed.severity, 10);
    if (Number.isNaN(severity) || severity < 1 || severity > 5) severity = 3;

    return {
      category,
      severity,
      severityReason: typeof parsed.severityReason === 'string' ? parsed.severityReason : '',
      isSpam: !!parsed.isSpam,
      spamReason: typeof parsed.spamReason === 'string' ? parsed.spamReason : '',
      priorityNote: typeof parsed.priorityNote === 'string' ? parsed.priorityNote : ''
    };
  } catch (err) {
    logger.error({ err }, 'AI classification error');
    return fallback;
  }
};

/**
 * Embed text for similarity comparison. Returns a number[] or null on failure /
 * missing key (callers then fall back to geo-only duplicate detection).
 */
const embedText = async (text) => {
  if (!hasKey() || !text) return null;
  try {
    const url = `${API_BASE}/${EMBED_MODEL()}:embedContent?key=${process.env.GEMINI_API_KEY}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: { parts: [{ text }] } })
    });
    if (!response.ok) {
      logger.error({ status: response.status }, 'Gemini embed non-OK');
      return null;
    }
    const data = await response.json();
    const values = data && data.embedding && data.embedding.values;
    return Array.isArray(values) ? values : null;
  } catch (err) {
    logger.error({ err }, 'Embedding error');
    return null;
  }
};

/**
 * Compare a before (original) and after (proof) photo to judge whether the
 * issue looks resolved. Returns { resolved, confidence, note }; nulls when
 * unavailable.
 */
const compareResolution = async (beforeUrl, afterUrl) => {
  const empty = { resolved: null, confidence: null, note: '' };
  if (!hasKey() || !beforeUrl || !afterUrl) return empty;

  try {
    const [before, after] = await Promise.all([
      fetchImageBuffer(beforeUrl),
      fetchImageBuffer(afterUrl)
    ]);
    const parts = [
      {
        text: `You verify civic issue resolutions. The first image is BEFORE, the second is AFTER repair. Respond ONLY with JSON: {"resolved": true|false, "confidence": 0-1, "note": "one sentence"}.`
      },
      { inline_data: { mime_type: 'image/jpeg', data: before.toString('base64') } },
      { inline_data: { mime_type: 'image/jpeg', data: after.toString('base64') } }
    ];
    const parsed = await callGenerate(parts);
    if (!parsed) return empty;
    return {
      resolved: typeof parsed.resolved === 'boolean' ? parsed.resolved : null,
      confidence: typeof parsed.confidence === 'number' ? parsed.confidence : null,
      note: typeof parsed.note === 'string' ? parsed.note : ''
    };
  } catch (err) {
    logger.error({ err }, 'Resolution comparison error');
    return empty;
  }
};

module.exports = { classifyComplaint, embedText, compareResolution };
