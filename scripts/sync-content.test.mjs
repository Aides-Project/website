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
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sync } from './sync-content.mjs'
import { sha } from './upstream/mac.mjs'
import { pack } from './upstream/archive.mts'
import { chineseCopy } from './marketplace-copy.mjs'
import { reviewedClient } from './github-client.mjs'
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
  const withClient={...fields,githubClient:reviewedClient}
  const proof={...withClient,digest:sha(JSON.stringify(withClient))}
  const github={...source,githubClient:reviewedClient.version}
  assert.equal(await verifyMarketplace(load(),github,null,proof),1)
  await assert.rejects(verifyMarketplace(load(),github,null,publication))
  await assert.rejects(verifyMarketplace(load(),source,null,proof))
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
  const en={added:['Open the catalog.'],improved:[],fixed:[]}
  const zh={...en,added:['打开目录。']}
  const version='1.2.4'
  const published=['1.2.3',version].map(version=>({version,en,zh}))
  const history=published.slice(0,1)
  const sample=Buffer.from(JSON.stringify({version,en,zh}))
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
  },undefined,{api:{
    json:async()=>({id:1467282281,owner:{id:368857922},full_name:'Aides-Project/aides-app',private:false,fork:false,archived:false}),
    list:async path=>notes.map(({version},i)=>path.endsWith('/tags') ?
      {name:version,commit:{sha:sha(version).slice(0,40)}} :
      {draft:false,prerelease:false,tag_name:version,id:i+1,published_at:'2025-01-01T00:00:00Z',
        body:'### Added\n\n- Open the catalog.',html_url:'https://github.com/Aides-Project/aides-app/releases/tag/'+version})
  }})
  await assert.rejects(run(Buffer.from('{}')),/differs/)
  assert.deepEqual(read().notes,[])
  const record=await run(sample)
  assert.equal(record.notes,sha(JSON.stringify(read().notes)))
  assert.equal(record.software,undefined)
  const projected=()=>read().notes.map(({version,en,zh})=>({version,en,zh}))
  assert.deepEqual(projected(),history)
  assert.equal(read().latest,null)
  assert.deepEqual(read().releases,[])
  await run(null,published)
  assert.deepEqual(projected(),published)
})

test('presentation uses both signed channels, retains proven history and never gates withdrawals',async t=>{
  const cwd=process.cwd()
  const root=mkdtempSync(join(tmpdir(),'website-content-'))
  process.chdir(root)
  t.after(()=>{process.chdir(cwd);rmSync(root,{recursive:true,force:true})})
  mkdirSync('public')
  mkdirSync('src/data',{recursive:true})
  const save=(file,value)=>writeFileSync(file,JSON.stringify(value))
  const read=file=>JSON.parse(readFileSync(file,'utf8'))
  const now=Date.now()
  const timestamp=offset=>new Date(now+offset).toISOString().slice(0,19)+'Z'
  const {privateKey,publicKey}=generateKeyPairSync('ed25519')
  const keys={local:publicKey.export({type:'spki',format:'der'}).subarray(-32).toString('base64')}
  const registry=new Map(), versions=new Map()
  function publish(channel,revision,version){
    const sample=channels.cases[channel===1?0:2]
    const entry=JSON.parse(Buffer.from(JSON.parse(sample.document).payload,'base64')).entries[0]
    if(version){
      entry.commit=sha(version)
      entry.version=version
      entry.filename=entry.id+'-'+version+'.zip'
      const zip=pack(new Map([['component.json',Buffer.from(JSON.stringify(entry))]]))
      Object.assign(entry,{digest:sha(zip),size:zip.length})
      registry.set(packagePath(entry),zip)
      versions.set(entry.commit,entry)
    }
    const bytes=Buffer.from(JSON.stringify({schemaVersion:channel,revision,issuedAt:timestamp(-120000),
      expiresAt:timestamp(3600000),entries:version?[entry]:[]}))
    const document=Buffer.from(JSON.stringify({keyId:'local',payload:bytes.toString('base64'),
      signature:sign(null,bytes,privateKey).toString('base64')}))
    registry.set('v'+channel+'/index.json',document)
    registry.set('v'+channel+'/snapshots/'+revision+'.json',document)
  }
  publish(1,1,'1.0.0')
  publish(2,1,'1.1.0')
  const title={added:['Changes'],fixed:[],improved:[]}
  const draft={version:'1.0.1',en:title,zh:{...title,added:['更新']}}
  save('src/data/upcoming.json',draft)
  save('src/data/specifications.json',{commit:'a'.repeat(40)})
  const warnings=[]
  let previous,snapshot,offline=false,about='Approved description',floor,body='### Added\n\n- Changes',released=false,missingCopy=false,translationsOffline=false
  const load=async url=>{
    if(url.startsWith('https://registry.aides.dev/')){
      const response=registry.get(url.slice('https://registry.aides.dev/'.length))
      if(!response)throw Error('Missing package')
      return response
    }
    if(url==='https://aides.dev/publication-content.json?digest='+previous?.content)return snapshot
    if(offline)throw Error('Offline')
    if(translationsOffline && url.endsWith('/notes.json'))throw Error('Mirror unavailable')
    if(url.endsWith('/notes.json'))return Buffer.from(JSON.stringify(missingCopy?[draft]:[{...draft,version:'1.0.0'},draft]))
    assert(!released && url.endsWith('/upcoming/1.0.1.json'))
    return Buffer.from(JSON.stringify(draft))
  }
  const owner={login:'Aides-Project',id:368857922}
  const repo={private:false,archived:false,fork:false,owner}
  const app='/repos/Aides-Project/aides-app'
  const api={
    async json(path){
      if(offline)throw Error('Offline')
      if(path.endsWith('/git/ref/heads/main'))return {ref:'refs/heads/main',object:{type:'commit',sha:'9'.repeat(40)}}
      return {...repo,full_name:path.slice(7),id:path===app?1467282281:1497383246}
    },
    async list(path){
      if(offline)throw Error('Offline')
      if(path.startsWith(app)){
        return (released?['1.0.0','1.0.1']:['1.0.0']).map((v,i)=>path.endsWith('/tags')?
          {name:v,commit:{sha:sha(v).slice(0,40)}}:
          {draft:false,prerelease:false,id:i+1,tag_name:v,published_at:timestamp(i*1000-60000),body,
            html_url:'https://github.com/Aides-Project/aides-app/releases/tag/'+v})
      }
      if(path.startsWith('/orgs/'))return [{...repo,id:123,name:'comp-writing',full_name:'Aides-Project/comp-writing',description:about}]
      if(path.endsWith('/tags'))return [...versions.values()].map(e=>({name:'v'+e.version,commit:{sha:e.commit}}))
      return []
    },
    async raw(name,commit,file){
      if(offline)throw Error('Offline')
      if(name==='components'){
        assert.equal(file,'registry/entries/writing.json')
        return JSON.stringify({id:'writing',repositoryID:123,withdrawnThrough:floor})
      }
      const entry=versions.get(commit)
      if(file.includes('.zh-Hans.'))throw Object.assign(Error('Absent'),{status:404})
      if(file==='component/component.json')return JSON.stringify(entry)
      if(file==='README.md')return '## Overview\n\nVersion '+entry.version+'\n'
      return '## '+entry.version+'\n\n### Added\n\n- New features.\n'
    }
  }
  const run=async(extra={})=>{
    save('src/data/releases.json',{latest:null,releases:[],notes:[]})
    save('src/data/registry.json',{catalog:null,installEnabled:true,githubClient:reviewedClient.version})
    if(previous)save('.previous.json',previous)
    const record=await sync({SITE_LIVE:previous?'true':'false',SYNC_NOTES:'true',SYNC_PRESENTATION:'true',SYNC_REGISTRY_V2:'true',...extra},load,keys,
      {api,warn:text=>warnings.push(text)})
    previous=record
    snapshot=readFileSync('public/publication-content.json')
    const data=read('src/data/registry.json')
    assert.equal(record.content,sha(snapshot))
    for(const locale of ['en','zh']){
      const file='public/component-center/v1/'+locale+'/index.json'
      assert.equal(record.center[locale],sha(readFileSync(file)))
      const projected=read(file)
      assert.deepEqual(projected.entries.map(i=>i.id),data.catalog.entries.map(i=>i.id))
      for(const item of projected.entries){
        const detail=read('public'+item.detail.path)
        assert.equal(detail.locale,locale)
        assert.equal(detail.digest,item.digest)
        assert(!detail.history.some(r=>data.presentation[item.id].history.some(h=>h.version===r.version&&h.withdrawn)))
      }
    }
    assert.equal(record.notes,sha(JSON.stringify(read('src/data/releases.json').notes)))
    assert.equal(record.presentation,sha(JSON.stringify(data.presentation)))
    assert.deepEqual(JSON.parse(snapshot).presentation,data.presentation)
    assert.equal(data.installEnabled,false)
    assert.equal(data.githubClient,undefined)
    assert.equal(record.githubClient,undefined)
    assert.equal(sha(JSON.stringify(data.catalog)),record.registryV2.digest)
    return data.presentation.writing
  }
  const first=await run()
  assert.equal(first.description,about)
  assert.deepEqual(first.history.map(row=>row.version),['1.1.0','1.0.0'])
  assert.equal(first.readme.en.sections[0].markdown,'Version 1.1.0')
  assert.equal(previous.registry,undefined)
  assert.equal(previous.legacy.revision,1)
  assert(previous.candidate)
  assert.deepEqual(JSON.parse(snapshot).notes.map(note=>note.version),['1.0.0'])
  const initial=previous
  await run()
  assert.deepEqual(previous,initial)
  about='Changed About only'
  assert.equal((await run()).description,about)
  assert.notEqual(previous.presentation,initial.presentation)
  assert.equal(previous.notes,initial.notes)
  const firstCopy=JSON.parse(snapshot).notes[0]
  assert.deepEqual(firstCopy.zh.added,['更新'])
  const previousRevision=previous
  body='### Improved\n\n- Changed body only\n\n### Added\n\n- Changes'
  await run({GITHUB_OUTPUT:'edits'})
  const revised=JSON.parse(snapshot).notes[0]
  for(const key of ['tag','releaseID','url','commit','publishedAt'])assert.equal(firstCopy[key],revised[key])
  assert.deepEqual(revised.headings.map(group=>group.text),['Improved','Added'])
  assert.deepEqual(revised.en.improved,['Changed body only'])
  assert.deepEqual(revised.zh.added,['更新'])
  assert.deepEqual(revised.zh.improved,['Changed body only'])
  for(const key of ['content','notes','digest'])assert.notEqual(previous[key],previousRevision[key])
  await run({GITHUB_OUTPUT:'edits'})
  assert.equal(readFileSync('edits','utf8'),'changed=true\nchanged=false\n')
  translationsOffline=true
  body='### Added\n\n- Changes\n- Latest revision'
  await run()
  assert.deepEqual(JSON.parse(snapshot).notes[0].zh.added,['更新','Latest revision'])
  translationsOffline=false
  released=true
  await run()
  assert(!previous.candidate)
  assert.equal(JSON.parse(snapshot).notes.length,2)
  const complete=previous
  missingCopy=true
  await run()
  assert.deepEqual(previous,complete)
  const intact=snapshot
  snapshot=Buffer.from('tampered')
  await assert.rejects(run(),/Cannot replace missing presentation archive/)
  snapshot=intact
  // Previous public proof and a stale generated version must never survive
  // an offline check. Removing the proof alone changes the publication.
  const {digest:oldDigest,...fields}=complete
  const prior={...fields,githubClient:reviewedClient}
  previous={...prior,digest:sha(JSON.stringify(prior))}
  assert.notEqual(previous.digest,oldDigest)
  offline=true
  await run()
  assert.deepEqual(previous,complete)
  assert(warnings.some(text=>text.includes('Retaining previous verified notes')))
  assert(warnings.some(text=>text.includes('Signed GitHub client could not be confirmed')))
  publish(2,2,'1.2.0')
  const partial=await run()
  assert.equal(partial.readme,undefined)
  assert.deepEqual(partial.history.map(row=>row.version),['1.2.0','1.1.0','1.0.0'])
  offline=false
  registry.set('v1/snapshots/1.json',Buffer.from('tamper'))
  floor='1.0.0'
  const rebuilt=await run()
  assert.equal(rebuilt.readme.en.sections[0].markdown,'Version 1.2.0')
  assert.equal(rebuilt.history.at(-1).withdrawn,true)
  assert(!rebuilt.history[1].withdrawn)
  floor=undefined
  assert.equal((await run()).history.at(-1).withdrawn,true)
  assert(warnings.some(text=>text.includes('legacy history')))
  // Add a process-local artwork pin and a single approved variant. An
  // optimization-only change must be published exactly once, independently
  // of the signed catalog. No network request may supply synthetic artwork.
  const {default:sharp}=await import('sharp')
  const {default:lock}=await import('./center-art-lock.json',{with:{type:'json'}})
  const {default:decisions}=await import('./artwork-decisions.json',{with:{type:'json'}})
  const {encodeArtwork}=await import('./artwork-codec.mjs')
  const image=await sharp({create:{width:1024,height:1024,channels:4,background:'#90abcdaa'}}).png().toBuffer()
  const source=sha(image)
  const pin={id:'writing',repositoryID:123,commit:'a'.repeat(40),sha256:{illustration:source,
    banner:sha('banner'),color:sha('color'),mono:sha('mono')}}
  lock.components.push(pin)
  t.after(()=>assert.equal(lock.components.pop(),pin))
  mkdirSync('.center-art-cache',{recursive:true})
  writeFileSync('.center-art-cache/'+source,image)
  offline=true
  await assert.rejects(run({GITHUB_OUTPUT:'blocked'}), /Incomplete reviewed artwork .*writing\/color/)
  assert(!existsSync('blocked'))
  // Even an explicit WebP rollback must still publish every reviewed PNG.
  await assert.rejects(run({AIDES_DISABLE_ARTWORK:'1'}), /Incomplete reviewed artwork/)
  const icon=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72"><circle cx="36" cy="36" r="15" fill="#000000"/></svg>')
  const banner=await sharp({create:{width:1792,height:512,channels:3,background:'#89abcd'}}).png().toBuffer()
  for(const [kind,data] of Object.entries({mono:icon,color:icon,banner})){
    pin.sha256[kind]=sha(data)
    writeFileSync('.center-art-cache/'+pin.sha256[kind],data)
  }
  await run()
  const plain=previous
  assert.equal(plain.artwork,undefined)
  const [ref]=read('public/component-center/v1/en/index.json').entries[0].assets.illustration
  const webp=await encodeArtwork(readFileSync('public'+ref.path),'lossless')
  const approval={id:'writing',kind:'illustration',source,png:ref.sha256,scale:ref.scale,
    mode:'lossless',format:'webp',sha256:sha(webp),bytes:webp.length}
  decisions.entries.push(approval)
  t.after(()=>assert.equal(decisions.entries.pop(),approval))
  const output={GITHUB_OUTPUT:'result'}
  await run(output)
  const optimized=previous
  const manifest='public/component-artwork/v1/index.json'
  assert.equal(optimized.artwork,sha(readFileSync(manifest)))
  assert.deepEqual(optimized.center,plain.center)
  assert.notEqual(optimized.digest,plain.digest)
  await run(output)
  assert.deepEqual(previous,optimized)
  await run({...output,AIDES_DISABLE_ARTWORK:'1'})
  assert.deepEqual(previous,plain)
  assert(!existsSync(manifest))
  await run(output)
  assert.deepEqual(previous,optimized)
  assert.equal(readFileSync('result','utf8'),'changed=true\nchanged=false\nchanged=true\nchanged=true\n')
  publish(2,3)
  assert.equal(await run(),undefined)
  assert.deepEqual(JSON.parse(snapshot).presentation,{})
  assert.equal(JSON.parse(snapshot).entries.length,3)
  assert.equal(previous.registryV2.revision,3)
  assert.equal(previous.artwork,undefined)
  assert(!existsSync(manifest))
  assert.equal(previous.notes,complete.notes)
})

test('public history confirms a missed activation, rejects an isolated snapshot and preserves evidence offline',async()=>{
  const {checkpoints,signedHistory}=await import('./sync-history.mjs')
  const {privateKey,publicKey}=generateKeyPairSync('ed25519')
  const keys={local:publicKey.export({type:'spki',format:'der'}).subarray(-32).toString('base64')}
  const entry=JSON.parse(Buffer.from(JSON.parse(channels.cases[0].document).payload,'base64')).entries[0]
  const zip=Buffer.from('synthetic')
  Object.assign(entry,{digest:sha(zip),size:zip.length})
  const now=Date.now()
  const date=n=>new Date(now+n*1000).toISOString().slice(0,19)+'Z'
  // Keep synthetic activations beyond the mirrored production receipts.
  const {default:receipts}=await import('./upstream/publications.json',{with:{type:'json'}})
  const revision=Math.max(...receipts.filter(row=>row.schemaVersion===1).map(row=>row.revision))+1
  const payload={schemaVersion:1,revision,issuedAt:date(-600),expiresAt:date(-200),entries:[entry]}
  const bytes=Buffer.from(JSON.stringify(payload))
  const document=Buffer.from(JSON.stringify({keyId:'local',payload:bytes.toString('base64'),
    signature:sign(null,bytes,privateKey).toString('base64')}))
  const current={payload:{...payload,revision:revision+1,issuedAt:date(-100),expiresAt:date(60),entries:[]},
    watermark:{revision:revision+1,digest:'3'.repeat(64)}}
  const previous={cursors:{1:{revision:revision-1,publishedAt:date(-700)}}}
  const repo={id:1497383246,full_name:'Aides-Project/components',owner:{id:368857922}}
  const passed={status:'completed',conclusion:'success'}
  const job={...passed,run_attempt:1,head_branch:'main',head_sha:'a'.repeat(40),workflow_name:'Official registry',run_id:1}
  const run={...job,id:1,workflow_id:457630060,path:'.github/workflows/registry.yml',repository:repo,head_repository:repo,
    event:'schedule',updated_at:date(-250),run_started_at:date(-550)}
  const jobs=[
    {...job,name:'reconcile',steps:[{...passed,name:'Rebuild from reviewed Git data and publish enabled channels',
      started_at:date(-540),completed_at:date(-450)}]},
    {...job,name:'receipts',steps:[{...passed,name:'Collect public read-back evidence',
      started_at:date(-420),completed_at:date(-400)}]},
    {...job,name:'Public registry v1/r'+revision+'/'+sha(bytes)+'/'+date(-500),started_at:date(-350)}
  ]
  let downloaded=0,confirmed=false
  const api={json:async path=>path.includes('/jobs?')?{total_count:3,jobs}:
    {total_count:confirmed?1:0,workflow_runs:confirmed?[run]:[]}}
  const load=async url=>{
    downloaded++
    return url.endsWith('/v1/snapshots/'+revision+'.json')?document:zip
  }
  const verify=async(read=load)=>checkpoints(previous,[current],api,read,keys,()=>{})
  assert.deepEqual((await verify()).witnessed,[])
  assert.equal(downloaded,0)
  confirmed=true
  assert.deepEqual((await verify(async url=>url.endsWith('.zip')?Buffer.from('bad'):document)).witnessed,[])
  const {witnessed,cursors}=await verify()
  assert.equal(witnessed.length,1)
  assert.equal(cursors[1].revision,revision)
  const entries=signedHistory(previous,[current,...witnessed],assert.fail)
  assert.equal(entries[0].publishedAt,date(-500))
  const cached={cursors,entries}
  const offline=await checkpoints(cached,[current],{json:async()=>{throw Error('offline')}},load,keys,()=>{})
  assert.deepEqual(offline.cursors,cursors)
  assert.deepEqual(signedHistory(cached,[current,...offline.witnessed],assert.fail),entries)
})


test('large optional documents degrade to links without removing a verified withdrawal',async()=>{
  const {boundedSnapshot}=await import('./sync-history.mjs')
  const history=[{version:'1.0.0',withdrawn:true,url:'https://example.org/release',cached:'current',en:'x'.repeat(2048)}]
  const content={notes:[],presentation:{writing:{history}},entries:[]}
  const warnings=[]
  const bytes=boundedSnapshot(content,text=>warnings.push(text),512)
  assert(bytes.length<=512)
  assert.equal(warnings.length,1)
  assert.deepEqual(JSON.parse(bytes).presentation.writing.history,[{
    version:'1.0.0',withdrawn:true,url:'https://example.org/release'
  }])
  assert.deepEqual(JSON.parse(bytes),content)
})
