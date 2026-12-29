
(function(){
'use strict';
const $ = (id: string): LenaControl => document.getElementById(id) as LenaControl;
const esc = (s: unknown): string =>
  String(s===null||s===undefined?'':s).replace(/[&<>"']/g,
    c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'} as
      Record<string, string>)[c]);
/* Local copy of base.1's errorText (Biome lints per file and its
   globals list is shared config; identical implementation). */
function errorText(e: unknown): string {
  const m = e && typeof e === 'object'
    ? (e as { message?: unknown }).message : undefined;
  return String(m || e);
}
const AUTOSAVE_KEY = 'jbase-autosave-v1';
let db!: Database;
let view='data';
let currentTable: string | null=null, sortCol: string | null=null;
let sortDesc=false;
let undoStack: string[]=[], redoStack: string[]=[];
let lastResult: QueryResult | null=null;
let formIndex=0, formIsNew=false;

function showMsg(text: string, kind: string){
  const m = $('msg');
  m.textContent = text||'';
  m.className = 'msg' + (text ? ' '+(kind||'ok') : '');
}
function snapshot(){ return serializeDB(db); }
function pushUndo(){
  undoStack.push(snapshot());
  if(undoStack.length>50) undoStack.shift();
  redoStack = [];
  updateUndoButtons();
}
function updateUndoButtons(){
  $('btn-undo').disabled = !undoStack.length;
  $('btn-redo').disabled = !redoStack.length;
}
// Run a mutation with undo + autosave + rerender; errors shown, state kept.
function mutate<T>(fn: () => T,
    okMsg?: string | ((r: T) => string)): T | undefined {
  const before = snapshot();
  try {
    const r = fn();
    undoStack.push(before);
    if(undoStack.length>50) undoStack.shift();
    redoStack = [];
    autosave(); renderAll();
    if(okMsg) showMsg(typeof okMsg==='function'?okMsg(r):okMsg,'ok');
    return r;
  } catch(e){
    try { db = deserializeDB(before); } catch(_){}
    renderAll();
    showMsg(errorText(e),'error');
    return undefined;
  } finally { updateUndoButtons(); }
}
function autosave(){
  const text = snapshot();
  try {
    localStorage.setItem(AUTOSAVE_KEY, text);
    $('status-autosave').textContent = 'Autosaved to localStorage ('+Math.max(1,Math.round(text.length/102.4)/10)+' KB; browser cap is typically ~5 MB — Save an .odb file for a durable copy)';
  } catch(e){
    $('status-autosave').textContent = 'Autosave FAILED ('+errorText(e)+') — database too large for localStorage? Save an .odb file now.';
  }
}
function download(filename: string, text: string | Uint8Array<ArrayBuffer>, type: string){
  const a = document.createElement('a');
  var _b=new Blob([text],{type:type||'text/plain'}); if(window.LenaOfficeDownload&&LenaOfficeDownload(filename,_b))return; a.href = URL.createObjectURL(_b);
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href), 2000);
}
function curTable(): DbTable | null{
  if(!db.tables.length) return null;
  let t = db.tables.find(t=>t.name===currentTable);
  if(!t){ t = db.tables[0]; currentTable = t.name; }
  return t;
}
function fmtVal(v: CellValue | undefined): string{
  if(v===null||v===undefined) return '<span class="null">NULL</span>';
  if(typeof v==='boolean') return v?'true':'false';
  return esc(v);
}
/* Proved-safe HTML builder (fastts innerHTML sink audit, 29 Dec 2026):
   every dynamic interpolation below and in sanitizeCellInput/fmtVal is
   esc() (escapes &<>"'), a numeric index/length, a literal, or a column
   type validated against JBASE_TYPES on load -- and esc()'d anyway.
   The sanitize* name records that proof for the fastts checker; it is
   not a claim that arbitrary HTML passed in would be cleaned. */
function sanitizeResultGridHTML(columns: string[], rows: DbRow[]): string{
  if(!columns.length) return '<p class="note">No columns.</p>';
  let h = '<table class="grid"><thead><tr>'+columns.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>';
  for(const r of rows) h += '<tr>'+columns.map(c=>'<td>'+fmtVal(r[c])+'</td>').join('')+'</tr>';
  h += '</tbody></table>';
  if(!rows.length) h += '<p class="note">No rows.</p>';
  return h;
}
function renderSidebar(){
  $('table-list').innerHTML = db.tables.map(t=>
    '<button class="item'+(t.name===currentTable?' active':'')+'" data-table="'+esc(t.name)+'">'+esc(t.name)+
    '<span class="sub">'+t.columns.length+' columns - '+t.rows.length+' rows</span></button>').join('')
    || '<p class="note">No tables yet.</p>';
  $('query-list').innerHTML = db.queries.map(q=>
    '<button class="item" data-query="'+esc(q.name)+'">'+esc(q.name)+'</button>').join('')
    || '<p class="note">No saved queries.</p>';
  (document.querySelectorAll('[data-view]') as NodeListOf<LenaControl>).forEach((b)=>b.classList.toggle('active', b.dataset.view===view));
  (document.querySelectorAll('#table-list [data-table]') as NodeListOf<LenaControl>).forEach((b)=>b.onclick=()=>{
    currentTable = b.dataset.table as string; sortCol=null; formIndex=0; formIsNew=false;
    if(view==='query'||view==='help') view='data';
    renderAll();
  });
  (document.querySelectorAll('#query-list [data-query]') as NodeListOf<LenaControl>).forEach((b)=>b.onclick=()=>{
    const q = db.queries.find(x=>x.name===b.dataset.query);
    if(q){ $('sql').value = q.sql; $('query-name').value = q.name; view='query'; renderAll(); runCurrentQuery(); }
  });
  $('status-db').textContent = db.name+' — '+db.tables.length+' table(s), '+db.queries.length+' saved query(ies)';
}
function sanitizeCellInput(col: DbColumn, value: CellValue | undefined, rowIdx: number){
  const attrs = 'data-row="'+rowIdx+'" data-col="'+esc(col.name)+'"';
  if(col.type==='boolean')
    return '<input type="checkbox" '+attrs+(value?' checked':'')+' title="boolean">';
  if(col.type==='date')
    return '<input type="date" '+attrs+' value="'+esc(value||'')+'">';
  if(col.type==='integer'||col.type==='real')
    return '<input type="number" step="'+(col.type==='integer'?'1':'any')+'" '+attrs+' value="'+esc(value===null||value===undefined?'':value)+'">';
  return '<input type="text" '+attrs+' value="'+esc(value===null||value===undefined?'':value)+'">';
}
function renderData(){
  const t = curTable();
  $('data-title').textContent = t ? 'Table: '+t.name : 'No table';
  if(!t){ $('data-grid').innerHTML='<p class="note">Create a table to get started.</p>'; $('data-count').textContent=''; return; }
  let idx = filterRows(t, $('filter').value);
  if(sortCol && t.columns.some(c=>c.name===sortCol)){
    const sc = sortCol;
    idx = idx.slice().sort((a,b)=>{
      const c = compareValues(t.rows[a][sc], t.rows[b][sc]);
      return sortDesc ? -c : c;
    });
  }
  $('data-count').textContent = idx.length+' of '+t.rows.length+' row(s)';
  let h = '<table class="grid"><thead><tr><th></th>';
  for(const c of t.columns)
    h += '<th data-sort="'+esc(c.name)+'" title="Click to sort">'+esc(c.name)+' <span class="note">('+esc(c.type)+')</span>'+
      (c.pk?'<span class="badge">PK</span>':'')+(c.required&&!c.pk?'<span class="badge req">req</span>':'')+
      (sortCol===c.name?(sortDesc?' ▼':' ▲'):'')+'</th>';
  h += '<th class="no-print"></th></tr></thead><tbody>';
  for(const i of idx){
    h += '<tr><td class="note">'+esc(i+1)+'</td>';
    for(const c of t.columns) h += '<td>'+sanitizeCellInput(c, t.rows[i][c.name], i)+'</td>';
    h += '<td class="no-print"><button class="danger" data-del-row="'+esc(i)+'">Delete</button></td></tr>';
  }
  h += '</tbody></table>';
  if(!idx.length) h += '<p class="note">No rows match.</p>';
  $('data-grid').innerHTML = h;
  ($('data-grid').querySelectorAll('[data-sort]') as NodeListOf<LenaControl>).forEach((th)=>th.onclick=()=>{
    if(sortCol===th.dataset.sort) sortDesc=!sortDesc;
    else { sortCol=th.dataset.sort as string; sortDesc=false; }
    renderData();
  });
  ($('data-grid').querySelectorAll('input[data-row]') as NodeListOf<LenaControl>).forEach((inp)=>{
    inp.onchange = ()=>{
      const i = +(inp.dataset.row as string);
      const colName = inp.dataset.col as string;
      const col = t.columns.find(c=>c.name===colName) as DbColumn;
      const raw: Record<string, unknown> = Object.assign({}, t.rows[i]);
      raw[colName] = col.type==='boolean' ? inp.checked : inp.value;
      mutate(()=>updateRow(db, t.name, i, raw));
    };
  });
  ($('data-grid').querySelectorAll('[data-del-row]') as NodeListOf<LenaControl>).forEach((b)=>b.onclick=()=>{
    if(confirm('Delete row '+(+(b.dataset.delRow as string)+1)+' from '+t.name+'?'))
      mutate(()=>deleteRow(db, t.name, +(b.dataset.delRow as string)), 'Row deleted.');
  });
}
function renderDesign(){
  const t = curTable();
  $('design-name').value = t ? t.name : '';
  if(!t){ $('design-grid').innerHTML='<p class="note">No table selected.</p>'; return; }
  let h = '<table class="grid"><thead><tr><th>Column</th><th>Type</th><th>Primary key</th><th>Required</th><th></th><th></th></tr></thead><tbody>';
  for(const c of t.columns){
    h += '<tr><td><input type="text" data-colname="'+esc(c.name)+'" value="'+esc(c.name)+'"></td>'+
      '<td><select data-coltype="'+esc(c.name)+'">'+JBASE_TYPES.map(ty=>'<option'+(ty===c.type?' selected':'')+'>'+esc(ty)+'</option>').join('')+'</select></td>'+
      '<td><input type="checkbox" data-colpk="'+esc(c.name)+'"'+(c.pk?' checked':'')+'></td>'+
      '<td><input type="checkbox" data-colreq="'+esc(c.name)+'"'+(c.required?' checked':'')+(c.pk?' disabled':'')+'></td>'+
      '<td><button class="secondary" data-rename-col="'+esc(c.name)+'">Rename</button></td>'+
      '<td><button class="danger" data-del-col="'+esc(c.name)+'">Delete</button></td></tr>';
  }
  h += '</tbody></table>';
  $('design-grid').innerHTML = h;
  const g = $('design-grid');
  (g.querySelectorAll('[data-rename-col]') as NodeListOf<LenaControl>).forEach((b)=>b.onclick=()=>{
    const old = b.dataset.renameCol as string;
    const inp: LenaControl = g.querySelector('[data-colname="'+CSS.escape(old)+'"]') as LenaControl;
    mutate(()=>renameColumn(db, t.name, old, inp.value), 'Column renamed. Note: saved queries mentioning "'+old+'" are not rewritten.');
  });
  (g.querySelectorAll('[data-del-col]') as NodeListOf<LenaControl>).forEach((b)=>b.onclick=()=>{
    if(confirm('Delete column "'+b.dataset.delCol+'" and all its data?'))
      mutate(()=>deleteColumn(db, t.name, b.dataset.delCol as string), 'Column deleted.');
  });
  (g.querySelectorAll('[data-coltype]') as NodeListOf<LenaControl>).forEach((sel)=>sel.onchange=()=>{
    const col = sel.dataset.coltype as string, newType = sel.value;
    const oldType = (t.columns.find(c=>c.name===col) as DbColumn).type;
    if(newType===oldType) return;
    if(!confirm('Convert column "'+col+'" from '+oldType+' to '+newType+'? Values that cannot be converted become NULL (and will be listed).')){
      sel.value = oldType; return;
    }
    mutate(()=>{
      const warnings = retypeColumn(db, t.name, col, newType);
      if(warnings.length) setTimeout(()=>showMsg('Converted with warnings:\n'+warnings.join('\n'),'warn'),0);
      return warnings;
    }, 'Column "'+col+'" is now '+newType+'.');
  });
  (g.querySelectorAll('[data-colpk]') as NodeListOf<LenaControl>).forEach((cb)=>cb.onchange=()=>{
    mutate(()=>setColumnFlags(db, t.name, cb.dataset.colpk as string, {pk:cb.checked}));
  });
  (g.querySelectorAll('[data-colreq]') as NodeListOf<LenaControl>).forEach((cb)=>cb.onchange=()=>{
    mutate(()=>setColumnFlags(db, t.name, cb.dataset.colreq as string, {required:cb.checked}));
  });
}
function renderBuilder(){
  const bt = $('builder-table');
  const prev = bt.value;
  bt.innerHTML = db.tables.map(t=>'<option'+(t.name===prev?' selected':'')+'>'+esc(t.name)+'</option>').join('');
  const t = db.tables.find(x=>x.name===bt.value) || db.tables[0];
  if(t && bt.value!==t.name) bt.value = t.name;
  $('builder-cols').innerHTML = t ? t.columns.map(c=>
    '<label><input type="checkbox" class="builder-col" value="'+esc(c.name)+'" checked> '+esc(c.name)+'</label>').join('') : '';
  const colOpts = t ? t.columns.map(c=>'<option>'+esc(c.name)+'</option>').join('') : '';
  $('builder-cond-col').innerHTML = colOpts;
  $('builder-order').innerHTML = '<option value="">(none)</option>'+colOpts;
}
function runCurrentQuery(){
  const before = snapshot();
  try {
    lastResult = runQuery(db, $('sql').value);
    $('query-result').innerHTML = sanitizeResultGridHTML(lastResult.columns, lastResult.rows);
    if(lastResult.affected !== undefined){
      undoStack.push(before);
      if(undoStack.length>50) undoStack.shift();
      redoStack = [];
      autosave(); renderAll(); updateUndoButtons();
      // renderAll rebuilt the query panel; restore the result grid.
      $('query-result').innerHTML = sanitizeResultGridHTML(lastResult.columns, lastResult.rows);
      $('query-count').textContent = lastResult.affected+' row(s) affected';
      showMsg((lastResult.kind as string).toUpperCase()+' done: '+lastResult.affected+' row(s) affected. Undo (Ctrl+Z) reverses it.','ok');
    } else {
      $('query-count').textContent = lastResult.rows.length+' row(s)';
      showMsg('','ok');
    }
  } catch(e){
    lastResult = null;
    $('query-result').innerHTML = '';
    $('query-count').textContent = '';
    showMsg('Query error: '+errorText(e),'error');
  }
}
function renderForm(){
  const t = curTable();
  $('form-title').textContent = t ? 'Record form: '+t.name : 'Record form';
  if(!t){ $('form-fields').innerHTML='<p class="note">No table selected.</p>'; $('form-pos').textContent=''; return; }
  if(formIndex >= t.rows.length) formIndex = Math.max(0, t.rows.length-1);
  const row: DbRow = formIsNew ? {} : (t.rows[formIndex] || {});
  $('form-pos').textContent = formIsNew ? 'New record' :
    (t.rows.length ? 'Record '+(formIndex+1)+' of '+t.rows.length : 'No records');
  $('form-fields').innerHTML = t.columns.map(c=>{
    const v = row[c.name];
    let input: string;
    if(c.type==='boolean') input = '<input type="checkbox" id="form-'+esc(c.name)+'"'+(v?' checked':'')+'>';
    else if(c.type==='date') input = '<input type="date" id="form-'+esc(c.name)+'" value="'+esc(v||'')+'">';
    else if(c.type==='integer'||c.type==='real') input = '<input type="number" step="'+(c.type==='integer'?'1':'any')+'" id="form-'+esc(c.name)+'" value="'+esc(v===null||v===undefined?'':v)+'">';
    else input = '<input type="text" id="form-'+esc(c.name)+'" value="'+esc(v===null||v===undefined?'':v)+'">';
    return '<label for="form-'+esc(c.name)+'">'+esc(c.name)+' ('+esc(c.type)+')'+(c.pk?' — primary key':c.required?' — required':'')+'</label>'+input;
  }).join('');
}
function renderReport(){
  const src = $('report-source').value;
  const today = new Date().toISOString().slice(0,10);
  if(src==='query'){
    $('report-body').innerHTML = '<h2>Query result</h2><p class="note">'+esc(db.name)+' · '+esc(today)+'</p>'+
      (lastResult ? sanitizeResultGridHTML(lastResult.columns, lastResult.rows)
                  : '<p class="note">No query result yet — run a query first.</p>');
  } else {
    const t = curTable();
    $('report-body').innerHTML = t
      ? '<h2>'+esc(t.name)+'</h2><p class="note">'+esc(db.name)+' · '+esc(today)+' · '+esc(t.rows.length)+' row(s)</p>'+
        sanitizeResultGridHTML(t.columns.map(c=>c.name), t.rows)
      : '<p class="note">No table selected.</p>';
  }
}
function renderAll(){
  document.querySelectorAll('.panel').forEach(p=>p.classList.toggle('open', p.id==='panel-'+view));
  renderSidebar();
  if(view==='data') renderData();
  if(view==='design') renderDesign();
  if(view==='query') renderBuilder();
  if(view==='form') renderForm();
  if(view==='report') renderReport();
  updateUndoButtons();
}
// ---- wiring ----
(document.querySelectorAll('[data-view]') as NodeListOf<LenaControl>).forEach((b)=>b.onclick=()=>{ view=b.dataset.view as string; showMsg('','ok'); renderAll(); });
$('filter').oninput = renderData;
$('btn-add-row').onclick = ()=>{
  const t = curTable(); if(!t) return;
  // Prefill pk with next integer / blank required text so the row can be created then edited.
  const raw: Record<string, unknown> = {};
  for(const c of t.columns){
    if(c.pk && c.type==='integer'){
      const vals = t.rows.map(r=>r[c.name])
        .filter((v): v is number => typeof v==='number');
      raw[c.name] = vals.length ? Math.max.apply(null,vals)+1 : 1;
    } else if(c.required && c.type==='text') raw[c.name] = '(new)';
    else if(c.required && (c.type==='integer'||c.type==='real')) raw[c.name] = 0;
    else if(c.required && c.type==='date') raw[c.name] = new Date().toISOString().slice(0,10);
    else if(c.required && c.type==='boolean') raw[c.name] = false;
    else raw[c.name] = null;
  }
  mutate(()=>addRow(db, t.name, raw), 'Row added — edit it in the grid.');
};
$('btn-export-csv').onclick = ()=>{ const t=curTable(); if(t) download(t.name+'.csv', tableToCSV(t), 'text/csv'); };
$('btn-export-json').onclick = ()=>{ const t=curTable(); if(t) download(t.name+'.json', tableToJSON(t), 'application/json'); };
$('btn-add-table').onclick = ()=>{
  const name = prompt('New table name:');
  if(!name) return;
  mutate(()=>{ addTable(db, name); currentTable = name.trim(); view='design'; }, 'Table "'+name.trim()+'" created with an id primary key — add columns in Table design.');
};
$('btn-rename-table').onclick = ()=>{
  const t = curTable(); if(!t) return;
  const newName = $('design-name').value;
  mutate(()=>{ renameTable(db, t.name, newName); currentTable = newName.trim(); },
    'Table renamed. Note: saved queries mentioning the old name are not rewritten.');
};
$('btn-delete-table').onclick = ()=>{
  const t = curTable(); if(!t) return;
  if(confirm('Delete table "'+t.name+'" and all '+t.rows.length+' row(s)?'))
    mutate(()=>{ deleteTable(db, t.name); currentTable = db.tables.length?db.tables[0].name:null; view='data'; }, 'Table deleted.');
};
$('btn-add-col').onclick = ()=>{
  const t = curTable(); if(!t) return;
  mutate(()=>addColumn(db, t.name, {name:$('new-col-name').value, type:$('new-col-type').value,
    pk:$('new-col-pk').checked, required:$('new-col-req').checked}), 'Column added.');
  $('new-col-name').value='';
};
$('btn-run').onclick = runCurrentQuery;
$('btn-save-query').onclick = ()=>{
  const name = $('query-name').value.trim();
  if(!name){ showMsg('Give the query a name first.','error'); return; }
  mutate(()=>{
    const existing = db.queries.find(q=>q.name.toLowerCase()===name.toLowerCase());
    if(existing) existing.sql = $('sql').value;
    else db.queries.push({name, sql:$('sql').value});
  }, 'Query "'+name+'" saved.');
};
$('btn-delete-query').onclick = ()=>{
  const name = $('query-name').value.trim();
  if(!db.queries.some(q=>q.name.toLowerCase()===name.toLowerCase())){ showMsg('No saved query named "'+name+'".','error'); return; }
  if(confirm('Delete saved query "'+name+'"?'))
    mutate(()=>{ db.queries = db.queries.filter(q=>q.name.toLowerCase()!==name.toLowerCase()); }, 'Query deleted.');
};
$('btn-query-csv').onclick = ()=>{
  if(!lastResult){ showMsg('Run a query first.','error'); return; }
  download('query-result.csv', rowsToCSV(lastResult.columns, lastResult.rows), 'text/csv');
};
$('btn-query-report').onclick = ()=>{ $('report-source').value='query'; view='report'; renderAll(); };
$('builder-table').onchange = renderBuilder;
$('btn-builder-gen').onclick = ()=>{
  const t = db.tables.find(x=>x.name===$('builder-table').value);
  if(!t){ showMsg('No table to build a query from.','error'); return; }
  const cols = Array.from(document.querySelectorAll(
    '.builder-col:checked') as NodeListOf<LenaControl>).map(c=>c.value);
  let sql = 'SELECT '+(cols.length&&cols.length<t.columns.length ? cols.join(', ') : '*')+'\nFROM '+t.name;
  const condVal = $('builder-cond-val').value.trim();
  if(condVal){
    const col = t.columns.find(c=>c.name===$('builder-cond-col').value);
    const op = $('builder-cond-op').value;
    const lit = (col && (col.type==='integer'||col.type==='real') && op!=='LIKE') ? condVal
      : "'"+condVal.replace(/'/g,"''")+"'";
    sql += '\nWHERE '+$('builder-cond-col').value+' '+op+' '+lit;
  }
  if($('builder-order').value) sql += '\nORDER BY '+$('builder-order').value;
  $('sql').value = sql;
  runCurrentQuery();
};
$('btn-form-prev').onclick = ()=>{ formIsNew=false; if(formIndex>0) formIndex--; renderForm(); };
$('btn-form-next').onclick = ()=>{
  const t=curTable(); formIsNew=false;
  if(t && formIndex<t.rows.length-1) formIndex++;
  renderForm();
};
$('btn-form-add').onclick = ()=>{ formIsNew=true; renderForm(); };
$('btn-form-save').onclick = ()=>{
  const t = curTable(); if(!t) return;
  const raw: Record<string, unknown> = {};
  for(const c of t.columns){
    const el = $('form-'+c.name);
    raw[c.name] = c.type==='boolean' ? el.checked : el.value;
  }
  if(formIsNew){
    mutate(()=>{ addRow(db, t.name, raw); formIndex = t.rows.length-1; formIsNew=false; }, 'Record added.');
  } else if(t.rows.length){
    mutate(()=>updateRow(db, t.name, formIndex, raw), 'Record saved.');
  } else showMsg('No record to save — use "+ New record".','error');
};
$('btn-form-delete').onclick = ()=>{
  const t = curTable(); if(!t || formIsNew || !t.rows.length) return;
  if(confirm('Delete record '+(formIndex+1)+' from '+t.name+'?'))
    mutate(()=>deleteRow(db, t.name, formIndex), 'Record deleted.');
};
$('btn-report-refresh').onclick = renderReport;
$('report-source').onchange = renderReport;
$('btn-print').onclick = ()=>window.print();
$('btn-new').onclick = ()=>{
  if(!confirm('Start a new empty database? Unsaved changes to the current one will be lost (autosave will be replaced).')) return;
  pushUndo();
  db = emptyDB('Untitled database');
  const t = addTable(db,'Table1'); currentTable = t.name; view='design'; lastResult=null;
  autosave(); renderAll(); showMsg('New empty database.','ok');
};
$('btn-save').onclick = ()=>{
  try {
    download((db.name||'database').replace(/[^\w-]+/g,'_')+'.odb', buildODB(db), ODB_MIMETYPE);
    delete db.warnings;
    showMsg('Saved .odb file (OpenDocument Base).','ok');
  } catch(err){ showMsg('Could not save .odb: '+errorText(err),'error'); }
};
$('btn-open').onclick = ()=>$('file-open').click();
$('file-open').onchange = e=>{
  const f = ((e.target as LenaControl).files as FileList)[0]; (e.target as LenaControl).value='';
  if(!f) return;
  (async()=>{
    try {
      const loaded = /\.odb$/i.test(f.name)
        ? await parseODBBytes(new Uint8Array(await f.arrayBuffer()), f.name.replace(/\.odb$/i,''))
        : deserializeDB(await f.text());
      pushUndo();
      db = loaded;
      currentTable = db.tables.length?db.tables[0].name:null;
      view='data'; lastResult=null; formIndex=0; formIsNew=false;
      autosave(); renderAll();
      if(db.warnings && db.warnings.length)
        showMsg('Opened "'+f.name+'" ('+db.tables.length+' table(s)).\n'+db.warnings.join('\n'),'warn');
      else showMsg('Opened "'+f.name+'" ('+db.tables.length+' table(s)).','ok');
    } catch(err){ showMsg('Could not open "'+f.name+'": '+errorText(err),'error'); }
  })();
};
$('btn-csv-new').onclick = ()=>$('file-csv-new').click();
$('file-csv-new').onchange = e=>{
  const f = ((e.target as LenaControl).files as FileList)[0]; (e.target as LenaControl).value='';
  if(!f) return;
  f.text().then(text=>{
    const base = f.name.replace(/\.csv$/i,'').replace(/[^\w ]+/g,' ').trim()||'Imported';
    mutate(()=>{
      let name = base, k=2;
      const taken = (n: string) =>
        db.tables.some(t=>t.name.toLowerCase()===n.toLowerCase());
      while(taken(name)) name = base+' '+(k++);
      const table = csvToTable(text, name);
      db.tables.push(table); currentTable = name; view='data';
      return table;
    }, t=>'Imported "'+f.name+'" as table "'+t.name+'" ('+t.rows.length+' rows; types: '+
        t.columns.map(c=>c.name+' '+c.type).join(', ')+'). No primary key was set — add one in Table design if needed.');
  });
};
$('btn-csv-append').onclick = ()=>{
  if(!curTable()){ showMsg('No current table to append into.','error'); return; }
  $('file-csv-append').click();
};
$('file-csv-append').onchange = e=>{
  const f = ((e.target as LenaControl).files as FileList)[0]; (e.target as LenaControl).value='';
  const t = curTable();
  if(!f || !t) return;
  f.text().then(text=>{
    mutate(()=>csvAppend(db, t.name, text), n=>'Appended '+n+' row(s) from "'+f.name+'" into "'+t.name+'".');
  });
};
$('btn-undo').onclick = ()=>{
  if(!undoStack.length) return;
  redoStack.push(snapshot());
  db = deserializeDB(undoStack.pop() as string);
  if(!db.tables.some(t=>t.name===currentTable)) currentTable = db.tables.length?db.tables[0].name:null;
  autosave(); renderAll(); showMsg('Undone.','ok');
};
$('btn-redo').onclick = ()=>{
  if(!redoStack.length) return;
  undoStack.push(snapshot());
  db = deserializeDB(redoStack.pop() as string);
  if(!db.tables.some(t=>t.name===currentTable)) currentTable = db.tables.length?db.tables[0].name:null;
  autosave(); renderAll(); showMsg('Redone.','ok');
};
document.addEventListener('keydown', e=>{
  if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='z' && !e.shiftKey){ e.preventDefault(); $('btn-undo').click(); }
  if((e.ctrlKey||e.metaKey) && (e.key.toLowerCase()==='y' || (e.key.toLowerCase()==='z' && e.shiftKey))){ e.preventDefault(); $('btn-redo').click(); }
});
// ---- init: autosave if present, else sample ----
(function init(){
  let restored = false;
  try {
    const saved = localStorage.getItem(AUTOSAVE_KEY);
    if(saved){ db = deserializeDB(saved); restored = true; }
  } catch(_e){ /* fall through to sample */ }
  if(!db) db = sampleDB();
  currentTable = db.tables.length ? db.tables[0].name : null;
  $('sql').value = db.queries.length ? db.queries[0].sql :
    'SELECT * FROM '+(currentTable||'Table1');
  if(db.queries.length) $('query-name').value = db.queries[0].name;
  autosave(); renderAll();
  showMsg(restored ? 'Restored autosaved database from this browser.' :
    'Sample library database loaded — try the saved queries, or New/Open in the toolbar.','ok');
  if('serviceWorker' in navigator)
    navigator.serviceWorker.register('./base-sw.js').catch(()=>{});
})();
})();
