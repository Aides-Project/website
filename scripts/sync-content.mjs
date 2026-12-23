import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { verify, packagePath, limit } from './upstream/registry.mts'
import { metadata, feed, verifyDMG, verifyPair, maxDMG, base, compare, sha, version } from './upstream/mac.mjs'

import { chineseCopy } from './marketplace-copy.mjs'
import { upcoming } from '../src/lib/upcoming.ts'
import { supportsCatalog } from '../src/lib/compatibility.ts'

const registry = 'https://registry.aides.dev/'
const project = 'https://raw.githubusercontent.com/Aides-Project/aides-app/main/distribution/notes.json'
const read = path => JSON.parse(readFileSync(path,'utf8'))
const keys = read('scripts/upstream/keys.json')
const write = (path,value) => writeFileSync(path,JSON.stringify(value,null,2)+'\n')
export async function get(url, cap, request=fetch) {
  const response=await request(url,{redirect:'error',signal:AbortSignal.timeout(120000),credentials:'omit'})
  assert.equal(response.status,200,'Could not read '+url)
  assert(+response.headers.get('content-length')<=cap)
  const chunks=[]
  let size=0
  for await(const part of response.body){
    size+=part.byteLength
    assert(size<=cap,'Oversize object')
    chunks.push(part)
  }
  return Buffer.concat(chunks)
}
export async function catalog(previous, download=get, trusted=keys, now=Date.now(), channel=1){
  assert(channel===1 || channel===2)
  const root=registry+'v'+channel+'/'
  const bytes=await download(root+'index.json',limit)
  let checked
  try {
    checked=verify(bytes,trusted,previous,now,channel)
  } catch(error) {
    // Only the already accepted, signed payload may age out. Do not publish
    // an entry, discard the watermark or turn a failed request into an empty catalog.
    if(channel!==1 || !previous || error.message!=='Registry: expired')throw error
    const payload=Buffer.from(JSON.parse(bytes).payload,'base64')
    assert.equal(sha(payload),previous.digest,'Expired payload differs from the accepted registry')
    assert.equal(JSON.parse(payload).revision,previous.revision)
    const snapshot=await download(root+'snapshots/'+previous.revision+'.json',limit)
    assert(bytes.equals(snapshot),'Expired index and immutable snapshot differ')
    return {payload:null,watermark:previous}
  }
  const {payload,digest}=checked
  const snapshot=await download(root+'snapshots/'+payload.revision+'.json',limit)
  assert(bytes.equals(snapshot),'Current index and immutable snapshot differ')
  const chinese={}
  for(const item of payload.entries){
    const zip=await download(registry+packagePath(item),item.size)
    assert(zip.length===item.size && sha(zip)===item.digest,'Package mismatch for '+item.id)
    if(channel===2)chinese[item.digest]=chineseCopy(zip,item)
  }
  const watermark={revision:payload.revision,digest}
  if(channel===2)watermark.schemaVersion=2
  return channel===2 ? {payload,watermark,chinese} : {payload,watermark}
}
function releaseNotes(items){
  const seen=new Set()
  assert(Array.isArray(items))
  for(const note of items){
    assert.equal(note.version,version(note.tag))
    assert(/^[0-9a-f]{40}$/.test(note.commit) && !seen.has(note.version))
    seen.add(note.version)
    assert(Number.isFinite(Date.parse(note.publishedAt)))
    for (const lang of ['en','zh']) for(const section of ['added','fixed','improved','upgrade']){
      const values=note[lang][section]
      assert(Array.isArray(values) && values.every(line=>typeof line==='string' && line.length<2000 && !/[<>]/.test(line)))
    }
  }
  return items
}
export async function stable(previous,notes,download=get) {
  const current=await download(base+'latest.json',16384), latest=metadata(current)
  const info=feed(await download(base+'appcast.xml',1024*1024))
  verifyPair(latest,info)
  if(previous){
    assert((previous.version===latest.version && previous.build===latest.build && previous.digest===sha(current)) ||
      (previous.build<latest.build && compare(previous.version,latest.version)<0),'Software rollback or replacement')
  }
  const releases=[]
  // Only previously verified releases and this signed recommendation qualify.
  const pins={...previous?.history,[latest.version]:sha(current)}
  for(const [v,digest] of Object.entries(pins)){
    assert(version(v)===v && notes.some(n=>n.version===v),'Release notes missing')
    const raw=await download(base+v+'/release.json',16384)
    assert.equal(sha(raw),digest)
    const record=metadata(raw)
    assert.equal(record.version,v)
    const sums=await download(record.checksumsURL,1024)
    assert.equal(sums.toString(),record.sha256+'  '+record.filename+'\n')
    const file=await download(record.downloadURL,Math.min(maxDMG,record.sizeBytes))
    assert(file.length===record.sizeBytes && sha(file)===record.sha256)
    if(v===latest.version)verifyDMG(info,file)
    releases.push(record)
  }
  return {releases:releases.sort((a,b)=>b.build-a.build),latest:latest.version,
    watermark:{build:latest.build,version:latest.version,digest:sha(current),history:pins}}
}
function checkWatermark(value,channel){
  assert(value && (value.schemaVersion===undefined ? 1 : value.schemaVersion)===channel &&
    Number.isSafeInteger(value.revision) && value.revision>0 &&
    typeof value.digest==='string' && /^[a-f0-9]{64}$/.test(value.digest),'Invalid registry watermark')
}
export async function sync(env=process.env,download=get,trusted=keys){
  const prior=existsSync('.previous.json')?read('.previous.json'):{}
  if(env.SITE_LIVE==='true' || existsSync('.previous.json')){
    const {digest,...content}=prior
    assert.equal(digest,sha(JSON.stringify(content)),'Missing or damaged previous publication')
    if(Object.hasOwn(prior,'registry'))checkWatermark(prior.registry,1)
    if(Object.hasOwn(prior,'registryV2'))checkWatermark(prior.registryV2,2)
  }
  const releases=read('src/data/releases.json'), local=read('src/data/registry.json')
  if(env.SYNC_NOTES==='true'){
    releases.notes=releaseNotes(JSON.parse(await download(project,256*1024)))
    const reviewed=readFileSync('src/data/upcoming.json')
    const draft=upcoming(releases.notes,JSON.parse(reviewed))
    if(draft){
      const url=new URL('upcoming/'+draft.version+'.json',project).href
      assert(reviewed.equals(await download(url,32*1024)),'Candidate differs from the reviewed application notes')
    }
  }
  const record={commit:env.GITHUB_SHA||'local',specifications:read('src/data/specifications.json').commit}
  if(env.SYNC_RELEASES==='true'||prior.software){
    const result=await stable(prior.software,releases.notes,download)
    record.software=result.watermark
    releases.latest=result.latest
    releases.releases=result.releases
  }else assert(!releases.latest && !releases.releases.length)
  // Only a protected deployment setting can start v2. Notifications are
  // wake-ups, never a source of versions, URLs, keys or rollback state.
  delete local.chinese
  if(env.SYNC_REGISTRY_V2==='true'||prior.registryV2){
    const result=await catalog(prior.registryV2,download,trusted,Date.now(),2)
    // Avoid retiring an existing catalog in favour of an unpopulated new
    // channel. Once live, v2 may explicitly withdraw even the final entry.
    assert(prior.registryV2 || !prior.registry || result.payload.entries.length,
      'Will not replace the previous registry with an empty v2 bootstrap')
    local.catalog=result.payload
    local.chinese=result.chinese
    if(prior.registry)record.registry=prior.registry
    record.registryV2=result.watermark
  }else if(env.SYNC_REGISTRY==='true'||prior.registry){
    const result=await catalog(prior.registry,download,trusted)
    local.catalog=result.payload
    record.registry=result.watermark
    if(!result.payload)record.registryExpired=true
  }else assert(!local.catalog)
  local.installEnabled=!!local.catalog && supportsCatalog(local.catalog.schemaVersion,releases.latest)
  record.notes=sha(JSON.stringify(releases.notes))
  record.digest=sha(JSON.stringify(record))
  write('src/data/registry.json',local)
  write('src/data/releases.json',releases)
  write('public/publication.json',record)
  if(env.GITHUB_OUTPUT)writeFileSync(env.GITHUB_OUTPUT,'changed='+(record.digest!==prior.digest)+'\n',{flag:'a'})
  return record
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url))await sync()
