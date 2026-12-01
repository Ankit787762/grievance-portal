const escalationWorker = require('./escalation.worker');
const autoCloseWorker = require('./autoClose.worker');

function startWorkers(intervalMs = 60_000) {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const escalated = await escalationWorker.processDue();
      const closed = await autoCloseWorker.processDue();
      if (escalated || closed) {
        console.info(`Workflow worker updated ${escalated} escalation(s) and ${closed} closure(s).`);
      }
    } catch (error) {
      console.error('Workflow worker cycle failed:', error);
    } finally {
      running = false;
    }
  };

  void run();
  const timer = setInterval(run, intervalMs);
  return () => clearInterval(timer);
}

module.exports = { startWorkers };
