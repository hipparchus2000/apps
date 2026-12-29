#!/usr/bin/env node
// LenaBase .odb gate check (23 Dec 2026): OpenDocument Base export /
// import round-trips, boundary + seeded-random + malformed cases,
// LibreOffice/HSQLDB 1.8 script-shape assertions, headless.
// Run: node mobile-apps/scripts/check-base-odb.mjs [outdir]
// With outdir, also writes sample.odb / edge.odb / empty.odb there so
// LibreOffice (desktop, with Java + Base) or HSQLDB 1.8 can be pointed
// at them:
//   soffice --headless --convert-to pdf sample.odb
//   unzip -p edge.odb database/script > /tmp/t.script  (etc.)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
let failures = 0, checks = 0;
const check = (name, ok, detail = "") => {
  checks++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
};
const throws = (name, fn, pattern) => {
  try { fn(); check(name, false, "did not throw"); }
  catch (e) { check(name, !pattern || pattern.test(e.message), e.message.slice(0, 110)); }
};
const throwsAsync = async (name, fn, pattern) => {
  try { await fn(); check(name, false, "did not throw"); }
  catch (e) { check(name, !pattern || pattern.test(e.message), e.message.slice(0, 110)); }
};

function loadBase() {
  const html = readFileSync(join(root, "office/base.html"), "utf8");
  const core = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(m => m[1]).find(s => s.includes("CORE-BEGIN"));
  const ctx = vm.createContext({
    console, TextEncoder, TextDecoder, Blob, Response,
    DecompressionStream, TransformStream, module: { exports: {} },
  });
  vm.runInContext(core, ctx);
  return ctx.module.exports;
}
const B = loadBase();
check("base: buildODB/parseODBBytes/parseODBScript exposed",
  typeof B.buildODB === "function" && typeof B.parseODBBytes === "function" &&
  typeof B.parseODBScript === "function" && B.ODB_MIMETYPE ===
  "application/vnd.oasis.opendocument.base");

// GUID header + identical copies (native .odb is the default save)
{
  const office = readFileSync(join(root, "office/base.html"), "utf8");
  const copy = readFileSync(join(root, "apps/base.html"), "utf8");
  check("base: office/apps copies identical", office === copy);
  check("base: GUID header present in both copies",
    /^<!-- LENAOS-LINK: [0-9a-f-]{36} component=base /.test(office) &&
    office.split("\n")[0] === copy.split("\n")[0], office.split("\n")[0]);
  check("base: save defaults to .odb, open accepts .odb",
    office.includes("'.odb', buildODB(db)") && office.includes("/\\.odb$/i"));
}

// Minimal zip reader for structural assertions (independent of app code)
function zipEntries(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const dec = new TextDecoder(); const out = [];
  let p = 0;
  while (p + 30 <= bytes.length && dv.getUint32(p, true) === 0x04034b50) {
    const method = dv.getUint16(p + 8, true), csize = dv.getUint32(p + 18, true);
    const nlen = dv.getUint16(p + 26, true), elen = dv.getUint16(p + 28, true);
    const name = dec.decode(bytes.subarray(p + 30, p + 30 + nlen));
    const data = bytes.subarray(p + 30 + nlen + elen, p + 30 + nlen + elen + csize);
    out.push({ name, method, data, text: () => dec.decode(data) });
    p += 30 + nlen + elen + csize;
  }
  return out;
}
const entry = (bytes, name) => zipEntries(bytes).find(e => e.name === name);

// ---- sample round-trip + package structure ----
const sample = B.sampleDB();
sample.queries = [{ name: "Cheap books",
  sql: "SELECT \"title\", \"price\" FROM \"Books\" WHERE \"price\" < 20 ORDER BY \"price\"" }];
const odb = B.buildODB(sample);
{
  const entries = zipEntries(odb);
  check("odb: mimetype first, stored, exact",
    entries[0].name === "mimetype" && entries[0].method === 0 &&
    entries[0].text() === B.ODB_MIMETYPE);
  check("odb: LO package entries present",
    ["content.xml", "settings.xml", "META-INF/manifest.xml",
     "database/properties", "database/script", "database/data"]
      .every(n => entries.some(e => e.name === n)),
    entries.map(e => e.name).join(","));
  const manifest = entry(odb, "META-INF/manifest.xml").text();
  check("odb: manifest LO media-types (database/* empty, xml text/xml)",
    manifest.includes('manifest:full-path="/" manifest:media-type="' + B.ODB_MIMETYPE + '"') &&
    manifest.includes('manifest:full-path="database/script" manifest:media-type=""') &&
    manifest.includes('manifest:full-path="content.xml" manifest:media-type="text/xml"'));
  const content = entry(odb, "content.xml").text();
  check("odb: content.xml LO data-source form",
    content.includes('xlink:href="sdbc:embedded:hsqldb"') &&
    content.includes("<db:driver-settings ") &&
    content.includes('db:parameter-name-substitution="false"') &&
    content.includes('db:is-table-name-length-limited="false"') &&
    content.includes('db:append-table-alias-name="false"') &&
    content.includes('db:max-row-count="100"') &&
    content.includes("<db:table-filter-pattern>%</db:table-filter-pattern>") &&
    content.includes('<db:query db:name="Cheap books"') &&
    content.includes('<db:table-representation db:name="Authors"/>'));
  const props = entry(odb, "database/properties").text();
  check("odb: properties HSQLDB 1.8 clean set",
    props.startsWith("#HSQL Database Engine 1.8.0.10") &&
    props.includes("version=1.8.0") && props.includes("modified=no") &&
    props.includes("hsqldb.nio_data_file=false") &&
    props.includes("hsqldb.script_format=0"));
  const script = entry(odb, "database/script").text();
  check("odb: script identity PK + RESTART + canonical DOUBLE",
    script.includes('"id" INTEGER GENERATED BY DEFAULT AS IDENTITY(START WITH 0) NOT NULL PRIMARY KEY') &&
    script.includes('ALTER TABLE "Authors" ALTER COLUMN "id" RESTART WITH 6') &&
    script.includes("25.0E0") && script.includes("18.5E0") && script.includes("SET WRITE_DELAY 60") &&
    /^[\x00-\x7F]*$/.test(script), "script is pure ASCII");
}
const back = await B.parseODBBytes(odb, "sample");
check("odb: sample tables/rows round-trip",
  back.tables.length === 2 &&
  back.tables[0].rows.length === 5 && back.tables[1].rows.length === 6 &&
  back.tables[0].rows[0].name === "Ada Lovelace" &&
  back.tables[0].rows[0].born === "1815-12-10" &&
  back.tables[1].rows[0].price === 25 && back.tables[1].rows[0].inPrint === true &&
  back.tables[1].rows[5].authorId === null && back.tables[1].rows[5].price === null);
check("odb: sample PK/required/types round-trip",
  back.tables[0].columns[0].pk === true && back.tables[0].columns[0].type === "integer" &&
  back.tables[0].columns[2].type === "date" &&
  back.tables[1].columns[5].type === "boolean");
check("odb: saved query round-trips",
  back.queries.length === 1 && back.queries[0].name === "Cheap books" &&
  back.queries[0].sql === sample.queries[0].sql);
check("odb: no warnings on own file", !back.warnings);

// ---- empty database / empty table ----
{
  const emptyOdb = B.buildODB(B.emptyDB("Empty"));
  const emptyBack = await B.parseODBBytes(emptyOdb, "empty");
  check("odb: empty database exports and re-imports",
    emptyBack.tables.length === 0 && emptyBack.queries.length === 0);
  check("odb: empty content.xml is data-source only (LO form)",
    !entry(emptyOdb, "content.xml").text().includes("table-representations"));
  const db = B.emptyDB("x");
  db.tables.push({ name: "Nothing", columns: [
    { name: "id", type: "integer", pk: true, required: true }], rows: [] });
  const b2 = await B.parseODBBytes(B.buildODB(db), "x");
  check("odb: empty table round-trips, identity restart 1",
    b2.tables[0].rows.length === 0 &&
    entry(B.buildODB(db), "database/script").text().includes("RESTART WITH 1"));
}

// ---- edge values: unicode, quoting, controls, boundaries ----
const edge = { format: "jbase", version: 1, name: "Edge", queries: [
  { name: "Q & <\"'> é", sql: "SELECT * FROM \"Té\" WHERE \"s\" = 'a\nb'\t-- é" }],
  tables: [
  { name: "Té \"quoted\", table", columns: [
      { name: "id", type: "integer", pk: true, required: true },
      { name: "s", type: "text", pk: false, required: false },
      { name: "n", type: "integer", pk: false, required: false },
      { name: "r", type: "real", pk: false, required: false },
      { name: "b", type: "boolean", pk: false, required: false },
      { name: "d", type: "date", pk: false, required: false }],
    rows: [
      { id: -2147483648, s: "héllo — “snowman” ☃ 😀", n: 2147483647,
        r: -0, b: true, d: "0001-01-01" },
      { id: 2147483647, s: "line1\nline2\ttab\r\nO'Brien \"q\" \\ back\\u00e9 literal",
        n: -2147483648, r: 1.7976931348623157e308, b: false, d: "9999-12-31" },
      { id: 3000000000, s: "", n: 9007199254740991, r: 4.9e-324, b: null, d: null },
      { id: 7, s: "ctl\u0001\u0002\u001f\u007f end", n: null, r: 1e21, b: true, d: "2024-02-29" },
    ] },
  { name: "Composite", columns: [
      { name: "a", type: "text", pk: true, required: true },
      { name: "b", type: "integer", pk: true, required: true },
      { name: "v", type: "real", pk: false, required: true }],
    rows: [{ a: "x,y", b: 1, v: 0.1 }, { a: "x", b: 2, v: -123456789.123456789 }] },
]};
const edgeOdb = B.buildODB(edge);
const edgeScript = entry(edgeOdb, "database/script").text();
check("odb: edge script pure ASCII with \\u escapes (HSQLDB 1.8 form)",
  /^[\x00-\x7F]*$/.test(edgeScript) && edgeScript.includes("\\u00e9") &&
  edgeScript.includes("\\u000a") && edgeScript.includes("\\u005c") &&
  !edgeScript.includes("héllo"));
check("odb: BIGINT when integer exceeds int32, identity restart past max",
  edgeScript.includes('"id" BIGINT GENERATED BY DEFAULT AS IDENTITY') &&
  edgeScript.includes("RESTART WITH 3000000001") &&
  edgeScript.includes("PRIMARY KEY(\"a\",\"b\")"));
const edgeBack = await B.parseODBBytes(edgeOdb, "edge");
{
  const t = edgeBack.tables[0];
  check("odb: edge identifiers round-trip",
    t.name === edge.tables[0].name && edgeBack.tables[1].name === "Composite" &&
    edgeBack.tables[1].columns[0].pk && edgeBack.tables[1].columns[1].pk);
  check("odb: unicode/quotes/newline/backslash text round-trips exactly",
    t.rows[0].s === edge.tables[0].rows[0].s &&
    t.rows[1].s === edge.tables[0].rows[1].s &&
    t.rows[2].s === "" && t.rows[3].s === edge.tables[0].rows[3].s,
    JSON.stringify(t.rows[1].s));
  check("odb: numeric/date/boolean/null boundaries round-trip",
    t.rows[0].id === -2147483648 && t.rows[0].n === 2147483647 &&
    Object.is(t.rows[0].r, -0) && t.rows[0].d === "0001-01-01" &&
    t.rows[1].r === 1.7976931348623157e308 && t.rows[1].d === "9999-12-31" &&
    t.rows[2].id === 3000000000 && t.rows[2].n === 9007199254740991 &&
    t.rows[2].r === 4.9e-324 && t.rows[2].b === null && t.rows[2].d === null &&
    t.rows[3].r === 1e21 && edgeBack.tables[1].rows[1].v === -123456789.123456789);
  check("odb: query name/sql with XML specials + newline round-trips",
    edgeBack.queries.length === 1 &&
    edgeBack.queries[0].name === edge.queries[0].name &&
    edgeBack.queries[0].sql === edge.queries[0].sql);
}

// ---- seeded random round-trip ----
{
  let seed = 20261223;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const chars = "abcXYZ 09'\"\\,()é☃\n\t";
  const rows = [];
  for (let i = 0; i < 300; i++) {
    let s = "";
    const len = Math.floor(rnd() * 40);
    for (let j = 0; j < len; j++) s += chars[Math.floor(rnd() * chars.length)];
    rows.push({ id: i - 150, s: rnd() < 0.1 ? null : s,
      n: Math.floor(rnd() * 4294967296) - 2147483648,
      r: (rnd() - 0.5) * 10 ** Math.floor(rnd() * 30 - 15),
      b: rnd() < 0.5, d: `19${10 + Math.floor(rnd() * 89)}-0${1 + Math.floor(rnd() * 9)}-1${Math.floor(rnd() * 9)}` });
  }
  const db = { format: "jbase", version: 1, name: "rnd", queries: [], tables: [
    { name: "R", columns: [
      { name: "id", type: "integer", pk: true, required: true },
      { name: "s", type: "text", pk: false, required: false },
      { name: "n", type: "integer", pk: false, required: false },
      { name: "r", type: "real", pk: false, required: false },
      { name: "b", type: "boolean", pk: false, required: false },
      { name: "d", type: "date", pk: false, required: false }], rows }] };
  const rb = await B.parseODBBytes(B.buildODB(db), "rnd");
  const ok = rb.tables[0].rows.length === rows.length && rows.every((r, i) => {
    const o = rb.tables[0].rows[i];
    return o.id === r.id && o.s === r.s && o.n === r.n && o.r === r.r &&
           o.b === r.b && o.d === r.d;
  });
  check("odb: seeded random 300-row round-trip exact", ok);
}

// ---- LibreOffice-written script shape parses ----
{
  // Shape from the LibreOffice Base Guide: CACHED tables, identity
  // START WITH 0, FK constraints, SET TABLE INDEX, RESTART lines,
  // VARCHAR/DECIMAL/TINYINT, \u escapes, canonical DOUBLE literals.
  const loScript = [
    'SET DATABASE COLLATION "English"',
    "CREATE SCHEMA PUBLIC AUTHORIZATION DBA",
    'CREATE CACHED TABLE "Stock"("ID" INTEGER GENERATED BY DEFAULT AS IDENTITY(START WITH 0) NOT NULL PRIMARY KEY,"Name" VARCHAR(50),"Price" DECIMAL(8,2),"MWSt" TINYINT,"Note" LONGVARCHAR,"Stamp" TIMESTAMP,"Flag" BOOLEAN)',
    'CREATE CACHED TABLE "Sales"("ID" INTEGER GENERATED BY DEFAULT AS IDENTITY(START WITH 0) NOT NULL PRIMARY KEY,"Stock_ID" INTEGER,CONSTRAINT SYS_FK_59 FOREIGN KEY("Stock_ID") REFERENCES "Stock"("ID"))',
    'ALTER TABLE "Sales" ADD CONSTRAINT SYS_FK_76 FOREIGN KEY("Stock_ID") REFERENCES "Stock"("ID")',
    "SET TABLE \"Stock\" INDEX '608 20'",
    'ALTER TABLE "Stock" ALTER COLUMN "ID" RESTART WITH 3',
    'CREATE USER SA PASSWORD ""',
    "GRANT DBA TO SA",
    "SET WRITE_DELAY 60",
    "SET SCHEMA PUBLIC",
    "INSERT INTO \"Stock\" VALUES(1,'caf\\u00e9',12.34,7,'a\\u000ab','2026-02-28 13:14:15.123000000',TRUE)",
    "INSERT INTO \"Stock\" VALUES(2,'plain',25.0E0,NULL,NULL,NULL,FALSE)",
    'INSERT INTO "Sales" ("Stock_ID","ID") VALUES(1,9)',
    'CREATE VIEW "StockView" AS SELECT "ID" FROM "Stock"',
    "",
  ].join("\n");
  const loContent = '<office:database><db:queries>' +
    '<db:query db:command="SELECT &quot;ID&quot; FROM &quot;Stock&quot; WHERE &quot;Price&quot; &gt; 10&#10;ORDER BY 1" db:name="Dear &amp; Co"/>' +
    "</db:queries></office:database>";
  const lo = B.parseODBScript(loScript, loContent, "lo");
  check("odb: LO-shaped script tables/types/PK parse",
    lo.tables.length === 2 && lo.tables[0].columns[0].pk &&
    lo.tables[0].columns[1].type === "text" &&
    lo.tables[0].columns[2].type === "real" &&
    lo.tables[0].columns[3].type === "integer" &&
    lo.tables[0].columns[5].type === "text" &&
    lo.tables[0].columns[6].type === "boolean");
  check("odb: LO-shaped rows parse (\\u, DECIMAL, DOUBLE literal, column list)",
    lo.tables[0].rows.length === 2 && lo.tables[0].rows[0].Name === "café" &&
    lo.tables[0].rows[0].Price === 12.34 && lo.tables[0].rows[0].Note === "a\nb" &&
    lo.tables[0].rows[1].Price === 25 && lo.tables[1].rows[0].ID === 9 &&
    lo.tables[1].rows[0].Stock_ID === 1);
  check("odb: LO query attr order/entities + view-as-query parse",
    lo.queries.some(q => q.name === "Dear & Co" &&
      q.sql === 'SELECT "ID" FROM "Stock" WHERE "Price" > 10\nORDER BY 1') &&
    lo.queries.some(q => q.name === "StockView"));
  check("odb: no cached warning when script carries the rows", !lo.warnings);
  const cached = B.parseODBScript(loScript.replace(/INSERT[^\n]*\n/g, ""), "", "lo",
    { dataBytes: 4096 });
  check("odb: CACHED rows in binary database/data warned, not silent",
    cached.tables.length === 2 && cached.tables[0].rows.length === 0 &&
    !!cached.warnings && /CACHED/.test(cached.warnings.join(" ")),
    cached.warnings && cached.warnings[0].slice(0, 90));
  const loEmpty = B.parseODBScript(
    'SET DATABASE COLLATION "English"\nCREATE SCHEMA PUBLIC AUTHORIZATION DBA\n' +
    'CREATE USER SA PASSWORD ""\nGRANT DBA TO SA\nSET WRITE_DELAY 60\n', "", "empty");
  check("odb: LO empty-database script opens as empty", loEmpty.tables.length === 0);
}

// ---- malformed / bounds: export refuses, import refuses ----
{
  const base = () => JSON.parse(JSON.stringify(sample));
  let db = base(); db.tables[0].rows.push({ ...db.tables[0].rows[0] });
  throws("odb: duplicate PK export refused", () => B.buildODB(db), /duplicate primary key/i);
  db = base(); db.tables[0].rows[0].name = null;
  throws("odb: required null export refused", () => B.buildODB(db), /must not be empty/);
  db = base(); db.tables[1].rows[0].price = NaN;
  throws("odb: NaN export refused", () => B.buildODB(db), /not a valid real/);
  db = base(); db.tables[1].rows[0].price = Infinity;
  throws("odb: Infinity export refused", () => B.buildODB(db), /not a valid real/);
  db = base(); db.tables[0].rows[0].born = "0000-01-01";
  throws("odb: year-zero date export refused (HSQLDB would shift it)",
    () => B.buildODB(db), /not a valid date/);
  db = base(); db.tables[0].rows[0].born = "2023-02-29";
  throws("odb: impossible date export refused", () => B.buildODB(db), /not a valid date/);
  db = base(); db.tables[0].name = "Bad\u0001Name";
  throws("odb: control char in table name refused", () => B.buildODB(db), /control character/);
  db = base(); db.tables[0].columns = [];
  throws("odb: zero-column table refused", () => B.buildODB(db), /no columns/);
  db = base(); db.tables.push(db.tables[0]);
  throws("odb: duplicate table refused", () => B.buildODB(db), /Duplicate table/);
  db = base(); db.tables[0].columns.push(db.tables[0].columns[0]);
  throws("odb: duplicate column refused", () => B.buildODB(db), /Duplicate column/);
  db = base(); db.tables[0].rows[0].id = 1.5;
  throws("odb: non-integer in integer column refused", () => B.buildODB(db),
    /not a valid integer/);
  db = base(); db.tables[0].rows[0].id = 2 ** 60;
  throws("odb: unsafe integer refused", () => B.buildODB(db), /not a valid integer/);

  await throwsAsync("odb: non-zip import refused",
    () => B.parseODBBytes(new Uint8Array([1, 2, 3, 4]), "x"), /too small|zip/);
  await throwsAsync("odb: truncated zip import refused",
    () => B.parseODBBytes(odb.subarray(0, odb.length - 40), "x"), /zip/);
  const noScript = B.buildODB(B.emptyDB("e")).slice();
  await throwsAsync("odb: script with no HSQLDB markers refused",
    async () => B.parseODBScript("hello\nworld\n", "", "x"), /No tables/);
  throws("odb: INSERT value-count mismatch refused", () =>
    B.parseODBScript(
      'CREATE SCHEMA PUBLIC AUTHORIZATION DBA\n' +
      'CREATE MEMORY TABLE "T"("A" INTEGER,"B" INTEGER)\n' +
      'INSERT INTO "T" VALUES(1)\n', "", "x"), /values for/);
  check("odb: zip fixture sanity", noScript.length > 100);
}

// ---- optional outdir for LibreOffice / HSQLDB external checks ----
const outdir = process.argv[2];
if (outdir) {
  mkdirSync(outdir, { recursive: true });
  writeFileSync(join(outdir, "sample.odb"), odb);
  writeFileSync(join(outdir, "edge.odb"), edgeOdb);
  writeFileSync(join(outdir, "empty.odb"), B.buildODB(B.emptyDB("Empty")));
  console.log("wrote sample.odb edge.odb empty.odb to " + outdir);
}

console.log(`\n${checks - failures}/${checks} checks passed`);
process.exit(failures ? 1 : 0);
