const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const cloudinary = require('./cloudinary');
const AppError = require('../utils/AppError');

const mode = (process.env.STORAGE_MODE || 'cloudinary').toLowerCase();
if (!['cloudinary', 'local'].includes(mode)) {
  throw new Error('STORAGE_MODE must be either "cloudinary" or "local".');
}

function localRoot() {
  return path.resolve(process.env.LOCAL_STORAGE_DIR || path.join(__dirname, '../../uploads'));
}

function localPath(publicId) {
  if (typeof publicId !== 'string' || !publicId) {
    throw new AppError('The stored attachment is unavailable.', 404);
  }
  const root = localRoot();
  const target = path.resolve(root, publicId);
  const relative = path.relative(root, target);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new AppError('The stored attachment is unavailable.', 404);
  }
  return target;
}

async function upload(file, internal) {
  if (mode === 'cloudinary') return cloudinary.upload(file, internal);

  const originalName = path.basename(file.originalname || '');
  const extension = path.extname(originalName).replace(/[^a-zA-Z0-9.]/g, '').toLowerCase();
  const publicId = `${internal ? 'internal' : 'public'}/${crypto.randomBytes(16).toString('hex')}${extension}`;
  const target = localPath(publicId);
  await fs.promises.mkdir(path.dirname(target), { recursive: true });
  await fs.promises.writeFile(target, file.buffer, { flag: 'wx' });
  return {
    secure_url: `local://${publicId}`,
    public_id: publicId,
    resource_type: file.mimetype.startsWith('image/') ? 'image' : 'raw',
  };
}

async function destroy(publicId, resourceType, internal) {
  if (mode === 'cloudinary') {
    return cloudinary.destroy(publicId, resourceType, internal);
  }
  await fs.promises.unlink(localPath(publicId));
}

async function streamLocal(publicId, attachment, res, next, inline) {
  try {
    const target = localPath(publicId);
    const stat = await fs.promises.stat(target);
    if (!stat.isFile()) throw new AppError('The stored attachment is unavailable.', 404);

    const fileName = attachment.file_name.replace(/[^\w.-]/g, '_');
    res.setHeader('Content-Type', attachment.mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${fileName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Length', stat.size);

    const stream = fs.createReadStream(target);
    stream.on('error', (error) => {
      if (res.headersSent) return res.destroy(error);
      next(error);
    });
    stream.pipe(res);
  } catch (error) {
    next(error.code === 'ENOENT' ? new AppError('The stored attachment is unavailable.', 404) : error);
  }
}

module.exports = { mode, upload, destroy, streamLocal };
