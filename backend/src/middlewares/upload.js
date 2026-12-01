const multer = require('multer');
const AppError = require('../utils/AppError');

const allowedTypes = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/jpeg',
  'image/png',
]);

const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 5 },
  fileFilter(req, file, done) {
    if (!allowedTypes.has(file.mimetype)) {
      return done(new AppError('Only PDF, Word, Excel, JPEG, and PNG files are allowed.', 400));
    }
    done(null, true);
  },
});

module.exports = (req, res, next) => {
  parser.array('files', 5)(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      const message = err.code === 'LIMIT_FILE_SIZE'
        ? 'Each attachment must be 10 MB or smaller.'
        : 'You can upload up to 5 attachments at a time.';
      return next(new AppError(message, 400));
    }
    next(err);
  });
};
