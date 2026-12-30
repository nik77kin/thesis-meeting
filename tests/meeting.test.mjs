import test from 'node:test';
import assert from 'node:assert/strict';
import {cipher, openRoom, mask} from '../lib/room.js';
import {meetingOptions} from '../lib/schedule.js';

async function demo() {
  const token = crypto.randomUUID().replaceAll('-', '').slice(0,24);
  const box = await cipher(token);
  const meeting = {path:'test',space:'fake',roomKey:'fixture',names:['A','B','C','D'],proposal:{}};
  const packet = await box.seal('invitation',meeting);
  const store = {};
  for(let i=0;i<4;i++) store['s'+i]=await box.seal('test/s'+i,[0,mask([])]);
  async function fetchFake(url, opts) {
    assert(!url.includes(token));
    assert.equal(opts.headers['X-Mantle-Key'],'fixture');
    if (opts.method === 'PATCH') {
      const edit=JSON.parse(opts.body);
      assert.equal(Object.keys(edit).length,1);
      Object.assign(store,edit);
      return Response.json({success:true});
    }
    return Response.json(store);
  }
  return {store, connect: (key=token)=>openRoom(key,packet,fetchFake)};
}

test('Pending people, overlap, full hour elimination and edits across devices', async () => {
  const {connect}=await demo();
  const a=await connect(), b=await connect();
  assert.equal(meetingOptions((await a.read()).responses).flat().length,0);
  await Promise.all([a.save({person:0,busy:[0,1,88],version:0}),b.save({person:1,busy:[1,89],version:0})]);
  const {responses}=await (await connect()).read();
  const options=meetingOptions(responses);
  assert.equal(responses[2].version,0);
  assert.equal(options[0][0],2);
  assert.equal(options[4].at(-1),14);
  assert.equal(options.flat().length,81);
  assert((await b.save({person:0,version:0,busy:[]})).conflict);
  const later=await a.save({person:0,version:responses[0].version,busy:[]});
  assert(later.responses[0].version);
  assert.deepEqual(later.responses[1].busy,[1,89]);
  assert.deepEqual((await b.read()).responses[0].busy,[]);
});
test('Wrong invitation and swapped or corrupted data are rejected', async () => {
  const {connect,store}=await demo();
  await assert.rejects(connect('0'.repeat(24)), /invite/);
  const a=await connect();
  store.s0=store.s1;
  await assert.rejects(a.read());
  assert.throws(()=>mask([90]),/slot/);
});
test('Every half hour, including the last one, blocks overlapping starts', () => {
  for(let id=0;id<90;id++){
    const options=meetingOptions([{version:5,busy:[id]}]);
    for(let d=0;d<5;d++){
      for(let r=0;r<17;r++) {
        const start=d*18+r;
        assert.equal(options[d].includes(r),id!==start && id!==start+1);
      }
    }
  }
});
