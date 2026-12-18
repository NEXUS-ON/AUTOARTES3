import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

test('El panel compilado muestra el acceso, identifica otra cuenta y carga el formulario del propietario', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'auto-artes-panel-'))
  const prev = { fetch:globalThis.fetch, document:globalThis.document, location:globalThis.location }
  t.after(() => {
    Object.assign(globalThis,prev)
    rmSync(dir,{ recursive:true,force:true })
  })
  writeFileSync(join(dir,'package.json'),'{"type":"module"}')
  execFileSync(process.env.PYTHON || 'python3',[fileURLToPath(new URL('../cloud/build.py',import.meta.url)),dir])
  const {default:worker} = await import(pathToFileURL(join(dir,'dist/server/index.js')))
  const site='https://tienda.example'
  const asset = async name => {
    const res=await worker.fetch(new Request(site+'/'+name),{}, {})
    assert.equal(res.status,200,name)
    return res.text()
  }
  const html=await asset('panel.html')
  assert.match(html,/src="panel\.js\b/)
  for(const name of ['panel','ops','ui','legal-ui','legal','business','exchange','editor','records','publication']) {
    writeFileSync(join(dir,name+'.js'),await asset(name+'.js'))
  }
  const el=()=>({addEventListener(){},setAttribute(key,val){this[key]=val},querySelectorAll(){return []}})
  const root=el(), form={...el(),elements:{username:{}},querySelector:el}
  root.querySelector=sel=>sel==='form'?form:el()
  globalThis.document={body:el(),getElementById:name=>name==='ops-root'?root:el()}
  globalThis.location=new URL(site+'/panel.html')
  const owner='persona@example.test'
  const env={DB:{},ADMIN_EMAIL:owner,PORTAL_KEY:Buffer.alloc(32,1).toString('base64')}
  for(const [id,email] of [['publico',''],['equivocada','otro@example.test'],['propietaria',owner],['falla','']]){
    const headers=email?{'oai-authenticated-user-id':'local','oai-authenticated-user-email':email}:{}
    root.innerHTML='Cargando panel…'
    root['aria-busy']='true'
    const requests=[]
    globalThis.fetch=async input=>{
      const url=new URL(input,site)
      requests.push(url.pathname)
      if(id==='falla')throw Error('Sin conexión')
      if(url.pathname==='/api/meta')return Response.json({hosted:true,authorized:email===owner,legalVersion:'1.2'})
      if(url.pathname==='/api/content')return Response.json({products:[],categories:[],works:[],quotes:[]})
      return worker.fetch(new Request(url,{headers}),env,{})
    }
    await import(pathToFileURL(join(dir,'panel.js')).href+'?caso='+id)
    assert.equal(root['aria-busy'],'false',id)
    if(id==='publico'){
      assert.match(root.innerHTML,/signin-with-chatgpt\?return_to=%2Fpanel.html/)
      assert.deepEqual(requests,['/api/session'])
    }
    if(id==='equivocada')assert.match(root.innerHTML,/signout-with-chatgpt/)
    if(id==='propietaria'){
      assert.match(root.innerHTML,/id="ops-login"/)
      assert.equal(form.elements.username.value,'admin')
      assert.equal(form.elements.username.readOnly,true)
    }
    if(id==='falla')assert.match(root.innerHTML,/Reintentar/)
  }
})
