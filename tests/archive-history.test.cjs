/* Run with node --test tests/archive-history.test.cjs */
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

function harness(){
 const calls=[];
 const example=[
   {id:101,name:'Grupo A',savedAt:'2026-12-23T00:00:00Z',rounds:4,complete:true},
   {id:102,name:'Grupo B',savedAt:'2026-12-22T00:00:00Z',rounds:2,complete:false}
 ];
 const state={results:[
  {round:1,event:'normal',rows:[{id:1,name:'Equipo Uno',score:40,operating:-200,secretAdjustment:-1},{id:2,name:'Equipo Dos',score:60,operating:200}]},
  {round:2,event:'normal',rows:[{id:1,name:'Equipo Uno',score:80,operating:500},{id:2,name:'Equipo Dos',score:70,operating:700}]}
 ]};
 const context={console,Intl,Date,Number,String,RegExp,Array,Map,Blob:globalThis.Blob,
  CBCSync:{rpc:async(name,params)=>{
    calls.push({name,params});
    if(name==='cbc_list_archives')return example;
    if(name==='cbc_get_archive')return {id:params.p_archive_id,name:'Grupo A',savedAt:'2026-12-23T00:00:00Z',state};
    if(name==='cbc_archive_current')return {ok:true,archived:true,id:101};
    if(name==='cbc_archive_and_reset')return {ok:true,archive:{archived:true,id:101}};
    throw Error('Unexpected RPC: '+name);
  }},
  document:{getElementById:()=>null}};
 const src=fs.readFileSync(path.join(__dirname,'..','archive-history.js'),'utf8');
 const api=vm.runInNewContext(src+'\nStrategosArchives;',context);
 return {api,calls,state};
}
test('ranking averages published rounds and sorts by score',()=>{
 const {api,state}=harness();
 const r=api.rankings(state);
 assert.equal(r.length,2);
 assert.equal(r[0].name,'Equipo Dos');
 assert.equal(r[0].average,65);
 assert.equal(r[1].average,60);
});
test('CSV preserves negative numbers and escapes dangerous formulas',()=>{
 const {api,state}=harness();
 state.results[0].rows[0].name='=HYPERLINK("https://example.test")';
 const csv=api.csvText(state);
 assert.match(csv,/Ronda;?/);
 assert.match(csv,/'=HYPERLINK/);
 assert.match(csv,/'-200'|"-200"/);
 assert.equal(csv.includes('";=HYPERLINK'),false);
});
test('only teacher RPC methods are used for listing and viewing',async()=>{
 const {api,calls}=harness();
 const rows=await api.refresh();
 assert.equal(rows.length,2);
 await api.open(101);
 assert.deepEqual(calls.map(x=>x.name),['cbc_list_archives','cbc_get_archive']);
 assert.equal(calls[1].params.p_archive_id,101);
});
test('snapshot does not reset or modify the active game',async()=>{
 const {api,calls}=harness();
 await api.archiveCurrent('Organización de Empresas - Grupo A');
 assert.deepEqual(calls.map(x=>x.name),['cbc_archive_current','cbc_list_archives']);
});
test('archive and reset uses one atomic server operation',async()=>{
 const {api,calls}=harness();
 await api.resetAndArchive('Organización de Empresas - Grupo B');
 assert.equal(calls[0].name,'cbc_archive_and_reset');
 assert.equal(calls[0].params.p_name,'Organización de Empresas - Grupo B');
});
