/* Presentation-only contract checks for the premium redesign.
   Run with node --test tests/premium-ui.test.cjs */
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const dir=path.join(__dirname,'..');

function page(file){
 const html=fs.readFileSync(path.join(dir,file),'utf8');
 const inline=html.substring(html.lastIndexOf('<script>')+8,html.lastIndexOf('</script>'));
 const end=inline.indexOf("\ndocument.addEventListener('click'");
 assert.ok(end>0,'Expected bootstrapping event listener');
 const create=new Function('localStorage','document',inline.slice(0,end)+'\nreturn {renderDecisionFields,quickBrief,valid,fields};');
 const m=create({getItem:()=>null},{getElementById:()=>null});
 return {html,inline,model:m};
}

test('Both entrypoints now use a genuine two-column workspace and distinct teacher / student interfaces',()=>{
 for(const file of ['index.html','profesor.html']){
  const {html,inline}=page(file);
  assert.match(html,/class="workspace-shell"/);
  assert.match(html,/class="workspace-sidebar"/);
  assert.match(html,/class="workspace-toolbar"/);
  assert.match(html,/class="workspace-main"/);
  assert.match(html,/id="contextnav"/);
  assert.match(html,/id="sideprogressfill"/);
  assert.match(html,/id="headstatus"/);
  assert.match(html,/id="view"/);
  assert.ok(html.includes('workspace-v2.css?v=20261223-1'));
  assert.match(html,/class="topnav"/);
  assert.match(html,/class="tabs"/);
  assert.ok(html.includes('teacherOverview()+html'));
  assert.ok(html.includes('studentRoundIntro()+html'));
  assert.ok(html.includes('studentEntry()'));
  assert.ok(html.includes('workspaceSidebarSync()'));
  assert.ok(html.includes('dashboard-split'));
  assert.ok(html.includes('id="teacher-round-control"'));
  assert.ok(html.includes('id="teacher-teams"'));
  assert.ok(html.includes('id="teacher-codes"'));
  assert.ok(html.includes('id="teacher-strategy"'));
  assert.ok(html.includes('id="teacher-history"'));
  assert.ok(html.includes('decision-form-groups'));
  assert.ok(html.includes('budget-track'));
  assert.match(inline,/id="login"/);
 }
 const css=fs.readFileSync(path.join(dir,'workspace-v2.css'),'utf8');
 for(const selector of ['.workspace-shell','.workspace-sidebar','.workspace-main','.workspace-toolbar','.entry-layout','.entry-story','.entry-login','.teacher-stage','.dashboard-split','.teacher-sidenav','.student-round-intro','.decision-group','.student-menu']){
  assert.ok(css.includes(selector),'Missing component '+selector);
 }
 assert.ok(css.includes('@media(max-width:970px)'), 'Tablet layout missing');
 assert.ok(css.includes('@media(max-width:680px)'), 'Mobile layout missing');
 assert.ok(css.includes('@media print'), 'Print styles missing');
});

test('Stage and access modules are independently renderable',()=>{
 for(const file of ['index.html','profesor.html']){
  const {html}=page(file);
  assert.ok(html.includes('function studentEntry()'));
  assert.ok(html.includes('function studentRoundIntro()'));
  assert.ok(html.includes('function teacherOverview()'));
  assert.ok(html.includes('function workspaceSidebarSync()'));
  assert.ok(html.includes('id="teamcode"'));
  assert.ok(html.includes('id="studentVideo"'));
  assert.ok(html.includes('id="studentDecisions"'));
  assert.ok(html.includes('id="studentResults"'));
  assert.ok(html.includes('id="studentAdvisor"'));
  assert.ok(html.includes('id="teacher-videos"'));
 }
});

test('All seven decision fields retain their original identifiers, constraints and names',()=>{
 const team={cash:250000,decision:null};
 for(const file of ['index.html','profesor.html']){
  const {model}=page(file);
  const markup=model.renderDecisionFields(team);
  assert.equal((markup.match(/class="decision-group /g)||[]).length,3);
  assert.equal((markup.match(/class="decision-control"/g)||[]).length,7);
  assert.equal(model.fields.length,7);
  for(const [key,,min,max] of model.fields){
   assert.ok(markup.includes('id="f_'+key+'"'),'Missing field ID '+key);
   assert.ok(markup.includes('name="'+key+'"'),'Missing field name '+key);
   const re=new RegExp('id="f_'+key+'".*?min="'+min+'".*?max="'+max+'"');
   assert.match(markup,re,'Incorrect limits for '+key);
  }
  assert.ok(model.valid({price:45,production:12500,capacityInv:12000,rdInv:15000,ecoInv:15000,marketingInv:10000,recycled:45},team));
  assert.equal(model.valid({price:45,production:12500,capacityInv:100000,rdInv:100000,ecoInv:0,marketingInv:0,recycled:45},team),false);
 }
});

test('Budget is informative and secret event / video flows are preserved',()=>{
 for(const file of ['index.html','profesor.html']){
  const {inline}=page(file);
  assert.match(inline,/id="investPreview"/);
  assert.match(inline,/class="budget-footer"/);
  assert.match(inline,/aria-valuenow/);
  assert.match(inline,/cbc_submit_secret_answer/);
  assert.match(inline,/cbc_teacher_save/);
  assert.match(inline,/videoPlayer\(url\)/);
  assert.match(inline,/quickBrief\(n\)/);
  assert.match(inline,/quickBrief\(0\)/);
 }
});

test('The lateral navigation follows student, teacher and rules modes without changing stored game data',()=>{
 for(const file of ['index.html','profesor.html']){
  const html=fs.readFileSync(path.join(dir,file),'utf8');
  const inline=html.substring(html.lastIndexOf('<script>')+8,html.lastIndexOf('</script>'));
  const src=inline.slice(0,inline.indexOf("\ndocument.addEventListener('click'"));
  const nodes={
   contextnav:{hidden:true,innerHTML:'',appendChild(node){this.child=node}},
   sidebarround:{},sideprogressfill:{style:{}},sidebarphase:{},workspacepage:{},workspacecontext:{}
  };
  const doc={getElementById:id=>nodes[id]||null,querySelector:()=>({id:'student-menu'})};
  const factory=new Function('localStorage','document',src+'\nreturn {studentEntry,studentRoundIntro,teacherOverview,workspaceSidebarSync,setAccess(roleName,authOn,teacherOn){role=roleName;auth=authOn;teacherAuthenticated=teacherOn;},setRound(n,phase){db.round=n;db.phase=phase;}};');
  const ui=factory({getItem:()=>null},doc);
  ui.setRound(3,'decisions');
  ui.setAccess('alumno',true,false);
  ui.workspaceSidebarSync();
  assert.equal(nodes.contextnav.child.id,'student-menu');
  assert.equal(nodes.sidebarround.textContent,'03 / 04');
  assert.match(nodes.contextnav.innerHTML,/MI ESPACIO/);
  assert.match(ui.studentRoundIntro(),/TOMA DE DECISIONES/);
  ui.setRound(3,'results');
  assert.match(ui.studentRoundIntro(),/RESULTADOS PUBLICADOS/);
  ui.setAccess('prof',false,true);
  ui.workspaceSidebarSync();
  assert.match(nodes.contextnav.innerHTML,/teacher-codes/);
  assert.match(nodes.contextnav.innerHTML,/teacher-videos/);
  assert.match(ui.teacherOverview(),/RONDA ACTUAL/);
  ui.setAccess('reglas',false,false);
  ui.workspaceSidebarSync();
  assert.equal(nodes.contextnav.hidden,true);
  assert.ok(ui.studentEntry().includes('id="teamcode"'));
  assert.ok(ui.studentEntry().includes('id="login"'));
 }
});
