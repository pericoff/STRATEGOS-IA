/* Four-round rehearsal of the actual web engine. No network or production data touched. */
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const dir=path.join(__dirname,'..');

function loadEngine(){
 const choices=new Function(fs.readFileSync(path.join(dir,'strategic-choices.js'),'utf8')+'\nreturn StrategicChoices;')();
 const crisis=new Function(fs.readFileSync(path.join(dir,'secret-events.js'),'utf8')+'\nreturn SecretEvents;')();
 const html=fs.readFileSync(path.join(dir,'profesor.html'),'utf8');
 const inline=html.substring(html.lastIndexOf('<script>')+8,html.lastIndexOf('</script>'));
 const end=inline.indexOf("\ndocument.addEventListener('click'");
 assert.ok(end>0,'Expected bootstrapping event listener');
 const calls=[];
 const mockSync={rpc:async(name,params={})=>{
   calls.push(name);
   if(name==='cbc_teacher_save')return {version:(params.p_version||0)+1};
   if(name==='cbc_archive_current')return {archived:true,ok:true};
   throw Error('Unexpected RPC '+name);
 }};
 const factory=new Function('StrategicChoices','SecretEvents','CBCSync','localStorage','document','StrategosArchives','StrategosReports','StrategosScoreAudit','StrategosAdvisor','alert','console',inline.slice(0,end)+'\nreturn {setDb(x){db=x;},getDb(){return db;},compute,execute,nextRound,cumulativeStandings,finalEvaluation,videoSource,quickBrief,valid};');
 const engine=factory(choices,crisis,mockSync,{getItem:()=>null},{getElementById:()=>({dataset:{}}),querySelectorAll:()=>[]},{refresh:async()=>{}},{},{},{},msg=>{throw Error('Unexpected alert: '+msg)},console);
 return {engine,calls,crisis};
}

test('Five videos are configured, with valid YouTube URLs and embedded player',()=>{
 const {engine}=loadEngine();
 const data=JSON.parse(fs.readFileSync(path.join(dir,'videos.json'),'utf8'));
 assert.equal(data.videos.length,5);
 for(const url of data.videos){
   assert.match(url,/^https:\/\/youtu\.be\/[A-Za-z0-9_-]{11}$/);
   assert.equal(engine.videoSource(url)?.kind,'iframe');
 }
});

test('Complete four rounds, score alignment and secret crisis carry into R4',async()=>{
 const {engine,calls}=loadEngine();
 const db={round:1,phase:'decisions',event:'normal',secretEvent:null,teams:[],results:[],log:[]};
 for(let i=1;i<=4;i++)db.teams.push({
   id:i,name:'Ensayo '+i,active:i<=2,code:'TEST000'+i,cash:250000,capacity:12500,
   quality:50,eco:50,market:50,tech:50,last:null,history:[],submitted:false,decision:null
 });
 engine.setDb(db);
 const choices=[
  [{price:48,production:12500,capacityInv:12000,rdInv:8000,ecoInv:8000,marketingInv:7000,recycled:30,strategyChoice:'cost'},
   {price:60,production:12500,capacityInv:7000,rdInv:20000,ecoInv:15000,marketingInv:9000,recycled:60,strategyChoice:'differentiation'}],
  [{price:46,production:14000,capacityInv:15000,rdInv:8000,ecoInv:6000,marketingInv:8000,recycled:35},
   {price:58,production:13500,capacityInv:6000,rdInv:19000,ecoInv:14000,marketingInv:10000,recycled:60}],
  [{price:49,production:14500,capacityInv:12000,rdInv:9000,ecoInv:9000,marketingInv:8500,recycled:45,actionChoice:'efficiency'},
   {price:62,production:14000,capacityInv:5000,rdInv:22000,ecoInv:18000,marketingInv:12000,recycled:70,actionChoice:'innovation'}],
  [{price:50,production:16000,capacityInv:13000,rdInv:6000,ecoInv:10000,marketingInv:9000,recycled:45},
   {price:64,production:15000,capacityInv:5000,rdInv:20000,ecoInv:16000,marketingInv:11000,recycled:70}]
 ];
 for(let round=1;round<=4;round++){
   db.round=round;db.phase='decisions';db.event=['normal','demand','green','normal'][round-1];
   db.secretEvent=round===3?{id:'regulation',active:true}:null;
   for(let i=0;i<2;i++){
     const team=db.teams[i];team.decision={...choices[round-1][i]};team.submitted=true;
     if(round===3)team.secretAnswer={option:i===0?'B':'C',reason:'Respuesta de prueba justificada.'};
     assert.ok(engine.valid(team.decision,team));
   }
   assert.equal(engine.compute().market,round===2?41000:50000);
   await engine.execute();
   assert.equal(db.phase,'results');
   assert.equal(db.results.length,round);
   assert.equal(db.results.at(-1).rows.length,2);
   for(const t of db.teams.slice(0,2)){
     assert.ok(Number.isFinite(t.last.score)&&t.last.score>=0&&t.last.score<=100);
     assert.equal(t.history.length,round);
     assert.ok(t.last.sales<=t.capacity);
   }
   if(round<4)await engine.nextRound();
 }
 const e1=db.teams[0],e2=db.teams[1];
 assert.equal(e1.history[2].secretAdjustment,4);
 assert.equal(e2.history[2].secretAdjustment,4);
 assert.equal(e1.history[3].secretAdjustment,2);
 assert.equal(e2.history[3].secretAdjustment,2);
 assert.equal(e1.history[2].strategyAdjustment,5);
 assert.equal(e2.history[2].strategyAdjustment,5);
 const final=engine.finalEvaluation();
 assert.ok(final.complete);
 assert.equal(final.entries.length,2);
 assert.equal(final.entries[0].name,'Ensayo 2');
 assert.equal(final.entries[0].final,88.25);
 assert.equal(final.entries[1].final,82.65);
 assert.equal(calls.filter(v=>v==='cbc_archive_current').length,1,'R4 should autoarchive once');
});

test('The five video phases include a concise operational summary matching the rules',()=>{
 const {engine}=loadEngine();
 const expected=[
  ['Presentación','no hay entrega'],
  ['Ronda 1','estrategia elegida'],
  ['Ronda 2','no hay campo escrito obligatorio'],
  ['Ronda 3','20–1.500 caracteres'],
  ['Ronda 4','La clasificación será la media de las cuatro rondas']
 ];
 for(let i=0;i<5;i++){
  const summary=engine.quickBrief(i);
  assert.match(summary,/Resumen rápido/);
  assert.ok(summary.includes(expected[i][0]),'Missing phase title '+i);
  assert.ok(summary.includes(expected[i][1]),'Missing delivery instruction '+i);
  assert.ok(summary.includes('150.000 €'));
  assert.ok(summary.includes('15.000 €'));
  assert.match(summary,/Qué hacer/);
  assert.match(summary,/Límites económicos/);
  assert.match(summary,/Qué entregar/);
 }
 assert.match(engine.quickBrief(3),/Primero envía la iniciativa y las siete decisiones/);
 assert.match(engine.quickBrief(3),/La respuesta es necesaria para el cierre normal/);
 assert.match(engine.quickBrief(4),/la crisis de R3 no se responde otra vez/);
 assert.equal(engine.quickBrief(5),'');
 for(const name of ['profesor.html','index.html']){
  const html=fs.readFileSync(path.join(dir,name),'utf8');
  assert.ok(html.includes('videoPlayer(url)}</div>${quickBrief(n)}'));
  assert.ok(html.includes('videoPlayer(url)}</div>${quickBrief(0)}'));
 }
});
