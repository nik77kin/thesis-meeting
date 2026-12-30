import {clock, date, days, meetingOptions, rows} from './schedule.js';

// A missing response is different from an explicit week with no conflicts.
// Include short gaps here. Only the group calculation requires a full hour.
export function freeByDay(record) {
  if (!record?.version) return null;
  const busy = new Set(record.busy);
  return days.map((_, d) => {
    const ranges = [];
    let start = null;
    for (let i = 0; i <= rows; i++) {
      if (i < rows && !busy.has(d * rows + i)) {
        if (start === null) start = i;
      } else if (start !== null) {
        ranges.push(clock(start) + '–' + clock(i));
        start = null;
      }
    }
    return ranges;
  });
}

function csvCell(value) {
  // Quoting alone does not stop spreadsheets from evaluating a formula.
  let text = String(value);
  if (/^[\s\u0000-\u001f]*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function reportCSV(records) {
  const table = [['Available times (Shanghai, UTC+8)', 'Status', ...days.map((_, d) => date(d) + ', 2027')]];
  for (const record of records) {
    const free = freeByDay(record);
    table.push([record.name, free ? 'Responded' : 'Pending',
      ...days.map((_, d) => free ? free[d].join(', ') || 'Unavailable' : '')]);
  }
  const count = records.filter(r => r.version > 0).length;
  const status = !count ? 'Awaiting responses' : count < records.length
    ? 'Provisional (' + count + ' of ' + records.length + ' responded)' : 'All responded';
  table.push(['Group · 1-hour meeting start times', status,
    ...meetingOptions(records).map(starts => count ? starts.map(clock).join(', ') || 'No full hour' : '')]);
  return '\uFEFF' + table.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
