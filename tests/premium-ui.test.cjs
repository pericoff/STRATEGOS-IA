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

test('Both entrypoints share the new brand, navigation and styling',()=>{
 for(const file of ['index.html','profesor.html']){
  const {html}=page(file);
  assert.match(html,/class="app-header"/);
  assert.match(html,/class="brand-lockup"/);
  assert.match(html,/id="headstatus"/);
  assert.match(html,/id="view"/);
  assert.match(html,/game-theme\.css\?v=20261223-premium2/);
  assert.match(html,/class="topnav"/);
  assert.match(html,/class="tabs"/);
  assert.ok(html.includes('CENTRO DE CONTROL DOCENTE'));
  assert.ok(html.includes('decision-form-groups'));
  assert.ok(html.includes('budget-track'));
 }
 const css=fs.readFileSync(path.join(dir,'game-theme.css'),'utf8');
 for(const selector of ['.brand-mark','.app-header','.topnav','.student-menu','.kpi','.decision-group','.decision-control','.budget-track','.budget-fill','.round-quick','#resultado-final']){
  assert.ok(css.includes(selector),'Missing style '+selector);
 }
 assert.ok(css.includes('@media(max-width:650px)'), 'Mobile styles missing');
 assert.ok(css.includes('@media print'), 'Print styles missing');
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
