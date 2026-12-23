/* STRATEGOS IA | Historical games are available only to logged-in teachers via protected RPCs. */
const StrategosArchives=(()=>{
  let archiveList=[],loaded=false,selected=null,status='';
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
  const validId=x=>Number.isSafeInteger(Number(x))&&Number(x)>0;
  const n=x=>Number.isFinite(Number(x))?Number(x):null;
  const formatScore=x=>n(x)===null?'—':n(x).toFixed(1);
  const formatMoney=x=>n(x)===null?'—':new Intl.NumberFormat('es-ES',{maximumFractionDigits:0}).format(n(x))+' €';
  const date=x=>{const d=new Date(x);return Number.isFinite(d.getTime())?d.toLocaleString('es-ES',{dateStyle:'medium',timeStyle:'short'}):'—'};
  function archivedRows(){
    if(!archiveList.length)return '<p class="muted">No hay partidas archivadas todavía.</p>';
    return '<div style="overflow-x:auto"><table><thead><tr><th>Partida</th><th>Fecha</th><th>Rondas guardadas</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>'+
      archiveList.map(a=>'<tr><td>'+esc(a.name)+'</td><td>'+esc(date(a.savedAt))+'</td><td>'+esc(a.rounds)+'/4</td><td>'+(a.complete?'Finalizada':'Parcial')+'</td><td><button class="secondary" type="button" data-archive-view="'+esc(a.id)+'">Ver resultados</button> <button class="secondary" type="button" data-archive-export="'+esc(a.id)+'">CSV</button></td></tr>').join('')+
      '</tbody></table></div>';
  }
  function rankings(state){
    const rounds=Array.isArray(state?.results)?state.results:[];
    const byId=new Map();
    for(const rr of rounds)for(const r of Array.isArray(rr.rows)?rr.rows:[]){
      const id=String(r.id??r.name??'');
      if(!byId.has(id))byId.set(id,{name:r.name??id,pts:[],lastCash:r.cash});
      const entry=byId.get(id);
      if(Number.isFinite(Number(r.score)))entry.pts.push(Number(r.score));
      entry.lastCash=r.cash;
    }
    return [...byId.values()].map(x=>({...x,average:x.pts.length?x.pts.reduce((a,b)=>a+b,0)/x.pts.length:0}))
      .sort((a,b)=>b.average-a.average);
  }
  function archiveDetail(){
    if(!selected)return '';
    const s=selected.state||{},rounds=Array.isArray(s.results)?s.results:[];
    const ranking=rankings(s);
    return '<div class="card" style="border:1px solid #d5e5d8"><h3>'+esc(selected.name)+'</h3><p class="muted">Copia guardada el '+esc(date(selected.savedAt))+' · '+rounds.length+' rondas. Solo lectura.</p>'+
      '<h4>Clasificación '+(rounds.length===4?'final':'provisional')+'</h4><div style="overflow-x:auto"><table><thead><tr><th>Posición</th><th>Equipo</th><th>Rondas</th><th>Media</th><th>Tesorería final</th></tr></thead><tbody>'+
      ranking.map((r,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(r.name)+'</td><td>'+r.pts.length+'</td><td>'+formatScore(r.average)+'</td><td>'+formatMoney(r.lastCash)+'</td></tr>').join('')+
      '</tbody></table></div><h4>Resultados por ronda</h4><div style="overflow-x:auto"><table><thead><tr><th>Ronda</th><th>Empresa</th><th>Ventas</th><th>Resultado</th><th>Base</th><th>Coherencia</th><th>Crisis</th><th>Puntos</th></tr></thead><tbody>'+
      rounds.flatMap(rr=>(rr.rows||[]).map(r=>'<tr><td>'+esc(rr.round)+'</td><td>'+esc(r.name)+'</td><td>'+esc(r.sales)+'</td><td>'+formatMoney(r.operating)+'</td><td>'+formatScore(r.baseScore)+'</td><td>'+formatScore(r.strategyAdjustment)+'</td><td>'+formatScore(r.secretAdjustment)+'</td><td><b>'+formatScore(r.score)+'</b></td></tr>')).join('')+
      '</tbody></table></div><button type="button" class="secondary" data-archive-export="'+esc(selected.id)+'">Descargar CSV de esta partida</button></div>';
  }
  function panel(state){
    return '<section class="card" id="historico-partidas"><h3>Histórico de partidas</h3>'+
      '<p>La simulación conserva una única partida activa. Al finalizar la cuarta ronda, los resultados se archivan automáticamente; al reiniciar, también se guarda una copia antes de generar nuevos códigos de equipo. Los archivos pueden consultarse sin modificar la partida actual.</p>'+
      '<label for="archiveName">Nombre de la partida (curso y grupo)</label>'+
      '<div class="flex"><input type="text" id="archiveName" maxlength="120" placeholder="Organización de Empresas · Grupo A · 2026/27" value="'+esc(state?.gameName||'')+'"><button type="button" id="archiveSetName" class="secondary">Guardar nombre</button></div>'+
      '<div class="flex"><button type="button" id="archiveSaveSnapshot">Guardar copia ahora</button><button type="button" id="archiveRefresh" class="secondary">Actualizar histórico</button></div>'+
      '<p class="muted">Guardar una copia no cierra la partida. Si la partida todavía no contiene entregas ni resultados, no se genera un archivo.</p>'+
      '<p id="archiveStatus" class="muted" role="status">'+esc(status)+'</p>'+
      '<div id="archiveRows">'+(loaded?archivedRows():'<p class="muted">Pulsa «Actualizar histórico» para consultar las partidas guardadas.</p>')+'</div>'+
      '<div id="archiveDetails">'+archiveDetail()+'</div></section>';
  }
  function paint(){
    const table=document.getElementById('archiveRows');if(table)table.innerHTML=archivedRows();
    const detail=document.getElementById('archiveDetails');if(detail)detail.innerHTML=archiveDetail();
    const msg=document.getElementById('archiveStatus');if(msg)msg.textContent=status;
  }
  async function refresh(){
    const rows=await CBCSync.rpc('cbc_list_archives');
    if(!Array.isArray(rows))throw Error('El histórico ha devuelto un formato incorrecto');
    archiveList=rows;loaded=true;paint();return rows;
  }
  async function open(id){
    if(!validId(id))throw Error('Identificador de archivo inválido');
    const data=await CBCSync.rpc('cbc_get_archive',{p_archive_id:Number(id)});
    if(!data||typeof data!=='object'||!data.state)throw Error('No se pudo recuperar el archivo');
    selected=data;paint();return data;
  }
  function csvText(state){
    const cols=['Ronda','Evento','Equipo','Ventas','Cuota %','Resultado €','Tesorería €','Circularidad','Calidad','Emisiones kg CO2e','Base','Coherencia','Crisis','Puntos','Estrategia','Iniciativa','Evento secreto','Respuesta crisis'];
    const rows=[cols];
    const safeCell=x=>{let v=String(x===null||x===undefined?'':x);if(/^[=+@\-\t\r]/.test(v)&&!/^-[0-9]+(?:\\.[0-9]+)?$/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"';};
    for(const rr of state?.results||[])for(const r of rr.rows||[]){
      rows.push([rr.round,rr.event,r.name,r.sales,r.share,r.operating,r.cash,r.circular,r.quality,r.emissions,r.baseScore,r.strategyAdjustment,r.secretAdjustment??'',r.score,r.strategyChoice,r.actionChoice,r.secretEvent??'',r.secretOption??'']);
    }
    return '\ufeff'+rows.map(row=>row.map(safeCell).join(';')).join('\r\n');
  }
  function download(data){
    const content=csvText(data.state),blob=new Blob([content],{type:'text/csv;charset=utf-8'});
    const a=document.createElement('a'),url=URL.createObjectURL(blob);
    a.href=url;a.download='STRATEGOS_IA_partida_'+String(data.id)+'.csv';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),500);
  }
  function name(){return document.getElementById('archiveName')?.value.trim()||''}
  function showStatus(v){status=v;paint();}
  async function archiveCurrent(value){
    const r=await CBCSync.rpc('cbc_archive_current',{p_name:value||null});
    if(r?.archived){await refresh();showStatus('Copia de la partida guardada correctamente.')}
    else showStatus('No se creó un archivo: la partida todavía no tiene entregas ni resultados.');
    return r;
  }
  async function resetAndArchive(value){
    const r=await CBCSync.rpc('cbc_archive_and_reset',{p_name:value||null});
    selected=null;await refresh();
    showStatus(r?.archive?.archived?'Partida anterior archivada. Nueva partida iniciada.':'Nueva partida iniciada. No había resultados que guardar.');
    return r;
  }
  function bind({saveName,onReset}){
    const get=id=>document.getElementById(id);
    if(get('archiveSetName'))get('archiveSetName').onclick=async()=>{
      const v=name();if(v.length>120)return alert('Máximo 120 caracteres');
      try{await saveName(v);showStatus('Nombre de la partida guardado.')}catch(e){alert('No se guardó el nombre: '+e.message);}
    };
    if(get('archiveSaveSnapshot'))get('archiveSaveSnapshot').onclick=async()=>{
      const v=name();if(v.length>120)return alert('Máximo 120 caracteres');
      try{await archiveCurrent(v)}catch(e){alert('No se guardó la copia: '+e.message)}
    };
    if(get('archiveRefresh'))get('archiveRefresh').onclick=async()=>{try{await refresh()}catch(e){alert('No se pudo consultar el histórico: '+e.message)}};
    if(get('archiveRows'))get('archiveRows').onclick=async e=>{
      const view=e.target.closest('[data-archive-view]'),exp=e.target.closest('[data-archive-export]');
      const id=view?.dataset.archiveView||exp?.dataset.archiveExport;if(!id)return;
      try{const a=await open(id);if(exp)download(a)}catch(err){alert('Error de archivo: '+err.message)}
    };
    if(get('archiveDetails'))get('archiveDetails').onclick=async e=>{
      const b=e.target.closest('[data-archive-export]');if(!b)return;
      try{const a=selected?.id===Number(b.dataset.archiveExport)?selected:await open(b.dataset.archiveExport);download(a)}catch(err){alert('Error de descarga: '+err.message)}
    };
  }
  return {panel,bind,refresh,open,archiveCurrent,resetAndArchive,csvText,rankings,name};
})();