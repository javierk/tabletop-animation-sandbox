// Runs async jobs one after another, so fast repeated calls never overlap their animations.
// cancel() drops jobs that have not started (they resolve `false`); a job that is already
// running is left to the animation manager to kill, and its result is ignored by the caller.
export function createQueue() {
  let tail = Promise.resolve();
  let generation = 0;
  return {
    // job: () => Promise|any. Resolves the job's result, or false if cancelled before it ran.
    enqueue(job) {
      const gen = generation;
      const run = tail.then(() => (gen === generation ? job() : false));
      tail = run.catch(() => {}); // one failing job must not block the queue
      return run;
    },
    cancel() { generation += 1; },
    get generation() { return generation; },
  };
}
