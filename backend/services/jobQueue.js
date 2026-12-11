const crypto = require('crypto');

/**
 * Lightweight Async Background Job Runner (in-memory + optional MySQL persistence)
 * Prevents HTTP request timeouts during bulk OCR or GSTR-2B reconciliation.
 */
const memoryJobs = new Map();

function enqueueJob({ caId = 1, jobType, payload = {}, handler }) {
  const id = `job_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const job = {
    id,
    ca_id: caId,
    job_type: jobType,
    status: 'queued',
    progress: 0,
    payload,
    result: null,
    error_message: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
  memoryJobs.set(id, job);

  setImmediate(async () => {
    job.status = 'processing';
    job.progress = 10;
    job.updated_at = new Date().toISOString();
    try {
      const result = await handler((pct) => {
        job.progress = pct;
        job.updated_at = new Date().toISOString();
      });
      job.status = 'completed';
      job.progress = 100;
      job.result = result;
      job.updated_at = new Date().toISOString();
    } catch (err) {
      job.status = 'failed';
      job.error_message = err.message || 'Job failed';
      job.updated_at = new Date().toISOString();
    }
  });

  return job;
}

function getJobStatus(jobId) {
  return memoryJobs.get(jobId) || null;
}

module.exports = {
  enqueueJob,
  getJobStatus
};
