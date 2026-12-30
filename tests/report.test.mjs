import test from 'node:test';
import assert from 'node:assert/strict';
import {freeByDay, reportCSV} from '../lib/report.js';

const pending = {name:'Professor B', version:0, busy:[]};
const response = (busy = []) => ({name:'Professor A', version:1, busy});

test('Pending, free all week, fully blocked days and isolated half hours are distinct', () => {
  assert.equal(freeByDay(pending), null);
  assert.deepEqual(freeByDay(response()), Array(5).fill(['09:00–18:00']));
  const busy = [1, 3, 4, 17, ...Array.from({length:18}, (_, i) => i+18), 88];
  assert.deepEqual(freeByDay(response(busy)), [
    ['09:00–09:30','10:00–10:30','11:30–17:30'],
    [], ['09:00–18:00'], ['09:00–18:00'], ['09:00–17:00','17:30–18:00']
  ]);
});

test('CSV contains individual windows, an explicit pending status and provisional group starts', () => {
  const csv = reportCSV([response([0, 3]), pending]);
  assert.equal(csv.charCodeAt(0), 0xFEFF);
  const [header, a, b, group] = csv.split('\r\n');
  assert.match(header, /UTC\+8.*Monday, January 11, 2027.*Friday, January 15, 2027/);
  assert.match(a, /"Responded","09:30–10:30, 11:00–18:00"/);
  assert.equal(b, '"Professor B","Pending","","","","",""');
  assert.match(group, /"Provisional \(1 of 2 responded\)","09:30, 11:00, 11:30/);
  assert.match(reportCSV([pending]), /"Awaiting responses","","","","",""/);
  assert.match(reportCSV([response(Array.from({length:90}, (_,i) => i))]), /"All responded","No full hour"/);
});

test('CSV quotes names and neutralizes spreadsheet formulas', () => {
  const csv = reportCSV([{...pending, name:'  =SUM(1,2)'}, {...pending, name:'A, "B"'}]);
  assert.ok(csv.includes('"\'  =SUM(1,2)","Pending"'));
  assert.ok(csv.includes('"A, ""B""","Pending"'));
});
