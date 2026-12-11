// Mock the image-processing + fetch dependencies locally (aiService is mocked
// globally in jest.setup). perceptualHash/fetchImage are NOT globally mocked so
// perceptualHash.test.js can exercise the real module.
jest.mock('../services/perceptualHash', () => ({
  hashImage: jest.fn().mockResolvedValue('ffffffffffffffff'),
  hammingDistance: jest.fn().mockReturnValue(0)
}));
jest.mock('../utils/fetchImage', () => ({
  fetchImageBuffer: jest.fn().mockResolvedValue(Buffer.from('fake-image'))
}));

const Complaint = require('../models/Complaint');
const Ward = require('../models/Ward');
const Department = require('../models/Department');
const AuditLog = require('../models/AuditLog');
const aiService = require('../services/aiService');
const { hashImage } = require('../services/perceptualHash');
const { fetchImageBuffer } = require('../utils/fetchImage');
const { processComplaint, processQueued } = require('../services/aiWorker');
const { makeUser } = require('./helpers');

const seedQueued = async (reporter, overrides = {}) =>
  Complaint.create({
    title: 'Pothole',
    description: 'big hole',
    category: 'other',
    autoCategory: true,
    status: 'pending',
    aiStatus: 'queued',
    location: { type: 'Point', coordinates: [77.59, 12.97] },
    reportedBy: reporter._id,
    ...overrides
  });

describe('aiWorker.processComplaint', () => {
  it('classifies, embeds and marks the complaint done', async () => {
    const reporter = await makeUser();
    const c = await seedQueued(reporter);

    await processComplaint(c._id);
    const done = await Complaint.findById(c._id).select('+embedding');

    expect(done.aiStatus).toBe('done');
    expect(done.aiProcessed).toBe(true);
    expect(done.category).toBe('pothole'); // from mocked classifier (autoCategory)
    expect(done.severity).toBe(4);
    expect(done.embedding).toEqual([0.1, 0.2, 0.3]);

    const audit = await AuditLog.findOne({ complaint: c._id, action: 'ai_processed' });
    expect(audit).not.toBeNull();
  });

  it('hashes the image when one is present', async () => {
    const reporter = await makeUser();
    const c = await seedQueued(reporter, { imageUrl: 'https://cdn.test/photo.jpg' });

    await processComplaint(c._id);
    const done = await Complaint.findById(c._id);

    expect(fetchImageBuffer).toHaveBeenCalledWith('https://cdn.test/photo.jpg');
    expect(hashImage).toHaveBeenCalled();
    expect(done.imageHash).toBe('ffffffffffffffff');
  });

  it('flags spam and does not route it', async () => {
    aiService.classifyComplaint.mockResolvedValueOnce({
      category: 'other',
      severity: 2,
      severityReason: 'x',
      isSpam: true,
      spamReason: 'selfie',
      priorityNote: 'review'
    });
    const reporter = await makeUser();
    const c = await seedQueued(reporter);

    await processComplaint(c._id);
    const done = await Complaint.findById(c._id);

    expect(done.isSpam).toBe(true);
    expect(done.spamReason).toBe('selfie');
    expect(done.status).toBe('pending'); // not routed
    expect(done.aiStatus).toBe('done');
  });

  it('routes a non-spam complaint inside a ward to an officer', async () => {
    const ward = await Ward.create({
      name: 'Central',
      code: 'W-C',
      city: 'Bengaluru',
      boundary: {
        type: 'Polygon',
        coordinates: [[[77.57, 12.95], [77.61, 12.95], [77.61, 12.99], [77.57, 12.99], [77.57, 12.95]]]
      }
    });
    const dept = await Department.create({ name: 'Roads', code: 'ROADS', categories: ['pothole'] });
    const officer = await makeUser({ role: 'officer', department: dept._id, wards: [ward._id] });
    const reporter = await makeUser();
    const c = await seedQueued(reporter);

    await processComplaint(c._id);
    const done = await Complaint.findById(c._id);

    expect(done.status).toBe('in_review');
    expect(String(done.assignedTo)).toBe(String(officer._id));
    expect(done.deadlineAt).toBeTruthy();
  });

  it('marks the complaint failed when classification throws', async () => {
    aiService.classifyComplaint.mockRejectedValueOnce(new Error('gemini down'));
    const reporter = await makeUser();
    const c = await seedQueued(reporter);

    await processComplaint(c._id);
    const done = await Complaint.findById(c._id);
    expect(done.aiStatus).toBe('failed');
  });

  it('processQueued picks up queued and failed complaints', async () => {
    const reporter = await makeUser();
    await seedQueued(reporter);
    await seedQueued(reporter, { aiStatus: 'failed' });

    const count = await processQueued();
    expect(count).toBe(2);
    const remaining = await Complaint.countDocuments({ aiStatus: { $in: ['queued', 'failed'] } });
    expect(remaining).toBe(0);
  });
});
