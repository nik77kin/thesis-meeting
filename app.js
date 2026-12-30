import {days, rows, clock, date, meetingOptions, summarize} from './lib/schedule.js';
import {openRoom} from './lib/room.js';
import {packet} from './lib/invitation.js';
import {freeByDay, reportCSV} from './lib/report.js';

const $ = id => document.getElementById(id);
const $q = sel => document.querySelector(sel);
const local = location.protocol === 'file:';
let key = location.hash.slice(1) || (local && document.body.dataset.invite) || '';
const download = 'https://github.com/nik77kin/thesis-meeting/raw/refs/heads/main/SJTU-Meeting.zip';
const reviewLink = new URLSearchParams(location.search).get('view') === 'availability' || (local && document.body.dataset.view === 'availability');
let room;
let records = [], selected = null, baseVersion = 0, draft = new Set(), original = new Set();
let drag = null, saving = false, refreshing = false, inResults = false, toastTimer;
const cells = [], headers = [], people = [];
const different = () => draft.size !== original.size || [...draft].some(x => !original.has(x));
const stale = () => selected !== null && records[selected].version !== baseVersion;
const ready = () => selected !== null && !saving;

function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}
function tell(text) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3500);
}
function ask(title, message, label, field = '') {
  if ($('modal').open) return Promise.resolve(false);
  $('dialogTitle').textContent = title;
  $('dialogText').textContent = message;
  $('confirm').textContent = label;
  $('copyField').hidden = !field;
  $('copyField').value = field;
  $('cancel').hidden = !!field;
  $('modal').returnValue = '';
  $('modal').showModal();
  if (field) $('copyField').select();
  return new Promise(resolve => $('modal').addEventListener('close', () =>
    resolve($('modal').returnValue === 'ok'), {once:true}));
}
async function copyText(text, success) {
  try { await navigator.clipboard.writeText(text); tell(success); }
  catch { await ask('Copy to clipboard', 'Select and copy this text.', 'Done', text); }
}
if (local) {
  $q('#copy span').textContent = 'Copy invite';
  $('copy').setAttribute('aria-label','Copy calendar download and invitation code');
  $('inviteLink').placeholder = 'Paste your invitation code or link';
  $('inviteLink').type = 'text';
  $('inviteLink').setAttribute('aria-label','Invitation code or link');
  $('privacy').textContent = 'This file syncs online. Anyone with the invitation can view and edit responses. Share it only with the committee.';
}
$('copy').onclick = () => {
  const invite = 'https://nik77kin.github.io/thesis-meeting/#' + key;
  const instructions = 'Thesis Proposal Meeting · January 11–15, 2027\nDownload the calendar from GitHub, extract the ZIP, and open SJTU-Meeting.html in your browser.\n' + download +
    '\n\nInvitation code\n' + key + '\n\nChoose your name, mark the times you cannot attend, and confirm your response. No account is needed.';
  return copyText(local ? instructions : invite, local ? 'Download instructions and invitation code copied' : 'Meeting link copied');
};
$('retry').onclick = $('reconnect').onclick = () => refresh();
$('openInvite').onclick = () => {
  const fragment = $('inviteLink').value.trim().split('#').pop();
  if (!/^[\w-]{24}$/.test(fragment) || fragment === key) {
    $('loadMessage').textContent = 'Check that the entire invitation link is included.';
    return;
  }
  if (local) {
    key = fragment;
    $('pasteLink').hidden = true;
    $('inviteLink').value = '';
    refresh();
  } else location.hash = fragment;
};
$('inviteLink').addEventListener('keydown', e => { if(e.key === 'Enter') $('openInvite').click(); });
window.addEventListener('hashchange', () => location.reload());
window.addEventListener('beforeunload', e => {
  if (different() || saving) {e.preventDefault(); e.returnValue = true;}
});

async function request(action, payload = {}) {
  if (!room) room = await openRoom(key, packet);
  return action === 'save' ? room.save(payload) : room.read();
}
function loadError(invalid) {
  $('loadTitle').textContent = invalid ? 'Open your meeting invitation' : 'Couldn’t load shared responses';
  $('loadMessage').textContent = invalid
    ? local ? 'Enter the invitation code or paste the full meeting link. No sign-up is required.'
      : 'Use the complete link from the organizer, including the part after the # sign.'
    : 'The calendar needs a connection to MantleDB. Please try again or open the full invitation in another browser.';
  $('retry').hidden = invalid;
  $('pasteLink').hidden = !invalid;
}
function sync(data) {
  $('offline').hidden = true;
  $('checkedAt').textContent = 'Checked at ' + new Date().toLocaleTimeString('en-GB',{timeZone:'Asia/Shanghai'}) + ' Shanghai time';
  const first = !records.length;
  const updated = first || data.responses.some((r,i) => r.version > records[i].version);
  if (!updated) return;
  records = data.responses.map((r,i) => !records[i] || r.version >= records[i].version ? r : records[i]);
  if (first) {
    const {title, candidate, venue} = data.proposal;
    $('candidate').textContent = candidate + ' · PhD Candidate';
    $('topic').textContent = title;
    $q('#venue b').textContent = venue;
    $('candidate').hidden = $('topic').hidden = $('venue').hidden = false;
    buildCalendar();
    buildPeople();
    $('loading').hidden = true;
    $('planner').hidden = false;
    $('privacy').hidden = false;
    $('copy').disabled = false;
    $('review').hidden = false;
    if (reviewLink) {showGroup(true); return;}
  }
  if (stale() && !different() && !drag && !saving && !$('modal').open) resetDraft();
  render();
}
async function refresh() {
  if (saving || refreshing || document.hidden || drag) return;
  if (!/^[\w-]{24}$/.test(key)) {loadError(true); return;}
  refreshing = true;
  if (!records.length) {
    $('loadTitle').textContent = 'Opening the schedule…';
    $('loadMessage').textContent = '';
    $('retry').hidden = true;
  }
  try { sync(await request('read')); }
  catch (err) {
    if (!records.length) loadError(err.message === 'invite');
    else $('offline').hidden = false;
  } finally { refreshing = false; }
}
function buildPeople() {
  records.forEach(({name}, i) => {
    const button = node('button', 'name');
    const initials = name.split(' ').map(n => n[0]).join('');
    const label = node('span', 'person', name);
    const state = node('small');
    state.innerHTML = '<svg aria-hidden="true"><use href="#tick"/></svg>Responded';
    label.append(state);
    button.append(node('span','avatar',initials), label, node('i','radio'));
    button.querySelector('.avatar').setAttribute('aria-hidden', 'true');
    button.onclick = () => selectPerson(i);
    people.push({button,state});
    $('names').append(button);
  });
}
function resetDraft() {
  const record = records[selected];
  original = new Set(record.busy);
  draft = new Set(original);
  baseVersion = record.version;
}
async function selectPerson(i) {
  if (saving || drag) return;
  if (i !== selected) {
    if (different() && !await ask('Switch names?', 'Your unsaved changes for ' + records[selected].name + ' will be discarded.', 'Switch names')) return;
    selected = i;
    resetDraft();
  }
  if (inResults) showGroup(false);
  render();
}
function buildCalendar() {
  const times = node('div','times');
  times.setAttribute('aria-hidden','true');
  for (let r=0; r<=rows; r+=2) times.append(node('span','',clock(r)));
  $('week').append(times);
  days.forEach((day,d) => {
    const column = node('div', 'day');
    const head = node('button','date',day.slice(0,3));
    head.append(node('b','',String(11+d)));
    head.title = 'Toggle all of ' + day;
    head.setAttribute('aria-label','Toggle all of ' + date(d));
    head.onclick = () => {
      if (!ready()) return;
      const all = Array.from({length:rows}, (_, r) => d*rows + r);
      const clear = all.every(n => draft.has(n));
      for (const i of all) clear ? draft.delete(i) : draft.add(i);
      paint();
    };
    column.append(head);
    headers.push(head);
    for (let r=0; r<rows; r++) {
      const id = d * rows + r;
      const button = node('button', 'slot');
      button.dataset.id = id;
      button.dataset.time = date(d) + ' · ' + clock(r) + '–' + clock(r+1);
      button.setAttribute('aria-label', 'Unavailable ' + button.dataset.time);
      button.addEventListener('pointerdown', e => begin(e,id));
      button.onclick = e => {
        if (!ready()) return needName();
        // A pointer gesture is applied on pointerdown. Keyboard/assistive clicks have no click count.
        if (e.detail === 0 && !saving) {
          draft.has(id) ? draft.delete(id) : draft.add(id);
          paint();
        }
      };
      button.onkeydown = e => {
        const offset = {ArrowUp:-1,ArrowDown:1,ArrowLeft:-rows,ArrowRight:rows}[e.key];
        if (!offset) return;
        e.preventDefault();
        if ((offset===-1 && r===0)||(offset===1 && r===rows-1)) return;
        cells[id+offset]?.focus();
      };
      cells.push(button);
      column.append(button);
    }
    $('week').append(column);
  });
}
function needName() {
  if (saving) return;
  tell('Select your name first.');
  people[0]?.button.focus();
}
function begin(e,id) {
  if (!ready() || e.button || !e.isPrimary || drag) return;
  drag = {pointer:e.pointerId, start:id, end:id, before:new Set(draft), mark:!draft.has(id)};
  e.currentTarget.setPointerCapture(e.pointerId);
  dragTo(id);
}
function dragTo(id) {
  drag.end = id;
  draft = new Set(drag.before);
  const a = Math.floor(drag.start/rows), b = Math.floor(id/rows);
  const x = drag.start%rows, y = id%rows;
  for (let d=Math.min(a,b);d<=Math.max(a,b);d++) {
    for (let r=Math.min(x,y);r<=Math.max(x,y);r++) {
      if (drag.mark) draft.add(d*rows+r);
      else draft.delete(d*rows+r);
    }
  }
  paint();
}
window.addEventListener('pointermove', e => {
  if (e.pointerId !== drag?.pointer) return;
  const el = document.elementFromPoint(e.clientX,e.clientY)?.closest('.slot');
  if (el && Number(el.dataset.id)!==drag.end) dragTo(Number(el.dataset.id));
});
function endDrag(e) {
  if (!drag || (e.pointerId !== undefined && e.pointerId!==drag.pointer)) return;
  if (e.type === 'pointercancel') draft = drag.before;
  drag = null;
  paint();
}
for (const evt of ['pointerup','pointercancel','blur']) window.addEventListener(evt, endDrag);
$('reset').onclick = () => {if (ready()) {draft.clear(); paint();}};
// The count belongs to the other saved responses. Painting or clearing a draft
// must never erase those conflicts or treat them as the current person's own.
function renderOthers() {
  const counts = new Uint8Array(cells.length);
  records.forEach((person, index) => {
    if (index === selected || !person.version) return;
    for (const id of person.busy) counts[id]++;
  });
  cells.forEach((cell, id) => {
    const count = counts[id];
    const who = selected === null ? 'professor' : 'other professor';
    const status = count
      ? count + ' ' + who + (count === 1 ? ' is' : 's are') + ' unavailable'
      : selected === null ? 'No reported conflicts' : 'No other reported conflicts';
    cell.classList.toggle('others', count > 0);
    if (count) cell.dataset.count = count;
    else delete cell.dataset.count;
    cell.title = cell.dataset.time + ' · ' + status;
    cell.setAttribute('aria-description', status);
  });
}
function paint() {
  const chosen = selected !== null;
  cells.forEach((cell,i) => {
    const busy = draft.has(i);
    cell.classList.toggle('busy',busy);
    cell.classList.toggle('paint',ready());
    cell.disabled = saving;
    cell.tabIndex = chosen ? 0 : -1;
    cell.setAttribute('aria-pressed',String(busy));
  });
  headers.forEach(btn => {btn.disabled = !ready();});
  const dirty = different();
  $('reset').disabled = !ready() || !draft.size;
  $('save').disabled = !ready() || (!!baseVersion && !dirty && !stale());
  $('save').hidden = !chosen;
  $q('#save span').textContent = saving ? 'Saving…' : stale() ? 'Review update' :
    baseVersion && !dirty ? 'Saved' : !draft.size ? 'I’m free all week' : baseVersion ? 'Update response' : 'Save response';
  $('saveHint').textContent = !chosen ? 'Select your name to start.' :
    stale() ? 'This response changed on another device.' :
    baseVersion && !dirty ? 'Response saved for ' + records[selected].name + '.' :
    draft.size ? records[selected].name + ' · ' + draft.size/2 + ' h marked' : 'No conflicts marked for ' + records[selected].name + '.';
}
function render() {
  const n = records.filter(r=>r.version).length;
  people.forEach(({button,state},i) => {
    state.hidden = !records[i].version;
    button.setAttribute('aria-pressed',String(i===selected));
    button.disabled = saving;
  });
  $('count').textContent = n + ' of 4 responded';
  $('pct').textContent = n*25 + '%';
  document.querySelectorAll('.meter i').forEach((el,i) => el.classList.toggle('active',i<n));
  const options = meetingOptions(records);
  const count = options.flat().length;
  $('explain').textContent = n === 4 ? count
    ? count + (count===1?' one-hour option works':' one-hour options work') + ' for everyone.'
    : 'No full hour works for everyone this week.'
    : n ? 'Remaining times are provisional until all four professors respond.'
    : 'Each reported conflict rules out any one-hour meeting that overlaps it.';
  $('toggle').disabled = saving;
  $('review').disabled = saving;
  renderOthers();
  paint();
  if (inResults) renderGroup(options,n);
}
function showGroup(show) {
  inResults = show;
  $('personal').hidden = show;
  $('results').hidden = !show;
  $('planner').classList.toggle('reviewing',show);
  $('review').textContent = show ? 'Back to calendar' : 'View availability';
  render();
  const target = show ? $('results') : $('personal');
  if (show) $q('#results h2').focus({preventScroll:true});
  if (innerWidth<=820) (show ? target : $('identity')).scrollIntoView({block:'start'});
  refresh();
}
$('review').onclick = $('toggle').onclick = () => showGroup(!inResults);
$('closeResults').onclick = $('back').onclick = () => showGroup(false);
$('export').onclick = () => {
  const url = URL.createObjectURL(new Blob([reportCSV(records)],{type:'text/csv;charset=utf-8'}));
  const a = node('a');
  a.href = url;
  a.download = 'SJTU-availability-2027-01-11-to-15.csv';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
};
function renderIndividual(n) {
  $('reviewHint').textContent = n + ' of 4 responded · Free times from saved responses, 09:00–18:00 in Shanghai (UTC+8).';
  const table = node('table','availability');
  table.setAttribute('aria-label','Free time by professor and day');
  const header = table.createTHead().insertRow();
  for (const label of ['Professor', ...days.map((day,d)=>day.slice(0,3)+' '+(11+d))]) {
    const th = node('th','',label);
    th.scope='col';
    header.append(th);
  }
  const body = table.createTBody();
  for (const record of records) {
    const row = body.insertRow();
    const name = node('th','',record.name);
    name.scope = 'row';
    row.append(name);
    const ranges = freeByDay(record);
    if (!ranges) {
      const pending = node('td','pending','Awaiting response');
      pending.colSpan = 5;
      row.append(pending);
      continue;
    }
    ranges.forEach((times,d) => {
      const cell = node('td',times.length ? 'free' : 'full');
      cell.dataset.day = days[d].slice(0,3)+' '+(11+d);
      const list = node('div');
      for (const time of times.length ? times : ['Unavailable']) list.append(node('span','',time));
      cell.append(list);
      row.append(cell);
    });
  }
  $('individual').replaceChildren(table);
}
function renderGroup(options,n) {
  renderIndividual(n);
  const pending = records.filter(r=>!r.version).map(r=>r.name);
  const count = options.flat().length;
  const qualifier = n === 4 ? 'All four professors are free at these times.' :
    'Provisional times. Waiting for ' + new Intl.ListFormat('en').format(pending) + '.';
  $('groupHint').textContent = (!n ? 'No responses yet. Possible one-hour times will appear after the first response.' :
    !count ? 'Every one-hour option has a conflict. Please coordinate a different date or review your unavailable times.' :
    qualifier + ' Select a time to copy it.') + (different() ? ' Unsaved changes are excluded.' : '');
  $('windows').replaceChildren();
  if (!n) return;
  options.forEach((starts,d) => {
    const section = node('div','optionDay');
    section.append(node('h3','',date(d)));
    if (!starts.length) section.append(node('p','','No full hour available'));
    else {
      const times = node('div','starts');
      starts.forEach(r => {
        const range = clock(r)+'–'+clock(r+2);
        const btn = node('button','',range);
        btn.title = 'Copy ' + date(d) + ', ' + range;
        btn.onclick = () => copyText((n===4 ? '' : 'Tentative · ') + 'Thesis Proposal Meeting · ' + date(d) +
          ', 2027 · ' + range + ' Shanghai time (UTC+8) · ' + $q('#venue b').textContent, 'Meeting time copied');
        times.append(btn);
      });
      section.append(times);
    }
    $('windows').append(section);
  });
}
$('save').onclick = async () => {
  if (!ready() || drag) return;
  if (stale()) {
    if (await ask('A newer response is available', 'Reload the saved schedule for ' + records[selected].name + ' and discard your unsaved changes?', 'Reload')) {resetDraft(); render();}
    return;
  }
  const name = records[selected].name;
  const summary = draft.size ? 'Unavailable in Shanghai time\n\n' + summarize(draft) :
    'I can attend any time from 09:00 to 18:00, January 11–15, in Shanghai time.';
  if (!await ask((baseVersion ? 'Update' : 'Submit') + ' for ' + name + '?', summary, baseVersion ? 'Update response' : 'Confirm')) return;
  saving = true; render();
  try {
    const data = await request('save',{person:selected,version:baseVersion,busy:[...draft]});
    sync(data);
    if (data.conflict) {
      tell('A newer response was saved. Please review it first.');
    } else {
      resetDraft();
      tell('Response saved for ' + name + '.');
    }
  } catch {
    $('offline').hidden = false;
    tell('Couldn’t confirm the save. Reconnect to check.');
  } finally {saving = false; render();}
};
document.addEventListener('visibilitychange', () => {if(!document.hidden) refresh();});
window.addEventListener('online', refresh);
setInterval(() => {if (records.length && !drag && !$('modal').open) refresh();},20000);
refresh();
