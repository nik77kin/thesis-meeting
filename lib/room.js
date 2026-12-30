// The invitation fragment stays on the device. It unlocks a dedicated room
// with no GitHub access, personal account, or other calendars attached.
const utf8 = new TextEncoder();
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const base64 = b => btoa(String.fromCharCode(...b));
const format = 'schedule-v2';
const label = s => utf8.encode(format + '/' + s);

export async function cipher(fragment) {
  if (!/^[A-Za-z0-9_-]{24}$/.test(fragment)) throw Error('invite');
  const secret = await crypto.subtle.importKey('raw', utf8.encode(fragment), 'HKDF', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    {name:'HKDF', hash:'SHA-256', salt:label('20270111'), info:label('sealed')}, secret,
    {name:'AES-GCM',length:256}, false, ['encrypt','decrypt']
  );
  return {
    async seal(field, data) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const encrypted = await crypto.subtle.encrypt(
        {name:'AES-GCM', iv, additionalData:label(field)}, key, utf8.encode(JSON.stringify(data)));
      return base64(new Uint8Array([...iv,...new Uint8Array(encrypted)]));
    },
    async open(field, value) {
      const packet = bytes(value);
      const clear = await crypto.subtle.decrypt(
        {name:'AES-GCM', iv:packet.slice(0,12), additionalData:label(field)}, key, packet.slice(12));
      return JSON.parse(new TextDecoder().decode(clear));
    }
  };
}

// Keep each submission fixed in size. Zero with a nonzero revision explicitly
// means the participant reported no conflicts.
export function mask(slots) {
  const bits = new Uint8Array(12);
  for (const i of slots) {
    if (!Number.isInteger(i) || i < 0 || i >= 90) throw Error('slot');
    bits[i >> 3] |= 1 << (i & 7);
  }
  return base64(bits);
}
function unmask(value) {
  const bits = bytes(value);
  if (bits.length !== 12 || bits[11] > 3) throw Error('data');
  const result = [];
  for (let i = 0; i < 90; i++) if (bits[i >> 3] & (1 << (i & 7))) result.push(i);
  return result;
}

export async function openRoom(fragment, packet, transport = fetch) {
  const box = await cipher(fragment);
  const config = await box.open('invitation',packet).catch(() => {throw Error('invite');});
  const {names,proposal,space,roomKey,path} = config;
  if (names.length !== 4 || !/^[a-z0-9]+$/.test(space) || !/^[a-z0-9]+$/.test(path)) throw Error('config');
  const url = 'https://mantledb.sh/v2/' + space + '/' + path;
  async function send(method, patch) {
    const control = new AbortController();
    const timeout = setTimeout(() => control.abort(),12000);
    try {
      const headers = {'X-Mantle-Key':roomKey};
      if (patch) headers['Content-Type'] = 'application/json';
      const res = await transport(url, {
        method, headers, credentials:'omit', cache:'no-store', redirect:'error', referrerPolicy:'no-referrer',
        body:patch ? JSON.stringify(patch) : undefined, signal:control.signal
      });
      if (!res.ok) throw Error('storage ' + res.status);
      return await res.json();
    } finally {clearTimeout(timeout);}
  }
  async function read() {
    const doc = await send('GET');
    const responses = await Promise.all(names.map(async (name,i) => {
      const field = 's' + i;
      const [version,bits] = await box.open(path + '/' + field, doc[field]);
      if (!Number.isSafeInteger(version) || version < 0) throw Error('data');
      const busy = unmask(bits);
      if (!version && busy.length) throw Error('data');
      return {name,version,busy};
    }));
    return {responses,proposal};
  }
  async function save({person,version,busy}) {
    if (!Number.isInteger(person) || person < 0 || person >= names.length) throw Error('person');
    const current = await read();
    if (current.responses[person].version !== version) return {...current,conflict:true};
    const field = 's' + person;
    // PATCH updates just this participant. Independent submissions cannot
    // clobber another person's response, even when submitted together.
    const next = Math.max(version+1, Date.now()*1024 + (crypto.getRandomValues(new Uint16Array(1))[0] % 1024));
    const value = await box.seal(path + '/' + field,[next,mask(busy)]);
    const result = await send('PATCH',{[field]:value});
    if (!result.success) throw Error('write');
    const fresh = await read();
    return {...fresh, conflict:fresh.responses[person].version !== next};
  }
  return {read,save};
}
