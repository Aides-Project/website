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

import { generateKeyPairSync, sign } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sync } from './sync-content.mjs'
import { sha } from './upstream/mac.mjs'
import { pack } from './upstream/archive.mts'
import { chineseCopy } from './marketplace-copy.mjs'
import { packagePath } from './upstream/registry.mts'

// Only the test process supplies this ephemeral key. No environment setting
// overrides production trust, the publication watermark or registry origins.
test('migration freezes v1, pins v2 and commits no inputs on verification failure',async t=>{
  const cwd=process.cwd()
  const root=mkdtempSync(join(tmpdir(),'marketplace-'))
  process.chdir(root)
  t.after(()=>{process.chdir(cwd);rmSync(root,{recursive:true,force:true})})
  mkdirSync('public')
  mkdirSync('src/data',{recursive:true})
  const write=(file,value)=>writeFileSync(file,JSON.stringify(value))
  const read=file=>JSON.parse(readFileSync(file,'utf8'))
  write('src/data/releases.json',{latest:null,releases:[],notes:[]})
  write('src/data/specifications.json',{commit:'a'.repeat(40)})
  write('src/data/registry.json',{catalog:null,installEnabled:false})
  const {privateKey,publicKey}=generateKeyPairSync('ed25519')
  const keys={local:publicKey.export({type:'spki',format:'der'}).subarray(-32).toString('base64')}
  function snapshot(schemaVersion,revision,{expired=false,withdraw=false,version='1.0.0'}={}){
    const sample=channels.cases[schemaVersion===1?0:2]
    const entry=JSON.parse(Buffer.from(JSON.parse(sample.document).payload,'base64')).entries[0]
    const timestamp=offset=>new Date(Date.now()+offset).toISOString().slice(0,19)+'Z'
    const manifest={...entry,version}
    const zip=pack(new Map([
      ['component.json',Buffer.from(JSON.stringify(manifest))],
      ['locales/en.json',Buffer.from(JSON.stringify({'component.name':entry.name}))],
      ['locales/zh-Hans.json',Buffer.from(JSON.stringify({'component.name':'演示'}))]
    ]))
    Object.assign(entry,{version,filename:entry.id+'-'+version+'.zip',digest:sha(zip),size:zip.length})
    const bytes=Buffer.from(JSON.stringify({schemaVersion,revision,issuedAt:timestamp(-120000),
      expiresAt:timestamp(expired?-60000:3600000),entries:withdraw?[]:[entry]}))
    const document=Buffer.from(JSON.stringify({keyId:'local',payload:bytes.toString('base64'),
      signature:sign(null,bytes,privateKey).toString('base64')}))
    const responses=new Map([
      ['v'+schemaVersion+'/index.json',document],['v'+schemaVersion+'/snapshots/'+revision+'.json',document],
      [packagePath(entry),zip]
    ])
    return async url=>{
      const part=url.slice('https://registry.aides.dev/'.length)
      assert.equal(url,'https://registry.aides.dev/'+part)
      assert(responses.has(part),'Unexpected request '+url)
      return responses.get(part)
    }
  }
  const out='public/publication.json'
  const previous='.previous.json'
  const fixture={GITHUB_SHA:'1'.repeat(40),SYNC_REGISTRY:'true'}
  await assert.rejects(sync({...fixture,SITE_LIVE:'true'},snapshot(1,75),keys),/Missing or damaged/)
  const old=await sync(fixture,snapshot(1,75),keys)
  assert.equal(old.registry.revision,75)
  assert(!old.registryV2)
  write(previous,old)
  const next={...fixture,SITE_LIVE:'true',SYNC_REGISTRY_V2:'true'}
  await assert.rejects(sync(next,async()=>{throw Error('v2 unavailable')},keys),/v2 unavailable/)
  await assert.rejects(sync(next,snapshot(2,1,{withdraw:true}),keys),/empty v2 bootstrap/)
  assert.deepEqual(read(out),old)
  // The historical publication can also mark an expired v1 catalog.
  const {digest:oldDigest,...watermarks}=old
  const expired={...watermarks,registryExpired:true}
  write(previous,{...expired,digest:sha(JSON.stringify(expired))})
  const current=await sync(next,snapshot(2,1),keys)
  assert(!Object.hasOwn(current,'registryExpired'))
  assert.equal(current.registryV2.schemaVersion,2)
  assert.equal(current.registryV2.revision,1)
  assert.deepEqual(current.registry,old.registry)
  write(previous,current)
  const fresh=snapshot(2,2)
  const accepted=await sync(fixture,fresh,keys)
  write(previous,accepted)
  assert.equal(accepted.registryV2.revision,2)
  assert.deepEqual(await sync({...fixture,GITHUB_OUTPUT:'outputs'},fresh,keys),accepted)
  assert.equal(readFileSync('outputs','utf8'),'changed=false\n')
  const before=read('src/data/registry.json')
  assert.equal(before.installEnabled,false)
  assert.equal(before.catalog.schemaVersion,2)
  assert.equal(before.catalog.entries.length,1)
  assert.deepEqual(before.chinese[before.catalog.entries[0].digest],{name:'演示'})
  for (const [download,reason] of [
    [snapshot(2,1),/rollback/],
    [snapshot(2,2,{version:'1.2.0'}),/conflict/],
    [snapshot(2,3,{expired:true}),/expired/],
    [async()=>{throw Error('offline')},/offline/],
    [async url=>url.endsWith('.zip')?Buffer.alloc((await fresh(url)).length):fresh(url),/Package mismatch/],
    [async url=>url.includes('snapshots')?Buffer.from('other'):fresh(url),/snapshot/],
    [async url=>snapshot(1,99)(url.replace('/v2/','/v1/')),/schema/]
  ]){
    await assert.rejects(sync(fixture,download,keys),reason)
    assert.deepEqual(read(out),accepted)
    assert.deepEqual(read('src/data/registry.json'),before)
  }
  await assert.rejects(sync(fixture,fresh),/unknown key/)
  write(previous,{...accepted,registryV2:undefined})
  await assert.rejects(sync(fixture,fresh,keys),/damaged/)
  const {digest,...broken}={...accepted,registryV2:old.registry}
  write(previous,{...broken,digest:sha(JSON.stringify(broken))})
  await assert.rejects(sync(fixture,fresh,keys),/watermark/)
  write(previous,accepted)
  const withdrawn=await sync(fixture,snapshot(2,3,{withdraw:true}),keys)
  assert.equal(withdrawn.registryV2.revision,3)
  assert.deepEqual(read('src/data/registry.json').catalog.entries,[])
  assert.deepEqual(read('src/data/registry.json').chinese,{})
})

test('only matching plain presentation fields from a canonical package reach the Marketplace',()=>{
  const item={id:'example',version:'1.0.0',minAidesVersion:'0.8.0',name:'Sample',description:'A sample.'}
  const archived=(zh,en='Sample')=>pack(new Map([
    ['component.json',Buffer.from(JSON.stringify(item))],
    ['locales/en.json',Buffer.from(JSON.stringify({'component.name':en,'component.description':item.description}))],
    ...(zh?[['locales/zh-Hans.json',Buffer.from(zh)]]:[])
  ]))
  const translated='{"component.name":"示例","component.description":"示例说明","other":"not for display"}'
  assert.deepEqual(chineseCopy(archived(translated),item),{name:'示例',description:'示例说明'})
  assert.deepEqual(chineseCopy(archived(translated,'Changed'),item),{description:'示例说明'})
  assert.deepEqual(chineseCopy(archived(),item),{})
  for(const bad of [' ',1,{},'{count}','文本\u202e']){
    assert.deepEqual(chineseCopy(archived(JSON.stringify({'component.name':bad})),item),{})
  }
  assert.throws(()=>chineseCopy(archived('{"x":0,"x":1}'),item),/duplicate JSON/)
  assert.throws(()=>chineseCopy(archived(translated),{...item,id:'other'}),/disagree/)
  assert.throws(()=>chineseCopy(Buffer.alloc(42),item),/canonical/)
})

test('readback checks both listing identities, source links, digests and gated installs',async()=>{
  const {verifyMarketplace}=await import('./verify-marketplace.mjs')
  const {parseHTML}=await import('linkedom')
  const entry={id:'sample',repository:'Aides-Project/comp-sample',commit:'a'.repeat(64),name:'Sample',
    digest:'1'.repeat(64),version:'1.2.0',minAidesVersion:'0.8.0',category:'test'}
  const catalog={schemaVersion:2,revision:17,entries:[entry]}
  const source={catalog,installEnabled:true,chinese:{[entry.digest]:{name:'示例'}}}
  const fields={registryV2:{revision:17,schemaVersion:2,digest:sha(JSON.stringify(catalog))}}
  const publication={...fields,digest:sha(JSON.stringify(fields))}
  const load=(mutate=x=>x)=>async path=>{
    const zh=path.startsWith('/zh/'), title=zh?'示例 · Sample':'Sample'
    const html='<html lang="'+(zh?'zh-Hans':'en')+'"><body>'+(path.endsWith('/marketplace')?
      '<div data-channel="2" data-revision="17"><span id="matched">1</span></div>'+
      '<a class="entry" data-category="test" href="'+path+'/sample"><h2>'+title+'</h2><span class="version">Test · 1.2.0</span></a>':
      '<article><h1>'+title+'</h1>Aides 0.8.0+ '+entry.digest+
      '<a href="https://github.com/'+entry.repository+'/tree/'+entry.commit+'">1.2.0</a>'+
      '<a data-download href="https://github.com/Aides-Project/aides-app/releases/latest">Download</a>'+
      '<a href="aides://install/sample">Open</a></article>')+'</body></html>'
    return parseHTML(zh?mutate(html):html).document
  }
  const run=(read,src=source,latest='0.8.0')=>verifyMarketplace(read,src,latest,publication)
  assert.equal(await run(load()),1)
  await assert.rejects(run(load(),{...source,catalog:null,installEnabled:false}),/disagree/)
  await assert.rejects(run(load(),{...source,catalog:{...catalog,entries:[]}}),/signed revision/)
  await assert.rejects(run(load(),{...source,installEnabled:false},'0.7.3'),/marketplace\/sample/)
  for(const text of ['data-revision="17"','/zh/marketplace/sample','示例','· 1.2.0',entry.digest,
    entry.commit,'Aides 0.8.0+','releases/latest','aides://install/sample']){
    await assert.rejects(run(load(html=>html.replace(text,'changed'))),/zh\/marketplace/)
  }
})

test('candidate must match the app and never advances a release or its notes watermark',async t=>{
  const cwd=process.cwd()
  const sample=readFileSync('src/data/upcoming.json')
  const {version}=JSON.parse(sample)
  const history=JSON.parse(readFileSync('src/data/releases.json')).notes.filter(n=>n.version!==version)
  const root=mkdtempSync(join(tmpdir(),'upcoming-'))
  process.chdir(root)
  t.after(()=>{process.chdir(cwd);rmSync(root,{recursive:true,force:true})})
  mkdirSync('public')
  mkdirSync('src/data',{recursive:true})
  writeFileSync('src/data/upcoming.json',sample)
  const save=(name,value)=>writeFileSync('src/data/'+name+'.json',JSON.stringify(value))
  const read=()=>JSON.parse(readFileSync('src/data/releases.json'))
  save('specifications',{commit:'a'.repeat(40)})
  save('registry',{catalog:null,installEnabled:false})
  save('releases',{latest:null,releases:[],notes:[]})
  const base='https://raw.githubusercontent.com/Aides-Project/aides-app/main/distribution/'
  const run=(bytes,notes=history)=>sync({SYNC_NOTES:'true'},async(url,cap)=>{
    if(url===base+'notes.json')return Buffer.from(JSON.stringify(notes))
    assert.equal(url,base+'upcoming/'+version+'.json')
    assert.equal(cap,32*1024)
    assert(bytes,'Do not fetch a retired candidate')
    return bytes
  })
  await assert.rejects(run(Buffer.from('{}')),/differs/)
  assert.deepEqual(read().notes,[])
  const record=await run(sample)
  assert.equal(record.notes,sha(JSON.stringify(history)))
  assert.equal(record.software,undefined)
  assert.deepEqual(read(),{latest:null,releases:[],notes:history})
  // Published data here exists only in the temporary fixture.
  const published=[...history,{...history[0],version,tag:version}]
  await run(null,published)
  assert.deepEqual(read().notes,published)
})
