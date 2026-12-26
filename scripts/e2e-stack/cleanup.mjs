/** Remembers how to remove what the run starts, and removes it once: the newest first, whatever fails in between. */
export function createCleanup() {
  const steps = [];
  let removal;

  async function removeAll() {
    const failures = [];
    for (const { name, remove } of steps.toReversed()) {
      try {
        await remove();
      } catch (error) {
        failures.push({ name, error });
      }
    }
    return failures;
  }

  const cleanup = {
    get begun() {
      return removal !== undefined;
    },

    /** Called right before something starts: what starts after the cleanup began would stay behind. */
    assertNotBegun() {
      if (cleanup.begun) throw new Error('The cleanup has begun, so nothing more is started.');
    },

    /** Call it before the thing itself is started. */
    add(name, remove) {
      cleanup.assertNotBegun();
      steps.push({ name, remove });
    },

    /** Answers with the steps that failed. Asked again, it answers with the same removal. */
    run() {
      return (removal ??= removeAll());
    },
  };
  return cleanup;
}
