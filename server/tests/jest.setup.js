const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

// Deterministic secrets for the test run.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-access-secret';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test-refresh-secret';

// Mock every external, side-effectful dependency: Gemini (via aiService),
// Nominatim (via geocodeService), SMTP (via emailService) and Cloudinary.
jest.mock('../services/aiService', () => ({
  classifyComplaint: jest.fn().mockResolvedValue({
    category: 'pothole',
    severity: 4,
    severityReason: 'Mocked severity',
    isSpam: false,
    spamReason: '',
    priorityNote: 'Mocked note'
  }),
  embedText: jest.fn().mockResolvedValue([0.1, 0.2, 0.3]),
  compareResolution: jest.fn().mockResolvedValue({ resolved: true, confidence: 0.9, note: 'Looks fixed' })
}));

jest.mock('../services/geocodeService', () => ({
  reverseGeocode: jest.fn().mockResolvedValue('123 Test Street, Testville')
}));

jest.mock('../services/emailService', () => ({
  sendStatusUpdateEmail: jest.fn().mockResolvedValue({ success: true })
}));

jest.mock('../config/cloudinary', () => {
  const multer = require('multer');
  return {
    cloudinary: {},
    upload: multer({ storage: multer.memoryStorage() }),
    uploadImage: jest.fn().mockResolvedValue('https://cdn.test/image.jpg')
  };
});

let mongo;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  // Build indexes (notably the 2dsphere indexes) before any geo query runs.
  const Complaint = require('../models/Complaint');
  const User = require('../models/User');
  const Ward = require('../models/Ward');
  await Promise.all([Complaint.createIndexes(), User.createIndexes(), Ward.createIndexes()]);
}, 60000);

afterEach(async () => {
  const { collections } = mongoose.connection;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
  jest.clearAllMocks();
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
