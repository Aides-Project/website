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
