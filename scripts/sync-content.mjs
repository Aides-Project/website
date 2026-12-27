import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { verify, packagePath, limit } from './upstream/registry.mts'
import { metadata, feed, verifyDMG, verifyPair, maxDMG, base, compare, sha, version } from './upstream/mac.mjs'

import { boundedSnapshot, checkpoints, fingerprint, lastContent, markWithdrawals, previousCopy, signedHistory } from './sync-history.mjs'
import { verifyGitHubClient } from './github-client.mjs'
import { publicFiles } from './public-files.mjs'
import { checkCenter } from './check-center.mjs'
import { buildArtwork } from './component-artwork.mjs'
import { artworkPolicy, requireArtwork } from './require-artwork.mjs'
import { buildCenter } from './component-center.mjs'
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
// The download proof never consumes GitHub presentation data. Pair its
// output with verified notes separately, including for a non-GitHub release.
async function software(previous,download) {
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
    assert(version(v)===v,'Invalid release pin')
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
export async function stable(previous,notes,download=get){
  const verified=await software(previous,download)
  assert(verified.releases.every(item=>notes.some(note=>note.version===item.version)),'Release notes missing')
  return verified
}
function checkWatermark(value,channel){
  assert(value && (value.schemaVersion===undefined ? 1 : value.schemaVersion)===channel &&
    Number.isSafeInteger(value.revision) && value.revision>0 &&
    typeof value.digest==='string' && /^[a-f0-9]{64}$/.test(value.digest),'Invalid registry watermark')
}
async function checkCandidate(notes,download){
  const reviewed=readFileSync('src/data/upcoming.json')
  const draft=upcoming(notes,JSON.parse(reviewed))
  if(draft){
    const url=new URL('upcoming/'+draft.version+'.json',project).href
    assert(reviewed.equals(await download(url,32*1024)),'Candidate differs from the reviewed application notes')
    return sha(reviewed)
  }
}

// Canonicalize optional fields irrespective of the order in which parallel
// jobs finished or a cache hit populated a partial translation.
function ordered(value){
  if(Array.isArray(value))return value.map(ordered)
  if(value && typeof value==='object'){
    return Object.fromEntries(Object.keys(value).sort().map(k=>[k,ordered(value[k])]))
  }
  return value
}

async function display({env,download,trusted,prior,record,local,releases,current,api,warn}){
  const {appHistory}=await import('./app-history.mjs')
  const {marketHistory}=await import('./market-history.mjs')
  api??=(await import('./github.mjs')).github(env)
  let cache
  try{
    cache=await lastContent(prior,download)
  }catch{
    // Never trust an unverified fallback. A damaged optional content snapshot
    // must not prevent a newer signed withdrawal from reaching the site.
    const active=prior.registryV2??prior.registry
    assert(current && (!current.payload || current.watermark.digest!==active?.digest),
      'Cannot replace missing presentation archive without a verified catalog change')
    warn('Previous presentation snapshot unavailable or damaged')
  }
  const fallback=cache?.notes??releases.notes
  try{
    const notes=env.SYNC_NOTES==='true'?JSON.parse(await download(project,512*1024)):[]
    // A partial notes mirror must not discard a reviewed translation. Keep
    // only copy here. appHistory checks each identity against current facts.
    for(const {version,en,zh,original} of fallback){
      if(original===undefined && !notes.some(note=>note.version===version))notes.push({version,en,zh})
    }
    releases.notes=await appHistory(notes,api,{stable:releases.releases,previous:fallback})
  }catch(error){
    const version=error.message?.match(/\b\d+\.\d+\.\d+\b/)?.[0]
    warn('Application history incomplete or inconsistent'+(version?' for '+version:'')+'. Retaining previous verified notes.')
    releases.notes=fallback
  }
  for(const item of releases.releases){
    const copy=releases.notes.find(n=>n.version===item.version)
    assert(copy && [copy.en,copy.zh].every(lang=>Object.values(lang).some(lines=>lines.length)),
      'Verified release requires bilingual notes')
  }
  if(env.SYNC_NOTES==='true'){
    try{
      const digest=await checkCandidate(releases.notes,download)
      if(digest)record.candidate=digest
    }catch(error){
      // A fresh or edited preview must always pass the application comparison.
      if(!prior.candidate || prior.candidate!==sha(readFileSync('src/data/upcoming.json')))throw error
      record.candidate=prior.candidate
      warn('Retaining previously verified candidate')
    }
  }

  const catalogs=current?[current]:[]
  if(current?.payload?.schemaVersion===2){
    // The older client's channel contributes to history only. Never advance
    // the frozen v1 installation watermark or use its recommendation for v2.
    try{
      const legacy=await catalog(prior.legacy??prior.registry,download,trusted)
      if(legacy.payload)catalogs.push(legacy)
      record.legacy=legacy.watermark
    }catch{
      warn('Could not verify legacy history. Retaining prior publication facts.')
      if(prior.legacy)record.legacy=prior.legacy
    }
  }
  const {cursors,witnessed}=await checkpoints(cache,catalogs,api,download,trusted,warn)
  const entries=signedHistory(cache,[...catalogs,...witnessed],warn)
  try{
    await markWithdrawals(entries,api,warn)
  }catch{
    warn('Could not check registration status. Preserving recorded withdrawals.')
  }
  const previous=previousCopy(local.catalog,cache)
  let repositories
  try{
    local.presentation=ordered(await marketHistory(local.catalog,api,{entries,previous,warn,onRepositories:list=>{repositories=list}}))
  }catch{
    warn('Could not refresh component copy. Using previously verified presentation.')
    local.presentation=ordered(previous)
  }
  const bytes=boundedSnapshot({notes:releases.notes,presentation:local.presentation,
    entries:ordered(entries),cursors:ordered(cursors)},warn)
  // The exact same approved content and signed recommendation drive both
  // languages and the static pages. A withdrawal must survive art failures.
  try {
    record.center=await buildCenter(local,'public',{repositories,onWarning:warn})
    checkCenter('public',record.center,entries)
  } catch {
    warn('Component Center presentation unavailable. Publishing signed recommendations alone.')
    record.center=await buildCenter({},'public',{onWarning:warn})
  }
  record.presentation=fingerprint(local.presentation)
  record.content=sha(bytes)
  const active=prior.registryV2??prior.registry
  const changed=!!active && !!current && current.watermark.digest!==active.digest
  return {bytes,...artworkPolicy(local.catalog,entries,cache,changed)}
}

export async function sync(env=process.env,download=get,trusted=keys,{api,warn=console.warn}={}){
  publicFiles('public')
  const prior=existsSync('.previous.json')?read('.previous.json'):{}
  if(env.SITE_LIVE==='true' || existsSync('.previous.json')){
    const {digest,...content}=prior
    assert.equal(digest,sha(JSON.stringify(content)),'Missing or damaged previous publication')
    if(Object.hasOwn(prior,'registry'))checkWatermark(prior.registry,1)
    if(Object.hasOwn(prior,'registryV2'))checkWatermark(prior.registryV2,2)
    if(Object.hasOwn(prior,'legacy'))checkWatermark(prior.legacy,1)
  }
  const releases=read('src/data/releases.json'), local=read('src/data/registry.json')
  const presentation=env.SYNC_PRESENTATION==='true'||!!prior.content
  if(!presentation && env.SYNC_NOTES==='true'){
    releases.notes=releaseNotes(JSON.parse(await download(project,256*1024)))
    await checkCandidate(releases.notes,download)
  }
  const record={commit:env.GITHUB_SHA||'local',specifications:read('src/data/specifications.json').commit}
  if(env.SYNC_RELEASES==='true'||prior.software){
    const result=presentation?await software(prior.software,download):await stable(prior.software,releases.notes,download)
    record.software=result.watermark
    releases.latest=result.latest
    releases.releases=result.releases
  }else assert(!releases.latest && !releases.releases.length)
  // Only a protected deployment setting can start v2. Notifications are
  // wake-ups, never a source of versions, URLs, keys or rollback state.
  let current
  delete local.presentation
  delete local.chinese
  if(env.SYNC_REGISTRY_V2==='true'||prior.registryV2){
    const result=await catalog(prior.registryV2,download,trusted,Date.now(),2)
    // Avoid retiring an existing catalog in favour of an unpopulated new
    // channel. Once live, v2 may explicitly withdraw even the final entry.
    assert(prior.registryV2 || !prior.registry || result.payload.entries.length,
      'Will not replace the previous registry with an empty v2 bootstrap')
    current=result
    local.catalog=result.payload
    local.chinese=result.chinese
    if(prior.registry)record.registry=prior.registry
    record.registryV2=result.watermark
  }else if(env.SYNC_REGISTRY==='true'||prior.registry){
    const result=await catalog(prior.registry,download,trusted)
    current=result
    local.catalog=result.payload
    record.registry=result.watermark
    if(!result.payload)record.registryExpired=true
  }else assert(!local.catalog)
  const projection=presentation && await display({env,download,trusted,prior,record,local,releases,current,api,warn})
  const disabled=env.AIDES_DISABLE_ARTWORK==='1'
  const artwork=await buildArtwork('public',record.center,{onWarning:warn,disabled})
  // Outside the optional copy and encoder fallbacks, before recording changed
  // or publishing any new digest. No failed build may prime a partial cache.
  if(projection)requireArtwork('public',projection.current,{artwork,disabled,withdrawal:projection.withdrawal,warn})
  if(artwork)record.artwork=artwork
  // A reviewed, signed GitHub client can open the native review sheet during
  // the GitHub-only period. Recheck each time, never reuse cached permission.
  delete local.githubClient
  if(env.SITE_LIVE==='true' && presentation && !record.software &&
    local.catalog?.schemaVersion===2 && local.catalog.entries.length){
    try{
      const client=await verifyGitHubClient(api??(await import('./github.mjs')).github(env))
      record.githubClient=client
      local.githubClient=client.version
    }catch{
      warn('Signed GitHub client could not be confirmed. Use the in-app catalog.')
    }
  }
  local.installEnabled=!!local.catalog && supportsCatalog(local.catalog.schemaVersion,releases.latest??local.githubClient)
  record.notes=fingerprint(releases.notes)
  record.digest=sha(JSON.stringify(record))
  write('src/data/registry.json',local)
  write('src/data/releases.json',releases)
  if(projection)writeFileSync('public/publication-content.json',projection.bytes)
  write('public/publication.json',record)
  if(env.GITHUB_OUTPUT)writeFileSync(env.GITHUB_OUTPUT,'changed='+(record.digest!==prior.digest)+'\n',{flag:'a'})
  return record
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url))await sync()
