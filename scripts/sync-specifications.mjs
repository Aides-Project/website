// Import reviewed documentation as static text only. Never run source checkout code.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
const source = process.argv[2]
const commit = process.argv[3]
assert(source && /^[a-f0-9]{40}$/.test(commit), 'provide a components checkout and full reviewed commit')
const read = path => execFileSync('git', ['-C', source, 'show', commit+':'+path], {encoding:'utf8',maxBuffer:524288})
const base = 'https://github.com/Aides-Project/components/blob/'+commit+'/'
const schemaDir = 'public/schemas/v1/'
mkdirSync(schemaDir,{recursive:true})
mkdirSync('public/developers/components',{recursive:true})
for(const name of ['component','connector','shape','ui','locale']){
  const file=name+'.json'
  const raw=read('schemas/v1/'+file)
  assert.equal(JSON.parse(raw).$id?.split('/').pop(),file)
  writeFileSync(schemaDir+file,raw)
}
const spec=read('specifications/v1/README.md').replaceAll('](../../',']('+base).replace(base+'examples/writing)',base.replace('/blob/','/tree/')+'examples/writing)')
assert(!/<\/?[a-zA-Z]|javascript:|data:text|\]\(\/\//i.test(spec))
const at=spec.indexOf('## Operations')
assert(at>0)
const link='\n\n[Component Schema v1]('+base+'specifications/v1/README.md) · [MIT license]('+base+'LICENSE)\n'
writeFileSync('public/developers/components/manifest.md',spec+link)
writeFileSync('public/developers/components/permissions.md','# Permissions and operations\n\n'+spec.slice(at)+link)
writeFileSync('src/data/specifications.json',JSON.stringify({commit})+'\n')
