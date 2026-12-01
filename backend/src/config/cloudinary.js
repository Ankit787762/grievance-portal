const cloudinary = require('cloudinary').v2;
const AppError = require('../utils/AppError');

function getClient() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new AppError('File uploads are not configured. Contact the administrator.', 503);
  }
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true,
    debug: process.env.CLOUDINARY_DEBUG === 'true',
  });
  return cloudinary;
}

function upload(file, internal) {
  const client = getClient();
  const resourceType = file.mimetype.startsWith('image/') ? 'image' : 'raw';
  return new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream({
      folder: 'grievance-portal',
      resource_type: resourceType,
      type: internal ? 'authenticated' : 'upload',
    }, (error, result) => {
      if (error) return reject(error);
      if (!result) return reject(new Error('Cloudinary returned no uploaded file.'));
      resolve({ ...result, resource_type: resourceType });
    });
    stream.end(file.buffer);
  });
}

async function destroy(publicId, resourceType, internal) {
  return getClient().uploader.destroy(publicId, {
    resource_type: resourceType,
    type: internal ? 'authenticated' : 'upload',
  });
}

function privateDownloadUrl(publicId, format, resourceType, expiresAt) {
  return getClient().utils.private_download_url(publicId, format, {
    resource_type: resourceType,
    type: 'authenticated',
    attachment: true,
    expires_at: expiresAt,
  });
}

module.exports = { upload, destroy, privateDownloadUrl };
