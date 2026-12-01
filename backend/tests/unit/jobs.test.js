jest.mock('../../src/jobs/escalation.worker', () => ({
  processDue: jest.fn().mockResolvedValue(0),
}));
jest.mock('../../src/jobs/autoClose.worker', () => ({
  processDue: jest.fn().mockResolvedValue(0),
}));

const { startWorkers } = require('../../src/jobs');

describe('workflow worker configuration', () => {
  const previousInterval = process.env.WORKER_INTERVAL_MS;

  afterEach(() => {
    if (previousInterval === undefined) delete process.env.WORKER_INTERVAL_MS;
    else process.env.WORKER_INTERVAL_MS = previousInterval;
    jest.restoreAllMocks();
  });

  test('uses the configured polling interval', () => {
    process.env.WORKER_INTERVAL_MS = '1250';
    const timer = jest.spyOn(global, 'setInterval').mockReturnValue({});
    jest.spyOn(global, 'clearInterval').mockImplementation(() => {});
    const stopWorkers = startWorkers();

    expect(timer).toHaveBeenCalledWith(expect.any(Function), 1250);
    stopWorkers();
  });

  test('rejects a non-positive polling interval', () => {
    expect(() => startWorkers(0)).toThrow('WORKER_INTERVAL_MS must be a positive integer.');
  });
});
