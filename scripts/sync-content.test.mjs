import {test} from 'node:test'
import assert from 'node:assert/strict'
import {verify} from './upstream/registry.mts'
import {metadata} from './upstream/mac.mjs'
import {catalog,get} from './sync-content.mjs'
import vectors from '../tests/registry-vectors.json' with {type:'json'}
import record from '../tests/release-vectors.json' with {type:'json'}
for (const item of vectors.cases) test('catalog / '+item.name,()=>{
 const run=()=>verify(Buffer.from(item.document),vectors.keys,item.previous,Date.parse(vectors.now))
 if(item.valid)assert.equal(run().payload.revision,2)
 else assert.throws(run)
})
test('macOS validation uses the same data as Swift',()=>{
 const validate = fields=>metadata(Buffer.from(JSON.stringify({...record.example,...fields})))
 assert.equal(validate({}).build,42)
 for(const change of record.reject)assert.throws(()=>validate(change))
})
test('failed fetches, mismatched snapshots and packages stop publication', async()=>{
 const bytes=Buffer.from(vectors.cases[0].document)
 const check=read=>catalog(undefined,read,vectors.keys,Date.parse(vectors.now))
 await assert.rejects(check(async()=>{throw Error('unavailable')}), /unavailable/)
 await assert.rejects(check(async url=>url.endsWith('index.json')?bytes:Buffer.alloc(1)), /snapshot/)
 await assert.rejects(check(async url=>url.endsWith('zip')?Buffer.alloc(1):bytes), /Package mismatch/)
 await assert.rejects(get('https://example.invalid/',2,async()=>new Response('123')))
 await assert.rejects(get('https://example.invalid/',99,async()=>new Response('',{status:302})))
})

test('expiry hides previously verified components without losing the rollback watermark', async()=>{
 const bytes=Buffer.from(vectors.cases[0].document)
 const {payload,digest}=verify(bytes,vectors.keys,undefined,Date.parse(vectors.now))
 const prior={revision:payload.revision,digest}
 const expired=Date.parse(payload.expiresAt)
 const run=(previous,load=async()=>bytes)=>catalog(previous,load,vectors.keys,expired)
 assert.deepEqual(await run(prior),{payload:null,watermark:prior})
 await assert.rejects(run(undefined),/expired/)
 await assert.rejects(run({...prior,digest:'0'.repeat(64)}),/differs/)
 await assert.rejects(run(prior,async url=>url.endsWith('index.json')?bytes:Buffer.alloc(0)),/snapshot/)
 await assert.rejects(run(prior,async()=>{throw Error('network')}),/network/)
})

test('static versions require an uninterrupted deployment and the previous publication', async () => {
  const {checkHistory} = await import('./static-version.mjs')
  const previous = {digest:'886db6d648a9eecfd8e3a4af1d87844c0c192d114adada3a4d6340aac9170f34'}
  const restoration = {live:{id:'6decab57-1309-4da4-a043-8017879e8ae7',
    versions:[{percentage:100,version_id:'3a377bea-cd79-4a36-96ab-d5edcb45a9f1'}]},
    latest:{id:'0ea8e2ce-e0c9-42fd-b5ab-fe7071dee07b'},bindings:[]}
  checkHistory(restoration,previous,'workflow_dispatch')
  assert.throws(()=>checkHistory(restoration,previous,'schedule'))
  assert.throws(()=>checkHistory(restoration,{digest:'other'},'workflow_dispatch'))
  assert.throws(()=>checkHistory({...restoration,latest:{id:'other'}},previous,'workflow_dispatch'))
  const annotations={'workers/message':'aides.dev publication '+previous.digest}
  const site={live:{id:'production',annotations,versions:[{percentage:100,version_id:'one'}]},
    latest:{id:'one',annotations},bindings:[]}
  checkHistory(site,previous,'schedule')
  assert.throws(()=>checkHistory({...site,bindings:[{}]},previous))
  assert.throws(()=>checkHistory({...site,latest:{id:'pending',annotations}},previous))
  assert.throws(()=>checkHistory(site,{digest:'other'}))
  site.live.versions[0].percentage=80
  assert.throws(()=>checkHistory(site,previous))
})

import channels from '../tests/registry-channels.json' with {type:'json'}
for (const [index,item] of channels.cases.entries()) test('signed channel vector '+index,()=>{
  const run=(channel,prior)=>verify(Buffer.from(item.document),channels.keys,prior,Date.parse(channels.now),channel)
  if(!item.valid) {
    assert.throws(()=>run(item.schemaVersion),/host operations/)
    return
  }
  const {payload,digest}=run(item.schemaVersion)
  assert.equal(payload.schemaVersion,item.schemaVersion)
  const other=item.schemaVersion===2?1:2
  assert.throws(()=>run(other),/invalid schema/)
  const prior={schemaVersion:item.schemaVersion,revision:payload.revision,digest}
  assert.equal(run(item.schemaVersion,prior).digest,digest)
  assert.throws(()=>run(item.schemaVersion,{...prior,schemaVersion:other}),/wrong watermark/)
  assert.throws(()=>run(item.schemaVersion,{...prior,revision:payload.revision+1}),/rollback/)
  assert.throws(()=>run(item.schemaVersion,{...prior,digest:'0'.repeat(64)}),/conflict/)
})
