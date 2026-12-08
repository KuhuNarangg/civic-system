const cloudinary = require('cloudinary').v2;
const multer = require('multer');

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

// In-memory storage: multer only parses the multipart body and keeps the file
// in a buffer. Nothing is sent to Cloudinary until uploadImage() is called,
// which lets us validate the request body FIRST and avoid orphaned uploads.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB max
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  }
});

/**
 * Upload an image buffer to Cloudinary and resolve with its secure URL.
 * Call this only after the rest of the request has been validated.
 *
 * @param {Buffer} buffer
 * @returns {Promise<string>} secure_url
 */
const uploadImage = (buffer) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'civic-reporter',
        transformation: [{ width: 1200, height: 1200, crop: 'limit', quality: 'auto' }]
      },
      (err, result) => {
        if (err) return reject(err);
        resolve(result.secure_url);
      }
    );
    stream.end(buffer);
  });

module.exports = { cloudinary, upload, uploadImage };
