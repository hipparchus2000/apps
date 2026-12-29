
/*CORE-BEGIN*/
'use strict';
const JBASE_TYPES = ['text','integer','real','boolean','date'];

/* ---- types (strict-typing pass, 29 Dec 2026; type-only) ---- */
type CellValue = string | number | boolean | null;
type CoerceResult = { ok: true; value: CellValue; error?: undefined }
  | { ok: false; error: string; value?: undefined };
interface DbColumn {
  name: string; type: string; pk: boolean; required: boolean;
}
type DbRow = Record<string, CellValue>;
interface DbTable { name: string; columns: DbColumn[]; rows: DbRow[] }
interface DbQuery { name: string; sql: string }
interface Database {
  format: string; version: number; name: string; tables: DbTable[];
  queries: DbQuery[]; warnings?: string[]; __tx?: DbTable[];
}
interface QueryResult {
  columns: string[]; rows: DbRow[]; affected?: number; kind?: string;
  message?: string;
}
interface SqlToken {
  kind: string; value: string | number; quoted?: boolean; pos: number;
}
type SqlExpr =
  | { node: 'lit'; value: CellValue; pos: number }
  | { node: 'col'; table: string | null; name: string; pos?: number;
      resolved?: { alias: string; col: string } }
  | { node: 'bin'; op: string; l: SqlExpr; r: SqlExpr; pos: number }
  | { node: 'not' | 'neg'; e: SqlExpr; pos: number }
  | { node: 'isnull'; l: SqlExpr; neg: boolean; pos: number }
  | { node: 'between'; l: SqlExpr; lo: SqlExpr; hi: SqlExpr; pos: number }
  | { node: 'in'; l: SqlExpr; items: SqlExpr[] | null;
      subquery?: SqlSelectStmt; neg: boolean; pos: number }
  | { node: 'agg'; fn: string; arg: SqlExpr | null; pos: number }
  | { node: 'subquery' | 'exists'; subquery: SqlSelectStmt; pos: number };
type SqlSelectItem =
  | { star: true; table: string | null; pos?: number;
      expr?: undefined; alias?: undefined }
  | { star?: undefined; expr: SqlExpr; alias: string | null;
      pos?: undefined; table?: undefined };
interface SqlTableRef {
  table: string | null; subquery?: SqlSelectStmt; alias: string;
  pos: number;
}
interface SqlJoin { ref: SqlTableRef; left: boolean; on: SqlExpr }
interface SqlOrder { expr: SqlExpr; desc: boolean; outputAlias?: string }
interface SqlSelect {
  kind: 'select'; distinct: boolean; select: SqlSelectItem[];
  from: SqlTableRef; joins: SqlJoin[]; where: SqlExpr | null;
  groupBy: SqlExpr[]; having: SqlExpr | null; orderBy: SqlOrder[];
  limit?: number | null; offset?: number;
}
interface SqlCompound {
  kind: 'compound'; op: string; all: boolean; left: SqlSelectStmt;
  right: SqlSelectStmt; orderBy: SqlOrder[];
  limit?: number | null; offset?: number;
}
type SqlSelectStmt = SqlSelect | SqlCompound;
interface SqlInsert {
  kind: 'insert'; table: string; columns: string[] | null;
  rows: SqlExpr[][] | null; select: SqlSelectStmt | null; pos: number;
}
interface SqlUpdate {
  kind: 'update'; table: string; alias: string;
  sets: { column: string; expr: SqlExpr; pos: number }[];
  where: SqlExpr | null; pos: number;
}
interface SqlDelete {
  kind: 'delete'; table: string; where: SqlExpr | null; pos: number;
}
type SqlStatement = SqlSelectStmt | SqlInsert | SqlUpdate | SqlDelete;
interface SqlOuter {
  ctx: Record<string, DbRow>;
  sources: { alias: string; table: DbTable }[];
}
interface OdbColumn extends DbColumn { sqlType?: string }
interface OdbTable {
  name: string; columns: OdbColumn[]; rows: CellValue[][];
  pkCols: OdbColumn[]; identity: OdbColumn | null;
  restart: string | null;
}
interface OdbPrep { tables: OdbTable[]; queries: DbQuery[] }
/* Message text of a caught value (see math editor's errorText). */
function errorText(e: unknown): string {
  const m = e && typeof e === 'object'
    ? (e as { message?: unknown }).message : undefined;
  return String(m || e);
}

function clone<T>(o: T): T { return JSON.parse(JSON.stringify(o)); }
function isValidDateStr(s: string): boolean{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s+'T00:00:00Z');
  return !isNaN(d.getTime()) && d.toISOString().slice(0,10) === s;
}
// Coerce a raw value (usually a string from the UI/CSV, or an already-typed
// value) to a column type. Returns {ok, value} or {ok:false, error}.
// Empty string / null / undefined -> null (required/pk checked elsewhere).
function coerceValue(type: string, raw: unknown): CoerceResult{
  if(raw === null || raw === undefined || raw === '') return {ok:true, value:null};
  switch(type){
    case 'text': return {ok:true, value:String(raw)};
    case 'integer': {
      if(typeof raw === 'number') return Number.isInteger(raw) ? {ok:true,value:raw} : {ok:false,error:'"'+String(raw)+'" is not an integer'};
      const s = String(raw).trim();
      if(!/^[+-]?\d+$/.test(s)) return {ok:false, error:'"'+String(raw)+'" is not an integer'};
      return {ok:true, value:parseInt(s,10)};
    }
    case 'real': {
      if(typeof raw === 'number') return isFinite(raw) ? {ok:true,value:raw} : {ok:false,error:'"'+String(raw)+'" is not a number'};
      const s = String(raw).trim();
      if(!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) return {ok:false, error:'"'+String(raw)+'" is not a number'};
      return {ok:true, value:parseFloat(s)};
    }
    case 'boolean': {
      if(typeof raw === 'boolean') return {ok:true, value:raw};
      const s = String(raw).trim().toLowerCase();
      if(['true','yes','1'].includes(s)) return {ok:true, value:true};
      if(['false','no','0'].includes(s)) return {ok:true, value:false};
      return {ok:false, error:'"'+String(raw)+'" is not a boolean (use true/false)'};
    }
    case 'date': {
      const s = String(raw).trim();
      if(!isValidDateStr(s)) return {ok:false, error:'"'+String(raw)+'" is not a valid date (YYYY-MM-DD)'};
      return {ok:true, value:s};
    }
    default: return {ok:false, error:'Unknown type "'+type+'"'};
  }
}
function emptyDB(name: string): Database{
  return {format:'jbase', version:1, name:name||'Untitled database', tables:[], queries:[]};
}
function sampleDB(): Database{
  return {format:'jbase', version:1, name:'Library (sample)', tables:[
    {name:'Authors', columns:[
      {name:'id',type:'integer',pk:true,required:true},
      {name:'name',type:'text',pk:false,required:true},
      {name:'born',type:'date',pk:false,required:false},
      {name:'country',type:'text',pk:false,required:false}],
     rows:[
      {id:1,name:'Ada Lovelace',born:'1815-12-10',country:'UK'},
      {id:2,name:'Charles Babbage',born:'1791-12-26',country:'UK'},
      {id:3,name:'Grace Hopper',born:'1906-12-09',country:'USA'},
      {id:4,name:'Alan Turing',born:'1912-06-23',country:'UK'},
      {id:5,name:'Edsger Dijkstra',born:'1930-05-11',country:'Netherlands'}]},
    {name:'Books', columns:[
      {name:'id',type:'integer',pk:true,required:true},
      {name:'title',type:'text',pk:false,required:true},
      {name:'authorId',type:'integer',pk:false,required:false},
      {name:'year',type:'integer',pk:false,required:false},
      {name:'price',type:'real',pk:false,required:false},
      {name:'inPrint',type:'boolean',pk:false,required:false}],
     rows:[
      {id:1,title:'Notes on the Analytical Engine',authorId:1,year:1843,price:25.0,inPrint:true},
      {id:2,title:'Passages from the Life of a Philosopher',authorId:2,year:1864,price:18.5,inPrint:false},
      {id:3,title:'The Education of a Computer',authorId:3,year:1952,price:12.99,inPrint:true},
      {id:4,title:'Computing Machinery and Intelligence',authorId:4,year:1950,price:9.99,inPrint:true},
      {id:5,title:'A Discipline of Programming',authorId:5,year:1976,price:42.0,inPrint:true},
      {id:6,title:'Anonymous Tract',authorId:null,year:1701,price:null,inPrint:false}]}
  ], queries:[
    {name:'Books with authors', sql:'SELECT Books.title, Authors.name AS author, Books.year\nFROM Books\nLEFT JOIN Authors ON Books.authorId = Authors.id\nORDER BY Books.year'},
    {name:'Books per country', sql:'SELECT Authors.country, COUNT(*) AS books, AVG(Books.price) AS avgPrice\nFROM Books JOIN Authors ON Books.authorId = Authors.id\nGROUP BY Authors.country\nORDER BY books DESC'}
  ]};
}
function findTable(db: Database,name: string): DbTable{
  const t = db.tables.find(t=>t.name.toLowerCase()===String(name).toLowerCase());
  if(!t) throw new Error('No table named "'+name+'"');
  return t;
}
function checkName(name: string, what: string): string{
  if(!name || !String(name).trim()) throw new Error(what+' name must not be empty');
  return String(name).trim();
}
function addTable(db: Database,name: string): DbTable{
  name = checkName(name,'Table');
  if(db.tables.some(t=>t.name.toLowerCase()===name.toLowerCase())) throw new Error('A table named "'+name+'" already exists');
  const t: DbTable = {name, columns:[{name:'id',type:'integer',pk:true,required:true}], rows:[]};
  db.tables.push(t); return t;
}
function renameTable(db: Database,oldName: string,newName: string){
  newName = checkName(newName,'Table');
  const t = findTable(db,oldName);
  if(db.tables.some(x=>x!==t && x.name.toLowerCase()===newName.toLowerCase())) throw new Error('A table named "'+newName+'" already exists');
  t.name = newName; return t;
}
function deleteTable(db: Database,name: string){
  const t = findTable(db,name);
  db.tables = db.tables.filter(x=>x!==t);
}
function findColumn(table: DbTable,name: string): DbColumn{
  const c = table.columns.find(c=>c.name.toLowerCase()===String(name).toLowerCase());
  if(!c) throw new Error('Table "'+table.name+'" has no column "'+name+'"');
  return c;
}
function addColumn(db: Database,tableName: string,col: { name: string; type: string; pk?: boolean; required?: boolean }): DbColumn{
  const t = findTable(db,tableName);
  const name = checkName(col.name,'Column');
  if(t.columns.some(c=>c.name.toLowerCase()===name.toLowerCase())) throw new Error('Column "'+name+'" already exists in "'+t.name+'"');
  if(!JBASE_TYPES.includes(col.type)) throw new Error('Unknown type "'+col.type+'"');
  const c = {name, type:col.type, pk:!!col.pk, required:!!col.required||!!col.pk};
  t.columns.push(c);
  for(const r of t.rows) r[name] = null;
  return c;
}
function renameColumn(db: Database,tableName: string,oldName: string,newName: string){
  const t = findTable(db,tableName);
  newName = checkName(newName,'Column');
  const c = findColumn(t,oldName);
  if(t.columns.some(x=>x!==c && x.name.toLowerCase()===newName.toLowerCase())) throw new Error('Column "'+newName+'" already exists in "'+t.name+'"');
  for(const r of t.rows){ r[newName] = (c.name in r) ? r[c.name] : null; delete r[c.name]; }
  c.name = newName; return c;
}
function deleteColumn(db: Database,tableName: string,colName: string){
  const t = findTable(db,tableName);
  const c = findColumn(t,colName);
  if(t.columns.length === 1) throw new Error('A table must keep at least one column');
  t.columns = t.columns.filter(x=>x!==c);
  for(const r of t.rows) delete r[c.name];
}
// Retype: converts values; unconvertible -> null, reported in warnings.
function retypeColumn(db: Database,tableName: string,colName: string,newType: string): string[]{
  const t = findTable(db,tableName);
  const c = findColumn(t,colName);
  if(!JBASE_TYPES.includes(newType)) throw new Error('Unknown type "'+newType+'"');
  const warnings: string[] = [];
  t.rows.forEach((r,i)=>{
    const v = r[c.name];
    if(v === null || v === undefined) { r[c.name]=null; return; }
    const res = coerceValue(newType, typeof v==='boolean' ? String(v) : v);
    if(res.ok) r[c.name] = res.value;
    else { warnings.push('Row '+(i+1)+': '+res.error+' — set to NULL'); r[c.name]=null; }
  });
  c.type = newType;
  return warnings;
}
function setColumnFlags(db: Database,tableName: string,colName: string,flags: { pk?: boolean; required?: boolean }){
  const t = findTable(db,tableName);
  const c = findColumn(t,colName);
  const old = {pk:c.pk, required:c.required};
  if(flags.pk !== undefined) c.pk = !!flags.pk;
  if(flags.required !== undefined) c.required = !!flags.required;
  if(c.pk) c.required = true;
  // Validate existing data against the new flags; roll back on failure.
  const errs = validateTable(t);
  if(errs.length){ c.pk = old.pk; c.required = old.required; throw new Error(errs[0]); }
  return c;
}
// Validate one row object (raw values allowed) against table def + pk
// uniqueness vs other rows. Returns coerced row or throws with clear message.
function validateRow(table: DbTable, raw: Record<string, unknown> | null, excludeIndex: number): DbRow{
  const out: DbRow = {};
  for(const c of table.columns){
    const res = coerceValue(c.type, raw ? raw[c.name] : null);
    if(!res.ok) throw new Error('Column "'+c.name+'": '+res.error);
    if(res.value === null && (c.required || c.pk))
      throw new Error('Column "'+c.name+'" is '+(c.pk?'a primary key':'required')+' and must not be empty');
    out[c.name] = res.value;
  }
  const pkCols = table.columns.filter(c=>c.pk);
  if(pkCols.length){
    table.rows.forEach((r,i)=>{
      if(i === excludeIndex) return;
      if(pkCols.every(c=>r[c.name] === out[c.name]))
        throw new Error('Duplicate primary key ('+pkCols.map(c=>c.name+'='+out[c.name]).join(', ')+')');
    });
  }
  return out;
}
function validateTable(table: DbTable): string[]{
  const errs: string[] = [];
  table.rows.forEach((r,i)=>{
    try { validateRow(table, r, i); } catch(e){ errs.push('Row '+(i+1)+': '+errorText(e)); }
  });
  return errs;
}
function addRow(db: Database,tableName: string,raw: Record<string, unknown>): DbRow{
  const t = findTable(db,tableName);
  const row = validateRow(t, raw, -1);
  t.rows.push(row); return row;
}
function updateRow(db: Database,tableName: string,index: number,raw: Record<string, unknown>){
  const t = findTable(db,tableName);
  if(index<0||index>=t.rows.length) throw new Error('No row '+(index+1)+' in "'+t.name+'"');
  const row = validateRow(t, raw, index);
  t.rows[index] = row; return row;
}
function deleteRow(db: Database,tableName: string,index: number){
  const t = findTable(db,tableName);
  if(index<0||index>=t.rows.length) throw new Error('No row '+(index+1)+' in "'+t.name+'"');
  t.rows.splice(index,1);
}
function compareValues(a: CellValue | undefined,b: CellValue | undefined): number{
  if(a===null||a===undefined) return (b===null||b===undefined)?0:-1;
  if(b===null||b===undefined) return 1;
  if(typeof a==='number' && typeof b==='number') return a-b;
  if(typeof a==='boolean' && typeof b==='boolean') return (a?1:0)-(b?1:0);
  const sa=String(a), sb=String(b);
  return sa<sb?-1:sa>sb?1:0;
}
function filterRows(table: DbTable, text: string): number[]{
  const q = String(text||'').trim().toLowerCase();
  const idx = table.rows.map((_r,i)=>i);
  if(!q) return idx;
  return idx.filter(i=>table.columns.some(c=>{
    const v = table.rows[i][c.name];
    return v!==null && v!==undefined && String(v).toLowerCase().includes(q);
  }));
}
function serializeDB(db: Database){ return JSON.stringify(db, null, 2); }
function deserializeDB(text: string): Database{
  let parsed: unknown;
  try { parsed = JSON.parse(text); }
  catch(e){ throw new Error('Not valid JSON: '+errorText(e)); }
  const o = parsed as { format?: unknown; version?: unknown;
    name?: unknown; tables?: unknown; queries?: unknown } | null;
  if(!o || o.format!=='jbase') throw new Error('Not a .jbase file (missing format:"jbase")');
  if(o.version!==1) throw new Error('Unsupported .jbase version: '+o.version);
  if(!Array.isArray(o.tables)) throw new Error('.jbase file has no tables array');
  const db = emptyDB((o.name as string)||'Untitled database');
  const rawTables = o.tables as { name?: unknown; columns?: unknown;
    rows?: unknown }[];
  for(const t of rawTables){
    if(!t.name || !Array.isArray(t.columns) || !Array.isArray(t.rows)) throw new Error('Malformed table in .jbase file');
    const table: DbTable = {name:String(t.name), columns:[], rows:[]};
    const rawCols = t.columns as { name?: unknown; type?: unknown;
      pk?: unknown; required?: unknown }[];
    for(const c of rawCols){
      if(!c.name || !JBASE_TYPES.includes(c.type as string)) throw new Error('Malformed column in table "'+t.name+'"');
      table.columns.push({name:String(c.name), type:c.type as string, pk:!!c.pk, required:!!c.required||!!c.pk});
    }
    db.tables.push(table);
    (t.rows as Record<string, unknown>[]).forEach((r,i)=>{
      try { table.rows.push(validateRow(table, r, -1)); }
      catch(e){ throw new Error('Table "'+t.name+'" row '+(i+1)+': '+errorText(e)); }
    });
  }
  if(Array.isArray(o.queries))
    db.queries = (o.queries as { name?: unknown; sql?: unknown }[])
      .filter(q=>q&&q.name&&typeof q.sql==='string')
      .map(q=>({name:String(q.name),sql:q.sql as string}));
  return db;
}

/* ---- CSV ---- */
function parseCSV(text: string): string[][]{
  const rows: string[][] = []; let row: string[] = [], field = '', inQ = false;
  const s = String(text).replace(/^\uFEFF/,'');
  for(let i=0;i<s.length;i++){
    const ch = s[i];
    if(inQ){
      if(ch==='"'){ if(s[i+1]==='"'){ field+='"'; i++; } else inQ=false; }
      else field += ch;
    } else if(ch==='"' && field===''){ inQ = true; }
    else if(ch===','){ row.push(field); field=''; }
    else if(ch==='\n' || ch==='\r'){
      if(ch==='\r' && s[i+1]==='\n') i++;
      row.push(field); field='';
      if(row.length>1 || row[0]!=='') rows.push(row);
      row = [];
    } else field += ch;
  }
  if(inQ) throw new Error('CSV: unterminated quoted field');
  if(field!=='' || row.length){ row.push(field); if(row.length>1||row[0]!=='') rows.push(row); }
  return rows;
}
function csvEscape(v: unknown): string{
  if(v===null||v===undefined) return '';
  const s = String(v);
  return /[",\n\r]/.test(s) ? '"'+s.replace(/"/g,'""')+'"' : s;
}
function rowsToCSV(columns: string[], rows: DbRow[]): string{
  const lines = [columns.map(csvEscape).join(',')];
  for(const r of rows) lines.push(columns.map(c=>csvEscape(r[c])).join(','));
  return lines.join('\r\n')+'\r\n';
}
function tableToCSV(table: DbTable){ return rowsToCSV(table.columns.map(c=>c.name), table.rows); }
function inferType(values: unknown[]): string{
  const vals = values.filter(v=>v!=='' && v!==null && v!==undefined);
  if(!vals.length) return 'text';
  if(vals.every(v=>/^[+-]?\d+$/.test(String(v).trim()))) return 'integer';
  if(vals.every(v=>/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(String(v).trim()))) return 'real';
  if(vals.every(v=>['true','false'].includes(String(v).trim().toLowerCase()))) return 'boolean';
  if(vals.every(v=>isValidDateStr(String(v).trim()))) return 'date';
  return 'text';
}
// CSV text -> new table object (not yet added to a db). Header row required.
function csvToTable(text: string, tableName: string): DbTable{
  const rows = parseCSV(text);
  if(!rows.length) throw new Error('CSV file is empty');
  const header = rows[0].map((h,i)=>String(h).trim()||('col'+(i+1)));
  const seen: Record<string, boolean> = {};
  const names = header.map(h=>{
    let n=h, k=2;
    while(seen[n.toLowerCase()]) n = h+'_'+(k++);
    seen[n.toLowerCase()] = true; return n;
  });
  const data = rows.slice(1);
  const columns = names.map((n,i)=>({name:n, type:inferType(data.map(r=>r[i])), pk:false, required:false}));
  const table: DbTable = {name:tableName||'Imported', columns, rows:[]};
  data.forEach((r,i)=>{
    const raw: Record<string, unknown> = {};
    names.forEach((n,j)=>{ raw[n] = (r[j]===undefined||r[j]==='') ? null : r[j]; });
    try { table.rows.push(validateRow(table, raw, -1)); }
    catch(e){ throw new Error('CSV row '+(i+2)+': '+errorText(e)); }
  });
  return table;
}
// Append CSV rows into existing table, matching headers case-insensitively.
function csvAppend(db: Database, tableName: string, text: string): number{
  const t = findTable(db, tableName);
  const rows = parseCSV(text);
  if(!rows.length) throw new Error('CSV file is empty');
  const header = rows[0].map(h=>String(h).trim());
  const map = header.map(h=>{
    const c = t.columns.find(c=>c.name.toLowerCase()===h.toLowerCase());
    return c ? c.name : null;
  });
  if(map.every(m=>m===null)) throw new Error('No CSV header matches a column of "'+t.name+'" ('+t.columns.map(c=>c.name).join(', ')+')');
  let added = 0;
  rows.slice(1).forEach((r,i)=>{
    const raw: Record<string, unknown> = {};
    map.forEach((col,j)=>{ if(col) raw[col] = (r[j]===undefined||r[j]==='') ? null : r[j]; });
    try { addRow(db, t.name, raw); added++; }
    catch(e){ throw new Error('CSV row '+(i+2)+': '+errorText(e)+' ('+added+' row(s) added before this error)'); }
  });
  return added;
}
function tableToJSON(table: DbTable){
  return JSON.stringify({name:table.name, columns:table.columns, rows:table.rows}, null, 2);
}

/* ---- SQL subset: tokenizer, parser, executor (no eval) ---- */
class SqlError extends Error {
  pos: number | undefined;
  constructor(msg: string, pos?: number){ super(pos!==undefined ? msg+' (at character '+(pos+1)+')' : msg); this.pos = pos; }
}
const SQL_KEYWORDS = new Set(['SELECT','FROM','WHERE','JOIN','LEFT','INNER','ON','GROUP','BY','HAVING','ORDER','ASC','DESC','LIMIT','OFFSET','AS','AND','OR','NOT','LIKE','IN','IS','NULL','BETWEEN','DISTINCT','TRUE','FALSE','INSERT','INTO','VALUES','UPDATE','SET','DELETE','UNION','ALL','INTERSECT','EXCEPT','EXISTS']);
const SQL_AGGS = new Set(['COUNT','SUM','AVG','MIN','MAX']);
function tokenizeSQL(sql: string): SqlToken[]{
  const toks: SqlToken[] = []; let i = 0;
  while(i < sql.length){
    const ch = sql[i];
    if(/\s/.test(ch)){ i++; continue; }
    if(ch==='-' && sql[i+1]==='-'){ while(i<sql.length && sql[i]!=='\n') i++; continue; }
    const pos = i;
    if(ch==="'"){
      let s=''; i++;
      for(;;){
        if(i>=sql.length) throw new SqlError('Unterminated string literal', pos);
        if(sql[i]==="'"){ if(sql[i+1]==="'"){ s+="'"; i+=2; } else { i++; break; } }
        else s += sql[i++];
      }
      toks.push({kind:'string', value:s, pos}); continue;
    }
    if(ch==='"' || ch==='`' || ch==='['){
      const close = ch==='[' ? ']' : ch;
      const end = sql.indexOf(close, i+1);
      if(end<0) throw new SqlError('Unterminated quoted identifier', pos);
      toks.push({kind:'ident', value:sql.slice(i+1,end), quoted:true, pos}); i = end+1; continue;
    }
    if(/[0-9]/.test(ch) || (ch==='.' && /[0-9]/.test(sql[i+1]||''))){
      let s='';
      while(i<sql.length && /[0-9.]/.test(sql[i])) s += sql[i++];
      if(sql[i]==='e'||sql[i]==='E'){ s+=sql[i++]; if(sql[i]==='+'||sql[i]==='-') s+=sql[i++]; while(/[0-9]/.test(sql[i]||'')) s+=sql[i++]; }
      const v = Number(s);
      if(!isFinite(v)) throw new SqlError('Bad number "'+s+'"', pos);
      toks.push({kind:'number', value:v, pos}); continue;
    }
    if(/[A-Za-z_]/.test(ch)){
      let s='';
      while(i<sql.length && /[A-Za-z0-9_]/.test(sql[i])) s += sql[i++];
      const up = s.toUpperCase();
      if(SQL_KEYWORDS.has(up)) toks.push({kind:'kw', value:up, pos});
      else toks.push({kind:'ident', value:s, pos});
      continue;
    }
    const two = sql.slice(i,i+2);
    if(['<=','>=','<>','!='].includes(two)){ toks.push({kind:'op', value:two, pos}); i+=2; continue; }
    if('=<>+-*/(),.;'.includes(ch)){ toks.push({kind:'op', value:ch, pos}); i++; continue; }
    throw new SqlError('Unexpected character "'+ch+'"', pos);
  }
  toks.push({kind:'eof', value:'<end>', pos:sql.length});
  return toks;
}
function parseSQL(sql: string): SqlStatement{
  const toks = tokenizeSQL(sql);
  let p = 0;
  const peek = ()=>toks[p];
  const next = ()=>toks[p++];
  const isKw = (t: SqlToken,k: string)=>t.kind==='kw' && t.value===k;
  const isOp = (t: SqlToken,o: string)=>t.kind==='op' && t.value===o;
  function expectKw(k: string): SqlToken { const t=next(); if(!isKw(t,k)) throw new SqlError('Expected '+k+' but found "'+t.value+'"', t.pos); return t; }
  function expectOp(o: string): SqlToken { const t=next(); if(!isOp(t,o)) throw new SqlError('Expected "'+o+'" but found "'+t.value+'"', t.pos); return t; }
  function acceptKw(k: string): boolean { if(isKw(peek(),k)){ p++; return true; } return false; }
  function acceptOp(o: string): boolean { if(isOp(peek(),o)){ p++; return true; } return false; }
  function parseIdent(what?: string): SqlToken {
    const t = next();
    if(t.kind!=='ident') throw new SqlError('Expected '+(what||'a name')+' but found "'+t.value+'"', t.pos);
    return t;
  }
  // Expression grammar, lowest precedence first.
  function parseExpr(): SqlExpr { return parseOr(); }
  function parseOr(): SqlExpr {
    let l = parseAnd();
    while(isKw(peek(),'OR')){ const t=next(); l = {node:'bin', op:'OR', l, r:parseAnd(), pos:t.pos}; }
    return l;
  }
  function parseAnd(): SqlExpr {
    let l = parseNot();
    while(isKw(peek(),'AND')){ const t=next(); l = {node:'bin', op:'AND', l, r:parseNot(), pos:t.pos}; }
    return l;
  }
  function parseNot(): SqlExpr {
    if(isKw(peek(),'NOT')){ const t=next(); return {node:'not', e:parseNot(), pos:t.pos}; }
    return parseComparison();
  }
  function parseComparison(): SqlExpr {
    const l = parseAdditive();
    const t = peek();
    if(t.kind==='op' && ['=','<>','!=','<','<=','>','>='].includes(t.value as string)){
      next(); return {node:'bin', op:t.value as string, l, r:parseAdditive(), pos:t.pos};
    }
    let neg = false;
    if(isKw(t,'NOT') && (isKw(toks[p+1],'IN') || isKw(toks[p+1],'LIKE') || isKw(toks[p+1],'BETWEEN'))){
      next(); neg = true;
    }
    const t2 = peek();
    if(isKw(t2,'LIKE')){ next(); const n: SqlExpr={node:'bin', op:'LIKE', l, r:parseAdditive(), pos:t2.pos};
      return neg ? {node:'not', e:n, pos:t.pos} : n; }
    if(isKw(t2,'IN')){
      next(); expectOp('(');
      if(isKw(peek(),'SELECT') || isOp(peek(),'(')){
        const sub = parseSelectStatement();
        expectOp(')');
        return {node:'in', l, items:null, subquery:sub, neg, pos:t2.pos};
      }
      const items = [parseExpr()];
      while(acceptOp(',')) items.push(parseExpr());
      expectOp(')');
      return {node:'in', l, items, neg, pos:t2.pos};
    }
    if(isKw(t2,'BETWEEN')){
      next(); const lo = parseAdditive(); expectKw('AND'); const hi = parseAdditive();
      const n: SqlExpr = {node:'between', l, lo, hi, pos:t2.pos};
      return neg ? {node:'not', e:n, pos:t.pos} : n;
    }
    if(isKw(t,'IS')){
      next(); const neg = acceptKw('NOT'); expectKw('NULL');
      return {node:'isnull', l, neg, pos:t.pos};
    }
    return l;
  }
  function parseAdditive(): SqlExpr {
    let l = parseTerm();
    while(isOp(peek(),'+')||isOp(peek(),'-')){ const t=next(); l={node:'bin',op:t.value as string,l,r:parseTerm(),pos:t.pos}; }
    return l;
  }
  function parseTerm(): SqlExpr {
    let l = parseUnary();
    while(isOp(peek(),'*')||isOp(peek(),'/')){ const t=next(); l={node:'bin',op:t.value as string,l,r:parseUnary(),pos:t.pos}; }
    return l;
  }
  function parseUnary(): SqlExpr {
    if(isOp(peek(),'-')){ const t=next(); return {node:'neg', e:parseUnary(), pos:t.pos}; }
    if(isOp(peek(),'+')){ next(); return parseUnary(); }
    return parsePrimary();
  }
  function parsePrimary(): SqlExpr {
    const t = next();
    if(t.kind==='number' || t.kind==='string') return {node:'lit', value:t.value, pos:t.pos};
    if(isKw(t,'TRUE')) return {node:'lit', value:true, pos:t.pos};
    if(isKw(t,'FALSE')) return {node:'lit', value:false, pos:t.pos};
    if(isKw(t,'NULL')) return {node:'lit', value:null, pos:t.pos};
    if(isKw(t,'EXISTS')){
      expectOp('(');
      const sub = parseSelectStatement();
      expectOp(')');
      return {node:'exists', subquery:sub, pos:t.pos};
    }
    if(isOp(t,'(')){
      if(isKw(peek(),'SELECT')){
        const sub = parseSelectStatement();
        expectOp(')');
        return {node:'subquery', subquery:sub, pos:t.pos};
      }
      const e = parseExpr(); expectOp(')'); return e;
    }
    if(t.kind==='ident'){
      const up = (t.value as string).toUpperCase();
      if(SQL_AGGS.has(up) && isOp(peek(),'(')){
        next();
        let arg: SqlExpr | null = null;
        if(acceptOp('*')){
          if(up!=='COUNT') throw new SqlError(up+'(*) is not supported; only COUNT(*)', t.pos);
        } else arg = parseExpr();
        expectOp(')');
        return {node:'agg', fn:up, arg, pos:t.pos};
      }
      if(isOp(peek(),'(')) throw new SqlError('Unknown function "'+t.value+'" (supported: COUNT, SUM, AVG, MIN, MAX)', t.pos);
      if(acceptOp('.')){
        const c = parseIdent('a column name after "."');
        return {node:'col', table:t.value as string,
          name:c.value as string, pos:t.pos};
      }
      return {node:'col', table:null, name:t.value as string, pos:t.pos};
    }
    throw new SqlError('Expected a value or column but found "'+t.value+'"', t.pos);
  }
  function parseTableRef(): SqlTableRef {
    if(isOp(peek(),'(')){
      const open = next();
      const sub = parseSelectStatement();
      expectOp(')');
      let alias: string | null = null;
      if(acceptKw('AS')) alias = parseIdent('a table alias').value as string;
      else if(peek().kind==='ident') alias = next().value as string;
      if(!alias) throw new SqlError('A subquery in FROM needs an alias, e.g. FROM (SELECT …) AS t', open.pos);
      return {table:null, subquery:sub, alias, pos:open.pos};
    }
    const t = parseIdent('a table name');
    let alias = t.value as string;
    if(acceptKw('AS')) alias = parseIdent('a table alias').value as string;
    else if(peek().kind==='ident') alias = next().value as string;
    return {table:t.value as string, alias, pos:t.pos};
  }
  // ---- statement ----
  function parseSelectCore(): SqlSelect {
  expectKw('SELECT');
  const distinct = acceptKw('DISTINCT');
  const select: SqlSelectItem[] = [];
  for(;;){
    if(acceptOp('*')){ select.push({star:true, table:null}); }
    else if(peek().kind==='ident' && isOp(toks[p+1],'.') && isOp(toks[p+2],'*')){
      const t = next(); next(); next();
      select.push({star:true, table:t.value as string, pos:t.pos});
    } else {
      const e = parseExpr();
      let alias: string | null = null;
      if(acceptKw('AS')) alias = parseIdent('a column alias').value as string;
      else if(peek().kind==='ident') alias = next().value as string;
      select.push({expr:e, alias});
    }
    if(!acceptOp(',')) break;
  }
  expectKw('FROM');
  const from = parseTableRef();
  const joins: SqlJoin[] = [];
  for(;;){
    let left = false;
    if(acceptKw('LEFT')){ left = true; acceptKw('INNER'); expectKw('JOIN'); }
    else if(acceptKw('INNER')) expectKw('JOIN');
    else if(!acceptKw('JOIN')) break;
    const ref = parseTableRef();
    expectKw('ON');
    const on = parseExpr();
    joins.push({ref, left, on});
  }
  let where: SqlExpr | null = null;
  if(acceptKw('WHERE')) where = parseExpr();
  const groupBy: SqlExpr[] = [];
  if(acceptKw('GROUP')){ expectKw('BY'); groupBy.push(parseExpr()); while(acceptOp(',')) groupBy.push(parseExpr()); }
  let having: SqlExpr | null = null;
  if(acceptKw('HAVING')) having = parseExpr();
  if(acceptKw('ORDER')){
    expectKw('BY');
    for(;;){
      const e = parseExpr();
      let desc = false;
      if(acceptKw('DESC')) desc = true; else acceptKw('ASC');
      orderBy0.push({expr:e, desc});
      if(!acceptOp(',')) break;
    }
  }
  return {kind:'select', distinct, select, from, joins, where, groupBy, having, orderBy:orderBy0};
  }
  // ORDER BY / LIMIT belong to the whole statement (or compound), so
  // they are parsed after any UNION/INTERSECT/EXCEPT chain.
  let orderBy0: SqlOrder[] = [];
  function parseOrderLimit(stmt: SqlSelectStmt): SqlSelectStmt {
    if(acceptKw('ORDER')){
      expectKw('BY');
      for(;;){
        const e = parseExpr();
        let desc = false;
        if(acceptKw('DESC')) desc = true; else acceptKw('ASC');
        stmt.orderBy.push({expr:e, desc});
        if(!acceptOp(',')) break;
      }
    }
    stmt.limit = null; stmt.offset = 0;
    if(acceptKw('LIMIT')){
      const t = next();
      if(t.kind!=='number' || !Number.isInteger(t.value) || (t.value as number)<0) throw new SqlError('LIMIT needs a non-negative integer', t.pos);
      stmt.limit = t.value as number;
      if(acceptKw('OFFSET')){
        const o = next();
        if(o.kind!=='number' || !Number.isInteger(o.value) || (o.value as number)<0) throw new SqlError('OFFSET needs a non-negative integer', o.pos);
        stmt.offset = o.value as number;
      }
    }
    return stmt;
  }
  function parseSelectStatement(): SqlSelectStmt {
    let left: SqlSelectStmt;
    if(isOp(peek(),'(')){
      next();
      left = parseSelectStatement();
      expectOp(')');
    } else {
      orderBy0 = [];
      left = parseSelectCore();
      // A plain SELECT keeps its ORDER BY (parsed inside the core
      // positionally before LIMIT); compound operands must not have one.
      left.orderBy = orderBy0;
    }
    for(;;){
      const t = peek();
      if(isKw(t,'UNION') || isKw(t,'INTERSECT') || isKw(t,'EXCEPT')){
        if(left.kind==='select' && left.orderBy.length)
          throw new SqlError('ORDER BY goes after the whole '+t.value+', not before it', t.pos);
        next();
        const all = acceptKw('ALL');
        if(all && t.value!=='UNION') throw new SqlError(t.value+' ALL is not supported', t.pos);
        let right: SqlSelectStmt;
        if(isOp(peek(),'(')){ next(); right = parseSelectStatement(); expectOp(')'); }
        else { orderBy0 = []; right = parseSelectCore(); right.orderBy = orderBy0; }
        if(right.kind==='select' && right.orderBy.length && !isKw(peek(),'UNION') &&
           !isKw(peek(),'INTERSECT') && !isKw(peek(),'EXCEPT')){
          // trailing ORDER BY of the last operand = compound ORDER BY
          left = {kind:'compound', op:t.value as string, all, left, right, orderBy:right.orderBy};
          right.orderBy = [];
          return parseOrderLimit(left);
        }
        left = {kind:'compound', op:t.value as string, all, left, right, orderBy:[]};
        continue;
      }
      break;
    }
    if(left.kind==='compound' || !left.orderBy) left.orderBy = left.orderBy || [];
    return parseOrderLimit(left);
  }
  function parseInsert(): SqlInsert {
    expectKw('INSERT'); expectKw('INTO');
    const t = parseIdent('a table name');
    let columns: string[] | null = null;
    if(acceptOp('(')){
      columns = [parseIdent('a column name').value as string];
      while(acceptOp(',')) columns.push(parseIdent('a column name').value as string);
      expectOp(')');
    }
    if(acceptKw('VALUES')){
      const rows: SqlExpr[][] = [];
      for(;;){
        expectOp('(');
        const vals = [parseExpr()];
        while(acceptOp(',')) vals.push(parseExpr());
        expectOp(')');
        rows.push(vals);
        if(!acceptOp(',')) break;
      }
      return {kind:'insert', table:t.value as string, columns, rows, select:null, pos:t.pos};
    }
    if(isKw(peek(),'SELECT') || isOp(peek(),'(')){
      return {kind:'insert', table:t.value as string, columns, rows:null,
              select:parseSelectStatement(), pos:t.pos};
    }
    throw new SqlError('INSERT needs VALUES (…) or a SELECT', peek().pos);
  }
  function parseUpdate(): SqlUpdate {
    expectKw('UPDATE');
    const t = parseIdent('a table name');
    let alias = t.value as string;
    if(acceptKw('AS')) alias = parseIdent('a table alias').value as string;
    else if(peek().kind==='ident') alias = next().value as string;
    expectKw('SET');
    const sets: { column: string; expr: SqlExpr; pos: number }[] = [];
    for(;;){
      const c = parseIdent('a column name');
      expectOp('=');
      sets.push({column:c.value as string, expr:parseExpr(), pos:c.pos});
      if(!acceptOp(',')) break;
    }
    let where: SqlExpr | null = null;
    if(acceptKw('WHERE')) where = parseExpr();
    return {kind:'update', table:t.value as string, alias, sets, where, pos:t.pos};
  }
  function parseDelete(): SqlDelete {
    expectKw('DELETE'); expectKw('FROM');
    const t = parseIdent('a table name');
    let where: SqlExpr | null = null;
    if(acceptKw('WHERE')) where = parseExpr();
    return {kind:'delete', table:t.value as string, where, pos:t.pos};
  }
  let stmt: SqlStatement;
  if(isKw(peek(),'SELECT') || isOp(peek(),'(')) stmt = parseSelectStatement();
  else if(isKw(peek(),'INSERT')) stmt = parseInsert();
  else if(isKw(peek(),'UPDATE')) stmt = parseUpdate();
  else if(isKw(peek(),'DELETE')) stmt = parseDelete();
  else {
    const t = peek();
    throw new SqlError('Unsupported statement "'+t.value+'" (supported: SELECT, INSERT, UPDATE, DELETE)', t.pos);
  }
  acceptOp(';');
  if(peek().kind!=='eof') throw new SqlError('Unexpected "'+peek().value+'" after end of statement', peek().pos);
  return stmt;
}
function exprHasAgg(e: SqlExpr | null | undefined): boolean{
  if(!e || typeof e!=='object') return false;
  switch(e.node){
    case 'agg': return true;
    case 'subquery': case 'exists':
      return false; // aggregates in there are the subquery's
    case 'bin': return exprHasAgg(e.l) || exprHasAgg(e.r);
    case 'not': case 'neg': return exprHasAgg(e.e);
    case 'isnull': return exprHasAgg(e.l);
    case 'between':
      return exprHasAgg(e.l) || exprHasAgg(e.lo) || exprHasAgg(e.hi);
    case 'in':
      return exprHasAgg(e.l) || (e.items||[]).some(exprHasAgg);
    default: return false;
  }
}
function exprText(e: SqlExpr): string{
  switch(e.node){
    case 'lit': return e.value===null?'NULL':String(e.value);
    case 'col': return e.name;
    case 'agg': return e.fn+'('+(e.arg?exprText(e.arg):'*')+')';
    case 'subquery': return '(SELECT …)';
    case 'exists': return 'EXISTS (SELECT …)';
    case 'in': return exprText(e.l)+(e.neg?' NOT':'')+' IN (…)';
    case 'bin': return exprText(e.l)+' '+e.op+' '+exprText(e.r);
    case 'not': return 'NOT '+exprText(e.e);
    case 'neg': return '-'+exprText(e.e);
    default: return 'expr';
  }
}

/* DDL + transactions (CREATE/DROP/ALTER TABLE, BEGIN/COMMIT/
   ROLLBACK). Parsed here rather than in parseSQL: these are
   schema statements, not row statements. A transaction holds
   a deep snapshot of db.tables; ROLLBACK restores it. */
const SQL_TYPE_MAP: Record<string, string> = {text:'text', varchar:'text', char:'text',
  integer:'integer', int:'integer', bigint:'integer',
  smallint:'integer', real:'real', double:'real', float:'real',
  numeric:'real', decimal:'real', boolean:'boolean',
  bool:'boolean', date:'date'};
function ddlResult(kind: string, message: string): QueryResult{
  return {columns:['affected'], rows:[{affected:0}],
          affected:0, kind, message};
}
function splitTopLevelCommas(text: string): string[]{
  const parts: string[] = []; let depth = 0, cur = '', inStr = false;
  for(let i = 0; i < text.length; i++){
    const ch = text[i];
    if(inStr){
      cur += ch;
      if(ch === "'") inStr = false;
      continue;
    }
    if(ch === "'") inStr = true;
    else if(ch === '(') depth++;
    else if(ch === ')') depth--;
    if(ch === ',' && depth === 0){ parts.push(cur); cur = ''; }
    else cur += ch;
  }
  if(cur.trim()) parts.push(cur);
  return parts.map(p=>p.trim()).filter(Boolean);
}
function parseColumnDef(def: string): DbColumn{
  const m = /^"?([A-Za-z_][A-Za-z0-9_]*)"?\s+([A-Za-z]+)(\s*\(\s*\d+(\s*,\s*\d+)?\s*\))?\s*(.*)$/
    .exec(def.trim());
  if(!m) throw new SqlError('Cannot parse column definition "'+def+'"');
  const type = SQL_TYPE_MAP[m[2].toLowerCase()];
  if(!type) throw new SqlError('Unknown column type "'+m[2]+
    '" (use TEXT, INTEGER, REAL, BOOLEAN or DATE)');
  const rest = (m[5] || '').toUpperCase();
  const pk = /PRIMARY\s+KEY/.test(rest);
  const required = pk || /NOT\s+NULL/.test(rest);
  return {name:m[1], type, pk, required};
}
function executeDDL(db: Database, sql: string): QueryResult | null{
  const text = sql.trim().replace(/;\s*$/, '');
  let m: RegExpExecArray | null;
  if(/^(BEGIN|START\s+TRANSACTION)$/i.test(text)){
    if(db.__tx) throw new SqlError('A transaction is already in progress');
    db.__tx = clone(db.tables);
    return ddlResult('begin', 'Transaction started');
  }
  if(/^COMMIT$/i.test(text)){
    if(!db.__tx) throw new SqlError('No transaction in progress');
    delete db.__tx;
    return ddlResult('commit', 'Transaction committed');
  }
  if(/^ROLLBACK$/i.test(text)){
    if(!db.__tx) throw new SqlError('No transaction in progress');
    db.tables = db.__tx;
    delete db.__tx;
    return ddlResult('rollback', 'Transaction rolled back');
  }
  if((m = /^CREATE\s+TABLE\s+(IF\s+NOT\s+EXISTS\s+)?"?([A-Za-z_][A-Za-z0-9_]*)"?\s*\(([\s\S]*)\)$/i
      .exec(text))){
    const ifNotExists = !!m[1], name = m[2];
    if(db.tables.some(t=>t.name.toLowerCase()===name.toLowerCase())){
      if(ifNotExists) return ddlResult('create',
        'Table "'+name+'" already exists (kept)');
      throw new SqlError('A table named "'+name+'" already exists');
    }
    const columns: DbColumn[] = [];
    let tablePk: string | null = null;
    for(const part of splitTopLevelCommas(m[3])){
      const pkMatch = /^PRIMARY\s+KEY\s*\(\s*"?([A-Za-z_][A-Za-z0-9_]*)"?\s*\)$/i
        .exec(part);
      if(pkMatch){ tablePk = pkMatch[1]; continue; }
      if(/^(CONSTRAINT|FOREIGN\s+KEY|UNIQUE|CHECK)\b/i.test(part))
        throw new SqlError('Unsupported table constraint "'+part+
          '" (only PRIMARY KEY is supported)');
      const col = parseColumnDef(part);
      if(columns.some(c=>c.name.toLowerCase()===col.name.toLowerCase()))
        throw new SqlError('Column "'+col.name+'" listed twice');
      columns.push(col);
    }
    if(!columns.length)
      throw new SqlError('CREATE TABLE needs at least one column');
    if(tablePk){
      const col = columns.find(c=>c.name.toLowerCase()===tablePk.toLowerCase());
      if(!col) throw new SqlError('PRIMARY KEY names unknown column "'+tablePk+'"');
      col.pk = true; col.required = true;
    }
    if(columns.filter(c=>c.pk).length > 1)
      throw new SqlError('Only one primary key column is supported');
    db.tables.push({name, columns, rows:[]});
    return ddlResult('create', 'Table "'+name+'" created');
  }
  if((m = /^DROP\s+TABLE\s+(IF\s+EXISTS\s+)?"?([A-Za-z_][A-Za-z0-9_]*)"?$/i
      .exec(text))){
    const ifExists = !!m[1], name = m[2];
    const table = db.tables.find(t=>t.name.toLowerCase()===name.toLowerCase());
    if(!table){
      if(ifExists) return ddlResult('drop',
        'Table "'+name+'" does not exist (nothing dropped)');
      throw new SqlError('No table named "'+name+'"');
    }
    db.tables = db.tables.filter(t=>t!==table);
    return ddlResult('drop', 'Table "'+name+'" dropped');
  }
  if((m = /^ALTER\s+TABLE\s+"?([A-Za-z_][A-Za-z0-9_]*)"?\s+([\s\S]+)$/i
      .exec(text))){
    const tableName = m[1], rest = m[2].trim();
    const table = db.tables.find(t=>t.name.toLowerCase()===tableName.toLowerCase());
    if(!table) throw new SqlError('No table named "'+tableName+'"');
    let a: RegExpExecArray | null;
    if((a = /^ADD\s+(?:COLUMN\s+)?([\s\S]+)$/i.exec(rest))){
      const col = parseColumnDef(a[1]);
      if(col.pk && table.columns.some(c=>c.pk))
        throw new SqlError('Table "'+table.name+'" already has a primary key');
      addColumn(db, table.name, col);
      return ddlResult('alter', 'Column "'+col.name+'" added to "'+table.name+'"');
    }
    if((a = /^DROP\s+(?:COLUMN\s+)?"?([A-Za-z_][A-Za-z0-9_]*)"?$/i.exec(rest))){
      deleteColumn(db, table.name, a[1]);
      return ddlResult('alter', 'Column "'+a[1]+'" dropped from "'+table.name+'"');
    }
    if((a = /^RENAME\s+TO\s+"?([A-Za-z_][A-Za-z0-9_]*)"?$/i.exec(rest))){
      renameTable(db, table.name, a[1]);
      return ddlResult('alter', 'Table renamed to "'+a[1]+'"');
    }
    if((a = /^RENAME\s+(?:COLUMN\s+)?"?([A-Za-z_][A-Za-z0-9_]*)"?\s+TO\s+"?([A-Za-z_][A-Za-z0-9_]*)"?$/i
        .exec(rest))){
      renameColumn(db, table.name, a[1], a[2]);
      return ddlResult('alter', 'Column "'+a[1]+'" renamed to "'+a[2]+'"');
    }
    throw new SqlError('Unsupported ALTER TABLE action "'+rest+
      '" (use ADD/DROP/RENAME COLUMN or RENAME TO)');
  }
  return null;
}

function runQuery(db: Database, sql: string): QueryResult{
  const ddl = executeDDL(db, sql);
  if(ddl) return ddl;
  return executeStatement(db, parseSQL(sql), null);
}
function executeStatement(db: Database, stmt: SqlStatement, outer: SqlOuter | null): QueryResult{
  if(stmt.kind==='select') return executeSelect(db, stmt, outer);
  if(stmt.kind==='compound') return executeCompound(db, stmt, outer);
  if(stmt.kind==='insert' || stmt.kind==='update' || stmt.kind==='delete')
    return executeWrite(db, stmt, outer);
  throw new SqlError('Unsupported statement');
}
function executeCompound(db: Database, stmt: SqlCompound, outer: SqlOuter | null): QueryResult{
  const left = executeStatement(db, stmt.left, outer);
  const right = executeStatement(db, stmt.right, outer);
  if(left.columns.length !== right.columns.length)
    throw new SqlError(stmt.op+' needs the same number of columns on both sides ('+
      left.columns.length+' vs '+right.columns.length+')');
  const key = (row: DbRow) => JSON.stringify(
    left.columns.map(c=>row[c]===undefined?null:row[c]));
  const remap = (row: DbRow): DbRow => { const o: DbRow = {};
    left.columns.forEach((c,i)=>{ o[c]=row[right.columns[i]]; }); return o; };
  let rows: DbRow[];
  if(stmt.op==='UNION'){
    rows = left.rows.concat(right.rows.map(remap));
    if(!stmt.all){
      const seen = new Set<string>();
      rows = rows.filter(r=>{ const k=key(r); if(seen.has(k)) return false; seen.add(k); return true; });
    }
  } else if(stmt.op==='INTERSECT'){
    const rKeys = new Set(right.rows.map(r=>key(remap(r))));
    const seen = new Set<string>();
    rows = left.rows.filter(r=>{ const k=key(r);
      if(!rKeys.has(k) || seen.has(k)) return false; seen.add(k); return true; });
  } else { // EXCEPT
    const rKeys = new Set(right.rows.map(r=>key(remap(r))));
    const seen = new Set<string>();
    rows = left.rows.filter(r=>{ const k=key(r);
      if(rKeys.has(k) || seen.has(k)) return false; seen.add(k); return true; });
  }
  if(stmt.orderBy && stmt.orderBy.length){
    const val = (e: SqlExpr,row: DbRow): CellValue | undefined => {
      if(e.node==='col' && !e.table){
        const c = left.columns.find(c=>c.toLowerCase()===e.name.toLowerCase());
        if(!c) throw new SqlError('ORDER BY "'+e.name+'" is not an output column of the '+stmt.op, e.pos);
        return row[c];
      }
      if(e.node==='lit') return e.value;
      throw new SqlError('ORDER BY after '+stmt.op+' can only name output columns', e.pos);
    };
    rows = rows.slice().sort((a,b)=>{
      for(const o of stmt.orderBy){
        const c = compareValues(val(o.expr,a), val(o.expr,b));
        if(c) return o.desc ? -c : c;
      }
      return 0;
    });
  }
  if(stmt.offset) rows = rows.slice(stmt.offset);
  if(stmt.limit!==null && stmt.limit!==undefined) rows = rows.slice(0, stmt.limit);
  return {columns:left.columns, rows};
}
/* INSERT / UPDATE / DELETE. Atomic: work happens on a clone (or is
   fully evaluated against the pre-statement rows first) and only
   committed when every row validates, so a failed statement leaves
   the database untouched. Returns {columns:['affected'], rows,
   affected, kind}. */
function executeWrite(db: Database, stmt: SqlInsert | SqlUpdate | SqlDelete, outer: SqlOuter | null): QueryResult{
  const table = db.tables.find(t=>t.name.toLowerCase()===
    stmt.table.toLowerCase()) as DbTable;
  if(!table) throw new SqlError('No table named "'+stmt.table+'"', stmt.pos);
  const colOf = (name: string): DbColumn => {
    const c = table.columns.find(c=>c.name.toLowerCase()===String(name).toLowerCase());
    if(!c) throw new SqlError('Table "'+table.name+'" has no column "'+name+'"', stmt.pos);
    return c;
  };
  // Evaluate an expression against one row of the target table,
  // reusing the SELECT machinery via a one-row derived context:
  // resolve columns against the table (plus any outer query), then
  // evaluate with a minimal evaluator mirroring executeSelect's.
  function evalOnRow(expr: SqlExpr, row: DbRow): CellValue {
    // Reuse the SELECT evaluator with the target row as the single
    // joined row, so WHERE/SET/VALUES get full expression support
    // (including correlated subqueries) for free.
    const alias = (stmt as SqlUpdate).alias || table.name;
    const fake: SqlSelect = {kind:'select', distinct:false,
      select:[{expr, alias:'v'}],
      from:{table:table.name, alias, pos:stmt.pos},
      joins:[], where:null, groupBy:[], having:null, orderBy:[],
      limit:null, offset:0};
    const res = executeSelect(db, fake,
      {ctx:Object.assign({}, outer?outer.ctx:{}, {[alias]:row}),
       sources:(outer?outer.sources:[]).concat([{alias, table}])},
      row);
    return res.rows.length ? res.rows[0].v : null;
  }
  let affected = 0;
  if(stmt.kind==='insert'){
    const cols = stmt.columns ? stmt.columns.map(colOf) : table.columns.slice();
    if(new Set(cols.map(c=>c.name)).size !== cols.length)
      throw new SqlError('INSERT lists a column twice', stmt.pos);
    let valueRows: CellValue[][];
    if(stmt.select){
      const res = executeStatement(db, stmt.select, outer);
      if(res.columns.length !== cols.length)
        throw new SqlError('INSERT … SELECT gives '+res.columns.length+
          ' column(s) but '+cols.length+' are expected', stmt.pos);
      valueRows = res.rows.map(r=>res.columns.map(c=>r[c]));
    } else {
      valueRows = (stmt.rows as SqlExpr[][]).map(vals=>{
        if(vals.length !== cols.length)
          throw new SqlError('INSERT row has '+vals.length+' value(s) but '+
            cols.length+' column(s) are expected', stmt.pos);
        return vals.map(e=>evalOnRow(e, {}));
      });
    }
    const work = clone(db);
    for(const vals of valueRows){
      const raw: Record<string, unknown> = {};
      cols.forEach((c,i)=>{ raw[c.name] = vals[i]; });
      addRow(work, table.name, raw); // validates types/pk/required
      affected++;
    }
    db.tables = work.tables;
  } else if(stmt.kind==='update'){
    const sets = stmt.sets.map(s=>({col:colOf(s.column), expr:s.expr}));
    if(new Set(sets.map(s=>s.col.name)).size !== sets.length)
      throw new SqlError('UPDATE sets a column twice', stmt.pos);
    const newRows = table.rows.map(row=>{
      if(stmt.where && evalOnRow(stmt.where, row) !== true) return row;
      const out = Object.assign({}, row);
      for(const s of sets) out[s.col.name] = evalOnRow(s.expr, row);
      affected++;
      return out;
    });
    const work = clone(db);
    const wt = work.tables.find(t=>t.name===table.name) as DbTable;
    wt.rows = newRows.map((r,i)=>validateRow(Object.assign({}, wt, {rows:newRows}), r, i));
    db.tables = work.tables;
  } else { // delete
    const keep = table.rows.filter(row=>{
      const hit = !stmt.where || evalOnRow(stmt.where, row) === true;
      if(hit) affected++;
      return !hit;
    });
    const work = clone(db);
    (work.tables.find(t=>t.name===table.name) as DbTable).rows = keep;
    db.tables = work.tables;
  }
  return {columns:['affected'], rows:[{affected}], affected, kind:stmt.kind};
}
function executeSelect(db: Database, q: SqlSelect, outer: SqlOuter | null, singleRow?: DbRow): QueryResult{
  outer = outer || null;
  // Resolve tables/aliases.
  const sources: { alias: string; table: DbTable }[] = [];
  function addSource(ref: SqlTableRef): DbTable {
    let t: DbTable;
    if(ref.subquery){
      // Derived table: uncorrelated (no LATERAL), materialised once.
      const res = executeStatement(db, ref.subquery, null);
      t = {name:ref.alias,
           columns:res.columns.map(name=>({name, type:'text', pk:false, required:false})),
           rows:res.rows};
    } else {
      t = db.tables.find(x=>x.name.toLowerCase()===
        (ref.table as string).toLowerCase()) as DbTable;
      if(!t) throw new SqlError('No table named "'+ref.table+'"', ref.pos);
    }
    if(sources.some(s=>s.alias.toLowerCase()===ref.alias.toLowerCase()))
      throw new SqlError('Duplicate table alias "'+ref.alias+'"', ref.pos);
    sources.push({alias:ref.alias, table:t});
    return t;
  }
  addSource(q.from);
  q.joins.forEach(j=>addSource(j.ref));
  function resolveCol(e: Extract<SqlExpr, { node: 'col' }>)
      : { alias: string; col: string } {
    if(e.table){
      const all = sources.concat(outer ? outer.sources.filter(o=>
        !sources.some(s=>s.alias.toLowerCase()===o.alias.toLowerCase())) : []);
      const s = all.find(s=>s.alias.toLowerCase()===(e.table as string).toLowerCase() || s.table.name.toLowerCase()===(e.table as string).toLowerCase());
      if(!s) throw new SqlError('Unknown table or alias "'+e.table+'"', e.pos);
      const c = s.table.columns.find(c=>c.name.toLowerCase()===e.name.toLowerCase());
      if(!c) throw new SqlError('Table "'+s.table.name+'" has no column "'+e.name+'"', e.pos);
      return {alias:s.alias, col:c.name};
    }
    const hits: { alias: string; col: string }[] = [];
    for(const s of sources){
      const c = s.table.columns.find(c=>c.name.toLowerCase()===e.name.toLowerCase());
      if(c) hits.push({alias:s.alias, col:c.name});
    }
    if(!hits.length && outer){
      for(const s of outer.sources){
        const c = s.table.columns.find(c=>c.name.toLowerCase()===e.name.toLowerCase());
        if(c) hits.push({alias:s.alias, col:c.name});
      }
    }
    if(!hits.length) throw new SqlError('Unknown column "'+e.name+'"', e.pos);
    if(hits.length>1) throw new SqlError('Column "'+e.name+'" is ambiguous — qualify it with a table name', e.pos);
    return hits[0];
  }
  // Validate/resolve every column ref up front (clear errors even on empty tables).
  function resolveExpr(e: SqlExpr | null | undefined): void {
    if(!e || typeof e!=='object') return;
    switch(e.node){
      case 'subquery': case 'exists':
        return; // resolved when run, with this row as outer
      case 'col': e.resolved = resolveCol(e); return;
      case 'bin': resolveExpr(e.l); resolveExpr(e.r); return;
      case 'not': case 'neg': resolveExpr(e.e); return;
      case 'isnull': resolveExpr(e.l); return;
      case 'between':
        resolveExpr(e.l); resolveExpr(e.lo); resolveExpr(e.hi); return;
      case 'in':
        resolveExpr(e.l); (e.items||[]).forEach(resolveExpr); return;
      case 'agg': if(e.arg) resolveExpr(e.arg); return;
      default: return;
    }
  }
  q.select.forEach(s=>{ if(s.expr) resolveExpr(s.expr); });
  q.joins.forEach(j=>resolveExpr(j.on));
  if(q.where) resolveExpr(q.where);
  q.groupBy.forEach(resolveExpr);
  if(q.having) resolveExpr(q.having);
  // ORDER BY may name an output alias; resolve those later, others now.
  const outNames: string[] = [];
  for(const s of q.select){
    if(s.star){
      const srcs = s.table ? sources.filter(x=>x.alias.toLowerCase()===(s.table as string).toLowerCase()||x.table.name.toLowerCase()===(s.table as string).toLowerCase()) : sources;
      if(s.table && !srcs.length) throw new SqlError('Unknown table or alias "'+s.table+'"', s.pos);
      for(const src of srcs) for(const c of src.table.columns) outNames.push(c.name);
    } else outNames.push(s.alias || exprText(s.expr as SqlExpr));
  }
  q.orderBy.forEach(o=>{
    const oe = o.expr;
    if(oe.node==='col' && !oe.table &&
        outNames.some(n=>n.toLowerCase()===oe.name.toLowerCase()))
      o.outputAlias = outNames.find(n=>n.toLowerCase()===oe.name.toLowerCase());
    else resolveExpr(o.expr);
  });
  if(q.where && exprHasAgg(q.where)) throw new SqlError('Aggregates (COUNT/SUM/…) are not allowed in WHERE — use HAVING');
  // Build joined rows: {alias: rowObject}
  const nullRow = (t: DbTable): DbRow => { const o: DbRow = {};
    t.columns.forEach(c=>o[c.name]=null); return o; };
  const outerCtx = outer ? outer.ctx : {};
  let joined: Record<string, DbRow>[] = singleRow !== undefined
    ? [Object.assign({}, outerCtx, {[sources[0].alias]:singleRow})]
    : sources[0].table.rows.map(r=>Object.assign({}, outerCtx, {[sources[0].alias]:r}));
  q.joins.forEach((j,ji)=>{
    const src = sources[ji+1];
    const out: Record<string, DbRow>[] = [];
    for(const left of joined){
      let matched = false;
      for(const r of src.table.rows){
        const cand = Object.assign({}, left, {[src.alias]:r});
        if(evalExpr(j.on, cand, null) === true){ out.push(cand); matched = true; }
      }
      if(!matched && j.left) out.push(Object.assign({}, left, {[src.alias]:nullRow(src.table)}));
    }
    joined = out;
  });
  const where = q.where;
  if(where) joined = joined.filter(r=>evalExpr(where, r, null) === true);
  const grouped = q.groupBy.length>0 || q.select.some(s=>s.expr&&exprHasAgg(s.expr)) || (q.having&&exprHasAgg(q.having));
  // Expand select list into concrete items.
  const items: { expr: SqlExpr; alias: string }[] = [];
  for(const s of q.select){
    if(s.star){
      const srcs = s.table ? sources.filter(x=>x.alias.toLowerCase()===(s.table as string).toLowerCase()||x.table.name.toLowerCase()===(s.table as string).toLowerCase()) : sources;
      for(const src of srcs) for(const c of src.table.columns)
        items.push({expr:{node:'col',table:src.alias,name:c.name,resolved:{alias:src.alias,col:c.name}}, alias:c.name});
    } else items.push({expr:s.expr as SqlExpr,
      alias:s.alias||exprText(s.expr as SqlExpr)});
  }
  // Dedupe output names (e.g. SELECT * over a join with two id columns).
  const seenNames: Record<string, boolean> = {};
  for(const it of items){
    let n = it.alias, k = 2;
    while(seenNames[n.toLowerCase()]) n = it.alias+'_'+(k++);
    seenNames[n.toLowerCase()] = true; it.alias = n;
  }
  let records: { out: DbRow;
    sortKeys: (CellValue | undefined)[] }[] = [];
  function project(rowCtx: Record<string, DbRow>,
      groupRows: Record<string, DbRow>[] | null){
    const out: DbRow = {};
    for(const it of items) out[it.alias] = evalExpr(it.expr, rowCtx, groupRows);
    const sortKeys = q.orderBy.map(o=> o.outputAlias ? out[o.outputAlias] : evalExpr(o.expr, rowCtx, groupRows));
    return {out, sortKeys};
  }
  if(grouped){
    // Non-aggregate selected columns must be in GROUP BY (when grouping).
    if(q.groupBy.length){
      const groupCols = new Set(q.groupBy
        .filter((e): e is Extract<SqlExpr, { node: 'col' }> =>
          e.node==='col')
        .map(e=>(e.resolved as { alias: string; col: string }).alias+
          '.'+(e.resolved as { alias: string; col: string }).col));
      const check = (e: SqlExpr | null | undefined): void => {
        if(!e||typeof e!=='object') return;
        switch(e.node){
          case 'agg': case 'subquery': case 'exists': return;
          case 'col': {
            const r = e.resolved as { alias: string; col: string };
            if(!groupCols.has(r.alias+'.'+r.col))
              throw new SqlError('Column "'+e.name+
                '" must appear in GROUP BY or be inside an aggregate',
                e.pos);
            return;
          }
          case 'bin': check(e.l); check(e.r); return;
          case 'not': case 'neg': check(e.e); return;
          case 'isnull': check(e.l); return;
          case 'between': check(e.l); check(e.lo); check(e.hi); return;
          case 'in': check(e.l); (e.items||[]).forEach(check); return;
          default: return;
        }
      };
      items.forEach(it=>check(it.expr));
      if(q.having) check(q.having);
    }
    const groups = new Map<string, Record<string, DbRow>[]>();
    if(q.groupBy.length){
      for(const r of joined){
        const key = JSON.stringify(q.groupBy.map(e=>evalExpr(e, r, null)));
        let group = groups.get(key);
        if(!group){ group = []; groups.set(key, group); }
        group.push(r);
      }
    } else groups.set('[]', joined.slice()); // whole-table aggregate: one group even if empty
    for(const rows of groups.values()){
      const ctx = rows[0] || Object.assign({}, outerCtx, Object.fromEntries(sources.map(s=>[s.alias, nullRow(s.table)])));
      if(q.having && evalExpr(q.having, ctx, rows) !== true) continue;
      records.push(project(ctx, rows));
    }
  } else {
    if(q.having) throw new SqlError('HAVING needs GROUP BY or an aggregate');
    records = joined.map(r=>project(r, null));
  }
  if(q.distinct){
    const seen = new Set<string>();
    records = records.filter(rec=>{
      const k = JSON.stringify(items.map(it=>rec.out[it.alias]));
      if(seen.has(k)) return false;
      seen.add(k); return true;
    });
  }
  if(q.orderBy.length){
    records.sort((a,b)=>{
      for(let i=0;i<q.orderBy.length;i++){
        const c = compareValues(a.sortKeys[i], b.sortKeys[i]);
        if(c) return q.orderBy[i].desc ? -c : c;
      }
      return 0;
    });
  }
  if(q.offset) records = records.slice(q.offset);
  if(q.limit!==null) records = records.slice(0, q.limit);
  return {columns:items.map(it=>it.alias), rows:records.map(r=>r.out)};
  function evalExpr(e: SqlExpr, ctx: Record<string, DbRow>,
      groupRows: Record<string, DbRow>[] | null): CellValue {
    switch(e.node){
      case 'lit': return e.value;
      case 'col': {
        const resolved = e.resolved as { alias: string; col: string };
        const row = ctx[resolved.alias];
        return row ? row[resolved.col] : null;
      }
      case 'agg': {
        const rows = groupRows || [];
        if(e.fn==='COUNT' && !e.arg) return rows.length;
        const vals = rows.map(r=>evalExpr(e.arg as SqlExpr, r, null))
          .filter(v=>v!==null&&v!==undefined);
        if(e.fn==='COUNT') return vals.length;
        if(!vals.length) return null;
        if(e.fn==='SUM' || e.fn==='AVG'){
          for(const v of vals) if(typeof v!=='number') throw new SqlError(e.fn+' needs numbers, found "'+v+'"', e.pos);
          const sum: number = vals.reduce<number>(
            (a,b)=>(a as number)+(b as number),0);
          return e.fn==='SUM' ? sum : sum/vals.length;
        }
        if(e.fn==='MIN') return vals.reduce((a,b)=>compareValues(a,b)<=0?a:b);
        if(e.fn==='MAX') return vals.reduce((a,b)=>compareValues(a,b)>=0?a:b);
        throw new SqlError('Unknown aggregate '+e.fn, e.pos);
      }
      case 'not': { const v = evalExpr(e.e, ctx, groupRows); return v===null?null:!truthy(v); }
      case 'neg': { const v = evalExpr(e.e, ctx, groupRows); return v===null?null:-num(v,e); }
      case 'isnull': { const v = evalExpr(e.l, ctx, groupRows); const is = (v===null||v===undefined); return e.neg?!is:is; }
      case 'subquery': {
        const res = executeStatement(db, e.subquery,
          {ctx, sources:sources.concat(outer?outer.sources:[])});
        if(res.columns.length !== 1)
          throw new SqlError('A scalar subquery must return exactly one column', e.pos);
        if(res.rows.length > 1)
          throw new SqlError('A scalar subquery returned '+res.rows.length+' rows (expected at most one)', e.pos);
        return res.rows.length ? res.rows[0][res.columns[0]] : null;
      }
      case 'exists': {
        const res = executeStatement(db, e.subquery,
          {ctx, sources:sources.concat(outer?outer.sources:[])});
        return res.rows.length > 0;
      }
      case 'in': {
        const v = evalExpr(e.l, ctx, groupRows);
        if(v===null||v===undefined) return null;
        let found;
        if(e.subquery){
          const res = executeStatement(db, e.subquery,
            {ctx, sources:sources.concat(outer?outer.sources:[])});
          if(res.columns.length !== 1)
            throw new SqlError('IN (SELECT …) must return exactly one column', e.pos);
          found = res.rows.some(r=>valuesEqual(v, r[res.columns[0]]));
        } else {
          found = (e.items as SqlExpr[])
            .some(it=>valuesEqual(v, evalExpr(it, ctx, groupRows)));
        }
        return e.neg ? !found : found;
      }
      case 'between': {
        const v = evalExpr(e.l, ctx, groupRows), lo = evalExpr(e.lo, ctx, groupRows), hi = evalExpr(e.hi, ctx, groupRows);
        if(v===null||lo===null||hi===null) return null;
        return compareValues(v,lo)>=0 && compareValues(v,hi)<=0;
      }
      case 'bin': {
        if(e.op==='AND'){
          const a = evalExpr(e.l, ctx, groupRows), b = evalExpr(e.r, ctx, groupRows);
          if(a===false||b===false) return false;
          if(a===null||b===null) return null;
          return truthy(a) && truthy(b);
        }
        if(e.op==='OR'){
          const a = evalExpr(e.l, ctx, groupRows), b = evalExpr(e.r, ctx, groupRows);
          if(truthy(a)||truthy(b)) return true;
          if(a===null||b===null) return null;
          return false;
        }
        const a = evalExpr(e.l, ctx, groupRows), b = evalExpr(e.r, ctx, groupRows);
        if(a===null||a===undefined||b===null||b===undefined) return null;
        switch(e.op){
          case '=': return valuesEqual(a,b);
          case '<>': case '!=': return !valuesEqual(a,b);
          case '<': return compareValues(a,b)<0;
          case '<=': return compareValues(a,b)<=0;
          case '>': return compareValues(a,b)>0;
          case '>=': return compareValues(a,b)>=0;
          case 'LIKE': return likeMatch(String(a), String(b));
          case '+': return (typeof a==='string'||typeof b==='string') ? String(a)+String(b) : num(a,e)+num(b,e);
          case '-': return num(a,e)-num(b,e);
          case '*': return num(a,e)*num(b,e);
          case '/': return num(b,e)===0 ? null : num(a,e)/num(b,e);
        }
        throw new SqlError('Unknown operator '+e.op, e.pos);
      }
    }
    throw new SqlError('Bad expression', (e as SqlExpr).pos);
  }
  function truthy(v: CellValue){ return v===true || (typeof v==='number' && v!==0); }
  function num(v: CellValue,e: SqlExpr){ if(typeof v!=='number') throw new SqlError('Expected a number, found "'+v+'"', e.pos); return v; }
  function valuesEqual(a: CellValue,b: CellValue){
    if(typeof a==='number' && typeof b==='number') return a===b;
    return String(a)===String(b) && typeof a===typeof b ? true : String(a)===String(b);
  }
  function likeMatch(value: string, pattern: string){
    let re = '^';
    for(const ch of pattern){
      if(ch==='%') re += '.*';
      else if(ch==='_') re += '.';
      else re += ch.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    }
    return new RegExp(re+'$','i').test(value);
  }
}

/* ---- OpenDocument Base (.odb), native format (Jeff 23 Dec 2026) ----
   .odb = ODF zip (mimetype application/vnd.oasis.opendocument.base)
   with embedded HSQLDB 1.8 files database/{properties,script,data},
   the layout LibreOffice Base writes for an embedded HSQLDB database
   (content.xml data-source, driver/application settings, manifest
   media-types, properties set). Tables are MEMORY tables with rows as
   INSERTs in database/script, so no binary database/data is needed;
   a single integer primary key is written as an identity column
   (GENERATED BY DEFAULT AS IDENTITY, RESTART WITH max+1) as LibreOffice
   does for AutoValue fields. Saved queries live in content.xml.
   HSQLDB 1.8 reads database/script as plain ASCII: every character
   outside printable ASCII (and backslash itself) is written as a
   \uXXXX escape, exactly as HSQLDB writes it; raw UTF-8 or a raw
   newline in a string literal corrupts the script. Legacy .jbase
   still opens. */
const ODB_MIMETYPE = 'application/vnd.oasis.opendocument.base';
const ODB_LIMITS = {tables:10000, columns:1000, rows:5000000, ident:1024,
  text:16777216, query:1048576, script:268435456, zipEntries:10000};
function odbXmlEsc(v: unknown){
  return String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/\t/g,'&#9;').replace(/\n/g,'&#10;').replace(/\r/g,'&#13;');
}
function odbCheckXmlText(v: unknown, what: string, allowWs?: boolean): string{
  const s = String(v);
  for(let i=0;i<s.length;i++){
    const c = s.charCodeAt(i);
    if((c<0x20 && !(allowWs && (c===9||c===10||c===13))) || c===0x7F)
      throw new Error(what+' contains a control character (U+'+
        c.toString(16).toUpperCase().padStart(4,'0')+') that cannot be stored in .odb XML');
  }
  return s;
}
function odbScriptEsc(s: string){
  let out = '';
  for(let i=0;i<s.length;i++){
    const c = s.charCodeAt(i);
    if(c===0x5C || c<0x20 || c>0x7E)
      out += '\\u'+c.toString(16).padStart(4,'0');
    else out += s[i];
  }
  return out;
}
function odbIdent(n: string){ return '"'+odbScriptEsc(String(n).replace(/"/g,'""'))+'"'; }
function odbRealLiteral(v: number){
  if(Object.is(v,-0)) return '-0.0E0';
  let s = String(v);
  if(!/[.eE]/.test(s)) s += '.0';
  return /[eE]/.test(s) ? s.replace('e','E').replace('E+','E') : s+'E0';
}
function odbNormalize(v: unknown, col: DbColumn, where: string): CellValue{
  if(v===null || v===undefined) return null;
  switch(col.type){
    case 'text':
      if(typeof v==='string'){
        if(v.length>ODB_LIMITS.text) throw new Error(where+': text longer than '+
          ODB_LIMITS.text+' characters cannot be saved as .odb');
        return v;
      }
      if(typeof v==='number' || typeof v==='boolean') return String(v);
      break;
    case 'integer': {
      const n = typeof v==='number' ? v :
        (typeof v==='string' && /^[+-]?\d+$/.test(v.trim())) ? Number(v.trim()) : NaN;
      if(Number.isInteger(n) && Math.abs(n)<=Number.MAX_SAFE_INTEGER) return n;
      break;
    }
    case 'real': {
      const n = typeof v==='number' ? v :
        (typeof v==='string' && v.trim()!=='') ? Number(v.trim()) : NaN;
      if(Number.isFinite(n)) return n;
      break;
    }
    case 'boolean':
      if(typeof v==='boolean') return v;
      if(v===1 || v==='1' || /^(true|yes)$/i.test(String(v).trim())) return true;
      if(v===0 || v==='0' || /^(false|no)$/i.test(String(v).trim())) return false;
      break;
    case 'date':
      // HSQLDB DATE has no year zero: '0000-01-01' silently reads back
      // as 0001-01-01, so refuse it instead of corrupting the value.
      if(typeof v==='string' && isValidDateStr(v.trim()) && v.trim().slice(0,4)!=='0000')
        return v.trim();
      break;
  }
  throw new Error(where+': value '+JSON.stringify(String(v).slice(0,60))+
    ' is not a valid '+col.type+' for .odb');
}
function odbLiteral(v: CellValue, col: DbColumn): string{
  if(v===null) return 'NULL';
  switch(col.type){
    case 'boolean': return v ? 'TRUE' : 'FALSE';
    case 'integer': return String(v);
    case 'real': return odbRealLiteral(v as number);
    default: return "'"+odbScriptEsc(String(v).replace(/'/g,"''"))+"'";
  }
}
/* Validate + normalize a db for export; throws with a plain message
   rather than writing an .odb LibreOffice/HSQLDB would reject or
   silently mangle. Returns per-table SQL types and normalized rows. */
function odbPrepare(db: Database): OdbPrep{
  if(!db || !Array.isArray(db.tables)) throw new Error('Nothing to save: no tables array');
  if(db.tables.length>ODB_LIMITS.tables)
    throw new Error('Too many tables for .odb ('+db.tables.length+')');
  const seenTables = new Set<string>(); let totalRows = 0;
  const tables = db.tables.map(t=>{
    const name = odbCheckXmlText(t && t.name!==undefined ? t.name : '', 'Table name');
    if(!name) throw new Error('A table has an empty name; rename it before saving as .odb');
    if(name.length>ODB_LIMITS.ident) throw new Error('Table name longer than '+
      ODB_LIMITS.ident+' characters: "'+name.slice(0,40)+'..."');
    if(seenTables.has(name)) throw new Error('Duplicate table name "'+name+'"');
    seenTables.add(name);
    if(!Array.isArray(t.columns) || !t.columns.length)
      throw new Error('Table "'+name+'" has no columns; HSQLDB cannot store it');
    if(t.columns.length>ODB_LIMITS.columns)
      throw new Error('Table "'+name+'" has too many columns for .odb');
    const seenCols = new Set<string>();
    const columns = t.columns.map((c): OdbColumn =>{
      const cname = odbCheckXmlText(c && c.name!==undefined ? c.name : '',
        'Column name in table "'+name+'"');
      if(!cname) throw new Error('Table "'+name+'" has a column with an empty name');
      if(cname.length>ODB_LIMITS.ident) throw new Error('Column name longer than '+
        ODB_LIMITS.ident+' characters in table "'+name+'"');
      if(seenCols.has(cname))
        throw new Error('Duplicate column "'+cname+'" in table "'+name+'"');
      seenCols.add(cname);
      if(!JBASE_TYPES.includes(c.type))
        throw new Error('Column "'+cname+'" in table "'+name+'" has unknown type "'+c.type+'"');
      return {name:cname, type:c.type, pk:!!c.pk, required:!!c.required||!!c.pk};
    });
    if(!Array.isArray(t.rows)) throw new Error('Table "'+name+'" has no rows array');
    totalRows += t.rows.length;
    if(totalRows>ODB_LIMITS.rows) throw new Error('Too many rows for .odb ('+totalRows+')');
    const pkCols = columns.filter(c=>c.pk);
    const rows = t.rows.map((r,i)=>columns.map(c=>{
      const v = odbNormalize(r ? r[c.name] : null, c,
        'Table "'+name+'" row '+(i+1)+' column "'+c.name+'"');
      if(v===null && c.required)
        throw new Error('Table "'+name+'" row '+(i+1)+': column "'+c.name+
          '" is '+(c.pk?'a primary key':'required')+' and must not be empty');
      return v;
    }));
    if(pkCols.length){
      const pkIdx = pkCols.map(c=>columns.indexOf(c));
      const seen = new Set<string>();
      rows.forEach((row,i)=>{
        const k = JSON.stringify(pkIdx.map(j=>row[j]));
        if(seen.has(k)) throw new Error('Table "'+name+'" row '+(i+1)+
          ': duplicate primary key ('+pkCols.map((c,j)=>c.name+'='+row[pkIdx[j]]).join(', ')+')');
        seen.add(k);
      });
    }
    const identity = (pkCols.length===1 && pkCols[0].type==='integer') ? pkCols[0] : null;
    columns.forEach((c,j)=>{
      if(c.type==='integer'){
        const big = rows.some(row=>row[j]!==null &&
          Math.abs(row[j] as number)>2147483647);
        c.sqlType = big ? 'BIGINT' : 'INTEGER';
      } else c.sqlType = ({text:'LONGVARCHAR',real:'DOUBLE',
        boolean:'BOOLEAN',date:'DATE'} as Record<string, string>)[c.type];
    });
    let restart: string | null = null;
    if(identity){
      const j = columns.indexOf(identity);
      let max = 0;
      rows.forEach(row=>{
        if((row[j] as number)>max) max = row[j] as number; });
      restart = (BigInt(max)+1n).toString();
      if(max>=2147483647) identity.sqlType = 'BIGINT';
    }
    return {name, columns, rows, pkCols, identity, restart};
  });
  const queries = (db.queries||[]).map(q=>{
    const qname = odbCheckXmlText(q && q.name!==undefined ? q.name : '', 'Query name');
    const sql = odbCheckXmlText(q && q.sql!==undefined ? q.sql : '',
      'Query "'+qname+'"', true);
    if(!qname) throw new Error('A saved query has an empty name');
    if(sql.length>ODB_LIMITS.query) throw new Error('Query "'+qname+'" is too long for .odb');
    return {name:qname, sql};
  });
  return {tables, queries};
}
function odbScript(prep: OdbPrep): string{
  const lines: string[] = ['CREATE SCHEMA PUBLIC AUTHORIZATION DBA'];
  for(const t of prep.tables){
    const cols = t.columns.map(c=>{
      let d = odbIdent(c.name)+' '+c.sqlType;
      if(c===t.identity) d += ' GENERATED BY DEFAULT AS IDENTITY(START WITH 0)';
      if(c.required) d += ' NOT NULL';
      if(c===t.identity) d += ' PRIMARY KEY';
      return d;
    });
    if(t.pkCols.length && !t.identity)
      cols.push('PRIMARY KEY('+t.pkCols.map(c=>odbIdent(c.name)).join(',')+')');
    lines.push('CREATE MEMORY TABLE '+odbIdent(t.name)+'('+cols.join(',')+')');
  }
  for(const t of prep.tables) if(t.identity)
    lines.push('ALTER TABLE '+odbIdent(t.name)+' ALTER COLUMN '+
      odbIdent(t.identity.name)+' RESTART WITH '+t.restart);
  lines.push('CREATE USER SA PASSWORD ""','GRANT DBA TO SA',
    'SET WRITE_DELAY 60','SET SCHEMA PUBLIC');
  for(const t of prep.tables) for(const row of t.rows)
    lines.push('INSERT INTO '+odbIdent(t.name)+' VALUES('+
      row.map((v,j)=>odbLiteral(v,t.columns[j])).join(',')+')');
  const script = lines.join('\n')+'\n';
  if(script.length>ODB_LIMITS.script)
    throw new Error('Database too large for .odb script ('+script.length+' characters)');
  return script;
}
function odbContentXml(prep: OdbPrep){
  const queries = prep.queries.length ? '<db:queries>'+prep.queries.map(q=>
    '<db:query db:name="'+odbXmlEsc(q.name)+'" db:command="'+odbXmlEsc(q.sql)+'"/>'
    ).join('')+'</db:queries>' : '';
  const tables = prep.tables.length ? '<db:table-representations>'+prep.tables.map(t=>
    '<db:table-representation db:name="'+odbXmlEsc(t.name)+'"/>'
    ).join('')+'</db:table-representations>' : '';
  // Data-source block in the form LibreOffice Base itself writes.
  return '<?xml version="1.0" encoding="UTF-8"?>\n'+
  '<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" '+
  'xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" '+
  'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" '+
  'xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" '+
  'xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" '+
  'xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" '+
  'xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:dc="http://purl.org/dc/elements/1.1/" '+
  'xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" '+
  'xmlns:number="urn:oasis:names:tc:opendocument:xmlns:datastyle:1.0" '+
  'xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" '+
  'xmlns:chart="urn:oasis:names:tc:opendocument:xmlns:chart:1.0" '+
  'xmlns:dr3d="urn:oasis:names:tc:opendocument:xmlns:dr3d:1.0" '+
  'xmlns:math="http://www.w3.org/1998/Math/MathML" '+
  'xmlns:form="urn:oasis:names:tc:opendocument:xmlns:form:1.0" '+
  'xmlns:script="urn:oasis:names:tc:opendocument:xmlns:script:1.0" '+
  'xmlns:ooo="http://openoffice.org/2004/office" '+
  'xmlns:ooow="http://openoffice.org/2004/writer" '+
  'xmlns:oooc="http://openoffice.org/2004/calc" '+
  'xmlns:dom="http://www.w3.org/2001/xml-events" '+
  'xmlns:db="urn:oasis:names:tc:opendocument:xmlns:database:1.0" '+
  'xmlns:xforms="http://www.w3.org/2002/xforms" '+
  'xmlns:xsd="http://www.w3.org/2001/XMLSchema" '+
  'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" '+
  'xmlns:rpt="http://openoffice.org/2005/report" '+
  'xmlns:of="urn:oasis:names:tc:opendocument:xmlns:of:1.2" '+
  'xmlns:xhtml="http://www.w3.org/1999/xhtml" '+
  'xmlns:grddl="http://www.w3.org/2003/g/data-view#" '+
  'xmlns:tableooo="http://openoffice.org/2009/table" '+
  'xmlns:drawooo="http://openoffice.org/2010/draw" '+
  'xmlns:calcext="urn:org:documentfoundation:names:experimental:calc:xmlns:calcext:1.0" '+
  'xmlns:field="urn:openoffice:names:experimental:ooo-ms-interop:xmlns:field:1.0" '+
  'xmlns:formx="urn:openoffice:names:experimental:ooxml-odf-interop:xmlns:form:1.0" '+
  'xmlns:css3t="http://www.w3.org/TR/css3-text/" office:version="1.2">'+
  '<office:scripts/><office:font-face-decls/><office:automatic-styles/>'+
  '<office:body><office:database><db:data-source><db:connection-data>'+
  '<db:connection-resource xlink:href="sdbc:embedded:hsqldb"/>'+
  '<db:login db:is-password-required="false"/></db:connection-data>'+
  '<db:driver-settings db:system-driver-settings="" db:base-dn="" '+
  'db:parameter-name-substitution="false"/>'+
  '<db:application-connection-settings db:is-table-name-length-limited="false" '+
  'db:append-table-alias-name="false" db:max-row-count="100">'+
  '<db:table-filter><db:table-include-filter>'+
  '<db:table-filter-pattern>%</db:table-filter-pattern>'+
  '</db:table-include-filter></db:table-filter>'+
  '</db:application-connection-settings></db:data-source>'+
  queries+tables+
  '</office:database></office:body></office:document-content>';
}
const _crcTable=(()=>{const t: number[]=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
function odbCrc32(bytes: Uint8Array): number{let c=0xFFFFFFFF;for(const b of bytes)c=_crcTable[(c^b)&0xFF]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
function odbZipStored(entries: [string, Uint8Array][]): Uint8Array<ArrayBuffer>{ // [[name, Uint8Array],...] mimetype first, stored
  const enc=new TextEncoder();
  const chunks: Uint8Array[]=[]; const central: Uint8Array[]=[];
  let offset=0;
  const u16=(v: number)=>[v&255,(v>>8)&255];
  const u32=(v: number)=>[v&255,(v>>8)&255,(v>>16)&255,(v>>24)&255];
  for(const [name,data] of entries){
    if(data.length>0xFFFFFFFF) throw new Error('.odb entry '+name+' is too large');
    const nb=enc.encode(name), crc=odbCrc32(data);
    const local=new Uint8Array([...u32(0x04034b50),...u16(20),...u16(0x800),...u16(0),...u16(0),...u16(0x21),
      ...u32(crc),...u32(data.length),...u32(data.length),...u16(nb.length),...u16(0)]);
    chunks.push(local,nb,data);
    central.push(new Uint8Array([...u32(0x02014b50),...u16(20),...u16(20),...u16(0x800),...u16(0),...u16(0),...u16(0x21),
      ...u32(crc),...u32(data.length),...u32(data.length),...u16(nb.length),...u16(0),...u16(0),...u16(0),...u16(0),...u32(0),...u32(offset)]),nb);
    offset+=local.length+nb.length+data.length;
    if(offset>0xFFFFFFFF) throw new Error('Database too large for .odb (zip limit)');
  }
  const cenLen=central.reduce((a,c)=>a+c.length,0);
  const end=new Uint8Array([...u32(0x06054b50),...u16(0),...u16(0),...u16(entries.length),...u16(entries.length),
    ...u32(cenLen),...u32(offset),...u16(0)]);
  const out=new Uint8Array(offset+cenLen+end.length); let p=0;
  for(const c of chunks.concat(central,[end])){out.set(c,p);p+=c.length;}
  return out;
}
function buildODB(db: Database): Uint8Array<ArrayBuffer>{
  const prep = odbPrepare(db);
  const enc = new TextEncoder();
  const manifest='<?xml version="1.0" encoding="UTF-8"?>\n<manifest:manifest '+
    'xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">'+
    '<manifest:file-entry manifest:full-path="/" manifest:media-type="'+ODB_MIMETYPE+'"/>'+
    '<manifest:file-entry manifest:full-path="database/script" manifest:media-type=""/>'+
    '<manifest:file-entry manifest:full-path="database/properties" manifest:media-type=""/>'+
    '<manifest:file-entry manifest:full-path="database/data" manifest:media-type=""/>'+
    '<manifest:file-entry manifest:full-path="settings.xml" manifest:media-type="text/xml"/>'+
    '<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>'+
    '</manifest:manifest>';
  const settings='<?xml version="1.0" encoding="UTF-8"?>\n<office:document-settings '+
    'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" '+
    'xmlns:xlink="http://www.w3.org/1999/xlink" '+
    'xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0" '+
    'xmlns:ooo="http://openoffice.org/2004/office" '+
    'xmlns:db="urn:oasis:names:tc:opendocument:xmlns:database:1.0" office:version="1.2">'+
    '<office:settings/></office:document-settings>';
  // The property set HSQLDB 1.8.0.10 itself writes on shutdown for a
  // memory-table database; modified=no marks a clean database whose
  // script is complete. (LibreOffice's own files say cached because
  // its tables are CACHED; saying cached here would convert ours.)
  const properties='#HSQL Database Engine 1.8.0.10\n'+
    'hsqldb.cache_file_scale=1\nhsqldb.cache_scale=13\nhsqldb.cache_size_scale=8\n'+
    'hsqldb.cache_version=1.7.0\nhsqldb.compatible_version=1.8.0\n'+
    'hsqldb.default_table_type=memory\nhsqldb.lock_file=true\nhsqldb.log_size=10\n'+
    'hsqldb.nio_data_file=false\nhsqldb.original_version=1.8.0\n'+
    'hsqldb.script_format=0\nmodified=no\nreadonly=false\nruntime.gc_interval=0\n'+
    'sql.enforce_strict_size=true\nversion=1.8.0\n';
  return odbZipStored([
    ['mimetype',enc.encode(ODB_MIMETYPE)],
    ['content.xml',enc.encode(odbContentXml(prep))],
    ['settings.xml',enc.encode(settings)],
    ['META-INF/manifest.xml',enc.encode(manifest)],
    ['database/properties',enc.encode(properties)],
    ['database/script',enc.encode(odbScript(prep))],
    ['database/data',new Uint8Array(0)],
  ]);
}
function odbUnescapeScript(s: string){
  return s.replace(/\\u([0-9a-fA-F]{4})/g,(_m,h)=>String.fromCharCode(parseInt(h,16)));
}
function odbSplitTop(s: string): string[]{ // split on top-level commas, quote/paren aware
  const out: string[]=[]; let cur='';
  let quote: string | null=null, depth=0;
  for(let i=0;i<s.length;i++){
    const ch=s[i];
    if(quote){
      cur+=ch;
      if(ch===quote){ if(s[i+1]===quote){cur+=quote;i++;} else quote=null; }
    }
    else if(ch==="'"||ch==='"'){ quote=ch; cur+=ch; }
    else if(ch==='('){ depth++; cur+=ch; }
    else if(ch===')'){ depth--; cur+=ch; }
    else if(ch===','&&depth===0){ out.push(cur.trim()); cur=''; }
    else cur+=ch;
  }
  if(cur.trim()) out.push(cur.trim());
  return out;
}
function odbParseLiteral(tok: string): CellValue{
  tok=tok.trim();
  if(/^NULL$/i.test(tok)) return null;
  if(/^TRUE$/i.test(tok)) return true;
  if(/^FALSE$/i.test(tok)) return false;
  const prefixed = tok.match(/^(?:DATE|TIMESTAMP|TIME)\s+'([\s\S]*)'$/i);
  if(prefixed) return odbUnescapeScript(prefixed[1].replace(/''/g,"'"));
  if(tok.length>=2 && tok[0]==="'" && tok[tok.length-1]==="'")
    return odbUnescapeScript(tok.slice(1,-1).replace(/''/g,"'"));
  const bin = tok.match(/^X'([0-9a-fA-F]*)'$/i);
  if(bin) return bin[1];
  if(/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(tok)) return Number(tok);
  return odbUnescapeScript(tok);
}
/* Parse an identifier at the start of s (quoted "..." with "" escapes
   and \uXXXX, or a bare word); returns {name, rest} or null. A schema
   qualifier (PUBLIC."T") is skipped, keeping the table name. */
function odbParseIdent(s: string): { name: string; rest: string } | null{
  s = s.replace(/^\s+/,'');
  let name: string, rest: string;
  if(s[0]==='"'){
    let i=1; name='';
    while(i<s.length){
      if(s[i]==='"'){ if(s[i+1]==='"'){name+='"';i+=2;} else {i++;break;} }
      else { name+=s[i]; i++; }
    }
    if(i>s.length || s[i-1]!=='"') return null;
    rest = s.slice(i);
  } else {
    const m = s.match(/^([A-Za-z_][A-Za-z0-9_$]*)/);
    if(!m) return null;
    name = m[1]; rest = s.slice(m[1].length);
  }
  name = odbUnescapeScript(name);
  const dot = rest.match(/^\s*\.\s*/);
  if(dot){
    const second = odbParseIdent(rest.slice(dot[0].length));
    if(second) return second;
  }
  return {name, rest};
}
function odbXmlUnesc(v: string){
  return v.replace(/&#x([0-9a-fA-F]+);/g,(_m,h)=>String.fromCodePoint(parseInt(h,16)))
    .replace(/&#(\d+);/g,(_m,d)=>String.fromCodePoint(parseInt(d,10)))
    .replace(/&quot;/g,'"').replace(/&apos;/g,"'")
    .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
}
function parseODBScript(script: string | null, contentXml?: string,
    name?: string, opts?: { dataBytes?: number }): Database{
  if(typeof script!=='string' || script.length>ODB_LIMITS.script)
    throw new Error('Not a readable HSQLDB .odb (database/script missing or too large)');
  const db: Database = emptyDB(name||'Database');
  const warnings: string[] = [];
  const typeBack = (t: string): string =>{
    t = t.toUpperCase();
    if(/^(TINYINT|SMALLINT|INTEGER|INT|BIGINT)\b/.test(t)) return 'integer';
    if(/^(DOUBLE|REAL|FLOAT|DECIMAL|NUMERIC)\b/.test(t)) return 'real';
    if(/^(BOOLEAN|BIT)\b/.test(t)) return 'boolean';
    if(/^DATE\b/.test(t)) return 'date';
    return 'text'; // VARCHAR, LONGVARCHAR, CHAR, TIMESTAMP, TIME, binary...
  };
  const byName = new Map<string, DbTable>();
  const cached = new Set<string>(), skippedTables = new Set<string>();
  const insertCounts = new Map<string, number>();
  let skippedRows = 0, sawHsqldb = false;
  for(const rawLine of script.split(/\r\n|\r|\n/)){
    const line = rawLine.trim().replace(/;$/,'');
    if(!line) continue;
    if(/^(CREATE SCHEMA|CREATE USER|GRANT|SET WRITE_DELAY|SET SCHEMA|SET DATABASE)\b/i.test(line))
      sawHsqldb = true;
    let m = line.match(/^CREATE\s+(MEMORY\s+|CACHED\s+|TEXT\s+|GLOBAL\s+TEMPORARY\s+|TEMPORARY\s+|TEMP\s+)?TABLE\s+([\s\S]+)$/i);
    if(m){
      sawHsqldb = true;
      const id = odbParseIdent(m[2]);
      if(!id) throw new Error('Malformed CREATE TABLE in .odb script: '+line.slice(0,80));
      const open = id.rest.indexOf('('), close = id.rest.lastIndexOf(')');
      if(open<0 || close<open)
        throw new Error('Malformed CREATE TABLE "'+id.name+'" in .odb script');
      if(/^SYSTEM_/i.test(id.name)){ skippedTables.add(id.name); continue; }
      if(byName.has(id.name))
        throw new Error('Duplicate table "'+id.name+'" in .odb script');
      if(db.tables.length>=ODB_LIMITS.tables) throw new Error('Too many tables in .odb');
      const table: DbTable = {name:id.name, columns:[], rows:[]};
      const pkCols: string[] = [];
      for(const part of odbSplitTop(id.rest.slice(open+1,close))){
        const pk = part.match(/^(?:CONSTRAINT\s+(?:"(?:[^"]|"")+"|\w+)\s+)?PRIMARY\s+KEY\s*\(([\s\S]*)\)$/i);
        if(pk){
          for(const c of odbSplitTop(pk[1])){
            const cid = odbParseIdent(c);
            if(cid) pkCols.push(cid.name);
          }
          continue;
        }
        if(/^(CONSTRAINT|FOREIGN\s+KEY|UNIQUE|CHECK)\b/i.test(part)) continue;
        const cid = odbParseIdent(part);
        if(!cid) continue;
        const tm = cid.rest.trim().match(/^([A-Za-z][A-Za-z0-9_]*(?:\s+(?:PRECISION|VARYING))?\s*(?:\([^)]*\))?)([\s\S]*)$/);
        if(!tm) continue;
        const rest = tm[2]||'';
        table.columns.push({name:cid.name, type:typeBack(tm[1]),
          pk:/PRIMARY\s+KEY/i.test(rest),
          required:/NOT\s+NULL/i.test(rest) || /PRIMARY\s+KEY/i.test(rest)});
      }
      table.columns.forEach(c=>{ if(pkCols.includes(c.name)){c.pk=true;c.required=true;} });
      if(!table.columns.length)
        throw new Error('Table "'+id.name+'" in .odb script has no readable columns');
      if(table.columns.length>ODB_LIMITS.columns)
        throw new Error('Table "'+id.name+'" in .odb has too many columns');
      db.tables.push(table); byName.set(id.name, table);
      if(m[1] && /CACHED/i.test(m[1])) cached.add(id.name);
      continue;
    }
    m = line.match(/^CREATE\s+(?:OR\s+REPLACE\s+)?VIEW\s+([\s\S]+)$/i);
    if(m){
      const id = odbParseIdent(m[1]);
      const as = id && id.rest.match(/^\s+AS\s+([\s\S]+)$/i);
      if(id && as && !db.queries.some(q=>q.name===id.name))
        db.queries.push({name:id.name, sql:odbUnescapeScript(as[1].trim())});
      continue;
    }
    m = line.match(/^INSERT\s+INTO\s+([\s\S]+)$/i);
    if(m){
      const id = odbParseIdent(m[1]);
      if(!id) continue;
      let rest = id.rest.trim();
      let colNames: string[] | null = null;
      if(rest[0]==='('){
        const closeParen = rest.indexOf(')');
        if(closeParen<0) continue;
        colNames = odbSplitTop(rest.slice(1,closeParen)).map(c=>{
          const cid = odbParseIdent(c); return cid ? cid.name : c;
        });
        rest = rest.slice(closeParen+1).trim();
      }
      const vm = rest.match(/^VALUES\s*([\s\S]+)$/i);
      if(!vm) continue;
      const table = byName.get(id.name);
      if(!table || skippedTables.has(id.name)) continue;
      const targetCols = colNames
        ? colNames.map(cn=>table.columns.find(c=>c.name===cn))
        : table.columns;
      if(targetCols.some(c=>!c))
        // (checked just below; cast for the compiler)
        throw new Error('INSERT into "'+id.name+'" names a column the table does not have');
      const cols = targetCols as DbColumn[];
      // One or more parenthesised row groups, quote/paren aware.
      const groups: string[] = []; let depth=0, cur='';
      let quote: string | null=null;
      for(let i=0;i<vm[1].length;i++){
        const ch = vm[1][i];
        if(quote){ cur+=ch; if(ch===quote){ if(vm[1][i+1]===quote){cur+=quote;i++;} else quote=null; } }
        else if(ch==="'"||ch==='"'){ quote=ch; cur+=ch; }
        else if(ch==='('){ depth++; if(depth>1) cur+=ch; }
        else if(ch===')'){ depth--; if(depth===0){ groups.push(cur); cur=''; } else cur+=ch; }
        else if(depth>=1) cur+=ch;
      }
      for(const g of groups){
        const vals = odbSplitTop(g).map(odbParseLiteral);
        if(vals.length!==cols.length)
          throw new Error('INSERT into "'+id.name+'" has '+vals.length+
            ' values for '+cols.length+' columns');
        if(table.rows.length>=ODB_LIMITS.rows)
          throw new Error('Too many rows in .odb table "'+id.name+'"');
        const raw: Record<string, unknown> = {};
        cols.forEach((c,i)=>{
          let v = vals[i];
          if(c.type==='date' && typeof v==='string' && /^\d{4}-\d{2}-\d{2}/.test(v))
            v = v.slice(0,10);
          raw[c.name] = v;
        });
        // validateRow treats '' as empty/null (UI semantics), but in
        // HSQLDB '' is a real text value distinct from NULL: shield it.
        const emptyText = table.columns.filter(c=>c.type==='text' && raw[c.name]==='');
        emptyText.forEach(c=>{ raw[c.name] = {toString:()=>'\u0000lena-empty-text'}; });
        try {
          const row = validateRow(table, raw, -1);
          emptyText.forEach(c=>{ row[c.name] = ''; });
          table.rows.push(row);
          insertCounts.set(id.name,(insertCounts.get(id.name)||0)+1);
        } catch(_e){ skippedRows++; }
      }
      continue;
    }
    // CREATE USER/INDEX/SEQUENCE, GRANT, SET, ALTER ... RESTART WITH,
    // SET TABLE ... INDEX and friends need no action here.
  }
  if(contentXml){
    const tagRe = /<db:query(?=[\s>])[^>]*>/g; let q: RegExpExecArray | null;
    const queryAttr = (tag: string, n: string) => {
      const am = tag.match(new RegExp('db:'+n+'="([^"]*)"'));
      return am ? odbXmlUnesc(am[1]) : null;
    };
    while((q = tagRe.exec(contentXml))){
      const qname = queryAttr(q[0],'name');
      const command = queryAttr(q[0],'command');
      if(qname && command!==null && !db.queries.some(x=>x.name===qname))
        db.queries.push({name:qname, sql:command});
    }
  }
  if(!db.tables.length && !sawHsqldb)
    throw new Error('No tables found in .odb (Firebird .odb files are not readable here; HSQLDB .odb is)');
  // LibreOffice's default CACHED tables keep their rows in the binary
  // database/data file, not as INSERTs in the script. Say so plainly
  // instead of presenting silently empty tables.
  const dataBytes = opts && opts.dataBytes ? opts.dataBytes : 0;
  const unreadable = [...cached].filter(n=>dataBytes>0 && !insertCounts.get(n));
  if(unreadable.length)
    warnings.push('Table(s) '+unreadable.map(n=>'"'+n+'"').join(', ')+
      ' are LibreOffice CACHED tables: their rows live in the binary '+
      'database/data file, which LenaBase cannot read yet, so they open '+
      'empty here. In LibreOffice, convert each to a memory table '+
      '(Tools > SQL: SET TABLE "name" TYPE MEMORY) and save, or export CSV.');
  if(skippedRows)
    warnings.push(skippedRows+' row(s) in the .odb script failed local '+
      'validation (type, required or duplicate primary key) and were skipped.');
  if(warnings.length) db.warnings = warnings;
  return db;
}
async function inflateCappedODBEntry(comp: Uint8Array, cap: number): Promise<Uint8Array<ArrayBuffer>> {
  if (typeof DecompressionStream === 'undefined' || typeof TransformStream === 'undefined')
    throw new Error('browser cannot capped-inflate compressed entries');
  /* Bound every chunk delivered to this code to 64 KiB and abort
     before retaining output past the declared size. The transform
     slices decompressor output; retained total never exceeds cap. */
  const stream = new Blob([comp as BlobPart]).stream()
    .pipeThrough(new DecompressionStream('deflate-raw'))
    .pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        for (let i = 0; i < chunk.length; i += 65536)
          controller.enqueue(chunk.subarray(i, i + 65536));
      }
    }));
  if (!stream.getReader) throw new Error('browser cannot capped-inflate compressed entries');
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const res = await reader.read();
    if (res.done) break;
    if (res.value.length > 65536 || total + res.value.length > cap) {
      await reader.cancel();
      throw new Error('expands beyond its declared size');
    }
    total += res.value.length;
    chunks.push(res.value);
  }
  const data = new Uint8Array(total);
  let pos = 0;
  for (const ch of chunks) { data.set(ch, pos); pos += ch.length; }
  return data;
}
async function parseODBBytes(bytes: Uint8Array, name: string){
  if(!ArrayBuffer.isView(bytes) || bytes.length<22)
    throw new Error('Not an .odb file (too small to be a zip archive)');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // Locate the zip end-of-central-directory record.
  let eocd = -1;
  const scanFrom = Math.max(0, bytes.length-22-65536);
  for(let p=bytes.length-22;p>=scanFrom;p--){
    if(dv.getUint32(p,true)===0x06054b50 &&
       p+22+dv.getUint16(p+20,true)===bytes.length){ eocd=p; break; }
  }
  if(eocd<0) throw new Error('Not an .odb file (no zip central directory; truncated or not a zip)');
  const count = dv.getUint16(eocd+10,true);
  const cdSize = dv.getUint32(eocd+12,true), cdOffset = dv.getUint32(eocd+16,true);
  if(count>ODB_LIMITS.zipEntries || cdOffset+cdSize>eocd)
    throw new Error('Malformed .odb zip (central directory out of bounds)');
  const dec = new TextDecoder();
  const entries = new Map<string, { flags: number; method: number;
    csize: number; usize: number; local: number }>();
  let p = cdOffset;
  for(let i=0;i<count;i++){
    if(p+46>bytes.length || dv.getUint32(p,true)!==0x02014b50)
      throw new Error('Malformed .odb zip (bad central directory entry)');
    const flags = dv.getUint16(p+8,true), method = dv.getUint16(p+10,true);
    const csize = dv.getUint32(p+20,true), usize = dv.getUint32(p+24,true);
    const nlen = dv.getUint16(p+28,true), elen = dv.getUint16(p+30,true),
          clen = dv.getUint16(p+32,true), local = dv.getUint32(p+42,true);
    if(p+46+nlen+elen+clen>bytes.length)
      throw new Error('Malformed .odb zip (entry name out of bounds)');
    const fname = dec.decode(bytes.subarray(p+46,p+46+nlen));
    if(!entries.has(fname))
      entries.set(fname,{flags,method,csize,usize,local});
    p += 46+nlen+elen+clen;
  }
  async function readEntry(fname: string): Promise<string | null> {
    const e = entries.get(fname);
    if(!e) return null;
    if(e.flags & 1) throw new Error('.odb entry '+fname+' is encrypted');
    if(e.usize>ODB_LIMITS.script)
      throw new Error('.odb entry '+fname+' is too large ('+e.usize+' bytes)');
    if(e.local+30>bytes.length || dv.getUint32(e.local,true)!==0x04034b50)
      throw new Error('Malformed .odb zip (bad local header for '+fname+')');
    const nlen = dv.getUint16(e.local+26,true), elen = dv.getUint16(e.local+28,true);
    const start = e.local+30+nlen+elen;
    if(start+e.csize>bytes.length)
      throw new Error('Malformed .odb zip (entry '+fname+' runs past end of file)');
    const data = bytes.subarray(start,start+e.csize);
    let out: string;
    if(e.method===0) out = dec.decode(data);
    else if(e.method===8 && typeof DecompressionStream!=='undefined'){
      out = dec.decode(await inflateCappedODBEntry(data, Math.min(e.usize, ODB_LIMITS.script)));
    } else throw new Error('Cannot inflate .odb entry '+fname+' (method '+e.method+')');
    if(out.length>ODB_LIMITS.script)
      throw new Error('.odb entry '+fname+' decompresses too large');
    return out;
  }
  const mimetype = await readEntry('mimetype');
  if(mimetype!==null && mimetype.trim()!==ODB_MIMETYPE)
    throw new Error('Not an OpenDocument Base file (mimetype "'+mimetype.trim().slice(0,60)+'")');
  if(!entries.has('database/script')){
    if(entries.has('database/firebird.fdb'))
      throw new Error('This is a Firebird .odb; LenaBase reads HSQLDB .odb only');
    throw new Error('Not an HSQLDB .odb (no database/script; Firebird .odb not readable here)');
  }
  const script = await readEntry('database/script');
  const contentXml = await readEntry('content.xml');
  const dataEntry = entries.get('database/data');
  return parseODBScript(script, contentXml||'', name,
    {dataBytes: dataEntry ? dataEntry.usize : 0});
}

/*CORE-END*/
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {JBASE_TYPES, coerceValue, emptyDB, sampleDB, findTable, addTable, renameTable, deleteTable,
    addColumn, renameColumn, deleteColumn, retypeColumn, setColumnFlags, validateRow, validateTable,
    addRow, updateRow, deleteRow, compareValues, filterRows, serializeDB, deserializeDB,
    parseCSV, rowsToCSV, tableToCSV, inferType, csvToTable, csvAppend, tableToJSON, executeDDL,
    tokenizeSQL, parseSQL, runQuery, executeStatement, SqlError, clone, buildODB, parseODBScript, parseODBBytes, ODB_MIMETYPE};
}
