import {bestTimes} from './availability.js';

export const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
export const rows = 18;
export const halfHour = 30 * 60_000;
const monday = Date.parse('2027-01-11T09:00:00+08:00');
export const slots = Array.from({length: days.length * rows}, (_, i) =>
  monday + Math.floor(i / rows) * 86400000 + i % rows * halfHour
);
export const clock = i => String(9 + Math.floor(i / 2)).padStart(2, '0') + (i % 2 ? ':30' : ':00');
export const date = d => days[d] + ', January ' + (11 + d);

// Expand only intervals shared by all respondents. A pending person is never
// described as available. A submitted empty busy list is an explicit response.
export function meetingOptions(responses) {
  const submitted = responses.filter(r => r.version > 0);
  const result = days.map(() => []);
  if (!submitted.length) return result;
  const free = submitted.map(r => slots.filter((_, i) => !r.busy.includes(i)));
  const matches = bestTimes(free, 60).filter(w => w.count === submitted.length);
  for (const {start,end} of matches) {
    for (let t = start; t + 2 * halfHour <= end; t += halfHour) {
      const index = slots.indexOf(t);
      result[Math.floor(index / rows)].push(index % rows);
    }
  }
  return result;
}

export function summarize(busy) {
  const lines = [];
  for (let d = 0; d < days.length; d++) {
    const ranges = [];
    let i = 0;
    while (i < rows) {
      if (!busy.has(d * rows + i)) { i++; continue; }
      const start = i;
      while (i < rows && busy.has(d * rows + i)) i++;
      ranges.push(clock(start) + '–' + clock(i));
    }
    if (ranges.length) lines.push(days[d].slice(0,3) + ' ' + (11+d) + '   ' + ranges.join(', '));
  }
  return lines.join('\n');
}
