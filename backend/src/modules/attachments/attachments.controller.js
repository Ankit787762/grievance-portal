const https = require('https');
const { URL } = require('url');
const cloudinary = require('../../config/cloudinary');
const fileStorage = require('../../config/fileStorage');
const clock = require('../../core/clock');
const attachmentsService = require('./attachments.service');
const AppError = require('../../utils/AppError');

const previewableTypes = new Set(['application/pdf', 'image/jpeg', 'image/png']);

function proxyDownload(url, attachment, res, next, redirects = 0, inline = false) {
  const parsedUrl = new URL(url);
  if (parsedUrl.protocol !== 'https:' || !parsedUrl.hostname.endsWith('.cloudinary.com')) {
    return next(new AppError('The stored attachment URL is invalid.', 502));
  }
  if (redirects > 3) return next(new AppError('The attachment download exceeded the redirect limit.', 502));

  let failed = false;
  const fail = (err) => {
    if (failed) return;
    failed = true;
    if (res.headersSent) return res.destroy(err);
    next(err);
  };
  const request = https.get(parsedUrl, (upstream) => {
    upstream.on('error', fail);
    if ([301, 302, 303, 307, 308].includes(upstream.statusCode)) {
      const location = upstream.headers.location;
      upstream.resume();
      if (!location) return fail(new AppError('The attachment download returned an invalid redirect.', 502));
      let nextUrl;
      try {
        nextUrl = new URL(location, parsedUrl).toString();
      } catch {
        return fail(new AppError('The attachment download returned an invalid redirect.', 502));
      }
      return proxyDownload(nextUrl, attachment, res, next, redirects + 1, inline);
    }
    if (upstream.statusCode < 200 || upstream.statusCode >= 300) {
      upstream.resume();
      return fail(new AppError('The attachment could not be downloaded from storage.', 502));
    }

    const fileName = attachment.file_name.replace(/[^\w.-]/g, '_');
    res.setHeader('Content-Type', attachment.mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${fileName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    if (upstream.headers['content-length']) {
      res.setHeader('Content-Length', upstream.headers['content-length']);
    }
    upstream.pipe(res);
  });
  request.on('error', fail);
}

async function upload(req, res, next) {
  try {
    const attachments = await attachmentsService.add(
      req.params.id,
      req.files || [],
      req.body,
      req.user
    );
    res.status(201).json({ data: { items: attachments } });
  } catch (err) {
    next(err);
  }
}

async function streamAttachment(req, res, next, inline) {
  try {
    const attachment = await attachmentsService.getDownload(
      req.params.id,
      req.params.attachmentId,
      req.user
    );
    if (inline && !previewableTypes.has(attachment.mime_type)) {
      throw new AppError('In-browser preview is available for PDF, JPEG, and PNG files. Download this attachment instead.', 415);
    }
    if (fileStorage.mode === 'local') {
      return fileStorage.streamLocal(attachment.public_id, attachment, res, next, inline);
    }
    let downloadUrl = attachment.url;
    if (attachment.is_internal) {
      if (!attachment.public_id) throw new AppError('The stored internal attachment is unavailable.', 404);
      const expiresAt = Math.floor((await clock.now()) / 1000) + 300;
      const resourceType = attachment.mime_type && attachment.mime_type.startsWith('image/') ? 'image' : 'raw';
      const extension = attachment.file_name.includes('.')
        ? attachment.file_name.split('.').pop()
        : '';
      downloadUrl = cloudinary.privateDownloadUrl(
        attachment.public_id,
        extension,
        resourceType,
        expiresAt
      );
    }
    if (!downloadUrl) throw new AppError('The stored attachment is unavailable.', 404);
    proxyDownload(downloadUrl, attachment, res, next, 0, inline);
  } catch (err) {
    next(err);
  }
}

function download(req, res, next) {
  return streamAttachment(req, res, next, false);
}

function preview(req, res, next) {
  return streamAttachment(req, res, next, true);
}

module.exports = { upload, download, preview };
