const fs = require('fs');
const os = require('os');
const path = require('path');

describe('local attachment storage', () => {
  const previousMode = process.env.STORAGE_MODE;
  const previousDirectory = process.env.LOCAL_STORAGE_DIR;
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'grievance-files-'));
  let fileStorage;

  beforeAll(() => {
    process.env.STORAGE_MODE = 'local';
    process.env.LOCAL_STORAGE_DIR = directory;
    jest.isolateModules(() => {
      fileStorage = require('../../src/config/fileStorage');
    });
  });

  afterAll(() => {
    if (previousMode === undefined) delete process.env.STORAGE_MODE;
    else process.env.STORAGE_MODE = previousMode;
    if (previousDirectory === undefined) delete process.env.LOCAL_STORAGE_DIR;
    else process.env.LOCAL_STORAGE_DIR = previousDirectory;
    fs.rmSync(directory, { recursive: true, force: true });
  });

  test('writes and removes an uploaded file under the configured storage root', async () => {
    const file = {
      originalname: 'evidence.pdf',
      mimetype: 'application/pdf',
      buffer: Buffer.from('local test file'),
    };
    const uploaded = await fileStorage.upload(file, true);
    const storedPath = path.join(directory, uploaded.public_id);

    expect(fileStorage.mode).toBe('local');
    expect(uploaded.public_id).toMatch(/^internal[\\/]/);
    expect(fs.readFileSync(storedPath, 'utf8')).toBe('local test file');

    await fileStorage.destroy(uploaded.public_id, uploaded.resource_type, true);
    expect(fs.existsSync(storedPath)).toBe(false);
  });

  test('rejects storage keys that escape the configured directory', async () => {
    const next = jest.fn();
    await fileStorage.streamLocal('../../outside.pdf', {
      file_name: 'outside.pdf',
      mime_type: 'application/pdf',
    }, { setHeader: jest.fn(), headersSent: false }, next, false);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 404 }));
  });
});
