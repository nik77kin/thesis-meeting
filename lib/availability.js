const HALF_HOUR = 30 * 60_000;

// Index each slot by participant so a duplicate selection counts only once.
function indexSlots(responses) {
  const slots = new Map();
  responses.forEach((times, person) => {
    for (const time of times ?? []) {
      if (!Number.isSafeInteger(time)) continue;
      if (!slots.has(time)) slots.set(time, new Map());
      slots.get(time).set(person, time);
    }
  });
  return slots;
}

/** Count distinct participants available at each half-hour start (Unix ms). */
export function groupSlots(responses) {
  const counts = new Map();
  for (const [time, people] of indexSlots(responses)) {
    counts.set(time, people.size);
  }
  return counts;
}

/**
 * Find maximal windows with the same participants free throughout.
 * Times are Unix ms, end is exclusive and people are indexes in responses.
 */
export function bestTimes(responses, durationMinutes = 60) {
  const slots = indexSlots(responses);
  const windows = [];
  for (const time of [...slots.keys()].sort((a, b) => a - b)) {
    const current = slots.get(time);
    const previous = slots.get(time - HALF_HOUR);
    const end = time + HALF_HOUR;
    const next = slots.get(end);

    // Carry each person's uninterrupted start forward, even if others join.
    for (const person of current.keys()) {
      current.set(person, previous?.get(person) ?? time);
    }
    // A maximal window starts when someone joins and ends when someone leaves.
    for (const start of new Set(current.values())) {
      if (end - start < durationMinutes * 60_000) continue;
      const people = [];
      for (const [person, since] of current) {
        if (since <= start) people.push(person);
      }
      if (people.every(person => next?.has(person))) continue;
      windows.push({ start, end, count: people.length, people });
    }
  }
  return windows.sort((a, b) => b.count - a.count || a.start - b.start);
}
