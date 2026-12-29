
'use strict';
/* ============================================================
   Spreadsheet — single file, no dependencies.
   Multiple sheets (tabs: add/rename/delete/reorder/duplicate),
   cross-sheet refs Sheet2!A1 and 'My Sheet'!A1, dates as serial
   numbers with date formats. Formulas are evaluated by a safe
   recursive-descent parser (no eval): numbers, strings, booleans,
   cell refs ($ absolute supported, case-insensitive), ranges,
   SUM/AVG/AVERAGE/MIN/MAX/COUNT/COUNTA, COUNTIF/SUMIF/AVERAGEIF,
   IF/IFERROR/IFS/SWITCH, AND/OR/NOT, ROUND, ABS, SQRT, POWER, MOD,
   INT, CEILING, FLOOR, PRODUCT, MEDIAN, STDEV, STDEVP,
   VLOOKUP/HLOOKUP/INDEX/MATCH, TODAY/NOW/DATE/YEAR/MONTH/DAY/
   WEEKDAY/HOUR/MINUTE/SECOND, LEFT/RIGHT/MID/LEN/UPPER/LOWER/
   TRIM/CONCAT/TEXT/VALUE, ISBLANK/ISNUMBER/ISTEXT/ISERROR;
   operators + - * / ^ % (percent postfix or modulo), comparisons
   = <> != < <= > >=, & concat.
   Errors: #DIV/0! #VALUE! #REF! #NAME? #CIRC! #N/A
   ============================================================ */

/* ---- model types (strict-typing pass, Jeff 29 Dec 2026) ----
   Cell display/value: formulas evaluate to number|string|boolean,
   blank is '' in display and null as a typed value. Format values
   are CSS-ish strings throughout (fontSize '14px', colours #hex);
   the index signature covers format[property] toolbar access. */
type CellValue = string | number | boolean | null;
interface CellFormat {
    fontFamily?: string; fontSize?: string; fontWeight?: string;
    fontStyle?: string; textDecoration?: string; color?: string;
    backgroundColor?: string; textAlign?: string; whiteSpace?: string;
    numberFormat?: string;
    [key: string]: string | undefined;
}
interface SheetCell { value: string; display: string | number | boolean; format: CellFormat; }
interface ChartData { labels: string[]; values: number[]; }
interface SheetChart {
    id: number; type: string; range: string | null;
    categoriesRange?: string | null; title: string; data?: ChartData;
}
interface Bounds { startRow: number; endRow: number; startCol: number; endCol: number; }
type CondStyle = { backgroundColor?: string; color?: string; fontWeight?: string };
interface CondRule {
    range: Bounds; op: string; value?: string | number; value2?: string | number;
    minColor?: string; midColor?: string; maxColor?: string; barColor?: string;
    style?: CondStyle;
}
interface FilterCriterion { op: string; value: string | number; range?: Bounds; }
interface SheetFilter { range: Bounds; criteria: Record<string, FilterCriterion>; }
interface SheetPivot {
    source: string; rowField: string; colField: string; valueField: string;
    agg: string; outputSheet: string;
}
interface SheetExtras {
    merges: Bounds[]; freeze: { rows: number; cols: number };
    condFormats: CondRule[]; filter: SheetFilter | null; pivots: SheetPivot[];
}
interface Sheet extends SheetExtras {
    name: string; cells: Record<string, SheetCell>; charts: SheetChart[];
    colWidths: number[]; selection: { row: number; col: number };
}
interface CellPos { row: number; col: number; }
interface ClipboardData {
    data: { value: string; format: CellFormat }[][];
    origin: CellPos; sheetIndex: number; rows: number; cols: number;
    cut: boolean; isRange: boolean;
}
type SheetTd = HTMLTableCellElement & { _displayDiv?: HTMLElement };
/* Formula AST / tokens: one bag interface each; k/t discriminates,
   property names and types are still checked at every use. A
   non-null assertion on an AST/token field is only used where the
   k/t check just above proves that field was set by the parser
   (e.g. k === 'range' implies r1/r2/c1/c2); likewise a regex match
   asserted non-null is one the preceding character test guarantees. */
interface FormulaToken {
    t: string; v?: string | number; row?: number; col?: number;
    valid?: boolean; sheet?: string | null; rowAbs?: boolean; colAbs?: boolean;
}
interface AstNode {
    k: string; v?: string | number | boolean; op?: string;
    l?: AstNode; r?: AstNode; x?: AstNode;
    row?: number; col?: number; valid?: boolean; sheet?: string | null;
    rowAbs?: boolean; colAbs?: boolean;
    r1?: number; r2?: number; c1?: number; c2?: number;
    r1Abs?: boolean; r2Abs?: boolean; c1Abs?: boolean; c2Abs?: boolean;
    name?: string; args?: AstNode[]; named?: string;
}
interface FlatItem { v: CellValue; fromRef: boolean; }
interface GridCell { v: CellValue; blank: boolean; error: string | null; }
interface RangeInfo extends Bounds { sheetIndex: number; sheetName: string | null; }
interface ZipEntry { name: string; data: string | Uint8Array; method?: number; compData?: Uint8Array; }
interface RefInfo {
    row: number; col: number; rowAbs: boolean; colAbs: boolean;
    kind: string; sheet: string | null;
}
interface ZipDirEntry {
    name?: string; flags: number; method: number; compSize: number;
    uncompSize: number; crc: number; localOffset: number;
}
interface OdsCellStyle {
    parent: string | null; dataStyle: string | null; format: CellFormat;
    maps: { condition: string | null; applyStyle: string | null }[];
}
interface OdfRange { sheet: string; r1: number; r2: number; c1: number; c2: number; }
interface XlsxSeries {
    labels: string[]; values: (number | null)[];
    valRef: string | null; catRef: string | null;
}
interface XlsxFontSpec {
    name: string; sz: number; b?: boolean; i?: boolean; u?: boolean;
    strike?: boolean; color?: string;
}
interface XlsxAlign { horizontal?: string; wrapText?: boolean; }
interface XlsxXf {
    fontId: number; fillId: number; numFmtId: number;
    align: XlsxAlign | null;
}
interface XlsxDxf { b?: boolean; color?: string; bg?: string; }
interface XlsxDrawingPart {
    name: string; xml: string; relsName: string; relsXml: string;
}
interface XlsxEl { attrs: string; inner: string; }
interface XlsxRel { target: string; type: string; }
interface XlsxStyles {
    formatForXf: (index: number) => CellFormat | null;
    dxfStyle: (index: number) => CondStyle;
}
interface XlsxFont {
    b: boolean; i: boolean; u: boolean; strike: boolean;
    sz?: number; name?: string | null; color?: string | null;
}
interface XlsxXfRecord {
    numFmtId: number; fontId: number; fillId: number; xfId: number;
    applyNumberFormat: boolean | null; applyFont: boolean | null;
    applyFill: boolean | null; applyAlignment: boolean | null;
    alignment: XlsxEl | null;
}
interface XlsxStats {
    truncated: boolean; condDropped: number; chartsDropped: number;
    dataValidations: number; printSetup: number; arrayFormulas: number;
    externalLinks: number; richText: number; borders: number;
    comments: number; hyperlinks: number; images: number;
}
interface XlsxChartRef extends Bounds { sheetName: string | null; }
interface OdsSheetOut {
    name: string; cells: Record<string, SerializedCell>; charts: SheetChart[];
    colWidths: number[]; merges: Bounds[]; condFormats: CondRule[];
    filter?: SheetFilter | null; freeze?: { rows: number; cols: number };
}

/* Serialised (.jsheet) and raw loaded-data shapes. Raw fields are
   unknown where validateSheetData/cleanSheetExtras check them at
   runtime; nothing is trusted from a file. */
interface SerializedCell { value: string; format: CellFormat; }
interface SerializedSheet extends SheetExtras {
    name: string; cells: Record<string, SerializedCell>;
    charts: SheetChart[]; colWidths: number[];
}
interface RawBounds {
    startRow?: unknown; endRow?: unknown; startCol?: unknown; endCol?: unknown;
    r1?: unknown; r2?: unknown; c1?: unknown; c2?: unknown;
}
interface RawCondRule {
    range?: RawBounds; op?: string; value?: string | number;
    value2?: string | number; minColor?: unknown; midColor?: unknown;
    maxColor?: unknown; barColor?: unknown;
    style?: { backgroundColor?: unknown; color?: unknown; fontWeight?: unknown };
}
interface RawSheetExtras {
    merges?: (RawBounds | null)[];
    freeze?: { rows?: unknown; cols?: unknown } | null;
    condFormats?: RawCondRule[];
    filter?: { range?: RawBounds;
               criteria?: Record<string, { op: string; value?: string | number }> } | null;
    pivots?: { source?: unknown; rowField?: unknown; colField?: unknown;
               valueField?: unknown; agg?: string; outputSheet?: unknown }[];
}
interface RawCellEntry { value?: unknown; format?: Record<string, unknown>; }
interface RawChart {
    type?: unknown; title?: unknown; range?: unknown;
    categoriesRange?: unknown;
    data?: { labels?: unknown[]; values?: unknown[] };
}
interface RawSheet extends RawSheetExtras {
    name?: unknown; cells?: Record<string, RawCellEntry>;
    charts?: RawChart[]; colWidths?: unknown[];
}
interface RawSheetData {
    format?: unknown; version?: unknown; fileName?: unknown;
    sheets?: RawSheet[]; cells?: Record<string, RawCellEntry>;
    charts?: RawChart[]; colWidths?: unknown[]; activeSheet?: unknown;
    namedRanges?: Record<string, unknown>;
}
interface ValidatedSheet extends SheetExtras {
    name: string; cells: Record<string, SerializedCell>;
    charts: SheetChart[]; colWidths: number[];
}
interface ValidatedData {
    sheets: ValidatedSheet[]; activeSheet: number; fileName: string | null;
    namedRanges: Record<string, string>;
    cells: Record<string, SerializedCell>; charts: SheetChart[];
    colWidths: number[];
}
interface LoadSheet extends RawSheetExtras {
    name?: string;
    cells: Record<string, { value: string; format?: CellFormat }>;
    charts?: SheetChart[]; colWidths?: number[];
}
interface LoadData {
    sheets?: LoadSheet[];
    cells?: Record<string, { value: string; format?: CellFormat }>;
    charts?: SheetChart[]; colWidths?: number[];
    namedRanges?: Record<string, string>; activeSheet?: number;
    fileName?: string | null;
}
interface CondMatchRule { op: string; value?: string | number; value2?: string | number; }
interface CondVisual { backgroundColor?: string; barFraction?: number; barColor?: string; }

const ROWS = 50;
const COLS = 26;
const DEFAULT_COL_WIDTH = 132;
const AUTOSAVE_KEY = 'sheet-autosave-v2';
const ERROR_CODES = ['#DIV/0!', '#VALUE!', '#REF!', '#NAME?', '#CIRC!', '#N/A'];
const FORMAT_PROPS = ['fontFamily','fontSize','fontWeight','fontStyle','textDecoration',
    'color','backgroundColor','textAlign','whiteSpace','numberFormat'];

/* Workbook: sheets[] each own their cells/charts/colWidths.
   cells/charts/colWidths always reference the ACTIVE sheet's objects
   (syncActiveSheet() writes them back before switching/serialising,
   because some code reassigns charts/colWidths wholesale). */
let sheets: Sheet[] = [makeSheet('Sheet1')];
let activeSheetIndex = 0;
let cells: Record<string, SheetCell> = sheets[0].cells;        // ref -> {value, display, format}
let charts: SheetChart[] = sheets[0].charts;      // [{id,type,range,title}] (+ legacy {data})
let colWidths: number[] = sheets[0].colWidths;
let evalSheetIndex: number | null = null;   // sheet context while evaluating a formula
let tabMenuIndex = -1;       // sheet index the tab context menu acts on
let dragTabIndex = -1;       // sheet index being dragged to reorder
let selectedCell: CellPos | null = null;     // active cell {row,col}
let selectionStart: CellPos | null = null;   // anchor {row,col}
let selectedRange: Bounds | null = null;    // normalised bounds or null for single cell
let clipboard: ClipboardData | null = null;        // internal clipboard (with origin for relative refs)
let lastCopiedTSV: string | null = null;
let isMouseDown = false;
let dirty = false;           // changes not yet autosaved
let autosaveTimer: ReturnType<typeof setTimeout> | null = null;
let currentFileName = 'spreadsheet.ods';
let undoStack: string[] = [];
let redoStack: string[] = [];
let chartSeq = 0;
let namedRanges: Record<string, string> = {};   // NAME (upper) -> 'Sheet1!A1:B2' workbook-level
let cellTdCache: (SheetTd | null)[][] | null = null;   // [row][col] -> td, built in init
let colElCache: (HTMLElement | null)[] | null = null;
let highlightedTds: HTMLElement[] = [];
let statusMsgTimer: ReturnType<typeof setTimeout> | null = null;
const TEST_MODE = typeof location !== 'undefined' && /[?&]test\b/.test(location.search || '');

function blankCell(): SheetCell { return { value: '', display: '', format: {} }; }
function blankGrid(): Record<string, SheetCell> {
    const grid: Record<string, SheetCell> = {};
    for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++) grid[getCellRef(r, c)] = blankCell();
    return grid;
}
function blankSheetExtras(): SheetExtras {
    return { merges: [], freeze: { rows: 0, cols: 0 },
             condFormats: [], filter: null, pivots: [] };
}
function makeSheet(name: string): Sheet {
    return Object.assign({ name, cells: blankGrid(), charts: [],
             colWidths: new Array(COLS).fill(DEFAULT_COL_WIDTH),
             selection: { row: 0, col: 0 } }, blankSheetExtras());
}
function curSheet(): Sheet { return sheets[activeSheetIndex]; }
function sheetExtras(sheet: Sheet): Sheet {
    // Sheets created before these features (or by other code paths)
    // get defaults lazily.
    if (!Array.isArray(sheet.merges)) Object.assign(sheet, blankSheetExtras());
    return sheet;
}
function resetCells() {
    cells = blankGrid();
    syncActiveSheet();
}
function syncActiveSheet() {
    const sheet = sheets[activeSheetIndex];
    if (!sheet) return;
    sheet.cells = cells;
    sheet.charts = charts;
    sheet.colWidths = colWidths;
}
function findSheetIndex(name: string | null | undefined) {
    if (name === null || name === undefined) return -1;
    const wanted = String(name).toLowerCase();
    return sheets.findIndex(sh => sh.name.toLowerCase() === wanted);
}
function contextSheetIndex() {
    return evalSheetIndex === null ? activeSheetIndex : evalSheetIndex;
}
/* Sheet name as it appears before '!' in a formula (quoted if needed). */
function qualifySheetName(name: string) {
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) &&
        !/^[A-Za-z]{1,3}\d+$/.test(name) && !/^(TRUE|FALSE)$/i.test(name))
        return name;
    return "'" + String(name).replace(/'/g, "''") + "'";
}
function sheetNameProblem(name: string | null | undefined, exceptIndex: number) {
    const trimmed = String(name === null || name === undefined ? '' : name).trim();
    if (!trimmed) return 'Sheet name must not be empty';
    if (trimmed.length > 50) return 'Sheet name is too long (max 50 characters)';
    if (/[\[\]:*?\/\\!]/.test(trimmed))
        return 'Sheet name must not contain [ ] : * ? / \\ or !';
    const clash = findSheetIndex(trimmed);
    if (clash !== -1 && clash !== exceptIndex)
        return 'A sheet named "' + trimmed + '" already exists';
    return null;
}
function uniqueSheetName(base: string) {
    if (findSheetIndex(base) === -1) return base;
    for (let n = 2; ; n++) {
        const candidate = base + ' ' + n;
        if (findSheetIndex(candidate) === -1) return candidate;
    }
}
function nextSheetName() {
    for (let n = 1; ; n++) {
        const candidate = 'Sheet' + n;
        if (findSheetIndex(candidate) === -1) return candidate;
    }
}
/* Rewrite qualified refs to oldName in a formula: to newName, or to
   #REF! when newName is null (sheet deleted). String literals and
   refs to other sheets are untouched. A range qualified at either
   end (Sheet2!A1:B2, Sheet2!A1:Sheet2!B2) is handled as a whole. */
function rewriteSheetQualifier(formula: string, oldName: string, newName: string | null): string {
    if (typeof formula !== 'string' || formula.charAt(0) !== '=') return formula;
    const wanted = String(oldName).toLowerCase();
    const qual = "(?:'((?:[^']|'')+)'|(\\$?[A-Za-z_][A-Za-z0-9_]*))!";
    const ref = "\\$?[A-Za-z]+\\$?\\d+";
    const re = new RegExp(qual + "(" + ref + ")(\\s*:\\s*(?:" + qual + ")?(" + ref + "))?", 'g');
    const parts = formula.slice(1).split(/("(?:[^"]|"")*")/);
    const body = parts.map((part, idx) => {
        if (idx % 2 === 1) return part; // string literal
        return part.replace(re, (m, q1, u1, ref1, rangePart, q2, u2, ref2) => {
            const name1 = q1 !== undefined ? q1.replace(/''/g, "'") : u1.replace(/^\$/, '');
            const name2 = q2 !== undefined ? q2.replace(/''/g, "'")
                        : u2 !== undefined ? u2.replace(/^\$/, '') : null;
            const hit1 = name1.toLowerCase() === wanted;
            const hit2 = name2 !== null && name2.toLowerCase() === wanted;
            if (!hit1 && !hit2) return m;
            if (newName === null) return '#REF!';
            let out = qualifySheetName(hit1 ? newName : name1) + '!' + ref1;
            if (rangePart !== undefined) {
                out += ':';
                if (name2 !== null)
                    out += qualifySheetName(hit2 ? newName : name2) + '!';
                out += ref2;
            }
            return out;
        });
    }).join('');
    return '=' + body;
}
/* Apply a sheet rename/delete to every formula and chart range in
   the workbook. Charts whose data sheet was deleted are removed. */
function rewriteWorkbookSheetRefs(oldName: string, newName: string | null) {
    for (const sheet of sheets) {
        for (const ref in sheet.cells) {
            const v = sheet.cells[ref].value;
            if (typeof v === 'string' && v.charAt(0) === '=')
                sheet.cells[ref].value = rewriteSheetQualifier(v, oldName, newName);
        }
        sheet.charts = sheet.charts.filter(chart => {
            if (!chart.range) return true;
            const rewritten = rewriteSheetQualifier('=' + chart.range, oldName, newName).slice(1);
            if (rewritten.indexOf('#REF!') !== -1) return false;
            chart.range = rewritten;
            if (chart.categoriesRange) {
                const cat = rewriteSheetQualifier('=' + chart.categoriesRange, oldName, newName).slice(1);
                chart.categoriesRange = cat.indexOf('#REF!') !== -1 ? null : cat;
            }
            return true;
        });
    }
    syncActiveSheet();
    charts = sheets[activeSheetIndex].charts;
}
function cloneSheetData(sheet: Sheet) {
    const grid = blankGrid();
    for (const ref in sheet.cells) {
        const cell = sheet.cells[ref];
        grid[ref] = { value: cell.value, display: cell.display,
                      format: Object.assign({}, cell.format) };
    }
    sheetExtras(sheet);
    return {
        cells: grid,
        charts: sheet.charts.map(c => Object.assign({}, c, { id: ++chartSeq,
            data: c.data ? JSON.parse(JSON.stringify(c.data)) : undefined })),
        colWidths: sheet.colWidths.slice(),
        merges: JSON.parse(JSON.stringify(sheet.merges)),
        freeze: Object.assign({}, sheet.freeze),
        condFormats: JSON.parse(JSON.stringify(sheet.condFormats)),
        filter: sheet.filter ? JSON.parse(JSON.stringify(sheet.filter)) : null,
        pivots: JSON.parse(JSON.stringify(sheet.pivots))
    };
}
/* Switch the visible sheet (no undo entry). */
function activateSheet(index: number) {
    syncActiveSheet();
    if (selectedCell && sheets[activeSheetIndex])
        sheets[activeSheetIndex].selection = { row: selectedCell.row, col: selectedCell.col };
    activeSheetIndex = Math.max(0, Math.min(sheets.length - 1, index));
    const sheet = sheets[activeSheetIndex];
    cells = sheet.cells;
    charts = sheet.charts;
    colWidths = sheet.colWidths;
    applyColWidths();
    renderAllCells();
    renderCharts();
    renderSheetTabs();
    recalculateAll();
    const sel = sheet.selection || { row: 0, col: 0 };
    selectCell(sel.row, sel.col, false);
}
function switchSheet(index: number) {
    if (index === activeSheetIndex) return;
    activateSheet(index);
}
function addSheet(name?: string) {
    const sheetName = name === undefined ? nextSheetName() : String(name).trim();
    const problem = sheetNameProblem(sheetName, -1);
    if (problem) throw new Error(problem);
    pushUndo();
    syncActiveSheet();
    sheets.push(makeSheet(sheetName));
    activateSheet(sheets.length - 1);
    markDirty();
    setStatus('Added sheet "' + sheetName + '"');
    return sheets.length - 1;
}
function renameSheet(index: number, newName: string | null | undefined) {
    const sheet = sheets[index];
    if (!sheet) throw new Error('No such sheet');
    const trimmed = String(newName === null || newName === undefined ? '' : newName).trim();
    const problem = sheetNameProblem(trimmed, index);
    if (problem) throw new Error(problem);
    if (trimmed === sheet.name) return index;
    pushUndo();
    const oldName = sheet.name;
    sheet.name = trimmed;
    rewriteWorkbookSheetRefs(oldName, trimmed);
    renderSheetTabs();
    recalculateAll();
    markDirty();
    setStatus('Renamed sheet "' + oldName + '" to "' + trimmed + '"');
    return index;
}
function duplicateSheet(index?: number) {
    const source = sheets[index === undefined ? activeSheetIndex : index];
    if (!source) throw new Error('No such sheet');
    pushUndo();
    syncActiveSheet();
    const copy = makeSheet(uniqueSheetName(source.name + ' copy'));
    const cloned = cloneSheetData(source);
    copy.cells = cloned.cells;
    copy.charts = cloned.charts;
    copy.colWidths = cloned.colWidths;
    copy.merges = cloned.merges; copy.freeze = cloned.freeze;
    copy.condFormats = cloned.condFormats; copy.filter = cloned.filter;
    copy.pivots = cloned.pivots;
    // Refs the copy makes to its own original sheet now point at itself.
    for (const ref in copy.cells) {
        const v = copy.cells[ref].value;
        if (typeof v === 'string' && v.charAt(0) === '=')
            copy.cells[ref].value = rewriteSheetQualifier(v, source.name, copy.name);
    }
    copy.charts.forEach(chart => {
        if (chart.range)
            chart.range = rewriteSheetQualifier('=' + chart.range, source.name, copy.name).slice(1);
        if (chart.categoriesRange)
            chart.categoriesRange = rewriteSheetQualifier('=' + chart.categoriesRange, source.name, copy.name).slice(1);
    });
    sheets.splice(sheets.indexOf(source) + 1, 0, copy);
    activateSheet(sheets.indexOf(copy));
    markDirty();
    setStatus('Duplicated sheet as "' + copy.name + '"');
    return sheets.indexOf(copy);
}
function deleteSheet(index?: number) {
    const at = index === undefined ? activeSheetIndex : index;
    if (!sheets[at]) throw new Error('No such sheet');
    if (sheets.length === 1) throw new Error('Cannot delete the only sheet');
    pushUndo();
    syncActiveSheet();
    const removed = sheets.splice(at, 1)[0];
    if (activeSheetIndex > at) activeSheetIndex--;
    else if (activeSheetIndex >= sheets.length) activeSheetIndex = sheets.length - 1;
    cells = sheets[activeSheetIndex].cells;
    charts = sheets[activeSheetIndex].charts;
    colWidths = sheets[activeSheetIndex].colWidths;
    rewriteWorkbookSheetRefs(removed.name, null);
    activateSheet(activeSheetIndex);
    markDirty();
    setStatus('Deleted sheet "' + removed.name + '" (Undo brings it back)');
    return true;
}
function moveSheet(from: number, to: number) {
    if (!sheets[from] || to < 0 || to >= sheets.length || from === to) return from;
    pushUndo();
    syncActiveSheet();
    const active = sheets[activeSheetIndex];
    const moved = sheets.splice(from, 1)[0];
    sheets.splice(to, 0, moved);
    activeSheetIndex = sheets.indexOf(active);
    cells = sheets[activeSheetIndex].cells;
    charts = sheets[activeSheetIndex].charts;
    colWidths = sheets[activeSheetIndex].colWidths;
    renderSheetTabs();
    markDirty();
    return to;
}
/* --- sheet tab bar UI --- */
function renderSheetTabs() {
    const bar = document.getElementById('sheetTabs');
    if (!bar) return;
    bar.innerHTML = '';
    sheets.forEach((sheet, i) => {
        const tab = document.createElement('button');
        tab.className = 'sheet-tab' + (i === activeSheetIndex ? ' active' : '');
        tab.textContent = sheet.name;
        tab.title = sheet.name + ' — click to switch, double-click to rename, right-click for more';
        tab.draggable = true;
        tab.dataset.sheetIndex = String(i);
        tab.addEventListener('click', () => switchSheet(i));
        tab.addEventListener('dblclick', () => promptRenameSheet(i));
        tab.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            tabMenuIndex = i;
            showSheetTabMenu(e.clientX, e.clientY);
        });
        tab.addEventListener('dragstart', (e) => {
            dragTabIndex = i;
            if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
        });
        tab.addEventListener('dragover', (e) => { e.preventDefault(); });
        tab.addEventListener('drop', (e) => {
            e.preventDefault();
            if (dragTabIndex !== -1 && dragTabIndex !== i) moveSheet(dragTabIndex, i);
            dragTabIndex = -1;
        });
        bar.appendChild(tab);
    });
    const add = document.createElement('button');
    add.className = 'sheet-tab-add';
    add.textContent = '+';
    add.title = 'Add sheet';
    add.addEventListener('click', () => { try { addSheet(); } catch (e) { alert((e as Error).message); } });
    bar.appendChild(add);
}
function promptRenameSheet(index: number) {
    const sheet = sheets[index];
    if (!sheet) return;
    const name = prompt('Rename sheet:', sheet.name);
    if (name === null) return;
    try { renameSheet(index, name); } catch (e) { alert((e as Error).message); }
}
function showSheetTabMenu(x: number, y: number) {
    const menu = document.getElementById('sheetTabMenu');
    if (!menu) return;
    menu.style.display = 'block';
    menu.style.visibility = 'hidden';
    const w = menu.offsetWidth, h = menu.offsetHeight;
    menu.style.left = Math.max(5, Math.min(x, window.innerWidth - w - 5)) + 'px';
    menu.style.top = Math.max(5, Math.min(y, window.innerHeight - h - 5)) + 'px';
    menu.style.visibility = 'visible';
}
function hideSheetTabMenu() {
    const menu = document.getElementById('sheetTabMenu');
    if (menu) menu.style.display = 'none';
}
function sheetTabAction(action: string) {
    hideSheetTabMenu();
    const i = tabMenuIndex;
    if (!sheets[i]) return;
    try {
        if (action === 'rename') promptRenameSheet(i);
        else if (action === 'duplicate') duplicateSheet(i);
        else if (action === 'moveLeft') moveSheet(i, i - 1);
        else if (action === 'moveRight') moveSheet(i, i + 1);
        else if (action === 'delete') {
            if (confirm('Delete sheet "' + sheets[i].name + '"? ' +
                        'Formulas referring to it become #REF! (Undo can bring it back).'))
                deleteSheet(i);
        }
    } catch (e) { alert((e as Error).message); }
}

function getCellRef(row: number, col: number) { return String.fromCharCode(65 + col) + (row + 1); }

/* Parse a ref like $b$12 (case-insensitive). Returns null if malformed
   or outside the grid. */
function parseCellRef(ref: unknown): CellPos | null {
    if (typeof ref !== 'string') return null;
    const m = ref.trim().match(/^\$?([A-Za-z]+)\$?(\d+)$/);
    if (!m) return null;
    let col = 0;
    for (const ch of m[1].toUpperCase()) col = col * 26 + (ch.charCodeAt(0) - 64);
    col -= 1;
    const row = parseInt(m[2], 10) - 1;
    if (row < 0 || row >= ROWS || col < 0 || col >= COLS) return null;
    return { row, col };
}
function isErrorValue(v: unknown): boolean { return typeof v === 'string' && ERROR_CODES.indexOf(v) !== -1; }

/* ---------- number display ---------- */
function trimNumber(n: unknown): string {
    if (typeof n !== 'number' || !isFinite(n)) return String(n);
    if (n === 0) return '0';
    // 12 significant digits kills 0.30000000000000004 -> 0.3
    const r = parseFloat(n.toPrecision(12));
    if (Math.abs(r) >= 1e15 || (Math.abs(r) < 1e-9 && r !== 0)) return r.toExponential(6).replace(/\.?0+e/, 'e');
    return String(r);
}
/* Dates are serial numbers: days since 1899-12-30 (the ODS/Excel
   epoch), fraction = time of day. A date number format (yyyy-mm-dd
   etc.) is what makes a serial display as a date. */
const DATE_EPOCH_MS = Date.UTC(1899, 11, 30);
function dateToSerial(year: number, month: number, day: number, hour?: number, minute?: number, second?: number) {
    return (Date.UTC(year, month - 1, day, hour || 0, minute || 0, second || 0) -
            DATE_EPOCH_MS) / 86400000;
}
function serialToParts(serial: number) {
    const d = new Date(DATE_EPOCH_MS + Math.round(serial * 86400000));
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1,
             day: d.getUTCDate(), hour: d.getUTCHours(),
             minute: d.getUTCMinutes(), second: d.getUTCSeconds(),
             weekday: d.getUTCDay() }; // 0 = Sunday
}
function isDateFormat(fmt: string | null | undefined) {
    return !!fmt && /(yyyy|yy|dd|hh)/.test(fmt);
}
function formatDateSerial(serial: number, fmt: string) {
    const p = serialToParts(serial);
    const pad = (v: number, n?: number) => String(v).padStart(n || 2, '0');
    let out = '', i = 0, seenHour = false;
    while (i < fmt.length) {
        const rest = fmt.slice(i);
        if (/^yyyy/i.test(rest)) { out += pad(p.year, 4); i += 4; }
        else if (/^yy/i.test(rest)) { out += pad(p.year % 100); i += 2; }
        else if (/^dd/i.test(rest)) { out += pad(p.day); i += 2; }
        else if (/^d/i.test(rest)) { out += p.day; i += 1; }
        else if (/^hh/i.test(rest)) { out += pad(p.hour); seenHour = true; i += 2; }
        else if (/^h/i.test(rest)) { out += p.hour; seenHour = true; i += 1; }
        else if (/^ss/i.test(rest)) { out += pad(p.second); i += 2; }
        else if (/^mm/i.test(rest)) {
            out += pad(seenHour ? p.minute : p.month); i += 2;
        } else if (/^m/i.test(rest)) {
            out += seenHour ? p.minute : p.month; i += 1;
        } else { out += fmt[i]; i++; }
    }
    return out;
}
/* Strict date literal -> serial, or null. ISO yyyy-mm-dd (optional
   time) and UK dd/mm/yyyy. Impossible dates (2026-02-30) are text. */
function parseDateLiteral(value: unknown): number | null {
    if (typeof value !== 'string') return null;
    const s = value.trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
    let year = 0, month = 0, day = 0, hour = 0, minute = 0, second = 0;
    if (m) {
        year = +m[1]; month = +m[2]; day = +m[3];
        hour = +(m[4] || 0); minute = +(m[5] || 0); second = +(m[6] || 0);
    } else if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) {
        day = +m[1]; month = +m[2]; year = +m[3];
    } else return null;
    if (month < 1 || month > 12 || day < 1 || day > 31 ||
        hour > 23 || minute > 59 || second > 59) return null;
    const serial = dateToSerial(year, month, day, hour, minute, second);
    const back = serialToParts(serial);
    if (back.year !== year || back.month !== month || back.day !== day) return null;
    return serial;
}
function formatNumber(n: number, fmt: string | null | undefined) {
    if (!fmt) return trimNumber(n);
    if (isDateFormat(fmt)) return formatDateSerial(n, fmt);
    const decimals = (fmt.split('.')[1] || '').replace(/[^0]/g, '').length;
    let v = n;
    let prefix = '', suffix = '';
    if (fmt.indexOf('%') !== -1) { v = n * 100; suffix = '%'; }
    if (fmt.indexOf('£') !== -1) prefix = '£';
    else if (fmt.indexOf('$') !== -1) prefix = '$';
    const neg = v < 0;
    let s = Math.abs(v).toFixed(decimals);
    if (fmt.indexOf(',') !== -1) {
        const parts = s.split('.');
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        s = parts.join('.');
    }
    return (neg ? '-' : '') + prefix + s + suffix;
}
function displayToString(display: CellValue | undefined, format: CellFormat | null | undefined) {
    if (display === '' || display === null || display === undefined) return '';
    if (typeof display === 'boolean') return display ? 'TRUE' : 'FALSE';
    if (typeof display === 'number') return formatNumber(display, format && format.numberFormat);
    return String(display);
}

/* ============================================================
   Formula parser (recursive descent -> AST) and evaluator
   ============================================================ */
class SheetError extends Error {
  code: string;
    constructor(code: string) { super(code); this.code = code; }
}
function tokenizeFormula(src: string): FormulaToken[] {
    const tokens: FormulaToken[] = [];
    let i = 0;
    while (i < src.length) {
        const ch = src[i];
        if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') { i++; continue; }
        if (ch === '"') {
            let s = ''; i++;
            while (i < src.length) {
                if (src[i] === '"') {
                    if (src[i + 1] === '"') { s += '"'; i += 2; }
                    else { i++; break; }
                } else { s += src[i]; i++; }
            }
            tokens.push({ t: 'str', v: s });
            continue;
        }
        if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] || ''))) {
            const m = src.slice(i).match(/^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/);
            tokens.push({ t: 'num', v: parseFloat(m![0]) });
            i += m![0].length;
            continue;
        }
        if (ch === '#') { // literal error token, e.g. from reference shifting
            const m = src.slice(i).match(/^#(DIV\/0!|VALUE!|REF!|NAME\?|CIRC!|N\/A)/i);
            if (m) { tokens.push({ t: 'err', v: '#' + m[1].toUpperCase() }); i += m[0].length; continue; }
            throw new SheetError('#NAME?');
        }
        if (ch === "'" || /[A-Za-z_$]/.test(ch)) {
            // Sheet-qualified ref: Sheet2!A1 or 'My Sheet'!$A$1
            const qualified = src.slice(i).match(
                /^(?:'((?:[^']|'')+)'|\$?([A-Za-z_][A-Za-z0-9_]*))!(\$?)([A-Za-z]+)(\$?)(\d+)/);
            if (qualified) {
                const sheet = qualified[1] !== undefined
                    ? qualified[1].replace(/''/g, "'") : qualified[2];
                let col = 0;
                for (const c of qualified[4].toUpperCase()) col = col * 26 + (c.charCodeAt(0) - 64);
                col -= 1;
                const row = parseInt(qualified[6], 10) - 1;
                const valid = row >= 0 && row < ROWS && col >= 0 && col < COLS;
                tokens.push({ t: 'ref', row, col, valid, sheet,
                    colAbs: qualified[3] === '$', rowAbs: qualified[5] === '$' });
                i += qualified[0].length;
                continue;
            }
            if (ch === "'") throw new SheetError('#NAME?');
            const m = src.slice(i).match(/^\$?[A-Za-z_][A-Za-z0-9_]*\$?\d*/);
            const word = m![0];
            i += word.length;
            const refMatch = word.match(/^(\$?)([A-Za-z]+)(\$?)(\d+)$/);
            if (refMatch && src[i] !== '(') {
                let col = 0;
                for (const c of refMatch[2].toUpperCase()) col = col * 26 + (c.charCodeAt(0) - 64);
                col -= 1;
                const row = parseInt(refMatch[4], 10) - 1;
                const valid = row >= 0 && row < ROWS && col >= 0 && col < COLS;
                tokens.push({ t: 'ref', row, col, valid, sheet: null,
                    colAbs: refMatch[1] === '$', rowAbs: refMatch[3] === '$' });
            } else {
                tokens.push({ t: 'ident', v: word.replace(/\$/g, '').toUpperCase() });
            }
            continue;
        }
        const two = src.substr(i, 2);
        if (two === '<=' || two === '>=' || two === '<>' || two === '!=') {
            tokens.push({ t: 'op', v: two }); i += 2; continue;
        }
        if ('+-*/^%&(),:=<>'.indexOf(ch) !== -1) {
            tokens.push({ t: 'op', v: ch }); i++; continue;
        }
        throw new SheetError('#NAME?');
    }
    tokens.push({ t: 'end' });
    return tokens;
}

function parseFormula(src: string): AstNode {
    const tokens = tokenizeFormula(src);
    let pos = 0;
    const peek = () => tokens[pos];
    const next = () => tokens[pos++];
    const isOp = (v: string) => peek().t === 'op' && peek().v === v;
    const expectOp = (v: string) => { if (!isOp(v)) throw new SheetError('#VALUE!'); pos++; };

    function parseComparison(): AstNode {
        let left = parseConcat();
        while (peek().t === 'op' && ['=', '<>', '!=', '<', '<=', '>', '>='].indexOf(peek().v as string) !== -1) {
            const op = next().v as string;
            left = { k: 'bin', op, l: left, r: parseConcat() };
        }
        return left;
    }
    function parseConcat(): AstNode {
        let left = parseAddSub();
        while (isOp('&')) { next(); left = { k: 'bin', op: '&', l: left, r: parseAddSub() }; }
        return left;
    }
    function parseAddSub() {
        let left = parseMulDiv();
        while (isOp('+') || isOp('-')) {
            const op = next().v as string;
            left = { k: 'bin', op, l: left, r: parseMulDiv() };
        }
        return left;
    }
    function startsPrimary(tok: FormulaToken | undefined) {
        return !!tok && (tok.t === 'num' || tok.t === 'str' || tok.t === 'ref' || tok.t === 'ident' ||
               (tok.t === 'op' && tok.v === '('));
    }
    function parseMulDiv(): AstNode {
        let left = parsePower();
        for (;;) {
            if (isOp('*') || isOp('/')) {
                const op = next().v as string;
                left = { k: 'bin', op, l: left, r: parsePower() };
            } else if (isOp('%') && startsPrimary(tokens[pos + 1])) {
                next(); // binary % = modulo (10%3); postfix handled in parsePostfix
                left = { k: 'bin', op: '%', l: left, r: parsePower() };
            } else break;
        }
        return left;
    }
    function parsePower(): AstNode {
        const base = parsePostfix();
        if (isOp('^')) { next(); return { k: 'bin', op: '^', l: base, r: parsePower() }; }
        return base;
    }
    function parsePostfix(): AstNode {
        let node = parseUnary();
        while (isOp('%') && !startsPrimary(tokens[pos + 1])) {
            next();
            node = { k: 'bin', op: '/', l: node, r: { k: 'num', v: 100 } };
        }
        return node;
    }
    function parseUnary(): AstNode {
        if (isOp('-')) { next(); return { k: 'un', op: '-', x: parseUnary() }; }
        if (isOp('+')) { next(); return parseUnary(); }
        return parsePrimary();
    }
    function parsePrimary(): AstNode {
        const tok = next();
        if (tok.t === 'num') return { k: 'num', v: tok.v };
        if (tok.t === 'str') return { k: 'str', v: tok.v };
        if (tok.t === 'err') return { k: 'err', v: tok.v };
        if (tok.t === 'ref') {
            if (isOp(':')) {
                next();
                const end = next();
                if (end.t !== 'ref') throw new SheetError('#REF!');
                const sheetMismatch = tok.sheet && end.sheet &&
                    tok.sheet.toLowerCase() !== end.sheet.toLowerCase();
                return { k: 'range',
                    r1: Math.min(tok.row!, end.row!), r2: Math.max(tok.row!, end.row!),
                    c1: Math.min(tok.col!, end.col!), c2: Math.max(tok.col!, end.col!),
                    r1Abs: tok.row! <= end.row! ? tok.rowAbs : end.rowAbs,
                    r2Abs: tok.row! <= end.row! ? end.rowAbs : tok.rowAbs,
                    c1Abs: tok.col! <= end.col! ? tok.colAbs : end.colAbs,
                    c2Abs: tok.col! <= end.col! ? end.colAbs : tok.colAbs,
                    sheet: tok.sheet || end.sheet || null,
                    // 3-D ranges (Sheet1!A1:Sheet2!B2) are not supported
                    valid: tok.valid && end.valid && !sheetMismatch };
            }
            return { k: 'ref', row: tok.row, col: tok.col, valid: tok.valid,
                     sheet: tok.sheet || null,
                     rowAbs: tok.rowAbs, colAbs: tok.colAbs };
        }
        if (tok.t === 'ident') {
            if (isOp('(')) {
                next();
                const args: AstNode[] = [];
                if (!isOp(')')) {
                    for (;;) {
                        args.push((isOp(',') || isOp(')'))
                            ? { k: 'blank' } : parseComparison());
                        if (isOp(',')) { next(); continue; }
                        break;
                    }
                }
                expectOp(')');
                return { k: 'call', name: tok.v as string, args };
            }
            if (tok.v === 'TRUE') return { k: 'bool', v: true };
            if (tok.v === 'FALSE') return { k: 'bool', v: false };
            if (namedRanges[tok.v as string]) {
                const b = parseRangeString(namedRanges[tok.v as string]);
                if (b) {
                    if (b.startRow === b.endRow && b.startCol === b.endCol)
                        return { k: 'ref', row: b.startRow, col: b.startCol,
                                 valid: true, sheet: b.sheetName,
                                 rowAbs: true, colAbs: true, named: tok.v as string };
                    return { k: 'range', r1: b.startRow, r2: b.endRow,
                             c1: b.startCol, c2: b.endCol,
                             r1Abs: true, r2Abs: true, c1Abs: true, c2Abs: true,
                             sheet: b.sheetName, valid: true, named: tok.v as string };
                }
            }
            return { k: 'name', v: tok.v };
        }
        if (tok.t === 'op' && tok.v === '(') {
            const node = parseComparison();
            expectOp(')');
            return node;
        }
        throw new SheetError('#VALUE!');
    }
    const ast = parseComparison();
    if (peek().t !== 'end') throw new SheetError('#VALUE!');
    return ast;
}

/* Collect dependency keys "sheetIndex:REF" (normalised, in-bounds)
   from an AST evaluated in the context of sheet contextIndex. */
function collectDeps(node: AstNode, out: Set<string>, contextIndex?: number): Set<string> {
    if (!node || typeof node !== 'object') return out;
    const sheetIndexOf = (nodeSheet: string | null | undefined) => nodeSheet
        ? findSheetIndex(nodeSheet)
        : (contextIndex === undefined ? contextSheetIndex() : contextIndex);
    if (node.k === 'ref' && node.valid) {
        const si = sheetIndexOf(node.sheet);
        if (si !== -1) out.add(si + ':' + getCellRef(node.row!, node.col!));
    } else if (node.k === 'range' && node.valid) {
        const si = sheetIndexOf(node.sheet);
        if (si !== -1)
            for (let r = node.r1!; r <= node.r2!; r++)
                for (let c = node.c1!; c <= node.c2!; c++)
                    out.add(si + ':' + getCellRef(r, c));
    }
    if (node.l) collectDeps(node.l, out, contextIndex);
    if (node.r) collectDeps(node.r, out, contextIndex);
    if (node.x) collectDeps(node.x, out, contextIndex);
    if (node.args) node.args.forEach(a => collectDeps(a, out, contextIndex));
    return out;
}
/* Resolve a ref/range node's sheet to an index; #REF! if it is gone. */
function resolveNodeSheet(node: AstNode) {
    if (!node.sheet) return contextSheetIndex();
    const si = findSheetIndex(node.sheet);
    if (si === -1) throw new SheetError('#REF!');
    return si;
}

/* Typed value of a cell: number | string | boolean | null (blank).
   Throws SheetError if the cell itself holds an error. */
function cellTypedValue(ref: string, sheetIndex?: number): CellValue {
    const sheet = sheets[sheetIndex === undefined ? contextSheetIndex() : sheetIndex];
    if (!sheet) throw new SheetError('#REF!');
    const cell = sheet.cells[ref];
    if (!cell || cell.value === '' || cell.value === null || cell.value === undefined) return null;
    if (typeof cell.value === 'string' && cell.value.charAt(0) === '=') {
        if (isErrorValue(cell.display)) throw new SheetError(cell.display as string);
        return (cell.display === '' || cell.display === undefined) ? null : cell.display;
    }
    const raw = String(cell.value).trim();
    if (raw === '') return null;
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw)) return parseFloat(raw);
    if (/^TRUE$/i.test(raw)) return true;
    if (/^FALSE$/i.test(raw)) return false;
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)%$/.test(raw)) return parseFloat(raw) / 100;
    const dateSerial = parseDateLiteral(raw);
    if (dateSerial !== null) return dateSerial;
    return String(cell.value);
}
function toNumber(v: CellValue | undefined) {
    if (v === null || v === undefined) return 0;
    if (typeof v === 'number') return v;
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (typeof v === 'string') {
        const s = v.trim();
        if (s === '') return 0;
        if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s)) return parseFloat(s);
        if (/^TRUE$/i.test(s)) return 1;
        if (/^FALSE$/i.test(s)) return 0;
        const dateSerial = parseDateLiteral(s);
        if (dateSerial !== null) return dateSerial;
    }
    throw new SheetError('#VALUE!');
}
function toBool(v: CellValue | undefined) {
    if (typeof v === 'boolean') return v;
    if (typeof v === 'number') return v !== 0;
    if (v === null || v === undefined) return false;
    if (typeof v === 'string') {
        if (/^TRUE$/i.test(v.trim())) return true;
        if (/^FALSE$/i.test(v.trim())) return false;
    }
    throw new SheetError('#VALUE!');
}
function toText(v: CellValue | undefined) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
    if (typeof v === 'number') return trimNumber(v);
    return String(v);
}
function compareValues(op: string, l: CellValue, r: CellValue) {
    // Blank compares as 0 against numbers, "" against text, FALSE against booleans.
    if (l === null && r !== null) l = typeof r === 'number' ? 0 : typeof r === 'boolean' ? false : '';
    if (r === null && l !== null) r = typeof l === 'number' ? 0 : typeof l === 'boolean' ? false : '';
    if (l === null && r === null) { l = 0; r = 0; }
    const rank = (v: CellValue) => typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2;
    let cmp;
    if (rank(l) !== rank(r)) cmp = rank(l) < rank(r) ? -1 : 1;
    else if (typeof l === 'string') {
        const a = l.toLowerCase(), b = (r as string).toLowerCase();
        cmp = a < b ? -1 : a > b ? 1 : 0;
    } else cmp = (l as number) < (r as number) ? -1 : (l as number) > (r as number) ? 1 : 0;
    switch (op) {
        case '=': return cmp === 0;
        case '<>': case '!=': return cmp !== 0;
        case '<': return cmp < 0;
        case '<=': return cmp <= 0;
        case '>': return cmp > 0;
        case '>=': return cmp >= 0;
    }
    throw new SheetError('#VALUE!');
}

/* Flatten call arguments. Items from ranges/refs keep their raw typed
   value (so aggregates can ignore blank/text); scalars are evaluated. */
function flattenArgs(args: AstNode[]): FlatItem[] {
    const items: FlatItem[] = []; // {v, fromRef}
    for (const arg of args) {
        if (arg.k === 'range') {
            if (!arg.valid) throw new SheetError('#REF!');
            const si = resolveNodeSheet(arg);
            for (let r = arg.r1!; r <= arg.r2!; r++)
                for (let c = arg.c1!; c <= arg.c2!; c++)
                    items.push({ v: cellTypedValue(getCellRef(r, c), si), fromRef: true });
        } else if (arg.k === 'ref') {
            if (!arg.valid) throw new SheetError('#REF!');
            items.push({ v: cellTypedValue(getCellRef(arg.row!, arg.col!),
                                           resolveNodeSheet(arg)), fromRef: true });
        } else {
            items.push({ v: evalNode(arg), fromRef: false });
        }
    }
    return items;
}
/* A range/ref argument as a 2-D grid of {v, blank, error} cells
   (row-major). Scalars become a 1x1 grid. Error cells are reported,
   not thrown, so COUNTIF etc. can inspect them. */
function rangeGrid(arg: AstNode): GridCell[][] {
    if (arg.k === 'range' || arg.k === 'ref') {
        if (!arg.valid) throw new SheetError('#REF!');
        const si = resolveNodeSheet(arg);
        const r1 = arg.k === 'ref' ? arg.row! : arg.r1!;
        const r2 = arg.k === 'ref' ? arg.row! : arg.r2!;
        const c1 = arg.k === 'ref' ? arg.col! : arg.c1!;
        const c2 = arg.k === 'ref' ? arg.col! : arg.c2!;
        const rows: GridCell[][] = [];
        for (let r = r1; r <= r2; r++) {
            const row: GridCell[] = [];
            for (let c = c1; c <= c2; c++) {
                const ref = getCellRef(r, c);
                const raw = sheets[si].cells[ref];
                const blank = !raw || raw.value === '' ||
                              raw.value === null || raw.value === undefined;
                let v: CellValue = null, error: string | null = null;
                if (!blank) {
                    try { v = cellTypedValue(ref, si); }
                    catch (e) { error = (e instanceof SheetError) ? e.code : '#VALUE!'; }
                }
                row.push({ v, blank, error });
            }
            rows.push(row);
        }
        return rows;
    }
    return [[{ v: evalNode(arg), blank: false, error: null }]];
}
/* Wildcard pattern (* ? with ~ escapes) -> anchored RegExp. */
function wildcardRegExp(pattern: string) {
    let out = '^';
    for (let i = 0; i < pattern.length; i++) {
        const ch = pattern[i];
        if (ch === '~' && i + 1 < pattern.length &&
            '*?~'.indexOf(pattern[i + 1]) !== -1) {
            out += pattern[++i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        } else if (ch === '*') out += '.*';
        else if (ch === '?') out += '.';
        else out += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
    return new RegExp(out + '$', 'i');
}
function hasWildcards(pattern: string) {
    for (let i = 0; i < pattern.length; i++) {
        if (pattern[i] === '~') { i++; continue; }
        if (pattern[i] === '*' || pattern[i] === '?') return true;
    }
    return false;
}
/* COUNTIF-style criteria -> predicate over a rangeGrid cell.
   Supports ">5", "<>x", "=x", plain values, wildcards in text
   equality, numeric/date/boolean criteria. */
function criteriaMatcher(criteria: CellValue): (cell: GridCell) => boolean {
    if (criteria === null || criteria === undefined || criteria === '')
        return (cell) => cell.blank;
    if (typeof criteria === 'number' || typeof criteria === 'boolean') {
        return (cell) => !cell.blank && !cell.error && cell.v === criteria;
    }
    let op = '=', rest = String(criteria);
    const m = rest.match(/^(>=|<=|<>|>|<|=)(.*)$/s);
    if (m) { op = m[1]; rest = m[2]; }
    if (rest === '') {
        if (op === '=') return (cell) => cell.blank;
        if (op === '<>') return (cell) => !cell.blank;
        rest = '0';
    }
    // Typed criteria value: number, boolean, or date serial.
    let typed: number | boolean | null = null, isTyped = false;
    const trimmed = rest.trim();
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(trimmed)) {
        typed = parseFloat(trimmed); isTyped = true;
    } else if (/^[+-]?(?:\d+\.?\d*|\.\d+)%$/.test(trimmed)) {
        typed = parseFloat(trimmed) / 100; isTyped = true;
    } else if (/^TRUE$/i.test(trimmed)) { typed = true; isTyped = true; }
    else if (/^FALSE$/i.test(trimmed)) { typed = false; isTyped = true; }
    else {
        const ds = parseDateLiteral(trimmed);
        if (ds !== null) { typed = ds; isTyped = true; }
    }
    if (isTyped) {
        return (cell) => {
            if (cell.blank || cell.error) return false;
            let v = cell.v;
            // Text that parses as the same kind of value counts for
            // equality only (COUNTIF(range,"5") counts a text "5").
            if (typeof v === 'string' && op === '=') {
                try { v = toNumber(v); } catch { return false; }
            }
            if (typeof v !== typeof typed) return op === '<>';
            return compareValues(op, v, typed as number | boolean);
        };
    }
    if ((op === '=' || op === '<>') &&
        (hasWildcards(rest) || /~[*?~]/.test(rest))) {
        const re = wildcardRegExp(rest);
        return (cell) => {
            if (cell.blank || cell.error) return false;
            const hit = typeof cell.v === 'string' && re.test(cell.v);
            return op === '=' ? hit : !hit;
        };
    }
    return (cell) => {
        if (cell.blank || cell.error) return false;
        if (typeof cell.v !== 'string') return op === '<>';
        return compareValues(op, cell.v, rest);
    };
}
/* Shared COUNTIF/SUMIF/AVERAGEIF core. */
function conditionalAggregate(name: string, args: AstNode[]) {
    if (args.length < 2) throw new SheetError('#VALUE!');
    const grid = rangeGrid(args[0]);
    const match = criteriaMatcher(evalNode(args[1]));
    let sumGrid = grid;
    if (name !== 'COUNTIF' && args.length >= 3 && args[2].k !== 'blank') {
        const raw = rangeGrid(args[2]);
        // Excel anchors the sum range at its top-left and uses the
        // criteria range's dimensions.
        sumGrid = grid.map((row, r) => row.map((_, c) =>
            (raw[r] && raw[r][c]) ? raw[r][c] : { v: null, blank: true, error: null }));
    }
    let count = 0, sum = 0, numCount = 0;
    grid.forEach((row, r) => row.forEach((cell, c) => {
        if (!match(cell)) return;
        count++;
        const sv = sumGrid[r][c];
        if (sv && !sv.blank && !sv.error && typeof sv.v === 'number') {
            sum += sv.v; numCount++;
        }
    }));
    if (name === 'COUNTIF') return count;
    if (name === 'SUMIF') return sum;
    if (!numCount) throw new SheetError('#DIV/0!');
    return sum / numCount;
}
/* Exact-match equality for lookups (wildcards for text when allowed). */
function lookupEquals(lookup: CellValue, cell: GridCell, wildcards: boolean) {
    if (cell.blank || cell.error) return false;
    if (typeof lookup === 'string' && typeof cell.v === 'string') {
        if (wildcards && hasWildcards(lookup))
            return wildcardRegExp(lookup).test(cell.v);
        return lookup.toLowerCase() === cell.v.toLowerCase();
    }
    return lookup === cell.v;
}
function textFromValue(v: CellValue, fmt: CellValue) {
    // TEXT(value, format): date/time patterns, numeric patterns with
    // optional quoted literals, e.g. TEXT(A1,"£#,##0.00").
    const pattern = String(fmt);
    if (isDateFormat(pattern) || /(^|[^a-z])h{1,2}:/i.test(pattern))
        return formatDateSerial(toNumber(v), pattern);
    let prefix = '', suffix = '', core = pattern;
    const quoted = pattern.match(/^"([^"]*)"(.*)$/);
    if (quoted) { prefix = quoted[1]; core = quoted[2]; }
    const quotedEnd = core.match(/^(.*?)"([^"]*)"$/);
    if (quotedEnd) { core = quotedEnd[1]; suffix = quotedEnd[2]; }
    if (typeof v === 'string' && !/[0#]/.test(core)) return v;
    return prefix + formatNumber(toNumber(v), core) + suffix;
}
function valueFromText(v: CellValue) {
    if (typeof v === 'number') return v;
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (v === null || v === undefined) return 0;
    let s = String(v).trim();
    if (s === '') throw new SheetError('#VALUE!');
    const ds = parseDateLiteral(s);
    if (ds !== null) return ds;
    const time = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (time) {
        const h = +time[1], mi = +time[2], sec = +(time[3] || 0);
        if (h > 23 || mi > 59 || sec > 59) throw new SheetError('#VALUE!');
        return (h * 3600 + mi * 60 + sec) / 86400;
    }
    let pct = false;
    if (s.endsWith('%')) { pct = true; s = s.slice(0, -1).trim(); }
    s = s.replace(/^[£$]/, '').replace(/,/g, '');
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s)) {
        const n = parseFloat(s);
        return pct ? n / 100 : n;
    }
    throw new SheetError('#VALUE!');
}
function numericItems(args: AstNode[]) {
    const nums: number[] = [];
    for (const it of flattenArgs(args)) {
        if (it.fromRef) { if (typeof it.v === 'number') nums.push(it.v); }
        else nums.push(toNumber(it.v));
    }
    return nums;
}

function evalCall(node: AstNode): CellValue {
    const name = node.name!;
    const args = node.args!;
    const need = (n: number) => { if (args.length < n) throw new SheetError('#VALUE!'); };
    const numArg = (i: number): number => toNumber(evalNode(args[i]));
    const textArg = (i: number): string => toText(evalNode(args[i]));
    switch (name) {
        case 'SUM': return numericItems(args).reduce((a, b) => a + b, 0);
        case 'AVG': case 'AVERAGE': {
            const nums = numericItems(args);
            if (!nums.length) throw new SheetError('#DIV/0!');
            return nums.reduce((a, b) => a + b, 0) / nums.length;
        }
        case 'MIN': { const n = numericItems(args); return n.length ? Math.min.apply(null, n) : 0; }
        case 'MAX': { const n = numericItems(args); return n.length ? Math.max.apply(null, n) : 0; }
        case 'COUNT': return numericItems(args).length;
        case 'COUNTA': {
            let count = 0;
            for (const arg of args) {
                if (arg.k === 'range' || arg.k === 'ref') {
                    const refs: string[] = [];
                    const si = resolveNodeSheet(arg);
                    if (arg.k === 'ref') {
                        if (!arg.valid) throw new SheetError('#REF!');
                        refs.push(getCellRef(arg.row!, arg.col!));
                    } else {
                        if (!arg.valid) throw new SheetError('#REF!');
                        for (let r = arg.r1!; r <= arg.r2!; r++)
                            for (let c = arg.c1!; c <= arg.c2!; c++) refs.push(getCellRef(r, c));
                    }
                    for (const ref of refs) {
                        const cell = sheets[si].cells[ref];
                        // Count non-blank raw cells, including error results.
                        if (cell && cell.value !== '' && cell.value !== null && cell.value !== undefined) count++;
                    }
                } else if (evalNode(arg) !== null) count++;
            }
            return count;
        }
        case 'IF': {
            if (args.length < 2) throw new SheetError('#VALUE!');
            const cond = toBool(evalNode(args[0]));
            if (cond) return evalNode(args[1]);
            return args.length >= 3 ? evalNode(args[2]) : false;
        }
        case 'AND': case 'OR': {
            const vals: boolean[] = [];
            for (const it of flattenArgs(args)) {
                if (it.fromRef && (it.v === null || typeof it.v === 'string')) continue;
                vals.push(toBool(it.v));
            }
            if (!vals.length) throw new SheetError('#VALUE!');
            return name === 'AND' ? vals.every(Boolean) : vals.some(Boolean);
        }
        case 'NOT':
            if (args.length !== 1) throw new SheetError('#VALUE!');
            return !toBool(evalNode(args[0]));
        case 'ROUND': {
            if (args.length < 1) throw new SheetError('#VALUE!');
            const x = toNumber(evalNode(args[0]));
            const digits = args.length >= 2 ? Math.trunc(toNumber(evalNode(args[1]))) : 0;
            const f = Math.pow(10, digits);
            return Math.round((x + (x >= 0 ? 1e-12 : -1e-12)) * f) / f;
        }
        case 'ABS': return Math.abs(toNumber(evalNode(args[0])));
        case 'SQRT': {
            const x = toNumber(evalNode(args[0]));
            if (x < 0) throw new SheetError('#VALUE!');
            return Math.sqrt(x);
        }
        case 'POWER': {
            const b = toNumber(evalNode(args[0])), e = toNumber(evalNode(args[1]));
            if (b === 0 && e < 0) throw new SheetError('#DIV/0!');
            const r = Math.pow(b, e);
            if (isNaN(r)) throw new SheetError('#VALUE!');
            return r;
        }
        case 'MOD': {
            need(2);
            const a = numArg(0), b = numArg(1);
            if (b === 0) throw new SheetError('#DIV/0!');
            return a - b * Math.floor(a / b);
        }
        case 'INT': need(1); return Math.floor(numArg(0));
        case 'LEN': need(1); return textArg(0).length;
        case 'UPPER': need(1); return textArg(0).toUpperCase();
        case 'LOWER': need(1); return textArg(0).toLowerCase();
        /* ---- conditional aggregates ---- */
        case 'COUNTIF': case 'SUMIF': case 'AVERAGEIF':
            return conditionalAggregate(name, args);
        /* ---- math / statistics ---- */
        case 'PRODUCT': {
            const nums = numericItems(args);
            return nums.length ? nums.reduce((a, b) => a * b, 1) : 0;
        }
        case 'MEDIAN': {
            const nums = numericItems(args).sort((a, b) => a - b);
            if (!nums.length) throw new SheetError('#DIV/0!');
            const mid = Math.floor(nums.length / 2);
            return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
        }
        case 'STDEV': case 'STDEVP': {
            const nums = numericItems(args);
            const minN = name === 'STDEV' ? 2 : 1;
            if (nums.length < minN) throw new SheetError('#DIV/0!');
            const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
            const ss = nums.reduce((a, b) => a + (b - mean) * (b - mean), 0);
            return Math.sqrt(ss / (name === 'STDEV' ? nums.length - 1 : nums.length));
        }
        case 'CEILING': case 'FLOOR': {
            need(1);
            const x = numArg(0);
            const sig = args.length >= 2 && args[1].k !== 'blank' ? numArg(1) : 1;
            if (sig === 0) return 0;
            if ((x > 0 && sig < 0) || (x < 0 && sig > 0))
                throw new SheetError('#VALUE!');
            const q = x / sig;
            return (name === 'CEILING' ? Math.ceil(q - 1e-12)
                                       : Math.floor(q + 1e-12)) * sig;
        }
        /* ---- date / time (serial numbers) ---- */
        case 'TODAY': {
            const now = new Date();
            return dateToSerial(now.getFullYear(), now.getMonth() + 1, now.getDate());
        }
        case 'NOW': {
            const now = new Date();
            return dateToSerial(now.getFullYear(), now.getMonth() + 1, now.getDate(),
                                now.getHours(), now.getMinutes(), now.getSeconds());
        }
        case 'DATE': {
            need(3);
            let year = Math.trunc(numArg(0));
            const month = Math.trunc(numArg(1));
            const day = Math.trunc(numArg(2));
            if (year < 0 || year > 9999) throw new SheetError('#VALUE!');
            if (year < 1900) year += 1900; // Excel rule: DATE(108,1,1) = 2008
            return dateToSerial(year, month, day);
        }
        case 'YEAR': need(1); return serialToParts(numArg(0)).year;
        case 'MONTH': need(1); return serialToParts(numArg(0)).month;
        case 'DAY': need(1); return serialToParts(numArg(0)).day;
        case 'HOUR': need(1); return serialToParts(numArg(0)).hour;
        case 'MINUTE': need(1); return serialToParts(numArg(0)).minute;
        case 'SECOND': need(1); return serialToParts(numArg(0)).second;
        case 'WEEKDAY': {
            need(1);
            const wd = serialToParts(Math.floor(numArg(0))).weekday; // 0=Sun
            const type = args.length >= 2 && args[1].k !== 'blank'
                ? Math.trunc(numArg(1)) : 1;
            if (type === 1) return wd + 1;            // Sun=1 .. Sat=7
            if (type === 2) return ((wd + 6) % 7) + 1; // Mon=1 .. Sun=7
            if (type === 3) return (wd + 6) % 7;       // Mon=0 .. Sun=6
            throw new SheetError('#VALUE!');
        }
        /* ---- text ---- */
        case 'LEFT': case 'RIGHT': {
            need(1);
            const s = textArg(0);
            const n = args.length >= 2 && args[1].k !== 'blank'
                ? Math.trunc(numArg(1)) : 1;
            if (n < 0) throw new SheetError('#VALUE!');
            return name === 'LEFT' ? s.slice(0, n) : s.slice(Math.max(0, s.length - n));
        }
        case 'MID': {
            need(3);
            const s = textArg(0);
            const start = Math.trunc(numArg(1));
            const n = Math.trunc(numArg(2));
            if (start < 1 || n < 0) throw new SheetError('#VALUE!');
            return s.slice(start - 1, start - 1 + n);
        }
        case 'TRIM': need(1); return textArg(0).replace(/ +/g, ' ').trim();
        case 'CONCAT': case 'CONCATENATE':
            return flattenArgs(args).map(it => toText(it.v)).join('');
        case 'TEXT': need(2); return textFromValue(evalNode(args[0]), textArg(1));
        case 'VALUE': need(1); return valueFromText(evalNode(args[0]));
        /* ---- lookup ---- */
        case 'VLOOKUP': case 'HLOOKUP': {
            need(3);
            const lookup = evalNode(args[0]);
            const grid = rangeGrid(args[1]);
            const index = Math.trunc(numArg(2));
            const exact = args.length >= 4 && args[3].k !== 'blank'
                ? !toBool(evalNode(args[3])) : false;
            const vertical = name === 'VLOOKUP';
            const lines = vertical ? grid : grid[0].map((_, c) => grid.map(row => row[c]));
            if (index < 1) throw new SheetError('#VALUE!');
            if (index > (vertical ? grid[0].length : grid.length))
                throw new SheetError('#REF!');
            let found = -1;
            for (let i = 0; i < lines.length; i++) {
                const key = lines[i][0];
                if (exact) {
                    if (lookupEquals(lookup, key, true)) { found = i; break; }
                } else {
                    if (key.blank || key.error) continue;
                    if (compareValues('<=', key.v, lookup)) found = i;
                    else break; // approximate match assumes ascending order
                }
            }
            if (found === -1) throw new SheetError('#N/A');
            const cell = lines[found][index - 1];
            if (cell.error) throw new SheetError(cell.error);
            return cell.blank ? 0 : cell.v;
        }
        case 'INDEX': {
            need(2);
            const grid = rangeGrid(args[0]);
            let row = Math.trunc(numArg(1));
            let col = args.length >= 3 && args[2].k !== 'blank'
                ? Math.trunc(numArg(2)) : null;
            if (col === null) {
                if (grid.length === 1) { col = row; row = 1; }
                else if (grid[0].length === 1) col = 1;
                else throw new SheetError('#VALUE!');
            }
            if (row < 1 || col < 1) throw new SheetError('#VALUE!');
            if (row > grid.length || col > grid[0].length)
                throw new SheetError('#REF!');
            const cell = grid[row - 1][col - 1];
            if (cell.error) throw new SheetError(cell.error);
            return cell.blank ? 0 : cell.v;
        }
        case 'MATCH': {
            need(2);
            const lookup = evalNode(args[0]);
            const grid = rangeGrid(args[1]);
            const type = args.length >= 3 && args[2].k !== 'blank'
                ? Math.trunc(numArg(2)) : 1;
            const line = grid.length === 1 ? grid[0] : grid.map(row => row[0]);
            if (type === 0) {
                for (let i = 0; i < line.length; i++)
                    if (lookupEquals(lookup, line[i], true)) return i + 1;
                throw new SheetError('#N/A');
            }
            let found = -1;
            for (let i = 0; i < line.length; i++) {
                const cell = line[i];
                if (cell.blank || cell.error) continue;
                if (type === 1) { // largest value <= lookup, ascending
                    if (compareValues('<=', cell.v, lookup)) found = i;
                    else break;
                } else if (type === -1) { // smallest value >= lookup, descending
                    if (compareValues('>=', cell.v, lookup)) found = i;
                    else break;
                } else throw new SheetError('#VALUE!');
            }
            if (found === -1) throw new SheetError('#N/A');
            return found + 1;
        }
        /* ---- logical ---- */
        case 'IFERROR': {
            need(2);
            try { return evalNode(args[0]); }
            catch (e) {
                if (e instanceof SheetError) return evalNode(args[1]);
                throw e;
            }
        }
        case 'IFS': {
            if (args.length < 2 || args.length % 2 !== 0)
                throw new SheetError('#VALUE!');
            for (let i = 0; i < args.length; i += 2)
                if (toBool(evalNode(args[i]))) return evalNode(args[i + 1]);
            throw new SheetError('#N/A');
        }
        case 'SWITCH': {
            need(3);
            const expr = evalNode(args[0]);
            let i = 1;
            for (; i + 1 < args.length; i += 2) {
                const candidate = evalNode(args[i]);
                const hit = (typeof expr === 'string' && typeof candidate === 'string')
                    ? expr.toLowerCase() === candidate.toLowerCase()
                    : expr === candidate;
                if (hit) return evalNode(args[i + 1]);
            }
            if (i < args.length) return evalNode(args[i]); // default
            throw new SheetError('#N/A');
        }
        case 'TRUE': return true;
        case 'FALSE': return false;
        case 'NA': throw new SheetError('#N/A');
        /* ---- information ---- */
        case 'ISBLANK': {
            need(1);
            const arg = args[0];
            if (arg.k === 'ref' || arg.k === 'range') {
                const grid = rangeGrid(arg);
                return grid[0][0].blank;
            }
            try { return evalNode(arg) === null; }
            catch { return false; }
        }
        case 'ISNUMBER': case 'ISTEXT': case 'ISLOGICAL': {
            need(1);
            let v: CellValue = null;
            try { v = evalNode(args[0]); } catch { return false; }
            if (name === 'ISNUMBER') return typeof v === 'number';
            if (name === 'ISTEXT') return typeof v === 'string';
            return typeof v === 'boolean';
        }
        case 'ISERROR': {
            need(1);
            try { evalNode(args[0]); return false; }
            catch (e) { return e instanceof SheetError; }
        }
        case 'ISNA': {
            need(1);
            try { evalNode(args[0]); return false; }
            catch (e) { return e instanceof SheetError && e.code === '#N/A'; }
        }
        default: throw new SheetError('#NAME?');
    }
}

function evalNode(node: AstNode): CellValue {
    switch (node.k) {
        case 'num': return node.v as number;
        case 'str': return node.v as string;
        case 'bool': return node.v as boolean;
        case 'err': throw new SheetError(node.v as string);
        case 'name': throw new SheetError('#NAME?');
        case 'blank': return null;
        case 'ref': {
            if (!node.valid) throw new SheetError('#REF!');
            return cellTypedValue(getCellRef(node.row!, node.col!),
                                  resolveNodeSheet(node));
        }
        case 'range': throw new SheetError('#VALUE!'); // range outside a function
        case 'un': return -toNumber(evalNode(node.x!));
        case 'call': return evalCall(node);
        case 'bin': {
            const op = node.op!;
            if (op === '&') return toText(evalNode(node.l!)) + toText(evalNode(node.r!));
            if (['=', '<>', '!=', '<', '<=', '>', '>='].indexOf(op) !== -1)
                return compareValues(op, evalNode(node.l!), evalNode(node.r!));
            const l = toNumber(evalNode(node.l!));
            const r = toNumber(evalNode(node.r!));
            let result = 0;
            switch (op) {
                case '+': result = l + r; break;
                case '-': result = l - r; break;
                case '*': result = l * r; break;
                case '/':
                    if (r === 0) throw new SheetError('#DIV/0!');
                    result = l / r; break;
                case '%':
                    if (r === 0) throw new SheetError('#DIV/0!');
                    result = l - r * Math.floor(l / r); break;
                case '^':
                    if (l === 0 && r < 0) throw new SheetError('#DIV/0!');
                    result = Math.pow(l, r); break;
                default: throw new SheetError('#VALUE!');
            }
            if (typeof result !== 'number' || isNaN(result)) throw new SheetError('#VALUE!');
            if (!isFinite(result)) throw new SheetError('#VALUE!');
            return result;
        }
    }
    throw new SheetError('#VALUE!');
}

/* Evaluate a formula body (without leading '='). Returns a typed value
   (number|string|boolean) or an error-code string. Never throws. */
function evaluateFormula(formula: unknown, sheetIndex?: number): string | number | boolean {
    const previous = evalSheetIndex;
    if (sheetIndex !== undefined) evalSheetIndex = sheetIndex;
    try {
        const ast = parseFormula(String(formula));
        const v = evalNode(ast);
        if (typeof v === 'number' && !isFinite(v)) return '#VALUE!';
        return v === null ? 0 : v;
    } catch (e) {
        if (e instanceof SheetError) return e.code;
        return '#VALUE!';
    } finally {
        evalSheetIndex = previous;
    }
}

/* Dependency-ordered recalculation across the whole workbook, with
   circular-reference detection. Formula cells are topologically
   sorted by their references (cross-sheet refs included); cells in
   (or depending on) a cycle display #CIRC!. Only the active sheet
   is rendered; other sheets' displays are kept up to date so tab
   switches and exports are correct. */
function recalculateAll() {
    syncActiveSheet();
    const formulaKeys: string[] = [];   // "sheetIndex:REF"
    const asts: Record<string, AstNode | null> = {};
    const deps: Record<string, Set<string>> = {};
    sheets.forEach((sheet, si) => {
        for (const ref in sheet.cells) {
            const v = sheet.cells[ref].value;
            if (typeof v === 'string' && v.charAt(0) === '=') {
                const key = si + ':' + ref;
                formulaKeys.push(key);
                try {
                    asts[key] = parseFormula(v.slice(1));
                    deps[key] = collectDeps(asts[key] as AstNode, new Set(), si);
                } catch (e) {
                    asts[key] = null;
                    deps[key] = new Set();
                    sheet.cells[ref].display =
                        (e instanceof SheetError) ? e.code : '#VALUE!';
                }
            }
        }
    });
    const evaluateKey = (key: string) => {
        const sep = key.indexOf(':');
        const si = parseInt(key.slice(0, sep), 10);
        const ref = key.slice(sep + 1);
        const previous = evalSheetIndex;
        evalSheetIndex = si;
        try {
            const v = evalNode(asts[key] as AstNode);
            sheets[si].cells[ref].display = v === null ? 0 : v;
        } catch (e) {
            sheets[si].cells[ref].display =
                (e instanceof SheetError) ? e.code : '#VALUE!';
        } finally {
            evalSheetIndex = previous;
        }
    };
    const state: Record<string, number> = {}; // 1 = visiting, 2 = done
    const inCycle = new Set<string>();
    function visit(key: string, stack: string[]) {
        if (state[key] === 2) return;
        if (state[key] === 1) {
            const idx = stack.indexOf(key);
            for (let i = idx; i < stack.length; i++) inCycle.add(stack[i]);
            return;
        }
        state[key] = 1;
        stack.push(key);
        deps[key].forEach(dep => { if (asts[dep] !== undefined) visit(dep, stack); });
        stack.pop();
        state[key] = 2;
        if (inCycle.has(key)) {
            const sep = key.indexOf(':');
            sheets[parseInt(key.slice(0, sep), 10)]
                .cells[key.slice(sep + 1)].display = '#CIRC!';
            return;
        }
        if (!asts[key]) return; // parse error already recorded
        evaluateKey(key);
    }
    formulaKeys.forEach(key => visit(key, []));
    // Dependents of cycle cells evaluated before the cycle was found may
    // have read a stale value; a second pass propagates #CIRC! (cycle
    // members stay #CIRC! because eval reads their error display).
    let changed = true, guard = 0;
    while (changed && guard++ < 3) {
        changed = false;
        for (const key of formulaKeys) {
            if (inCycle.has(key) || !asts[key]) continue;
            const sep = key.indexOf(':');
            const cell = sheets[parseInt(key.slice(0, sep), 10)]
                .cells[key.slice(sep + 1)];
            const before = cell.display;
            evaluateKey(key);
            if (cell.display !== before) changed = true;
        }
    }
    for (const key of formulaKeys) {
        const sep = key.indexOf(':');
        if (parseInt(key.slice(0, sep), 10) !== activeSheetIndex) continue;
        const pos = parseCellRef(key.slice(sep + 1));
        if (pos) renderCell(pos.row, pos.col);
    }
    redrawCharts();
    updateStatusBar();
}

/* Legacy helpers kept for compatibility / tests. */
function getRangeValues(range: string) {
    const values: (string | number | boolean)[] = [];
    const bounds = parseRangeString(range);
    if (bounds) {
        const sheet = sheets[bounds.sheetIndex];
        for (let r = bounds.startRow; r <= bounds.endRow; r++)
            for (let c = bounds.startCol; c <= bounds.endCol; c++)
                values.push(sheet.cells[getCellRef(r, c)].display);
        return values;
    }
    String(range).split(',').forEach(ref => {
        const pos = parseCellRef(ref.trim());
        if (pos) values.push(cells[getCellRef(pos.row, pos.col)].display);
    });
    return values;
}
function sumRange(range: string) { return evaluateFormula('SUM(' + range + ')'); }
function avgRange(range: string) { return evaluateFormula('AVG(' + range + ')'); }
function minRange(range: string) { return evaluateFormula('MIN(' + range + ')'); }
function maxRange(range: string) { return evaluateFormula('MAX(' + range + ')'); }

/* ============================================================
   Reference rewriting (copy/fill adjustment, insert/delete)
   ============================================================ */
/* Rewrite refs in a formula body. transform(refInfo) returns the new
   ref text, or null for #REF!. String literals are left untouched.
   refInfo: {row,col,rowAbs,colAbs,isRangeEnd,isRangeStart} — range
   endpoints are transformed individually, which expands/shrinks
   ranges correctly on insert/delete. */
function rewriteFormulaRefs(formula: unknown, transform: (info: RefInfo) => string | null) {
    const parts = String(formula).split(/("(?:[^"]|"")*")/);
    const qual = "(?:'((?:[^']|'')+)'|(\\$?[A-Za-z_][A-Za-z0-9_]*))!";
    const ref = "(\\$?)([A-Za-z]+)(\\$?)(\\d+)";
    const re = new RegExp("(^|[^A-Za-z0-9_$.'])(?:" + qual + ")?" + ref +
        "(\\s*:\\s*(?:" + qual + ")?" + ref + ")?(?!\\s*\\()", 'g');
    return parts.map((part, idx) => {
        if (idx % 2 === 1) return part; // string literal
        return part.replace(re,
            function (_m, pre, q1, u1, ca1, col1, ra1, row1,
                      rangePart, q2, u2, ca2, col2, ra2, row2) {
                const sheetOf = (q: string | undefined, u: string | undefined) => q !== undefined
                    ? q.replace(/''/g, "'")
                    : u !== undefined ? u.replace(/^\$/, '') : null;
                const toInfo = (ca: string | undefined, colStr: string, ra: string | undefined, rowStr: string, kind: string, sheet: string | null): RefInfo => {
                    let col = 0;
                    for (const ch of colStr.toUpperCase()) col = col * 26 + (ch.charCodeAt(0) - 64);
                    return { col: col - 1, row: parseInt(rowStr, 10) - 1,
                             colAbs: ca === '$', rowAbs: ra === '$', kind, sheet };
                };
                const sheet1 = sheetOf(q1, u1);
                const a = transform(toInfo(ca1, col1, ra1, row1,
                    rangePart !== undefined ? 'rangeStart' : 'single', sheet1));
                if (a === null) return pre + '#REF!';
                let out = pre + (sheet1 ? qualifySheetName(sheet1) + '!' : '') + a;
                if (rangePart !== undefined) {
                    const sheet2 = sheetOf(q2, u2);
                    const b = transform(toInfo(ca2, col2, ra2, row2, 'rangeEnd',
                                               sheet2 || sheet1));
                    if (b === null) return pre + '#REF!';
                    out += ':' + (sheet2 ? qualifySheetName(sheet2) + '!' : '') + b;
                }
                return out;
            });
    }).join('');
}
function refText(row: number, col: number, rowAbs: boolean, colAbs: boolean) {
    return (colAbs ? '$' : '') + getCellRef(row, col).replace(/\d+$/, '') +
           (rowAbs ? '$' : '') + (row + 1);
}
/* Adjust relative refs by an offset (copy/paste/fill). Input/output
   include the leading '=' if present. */
function adjustFormula(value: string, dRow: number, dCol: number): string {
    if (typeof value !== 'string' || value.charAt(0) !== '=') return value;
    return '=' + rewriteFormulaRefs(value.slice(1), (info) => {
        const row = info.rowAbs ? info.row : info.row + dRow;
        const col = info.colAbs ? info.col : info.col + dCol;
        if (row < 0 || row >= ROWS || col < 0 || col >= COLS) return null;
        return refText(row, col, info.rowAbs, info.colAbs);
    });
}
/* Shift refs for insert (delta=+1 at index) / delete (delta=-1 at index)
   of a row or column. Deleted single refs become #REF!; a deleted range
   endpoint shrinks the range instead. */
/* targetSheetName/formulaSheetName: when given, only refs that point
   at the target sheet shift (unqualified refs point at the sheet the
   formula lives on). Without them, every ref shifts (legacy/tests). */
function shiftFormula(value: string, axis: string, index: number, delta: number, targetSheetName?: string, formulaSheetName?: string): string {
    if (typeof value !== 'string' || value.charAt(0) !== '=') return value;
    return '=' + rewriteFormulaRefs(value.slice(1), (info) => {
        if (targetSheetName !== undefined) {
            const pointsAt = info.sheet || formulaSheetName;
            if (!pointsAt ||
                pointsAt.toLowerCase() !== String(targetSheetName).toLowerCase())
                return refText(info.row, info.col, info.rowAbs, info.colAbs);
        }
        let { row, col } = info;
        const pos = axis === 'row' ? row : col;
        if (delta > 0) {
            // Insert before `index`: refs at/after shift, except a range
            // start exactly at index when inserting at its first row/col
            // still shifts (range moves down) — standard behaviour.
            if (pos >= index) { if (axis === 'row') row++; else col++; }
        } else {
            if (pos === index) {
                if (info.kind === 'single') return null;
                // range endpoint on deleted line: shrink
                if (info.kind === 'rangeEnd') { if (axis === 'row') row--; else col--; }
                // rangeStart stays (now points at the next line's data)
            } else if (pos > index) {
                if (axis === 'row') row--; else col--;
            }
        }
        if (row < 0 || row >= ROWS || col < 0 || col >= COLS) return null;
        return refText(row, col, info.rowAbs, info.colAbs);
    });
}

/* ============================================================
   State: snapshots (undo/redo), autosave, save/load validation
   ============================================================ */
function serializeSheet(sheet: Sheet): SerializedSheet {
    const sparse: Record<string, SerializedCell> = {};
    for (const ref in sheet.cells) {
        const cell = sheet.cells[ref];
        const hasFormat = cell.format && Object.keys(cell.format).length > 0;
        if ((cell.value !== '' && cell.value !== null && cell.value !== undefined) || hasFormat) {
            sparse[ref] = { value: cell.value, format: Object.assign({}, cell.format) };
        }
    }
    sheetExtras(sheet);
    return {
        name: sheet.name,
        cells: sparse,
        charts: sheet.charts.map(c => ({ id: c.id, type: c.type,
            range: c.range || null, categoriesRange: c.categoriesRange || null,
            title: c.title || '', data: c.range ? undefined : c.data })),
        colWidths: sheet.colWidths.slice(),
        merges: sheet.merges, freeze: sheet.freeze,
        condFormats: sheet.condFormats, filter: sheet.filter,
        pivots: sheet.pivots
    };
}
/* .jsheet v2: the whole workbook. v1 (single sheet) and legacy
   cells-only files still load via validateSheetData. */
function serializeState() {
    syncActiveSheet();
    return {
        sheets: sheets.map(serializeSheet),
        namedRanges: Object.assign({}, namedRanges),
        activeSheet: activeSheetIndex,
        fileName: nativeFileName(currentFileName),
        format: 'jsheet',
        version: 2
    };
}
function snapshot() { return JSON.stringify(serializeState()); }
/* Native save format: JSON content, .jsheet extension. Old .json
   saves still load; the next save uses .jsheet. */
function nativeFileName(name: unknown) {
    const base = String(name || 'spreadsheet').replace(/\.(jsheet|json|csv|ods)$/i, '');
    return base + '.jsheet';
}

function pushUndo() {
    undoStack.push(snapshot());
    if (undoStack.length > 50) undoStack.shift();
    redoStack = [];
    updateUndoButtons();
}
function applySnapshot(json: string) {
    const data = validateSheetData(JSON.parse(json));
    loadStateData(data);
}
function undo() {
    if (!undoStack.length) return;
    redoStack.push(snapshot());
    applySnapshot(undoStack.pop() as string);
    markDirty();
    updateUndoButtons();
    setStatus('Undone');
}
function redo() {
    if (!redoStack.length) return;
    undoStack.push(snapshot());
    applySnapshot(redoStack.pop() as string);
    markDirty();
    updateUndoButtons();
    setStatus('Redone');
}
function updateUndoButtons() {
    const u: LenaControl = document.getElementById('btnUndo') as LenaControl;
    const r: LenaControl = document.getElementById('btnRedo') as LenaControl;
    if (u) u.disabled = !undoStack.length;
    if (r) r.disabled = !redoStack.length;
}

/* Validate + normalise loaded data: .jsheet v2 (sheets[]), v1
   (single-sheet cells/charts/colWidths), legacy cells-only, or a
   snapshot. Returns {sheets:[{name,cells,charts,colWidths}],
   activeSheet, fileName} plus first-sheet cells/charts/colWidths
   aliases for older callers. Throws on bad shape. */
function cleanBounds(b: RawBounds | null | undefined): Bounds | null {
    if (!b || typeof b !== 'object') return null;
    const r1 = parseInt(String(b.startRow !== undefined ? b.startRow : b.r1), 10);
    const r2 = parseInt(String(b.endRow !== undefined ? b.endRow : b.r2), 10);
    const c1 = parseInt(String(b.startCol !== undefined ? b.startCol : b.c1), 10);
    const c2 = parseInt(String(b.endCol !== undefined ? b.endCol : b.c2), 10);
    if (![r1, r2, c1, c2].every(isFinite)) return null;
    const out = { startRow: Math.max(0, Math.min(r1, r2)),
                  endRow: Math.min(ROWS - 1, Math.max(r1, r2)),
                  startCol: Math.max(0, Math.min(c1, c2)),
                  endCol: Math.min(COLS - 1, Math.max(c1, c2)) };
    return out;
}
function cleanSheetExtras(raw: RawSheetExtras | null | undefined): SheetExtras {
    const extras = blankSheetExtras();
    if (!raw || typeof raw !== 'object') return extras;
    if (Array.isArray(raw.merges))
        extras.merges = raw.merges.map(cleanBounds).filter((b): b is Bounds =>
            !!b && (b.endRow > b.startRow || b.endCol > b.startCol));
    if (raw.freeze && typeof raw.freeze === 'object')
        extras.freeze = {
            rows: Math.max(0, Math.min(ROWS - 1, parseInt(String(raw.freeze.rows), 10) || 0)),
            cols: Math.max(0, Math.min(COLS - 1, parseInt(String(raw.freeze.cols), 10) || 0)) };
    if (Array.isArray(raw.condFormats))
        extras.condFormats = raw.condFormats.filter(r =>
            r && cleanBounds(r.range) &&
            ['>','<','>=','<=','=','<>','between','contains',
             'colorscale','databar'].includes(r.op as string))
            .map(r => ({ range: cleanBounds(r.range) as Bounds, op: r.op as string,
                value: r.value === undefined ? '' : r.value,
                value2: r.value2 === undefined ? '' : r.value2,
                minColor: cleanHexColor(r.minColor, '#f8696b'),
                midColor: cleanHexColor(r.midColor, ''),
                maxColor: cleanHexColor(r.maxColor, '#63be7b'),
                barColor: cleanHexColor(r.barColor, '#638ec6'),
                style: (r.style && typeof r.style === 'object') ? {
                    backgroundColor: typeof r.style.backgroundColor === 'string' ? r.style.backgroundColor : '',
                    color: typeof r.style.color === 'string' ? r.style.color : '',
                    fontWeight: r.style.fontWeight === 'bold' ? 'bold' : '' } : {} }));
    if (raw.filter && cleanBounds(raw.filter.range)) {
        const criteria: Record<string, FilterCriterion> = {};
        if (raw.filter.criteria && typeof raw.filter.criteria === 'object')
            for (const k in raw.filter.criteria) {
                const c = raw.filter.criteria[k];
                if (c && ['=','<>','>','<','>=','<=','contains'].includes(c.op))
                    criteria[k] = { op: c.op, value: c.value === undefined ? '' : c.value };
            }
        extras.filter = { range: cleanBounds(raw.filter.range) as Bounds, criteria };
    }
    if (Array.isArray(raw.pivots))
        extras.pivots = raw.pivots.filter(pv => pv && typeof pv === 'object' &&
            typeof pv.source === 'string').map(pv => ({
            source: pv.source as string, rowField: String(pv.rowField || ''),
            colField: String(pv.colField || ''), valueField: String(pv.valueField || ''),
            agg: ['sum','count','avg','min','max'].includes(pv.agg as string) ? pv.agg as string : 'sum',
            outputSheet: String(pv.outputSheet || '') }));
    return extras;
}
function validateSheetData(data: RawSheetData): ValidatedData {
    if (!data || typeof data !== 'object' || Array.isArray(data))
        throw new Error('File does not contain a spreadsheet object');
    if (data.format !== undefined && data.format !== 'jsheet')
        throw new Error('Unknown file format: ' + data.format);
    if (data.format === 'jsheet' && typeof data.version === 'number' && data.version > 2)
        throw new Error('Unsupported jsheet version: ' + data.version);
    const fileName = typeof data.fileName === 'string' ? data.fileName : null;
    let rawSheets: RawSheet[];
    if (Array.isArray(data.sheets)) {
        if (!data.sheets.length) throw new Error('"sheets" is empty');
        rawSheets = data.sheets;
    } else if (data.cells !== undefined) {
        if (!data.cells || typeof data.cells !== 'object' || Array.isArray(data.cells))
            throw new Error('"cells" is not an object');
        if (data.charts !== undefined && !Array.isArray(data.charts))
            throw new Error('"charts" is not an array');
        rawSheets = [{ name: 'Sheet1', cells: data.cells,
                       charts: data.charts || [], colWidths: data.colWidths }];
    } else {
        rawSheets = [{ name: 'Sheet1', cells: data as unknown as Record<string, RawCellEntry>, charts: [] }]; // legacy map
    }
    const cleanSheets: ValidatedSheet[] = [];
    const usedNames = new Set<string>();
    for (const rawSheet of rawSheets) {
        if (!rawSheet || typeof rawSheet !== 'object') continue;
        let name = typeof rawSheet.name === 'string' && rawSheet.name.trim()
            ? rawSheet.name.trim() : 'Sheet' + (cleanSheets.length + 1);
        if (sheetNameProblem(name, -1) &&
            !/already exists/.test(sheetNameProblem(name, -1) as string))
            name = name.replace(/[\[\]:*?\/\\!]/g, ' ').trim() || 'Sheet';
        if (usedNames.has(name.toLowerCase())) {
            let n = 2;
            while (usedNames.has((name + ' ' + n).toLowerCase())) n++;
            name = name + ' ' + n;
        }
        usedNames.add(name.toLowerCase());
        const rawCells = (rawSheet.cells && typeof rawSheet.cells === 'object' &&
                          !Array.isArray(rawSheet.cells)) ? rawSheet.cells : {};
        const cleanCells: Record<string, SerializedCell> = {};
        for (const ref in rawCells) {
            const pos = parseCellRef(ref);
            if (!pos) continue; // ignore refs outside the grid
            const entry = rawCells[ref];
            if (!entry || typeof entry !== 'object') continue;
            let value = entry.value;
            if (value === null || value === undefined) value = '';
            else if (typeof value === 'number' || typeof value === 'boolean') value = String(value);
            else if (typeof value !== 'string') continue;
            const format: CellFormat = {};
            if (entry.format && typeof entry.format === 'object' && !Array.isArray(entry.format)) {
                for (const prop of FORMAT_PROPS) {
                    const fv = entry.format[prop];
                    if (typeof fv === 'string') format[prop] = fv;
                }
            }
            cleanCells[getCellRef(pos.row, pos.col)] = { value: value as string, format };
        }
        const cleanCharts: SheetChart[] = [];
        const rawCharts = Array.isArray(rawSheet.charts) ? rawSheet.charts : [];
        for (const c of rawCharts) {
            if (!c || typeof c !== 'object') continue;
            if (['line', 'bar', 'pie'].indexOf(c.type as string) === -1) continue;
            const title = typeof c.title === 'string' ? c.title : '';
            if (typeof c.range === 'string' && parseRangeString(c.range, cleanSheets)) {
                cleanCharts.push({ id: ++chartSeq, type: c.type as string,
                    range: normalizeRangeString(c.range),
                    categoriesRange: (typeof c.categoriesRange === 'string' &&
                        parseRangeString(c.categoriesRange, cleanSheets))
                        ? normalizeRangeString(c.categoriesRange) : null,
                    title });
            } else if (c.data && Array.isArray(c.data.labels) && Array.isArray(c.data.values)) {
                cleanCharts.push({ id: ++chartSeq, type: c.type as string, range: null, title,
                    data: { labels: c.data.labels.map(String),
                            values: c.data.values.map(v => parseFloat(String(v)) || 0) } });
            }
        }
        const widths: number[] = new Array(COLS).fill(DEFAULT_COL_WIDTH);
        if (Array.isArray(rawSheet.colWidths)) {
            for (let i = 0; i < Math.min(COLS, rawSheet.colWidths.length); i++) {
                const w = parseFloat(String(rawSheet.colWidths[i]));
                if (isFinite(w)) widths[i] = Math.max(30, Math.min(600, w));
            }
        }
        cleanSheets.push(Object.assign({ name, cells: cleanCells, charts: cleanCharts,
                           colWidths: widths }, cleanSheetExtras(rawSheet)));
    }
    if (!cleanSheets.length) throw new Error('File contains no sheets');
    let activeSheet = parseInt(String(data.activeSheet), 10);
    if (!isFinite(activeSheet)) activeSheet = 0;
    activeSheet = Math.max(0, Math.min(cleanSheets.length - 1, activeSheet));
    const cleanNamed: Record<string, string> = {};
    if (data.namedRanges && typeof data.namedRanges === 'object') {
        for (const k in data.namedRanges) {
            const nm = String(k).toUpperCase();
            const rangeStr = data.namedRanges[k];
            if (/^[A-Z_][A-Z0-9_]*$/.test(nm) &&
                typeof rangeStr === 'string' &&
                parseRangeString(rangeStr, cleanSheets))
                cleanNamed[nm] = normalizeRangeString(rangeStr);
        }
    }
    return { sheets: cleanSheets, activeSheet, fileName, namedRanges: cleanNamed,
             cells: cleanSheets[0].cells, charts: cleanSheets[0].charts,
             colWidths: cleanSheets[0].colWidths };
}

function loadStateData(data: LoadData) {
    // Accept validateSheetData output, or a bare {cells,charts,colWidths}.
    const rawSheets = Array.isArray(data.sheets) ? data.sheets
        : [{ name: 'Sheet1', cells: data.cells || {},
             charts: data.charts || [], colWidths: data.colWidths }];
    sheets = rawSheets.map(rawSheet => {
        const sheet = makeSheet(rawSheet.name || 'Sheet1');
        for (const ref in rawSheet.cells) {
            const entry = rawSheet.cells[ref];
            sheet.cells[ref] = { value: entry.value, display: '',
                format: Object.assign({}, entry.format) };
            maybeAutoDateFormat(sheet.cells[ref]);
            if (typeof entry.value !== 'string' || entry.value.charAt(0) !== '=')
                sheet.cells[ref].display = displayForRaw(entry.value);
        }
        sheet.charts = rawSheet.charts || [];
        sheet.colWidths = rawSheet.colWidths ||
            new Array(COLS).fill(DEFAULT_COL_WIDTH);
        Object.assign(sheet, cleanSheetExtras(rawSheet));
        return sheet;
    });
    namedRanges = (data.namedRanges && typeof data.namedRanges === 'object')
        ? Object.assign({}, data.namedRanges) : {};
    activeSheetIndex = Math.max(0, Math.min(sheets.length - 1,
                                            data.activeSheet || 0));
    cells = sheets[activeSheetIndex].cells;
    charts = sheets[activeSheetIndex].charts;
    colWidths = sheets[activeSheetIndex].colWidths;
    if (data.fileName) currentFileName = data.fileName;
    applyColWidths();
    renderAllCells();
    renderCharts();
    renderSheetTabs();
    recalculateAll();
    if (selectedCell) selectCell(selectedCell.row, selectedCell.col, false);
}

function sheetIsEmpty(sheet?: Sheet) {
    const target = sheet || sheets[activeSheetIndex];
    syncActiveSheet();
    for (const ref in target.cells) if (target.cells[ref].value !== '') return false;
    return target.charts.length === 0;
}
function workbookIsEmpty() {
    syncActiveSheet();
    return sheets.every(sheet => sheetIsEmpty(sheet));
}

function markDirty() {
    dirty = true;
    if (TEST_MODE) { dirty = false; return; }
    if (autosaveTimer) clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(autosave, 300);
}
function autosave() {
    try {
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(serializeState()));
        dirty = false;
    } catch { /* dirty stays true: beforeunload will warn */ }
}
function restoreAutosave() {
    if (TEST_MODE) return false;
    try {
        const raw = localStorage.getItem(AUTOSAVE_KEY);
        if (!raw) return false;
        loadStateData(validateSheetData(JSON.parse(raw)));
        return true;
    } catch {
        return false;
    }
}

/* ============================================================
   Rendering + selection
   ============================================================ */
function cellTd(row: number, col: number): SheetTd | null {
    if (cellTdCache) return cellTdCache[row][col];
    return document.querySelector('td[data-row="' + row + '"][data-col="' + col + '"]') as SheetTd | null;
}
/* Updates the existing display div in place (never replaces the node),
   so delegated table handlers keep working on every cell. */
/* ============================================================
   Merges, freeze panes, conditional formatting, AutoFilter,
   named ranges, pivot tables.
   ============================================================ */
function boundsOverlap(a: Bounds, b: Bounds) {
    return a.startRow <= b.endRow && b.startRow <= a.endRow &&
           a.startCol <= b.endCol && b.startCol <= a.endCol;
}
function mergeCells(bounds: Bounds, sheet?: Sheet) {
    sheet = sheetExtras(sheet || curSheet());
    const b = cleanBounds(bounds);
    if (!b || (b.startRow === b.endRow && b.startCol === b.endCol))
        throw new Error('Select at least two cells to merge');
    if (sheet.merges.some(m => boundsOverlap(m, b)))
        throw new Error('Selection overlaps an existing merged range');
    sheet.merges.push(b);
    return b;
}
function unmergeCells(bounds: Bounds, sheet?: Sheet) {
    sheet = sheetExtras(sheet || curSheet());
    const before = sheet.merges.length;
    sheet.merges = sheet.merges.filter(m => !boundsOverlap(m, bounds));
    return before - sheet.merges.length;
}
function mergeAt(row: number, col: number, sheet?: Sheet) {
    sheet = sheetExtras(sheet || curSheet());
    return sheet.merges.find(m => row >= m.startRow && row <= m.endRow &&
                                  col >= m.startCol && col <= m.endCol) || null;
}
function setFreeze(rows: number, cols: number, sheet?: Sheet) {
    sheet = sheetExtras(sheet || curSheet());
    sheet.freeze = { rows: Math.max(0, Math.min(ROWS - 1, rows | 0)),
                     cols: Math.max(0, Math.min(COLS - 1, cols | 0)) };
    return sheet.freeze;
}
function cleanHexColor(v: unknown, fallback: string): string {
    return (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v))
        ? v.toLowerCase() : fallback;
}
function parseHexColor(v: unknown): number[] | null {
    const m = /^#([0-9a-fA-F]{6})$/.exec(String(v || ''));
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mixColors(c1: string, c2: string, t: number) {
    const a = parseHexColor(c1), b = parseHexColor(c2);
    if (!a || !b) return c1;
    const ch = (i: number) => Math.round(a[i] + (b[i] - a[i]) *
        Math.max(0, Math.min(1, t))).toString(16).padStart(2, '0');
    return '#' + ch(0) + ch(1) + ch(2);
}
/* Numeric min/max over a conditional-format rule's range. */
function condRangeStats(rule: CondRule, sheet?: Sheet) {
    sheet = sheet || curSheet();
    let min = Infinity, max = -Infinity;
    for (let r = rule.range.startRow; r <= rule.range.endRow; r++)
        for (let c = rule.range.startCol; c <= rule.range.endCol; c++) {
            const cell = sheet.cells[getCellRef(r, c)];
            const v = cell ? cell.display : null;
            if (typeof v === 'number' && isFinite(v)) {
                if (v < min) min = v;
                if (v > max) max = v;
            }
        }
    return isFinite(min) ? { min, max } : null;
}
function colorScaleColor(rule: CondRule, value: CellValue, stats: { min: number; max: number } | null) {
    if (typeof value !== 'number' || !isFinite(value) || !stats)
        return null;
    const span = stats.max - stats.min;
    const t = span === 0 ? 0.5
        : Math.max(0, Math.min(1, (value - stats.min) / span));
    const minC = rule.minColor || '#f8696b';
    const maxC = rule.maxColor || '#63be7b';
    if (rule.midColor)
        return t < 0.5 ? mixColors(minC, rule.midColor, t * 2)
                       : mixColors(rule.midColor, maxC, (t - 0.5) * 2);
    return mixColors(minC, maxC, t);
}
function dataBarFraction(_rule: CondRule, value: CellValue, stats: { min: number; max: number } | null) {
    if (typeof value !== 'number' || !isFinite(value) || !stats)
        return null;
    const lo = Math.min(0, stats.min), hi = Math.max(0, stats.max);
    if (hi === lo) return 0;
    return Math.max(0, Math.min(1, (value - lo) / (hi - lo)));
}
/* Colour-scale background / data-bar for one cell, or null. */
function condVisualFor(row: number, col: number, value: CellValue, sheet?: Sheet): CondVisual | null {
    const extras = sheetExtras(sheet || curSheet());
    let visual: CondVisual | null = null;
    for (const rule of extras.condFormats) {
        const r = rule.range;
        if (row < r.startRow || row > r.endRow ||
            col < r.startCol || col > r.endCol) continue;
        if (rule.op === 'colorscale') {
            const bg = colorScaleColor(rule, value,
                condRangeStats(rule, sheet || curSheet()));
            if (bg) visual = { backgroundColor: bg };
        } else if (rule.op === 'databar') {
            const frac = dataBarFraction(rule, value,
                condRangeStats(rule, sheet || curSheet()));
            if (frac !== null)
                visual = { barFraction: frac,
                           barColor: rule.barColor || '#638ec6' };
        }
    }
    return visual;
}
function condFormatMatches(rule: CondMatchRule, value: CellValue) {
    const num = (v: CellValue | undefined) => (typeof v === 'number' ? v : parseFloat(String(v)));
    const a = num(value), b = num(rule.value), c = num(rule.value2);
    switch (rule.op) {
        case '>': return isFinite(a) && isFinite(b) && a > b;
        case '<': return isFinite(a) && isFinite(b) && a < b;
        case '>=': return isFinite(a) && isFinite(b) && a >= b;
        case '<=': return isFinite(a) && isFinite(b) && a <= b;
        case '=': return String(value) === String(rule.value) || (isFinite(a) && a === b);
        case '<>': return String(value) !== String(rule.value);
        case 'between': return isFinite(a) && a >= Math.min(b, c) && a <= Math.max(b, c);
        case 'contains':
            return String(value).toLowerCase().includes(String(rule.value).toLowerCase());
        default: return false;
    }
}
function condStyleFor(row: number, col: number, value: CellValue, sheet?: Sheet): CondStyle | null {
    sheet = sheetExtras(sheet || curSheet());
    let style: CondStyle | null = null;
    for (const rule of sheet.condFormats) {
        const r = rule.range;
        if (row >= r.startRow && row <= r.endRow &&
            col >= r.startCol && col <= r.endCol &&
            condFormatMatches(rule, value))
            style = Object.assign({}, style, rule.style); // later rules win
    }
    return style;
}
function filterHiddenRows(sheet?: Sheet, sheetIndex?: number) {
    sheet = sheetExtras(sheet || curSheet());
    const hidden = new Set<number>();
    if (!sheet.filter) return hidden;
    const { range, criteria } = sheet.filter;
    const si = sheetIndex === undefined ? sheets.indexOf(sheet) : sheetIndex;
    for (let r = range.startRow + 1; r <= range.endRow; r++) {
        for (const colKey in criteria) {
            const col = parseInt(colKey, 10);
            let v: CellValue;
            try { v = cellTypedValue(getCellRef(r, col), si); }
            catch { v = sheet.cells[getCellRef(r, col)].display; }
            if (v === null || v === undefined) v = '';
            if (!condFormatMatches(criteria[colKey], v)) { hidden.add(r); break; }
        }
    }
    return hidden;
}
function defineNamedRange(name: unknown, rangeStr: string) {
    const nm = String(name || '').trim().toUpperCase();
    if (!/^[A-Z_][A-Z0-9_]*$/.test(nm))
        throw new Error('Name must start with a letter/underscore and contain only letters, digits, underscores');
    if (/^[A-Z]{1,3}[0-9]+$/.test(nm))
        throw new Error('Name must not look like a cell reference (e.g. A1)');
    if (['TRUE','FALSE'].includes(nm)) throw new Error('Reserved name');
    const b = parseRangeString(rangeStr);
    if (!b || b.sheetIndex === -1) throw new Error('Invalid range: ' + rangeStr);
    namedRanges[nm] = normalizeRangeString(
        (b.sheetName ? qualifySheetName(b.sheetName) + '!' : '') +
        getCellRef(b.startRow, b.startCol) + ':' + getCellRef(b.endRow, b.endCol));
    return namedRanges[nm];
}
/* Pivot: source range with heading row; group by rowField (and
   optionally colField), aggregate valueField. Returns a grid of
   display values (strings/numbers) including headings + totals. */
function computePivot(sheet: Sheet, sourceBounds: Bounds, rowField: string, colField: string, valueField: string, agg: string) {
    const b = sourceBounds;
    const head: string[] = [];
    for (let c = b.startCol; c <= b.endCol; c++)
        head.push(String(sheet.cells[getCellRef(b.startRow, c)].display ?? ''));
    const colOf = (f: string) => head.findIndex(h => h.toLowerCase() === String(f).toLowerCase());
    const ri = colOf(rowField), ci = colField ? colOf(colField) : -1,
          vi = colOf(valueField);
    if (ri === -1) throw new Error('No field "' + rowField + '" in ' + head.join(', '));
    if (colField && ci === -1) throw new Error('No field "' + colField + '"');
    if (agg !== 'count' && vi === -1) throw new Error('No field "' + valueField + '"');
    const si = sheets.indexOf(sheet);
    const cellVal = (r: number, c: number): CellValue => {
        try { return cellTypedValue(getCellRef(r, b.startCol + c), si); }
        catch { return sheet.cells[getCellRef(r, b.startCol + c)].display; }
    };
    const rowKeys: string[] = [], colKeys: string[] = [], buckets = new Map<string, number[]>();
    for (let r = b.startRow + 1; r <= b.endRow; r++) {
        const rk = String(cellVal(r, ri) ?? '');
        const ck = ci === -1 ? '' : String(cellVal(r, ci) ?? '');
        if (rk === '' && ck === '') continue;
        if (!rowKeys.includes(rk)) rowKeys.push(rk);
        if (!colKeys.includes(ck)) colKeys.push(ck);
        const key = rk + '\u0000' + ck;
        if (!buckets.has(key)) buckets.set(key, []);
        const v = vi === -1 ? 1 : cellVal(r, vi);
        buckets.get(key)!.push(typeof v === 'number' ? v : parseFloat(String(v)));
    }
    const byCodeUnit = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
    rowKeys.sort(byCodeUnit); colKeys.sort(byCodeUnit);
    const aggregate = (vals: number[] | undefined) => {
        const nums = (vals || []).filter(isFinite);
        switch (agg) {
            case 'count': return (vals || []).length;
            case 'avg': return nums.length ? nums.reduce((a, x) => a + x, 0) / nums.length : '';
            case 'min': return nums.length ? Math.min(...nums) : '';
            case 'max': return nums.length ? Math.max(...nums) : '';
            default: return nums.reduce((a, x) => a + x, 0);
        }
    };
    const grid: (string | number)[][] = [[rowField + (ci === -1 ? '' : ' \\ ' + colField),
                   ...colKeys.map(k => k === '' ? agg + ' of ' + valueField : k),
                   'Total']];
    for (const rk of rowKeys) {
        const row: (string | number)[] = [rk];
        const all: number[] = [];
        for (const ck of colKeys) {
            const vals = buckets.get(rk + '\u0000' + ck) || [];
            all.push(...vals);
            row.push(vals.length ? aggregate(vals) : '');
        }
        row.push(aggregate(all));
        grid.push(row);
    }
    const totalRow: (string | number)[] = ['Total'];
    const grand: number[] = [];
    for (const ck of colKeys) {
        const vals: number[] = [];
        for (const rk of rowKeys) vals.push(...(buckets.get(rk + '\u0000' + ck) || []));
        grand.push(...vals);
        totalRow.push(aggregate(vals));
    }
    totalRow.push(aggregate(grand));
    grid.push(totalRow);
    return grid;
}
function refreshPivot(pivot: SheetPivot, sourceSheet: Sheet) {
    const b = parseRangeString(pivot.source, null, sheets.indexOf(sourceSheet));
    if (!b || b.sheetIndex === -1) throw new Error('Pivot source not found: ' + pivot.source);
    const srcSheet = sheets[b.sheetIndex];
    const grid = computePivot(srcSheet, b, pivot.rowField, pivot.colField,
                              pivot.valueField, pivot.agg);
    let outIdx = findSheetIndex(pivot.outputSheet);
    if (outIdx === -1) {
        const out = makeSheet(uniqueSheetName(pivot.outputSheet || 'Pivot'));
        sheets.push(out);
        outIdx = sheets.length - 1;
        pivot.outputSheet = out.name;
    }
    const out = sheets[outIdx];
    out.cells = blankGrid();
    grid.forEach((row, r) => row.forEach((v, c) => {
        if (r < ROWS && c < COLS) {
            const cell = out.cells[getCellRef(r, c)];
            cell.value = v === '' ? '' : String(v);
            cell.display = typeof v === 'number' ? v : v;
            if (r === 0 || c === 0 || r === grid.length - 1)
                cell.format = { fontWeight: 'bold' };
        }
    }));
    sheetExtras(out).pivots = [Object.assign({}, pivot)];
    return outIdx;
}
/* Shift merges/filter/cond-format ranges on row/col insert/delete. */
function shiftSheetExtras(axis: string, index: number, delta: number) {
    const sheet = sheetExtras(curSheet());
    const shiftBounds = (b: Bounds) => {
        const lo: 'startRow' | 'startCol' = axis === 'row' ? 'startRow' : 'startCol';
        const hi: 'endRow' | 'endCol' = axis === 'row' ? 'endRow' : 'endCol';
        if (delta > 0) {
            if (b[lo] >= index) b[lo] += delta;
            if (b[hi] >= index) b[hi] += delta;
        } else {
            if (b[lo] > index) b[lo] += delta;
            if (b[hi] >= index) b[hi] += delta;
        }
        return b[hi] >= b[lo];
    };
    sheet.merges = sheet.merges.filter(shiftBounds);
    sheet.condFormats = sheet.condFormats.filter(r => shiftBounds(r.range));
    if (sheet.filter && !shiftBounds(sheet.filter.range)) sheet.filter = null;
    if (axis === 'row' && delta > 0 && sheet.freeze.rows > index) sheet.freeze.rows++;
    if (axis === 'col' && delta > 0 && sheet.freeze.cols > index) sheet.freeze.cols++;
}
/* DOM application: merges/freeze/filter (called after renderAllCells). */
function applySheetExtrasToDOM() {
    if (!cellTdCache) return;
    const sheet = sheetExtras(curSheet());
    const hidden = filterHiddenRows(sheet, activeSheetIndex);
    for (let r = 0; r < ROWS; r++) {
        const tr = cellTdCache[r][0] && cellTdCache[r][0]!.parentNode as HTMLElement | null;
        if (tr) tr.style.display = hidden.has(r) ? 'none' : '';
        for (let c = 0; c < COLS; c++) {
            const td = cellTdCache[r][c];
            if (!td) continue;
            td.style.display = '';
            td.colSpan = 1; td.rowSpan = 1;
            td.style.position = ''; td.style.top = ''; td.style.left = '';
            td.style.zIndex = ''; td.style.background = '';
        }
    }
    for (const m of sheet.merges) {
        const td = cellTdCache[m.startRow][m.startCol];
        if (td) {
            td.colSpan = m.endCol - m.startCol + 1;
            td.rowSpan = m.endRow - m.startRow + 1;
        }
        for (let r = m.startRow; r <= m.endRow; r++)
            for (let c = m.startCol; c <= m.endCol; c++)
                if ((r !== m.startRow || c !== m.startCol) && cellTdCache[r][c])
                    cellTdCache[r][c]!.style.display = 'none';
    }
    const headerH = 35, rowH = 31, rowHeaderW = 46;
    for (let r = 0; r < sheet.freeze.rows; r++)
        for (let c = 0; c < COLS; c++) {
            const td = cellTdCache[r][c];
            if (!td || td.style.display === 'none') continue;
            td.style.position = 'sticky';
            td.style.top = (headerH + r * rowH) + 'px';
            td.style.zIndex = '4';
            td.style.background = '#fdfefe';
        }
    for (let c = 0; c < sheet.freeze.cols; c++) {
        const left = rowHeaderW + colWidths.slice(0, c)
            .reduce((a, w) => a + (w || DEFAULT_COL_WIDTH), 0);
        for (let r = 0; r < ROWS; r++) {
            const td = cellTdCache[r][c];
            if (!td || td.style.display === 'none') continue;
            td.style.position = 'sticky';
            td.style.left = left + 'px';
            if (r >= sheet.freeze.rows) td.style.zIndex = '3';
            td.style.background = '#fdfefe';
        }
    }
    if (sheet.filter) {
        const { range, criteria } = sheet.filter;
        for (let c = range.startCol; c <= range.endCol; c++) {
            const td = cellTdCache[range.startRow][c];
            const div = td && td._displayDiv;
            if (div && !/ [▽▼]$/.test(div.textContent as string))
                div.textContent += criteria[c] ? ' ▼' : ' ▽';
        }
    }
}
/* ---- toolbar actions (prompt-based, like other dialogs) ---- */
function afterExtrasChange(msg?: string) {
    renderAllCells(); recalculateAll(); renderSheetTabs(); markDirty();
    if (msg) setStatus(msg);
}
function mergeSelection() {
    const b = selectionBounds(); if (!b) return;
    try { pushUndo(); mergeCells(b); afterExtrasChange('Merged ' +
        getCellRef(b.startRow, b.startCol) + ':' + getCellRef(b.endRow, b.endCol)); }
    catch (e) { setStatus((e as Error).message); }
}
function unmergeSelection() {
    const b = selectionBounds(); if (!b) return;
    pushUndo();
    const n = unmergeCells(b);
    afterExtrasChange(n ? 'Unmerged' : 'No merged range in selection');
}
function freezeAtSelection() {
    if (!selectedCell) return;
    pushUndo();
    const f = setFreeze(selectedCell.row, selectedCell.col);
    afterExtrasChange(f.rows || f.cols
        ? 'Frozen ' + f.rows + ' row(s), ' + f.cols + ' column(s)'
        : 'Freeze cleared');
}
function toggleAutoFilter() {
    const sheet = sheetExtras(curSheet());
    pushUndo();
    if (sheet.filter) { sheet.filter = null; afterExtrasChange('Filter removed'); return; }
    const b = selectionBounds(); if (!b) return;
    sheet.filter = { range: Object.assign({}, b), criteria: {} };
    afterExtrasChange('AutoFilter on — use Filter… to set a criterion');
}
function setFilterCriteria() {
    const sheet = sheetExtras(curSheet());
    if (!sheet.filter) { setStatus('Turn Filter on first'); return; }
    if (!selectedCell) return;
    const col = selectedCell.col;
    const head = cells[getCellRef(sheet.filter.range.startRow, col)].display;
    const input = prompt('Filter "' + head + '" — e.g. >10, =Ada, contains:son, <>0 (blank clears):', '');
    if (input === null) return;
    pushUndo();
    const text = input.trim();
    if (!text) delete sheet.filter.criteria[col];
    else {
        const m = text.match(/^(contains:)?\s*(>=|<=|<>|=|>|<)?\s*(.*)$/i);
        const op = m![1] ? 'contains' : (m![2] || '=');
        const raw = m![3];
        sheet.filter.criteria[col] = { op, value: isFinite(parseFloat(raw)) && raw !== '' ? parseFloat(raw) : raw };
    }
    afterExtrasChange('Filter applied: ' + filterHiddenRows(sheet).size + ' row(s) hidden');
}
function addConditionalFormat() {
    const b = selectionBounds(); if (!b) return;
    const cond = prompt('Condition — e.g. >100, <0, between 10 and 20, contains:late, =done, colorscale, databar:', '>100');
    if (cond === null) return;
    if (/^\s*colorscale\s*$/i.test(cond) || /^\s*databar\s*$/i.test(cond)) {
        pushUndo();
        const isScale = /colorscale/i.test(cond);
        sheetExtras(curSheet()).condFormats.push(isScale
            ? { range: Object.assign({}, b), op: 'colorscale',
                minColor: '#f8696b', midColor: '#ffeb84',
                maxColor: '#63be7b', style: {} }
            : { range: Object.assign({}, b), op: 'databar',
                barColor: '#638ec6', style: {} });
        afterExtrasChange(isScale ? 'Colour scale added' : 'Data bars added');
        return;
    }
    const colour = prompt('Background colour (name or #hex):', '#f9e79f');
    if (colour === null) return;
    let rule: { op: string; value: string | number; value2?: string | number } | null = null;
    const between = cond.trim().match(/^between\s+(\S+)\s+and\s+(\S+)$/i);
    const contains = cond.trim().match(/^contains:(.*)$/i);
    const cmp = cond.trim().match(/^(>=|<=|<>|=|>|<)\s*(.*)$/);
    if (between) rule = { op:'between', value: parseFloat(between[1]), value2: parseFloat(between[2]) };
    else if (contains) rule = { op:'contains', value: contains[1] };
    else if (cmp) rule = { op: cmp[1], value: isFinite(parseFloat(cmp[2])) ? parseFloat(cmp[2]) : cmp[2] };
    if (!rule) { setStatus('Could not parse condition'); return; }
    pushUndo();
    sheetExtras(curSheet()).condFormats.push(Object.assign(
        { range: Object.assign({}, b), style: { backgroundColor: colour } }, rule));
    afterExtrasChange('Conditional format added');
}
function defineNamedRangeUI() {
    const b = selectionBounds(); if (!b) return;
    const rangeStr = qualifySheetName(curSheet().name) + '!' +
        getCellRef(b.startRow, b.startCol) + ':' + getCellRef(b.endRow, b.endCol);
    const name = prompt('Name for ' + rangeStr + ' (use in formulas, e.g. =SUM(MyRange)):', '');
    if (!name) return;
    try {
        pushUndo();
        defineNamedRange(name, rangeStr);
        afterExtrasChange('Named ' + name.toUpperCase() + ' = ' + namedRanges[name.toUpperCase()]);
    } catch (e) { setStatus((e as Error).message); }
}
function createPivot() {
    const b = selectionBounds(); if (!b) return;
    const heads: string[] = [];
    for (let c = b.startCol; c <= b.endCol; c++)
        heads.push(String(cells[getCellRef(b.startRow, c)].display ?? ''));
    const rowField = prompt('Pivot rows field (' + heads.join(', ') + '):', heads[0] || '');
    if (!rowField) return;
    const colField = prompt('Pivot columns field (blank for none):', '');
    if (colField === null) return;
    const valueField = prompt('Value field (' + heads.join(', ') + '):', heads[heads.length - 1] || '');
    if (!valueField) return;
    const agg = prompt('Aggregation: sum, count, avg, min, max', 'sum');
    if (!agg) return;
    const pivot = { source: qualifySheetName(curSheet().name) + '!' +
            getCellRef(b.startRow, b.startCol) + ':' + getCellRef(b.endRow, b.endCol),
        rowField, colField: colField.trim(), valueField,
        agg: agg.trim().toLowerCase(), outputSheet: 'Pivot' };
    try {
        pushUndo();
        const outIdx = refreshPivot(pivot, curSheet());
        activateSheet(outIdx);
        markDirty();
        setStatus('Pivot created on ' + sheets[outIdx].name +
            ' (re-run Pivot on the source to refresh)');
    } catch (e) { setStatus('Pivot: ' + (e as Error).message); }
}
function renderCell(row: number, col: number) {
    const td = cellTd(row, col);
    if (!td) return;
    let div = td._displayDiv;
    if (!div || div.parentNode !== td) {
        td.innerHTML = '';
        div = document.createElement('div');
        div.className = 'cell-display';
        td.appendChild(div);
        td._displayDiv = div;
    }
    const cell = cells[getCellRef(row, col)] || blankCell();
    div.textContent = displayToString(cell.display, cell.format);
    const f = cell.format || {};
    div.style.fontFamily = f.fontFamily || '';
    div.style.fontSize = f.fontSize || '';
    div.style.fontWeight = f.fontWeight || '';
    div.style.fontStyle = f.fontStyle || '';
    div.style.textDecoration = f.textDecoration || '';
    div.style.color = f.color || '';
    div.style.backgroundColor = f.backgroundColor || '';
    div.style.whiteSpace = f.whiteSpace || 'nowrap';
    div.style.wordBreak = f.whiteSpace === 'normal' ? 'break-word' : '';
    div.style.textAlign = f.textAlign ||
        (typeof cell.display === 'number' ? 'right' : 'left');
    const cond = condStyleFor(row, col, cell.display);
    if (cond) {
        if (cond.backgroundColor) div.style.backgroundColor = cond.backgroundColor;
        if (cond.color) div.style.color = cond.color;
        if (cond.fontWeight) div.style.fontWeight = cond.fontWeight;
    }
    const visual = condVisualFor(row, col, cell.display);
    if (visual && visual.backgroundColor)
        div.style.backgroundColor = visual.backgroundColor;
    if (visual && visual.barFraction !== undefined) {
        const pct = Math.round(visual.barFraction * 100);
        div.style.backgroundImage = 'linear-gradient(to right, ' +
            visual.barColor + ' ' + pct + '%, transparent ' + pct + '%)';
    } else {
        div.style.backgroundImage = '';
    }
}
function renderAllCells() {
    for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++) renderCell(r, c);
    applySheetExtrasToDOM();
}
function applyColWidths() {
    if (!colElCache) return;
    colElCache.forEach((colEl, i) => {
        colEl!.style.width = (colWidths[i] || DEFAULT_COL_WIDTH) + 'px';
    });
}

function selectionBounds(): Bounds | null {
    if (selectedRange) return selectedRange;
    if (!selectedCell) return null;
    return { startRow: selectedCell.row, endRow: selectedCell.row,
             startCol: selectedCell.col, endCol: selectedCell.col };
}
function selectCell(row: number, col: number, shiftKey?: boolean) {
    row = Math.max(0, Math.min(ROWS - 1, row));
    col = Math.max(0, Math.min(COLS - 1, col));
    highlightedTds.forEach(td => {
        td.classList.remove('in-range'); td.classList.remove('selected');
    });
    highlightedTds = [];
    if (shiftKey && selectionStart) {
        selectedRange = {
            startRow: Math.min(selectionStart.row, row),
            endRow: Math.max(selectionStart.row, row),
            startCol: Math.min(selectionStart.col, col),
            endCol: Math.max(selectionStart.col, col)
        };
        if (selectedRange.startRow === selectedRange.endRow &&
            selectedRange.startCol === selectedRange.endCol) selectedRange = null;
    } else {
        selectedRange = null;
        selectionStart = { row, col };
    }
    selectedCell = { row, col };
    const b = selectionBounds() as Bounds;
    for (let r = b.startRow; r <= b.endRow; r++)
        for (let c = b.startCol; c <= b.endCol; c++) {
            const td = cellTd(r, c);
            if (!td) continue;
            if (selectedRange) td.classList.add('in-range');
            if (r === row && c === col) td.classList.add('selected');
            highlightedTds.push(td);
        }
    const refEl = document.getElementById('cellRef');
    const bar: LenaControl = document.getElementById('formulaBar') as LenaControl;
    if (refEl) {
        refEl.textContent = selectedRange
            ? getCellRef(b.startRow, b.startCol) + ':' + getCellRef(b.endRow, b.endCol)
            : getCellRef(row, col);
    }
    // Formula bar always shows/edits the active cell, range or not.
    if (bar && document.activeElement !== bar)
        bar.value = cells[getCellRef(row, col)].value || '';
    const td = cellTd(row, col);
    if (td && td.scrollIntoView) {
        try { td.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch { /* older engines */ }
    }
    syncToolbar();
    updateStatusBar();
}
function selectWholeColumn(col: number) {
    selectionStart = { row: 0, col };
    selectCell(ROWS - 1, col, true);
    selectedCell = { row: 0, col };
    const td = cellTd(0, col);
    if (td) td.classList.add('selected');
    syncToolbar(); updateStatusBar();
}
function selectWholeRow(row: number) {
    selectionStart = { row, col: 0 };
    selectCell(row, COLS - 1, true);
    selectedCell = { row, col: 0 };
    const td = cellTd(row, 0);
    if (td) td.classList.add('selected');
    syncToolbar(); updateStatusBar();
}

function setStatus(msg: string) {
    const el = document.getElementById('statusMsg');
    if (!el) return;
    el.textContent = msg || '';
    if (statusMsgTimer) clearTimeout(statusMsgTimer);
    if (msg) statusMsgTimer = setTimeout(() => { el.textContent = ''; }, 4000);
}
function updateStatusBar() {
    const el = document.getElementById('statusStats');
    if (!el || !selectedCell) return;
    const b = selectionBounds() as Bounds;
    let sum = 0, count = 0, countA = 0;
    for (let r = b.startRow; r <= b.endRow; r++)
        for (let c = b.startCol; c <= b.endCol; c++) {
            const ref = getCellRef(r, c);
            if (cells[ref].value !== '') countA++;
            try {
                const v = cellTypedValue(ref);
                if (typeof v === 'number') { sum += v; count++; }
            } catch { /* error cell: not numeric */ }
        }
    el.textContent = 'Sum: ' + (count ? trimNumber(sum) : '–') +
        '   Avg: ' + (count ? trimNumber(sum / count) : '–') +
        '   Count: ' + count + '   CountA: ' + countA;
}
function syncToolbar() {
    if (!selectedCell) return;
    const f = cells[getCellRef(selectedCell.row, selectedCell.col)].format || {};
    const setActive = (id: string, on: boolean) => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('active', !!on);
    };
    setActive('btnBold', f.fontWeight === 'bold');
    setActive('btnItalic', f.fontStyle === 'italic');
    setActive('btnUnderline', f.textDecoration === 'underline');
    setActive('btnAlignLeft', f.textAlign === 'left');
    setActive('btnAlignCenter', f.textAlign === 'center');
    setActive('btnAlignRight', f.textAlign === 'right');
    setActive('btnWrap', f.whiteSpace === 'normal');
    const fontSel: LenaControl = document.getElementById('fontSelect') as LenaControl;
    if (fontSel && f.fontFamily) fontSel.value = f.fontFamily;
    const sizeSel: LenaControl = document.getElementById('fontSizeSelect') as LenaControl;
    if (sizeSel && f.fontSize) sizeSel.value = f.fontSize;
    const nfSel: LenaControl = document.getElementById('numberFormatSelect') as LenaControl;
    if (nfSel) nfSel.value = f.numberFormat || '';
    const tc: LenaControl = document.getElementById('textColor') as LenaControl;
    if (tc && /^#[0-9a-fA-F]{6}$/.test(f.color || '')) tc.value = f.color as string;
    const bg: LenaControl = document.getElementById('bgColor') as LenaControl;
    if (bg && /^#[0-9a-fA-F]{6}$/.test(f.backgroundColor || '')) bg.value = f.backgroundColor as string;
}

/* ============================================================
   Editing
   ============================================================ */
/* Display value for a non-formula entry: numeric text becomes a number
   (so alignment/number formats apply), TRUE/FALSE a boolean. */
function displayForRaw(value: unknown): string | number | boolean {
    if (typeof value !== 'string') return value as string | number | boolean;
    const raw = value.trim();
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw)) return parseFloat(raw);
    if (/^TRUE$/i.test(raw)) return true;
    if (/^FALSE$/i.test(raw)) return false;
    const dateSerial = parseDateLiteral(raw);
    if (dateSerial !== null) return dateSerial;
    return value;
}
/* Give date entries a date format so the serial displays as a date:
   typed date literals, and =DATE()/=TODAY()/=NOW() formulas. An
   existing number format is never overridden. */
function maybeAutoDateFormat(cell: SheetCell) {
    if (!cell.format) cell.format = {};
    if (cell.format.numberFormat) return;
    const value = cell.value;
    if (typeof value !== 'string') return;
    const call = value.match(/^=\s*(DATE|TODAY|NOW)\s*\(/i);
    if (call) {
        // Only when the call is the whole formula (=TODAY()>x is a
        // boolean, not a date): its closing paren must end the string.
        let depth = 0, inString = false, whole = false;
        for (let i = value.indexOf('(', call[0].length - 1); i < value.length; i++) {
            const ch = value[i];
            if (inString) { if (ch === '"') inString = false; }
            else if (ch === '"') inString = true;
            else if (ch === '(') depth++;
            else if (ch === ')') {
                depth--;
                if (depth === 0) { whole = value.slice(i + 1).trim() === ''; break; }
            }
        }
        if (whole)
            cell.format.numberFormat = call[1].toUpperCase() === 'NOW'
                ? 'yyyy-mm-dd hh:mm' : 'yyyy-mm-dd';
    }
    else if (parseDateLiteral(value) !== null)
        cell.format.numberFormat = /[T ]\d{1,2}:\d{2}/.test(value.trim())
            ? 'yyyy-mm-dd hh:mm' : 'yyyy-mm-dd';
}
function setCellRaw(row: number, col: number, value: string) {
    const ref = getCellRef(row, col);
    if (!cells[ref]) cells[ref] = blankCell();
    cells[ref].value = value;
    maybeAutoDateFormat(cells[ref]);
    if (typeof value !== 'string' || value.charAt(0) !== '=')
        cells[ref].display = displayForRaw(value);
    renderCell(row, col);
}
function updateCellValue(row: number, col: number, value: string) {
    const ref = getCellRef(row, col);
    if (cells[ref] && cells[ref].value === value) { renderCell(row, col); return; }
    pushUndo();
    setCellRaw(row, col, value);
    recalculateAll();
    markDirty();
    const bar: LenaControl = document.getElementById('formulaBar') as LenaControl;
    if (bar && selectedCell && selectedCell.row === row && selectedCell.col === col &&
        document.activeElement !== bar) bar.value = value;
}
let activeEditor: { row: number; col: number; input: HTMLInputElement;
    commit: (moveRow: number, moveCol: number, reselect?: boolean) => void } | null = null; // single tap/click elsewhere commits first
function commitActiveEditor() { if (activeEditor) activeEditor.commit(0, 0, false); }
function editCell(row: number, col: number, initialValue?: string) {
    const td = cellTd(row, col);
    if (!td || td.querySelector('.cell-input')) return;
    selectCell(row, col, false);
    const ref = getCellRef(row, col);
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'cell-input';
    input.value = initialValue !== undefined ? initialValue : (cells[ref].value || '');
    td.innerHTML = '';
    td.appendChild(input);
    input.focus();
    if (initialValue === undefined) input.select();
    else input.setSelectionRange(input.value.length, input.value.length);
    let handled = false;
    const commit = (moveRow: number, moveCol: number, reselect = true) => {
        if (handled) return;
        handled = true;
        if (activeEditor && activeEditor.input === input) activeEditor = null;
        const value = input.value;
        renderCell(row, col); // restore display div before recalc renders
        updateCellValue(row, col, value);
        if (reselect) selectCell(row + moveRow, col + moveCol, false);
    };
    activeEditor = { row, col, input, commit };
    input.addEventListener('blur', () => commit(0, 0));
    input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); commit(e.shiftKey ? -1 : 1, 0); }
        else if (e.key === 'Tab') { e.preventDefault(); commit(0, e.shiftKey ? -1 : 1); }
        else if (e.key === 'Escape') {
            e.preventDefault();
            handled = true;
            if (activeEditor && activeEditor.input === input) activeEditor = null;
            renderCell(row, col);
            selectCell(row, col, false);
        }
    });
}
function clearSelectionContents() {
    const b = selectionBounds();
    if (!b) return;
    let any = false;
    for (let r = b.startRow; r <= b.endRow; r++)
        for (let c = b.startCol; c <= b.endCol; c++)
            if (cells[getCellRef(r, c)].value !== '') any = true;
    if (!any) return;
    pushUndo();
    for (let r = b.startRow; r <= b.endRow; r++)
        for (let c = b.startCol; c <= b.endCol; c++) setCellRaw(r, c, '');
    recalculateAll();
    markDirty();
}
function deleteCell() { clearSelectionContents(); hideContextMenu(); }

/* ============================================================
   Formatting
   ============================================================ */
function formatCell(property: string, value: string | null) {
    const b = selectionBounds();
    if (!b) return;
    const refs: string[] = [];
    for (let r = b.startRow; r <= b.endRow; r++)
        for (let c = b.startCol; c <= b.endCol; c++) refs.push(getCellRef(r, c));
    // Toggle properties unify the range: all on -> off, otherwise all on.
    const toggles: Record<string, string[]> = { fontWeight: ['bold', 'normal'], fontStyle: ['italic', 'normal'],
                      textDecoration: ['underline', 'none'] };
    let applyValue = value;
    if (toggles[property] && value === toggles[property][0]) {
        const allOn = refs.every(ref => cells[ref].format[property] === value);
        applyValue = allOn ? toggles[property][1] : value;
    }
    pushUndo();
    for (const ref of refs) {
        if (applyValue === '' || applyValue === null) delete cells[ref].format[property];
        else cells[ref].format[property] = applyValue;
        const pos = parseCellRef(ref) as CellPos;
        renderCell(pos.row, pos.col);
    }
    markDirty();
    syncToolbar();
}
function toggleWrap() {
    const b = selectionBounds();
    if (!b) return;
    const ref = getCellRef(b.startRow, b.startCol);
    formatCell('whiteSpace', cells[ref].format.whiteSpace === 'normal' ? 'nowrap' : 'normal');
}
function clearFormatting() {
    const b = selectionBounds();
    if (!b) return;
    pushUndo();
    for (let r = b.startRow; r <= b.endRow; r++)
        for (let c = b.startCol; c <= b.endCol; c++) {
            cells[getCellRef(r, c)].format = {};
            renderCell(r, c);
        }
    markDirty();
    syncToolbar();
    hideContextMenu();
}

/* ============================================================
   Clipboard (internal + system TSV), fill, sort
   ============================================================ */
function selectionTSV() {
    const b = selectionBounds() as Bounds;
    const lines: string[] = [];
    for (let r = b.startRow; r <= b.endRow; r++) {
        const rowVals: string[] = [];
        for (let c = b.startCol; c <= b.endCol; c++) {
            const cell = cells[getCellRef(r, c)];
            rowVals.push(displayToString(cell.display, null).replace(/[\t\r\n]+/g, ' '));
        }
        lines.push(rowVals.join('\t'));
    }
    return lines.join('\n');
}
function copyCell(cut?: boolean) {
    const b = selectionBounds();
    if (!b) return;
    const data: { value: string; format: CellFormat }[][] = [];
    for (let r = b.startRow; r <= b.endRow; r++) {
        const rowData: { value: string; format: CellFormat }[] = [];
        for (let c = b.startCol; c <= b.endCol; c++) {
            const cell = cells[getCellRef(r, c)];
            rowData.push({ value: cell.value, format: Object.assign({}, cell.format) });
        }
        data.push(rowData);
    }
    clipboard = { data, origin: { row: b.startRow, col: b.startCol },
                  sheetIndex: activeSheetIndex,
                  rows: data.length, cols: data[0].length, cut: !!cut,
                  isRange: b.startRow !== b.endRow || b.startCol !== b.endCol };
    lastCopiedTSV = selectionTSV();
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(lastCopiedTSV).catch(() => { /* internal copy still works */ });
    }
    setStatus((cut ? 'Cut ' : 'Copied ') +
        getCellRef(b.startRow, b.startCol) +
        (clipboard.isRange ? ':' + getCellRef(b.endRow, b.endCol) : ''));
    hideContextMenu();
}
function cutCell() { copyCell(true); }

function pasteInternal() {
    if (!clipboard || !selectedCell) return false;
    pushUndo();
    const targetRow = selectedCell.row, targetCol = selectedCell.col;
    let truncated = false;
    for (let r = 0; r < clipboard.rows; r++)
        for (let c = 0; c < clipboard.cols; c++) {
            const tr = targetRow + r, tc = targetCol + c;
            if (tr >= ROWS || tc >= COLS) { truncated = true; continue; }
            const src = clipboard.data[r][c];
            const dRow = tr - (clipboard.origin.row + r);
            const dCol = tc - (clipboard.origin.col + c);
            cells[getCellRef(tr, tc)].format = Object.assign({}, src.format);
            setCellRaw(tr, tc, adjustFormula(src.value, dRow, dCol));
        }
    if (clipboard.cut) {
        const originSheet = sheets[clipboard.sheetIndex];
        for (let r = 0; r < clipboard.rows; r++)
            for (let c = 0; c < clipboard.cols; c++) {
                const sr = clipboard.origin.row + r, sc = clipboard.origin.col + c;
                const inTarget = clipboard.sheetIndex === activeSheetIndex &&
                    sr >= targetRow && sr < targetRow + clipboard.rows &&
                    sc >= targetCol && sc < targetCol + clipboard.cols;
                if (!inTarget && originSheet) {
                    const originCell = originSheet.cells[getCellRef(sr, sc)];
                    originCell.format = {};
                    originCell.value = '';
                    originCell.display = '';
                }
            }
        clipboard = null;
    }
    recalculateAll();
    markDirty();
    if (truncated) setStatus('Paste truncated at sheet edge');
    return true;
}
function parseTSV(text: unknown) {
    const lines = String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    return lines.map(line => line.split('\t'));
}
function pasteTSV(text: string) {
    if (!selectedCell || !text) return false;
    const grid = parseTSV(text);
    if (!grid.length) return false;
    pushUndo();
    let truncated = false;
    grid.forEach((rowVals, r) => {
        rowVals.forEach((value, c) => {
            const tr = selectedCell!.row + r, tc = selectedCell!.col + c;
            if (tr >= ROWS || tc >= COLS) { truncated = true; return; }
            setCellRaw(tr, tc, value);
        });
    });
    recalculateAll();
    markDirty();
    if (truncated) setStatus('Paste truncated at sheet edge');
    return true;
}
/* Paste: prefer fresh system-clipboard TSV (from Excel/Sheets/editor);
   fall back to the internal clipboard (which carries formatting and
   relative-reference adjustment). */
async function pasteCell(textOverride?: string) {
    hideContextMenu();
    if (typeof textOverride === 'string') { pasteTSV(textOverride); return; }
    if (navigator.clipboard && navigator.clipboard.readText) {
        try {
            const text = await navigator.clipboard.readText();
            if (text && text !== lastCopiedTSV) { pasteTSV(text); return; }
            if (text && !clipboard) { pasteTSV(text); return; }
        } catch { /* permission denied: use internal clipboard */ }
    }
    if (!pasteInternal()) setStatus('Nothing to paste');
}

function fillDown() {
    const b = selectionBounds();
    if (!b) return;
    let srcRow = b.startRow, fromRow = b.startRow + 1;
    if (b.startRow === b.endRow) { // single row: fill from the row above
        if (b.startRow === 0) { setStatus('Select a range, or a cell below the value to fill down'); return; }
        srcRow = b.startRow - 1; fromRow = b.startRow;
    }
    pushUndo();
    for (let r = fromRow; r <= b.endRow; r++)
        for (let c = b.startCol; c <= b.endCol; c++) {
            const src = cells[getCellRef(srcRow, c)];
            cells[getCellRef(r, c)].format = Object.assign({}, src.format);
            setCellRaw(r, c, adjustFormula(src.value, r - srcRow, 0));
        }
    recalculateAll(); markDirty(); setStatus('Filled down');
}
function fillRight() {
    const b = selectionBounds();
    if (!b) return;
    let srcCol = b.startCol, fromCol = b.startCol + 1;
    if (b.startCol === b.endCol) {
        if (b.startCol === 0) { setStatus('Select a range, or a cell right of the value to fill right'); return; }
        srcCol = b.startCol - 1; fromCol = b.startCol;
    }
    pushUndo();
    for (let c = fromCol; c <= b.endCol; c++)
        for (let r = b.startRow; r <= b.endRow; r++) {
            const src = cells[getCellRef(r, srcCol)];
            cells[getCellRef(r, c)].format = Object.assign({}, src.format);
            setCellRaw(r, c, adjustFormula(src.value, 0, c - srcCol));
        }
    recalculateAll(); markDirty(); setStatus('Filled right');
}

function sortSelection(direction: number) {
    let b = selectionBounds();
    if (!b) return;
    if (b.endRow - b.startRow < 1) {
        // Single cell/row tapped: sort the contiguous data block in that
        // column (tablet users may not have dragged a range yet).
        const col = b.startCol; let top = b.startRow, bottom = b.startRow;
        const has = (r: number) => cells[getCellRef(r, col)] && cells[getCellRef(r, col)].value !== '';
        while (top > 0 && has(top - 1)) top--;
        while (bottom < ROWS - 1 && has(bottom + 1)) bottom++;
        if (bottom - top < 1) { setStatus('Select at least two rows to sort'); return; }
        selectionStart = { row: top, col };
        selectCell(bottom, col, true);
        b = selectionBounds() as Bounds;
    }
    // Sort by the column where the selection was anchored (usually the
    // first selected column), not the active end cell.
    const keyCol = (selectionStart && selectionStart.col >= b.startCol &&
                    selectionStart.col <= b.endCol) ? selectionStart.col : b.startCol;
    const rowsData: { rowCells: { value: string; format: CellFormat }[]; key: CellValue }[] = [];
    for (let r = b.startRow; r <= b.endRow; r++) {
        const rowCells: { value: string; format: CellFormat }[] = [];
        for (let c = b.startCol; c <= b.endCol; c++) {
            const cell = cells[getCellRef(r, c)];
            rowCells.push({ value: cell.value, format: Object.assign({}, cell.format) });
        }
        let key: CellValue = null;
        try { key = cellTypedValue(getCellRef(r, keyCol)); } catch { key = null; }
        rowsData.push({ rowCells, key });
    }
    rowsData.sort((a, z) => {
        if (a.key === null && z.key === null) return 0;
        if (a.key === null) return 1;  // blanks last either way
        if (z.key === null) return -1;
        let cmp = 0;
        if (typeof a.key === 'number' && typeof z.key === 'number') cmp = a.key - z.key;
        else cmp = String(a.key).localeCompare(String(z.key), undefined, { numeric: true, sensitivity: 'base' });
        return cmp * direction;
    });
    pushUndo();
    rowsData.forEach((rd, i) => {
        const r = b.startRow + i;
        rd.rowCells.forEach((cellData, j) => {
            const c = b.startCol + j;
            cells[getCellRef(r, c)].format = cellData.format;
            setCellRaw(r, c, cellData.value);
        });
    });
    recalculateAll(); markDirty();
    setStatus('Sorted ' + (direction > 0 ? 'ascending' : 'descending'));
}

/* ============================================================
   Insert / delete rows & columns (formula refs shift)
   ============================================================ */
function shiftAllFormulas(axis: string, index: number, delta: number) {
    // Rows/cols move on the active sheet; refs to it shift wherever
    // they live, refs to other sheets do not.
    const targetName = sheets[activeSheetIndex].name;
    syncActiveSheet();
    for (const sheet of sheets) {
        for (const ref in sheet.cells) {
            const v = sheet.cells[ref].value;
            if (typeof v === 'string' && v.charAt(0) === '=')
                sheet.cells[ref].value =
                    shiftFormula(v, axis, index, delta, targetName, sheet.name);
        }
        sheet.charts.forEach(chart => {
            for (const key of ['range', 'categoriesRange'] as const) {
                if (chart[key]) {
                    const shifted = shiftFormula('=' + chart[key], axis, index,
                                                 delta, targetName, sheet.name).slice(1);
                    if (shifted.indexOf('#REF!') === -1) chart[key] = shifted;
                }
            }
        });
    }
}
function insertRow() { insertLine('row', selectedCell ? selectedCell.row : 0); }
function deleteRow() { deleteLine('row', selectedCell ? selectedCell.row : 0); }
function insertCol() { insertLine('col', selectedCell ? selectedCell.col : 0); }
function deleteCol() { deleteLine('col', selectedCell ? selectedCell.col : 0); }
function insertLine(axis: string, index: number) {
    pushUndo();
    if (axis === 'row') {
        for (let r = ROWS - 1; r > index; r--)
            for (let c = 0; c < COLS; c++)
                cells[getCellRef(r, c)] = cells[getCellRef(r - 1, c)];
        for (let c = 0; c < COLS; c++) cells[getCellRef(index, c)] = blankCell();
    } else {
        for (let c = COLS - 1; c > index; c--) {
            colWidths[c] = colWidths[c - 1];
            for (let r = 0; r < ROWS; r++)
                cells[getCellRef(r, c)] = cells[getCellRef(r, c - 1)];
        }
        colWidths[index] = DEFAULT_COL_WIDTH;
        for (let r = 0; r < ROWS; r++) cells[getCellRef(r, index)] = blankCell();
    }
    shiftAllFormulas(axis, index, +1);
    shiftSheetExtras(axis, index, +1);
    finishStructuralChange();
}
function deleteLine(axis: string, index: number) {
    pushUndo();
    if (axis === 'row') {
        for (let r = index; r < ROWS - 1; r++)
            for (let c = 0; c < COLS; c++)
                cells[getCellRef(r, c)] = cells[getCellRef(r + 1, c)];
        for (let c = 0; c < COLS; c++) cells[getCellRef(ROWS - 1, c)] = blankCell();
    } else {
        for (let c = index; c < COLS - 1; c++) {
            colWidths[c] = colWidths[c + 1];
            for (let r = 0; r < ROWS; r++)
                cells[getCellRef(r, c)] = cells[getCellRef(r, c + 1)];
        }
        colWidths[COLS - 1] = DEFAULT_COL_WIDTH;
        for (let r = 0; r < ROWS; r++) cells[getCellRef(r, COLS - 1)] = blankCell();
    }
    shiftAllFormulas(axis, index, -1);
    shiftSheetExtras(axis, index, -1);
    finishStructuralChange();
}
function finishStructuralChange() {
    // Refresh non-formula displays (cell objects moved wholesale).
    for (const ref in cells) {
        const v = cells[ref].value;
        if (typeof v !== 'string' || v.charAt(0) !== '=') cells[ref].display = displayForRaw(v);
    }
    applyColWidths();
    renderAllCells();
    renderCharts();
    recalculateAll();
    markDirty();
    hideContextMenu();
    if (selectedCell) selectCell(selectedCell.row, selectedCell.col, false);
}

/* ============================================================
   Find & replace
   ============================================================ */
function openFind() {
    const bar = document.getElementById('findBar');
    if (bar) bar.classList.add('open');
    const input: LenaControl = document.getElementById('findInput') as LenaControl;
    if (input) { input.focus(); input.select(); }
}
function closeFind() {
    const bar = document.getElementById('findBar');
    if (bar) bar.classList.remove('open');
}
function findMatches() {
    const q = ((document.getElementById('findInput') || {}) as LenaControl).value || '';
    if (!q) return [];
    const needle = q.toLowerCase();
    const matches: CellPos[] = [];
    for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++) {
            const cell = cells[getCellRef(r, c)];
            const hay = (String(cell.value) + '\n' + displayToString(cell.display, null)).toLowerCase();
            if (hay.indexOf(needle) !== -1) matches.push({ row: r, col: c });
        }
    return matches;
}
function setFindStatus(msg: string) {
    const el = document.getElementById('findStatus');
    if (el) el.textContent = msg;
}
function findNext() {
    const matches = findMatches();
    if (!matches.length) { setFindStatus('No matches'); return null; }
    const cur = selectedCell ? selectedCell.row * COLS + selectedCell.col : -1;
    const nextMatch = matches.find(m => m.row * COLS + m.col > cur) || matches[0];
    selectCell(nextMatch.row, nextMatch.col, false);
    setFindStatus(matches.length + ' match' + (matches.length === 1 ? '' : 'es') +
        ' — at ' + getCellRef(nextMatch.row, nextMatch.col));
    return nextMatch;
}
function replaceInCell(row: number, col: number, find: string, replacement: string) {
    const ref = getCellRef(row, col);
    const value = String(cells[ref].value);
    const idx = value.toLowerCase().indexOf(find.toLowerCase());
    if (idx === -1) return false;
    setCellRaw(row, col,
        value.slice(0, idx) + replacement + value.slice(idx + find.length));
    return true;
}
function replaceOne() {
    const find = ((document.getElementById('findInput') || {}) as LenaControl).value || '';
    const replacement = ((document.getElementById('replaceInput') || {}) as LenaControl).value || '';
    if (!find || !selectedCell) return;
    pushUndo();
    if (!replaceInCell(selectedCell.row, selectedCell.col, find, replacement)) {
        undoStack.pop(); updateUndoButtons();
        const m = findNext();
        if (m) setFindStatus('Moved to next match — Replace again to change it');
        return;
    }
    recalculateAll(); markDirty();
    findNext();
}
function replaceAll() {
    const find = ((document.getElementById('findInput') || {}) as LenaControl).value || '';
    const replacement = ((document.getElementById('replaceInput') || {}) as LenaControl).value || '';
    if (!find) return;
    pushUndo();
    let count = 0;
    for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++) {
            // Replace every occurrence in the raw value.
            const ref = getCellRef(r, c);
            let value = String(cells[ref].value);
            let changed = false;
            for (;;) {
                const idx = value.toLowerCase().indexOf(find.toLowerCase());
                if (idx === -1) break;
                value = value.slice(0, idx) + replacement + value.slice(idx + find.length);
                count++; changed = true;
                if (replacement.toLowerCase().indexOf(find.toLowerCase()) !== -1) break;
            }
            if (changed) setCellRaw(r, c, value);
        }
    if (!count) { undoStack.pop(); updateUndoButtons(); }
    recalculateAll(); markDirty();
    setFindStatus(count + ' replacement' + (count === 1 ? '' : 's'));
}

/* ============================================================
   CSV import / export
   ============================================================ */
function usedRange(sheetCells?: Record<string, SheetCell>) {
    const grid = sheetCells || cells;
    let maxRow = -1, maxCol = -1;
    for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++)
            if (grid[getCellRef(r, c)].value !== '') {
                if (r > maxRow) maxRow = r;
                if (c > maxCol) maxCol = c;
            }
    return { maxRow, maxCol };
}
function toCSV() {
    const { maxRow, maxCol } = usedRange();
    const lines: string[] = [];
    for (let r = 0; r <= maxRow; r++) {
        const vals: string[] = [];
        for (let c = 0; c <= maxCol; c++) {
            let s = displayToString(cells[getCellRef(r, c)].display, null);
            if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
            vals.push(s);
        }
        lines.push(vals.join(','));
    }
    return lines.join('\r\n');
}
function parseCSV(text: unknown) {
    const rows: string[][] = [];
    let row: string[] = [], field = '', inQuotes = false;
    const s = String(text);
    for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (inQuotes) {
            if (ch === '"') {
                if (s[i + 1] === '"') { field += '"'; i++; }
                else inQuotes = false;
            } else field += ch;
        } else if (ch === '"') inQuotes = true;
        else if (ch === ',') { row.push(field); field = ''; }
        else if (ch === '\n' || ch === '\r') {
            if (ch === '\r' && s[i + 1] === '\n') i++;
            row.push(field); field = '';
            rows.push(row); row = [];
        } else field += ch;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
}
/* CSV replaces the ACTIVE sheet only; other sheets are kept. */
function importCSVText(text: unknown) {
    const grid = parseCSV(text);
    pushUndo();
    resetCells();
    charts = [];
    syncActiveSheet();
    let truncated = false;
    grid.forEach((rowVals, r) => {
        rowVals.forEach((value, c) => {
            if (r >= ROWS || c >= COLS) { truncated = true; return; }
            setCellRaw(r, c, value);
        });
    });
    renderAllCells();
    renderCharts();
    recalculateAll();
    markDirty();
    selectCell(0, 0, false);
    if (truncated) setStatus('CSV truncated to ' + COLS + '×' + ROWS + ' grid');
}
function downloadFile(filename: string, content: string | Uint8Array, type: string) {
    const blob = new Blob([content as BlobPart], { type });
    if (window.LenaOfficeDownload && LenaOfficeDownload(filename, blob)) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportCSV() {
    const name = currentFileName.replace(/\.(jsheet|json)$/i, '') + '.csv';
    downloadFile(name, toCSV(), 'text/csv');
    setStatus('Exported ' + name);
}
function pickFile(accept: string, handler: (file: File) => void) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => {
        const file = input.files![0];
        if (file) handler(file);
    };
    input.click();
}
function confirmOverwrite(action: string, activeSheetOnly?: boolean) {
    if (activeSheetOnly ? sheetIsEmpty() : workbookIsEmpty()) return true;
    return confirm('The current ' + (activeSheetOnly ? 'sheet' : 'workbook') +
        ' has content. ' + action +
        ' will replace it (Undo can bring it back). Continue?');
}
function importCSV() {
    pickFile('.csv,text/csv', (file) => {
        if (!confirmOverwrite('Importing this CSV', true)) return;
        const reader = new FileReader();
        reader.onload = () => {
            importCSVText(String(reader.result));
            currentFileName = file.name.replace(/\.[^.]+$/, '') + '.ods';
            setStatus('Imported ' + file.name);
        };
        reader.readAsText(file);
    });
}

/* ============================================================
   ODS (OpenDocument Spreadsheet) export / import
   Hand-rolled, no library: zip writer (deflate via
   CompressionStream, mimetype stored first, stored fallback);
   zip reader via the central directory + DecompressionStream
   inflate; content.xml generated as a string and parsed with
   DOMParser. All sheets and range-linked charts (embedded chart
   objects) export/import. Formulas are translated between app
   syntax (=SUM(Sheet2!A1:A3)) and OpenFormula
   (of:=SUM([$Sheet2.A1:.A3])); anything untranslatable degrades
   to the cached value, which is always written.
   ============================================================ */
const ODS_MIMETYPE = 'application/vnd.oasis.opendocument.spreadsheet';
const ODS_FUNCTIONS = ['SUM', 'AVG', 'AVERAGE', 'MIN', 'MAX', 'COUNT', 'COUNTA',
    'COUNTIF', 'SUMIF', 'AVERAGEIF', 'IF', 'IFERROR', 'IFS', 'SWITCH',
    'AND', 'OR', 'NOT', 'TRUE', 'FALSE', 'NA', 'ROUND', 'ABS', 'SQRT',
    'POWER', 'MOD', 'INT', 'CEILING', 'FLOOR', 'PRODUCT', 'MEDIAN',
    'STDEV', 'STDEVP', 'VLOOKUP', 'HLOOKUP', 'INDEX', 'MATCH',
    'TODAY', 'NOW', 'DATE', 'YEAR', 'MONTH', 'DAY', 'WEEKDAY',
    'HOUR', 'MINUTE', 'SECOND', 'LEFT', 'RIGHT', 'MID', 'LEN', 'UPPER',
    'LOWER', 'TRIM', 'CONCAT', 'CONCATENATE', 'TEXT', 'VALUE',
    'ISBLANK', 'ISNUMBER', 'ISTEXT', 'ISERROR', 'ISNA', 'ISLOGICAL'];
/* App name -> OpenFormula name. IFS/SWITCH/CONCAT are not in
   OpenFormula 1.2; LibreOffice/Excel write them COM.MICROSOFT.*. */
const ODS_FUNCTION_NAMES: Record<string, string> = { AVG: 'AVERAGE', IFS: 'COM.MICROSOFT.IFS',
    SWITCH: 'COM.MICROSOFT.SWITCH', CONCAT: 'COM.MICROSOFT.CONCAT' };

function xmlEscape(s: unknown) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function xmlAttr(s: unknown) { return xmlEscape(s).replace(/"/g, '&quot;'); }
function colLetters(col: number) {
    let s = '', n = col + 1;
    while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
    return s;
}

/* ---------- zip: CRC32 + stored-entry writer ---------- */
const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        t[n] = c >>> 0;
    }
    return t;
})();
function crc32(bytes: Uint8Array) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
}
/* entries: [{name, data: string|Uint8Array, method?, compData?}]
   -> Uint8Array. The caller puts "mimetype" first, as ODF requires.
   Method 0 = stored, 8 = deflate (compData pre-compressed). */
function zipEntries(entries: ZipEntry[]): Uint8Array {
    const enc = new TextEncoder();
    const chunks: Uint8Array[] = [], central: { name: Uint8Array; crc: number;
        method: number; compSize: number; size: number; offset: number }[] = [];
    let offset = 0;
    const now = new Date();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
    const dosDate = ((Math.max(0, now.getFullYear() - 1980)) << 9) |
        ((now.getMonth() + 1) << 5) | now.getDate();
    for (const entry of entries) {
        const name = enc.encode(entry.name);
        const data = typeof entry.data === 'string' ? enc.encode(entry.data) : entry.data;
        const method = entry.method || 0;
        const compData = method === 8 ? entry.compData as Uint8Array : data;
        const crc = crc32(data);
        const local = new DataView(new ArrayBuffer(30));
        local.setUint32(0, 0x04034b50, true);
        local.setUint16(4, 20, true);          // version needed
        local.setUint16(6, 0x0800, true);      // UTF-8 filenames
        local.setUint16(8, method, true);
        local.setUint16(10, dosTime, true);
        local.setUint16(12, dosDate, true);
        local.setUint32(14, crc, true);
        local.setUint32(18, compData.length, true);
        local.setUint32(22, data.length, true);
        local.setUint16(26, name.length, true);
        chunks.push(new Uint8Array(local.buffer), name, compData);
        central.push({ name, crc, method, compSize: compData.length,
                       size: data.length, offset });
        offset += 30 + name.length + compData.length;
    }
    const centralStart = offset;
    for (const c of central) {
        const head = new DataView(new ArrayBuffer(46));
        head.setUint32(0, 0x02014b50, true);
        head.setUint16(4, 20, true);           // version made by
        head.setUint16(6, 20, true);           // version needed
        head.setUint16(8, 0x0800, true);
        head.setUint16(10, c.method, true);
        head.setUint16(12, dosTime, true);
        head.setUint16(14, dosDate, true);
        head.setUint32(16, c.crc, true);
        head.setUint32(20, c.compSize, true);
        head.setUint32(24, c.size, true);
        head.setUint16(28, c.name.length, true);
        head.setUint32(42, c.offset, true);
        chunks.push(new Uint8Array(head.buffer), c.name);
        offset += 46 + c.name.length;
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, central.length, true);
    end.setUint16(10, central.length, true);
    end.setUint32(12, offset - centralStart, true);
    end.setUint32(16, centralStart, true);
    chunks.push(new Uint8Array(end.buffer));
    const out = new Uint8Array(offset + 22);
    let pos = 0;
    for (const chunk of chunks) { out.set(chunk, pos); pos += chunk.length; }
    return out;
}
function zipStore(entries: ZipEntry[]) {
    return zipEntries(entries.map(e => ({ name: e.name, data: e.data, method: 0 })));
}
async function deflateRaw(bytes: Uint8Array) {
    if (typeof CompressionStream === 'undefined')
        throw new Error('CompressionStream is not available');
    const stream = new Blob([bytes as BlobPart]).stream()
        .pipeThrough(new CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
}
/* Deflate every entry except "mimetype" (ODF requires it stored,
   first). Falls back to stored entries if compression is missing
   or fails, so export never breaks on older browsers. */
async function zipDeflate(entries: ZipEntry[]) {
    const enc = new TextEncoder();
    const prepared: ZipEntry[] = [];
    for (const entry of entries) {
        const data = typeof entry.data === 'string' ? enc.encode(entry.data) : entry.data;
        if (entry.name === 'mimetype') {
            prepared.push({ name: entry.name, data, method: 0 });
            continue;
        }
        try {
            const compData = await deflateRaw(data);
            prepared.push({ name: entry.name, data, method: 8, compData });
        } catch {
            prepared.push({ name: entry.name, data, method: 0 });
        }
    }
    return zipEntries(prepared);
}

/* ---------- formula translation: app -> OpenFormula ---------- */
function odfAddress(row: number, col: number, rowAbs: boolean | undefined, colAbs: boolean | undefined, sheetName: string | null | undefined) {
    if (row < 0 || row >= ROWS || col < 0 || col >= COLS)
        throw new Error('Reference outside grid');
    const cell = (colAbs ? '$' : '') + colLetters(col) + (rowAbs ? '$' : '') + (row + 1);
    if (!sheetName) return '.' + cell;
    // $Sheet2.A1 style; quote names that are not plain identifiers.
    const sheet = /^[A-Za-z_][A-Za-z0-9_]*$/.test(sheetName)
        ? '$' + sheetName
        : "'" + String(sheetName).replace(/'/g, "''") + "'";
    return sheet + '.' + cell;
}
function astToODF(node: AstNode): string {
    switch (node.k) {
        case 'num': return String(node.v);
        case 'str': return '"' + (node.v as string).replace(/"/g, '""') + '"';
        case 'bool': return node.v ? 'TRUE()' : 'FALSE()';
        case 'blank': return ''; // omitted argument: IF(A1;;B1)
        case 'err':
            if (node.v === '#N/A') return 'NA()';
            throw new Error('Error literal ' + node.v);
        case 'ref':
            if (node.named) return node.named;
            if (!node.valid) throw new Error('Invalid reference');
            return '[' + odfAddress(node.row!, node.col!, node.rowAbs, node.colAbs,
                                    node.sheet) + ']';
        case 'range':
            if (node.named) return node.named;
            if (!node.valid) throw new Error('Invalid range');
            return '[' + odfAddress(node.r1!, node.c1!, node.r1Abs, node.c1Abs,
                                    node.sheet) + ':' +
                         odfAddress(node.r2!, node.c2!, node.r2Abs, node.c2Abs,
                                    null) + ']';
        case 'call': {
            if (ODS_FUNCTIONS.indexOf(node.name as string) === -1)
                throw new Error('Unsupported function ' + node.name);
            const name = ODS_FUNCTION_NAMES[node.name!] || node.name;
            return name + '(' + node.args!.map(astToODF).join(';') + ')';
        }
        case 'un': return '(-' + astToODF(node.x!) + ')';
        case 'bin': {
            const l = astToODF(node.l!), r = astToODF(node.r!);
            if (node.op === '%') return 'MOD(' + l + ';' + r + ')'; // ODF % is postfix only
            const op = node.op === '!=' ? '<>' : node.op;
            return '(' + l + op + r + ')';
        }
        default: throw new Error('Untranslatable formula element');
    }
}
/* Formula body (no leading '=') -> "of:=..." ; throws if untranslatable. */
function formulaToODF(body: unknown) { return 'of:=' + astToODF(parseFormula(String(body))); }

/* ---------- formula translation: OpenFormula -> app ---------- */
/* One endpoint of an ODF reference -> {sheet, ref}. sheet is null
   for a same-sheet ".A1" endpoint. */
function odfEndpointToApp(endpoint: string) {
    let s = endpoint.trim();
    let sheet: string | null = null;
    const quoted = s.match(/^'((?:[^']|'')+)'\.(.*)$/);
    if (quoted) { sheet = quoted[1].replace(/''/g, "'"); s = quoted[2]; }
    else {
        const dotted = s.match(/^(\$?[A-Za-z0-9_]+)\.(.*)$/);
        if (dotted) { sheet = dotted[1].replace(/^\$/, ''); s = dotted[2]; }
        else if (s.charAt(0) === '.') s = s.slice(1);
    }
    const m = s.match(/^(\$?)([A-Za-z]+)(\$?)(\d+)$/);
    if (!m) throw new Error('Unsupported ODS reference [' + endpoint + ']');
    let col = 0;
    for (const ch of m[2].toUpperCase()) col = col * 26 + (ch.charCodeAt(0) - 64);
    col -= 1;
    const row = parseInt(m[4], 10);
    if (col < 0 || col >= COLS || row < 1 || row > ROWS)
        throw new Error('ODS reference outside ' + COLS + 'x' + ROWS + ' grid');
    return { sheet, ref: m[1] + colLetters(col) + m[3] + row };
}
/* "Sheet2.A1:.B3" / ".A1:.A3" / "'My Sheet'.A1" -> app syntax.
   A qualifier naming the sheet the formula lives on is dropped;
   cross-sheet qualifiers become Sheet2!A1 / 'My Sheet'!A1. */
function odfRefToApp(content: string, sheetName: string | null | undefined) {
    // Split a range on ':' outside single-quoted sheet names.
    const parts: string[] = [];
    let cur = '', inQuote = false;
    for (let i = 0; i < content.length; i++) {
        const ch = content[i];
        if (ch === "'") {
            if (inQuote && content[i + 1] === "'") { cur += "''"; i++; continue; }
            inQuote = !inQuote; cur += ch;
        } else if (ch === ':' && !inQuote) { parts.push(cur); cur = ''; }
        else cur += ch;
    }
    parts.push(cur);
    if (parts.length > 2) throw new Error('Unsupported ODS range [' + content + ']');
    const endpoints = parts.map(odfEndpointToApp);
    const first = endpoints[0];
    const sheet = first.sheet ||
        (endpoints[1] ? endpoints[1].sheet : null);
    if (endpoints[1] && first.sheet && endpoints[1].sheet &&
        first.sheet.toLowerCase() !== endpoints[1].sheet.toLowerCase())
        throw new Error('3-D ODS range [' + content + '] is not supported');
    const prefix = sheet && (!sheetName ||
        sheet.toLowerCase() !== String(sheetName).toLowerCase())
        ? qualifySheetName(sheet) + '!' : '';
    return prefix + endpoints.map(e => e.ref).join(':');
}
/* "of:=SUM([.A1:.A3])" -> "SUM(A1:A3)" (no leading '=').
   Throws on anything the app parser cannot represent. */
function formulaFromODF(src: unknown, sheetName: string | null | undefined): string {
    let s = String(src).trim();
    const prefixed = s.match(/^[A-Za-z][A-Za-z0-9]*:=(.*)$/s);
    if (prefixed) s = prefixed[1];
    else if (s.charAt(0) === '=') s = s.slice(1);
    else throw new Error('Unrecognised ODS formula: ' + src);
    const tokens: FormulaToken[] = [];
    let i = 0;
    while (i < s.length) {
        const ch = s[i];
        if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') { i++; continue; }
        if (ch === '"') {
            let str = ''; i++;
            while (i < s.length) {
                if (s[i] === '"') {
                    if (s[i + 1] === '"') { str += '"'; i += 2; }
                    else { i++; break; }
                } else { str += s[i]; i++; }
            }
            tokens.push({ t: 'str', v: str });
            continue;
        }
        if (ch === '[') {
            let ref = '', inQuote = false; i++;
            while (i < s.length && (inQuote || s[i] !== ']')) {
                if (s[i] === "'") inQuote = !inQuote;
                ref += s[i]; i++;
            }
            if (i >= s.length) throw new Error('Unclosed [ in ODS formula');
            i++; // ']'
            tokens.push({ t: 'ref', v: odfRefToApp(ref, sheetName) });
            continue;
        }
        if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(s[i + 1] || ''))) {
            const m = s.slice(i).match(/^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/);
            tokens.push({ t: 'num', v: m![0] });
            i += m![0].length;
            continue;
        }
        if (/[A-Za-z_$]/.test(ch)) {
            const m = s.slice(i).match(/^\$?[A-Za-z_][A-Za-z0-9_.]*\$?\d*/);
            tokens.push({ t: 'ident', v: m![0] });
            i += m![0].length;
            continue;
        }
        const two = s.substr(i, 2);
        if (two === '<=' || two === '>=' || two === '<>' || two === '!=') {
            tokens.push({ t: 'op', v: two }); i += 2; continue;
        }
        if ('+-*/^&%(),;:=<>'.indexOf(ch) !== -1) {
            tokens.push({ t: 'op', v: ch }); i++; continue;
        }
        throw new Error('Unsupported character in ODS formula: ' + ch);
    }
    tokens.push({ t: 'end' });
    let pos = 0;
    const peek = () => tokens[pos];
    const isOp = (v: string) => peek().t === 'op' && peek().v === v;
    const isSep = () => isOp(';') || isOp(',');
    function parseComparison(): string {
        let left = parseConcat();
        while (peek().t === 'op' && ['=', '<>', '!=', '<', '<=', '>', '>='].indexOf(peek().v as string) !== -1) {
            const op = tokens[pos++].v as string;
            left = '(' + left + (op === '!=' ? '<>' : op) + parseConcat() + ')';
        }
        return left;
    }
    function parseConcat(): string {
        let left = parseAddSub();
        while (isOp('&')) { pos++; left = '(' + left + '&' + parseAddSub() + ')'; }
        return left;
    }
    function parseAddSub(): string {
        let left = parseMulDiv();
        while (isOp('+') || isOp('-')) {
            const op = tokens[pos++].v as string;
            left = '(' + left + op + parseMulDiv() + ')';
        }
        return left;
    }
    function parseMulDiv(): string {
        let left = parsePower();
        while (isOp('*') || isOp('/')) {
            const op = tokens[pos++].v as string;
            left = '(' + left + op + parsePower() + ')';
        }
        return left;
    }
    function parsePower(): string {
        const base = parsePostfix();
        if (isOp('^')) { pos++; return '(' + base + '^' + parsePower() + ')'; }
        return base;
    }
    function parsePostfix(): string {
        let node = parseUnary();
        while (isOp('%')) { pos++; node = '(' + node + '%)'; }
        return node;
    }
    function parseUnary(): string {
        if (isOp('-')) { pos++; return '(-' + parseUnary() + ')'; }
        if (isOp('+')) { pos++; return parseUnary(); }
        return parsePrimary();
    }
    function parsePrimary(): string {
        const tok = tokens[pos++];
        if (tok.t === 'num') return tok.v as string;
        if (tok.t === 'str') return '"' + (tok.v as string).replace(/"/g, '""') + '"';
        if (tok.t === 'ref') return tok.v as string;
        if (tok.t === 'ident') {
            const name = (tok.v as string).toUpperCase();
            if (isOp('(')) {
                pos++;
                const args: string[] = [];
                if (!isOp(')')) {
                    for (;;) {
                        // Omitted argument (e.g. IF(A1;;B1)) becomes 0.
                        args.push((isSep() || isOp(')')) ? '0' : parseComparison());
                        if (isSep()) { pos++; continue; }
                        break;
                    }
                }
                if (!isOp(')')) throw new Error('Malformed ODS function call');
                pos++;
                if (name === 'TRUE' && !args.length) return 'TRUE';
                if (name === 'FALSE' && !args.length) return 'FALSE';
                // COM.MICROSOFT.IFS, _xlfn.IFS, CEILING.MATH, STDEV.S...
                let appName = name.replace(/^COM\.MICROSOFT\./, '')
                                  .replace(/^_XLFN\./, '');
                const aliases: Record<string, string> = { 'CEILING.MATH': 'CEILING',
                    'FLOOR.MATH': 'FLOOR', 'STDEV.S': 'STDEV',
                    'STDEV.P': 'STDEVP', 'STDEVA': 'STDEV' };
                if (aliases[appName]) appName = aliases[appName];
                if (ODS_FUNCTIONS.indexOf(appName) === -1)
                    throw new Error('Unsupported ODS function ' + name);
                return appName + '(' + args.join(',') + ')';
            }
            if (name === 'TRUE' || name === 'FALSE') return name;
            // Bare or sheet-qualified reference without brackets.
            return odfRefToApp(tok.v as string, sheetName);
        }
        if (tok.t === 'op' && tok.v === '(') {
            const node = parseComparison();
            if (!isOp(')')) throw new Error('Malformed ODS formula');
            pos++;
            return '(' + node + ')';
        }
        throw new Error('Malformed ODS formula');
    }
    const result = parseComparison();
    if (peek().t !== 'end') throw new Error('Trailing content in ODS formula');
    return result;
}

/* ---------- ODS export ---------- */
function odsTextParagraphs(text: unknown) {
    return String(text).split('\n')
        .map(line => '<text:p>' + xmlEscape(line) + '</text:p>').join('');
}
function odsNumberStyleXml(name: string, fmt: string) {
    if (isDateFormat(fmt)) {
        // yyyy-mm-dd / dd/mm/yyyy / yyyy-mm-dd hh:mm -> date-style
        let inner = '', i = 0, seenHour = false;
        while (i < fmt.length) {
            const rest = fmt.slice(i);
            if (/^yyyy/i.test(rest)) { inner += '<number:year number:style="long"/>'; i += 4; }
            else if (/^yy/i.test(rest)) { inner += '<number:year/>'; i += 2; }
            else if (/^dd/i.test(rest)) { inner += '<number:day number:style="long"/>'; i += 2; }
            else if (/^d/i.test(rest)) { inner += '<number:day/>'; i += 1; }
            else if (/^hh/i.test(rest)) { inner += '<number:hours number:style="long"/>'; seenHour = true; i += 2; }
            else if (/^h/i.test(rest)) { inner += '<number:hours/>'; seenHour = true; i += 1; }
            else if (/^ss/i.test(rest)) { inner += '<number:seconds number:style="long"/>'; i += 2; }
            else if (/^mm/i.test(rest)) {
                inner += seenHour ? '<number:minutes number:style="long"/>'
                                  : '<number:month number:style="long"/>';
                i += 2;
            } else if (/^m/i.test(rest)) {
                inner += seenHour ? '<number:minutes/>' : '<number:month/>';
                i += 1;
            } else {
                inner += '<number:text>' + xmlEscape(fmt[i]) + '</number:text>';
                i++;
            }
        }
        return '<number:date-style style:name="' + name + '">' + inner +
            '</number:date-style>';
    }
    const decimals = (fmt.split('.')[1] || '').replace(/[^0]/g, '').length;
    const grouping = fmt.indexOf(',') !== -1;
    const num = '<number:number number:decimal-places="' + decimals +
        '" number:min-decimal-places="' + decimals +
        '" number:min-integer-digits="1"' +
        (grouping ? ' number:grouping="true"' : '') + '/>';
    if (fmt.indexOf('%') !== -1)
        return '<number:percentage-style style:name="' + name + '">' + num +
            '<number:text>%</number:text></number:percentage-style>';
    return '<number:number-style style:name="' + name + '">' +
        (fmt.indexOf('£') !== -1 ? '<number:text>£</number:text>' : '') + num +
        '</number:number-style>';
}
function odsCellStyleXml(name: string, format: CellFormat, numStyleName: (fmt: string) => string, mapsXml?: string) {
    const f = format;
    const textProps: string[] = [], paraProps: string[] = [], cellProps: string[] = [];
    if (f.fontWeight === 'bold') textProps.push('fo:font-weight="bold"');
    if (f.fontStyle === 'italic') textProps.push('fo:font-style="italic"');
    if (f.textDecoration && f.textDecoration.indexOf('underline') !== -1)
        textProps.push('style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"');
    if (f.textDecoration && f.textDecoration.indexOf('line-through') !== -1)
        textProps.push('style:text-line-through-style="solid"');
    if (f.color) textProps.push('fo:color="' + xmlAttr(f.color) + '"');
    if (f.fontSize) {
        const px = parseFloat(f.fontSize);
        if (isFinite(px)) textProps.push('fo:font-size="' + trimNumber(px * 0.75) + 'pt"');
    }
    if (f.fontFamily)
        textProps.push('style:font-name="' + xmlAttr(String(f.fontFamily).replace(/^['"]|['"]$/g, '')) + '"');
    if (f.textAlign === 'left') paraProps.push('fo:text-align="start"');
    else if (f.textAlign === 'center') paraProps.push('fo:text-align="center"');
    else if (f.textAlign === 'right') paraProps.push('fo:text-align="end"');
    if (f.backgroundColor) cellProps.push('fo:background-color="' + xmlAttr(f.backgroundColor) + '"');
    if (f.whiteSpace === 'normal') cellProps.push('fo:wrap-option="wrap"');
    else if (f.whiteSpace === 'nowrap') cellProps.push('fo:wrap-option="no-wrap"');
    let xml = '<style:style style:name="' + name + '" style:family="table-cell"';
    if (f.numberFormat) xml += ' style:data-style-name="' + numStyleName(f.numberFormat) + '"';
    xml += '>';
    if (cellProps.length) xml += '<style:table-cell-properties ' + cellProps.join(' ') + '/>';
    if (paraProps.length) xml += '<style:paragraph-properties ' + paraProps.join(' ') + '/>';
    if (textProps.length) xml += '<style:text-properties ' + textProps.join(' ') + '/>';
    if (mapsXml) xml += mapsXml;
    return xml + '</style:style>';
}
/* ODF cell-range address for chart data: $Sheet1.$B$2:$Sheet1.$B$5
   (sheet quoted when it is not a plain identifier). */
function odfRangeAddress(sheetName: string, r1: number, c1: number, r2: number, c2: number) {
    const sheet = /^[A-Za-z_][A-Za-z0-9_]*$/.test(sheetName)
        ? '$' + sheetName
        : "'" + String(sheetName).replace(/'/g, "''") + "'";
    const cell = (r: number, c: number) => '$' + colLetters(c) + '$' + (r + 1);
    return sheet + '.' + cell(r1, c1) + ':' + sheet + '.' + cell(r2, c2);
}
/* Embedded chart object (Object N/content.xml) for one app chart.
   Range charts reference their sheet cells (live in LibreOffice);
   legacy snapshot charts reference the cached local table only. */
function odsChartObjectXml(chart: SheetChart, _ownerSheet: Sheet, ownerSheetIndex: number) {
    const classMap: Record<string, string> = { bar: 'chart:bar', line: 'chart:line', pie: 'chart:circle' };
    const chartClass = classMap[chart.type] || 'chart:bar';
    let data: ChartData | undefined;
    try { data = chart.range
              ? getChartData(chart.range, chart.categoriesRange, ownerSheetIndex)
              : chart.data; }
    catch { data = { labels: [], values: [] }; }
    if (!data || !data.values.length) return null;
    let valuesAddress: string | null = null, categoriesAddress: string | null = null, plotAddress: string | null = null;
    if (chart.range) {
        const b = parseRangeString(chart.range, null, ownerSheetIndex);
        if (b && b.sheetIndex !== -1) {
            const dataSheet = sheets[b.sheetIndex].name;
            const catB = chart.categoriesRange
                ? parseRangeString(chart.categoriesRange, null, ownerSheetIndex)
                : null;
            if (catB && catB.sheetIndex !== -1) {
                valuesAddress = odfRangeAddress(dataSheet, b.startRow, b.startCol,
                                                 b.endRow, b.startCol);
                categoriesAddress = odfRangeAddress(sheets[catB.sheetIndex].name,
                    catB.startRow, catB.startCol, catB.endRow, catB.startCol);
                plotAddress = valuesAddress;
            } else if (b.endCol > b.startCol) {
                categoriesAddress = odfRangeAddress(dataSheet, b.startRow, b.startCol,
                                                    b.endRow, b.startCol);
                valuesAddress = odfRangeAddress(dataSheet, b.startRow, b.startCol + 1,
                                                b.endRow, b.startCol + 1);
                plotAddress = odfRangeAddress(dataSheet, b.startRow, b.startCol,
                                              b.endRow, b.startCol + 1);
            } else {
                valuesAddress = odfRangeAddress(dataSheet, b.startRow, b.startCol,
                                                b.endRow, b.startCol);
                plotAddress = valuesAddress;
            }
        }
    }
    if (!valuesAddress) {
        // Snapshot chart: series points at the local table below.
        const n = data.values.length;
        categoriesAddress = odfRangeAddress('local-table', 1, 0, n, 0);
        valuesAddress = odfRangeAddress('local-table', 1, 1, n, 1);
        plotAddress = odfRangeAddress('local-table', 0, 0, n, 1);
    }
    let localRows = '<table:table-row><table:table-cell office:value-type="string">' +
        '<text:p>Categories</text:p></table:table-cell>' +
        '<table:table-cell office:value-type="string"><text:p>' +
        xmlEscape(chart.title || 'Values') + '</text:p></table:table-cell></table:table-row>';
    data.labels.forEach((label, i) => {
        localRows += '<table:table-row>' +
            '<table:table-cell office:value-type="string"><text:p>' +
            xmlEscape(label) + '</text:p></table:table-cell>' +
            '<table:table-cell office:value-type="float" office:value="' +
            String(data.values[i]) + '"><text:p>' + trimNumber(data.values[i]) +
            '</text:p></table:table-cell></table:table-row>';
    });
    const ns = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" ' +
        'xmlns:chart="urn:oasis:names:tc:opendocument:xmlns:chart:1.0" ' +
        'xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" ' +
        'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" ' +
        'xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" ' +
        'xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" ' +
        'xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" ' +
        'xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" ' +
        'xmlns:xlink="http://www.w3.org/1999/xlink" ' +
        'xmlns:number="urn:oasis:names:tc:opendocument:xmlns:datastyle:1.0"';
    const vertical = chart.type === 'bar'
        ? '<style:chart-properties chart:vertical="true"/>' : '';
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<office:document-content ' + ns + ' office:version="1.2">' +
        '<office:automatic-styles>' +
        '<style:style style:name="ch1" style:family="chart">' +
        '<style:chart-properties chart:include-hidden-cells="true"/></style:style>' +
        '<style:style style:name="ch2" style:family="chart">' + vertical + '</style:style>' +
        '<style:style style:name="ch3" style:family="chart">' +
        '<style:graphic-properties draw:fill="solid" draw:fill-color="#3498db" ' +
        'svg:stroke-color="#2980b9"/></style:style>' +
        '</office:automatic-styles>' +
        '<office:body><office:chart>' +
        '<chart:chart chart:class="' + chartClass + '" chart:style-name="ch1" ' +
        'svg:width="15cm" svg:height="7.5cm">' +
        (chart.title ? '<chart:title><text:p>' + xmlEscape(chart.title) +
                       '</text:p></chart:title>' : '') +
        (chart.type === 'pie'
            ? '<chart:legend chart:legend-position="end"/>' : '') +
        '<chart:plot-area chart:style-name="ch2" table:cell-range-address="' +
        xmlAttr(plotAddress) + '" chart:data-source-has-labels="row">' +
        '<chart:axis chart:dimension="x" chart:name="primary-x">' +
        (categoriesAddress
            ? '<chart:categories table:cell-range-address="' +
              xmlAttr(categoriesAddress) + '"/>' : '') +
        '</chart:axis>' +
        '<chart:axis chart:dimension="y" chart:name="primary-y"/>' +
        '<chart:series chart:style-name="ch3" chart:class="' + chartClass +
        '" chart:values-cell-range-address="' + xmlAttr(valuesAddress) + '">' +
        '<chart:data-point chart:repeated="' + data.values.length + '"/>' +
        '</chart:series></chart:plot-area>' +
        '<table:table table:name="local-table">' + localRows + '</table:table>' +
        '</chart:chart></office:chart></office:body></office:document-content>';
}
/* Build the .ods zip entries for the whole workbook. */
function buildODSEntries() {
    syncActiveSheet();
    recalculateAll();
    const numStyles = new Map<string, string>();   // format string -> style name
    const cellStyles = new Map<string, { name: string; format: CellFormat; condRules: CondRule[] }>();
    const numStyleName = (fmt: string): string => {
        if (!numStyles.has(fmt)) numStyles.set(fmt, 'N' + (numStyles.size + 1));
        return numStyles.get(fmt) as string;
    };
    const cellStyleName = (format: CellFormat | null | undefined, condRules: CondRule[] | undefined) => {
        const hasCond = condRules && condRules.length;
        if ((!format || !Object.keys(format).length) && !hasCond) return null;
        const key = JSON.stringify(format || {}, Object.keys(format || {}).sort((a, b) => a < b ? -1 : a > b ? 1 : 0)) +
            '|' + JSON.stringify(condRules || []);
        if (!cellStyles.has(key))
            cellStyles.set(key, { name: 'ce' + (cellStyles.size + 1),
                                  format: format || {}, condRules: condRules || [] });
        return cellStyles.get(key)!.name;
    };
    // Colour scales / data bars: LibreOffice calcext extension.
    // The container must be the last child of table:table or
    // LibreOffice silently drops it.
    const calcextForSheet = (sheet: Sheet) => {
        const rules: string[] = [];
        for (const rule of sheetExtras(sheet).condFormats) {
            if (rule.op !== 'colorscale' && rule.op !== 'databar') continue;
            const addr = odfRangeAddress(sheet.name, rule.range.startRow,
                rule.range.startCol, rule.range.endRow, rule.range.endCol);
            if (rule.op === 'colorscale') {
                let entries = '<calcext:color-scale-entry calcext:type="minimum" calcext:value="0" calcext:color="' +
                    (rule.minColor || '#f8696b') + '"/>';
                if (rule.midColor)
                    entries += '<calcext:color-scale-entry calcext:type="percentile" calcext:value="50" calcext:color="' +
                        rule.midColor + '"/>';
                entries += '<calcext:color-scale-entry calcext:type="maximum" calcext:value="0" calcext:color="' +
                    (rule.maxColor || '#63be7b') + '"/>';
                rules.push('<calcext:conditional-format calcext:target-range-address="' +
                    xmlAttr(addr) + '"><calcext:color-scale>' + entries +
                    '</calcext:color-scale></calcext:conditional-format>');
            } else {
                rules.push('<calcext:conditional-format calcext:target-range-address="' +
                    xmlAttr(addr) + '"><calcext:data-bar calcext:min-length="0%" calcext:max-length="100%" calcext:positive-color="' +
                    (rule.barColor || '#638ec6') + '">' +
                    '<calcext:data-bar-entry calcext:type="minimum" calcext:value="0"/>' +
                    '<calcext:data-bar-entry calcext:type="maximum" calcext:value="0"/>' +
                    '</calcext:data-bar></calcext:conditional-format>');
            }
        }
        return rules.length
            ? '<calcext:conditional-formats>' + rules.join('') +
              '</calcext:conditional-formats>' : '';
    };
    const condRulesFor = (sheet: Sheet, r: number, c: number) => sheetExtras(sheet).condFormats.filter(rule =>
        r >= rule.range.startRow && r <= rule.range.endRow &&
        c >= rule.range.startCol && c <= rule.range.endCol &&
        rule.op !== 'contains' && rule.op !== 'colorscale' &&
        rule.op !== 'databar'); // visual rules go in calcext below
    const chartObjects: { path: string; contentXml: string }[] = [];
    let tablesXml = '', columnStylesXml = '';
    sheets.forEach((sheet, si) => {
        const used = usedRange(sheet.cells);
        let lastRow = used.maxRow, lastCol = used.maxCol;
        sheet.colWidths.forEach((w, i) => {
            if (w !== DEFAULT_COL_WIDTH && i > lastCol) lastCol = i;
        });
        for (const m of sheetExtras(sheet).merges) {
            if (m.endRow > lastRow) lastRow = m.endRow;
            if (m.endCol > lastCol) lastCol = m.endCol;
        }
        for (const ref in sheet.cells) {
            const cell = sheet.cells[ref];
            if (cell.format && Object.keys(cell.format).length) {
                const pos = parseCellRef(ref);
                if (pos) {
                    if (pos.row > lastRow) lastRow = pos.row;
                    if (pos.col > lastCol) lastCol = pos.col;
                }
            }
        }
        lastRow = Math.max(lastRow, 0);
        lastCol = Math.max(lastCol, 0);
        let rowsXml = '';
        for (let r = 0; r <= lastRow; r++) {
            let rowXml = '<table:table-row>';
            let emptyRun = 0;
            const flushEmpty = () => {
                if (emptyRun === 1) rowXml += '<table:table-cell/>';
                else if (emptyRun > 1)
                    rowXml += '<table:table-cell table:number-columns-repeated="' + emptyRun + '"/>';
                emptyRun = 0;
            };
            for (let c = 0; c <= lastCol; c++) {
                const merge = mergeAt(r, c, sheet);
                if (merge && (merge.startRow !== r || merge.startCol !== c)) {
                    flushEmpty();
                    rowXml += '<table:covered-table-cell/>';
                    continue;
                }
                const ref = getCellRef(r, c);
                const cell = sheet.cells[ref] || blankCell();
                const value = cell.value;
                const format = Object.assign({}, cell.format);
                const isEmpty = value === '' || value === null || value === undefined;
                if (isEmpty && !Object.keys(format).length && !merge &&
                    !condRulesFor(sheet, r, c).length) { emptyRun++; continue; }
                flushEmpty();
                const isFormula = typeof value === 'string' && value.charAt(0) === '=';
                // A raw "50%" cell is numeric in this app; give it a percent
                // style so it does not display as 0.5 in LibreOffice.
                if (!isFormula && typeof value === 'string' && !format.numberFormat &&
                    /^[+-]?(?:\d+\.?\d*|\.\d+)%$/.test(value.trim())) {
                    const dec = (value.trim().split('.')[1] || '').replace(/[^0]/g, '').length;
                    format.numberFormat = '0' + (dec ? '.' + '0'.repeat(dec) : '') + '%';
                }
                let formulaAttr = '';
                if (isFormula) {
                    try { formulaAttr = ' table:formula="' + xmlAttr(formulaToODF(value.slice(1))) + '"'; }
                    catch { /* untranslatable: cached value only */ }
                }
                let typed: CellValue;
                try { typed = cellTypedValue(ref, si); }
                catch (e) { typed = (e instanceof SheetError) ? e.code : '#VALUE!'; }
                let valueAttrs = '', text: string | null = null;
                if (!isEmpty) {
                    if (isErrorValue(typed)) {
                        valueAttrs = ' office:value-type="error"';
                        text = typed as string;
                    } else if (typeof typed === 'number' &&
                               isDateFormat(format.numberFormat)) {
                        const p = serialToParts(typed);
                        const pad = (v: number) => String(v).padStart(2, '0');
                        let iso = String(p.year).padStart(4, '0') + '-' +
                            pad(p.month) + '-' + pad(p.day);
                        if (typed % 1 !== 0 || /hh/.test(format.numberFormat as string))
                            iso += 'T' + pad(p.hour) + ':' + pad(p.minute) +
                                   ':' + pad(p.second);
                        valueAttrs = ' office:value-type="date" office:date-value="' +
                            iso + '"';
                        text = displayToString(typed, format);
                    } else if (typeof typed === 'number') {
                        valueAttrs = ' office:value-type="float" office:value="' + String(typed) + '"';
                        text = displayToString(typed, format);
                    } else if (typeof typed === 'boolean') {
                        valueAttrs = ' office:value-type="boolean" office:boolean-value="' + String(typed) + '"';
                        text = typed ? 'TRUE' : 'FALSE';
                    } else {
                        valueAttrs = ' office:value-type="string"';
                        text = typed === null || typed === undefined ? '' : String(typed);
                    }
                }
                const styleName = cellStyleName(format, condRulesFor(sheet, r, c));
                const spanAttrs = merge
                    ? ' table:number-columns-spanned="' + (merge.endCol - merge.startCol + 1) +
                      '" table:number-rows-spanned="' + (merge.endRow - merge.startRow + 1) + '"'
                    : '';
                rowXml += '<table:table-cell' +
                    (styleName ? ' table:style-name="' + styleName + '"' : '') +
                    spanAttrs + formulaAttr + valueAttrs + '>' +
                    (text === null ? '' : odsTextParagraphs(text)) +
                    '</table:table-cell>';
            }
            flushEmpty();
            rowsXml += rowXml + '</table:table-row>';
        }
        let columnsXml = '';
        for (let c = 0; c <= lastCol; c++) {
            const cm = trimNumber((sheet.colWidths[c] || DEFAULT_COL_WIDTH) * 2.54 / 96);
            const styleName = 'co' + (si + 1) + '_' + (c + 1);
            columnStylesXml += '<style:style style:name="' + styleName +
                '" style:family="table-column"><style:table-column-properties style:column-width="' +
                cm + 'cm"/></style:style>';
            columnsXml += '<table:table-column table:style-name="' + styleName + '"/>';
        }
        let framesXml = '';
        sheet.charts.forEach((chart, chartIndex) => {
            const objectXml = odsChartObjectXml(chart, sheet, si);
            if (!objectXml) return;
            const objectName = 'Object ' + (chartObjects.length + 1);
            chartObjects.push({ path: objectName, contentXml: objectXml });
            // Frames anchor inside a table cell (LibreOffice drops
            // frames that are direct children of table:table).
            framesXml += '<table:table-row><table:table-cell>' +
                '<draw:frame draw:name="Chart ' + (chartIndex + 1) +
                '" svg:width="15cm" svg:height="7.5cm" svg:x="0cm" svg:y="' +
                trimNumber(chartIndex * 8) + 'cm">' +
                '<draw:object xlink:href="./' + objectName +
                '" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/>' +
                '</draw:frame></table:table-cell></table:table-row>';
        });
        tablesXml += '<table:table table:name="' + xmlAttr(sheet.name) + '">' +
            columnsXml + rowsXml + framesXml +
            calcextForSheet(sheet) + '</table:table>';
    });
    // Named ranges + AutoFilter database ranges.
    let namedXml = '';
    const namedEntries = Object.keys(namedRanges).map(name => {
        const b = parseRangeString(namedRanges[name]);
        if (!b || b.sheetIndex === -1) return '';
        const sheetName = sheets[b.sheetIndex].name;
        return '<table:named-range table:name="' + xmlAttr(name) +
            '" table:base-cell-address="' +
            xmlAttr(odfRangeAddress(sheetName, b.startRow, b.startCol, b.startRow, b.startCol).split(':')[0]) +
            '" table:cell-range-address="' +
            xmlAttr(odfRangeAddress(sheetName, b.startRow, b.startCol, b.endRow, b.endCol)) + '"/>';
    }).join('');
    if (namedEntries)
        namedXml = '<table:named-expressions>' + namedEntries + '</table:named-expressions>';
    let dbRangesXml = '';
    const dbEntries: string[] = [];
    sheets.forEach((sheet, si) => {
        const f = sheetExtras(sheet).filter;
        if (!f) return;
        const conds = Object.keys(f.criteria).map(colKey => {
            const crit = f.criteria[colKey];
            const field = parseInt(colKey, 10) - f.range.startCol;
            const isNum = typeof crit.value === 'number';
            const op = crit.op === 'contains' ? 'match' : crit.op;
            const val = crit.op === 'contains' ? '.*' + crit.value + '.*' : crit.value;
            return '<table:filter-condition table:field-number="' + field +
                '" table:data-type="' + (isNum ? 'number' : 'string') +
                '" table:value="' + xmlAttr(String(val)) +
                '" table:operator="' + xmlAttr(op) + '"/>';
        }).join('');
        dbEntries.push('<table:database-range table:name="__Anonymous_DB__' + si +
            '" table:target-range-address="' + xmlAttr(odfRangeAddress(sheet.name,
                f.range.startRow, f.range.startCol, f.range.endRow, f.range.endCol)) +
            '" table:display-filter-buttons="true">' +
            (conds ? '<table:filter>' + conds + '</table:filter>' : '') +
            '</table:database-range>');
    });
    if (dbEntries.length)
        dbRangesXml = '<table:database-ranges>' + dbEntries.join('') + '</table:database-ranges>';
    // Cell styles first: generating them registers the number styles.
    let cellStylesXml = '';
    const condStyleNames = new Map<string, string>();
    const condStyleName = (style: CondStyle | undefined) => {
        const key = JSON.stringify(style || {});
        if (!condStyleNames.has(key)) {
            const name = 'cf' + (condStyleNames.size + 1);
            condStyleNames.set(key, name);
            cellStylesXml += odsCellStyleXml(name, style || {}, numStyleName);
        }
        return condStyleNames.get(key) as string;
    };
    cellStyles.forEach(entry => {
        let maps = '';
        for (const rule of entry.condRules || []) {
            const cond = rule.op === 'between'
                ? 'cell-content() between ' + rule.value + ' and ' + rule.value2
                : 'cell-content()' + rule.op + (typeof rule.value === 'number'
                    ? rule.value : '"' + String(rule.value).replace(/"/g, '""') + '"');
            maps += '<style:map style:condition="' + xmlAttr(cond) +
                '" style:apply-style-name="' + condStyleName(rule.style) + '"/>';
        }
        cellStylesXml += odsCellStyleXml(entry.name, entry.format, numStyleName, maps);
    });
    let numStylesXml = '';
    numStyles.forEach((name, fmt) => { numStylesXml += odsNumberStyleXml(name, fmt); });
    const ns = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" ' +
        'xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" ' +
        'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" ' +
        'xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" ' +
        'xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" ' +
        'xmlns:number="urn:oasis:names:tc:opendocument:xmlns:datastyle:1.0" ' +
        'xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" ' +
        'xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" ' +
        'xmlns:xlink="http://www.w3.org/1999/xlink" ' +
        'xmlns:of="urn:oasis:names:tc:opendocument:xmlns:of:1.2" ' +
        'xmlns:calcext="urn:org:documentfoundation:names:experimental:calc:xmlns:calcext:1.0"';
    const contentXml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<office:document-content ' + ns + ' office:version="1.2">' +
        '<office:automatic-styles>' + numStylesXml + columnStylesXml + cellStylesXml +
        '</office:automatic-styles>' +
        '<office:body><office:spreadsheet>' +
        // COUNTIF wildcards (* ?) rather than regular expressions.
        '<table:calculation-settings table:case-sensitive="false" ' +
        'table:use-regular-expressions="false" table:use-wildcards="true"/>' +
        tablesXml + namedXml + dbRangesXml +
        '</office:spreadsheet></office:body></office:document-content>';
    const stylesXml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<office:document-styles ' + ns + ' office:version="1.2"><office:styles/></office:document-styles>';
    const metaXml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" ' +
        'xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" ' +
        'xmlns:dc="http://purl.org/dc/elements/1.1/" office:version="1.2"><office:meta>' +
        '<meta:generator>Spreadsheet App</meta:generator>' +
        '<dc:date>' + new Date().toISOString() + '</dc:date>' +
        '</office:meta></office:document-meta>';
    let manifestEntries =
        '<manifest:file-entry manifest:full-path="/" manifest:media-type="' + ODS_MIMETYPE + '"/>' +
        '<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>' +
        '<manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>' +
        '<manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>';
    const settingsXml = odsSettingsXml();
    if (settingsXml)
        manifestEntries += '<manifest:file-entry manifest:full-path="settings.xml" manifest:media-type="text/xml"/>';
    const entries: ZipEntry[] = [
        { name: 'mimetype', data: ODS_MIMETYPE },
        { name: 'content.xml', data: contentXml },
        { name: 'styles.xml', data: stylesXml },
        { name: 'meta.xml', data: metaXml }
    ];
    if (settingsXml) entries.push({ name: 'settings.xml', data: settingsXml });
    for (const obj of chartObjects) {
        manifestEntries +=
            '<manifest:file-entry manifest:full-path="' + obj.path +
            '/" manifest:media-type="application/vnd.oasis.opendocument.chart"/>' +
            '<manifest:file-entry manifest:full-path="' + obj.path +
            '/content.xml" manifest:media-type="text/xml"/>' +
            '<manifest:file-entry manifest:full-path="' + obj.path +
            '/styles.xml" manifest:media-type="text/xml"/>' +
            '<manifest:file-entry manifest:full-path="' + obj.path +
            '/meta.xml" manifest:media-type="text/xml"/>';
        entries.push({ name: obj.path + '/content.xml', data: obj.contentXml });
        entries.push({ name: obj.path + '/styles.xml', data: stylesXml });
        entries.push({ name: obj.path + '/meta.xml', data: metaXml });
    }
    const manifestXml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">' +
        manifestEntries + '</manifest:manifest>';
    entries.push({ name: 'META-INF/manifest.xml', data: manifestXml });
    return entries;
}
/* .ods bytes, stored entries (synchronous; kept for tests/callers). */
/* Freeze panes live in settings.xml view settings (the form
   LibreOffice Calc writes): split mode 2 = frozen. */
function odsSettingsXml() {
    const frozen = sheets.filter(sh => {
        const f = sheetExtras(sh).freeze;
        return f.rows > 0 || f.cols > 0;
    });
    if (!frozen.length) return null;
    const tables = frozen.map(sh => {
        const f = sh.freeze;
        const item = (n: string, v: number) => '<config:config-item config:name="' + n +
            '" config:type="short">' + v + '</config:config-item>';
        return '<config:config-item-map-entry config:name="' + xmlAttr(sh.name) + '">' +
            item('HorizontalSplitMode', f.cols > 0 ? 2 : 0) +
            item('HorizontalSplitPosition', f.cols) +
            item('VerticalSplitMode', f.rows > 0 ? 2 : 0) +
            item('VerticalSplitPosition', f.rows) +
            item('ActiveSplitRange', f.rows > 0 && f.cols > 0 ? 3 : f.rows > 0 ? 2 : 1) +
            '<config:config-item config:name="PositionLeft" config:type="int">0</config:config-item>' +
            '<config:config-item config:name="PositionRight" config:type="int">' + f.cols + '</config:config-item>' +
            '<config:config-item config:name="PositionTop" config:type="int">0</config:config-item>' +
            '<config:config-item config:name="PositionBottom" config:type="int">' + f.rows + '</config:config-item>' +
            '</config:config-item-map-entry>';
    }).join('');
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<office:document-settings xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" ' +
        'xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0" office:version="1.2">' +
        '<office:settings><config:config-item-set config:name="ooo:view-settings">' +
        '<config:config-item-map-indexed config:name="Views">' +
        '<config:config-item-map-entry>' +
        '<config:config-item config:name="ViewId" config:type="string">view1</config:config-item>' +
        '<config:config-item-map-named config:name="Tables">' + tables +
        '</config:config-item-map-named></config:config-item-map-entry>' +
        '</config:config-item-map-indexed></config:config-item-set>' +
        '</office:settings></office:document-settings>';
}
function buildODS() {
    return zipStore(buildODSEntries());
}
/* .ods bytes, deflated entries (mimetype stored first). */
async function buildODSCompressed() {
    return zipDeflate(buildODSEntries());
}
async function exportODS() {
    const name = currentFileName.replace(/\.(jsheet|json|csv|ods)$/i, '') + '.ods';
    downloadFile(name, await buildODSCompressed(), ODS_MIMETYPE);
    setStatus('Exported ' + name);
}

/* ---------- zip reader (central directory + inflate) ---------- */
function readZipDirectory(bytes: Uint8Array): Map<string, ZipDirEntry> {
    if (bytes.length < 22) throw new Error('Not a zip/ODS file (too small)');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let eocd = -1;
    const min = Math.max(0, bytes.length - 22 - 65536);
    for (let i = bytes.length - 22; i >= min; i--) {
        if (view.getUint32(i, true) === 0x06054b50) {
            if (i + 22 + view.getUint16(i + 20, true) === bytes.length) { eocd = i; break; }
        }
    }
    if (eocd < 0) throw new Error('Not a zip/ODS file (no end-of-central-directory record)');
    const count = view.getUint16(eocd + 10, true);
    let off = view.getUint32(eocd + 16, true);
    if (count === 0xFFFF || off === 0xFFFFFFFF)
        throw new Error('ZIP64 ODS files are not supported');
    const dec = new TextDecoder();
    const entries = new Map<string, ZipDirEntry>();
    for (let n = 0; n < count; n++) {
        if (off + 46 > bytes.length || view.getUint32(off, true) !== 0x02014b50)
            throw new Error('Corrupt zip central directory');
        const entry: ZipDirEntry = {
            flags: view.getUint16(off + 8, true),
            method: view.getUint16(off + 10, true),
            crc: view.getUint32(off + 16, true),
            compSize: view.getUint32(off + 20, true),
            uncompSize: view.getUint32(off + 24, true),
            localOffset: view.getUint32(off + 42, true)
        };
        const nameLen = view.getUint16(off + 28, true);
        const extraLen = view.getUint16(off + 30, true);
        const commentLen = view.getUint16(off + 32, true);
        if (entry.compSize === 0xFFFFFFFF || entry.uncompSize === 0xFFFFFFFF ||
            entry.localOffset === 0xFFFFFFFF)
            throw new Error('ZIP64 ODS files are not supported');
        if (off + 46 + nameLen + extraLen + commentLen > bytes.length)
            throw new Error('Corrupt zip central directory (truncated entry)');
        entry.name = dec.decode(bytes.subarray(off + 46, off + 46 + nameLen));
        if (entry.name.length > 1024)
            throw new Error('Corrupt zip central directory (entry name too long)');
        if (entries.has(entry.name))
            throw new Error('Corrupt zip file (duplicate entry ' + entry.name + ')');
        entries.set(entry.name as string, entry);
        off += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
}
async function inflateCappedEntry(comp: Uint8Array, cap: number): Promise<Uint8Array<ArrayBuffer>> {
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
async function extractZipEntry(bytes: Uint8Array, entry: ZipDirEntry): Promise<Uint8Array> {
    if (entry.flags & 1) throw new Error('Encrypted ODS entries are not supported');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const off = entry.localOffset;
    if (off + 30 > bytes.length || view.getUint32(off, true) !== 0x04034b50)
        throw new Error('Corrupt zip local header for ' + entry.name);
    const nameLen = view.getUint16(off + 26, true);
    const extraLen = view.getUint16(off + 28, true);
    const start = off + 30 + nameLen + extraLen;
    const comp = bytes.subarray(start, start + entry.compSize);
    if (comp.length !== entry.compSize)
        throw new Error('Truncated zip entry ' + entry.name);
    let data: Uint8Array;
    if (entry.method === 0) {
        data = new Uint8Array(comp);
    } else if (entry.method === 8) {
        if (typeof DecompressionStream === 'undefined')
            throw new Error('This browser cannot inflate compressed ODS entries ' +
                '(no DecompressionStream) — try a current Chrome, Edge, Firefox or Safari');
        try {
            data = await inflateCappedEntry(comp, entry.uncompSize);
        } catch (e) {
            throw new Error('Could not inflate ODS entry ' + entry.name + ': ' +
                ((e && (e as Error).message) || e));
        }
    } else {
        throw new Error('Unsupported zip compression method ' + entry.method + ' in ODS file');
    }
    if (data.length !== entry.uncompSize)
        throw new Error('Zip entry ' + entry.name + ' has the wrong uncompressed size');
    if (crc32(data) !== entry.crc)
        throw new Error('Zip entry ' + entry.name + ' failed its CRC check');
    return data;
}

/* ---------- ODS import: XML helpers ---------- */
function odsAttr(el: Element | null | undefined, local: string): string | null {
    if (!el || !el.attributes) return null;
    for (let i = 0; i < el.attributes.length; i++) {
        const a = el.attributes[i];
        if (a.localName === local || a.name === local ||
            a.name.slice(-(local.length + 1)) === ':' + local) return a.value;
    }
    return null;
}
function odsEls(root: Element | Document, local: string): Element[] {
    if (root.getElementsByTagNameNS)
        return Array.from(root.getElementsByTagNameNS('*', local));
    return Array.from(root.getElementsByTagName(local));
}
function odsLocalName(el: Element) {
    return el.localName || String(el.tagName || '').split(':').pop();
}
function odsChildEls(el: Element, local?: string): Element[] {
    return Array.from(el.childNodes).filter((n): n is Element =>
        n.nodeType === 1 && (local === undefined || odsLocalName(n as Element) === local));
}
function odsLengthToPx(s: string | null | undefined): number | null {
    if (!s) return null;
    const m = String(s).trim().match(/^([+-]?[\d.]+)\s*(cm|mm|in|pt|pc|px)?$/);
    if (!m) return null;
    const factor = ({ cm: 96 / 2.54, mm: 96 / 25.4, in: 96, pt: 96 / 72, pc: 16, px: 1 } as Record<string, number>)[m[2] || 'px'];
    return parseFloat(m[1]) * factor;
}
function odsFormatFromStyleEl(st: Element): CellFormat {
    const f: CellFormat = {};
    const tp = odsChildEls(st, 'text-properties')[0];
    if (tp) {
        const weight = odsAttr(tp, 'font-weight');
        if (weight === 'bold' || parseInt(weight || '', 10) >= 600) f.fontWeight = 'bold';
        const style = odsAttr(tp, 'font-style');
        if (style === 'italic' || style === 'oblique') f.fontStyle = 'italic';
        const underline = odsAttr(tp, 'text-underline-style');
        if (underline && underline !== 'none') f.textDecoration = 'underline';
        const strike = odsAttr(tp, 'text-line-through-style');
        if (strike && strike !== 'none')
            f.textDecoration = f.textDecoration ? f.textDecoration + ' line-through' : 'line-through';
        const color = odsAttr(tp, 'color');
        if (color && /^#[0-9a-fA-F]{6}$/.test(color)) f.color = color.toLowerCase();
        const sizePx = odsLengthToPx(odsAttr(tp, 'font-size'));
        if (sizePx) f.fontSize = Math.round(sizePx) + 'px';
        const font = odsAttr(tp, 'font-name');
        if (font) {
            const name = font.replace(/^['"]|['"]$/g, '');
            f.fontFamily = /\s/.test(name) ? "'" + name + "'" : name;
        }
    }
    const pp = odsChildEls(st, 'paragraph-properties')[0];
    if (pp) {
        const align = odsAttr(pp, 'text-align');
        if (align === 'start' || align === 'left') f.textAlign = 'left';
        else if (align === 'center') f.textAlign = 'center';
        else if (align === 'end' || align === 'right') f.textAlign = 'right';
    }
    const cp = odsChildEls(st, 'table-cell-properties')[0];
    if (cp) {
        const bg = odsAttr(cp, 'background-color');
        if (bg && /^#[0-9a-fA-F]{6}$/.test(bg)) f.backgroundColor = bg.toLowerCase();
        const wrap = odsAttr(cp, 'wrap-option');
        if (wrap === 'wrap') f.whiteSpace = 'normal';
        else if (wrap === 'no-wrap') f.whiteSpace = 'nowrap';
    }
    return f;
}
function odsNumberFormatFromStyleEl(st: Element, tag: string): string | null {
    if (tag === 'date-style' || tag === 'time-style') {
        // Rebuild a yyyy-mm-dd style pattern from the element sequence.
        let fmt = '';
        for (const child of odsChildEls(st)) {
            const local = odsLocalName(child);
            const long = odsAttr(child, 'style') === 'long';
            if (local === 'year') fmt += long ? 'yyyy' : 'yy';
            else if (local === 'month') fmt += long ? 'mm' : 'm';
            else if (local === 'day') fmt += long ? 'dd' : 'd';
            else if (local === 'hours') fmt += long ? 'hh' : 'h';
            else if (local === 'minutes') fmt += long ? 'mm' : 'm';
            else if (local === 'seconds') fmt += 'ss';
            else if (local === 'text') fmt += child.textContent;
        }
        return fmt || null;
    }
    const numEl = odsEls(st, 'number')[0] || odsEls(st, 'scientific-number')[0];
    let decimals: number | null = null, grouping = false;
    if (numEl) {
        const minDec = odsAttr(numEl, 'min-decimal-places');
        const dec = odsAttr(numEl, 'decimal-places');
        if (minDec !== null) decimals = parseInt(minDec, 10) || 0;
        else if (dec !== null) decimals = parseInt(dec, 10) || 0;
        grouping = odsAttr(numEl, 'grouping') === 'true';
    }
    let symbol = '';
    odsEls(st, 'currency-symbol').forEach(t => { symbol += (t.textContent as string).trim(); });
    let texts = '';
    odsChildEls(st, 'text').forEach(t => { texts += t.textContent as string; });
    if (!symbol && texts.indexOf('£') !== -1) symbol = '£';
    const pct = tag === 'percentage-style' || texts.indexOf('%') !== -1;
    if (symbol && symbol !== '£') return null; // app number formats only know £
    if (decimals === null && !grouping && !symbol && !pct) return null; // general
    const d = decimals || 0;
    return (symbol ? '£' : '') + (grouping ? '#,##0' : '0') +
        (d > 0 ? '.' + '0'.repeat(d) : '') + (pct ? '%' : '');
}
function collectODSStyles(doc: Document, cellStyles: Map<string, OdsCellStyle>, numberStyles: Map<string, string | null>, columnStyles: Map<string, number>) {
    for (const st of odsEls(doc, 'style')) {
        const name = odsAttr(st, 'name');
        if (!name) continue;
        const family = odsAttr(st, 'family');
        if (family === 'table-cell') {
            cellStyles.set(name, {
                parent: odsAttr(st, 'parent-style-name'),
                dataStyle: odsAttr(st, 'data-style-name'),
                format: odsFormatFromStyleEl(st),
                maps: odsChildEls(st, 'map').map(m => ({
                    condition: odsAttr(m, 'condition'),
                    applyStyle: odsAttr(m, 'apply-style-name') }))
            });
        } else if (family === 'table-column') {
            const props = odsChildEls(st, 'table-column-properties')[0];
            const width = props ? odsLengthToPx(odsAttr(props, 'column-width')) : null;
            if (width) columnStyles.set(name, width);
        }
    }
    for (const tag of ['number-style', 'percentage-style', 'currency-style',
                       'date-style', 'time-style']) {
        for (const st of odsEls(doc, tag)) {
            const name = odsAttr(st, 'name');
            if (name) numberStyles.set(name, odsNumberFormatFromStyleEl(st, tag));
        }
    }
}
function odsParagraphText(p: Element) {
    let out = '';
    const walk = (node: Node) => {
        for (const child of Array.from(node.childNodes)) {
            if (child.nodeType === 3) out += child.nodeValue as string;
            else if (child.nodeType === 1) {
                const local = odsLocalName(child as Element);
                if (local === 's') out += ' '.repeat(parseInt(odsAttr(child as Element, 'c') || '1', 10) || 1);
                else if (local === 'tab') out += '\t';
                else if (local === 'line-break') out += '\n';
                else walk(child);
            }
        }
    };
    walk(p);
    return out;
}
function odsCellText(cellEl: Element) {
    return odsChildEls(cellEl, 'p').map(odsParagraphText).join('\n');
}

/* ODF chart range address ("$Sheet1.$B$2:$Sheet1.$B$5") ->
   {sheet, r1,c1,r2,c2} or null (e.g. local-table). */
function parseOdfRangeAddress(address: string | null | undefined): OdfRange | null {
    if (!address) return null;
    const parts: string[] = [];
    let cur = '', inQuote = false;
    for (let i = 0; i < address.length; i++) {
        const ch = address[i];
        if (ch === "'") {
            if (inQuote && address[i + 1] === "'") { cur += "''"; i++; continue; }
            inQuote = !inQuote; cur += ch;
        } else if (ch === ':' && !inQuote) { parts.push(cur); cur = ''; }
        else cur += ch;
    }
    parts.push(cur);
    if (parts.length > 2) return null;
    try {
        const endpoints = parts.map(odfEndpointToApp);
        const sheet = endpoints[0].sheet ||
            (endpoints[1] ? endpoints[1].sheet : null);
        if (!sheet || sheet === 'local-table') return null;
        const a = parseCellRef(endpoints[0].ref);
        const b = parseCellRef(endpoints[endpoints.length - 1].ref);
        if (!a || !b) return null;
        return { sheet, r1: Math.min(a.row, b.row), r2: Math.max(a.row, b.row),
                 c1: Math.min(a.col, b.col), c2: Math.max(a.col, b.col) };
    } catch { return null; }
}
function appRangeFromOdf(bounds: OdfRange, ownerSheetName: string) {
    const prefix = bounds.sheet &&
        bounds.sheet.toLowerCase() !== String(ownerSheetName).toLowerCase()
        ? qualifySheetName(bounds.sheet) + '!' : '';
    return prefix + getCellRef(bounds.r1, bounds.c1) + ':' +
           getCellRef(bounds.r2, bounds.c2);
}
/* Parse an embedded chart object (Object N/content.xml) into app
   charts for the sheet that frames it. One app chart per series;
   snapshot (local-table) series become legacy data charts. */
function parseODSChart(chartXml: string, ownerSheetName: string): SheetChart[] {
    const doc = new DOMParser().parseFromString(chartXml, 'text/xml');
    if (odsEls(doc, 'parsererror').length) return [];
    // office:chart wraps chart:chart; both have local name "chart".
    const chartEl = odsEls(doc, 'chart').find(el => odsAttr(el, 'class'));
    if (!chartEl) return [];
    const classMap: Record<string, string> = { 'chart:bar': 'bar', 'chart:line': 'line',
                       'chart:circle': 'pie', 'chart:area': 'line',
                       'chart:scatter': 'line' };
    const chartClass = odsAttr(chartEl, 'class') || '';
    const type = classMap[chartClass];
    if (!type) return [];
    let title = '';
    const titleEl = odsChildEls(chartEl, 'title')[0];
    if (titleEl) title = odsChildEls(titleEl, 'p').map(odsParagraphText).join(' ').trim();
    let categories: OdfRange | null = null;
    const categoriesEl = odsEls(chartEl, 'categories')[0];
    if (categoriesEl)
        categories = parseOdfRangeAddress(odsAttr(categoriesEl, 'cell-range-address'));
    // Cached local table (snapshot data + labels fallback).
    const localData: ChartData = { labels: [], values: [] };
    const localTable = odsEls(chartEl, 'table')
        .find(t => odsAttr(t, 'name') === 'local-table');
    if (localTable) {
        const rows = odsChildEls(localTable, 'table-row');
        rows.slice(1).forEach(rowEl => {
            const cellEls = odsChildEls(rowEl, 'table-cell');
            if (cellEls.length < 2) return;
            const label = odsCellText(cellEls[0]);
            const rawValue = odsAttr(cellEls[1], 'value');
            const value = rawValue !== null ? parseFloat(rawValue)
                                            : parseFloat(odsCellText(cellEls[1]));
            if (isFinite(value)) {
                localData.labels.push(label);
                localData.values.push(value);
            }
        });
    }
    const charts: SheetChart[] = [];
    const seriesEls = odsEls(chartEl, 'series');
    seriesEls.forEach((seriesEl, seriesIndex) => {
        const seriesType = classMap[odsAttr(seriesEl, 'class') || ''] || type;
        const values = parseOdfRangeAddress(
            odsAttr(seriesEl, 'values-cell-range-address'));
        const chartTitle = seriesEls.length > 1 && title
            ? title + ' (' + (seriesIndex + 1) + ')' : title;
        if (!values) {
            if (localData.values.length && seriesIndex === 0)
                charts.push({ id: ++chartSeq, type: seriesType, range: null,
                              title: chartTitle, data: localData });
            return;
        }
        let range: string, categoriesRange: string | null = null;
        if (categories && categories.sheet === values.sheet &&
            categories.c2 === values.c1 - 1 &&
            categories.r1 === values.r1 && categories.r2 === values.r2) {
            // Adjacent label column: the app's two-column range form.
            range = appRangeFromOdf({ sheet: values.sheet, r1: values.r1,
                r2: values.r2, c1: categories.c1, c2: values.c2 }, ownerSheetName);
        } else {
            range = appRangeFromOdf(values, ownerSheetName);
            if (categories)
                categoriesRange = appRangeFromOdf(categories, ownerSheetName);
        }
        charts.push({ id: ++chartSeq, type: seriesType, range,
                      categoriesRange, title: chartTitle });
    });
    return charts;
}

/* Parse content.xml (+ optional styles.xml, + embedded chart
   objects {path: xml}) into {sheets, cells, colWidths, sheetName,
   sheetCount, truncated, untranslated, chartCount}. The bare
   cells/colWidths/sheetName fields describe the first sheet. */
function parseODSContent(contentXml: string, stylesXml: string | null | undefined, chartObjects: Record<string, string> | null | undefined, settingsXml: string | null | undefined) {
    if (typeof DOMParser === 'undefined')
        throw new Error('DOMParser is not available in this browser');
    const parseXml = (xml: string, what: string) => {
        const doc = new DOMParser().parseFromString(xml, 'text/xml');
        if (odsEls(doc, 'parsererror').length)
            throw new Error('ODS ' + what + ' is not well-formed XML');
        return doc;
    };
    const doc = parseXml(contentXml, 'content.xml');
    const cellStyles = new Map<string, OdsCellStyle>(), numberStyles = new Map<string, string | null>(), columnStyles = new Map<string, number>();
    if (stylesXml) {
        try { collectODSStyles(parseXml(stylesXml, 'styles.xml'), cellStyles, numberStyles, columnStyles); }
        catch { /* named styles are a bonus; content.xml still parses */ }
    }
    collectODSStyles(doc, cellStyles, numberStyles, columnStyles);
    const tables = odsEls(doc, 'table');
    if (!tables.length) throw new Error('ODS file contains no table');
    let truncated = false, untranslated = 0, chartCount = 0;
    const sheetsOut: OdsSheetOut[] = [];
    const resolveStyle = (name: string | null | undefined, seen?: Set<string>): { format: CellFormat; numberFormat: string | null } => {
        // -> {format, numberFormat} following parent-style-name chains.
        if (!name || !cellStyles.has(name) || (seen && seen.has(name)))
            return { format: {}, numberFormat: null };
        seen = seen || new Set();
        seen.add(name);
        const entry = cellStyles.get(name)!;
        const parent = resolveStyle(entry.parent, seen);
        return {
            format: Object.assign({}, parent.format, entry.format),
            numberFormat: entry.dataStyle && numberStyles.has(entry.dataStyle)
                ? numberStyles.get(entry.dataStyle) as string | null : parent.numberFormat
        };
    };
    for (const table of tables) {
    const sheetName = odsAttr(table, 'name') || ('Sheet' + (sheetsOut.length + 1));
    const colWidths: number[] = new Array(COLS).fill(DEFAULT_COL_WIDTH);
    const colDefaultStyle: (string | null)[] = new Array(COLS).fill(null);
    let colIndex = 0;
    for (const colEl of odsChildEls(table, 'table-column')) {
        const repeat = Math.min(parseInt(odsAttr(colEl, 'number-columns-repeated') || '1', 10) || 1, 100000);
        const width = columnStyles.get(odsAttr(colEl, 'style-name') || '');
        const defStyle = odsAttr(colEl, 'default-cell-style-name');
        for (let k = 0; k < repeat && colIndex < COLS; k++, colIndex++) {
            if (width) colWidths[colIndex] = Math.max(30, Math.min(600, Math.round(width)));
            colDefaultStyle[colIndex] = defStyle;
        }
        if (colIndex >= COLS) break;
    }
    const outCells: Record<string, SerializedCell> = {};
    const outMerges: Bounds[] = [];
    const condAccum = new Map<string, { map: { condition: string | null; applyStyle: string | null }; range: Bounds }>();
    const rowEls: Element[] = [];
    const collectRows = (el: Element) => {
        for (const child of odsChildEls(el)) {
            const local = odsLocalName(child);
            if (local === 'table-row') rowEls.push(child);
            else if (local === 'table-header-rows' || local === 'table-rows' ||
                     local === 'table-row-group') collectRows(child);
        }
    };
    collectRows(table);
    let rowIndex = 0;
    for (const rowEl of rowEls) {
        const rowRepeat = Math.min(parseInt(odsAttr(rowEl, 'number-rows-repeated') || '1', 10) || 1, 1000000);
        const rowDefaultStyle = odsAttr(rowEl, 'default-cell-style-name');
        const cellEls = odsChildEls(rowEl).filter(el =>
            odsLocalName(el) === 'table-cell' || odsLocalName(el) === 'covered-table-cell');
        const rowHasContent = cellEls.some(el => {
            if (odsAttr(el, 'value-type') !== null || odsAttr(el, 'formula') !== null ||
                odsCellText(el) !== '') return true;
            const styleName = odsAttr(el, 'style-name');
            if (!styleName) return false;
            const resolved = resolveStyle(styleName);
            return Object.keys(resolved.format).length > 0 || !!resolved.numberFormat;
        });
        if (!rowHasContent) { rowIndex += rowRepeat; continue; }
        for (let rep = 0; rep < rowRepeat; rep++, rowIndex++) {
            if (rowIndex >= ROWS) { truncated = true; break; }
            let c = 0;
            for (const cellEl of cellEls) {
                const repeat = Math.min(
                    parseInt(odsAttr(cellEl, 'number-columns-repeated') || '1', 10) || 1, 100000);
                const covered = odsLocalName(cellEl) === 'covered-table-cell';
                const valueType = odsAttr(cellEl, 'value-type');
                const formula = odsAttr(cellEl, 'formula');
                const hasContent = !covered && (valueType !== null || formula !== null ||
                    odsCellText(cellEl) !== '');
                if (!hasContent && !odsAttr(cellEl, 'style-name')) { c += repeat; continue; }
                for (let k = 0; k < repeat; k++, c++) {
                    if (c >= COLS) { if (hasContent) truncated = true; continue; }
                    if (covered) continue;
                    const resolved = resolveStyle(odsAttr(cellEl, 'style-name') ||
                        rowDefaultStyle || colDefaultStyle[c]);
                    const format = Object.assign({}, resolved.format);
                    // Column/row default styles apply underneath the cell style.
                    if (odsAttr(cellEl, 'style-name')) {
                        const under = resolveStyle(rowDefaultStyle || colDefaultStyle[c]);
                        for (const key in under.format)
                            if (!(key in format)) format[key] = under.format[key];
                        if (resolved.numberFormat === null && under.numberFormat)
                            format.numberFormat = under.numberFormat;
                    }
                    if (resolved.numberFormat && valueType !== 'string' &&
                        valueType !== 'boolean')
                        format.numberFormat = resolved.numberFormat;
                    let value = '';
                    if (formula) {
                        try { value = '=' + formulaFromODF(formula, sheetName); }
                        catch { untranslated++; value = odsCachedValue(cellEl, valueType, format); }
                    } else {
                        value = odsCachedValue(cellEl, valueType, format);
                    }
                    if (valueType === 'date' && !format.numberFormat)
                        format.numberFormat = String(value).indexOf('T') !== -1
                            ? 'yyyy-mm-dd hh:mm' : 'yyyy-mm-dd';
                    if (valueType === 'time' && !format.numberFormat)
                        format.numberFormat = 'hh:mm:ss';
                    if (value !== '' || Object.keys(format).length)
                        outCells[getCellRef(rowIndex, c)] = { value, format };
                    const spanC = parseInt(odsAttr(cellEl, 'number-columns-spanned') || '1', 10);
                    const spanR = parseInt(odsAttr(cellEl, 'number-rows-spanned') || '1', 10);
                    if (spanC > 1 || spanR > 1)
                        outMerges.push({ startRow: rowIndex, startCol: c,
                            endRow: Math.min(ROWS - 1, rowIndex + spanR - 1),
                            endCol: Math.min(COLS - 1, c + spanC - 1) });
                    const styleEntry = cellStyles.get(odsAttr(cellEl, 'style-name') || '');
                    if (styleEntry && styleEntry.maps) {
                        for (const map of styleEntry.maps) {
                            const key = map.condition + '|' + map.applyStyle;
                            if (!condAccum.has(key))
                                condAccum.set(key, { map, range: {
                                    startRow: rowIndex, endRow: rowIndex,
                                    startCol: c, endCol: c } });
                            const acc = condAccum.get(key)!;
                            acc.range.startRow = Math.min(acc.range.startRow, rowIndex);
                            acc.range.endRow = Math.max(acc.range.endRow, rowIndex);
                            acc.range.startCol = Math.min(acc.range.startCol, c);
                            acc.range.endCol = Math.max(acc.range.endCol, c);
                        }
                    }
                }
            }
        }
        if (rowIndex >= ROWS && rowRepeat > 1) truncated = truncated || rowHasContent;
    }
    const sheetCharts: SheetChart[] = [];
    if (chartObjects) {
        for (const frame of odsEls(table, 'frame')) {
            const objectEl = odsChildEls(frame, 'object')[0];
            const href = objectEl ? odsAttr(objectEl, 'href') : null;
            if (!href) continue;
            const path = href.replace(/^\.\//, '').replace(/\/$/, '');
            const chartXml = chartObjects[path];
            if (!chartXml) continue;
            try {
                const parsedCharts = parseODSChart(chartXml, sheetName);
                sheetCharts.push.apply(sheetCharts, parsedCharts);
                chartCount += parsedCharts.length;
            } catch { /* a broken chart object must not sink the import */ }
        }
    }
    const outCond: CondRule[] = [];
    for (const { map, range } of condAccum.values()) {
        const cond = String(map.condition || '');
        let rule: { op: string; value: string | number; value2?: string | number } | null = null;
        const between = cond.match(/cell-content\(\)\s+between\s+(\S+)\s+and\s+(\S+)/i);
        const cmp = cond.match(/cell-content\(\)\s*(>=|<=|<>|=|>|<)\s*"?([^"]*)"?/);
        if (between) rule = { op:'between', value: parseFloat(between[1]),
                              value2: parseFloat(between[2]) };
        else if (cmp) rule = { op: cmp[1],
            value: isFinite(parseFloat(cmp[2])) ? parseFloat(cmp[2]) : cmp[2] };
        if (!rule) continue;
        const applied = resolveStyle(map.applyStyle).format;
        outCond.push(Object.assign({ range, style: {
            backgroundColor: applied.backgroundColor || '',
            color: applied.color || '',
            fontWeight: applied.fontWeight || '' } }, rule));
    }
    for (const cf of odsEls(doc, 'conditional-format')) {
        const addr = parseOdfRangeAddress(
            odsAttr(cf, 'target-range-address'));
        if (!addr || addr.sheet !== sheetName) continue;
        const range = { startRow: addr.r1, startCol: addr.c1,
                        endRow: addr.r2, endCol: addr.c2 };
        const scale = odsChildEls(cf, 'color-scale')[0];
        const bar = odsChildEls(cf, 'data-bar')[0];
        if (scale) {
            const entries = odsChildEls(scale, 'color-scale-entry');
            const byType = (t: string) => entries.find(e =>
                odsAttr(e, 'type') === t);
            const minE = byType('minimum'), maxE = byType('maximum');
            const midE = entries.find(e =>
                ['percentile','percent','value'].includes(odsAttr(e, 'type') as string));
            outCond.push({ range, op: 'colorscale', style: {},
                minColor: cleanHexColor(minE && odsAttr(minE, 'color'), '#f8696b'),
                midColor: cleanHexColor(midE && odsAttr(midE, 'color'), ''),
                maxColor: cleanHexColor(maxE && odsAttr(maxE, 'color'), '#63be7b') });
        } else if (bar) {
            outCond.push({ range, op: 'databar', style: {},
                barColor: cleanHexColor(odsAttr(bar, 'positive-color'),
                    '#638ec6') });
        }
    }
    sheetsOut.push({ name: sheetName, cells: outCells, charts: sheetCharts,
                     colWidths, merges: outMerges, condFormats: outCond });
    }
    const importedNamed: Record<string, string> = {};
    for (const nr of odsEls(doc, 'named-range')) {
        const nm = String(odsAttr(nr, 'name') || '').toUpperCase();
        const addr = parseOdfRangeAddress(odsAttr(nr, 'cell-range-address'));
        if (/^[A-Z_][A-Z0-9_]*$/.test(nm) && addr && addr.sheet)
            importedNamed[nm] = qualifySheetName(addr.sheet) + '!' +
                getCellRef(addr.r1, addr.c1) + ':' + getCellRef(addr.r2, addr.c2);
    }
    for (const dbr of odsEls(doc, 'database-range')) {
        const addr = parseOdfRangeAddress(odsAttr(dbr, 'target-range-address'));
        if (!addr || !addr.sheet) continue;
        const target = sheetsOut.find(sh => sh.name.toLowerCase() === addr.sheet.toLowerCase());
        if (!target) continue;
        const criteria: Record<string, FilterCriterion> = {};
        for (const condEl of odsEls(dbr, 'filter-condition')) {
            const field = parseInt(odsAttr(condEl, 'field-number') || '0', 10);
            const opRaw = odsAttr(condEl, 'operator') || '=';
            const valRaw = odsAttr(condEl, 'value') || '';
            const isNum = odsAttr(condEl, 'data-type') === 'number';
            criteria[addr.c1 + field] = {
                op: opRaw === 'match' ? 'contains' : opRaw,
                value: opRaw === 'match' ? valRaw.replace(/^\.\*|\.\*$/g, '')
                    : isNum ? parseFloat(valRaw) : valRaw };
        }
        target.filter = { range: { startRow: addr.r1, endRow: addr.r2,
                                   startCol: addr.c1, endCol: addr.c2 }, criteria };
    }
    if (settingsXml) {
        // Freeze panes from view settings (split mode 2 = frozen).
        const entryRe = /<config:config-item-map-entry config:name="([^"]+)">([\s\S]*?)<\/config:config-item-map-entry>/g;
        let m: RegExpExecArray | null;
        while ((m = entryRe.exec(settingsXml)) !== null) {
            const entryMatch = m;
            const target = sheetsOut.find(sh =>
                sh.name.toLowerCase() === entryMatch[1].toLowerCase());
            if (!target) continue;
            const get = (n: string) => {
                const mm = entryMatch[2].match(new RegExp(
                    'config:name="' + n + '"[^>]*>([^<]*)<'));
                return mm ? parseInt(mm[1], 10) : 0;
            };
            target.freeze = {
                rows: get('VerticalSplitMode') === 2 ? get('VerticalSplitPosition') : 0,
                cols: get('HorizontalSplitMode') === 2 ? get('HorizontalSplitPosition') : 0
            };
        }
    }
    return { sheets: sheetsOut, namedRanges: importedNamed, cells: sheetsOut[0].cells,
             colWidths: sheetsOut[0].colWidths,
             sheetName: sheetsOut[0].name, sheetCount: tables.length,
             truncated, untranslated, chartCount };
}
function odsCachedValue(cellEl: Element, valueType: string | null, format: CellFormat): string {
    switch (valueType) {
        case 'float': case 'percentage': case 'currency': {
            const v = odsAttr(cellEl, 'value');
            if (v !== null && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(v.trim())) {
                if (valueType === 'percentage' && !format.numberFormat)
                    format.numberFormat = '0.00%';
                return v.trim();
            }
            return odsCellText(cellEl);
        }
        case 'boolean':
            return odsAttr(cellEl, 'boolean-value') === 'true' ? 'TRUE' : 'FALSE';
        case 'date': return odsAttr(cellEl, 'date-value') || odsCellText(cellEl);
        case 'time': {
            const duration = odsAttr(cellEl, 'time-value') || '';
            const m = duration.match(/^PT(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?$/);
            if (m) {
                const seconds = (+(m[1] || 0)) * 3600 + (+(m[2] || 0)) * 60 +
                                (+(m[3] || 0));
                return String(seconds / 86400);
            }
            return odsCellText(cellEl);
        }
        case 'string': return odsCellText(cellEl);
        case 'error': return odsCellText(cellEl);
        default: {
            const text = odsCellText(cellEl);
            return text;
        }
    }
}
/* Parse .ods bytes -> parseODSContent result. Async (inflate). */
async function parseODS(buffer: ArrayBuffer | Uint8Array) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const entries = readZipDirectory(bytes);
    const dec = new TextDecoder('utf-8');
    if (entries.has('mimetype')) {
        const mt = dec.decode(await extractZipEntry(bytes, entries.get('mimetype')!)).trim();
        if (mt && mt !== ODS_MIMETYPE)
            throw new Error('Not an ODS spreadsheet (mimetype ' + mt + ')');
    }
    if (!entries.has('content.xml'))
        throw new Error('ODS file has no content.xml');
    const contentXml = dec.decode(await extractZipEntry(bytes, entries.get('content.xml')!));
    let stylesXml: string | null = null;
    if (entries.has('styles.xml')) {
        try { stylesXml = dec.decode(await extractZipEntry(bytes, entries.get('styles.xml')!)); }
        catch { stylesXml = null; }
    }
    const chartObjects: Record<string, string> = {};
    for (const [name, entry] of entries) {
        const m = name.match(/^(Object[^\/]*)\/content\.xml$/);
        if (!m) continue;
        try {
            chartObjects[m[1]] = dec.decode(await extractZipEntry(bytes, entry));
        } catch { /* chart is a bonus; sheets still import */ }
    }
    let settingsXml: string | null = null;
    if (entries.has('settings.xml')) {
        try { settingsXml = dec.decode(await extractZipEntry(bytes, entries.get('settings.xml')!)); }
        catch { settingsXml = null; }
    }
    return parseODSContent(contentXml, stylesXml, chartObjects, settingsXml);
}
async function importODSBuffer(buffer: ArrayBuffer | Uint8Array, fileName?: string) {
    const parsed = await parseODS(buffer);
    pushUndo();
    loadStateData({ sheets: parsed.sheets, namedRanges: parsed.namedRanges, activeSheet: 0,
                    fileName: fileName ? nativeFileName(fileName) : null });
    markDirty();
    selectCell(0, 0, false);
    const notes: string[] = [];
    if (parsed.sheetCount > 1) notes.push(parsed.sheetCount + ' sheets');
    if (parsed.chartCount) notes.push(parsed.chartCount + ' chart(s)');
    if (parsed.truncated) notes.push('truncated to ' + COLS + '×' + ROWS + ' grid');
    if (parsed.untranslated)
        notes.push(parsed.untranslated + ' formula(s) kept as cached values');
    setStatus('Imported ' + (fileName || 'ODS file') +
        (notes.length ? ' (' + notes.join('; ') + ')' : ''));
    return parsed;
}

/* ============================================================
   OOXML (.xlsx) export / import: gate before charging.
   Hand-rolled, no library. Export: all sheets, values,
   formulas with cached results, inline strings. Import:
   shared/inline strings, numbers, booleans, formulas
   (shared formulas degraded to cached value). Native save
   stays .ods; .xlsx is Export/Import only. Cell styles,
   conditional formats, native bar/line/pie charts, merges,
   freeze panes, AutoFilter and named ranges cross both ways
   within the app model; 1904-system dates import correctly.
   No borders/top-10/data-validation/print-setup in the model,
   so those drop on import and are counted in `dropped`.
   ============================================================ */
const XLSX_MIMETYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/* Bounds for untrusted .xlsx input (and sane export sizes). The
   grid itself is ROWS x COLS; anything beyond is truncated. */
const XLSX_CAPS = { inputBytes: 32 * 1024 * 1024, entries: 512,
    partBytes: 16 * 1024 * 1024, totalBytes: 64 * 1024 * 1024,
    sheets: 64, sharedStrings: 100000, styleParts: 8192,
    condPerSheet: 256, chartsPerSheet: 64, seriesPerChart: 16,
    chartPoints: 1000, cellText: 32767 };
function xlsxSheetName(name: unknown, used: Set<string>) {
    let n = String(name || 'Sheet').replace(/[\[\]:*?\/\\]/g, ' ').trim() || 'Sheet';
    n = n.slice(0, 31);
    let base = n, k = 2;
    while (used.has(n.toLowerCase())) { const suffix = ' ' + k++; n = base.slice(0, 31 - suffix.length) + suffix; }
    used.add(n.toLowerCase());
    return n;
}
/* Strip characters XML 1.0 cannot carry, cap length, then escape. */
function xlsxCleanText(s: unknown, cap?: number) {
    let out = String(s === null || s === undefined ? '' : s)
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
        .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/g, '\uFFFD')
        .replace(/(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '$1\uFFFD');
    if (cap && out.length > cap) out = out.slice(0, cap);
    return out;
}
function xlsxEsc(s: unknown, cap?: number) { return xmlEscape(xlsxCleanText(s, cap)); }
function xlsxEscAttr(s: unknown, cap?: number) { return xmlAttr(xlsxCleanText(s, cap)); }
const XLSX_NAMED_COLORS: Record<string, string> = { black: '#000000', white: '#ffffff',
    red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00',
    orange: '#ffa500', purple: '#800080', grey: '#808080', gray: '#808080',
    pink: '#ffc0cb', brown: '#a52a2a', cyan: '#00ffff', magenta: '#ff00ff',
    lime: '#00ff00', navy: '#000080', teal: '#008080', maroon: '#800000',
    olive: '#808000', silver: '#c0c0c0', gold: '#ffd700' };
/* Model colour (hex, #rgb, rgb(), or a common name from the cond-fmt
   prompt) -> '#rrggbb', or null when unrecognised. */
function xlsxColorHex(v: unknown): string | null {
    if (typeof v !== 'string') return null;
    const s = v.trim().toLowerCase();
    if (XLSX_NAMED_COLORS[s]) return XLSX_NAMED_COLORS[s];
    let m = s.match(/^#([0-9a-f]{3})$/);
    if (m) return '#' + m[1].split('').map(ch => ch + ch).join('');
    if (/^#[0-9a-f]{6}$/.test(s)) return s;
    m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    if (m) return '#' + m.slice(1, 4).map(n =>
        Math.max(0, Math.min(255, parseInt(n, 10)))
            .toString(16).padStart(2, '0')).join('');
    return null;
}
function xlsxRgbAttr(hex: string) { return 'FF' + hex.slice(1).toUpperCase(); }
const XLSX_INDEXED_COLORS = ('000000 FFFFFF FF0000 00FF00 0000FF FFFF00 ' +
    'FF00FF 00FFFF 000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF ' +
    '00FFFF 800000 008000 000080 808000 800080 008080 C0C0C0 808080 ' +
    '9999FF 993366 FFFFCC CCFFFF 660066 FF8080 0066CC CCCCFF 000080 ' +
    'FF00FF FFFF00 00FFFF 800080 800000 008080 0000FF 00CCFF CCFFFF ' +
    'CCFFCC FFFF99 99CCFF FF99CC CC99FF FFCC99 3366FF 33CCCC 99CC00 ' +
    'FFCC00 FF9900 FF6600 666699 969696 003366 339966 003300 333300 ' +
    '993300 993366 333399 333333').split(' ');
const XLSX_THEME_COLORS = ['FFFFFF', '000000', 'E7E6E6', '44546A',
    '4472C4', 'ED7D31', 'A5A5A5', 'FFC000', '5B9BD5', '70AD47',
    '0563C1', '954F72'];
/* A <color .../> attribute set -> '#rrggbb' or null (auto/system). */
function xlsxParseColorAttrs(attrs: string | null | undefined) {
    if (!attrs) return null;
    const rgb = xlsxAttr(attrs, 'rgb');
    if (rgb && /^[0-9a-fA-F]{8}$/.test(rgb)) {
        if (/^00/.test(rgb) && !/^00000000$/.test(rgb)) return null;
        return '#' + rgb.slice(2).toLowerCase();
    }
    if (rgb && /^[0-9a-fA-F]{6}$/.test(rgb)) return '#' + rgb.toLowerCase();
    const theme = parseInt(String(xlsxAttr(attrs, 'theme')), 10);
    if (isFinite(theme) && XLSX_THEME_COLORS[theme]) {
        const base = XLSX_THEME_COLORS[theme];
        const tint = parseFloat(String(xlsxAttr(attrs, 'tint'))) || 0;
        const ch = (i: number) => {
            let c = parseInt(base.slice(i, i + 2), 16);
            c = tint > 0 ? c * (1 - tint) + 255 * tint : c * (1 + tint);
            return Math.max(0, Math.min(255, Math.round(c)))
                .toString(16).padStart(2, '0');
        };
        return '#' + ch(0) + ch(2) + ch(4);
    }
    const indexed = parseInt(String(xlsxAttr(attrs, 'indexed')), 10);
    if (isFinite(indexed) && XLSX_INDEXED_COLORS[indexed])
        return '#' + XLSX_INDEXED_COLORS[indexed].toLowerCase();
    return null;
}
function xlsxFontName(family: unknown): string | null {
    if (typeof family !== 'string') return null;
    let name = family.split(',')[0].trim().replace(/^['"]|['"]$/g, '').trim();
    const generic: Record<string, string> = { 'sans-serif': 'Arial', serif: 'Times New Roman',
                      monospace: 'Courier New' };
    if (generic[name.toLowerCase()]) name = generic[name.toLowerCase()];
    name = xlsxCleanText(name, 64).replace(/[<>&"]/g, '').trim();
    return name || null;
}
function xlsxModelFontFamily(name: string) {
    const known: Record<string, string> = { Arial: 'Arial, sans-serif',
        'Courier New': "'Courier New', monospace",
        'Times New Roman': "'Times New Roman', serif",
        Verdana: 'Verdana, sans-serif' };
    if (known[name]) return known[name];
    return /\s/.test(name) ? "'" + name + "'" : name;
}
const XLSX_BUILTIN_NUMFMTS: Record<string, number> = { '0': 1, '0.00': 2, '#,##0': 3,
    '#,##0.00': 4, '0%': 9, '0.00%': 10 };
const XLSX_BUILTIN_NUMFMT_NAMES: Record<number, string> = { 1: '0', 2: '0.00', 3: '#,##0',
    4: '#,##0.00', 9: '0%', 10: '0.00%', 14: 'dd/mm/yyyy',
    20: 'hh:mm', 21: 'hh:mm:ss', 22: 'dd/mm/yyyy hh:mm' };
/* Model number format -> Excel formatCode (quote the currency sign
   so LibreOffice/Excel treat it as a literal). */
function xlsxExportNumFmt(fmt: unknown) {
    return xlsxCleanText(fmt, 255)
        .replace(/£/g, '"£"').replace(/\$/g, '"$"').replace(/€/g, '"€"');
}
/* Excel formatCode -> model format: first section only, locale and
   padding codes dropped, date tokens lower-cased (the app's date
   formatter is lower-case only; LibreOffice writes DD/MM/YYYY). */
function xlsxImportNumFmt(code: unknown): string | null {
    if (typeof code !== 'string') return null;
    let fmt = code.split(';')[0].trim();
    fmt = fmt.replace(/\[\$[^\]]*\]/g, '').replace(/_./g, '')
             .replace(/\*./g, '')
             .replace(/"([£$€])"/g, '$1')
             .replace(/\\(.)/g, '$1') // LibreOffice escapes yyyy\-mm\-dd
             .replace(/\[[^\]]*\]/g, '').trim();
    if (!fmt || /^general$/i.test(fmt) || fmt === '@') return null;
    if (/(yyyy|yy|dd|hh|mmm)/i.test(fmt)) {
        fmt = fmt.replace(/yyyy/gi, 'yyyy').replace(/yy/gi, 'yy')
                 .replace(/dd/gi, 'dd').replace(/hh/gi, 'hh')
                 .replace(/mmm+/gi, 'mm').replace(/mm/g, 'mm')
                 .replace(/MM/g, 'mm').replace(/ss/gi, 'ss')
                 .replace(/AM\/PM/gi, '').trim();
    }
    return fmt.slice(0, 255) || null;
}
function xlsxRangeRef(r1: number, c1: number, r2: number, c2: number) {
    const a = getCellRef(r1, c1), b = getCellRef(r2, c2);
    return a === b ? a : a + ':' + b;
}
function xlsxAbsRangeRef(sheetName: string, r1: number, c1: number, r2: number, c2: number) {
    const sheet = "'" + String(sheetName).replace(/'/g, "''") + "'";
    const cell = (r: number, c: number) => '$' + colLetters(c) + '$' + (r + 1);
    return sheet + '!' + cell(r1, c1) + ':' + cell(r2, c2);
}
/* Resolve one app chart to {labels, values, catRef, valRef} with
   cached points aligned to the referenced rows (blank rows keep
   their slot, unlike getChartData which skips them). Null when the
   chart has no numeric data to export. */
function xlsxChartSeries(chart: SheetChart, ownerIndex: number, exportedNames: string[]): XlsxSeries | null {
    if (!chart || ['bar', 'line', 'pie'].indexOf(chart.type) === -1)
        return null;
    if (!chart.range) {
        const data = chart.data;
        if (!data || !Array.isArray(data.values) || !data.values.length)
            return null;
        const n = Math.min(data.values.length, XLSX_CAPS.chartPoints);
        const labels: string[] = [], values: (number | null)[] = [];
        for (let i = 0; i < n; i++) {
            labels.push(xlsxCleanText(
                (data.labels && data.labels[i]) || ('Item ' + (i + 1)), 512));
            const v = parseFloat(String(data.values[i]));
            values.push(isFinite(v) ? v : 0);
        }
        return { labels, values, catRef: null, valRef: null };
    }
    const b = parseRangeString(chart.range, null, ownerIndex);
    if (!b || b.sheetIndex === -1 || !sheets[b.sheetIndex]) return null;
    const catB = chart.categoriesRange
        ? parseRangeString(chart.categoriesRange, null, ownerIndex) : null;
    let valCol = b.startCol, catBounds = null;
    if (catB && catB.sheetIndex !== -1) catBounds = catB;
    else if (b.endCol > b.startCol) {
        valCol = b.startCol + 1;
        catBounds = { startRow: b.startRow, endRow: b.endRow,
                      startCol: b.startCol, endCol: b.startCol,
                      sheetIndex: b.sheetIndex };
    }
    const labels = [], values = [];
    let anyNumber = false;
    for (let r = b.startRow; r <= b.endRow; r++) {
        let label = '';
        if (catBounds) {
            const catRow = catBounds.startRow + (r - b.startRow);
            if (catRow <= catBounds.endRow) {
                const catCell = sheets[catBounds.sheetIndex]
                    .cells[getCellRef(catRow, catBounds.startCol)];
                if (catCell)
                    label = displayToString(catCell.display, catCell.format);
            }
        }
        labels.push(xlsxCleanText(label || ('Item ' + (labels.length + 1)), 512));
        let value: number | null = null;
        try {
            const v = cellTypedValue(getCellRef(r, valCol), b.sheetIndex);
            if (typeof v === 'number' && isFinite(v)) value = v;
        } catch { /* error cell: blank point */ }
        if (value !== null) anyNumber = true;
        values.push(value);
    }
    if (!anyNumber) return null;
    return { labels, values,
        valRef: xlsxAbsRangeRef(exportedNames[b.sheetIndex],
            b.startRow, valCol, b.endRow, valCol),
        catRef: catBounds ? xlsxAbsRangeRef(
            exportedNames[catBounds.sheetIndex], catBounds.startRow,
            catBounds.startCol,
            Math.min(catBounds.endRow,
                     catBounds.startRow + (b.endRow - b.startRow)),
            catBounds.startCol) : null };
}
function xlsxChartXml(chart: SheetChart, series: XlsxSeries) {
    const title = xlsxCleanText(chart.title || '', 512);
    const titleXml = title
        ? '<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p>' +
          '<a:pPr><a:defRPr/></a:pPr><a:r><a:rPr lang="en-GB"/><a:t>' +
          xlsxEsc(title) + '</a:t></a:r></a:p></c:rich></c:tx>' +
          '<c:layout/><c:overlay val="0"/></c:title>' +
          '<c:autoTitleDeleted val="0"/>'
        : '<c:autoTitleDeleted val="1"/>';
    const ptCount = series.values.length;
    const catCache = '<c:ptCount val="' + ptCount + '"/>' +
        series.labels.map((label, i) => '<c:pt idx="' + i + '"><c:v>' +
            xlsxEsc(label) + '</c:v></c:pt>').join('');
    const catXml = '<c:cat>' + (series.catRef
        ? '<c:strRef><c:f>' + xlsxEsc(series.catRef) + '</c:f>' +
          '<c:strCache>' + catCache + '</c:strCache></c:strRef>'
        : '<c:strLit>' + catCache + '</c:strLit>') + '</c:cat>';
    const valCache = '<c:formatCode>General</c:formatCode>' +
        '<c:ptCount val="' + ptCount + '"/>' +
        series.values.map((v, i) => v === null ? ''
            : '<c:pt idx="' + i + '"><c:v>' + v + '</c:v></c:pt>').join('');
    const valXml = '<c:val>' + (series.valRef
        ? '<c:numRef><c:f>' + xlsxEsc(series.valRef) + '</c:f>' +
          '<c:numCache>' + valCache + '</c:numCache></c:numRef>'
        : '<c:numLit>' + valCache + '</c:numLit>') + '</c:val>';
    const serXml = '<c:ser><c:idx val="0"/><c:order val="0"/>' +
        '<c:tx><c:v>' + xlsxEsc(title || 'Values', 512) + '</c:v></c:tx>' +
        (chart.type === 'line'
            ? '<c:marker><c:symbol val="circle"/></c:marker>' : '') +
        catXml + valXml +
        (chart.type === 'line' ? '<c:smooth val="0"/>' : '') + '</c:ser>';
    const catAxId = 111111111, valAxId = 222222222;
    let plotXml: string, legendXml = '';
    if (chart.type === 'pie') {
        plotXml = '<c:pieChart><c:varyColors val="1"/>' + serXml +
            '<c:firstSliceAng val="0"/></c:pieChart>';
        legendXml = '<c:legend><c:legendPos val="r"/><c:layout/>' +
            '<c:overlay val="0"/></c:legend>';
    } else if (chart.type === 'line') {
        plotXml = '<c:lineChart><c:grouping val="standard"/>' +
            '<c:varyColors val="0"/>' + serXml +
            '<c:axId val="' + catAxId + '"/><c:axId val="' + valAxId +
            '"/></c:lineChart>';
    } else {
        plotXml = '<c:barChart><c:barDir val="col"/>' +
            '<c:grouping val="clustered"/><c:varyColors val="1"/>' + serXml +
            '<c:gapWidth val="80"/><c:axId val="' + catAxId +
            '"/><c:axId val="' + valAxId + '"/></c:barChart>';
    }
    const axesXml = chart.type === 'pie' ? ''
        : '<c:catAx><c:axId val="' + catAxId + '"/>' +
          '<c:scaling><c:orientation val="minMax"/></c:scaling>' +
          '<c:delete val="0"/><c:axPos val="b"/>' +
          '<c:crossAx val="' + valAxId + '"/>' +
          '<c:crosses val="autoZero"/><c:auto val="1"/>' +
          '<c:lblAlgn val="ctr"/><c:lblOffset val="100"/></c:catAx>' +
          '<c:valAx><c:axId val="' + valAxId + '"/>' +
          '<c:scaling><c:orientation val="minMax"/></c:scaling>' +
          '<c:delete val="0"/><c:axPos val="l"/><c:majorGridlines/>' +
          '<c:crossAx val="' + catAxId + '"/>' +
          '<c:crosses val="autoZero"/>' +
          '<c:crossBetween val="between"/></c:valAx>';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" ' +
        'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<c:chart>' + titleXml + '<c:plotArea><c:layout/>' + plotXml +
        axesXml + '</c:plotArea>' + legendXml +
        '<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/>' +
        '</c:chart></c:chartSpace>';
}
function buildXLSXEntries() {
    syncActiveSheet();
    recalculateAll();
    const used = new Set<string>();
    const names = sheets.map(s => xlsxSheetName(s.name, used));
    /* Style tables, deduplicated. Index 0 of each is the default:
       Calibri 11, no fill, General, no alignment (xf 0). */
    const fonts: XlsxFontSpec[] = [{ name: 'Calibri', sz: 11 }];
    const fontIds = new Map<string, number>();
    const fills: (string | null)[] = [null, 'gray125'];
    const fillIds = new Map<string, number>();
    const customNumFmts = new Map<string, number>();
    const xfs: XlsxXf[] = [{ fontId: 0, fillId: 0, numFmtId: 0, align: null }];
    const xfIds = new Map<string, number>();
    const dxfs: XlsxDxf[] = [];
    const dxfIds = new Map<string, number>();
    const fontSpecFor = (format: CellFormat | null | undefined) => {
        const f = format || {};
        const spec: XlsxFontSpec = { name: xlsxFontName(f.fontFamily) || 'Calibri',
                       sz: 11 };
        if (f.fontSize) {
            const raw = parseFloat(f.fontSize as string);
            if (isFinite(raw) && raw > 0) {
                const pt = /pt\s*$/i.test(String(f.fontSize))
                    ? raw : raw * 0.75; // model sizes are px
                spec.sz = Math.max(1, Math.min(409,
                    Math.round(pt * 100) / 100));
            }
        }
        if (f.fontWeight === 'bold') spec.b = true;
        if (f.fontStyle === 'italic') spec.i = true;
        if (f.textDecoration && f.textDecoration.indexOf('underline') !== -1)
            spec.u = true;
        if (f.textDecoration &&
            f.textDecoration.indexOf('line-through') !== -1)
            spec.strike = true;
        const color = xlsxColorHex(f.color);
        if (color) spec.color = color;
        return spec;
    };
    const isDefaultFont = (spec: XlsxFontSpec) => spec.name === 'Calibri' &&
        spec.sz === 11 && !spec.b && !spec.i && !spec.u &&
        !spec.strike && !spec.color;
    const fontIdFor = (format: CellFormat | null | undefined) => {
        const spec = fontSpecFor(format);
        if (isDefaultFont(spec)) return 0;
        const key = JSON.stringify(spec);
        if (!fontIds.has(key)) {
            fontIds.set(key, fonts.length);
            fonts.push(spec);
        }
        return fontIds.get(key)!;
    };
    const fillIdFor = (format: CellFormat | null | undefined) => {
        const hex = xlsxColorHex(format && format.backgroundColor);
        if (!hex) return 0;
        if (!fillIds.has(hex)) {
            fillIds.set(hex, fills.length);
            fills.push(hex);
        }
        return fillIds.get(hex)!;
    };
    const numFmtIdFor = (format: CellFormat | null | undefined) => {
        const fmt = format && typeof format.numberFormat === 'string'
            ? format.numberFormat.trim() : '';
        if (!fmt) return 0;
        if (XLSX_BUILTIN_NUMFMTS[fmt]) return XLSX_BUILTIN_NUMFMTS[fmt];
        if (!customNumFmts.has(fmt))
            customNumFmts.set(fmt, 164 + customNumFmts.size);
        return customNumFmts.get(fmt)!;
    };
    const xfIdFor = (format: CellFormat | null | undefined) => {
        const f = format || {};
        const align: XlsxAlign = {};
        if (['left', 'center', 'right'].indexOf(f.textAlign as string) !== -1)
            align.horizontal = f.textAlign;
        if (f.whiteSpace === 'normal') align.wrapText = true;
        else if (f.whiteSpace === 'nowrap') align.wrapText = false;
        const xf = { fontId: fontIdFor(f), fillId: fillIdFor(f),
                     numFmtId: numFmtIdFor(f),
                     align: Object.keys(align).length ? align : null };
        if (!xf.fontId && !xf.fillId && !xf.numFmtId && !xf.align) return 0;
        const key = JSON.stringify(xf);
        if (!xfIds.has(key)) {
            xfIds.set(key, xfs.length);
            xfs.push(xf);
        }
        return xfIds.get(key)!;
    };
    const dxfIdFor = (style: CondStyle | null | undefined) => {
        const s = style || {};
        const dxf: XlsxDxf = {};
        if (s.fontWeight === 'bold') dxf.b = true;
        const color = xlsxColorHex(s.color);
        if (color) dxf.color = color;
        const bg = xlsxColorHex(s.backgroundColor);
        if (bg) dxf.bg = bg;
        const key = JSON.stringify(dxf);
        if (!dxfIds.has(key)) {
            dxfIds.set(key, dxfs.length);
            dxfs.push(dxf);
        }
        return dxfIds.get(key)!;
    };
    const condXmlFor = (sheet: Sheet) => {
        const raw = sheetExtras(sheet).condFormats || [];
        const rules: { rule: CondRule; bounds: Bounds }[] = [];
        for (const rule of raw.slice(0, XLSX_CAPS.condPerSheet)) {
            const r = rule && rule.range;
            if (!r || !['>', '<', '>=', '<=', '=', '<>', 'between',
                         'contains', 'colorscale', 'databar']
                    .includes(rule.op)) continue;
            const bounds = { startRow: Math.max(0, r.startRow | 0),
                endRow: Math.min(ROWS - 1, r.endRow | 0),
                startCol: Math.max(0, r.startCol | 0),
                endCol: Math.min(COLS - 1, r.endCol | 0) };
            if (bounds.endRow < bounds.startRow ||
                bounds.endCol < bounds.startCol) continue;
            rules.push({ rule, bounds });
        }
        const opMap: Record<string, string> = { '>': 'greaterThan', '<': 'lessThan',
            '>=': 'greaterThanOrEqual', '<=': 'lessThanOrEqual',
            '=': 'equal', '<>': 'notEqual' };
        const formulaFor = (value: unknown) => {
            if (typeof value === 'number' && isFinite(value))
                return String(value);
            const s = String(value === null || value === undefined
                ? '' : value);
            if (s !== '' && isFinite(Number(s))) return String(Number(s));
            return '"' + xlsxCleanText(s, 512).replace(/"/g, '""') + '"';
        };
        return rules.map(({ rule, bounds }, index) => {
            /* Model: later rules win. Excel: lower priority wins. */
            const priority = rules.length - index;
            const sqref = xlsxRangeRef(bounds.startRow, bounds.startCol,
                                       bounds.endRow, bounds.endCol);
            let inner = '';
            if (rule.op === 'colorscale') {
                const min = xlsxColorHex(rule.minColor) || '#f8696b';
                const mid = xlsxColorHex(rule.midColor);
                const max = xlsxColorHex(rule.maxColor) || '#63be7b';
                inner = '<cfRule type="colorScale" priority="' + priority +
                    '"><colorScale><cfvo type="min"/>' +
                    (mid ? '<cfvo type="percentile" val="50"/>' : '') +
                    '<cfvo type="max"/>' +
                    '<color rgb="' + xlsxRgbAttr(min) + '"/>' +
                    (mid ? '<color rgb="' + xlsxRgbAttr(mid) + '"/>' : '') +
                    '<color rgb="' + xlsxRgbAttr(max) + '"/>' +
                    '</colorScale></cfRule>';
            } else if (rule.op === 'databar') {
                const bar = xlsxColorHex(rule.barColor) || '#638ec6';
                inner = '<cfRule type="dataBar" priority="' + priority +
                    '"><dataBar><cfvo type="min"/><cfvo type="max"/>' +
                    '<color rgb="' + xlsxRgbAttr(bar) + '"/>' +
                    '</dataBar></cfRule>';
            } else if (rule.op === 'contains') {
                const text = xlsxCleanText(rule.value, 512);
                const topLeft = getCellRef(bounds.startRow, bounds.startCol);
                inner = '<cfRule type="containsText" dxfId="' +
                    dxfIdFor(rule.style) + '" priority="' + priority +
                    '" operator="containsText" text="' +
                    xlsxEscAttr(text) + '"><formula>NOT(ISERROR(SEARCH(&quot;' +
                    xlsxEsc(text.replace(/"/g, '""')) + '&quot;,' + topLeft +
                    ')))</formula></cfRule>';
            } else if (rule.op === 'between') {
                inner = '<cfRule type="cellIs" dxfId="' +
                    dxfIdFor(rule.style) + '" priority="' + priority +
                    '" operator="between"><formula>' +
                    xlsxEsc(formulaFor(rule.value)) + '</formula><formula>' +
                    xlsxEsc(formulaFor(rule.value2)) +
                    '</formula></cfRule>';
            } else {
                inner = '<cfRule type="cellIs" dxfId="' +
                    dxfIdFor(rule.style) + '" priority="' + priority +
                    '" operator="' + opMap[rule.op] + '"><formula>' +
                    xlsxEsc(formulaFor(rule.value)) + '</formula></cfRule>';
            }
            return '<conditionalFormatting sqref="' + sqref + '">' +
                inner + '</conditionalFormatting>';
        }).join('');
    };
    const chartParts: { name: string; xml: string }[] = [];
    const drawingParts: (XlsxDrawingPart | null)[] = [];
    const sheetXmls = sheets.map((sheet, si) => {
        const usedR = usedRange(sheet.cells);
        let maxRow = Math.max(usedR.maxRow, 0);
        let maxCol = Math.max(usedR.maxCol, 0);
        for (const ref in sheet.cells) {
            const cell = sheet.cells[ref];
            if (cell.format && Object.keys(cell.format).length) {
                const pos = parseCellRef(ref);
                if (pos) {
                    if (pos.row > maxRow) maxRow = pos.row;
                    if (pos.col > maxCol) maxCol = pos.col;
                }
            }
        }
        let rowsXml = '';
        for (let r = 0; r <= maxRow; r++) {
            let rowXml = '';
            for (let c = 0; c <= maxCol; c++) {
                const ref = getCellRef(r, c);
                const cell = sheet.cells[ref] || blankCell();
                const value = cell.value;
                const format = Object.assign({}, cell.format);
                const isEmpty = value === '' || value === null ||
                    value === undefined;
                const isFormula = typeof value === 'string' &&
                    value.charAt(0) === '=';
                /* A raw "50%" cell is numeric in this app; give it a
                   percent style so it does not read back as 0.5. */
                if (!isFormula && typeof value === 'string' &&
                    !format.numberFormat &&
                    /^[+-]?(?:\d+\.?\d*|\.\d+)%$/.test(value.trim())) {
                    const dec = (value.trim().split('.')[1] || '')
                        .replace(/[^0]/g, '').length;
                    format.numberFormat =
                        '0' + (dec ? '.' + '0'.repeat(dec) : '') + '%';
                }
                const xfId = xfIdFor(format);
                const styleAttr = xfId ? ' s="' + xfId + '"' : '';
                if (isEmpty) {
                    if (xfId) rowXml += '<c r="' + ref + '"' + styleAttr + '/>';
                    continue;
                }
                let typed: CellValue;
                try { typed = cellTypedValue(ref, si); }
                catch (e) { typed = (e instanceof SheetError) ? e.code : '#VALUE!'; }
                if (isFormula) {
                    const f = xlsxCleanText(value.slice(1)
                        .replace(/!=/g, '<>'), XLSX_CAPS.cellText);
                    let inner = '<f>' + xmlEscape(f) + '</f>';
                    let t = '';
                    if (typeof typed === 'number' && isFinite(typed))
                        inner += '<v>' + typed + '</v>';
                    else if (typeof typed === 'boolean') {
                        inner += '<v>' + (typed ? 1 : 0) + '</v>';
                        t = ' t="b"';
                    } else if (isErrorValue(typed)) {
                        inner += '<v>' + xmlEscape(typed) + '</v>';
                        t = ' t="e"';
                    } else if (typed !== null && typed !== undefined &&
                               typed !== '') {
                        inner += '<v>' + xlsxEsc(typed, XLSX_CAPS.cellText) +
                            '</v>';
                        t = ' t="str"';
                    }
                    rowXml += '<c r="' + ref + '"' + styleAttr + t + '>' +
                        inner + '</c>';
                } else if (typeof typed === 'number' && isFinite(typed)) {
                    rowXml += '<c r="' + ref + '"' + styleAttr + '><v>' +
                        typed + '</v></c>';
                } else if (typeof typed === 'boolean') {
                    rowXml += '<c r="' + ref + '"' + styleAttr +
                        ' t="b"><v>' + (typed ? 1 : 0) + '</v></c>';
                } else if (isErrorValue(typed)) {
                    rowXml += '<c r="' + ref + '"' + styleAttr +
                        ' t="e"><v>' + xmlEscape(typed) + '</v></c>';
                } else {
                    rowXml += '<c r="' + ref + '"' + styleAttr +
                        ' t="inlineStr"><is><t xml:space="preserve">' +
                        xlsxEsc(typed === null || typed === undefined
                            ? '' : typed, XLSX_CAPS.cellText) +
                        '</t></is></c>';
                }
            }
            if (rowXml) rowsXml += '<row r="' + (r + 1) + '">' + rowXml + '</row>';
        }
        const condXml = condXmlFor(sheet);
        /* Native charts: drawing part + chart parts for this sheet. */
        let drawingXml = '', sheetRelsXml: string | null = null;
        const sheetCharts = (sheet.charts || [])
            .slice(0, XLSX_CAPS.chartsPerSheet);
        const anchors: string[] = [], drawingRels: string[] = [];
        sheetCharts.forEach((chart, chartIndex) => {
            const series = xlsxChartSeries(chart, si, names);
            if (!series) return;
            const chartNo = chartParts.length + 1;
            chartParts.push({ name: 'xl/charts/chart' + chartNo + '.xml',
                              xml: xlsxChartXml(chart, series) });
            const relId = 'rId' + (drawingRels.length + 1);
            drawingRels.push('<Relationship Id="' + relId +
                '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" ' +
                'Target="../charts/chart' + chartNo + '.xml"/>');
            const anchorRow = maxRow + 2 + anchors.length * 16;
            anchors.push('<xdr:twoCellAnchor><xdr:from><xdr:col>0</xdr:col>' +
                '<xdr:colOff>0</xdr:colOff><xdr:row>' + anchorRow +
                '</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>' +
                '<xdr:to><xdr:col>10</xdr:col><xdr:colOff>0</xdr:colOff>' +
                '<xdr:row>' + (anchorRow + 15) + '</xdr:row>' +
                '<xdr:rowOff>0</xdr:rowOff></xdr:to>' +
                '<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr>' +
                '<xdr:cNvPr id="' + (2 + chartIndex) + '" name="Chart ' +
                (chartIndex + 1) + '"/><xdr:cNvGraphicFramePr/>' +
                '</xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/>' +
                '<a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic>' +
                '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">' +
                '<c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" ' +
                'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
                'r:id="' + relId + '"/></a:graphicData></a:graphic>' +
                '</xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>');
        });
        if (anchors.length) {
            const drawingNo = drawingParts.filter(Boolean).length + 1;
            const drawingName = 'xl/drawings/drawing' + drawingNo + '.xml';
            drawingParts[si] = { name: drawingName,
                xml: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
                    '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" ' +
                    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
                    anchors.join('') + '</xdr:wsDr>',
                relsName: 'xl/drawings/_rels/drawing' + drawingNo +
                    '.xml.rels',
                relsXml: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
                    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
                    drawingRels.join('') + '</Relationships>' };
            sheetRelsXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
                '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
                '<Relationship Id="rId1" ' +
                'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" ' +
                'Target="../drawings/drawing' + drawingNo + '.xml"/>' +
                '</Relationships>';
            drawingXml = '<drawing r:id="rId1"/>';
        } else {
            drawingParts[si] = null;
        }
        /* Merges, freeze panes and AutoFilter cross too (the model
           has all three; earlier exports silently dropped them). */
        const extras = sheetExtras(sheet);
        const freeze = extras.freeze || { rows: 0, cols: 0 };
        const freezeXml = (freeze.rows || freeze.cols)
            ? '<sheetViews><sheetView workbookViewId="0">' +
              '<pane' + (freeze.cols ? ' xSplit="' + freeze.cols + '"' : '') +
              (freeze.rows ? ' ySplit="' + freeze.rows + '"' : '') +
              ' topLeftCell="' + getCellRef(freeze.rows, freeze.cols) +
              '" activePane="' + (freeze.rows && freeze.cols
                  ? 'bottomRight' : freeze.rows ? 'bottomLeft' : 'topRight') +
              '" state="frozen"/></sheetView></sheetViews>' : '';
        const merges = (extras.merges || []).map(cleanBounds)
            .filter((b): b is Bounds => !!b && (b.endRow > b.startRow ||
                               b.endCol > b.startCol));
        const mergeXml = merges.length
            ? '<mergeCells count="' + merges.length + '">' +
              merges.map(b => '<mergeCell ref="' + xlsxRangeRef(
                  b.startRow, b.startCol, b.endRow, b.endCol) + '"/>')
                  .join('') + '</mergeCells>' : '';
        let filterXml = '';
        if (extras.filter && cleanBounds(extras.filter.range)) {
            const r = cleanBounds(extras.filter.range) as Bounds;
            const opMap: Record<string, string> = { '>': 'greaterThan', '<': 'lessThan',
                '>=': 'greaterThanOrEqual', '<=': 'lessThanOrEqual',
                '=': 'equal', '<>': 'notEqual' };
            const filter = extras.filter;
            const colsXml = Object.keys(filter.criteria || {})
                .map(k => {
                    const col = parseInt(k, 10);
                    const crit = filter.criteria[k];
                    if (!isFinite(col) || col < r.startCol ||
                            col > r.endCol || !crit) return '';
                    if (crit.op === 'contains')
                        return '<filterColumn colId="' + (col - r.startCol) +
                            '"><customFilters><customFilter ' +
                            'operator="equal" val="*' +
                            xlsxEscAttr(String(crit.value)) +
                            '*"/></customFilters></filterColumn>';
                    if (!opMap[crit.op]) return '';
                    return '<filterColumn colId="' + (col - r.startCol) +
                        '"><customFilters><customFilter operator="' +
                        opMap[crit.op] + '" val="' +
                        xlsxEscAttr(String(crit.value)) +
                        '"/></customFilters></filterColumn>';
                }).join('');
            filterXml = '<autoFilter ref="' + xlsxRangeRef(
                r.startRow, r.startCol, r.endRow, r.endCol) + '">' +
                colsXml + '</autoFilter>';
        }
        return { xml: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
            '<dimension ref="' + xlsxRangeRef(0, 0, maxRow, maxCol) + '"/>' +
            freezeXml + (() => {
                const cols = (sheet.colWidths || []).map((w, c) =>
                    w && Math.round(w) !== DEFAULT_COL_WIDTH
                        ? '<col min="' + (c + 1) + '" max="' + (c + 1) +
                          '" width="' + Math.max(1,
                              (Math.round(w) - 5) / 7).toFixed(2) +
                          '" customWidth="1"/>' : '').join('');
                return cols ? '<cols>' + cols + '</cols>' : '';
            })() +
            '<sheetData>' + rowsXml + '</sheetData>' + filterXml +
            mergeXml + condXml +
            drawingXml + '</worksheet>',
            relsXml: sheetRelsXml };
    });
    /* styles.xml, assembled after every sheet registered its styles. */
    const fontXml = (spec: XlsxFontSpec) => '<font>' +
        (spec.b ? '<b/>' : '') + (spec.i ? '<i/>' : '') +
        (spec.strike ? '<strike/>' : '') +
        (spec.color ? '<color rgb="' + xlsxRgbAttr(spec.color) + '"/>' : '') +
        '<sz val="' + spec.sz + '"/>' +
        (spec.u ? '<u/>' : '') +
        '<name val="' + xlsxEscAttr(spec.name, 64) + '"/></font>';
    const numFmtsXml = customNumFmts.size
        ? '<numFmts count="' + customNumFmts.size + '">' +
          [...customNumFmts.entries()].map(([fmt, id]) =>
              '<numFmt numFmtId="' + id + '" formatCode="' +
              xlsxEscAttr(xlsxExportNumFmt(fmt), 255) + '"/>').join('') +
          '</numFmts>' : '';
    const stylesXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        numFmtsXml +
        '<fonts count="' + fonts.length + '">' +
        fonts.map(fontXml).join('') + '</fonts>' +
        '<fills count="' + fills.length + '">' + fills.map(fill =>
            fill === null ? '<fill><patternFill patternType="none"/></fill>'
            : fill === 'gray125'
                ? '<fill><patternFill patternType="gray125"/></fill>'
                : '<fill><patternFill patternType="solid"><fgColor rgb="' +
                  xlsxRgbAttr(fill) + '"/><bgColor rgb="' +
                  xlsxRgbAttr(fill) + '"/></patternFill></fill>').join('') +
        '</fills>' +
        '<borders count="1"><border><left/><right/><top/><bottom/>' +
        '<diagonal/></border></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" ' +
        'borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="' + xfs.length + '">' + xfs.map(xf =>
            '<xf numFmtId="' + xf.numFmtId + '" fontId="' + xf.fontId +
            '" fillId="' + xf.fillId + '" borderId="0" xfId="0"' +
            (xf.numFmtId ? ' applyNumberFormat="1"' : '') +
            (xf.fontId ? ' applyFont="1"' : '') +
            (xf.fillId ? ' applyFill="1"' : '') +
            (xf.align ? ' applyAlignment="1"><alignment' +
                (xf.align.horizontal
                    ? ' horizontal="' + xf.align.horizontal + '"' : '') +
                (xf.align.wrapText !== undefined
                    ? ' wrapText="' + (xf.align.wrapText ? 1 : 0) + '"' : '') +
                '/></xf>' : '/>')).join('') + '</cellXfs>' +
        '<cellStyles count="1"><cellStyle name="Normal" xfId="0" ' +
        'builtinId="0"/></cellStyles>' +
        (dxfs.length
            ? '<dxfs count="' + dxfs.length + '">' + dxfs.map(dxf =>
                '<dxf>' + ((dxf.b || dxf.color)
                    ? '<font>' + (dxf.b ? '<b/>' : '') +
                      (dxf.color ? '<color rgb="' + xlsxRgbAttr(dxf.color) +
                          '"/>' : '') + '</font>' : '') +
                  (dxf.bg ? '<fill><patternFill><bgColor rgb="' +
                      xlsxRgbAttr(dxf.bg) + '"/></patternFill></fill>' : '') +
                  '</dxf>').join('') + '</dxfs>' : '') +
        '</styleSheet>';
    const definedNamesXml = (() => {
        const entries: string[] = [];
        for (const name of Object.keys(namedRanges || {})) {
            if (!/^[A-Za-z_][A-Za-z0-9_.]*$/.test(name) ||
                    /^[A-Za-z]{1,3}[0-9]+$/.test(name)) continue;
            const b = parseRangeString(namedRanges[name], sheets);
            if (!b || b.sheetIndex < 0 || b.sheetIndex >= names.length)
                continue;
            entries.push('<definedName name="' + xlsxEscAttr(name, 255) +
                '">' + xlsxEsc(xlsxAbsRangeRef(names[b.sheetIndex],
                    b.startRow, b.startCol, b.endRow, b.endCol)) +
                '</definedName>');
            if (entries.length >= 1024) break;
        }
        /* Excel pairs <autoFilter> with a sheet-local
           _FilterDatabase name; LibreOffice needs it to keep
           the filter on rewrite (verified 29 Dec 2026). */
        sheets.forEach((sheet, si) => {
            const extras = sheetExtras(sheet);
            if (!extras.filter || !cleanBounds(extras.filter.range))
                return;
            const r = cleanBounds(extras.filter.range) as Bounds;
            entries.push('<definedName name="_xlnm._FilterDatabase" ' +
                'localSheetId="' + si + '" hidden="1">' +
                xlsxEsc(xlsxAbsRangeRef(names[si], r.startRow,
                    r.startCol, r.endRow, r.endCol)) + '</definedName>');
        });
        return entries.length
            ? '<definedNames>' + entries.join('') + '</definedNames>' : '';
    })();
    const workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
        names.map((n, i) => '<sheet name="' + xlsxEscAttr(n, 31) +
            '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) +
            '"/>').join('') + '</sheets>' + definedNamesXml + '</workbook>';
    const wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        names.map((_n, i) => '<Relationship Id="rId' + (i + 1) +
            '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" ' +
            'Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') +
        '<Relationship Id="rId' + (names.length + 1) +
        '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" ' +
        'Target="styles.xml"/></Relationships>';
    const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        names.map((_n, i) => '<Override PartName="/xl/worksheets/sheet' +
            (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') +
        drawingParts.filter((d): d is XlsxDrawingPart => !!d).map(d =>
            '<Override PartName="/' + d.name +
            '" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>').join('') +
        chartParts.map(p => '<Override PartName="/' + p.name +
            '" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>').join('') +
        '</Types>';
    const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>';
    const entries: ZipEntry[] = [
        { name: '[Content_Types].xml', data: contentTypes },
        { name: '_rels/.rels', data: rels },
        { name: 'xl/workbook.xml', data: workbook },
        { name: 'xl/_rels/workbook.xml.rels', data: wbRels },
        { name: 'xl/styles.xml', data: stylesXml }
    ];
    sheetXmls.forEach((sheetXml, i) => {
        entries.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml',
                       data: sheetXml.xml });
        if (sheetXml.relsXml)
            entries.push({ name: 'xl/worksheets/_rels/sheet' + (i + 1) +
                               '.xml.rels', data: sheetXml.relsXml });
    });
    for (const d of drawingParts.filter((x): x is XlsxDrawingPart => !!x)) {
        entries.push({ name: d.name, data: d.xml });
        entries.push({ name: d.relsName, data: d.relsXml });
    }
    for (const p of chartParts) entries.push({ name: p.name, data: p.xml });
    return entries;
}
function buildXLSX() { return zipStore(buildXLSXEntries()); }
function exportXLSX() {
    const name = currentFileName.replace(/\.[^.]+$/, '') + '.xlsx';
    downloadFile(name, buildXLSX(), XLSX_MIMETYPE);
    setStatus('Exported ' + name);
}
function xlsxUnescape(s: unknown) {
    return String(s).replace(/&#x([0-9a-fA-F]+);/g, (_m, h) => {
            const cp = parseInt(h, 16);
            return cp <= 0x10FFFF && !(cp >= 0xD800 && cp <= 0xDFFF)
                ? String.fromCodePoint(cp) : '\uFFFD';
        })
        .replace(/&#(\d+);/g, (_m, d) => {
            const cp = parseInt(d, 10);
            return cp <= 0x10FFFF && !(cp >= 0xD800 && cp <= 0xDFFF)
                ? String.fromCodePoint(cp) : '\uFFFD';
        })
        .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}
const xlsxAttrCache = new Map<string, RegExp>();
function xlsxAttr(tag: string | null | undefined, name: string): string | null {
    if (!tag) return null;
    let re = xlsxAttrCache.get(name);
    if (!re) {
        re = new RegExp('\\b' + name.replace(/:/g, '\\:') +
            '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')');
        xlsxAttrCache.set(name, re);
    }
    const m = String(tag).match(re);
    return m ? xlsxUnescape(m[1] !== undefined ? m[1] : m[2]) : null;
}
/* Elements with a local name (any prefix): [{attrs, inner}].
   Non-greedy, so same-name nesting is not supported; the parts we
   parse (fonts, xfs, cfRules, series...) do not nest same-name. */
const xlsxElsCache = new Map<string, RegExp>();
function xlsxEls(xml: string | null | undefined, local: string, limit?: number): XlsxEl[] {
    if (!xml) return [];
    let re = xlsxElsCache.get(local);
    if (!re) {
        re = new RegExp('<(?:[A-Za-z_][\\w.-]*:)?' + local +
            '(?=[\\s/>])([^>]*?)(?:/>|>([\\s\\S]*?)</(?:[A-Za-z_][\\w.-]*:)?' +
            local + '\\s*>)', 'g');
        xlsxElsCache.set(local, re);
    }
    re.lastIndex = 0;
    const out: XlsxEl[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(String(xml))) !== null) {
        out.push({ attrs: m[1] || '', inner: m[2] || '' });
        if (limit && out.length >= limit) break;
        if (m[0].length === 0) re.lastIndex++;
    }
    return out;
}
/* Linear tag-balance guard: the regex element scanners are
   quadratic on thousands of unclosed tags (crafted <c><c><c>...
   with no closes), so reject a part with an implausible unclosed
   excess before scanning it. Valid OOXML is balanced; 128 of
   slack absorbs minor malformation. */
function xlsxUnclosedTag(xml: string) {
    const counts = new Map<string, number>();
    let i = 0, lt;
    while ((lt = xml.indexOf('<', i)) >= 0) {
        if (xml.startsWith('<!--', lt)) {
            const e = xml.indexOf('-->', lt + 4);
            i = e < 0 ? xml.length : e + 3;
            continue;
        }
        if (xml.startsWith('<![CDATA[', lt)) {
            const e = xml.indexOf(']]>', lt + 9);
            i = e < 0 ? xml.length : e + 3;
            continue;
        }
        const c1 = xml[lt + 1];
        if (c1 === '?' || c1 === '!') {
            const e = xml.indexOf('>', lt + 2);
            i = e < 0 ? xml.length : e + 1;
            continue;
        }
        const closing = c1 === '/';
        const nameStart = lt + (closing ? 2 : 1);
        const c0 = xml[nameStart];
        if (!c0 || !/[A-Za-z_]/.test(c0)) { i = lt + 1; continue; }
        let j = nameStart;
        while (j < xml.length && /[\w:.-]/.test(xml[j])) j++;
        const name = xml.slice(nameStart, j);
        const local = name.slice(name.lastIndexOf(':') + 1);
        let quote: string | null = null, k = j;
        while (k < xml.length) {
            const ch = xml[k];
            if (quote) { if (ch === quote) quote = null; }
            else if (ch === '"' || ch === "'") quote = ch;
            else if (ch === '>') break;
            k++;
        }
        if (closing) counts.set(local, (counts.get(local) || 0) - 1);
        else if (xml[k - 1] !== '/')
            counts.set(local, (counts.get(local) || 0) + 1);
        i = k + 1;
    }
    for (const [local, n] of counts) if (n > 128) return local;
    return null;
}
function xlsxSection(xml: string | null | undefined, local: string): string | null {
    const els = xlsxEls(xml, local);
    return els.length ? els[0].inner : null;
}
function xlsxFlag(attrs: string, name: string): boolean | null {
    const v = xlsxAttr(attrs, name);
    if (v === null) return null;
    return !/^(0|false|off|no)$/i.test(v.trim());
}
function xlsxChildFlag(inner: string, local: string) {
    const els = xlsxEls(inner, local);
    if (!els.length) return false;
    return xlsxFlag(els[0].attrs, 'val') !== false;
}
/* Relationship part -> Map id -> {target, type}, targets resolved
   against the owning part's folder. */
function xlsxParseRels(relsXml: string | null | undefined, baseDir: string): Map<string, XlsxRel> {
    const map = new Map<string, XlsxRel>();
    if (!relsXml) return map;
    let relCount = 0;
    for (const m of relsXml.matchAll(/<Relationship\b[^>]*>/g)) {
        if (++relCount > 10000) break;
        const id = xlsxAttr(m[0], 'Id');
        const target = xlsxAttr(m[0], 'Target');
        if (!id || !target) continue;
        let resolved: string;
        if (target.charAt(0) === '/') resolved = target.slice(1);
        else {
            const parts = (baseDir ? baseDir.split('/') : [])
                .concat(target.split('/'));
            const out: string[] = [];
            for (const part of parts) {
                if (part === '..') out.pop();
                else if (part && part !== '.') out.push(part);
            }
            resolved = out.join('/');
        }
        map.set(id, { target: resolved, type: xlsxAttr(m[0], 'Type') || '' });
    }
    return map;
}
function xlsxRelsPathFor(partName: string) {
    const slash = partName.lastIndexOf('/');
    return partName.slice(0, slash + 1) + '_rels/' +
        partName.slice(slash + 1) + '.rels';
}
/* Unbounded A1 position (grid bounds checked by the caller). */
function xlsxRefPos(ref: string | null | undefined): CellPos | null {
    const m = String(ref || '').trim().match(/^\$?([A-Za-z]+)\$?(\d+)$/);
    if (!m) return null;
    let col = 0;
    for (const ch of m[1].toUpperCase())
        col = col * 26 + (ch.charCodeAt(0) - 64);
    return { row: parseInt(m[2], 10) - 1, col: col - 1 };
}
/* styles.xml -> {formatForXf(i), dxfStyle(i)} in model terms.
   Borders and vertical alignment have no model field and are
   dropped. Font/fill index 0 (and fill 1) are the defaults. */
function xlsxParseStyles(stylesXml: string | null | undefined): XlsxStyles {
    const empty = { formatForXf: () => ({}), dxfStyle: () => ({}) };
    if (!stylesXml) return empty;
    const capCheck = <T>(list: T[], what: string): T[] => {
        if (list.length > XLSX_CAPS.styleParts)
            throw new Error('XLSX styles.xml has too many ' + what);
        return list;
    };
    const numFmts: Record<number, string> = {};
    for (const el of capCheck(xlsxEls(
            xlsxSection(stylesXml, 'numFmts') || '', 'numFmt',
            XLSX_CAPS.styleParts + 1), 'numFmts')) {
        const id = parseInt(String(xlsxAttr(el.attrs, 'numFmtId')), 10);
        const fmt = xlsxImportNumFmt(xlsxAttr(el.attrs, 'formatCode'));
        if (isFinite(id) && fmt) numFmts[id] = fmt;
    }
    const parseFont = (inner: string): XlsxFont => {
        const font: XlsxFont = { b: xlsxChildFlag(inner, 'b'),
                       i: xlsxChildFlag(inner, 'i'),
                       u: xlsxChildFlag(inner, 'u'),
                       strike: xlsxChildFlag(inner, 'strike') };
        const sz = xlsxEls(inner, 'sz')[0];
        if (sz) font.sz = parseFloat(String(xlsxAttr(sz.attrs, 'val')));
        const name = xlsxEls(inner, 'name')[0];
        if (name) font.name = xlsxAttr(name.attrs, 'val');
        const color = xlsxEls(inner, 'color')[0];
        if (color) font.color = xlsxParseColorAttrs(color.attrs);
        return font;
    };
    const fonts = capCheck(xlsxEls(
        xlsxSection(stylesXml, 'fonts') || '', 'font',
        XLSX_CAPS.styleParts + 1), 'fonts')
        .map(el => parseFont(el.inner));
    const fills: (string | null)[] = capCheck(xlsxEls(
        xlsxSection(stylesXml, 'fills') || '', 'fill',
        XLSX_CAPS.styleParts + 1), 'fills')
        .map(el => {
            const pattern = xlsxEls(el.inner, 'patternFill')[0];
            if (!pattern) return null;
            const type = xlsxAttr(pattern.attrs, 'patternType');
            if (!type || type === 'none') return null;
            const fg = xlsxEls(pattern.inner, 'fgColor')[0];
            const bg = xlsxEls(pattern.inner, 'bgColor')[0];
            return (fg && xlsxParseColorAttrs(fg.attrs)) ||
                   (bg && xlsxParseColorAttrs(bg.attrs)) || null;
        });
    const parseXfs = (section: string): XlsxXfRecord[] => capCheck(xlsxEls(
        xlsxSection(stylesXml, section) || '', 'xf',
        XLSX_CAPS.styleParts + 1), section)
        .map(el => ({
            numFmtId: parseInt(String(xlsxAttr(el.attrs, 'numFmtId')), 10) || 0,
            fontId: parseInt(String(xlsxAttr(el.attrs, 'fontId')), 10) || 0,
            fillId: parseInt(String(xlsxAttr(el.attrs, 'fillId')), 10) || 0,
            xfId: parseInt(String(xlsxAttr(el.attrs, 'xfId')), 10),
            applyNumberFormat: xlsxFlag(el.attrs, 'applyNumberFormat'),
            applyFont: xlsxFlag(el.attrs, 'applyFont'),
            applyFill: xlsxFlag(el.attrs, 'applyFill'),
            applyAlignment: xlsxFlag(el.attrs, 'applyAlignment'),
            alignment: xlsxEls(el.inner, 'alignment')[0] || null
        }));
    const styleXfs = parseXfs('cellStyleXfs');
    const cellXfs = parseXfs('cellXfs');
    const fontFormat = (font: XlsxFont | undefined, isDefaultIndex: boolean): CellFormat => {
        const format: CellFormat = {};
        if (!font) return format;
        if (font.b) format.fontWeight = 'bold';
        if (font.i) format.fontStyle = 'italic';
        const deco: string[] = [];
        if (font.u) deco.push('underline');
        if (font.strike) deco.push('line-through');
        if (deco.length) format.textDecoration = deco.join(' ');
        if (font.color) format.color = font.color;
        if (!isDefaultIndex) {
            if (font.name && font.name !== 'Calibri')
                format.fontFamily = xlsxModelFontFamily(
                    xlsxCleanText(font.name, 64));
            if (isFinite(font.sz as number) && (font.sz as number) > 0 && font.sz !== 11)
                format.fontSize = Math.round(
                    Math.max(1, Math.min(409, font.sz as number)) / 0.75) + 'px';
        }
        return format;
    };
    const xfFormat = (xf: XlsxXfRecord | undefined, depth: number): CellFormat => {
        if (!xf) return {};
        let format: CellFormat = {};
        if (depth === 0 && isFinite(xf.xfId) && xf.xfId > 0 &&
            styleXfs[xf.xfId])
            format = xfFormat(styleXfs[xf.xfId], 1);
        const applies = (flag: boolean | null, differs: boolean) =>
            flag === true || (flag === null && differs);
        if (applies(xf.applyNumberFormat, xf.numFmtId !== 0)) {
            const fmt = numFmts[xf.numFmtId] ||
                XLSX_BUILTIN_NUMFMT_NAMES[xf.numFmtId];
            if (fmt) format.numberFormat = fmt;
            else delete format.numberFormat;
        }
        if (applies(xf.applyFont, xf.fontId !== 0))
            Object.assign(format,
                fontFormat(fonts[xf.fontId], xf.fontId === 0));
        if (applies(xf.applyFill, xf.fillId > 1)) {
            if (xf.fillId > 1 && fills[xf.fillId])
                format.backgroundColor = fills[xf.fillId] as string;
            else delete format.backgroundColor;
        }
        if (xf.alignment &&
            applies(xf.applyAlignment, true)) {
            const horizontal = xlsxAttr(xf.alignment.attrs, 'horizontal');
            if (['left', 'center', 'right'].indexOf(horizontal as string) !== -1)
                format.textAlign = horizontal as string;
            else if (horizontal === 'centerContinuous')
                format.textAlign = 'center';
            const wrap = xlsxFlag(xf.alignment.attrs, 'wrapText');
            if (wrap === true) format.whiteSpace = 'normal';
            else if (wrap === false) format.whiteSpace = 'nowrap';
        }
        return format;
    };
    const xfCache = new Map<number, CellFormat>();
    const dxfs: CondStyle[] = capCheck(xlsxEls(
        xlsxSection(stylesXml, 'dxfs') || '', 'dxf',
        XLSX_CAPS.styleParts + 1), 'dxfs')
        .map(el => {
            const style: CondStyle = {};
            const font = xlsxEls(el.inner, 'font')[0];
            if (font) {
                if (xlsxChildFlag(font.inner, 'b'))
                    style.fontWeight = 'bold';
                const color = xlsxEls(font.inner, 'color')[0];
                const hex = color && xlsxParseColorAttrs(color.attrs);
                if (hex) style.color = hex;
            }
            const fill = xlsxEls(el.inner, 'fill')[0];
            if (fill) {
                const pattern = xlsxEls(fill.inner, 'patternFill')[0];
                const inner = pattern ? pattern.inner : fill.inner;
                const bg = xlsxEls(inner, 'bgColor')[0];
                const fg = xlsxEls(inner, 'fgColor')[0];
                /* In a dxf the bgColor is the displayed fill. */
                const hex = (bg && xlsxParseColorAttrs(bg.attrs)) ||
                            (fg && xlsxParseColorAttrs(fg.attrs));
                if (hex) style.backgroundColor = hex;
            }
            return style;
        });
    return {
        formatForXf: (index: number) => {
            if (!isFinite(index) || index < 0 || index >= cellXfs.length)
                return null; // caller decides: malformed style index
            if (!xfCache.has(index))
                xfCache.set(index, xfFormat(cellXfs[index], 0));
            return Object.assign({}, xfCache.get(index));
        },
        dxfStyle: (index: number) => (isFinite(index) && dxfs[index])
            ? Object.assign({}, dxfs[index]) : {}
    };
}
/* Conditional formatting in one worksheet part -> model rules.
   cellIs / containsText / colorScale / dataBar map onto the model;
   top10, expression, duplicate/unique and the rest have no model
   field and are counted as dropped. */
function xlsxParseCondFormats(sheetXml: string, styles: XlsxStyles, stats: XlsxStats): CondRule[] {
    const rules: { rule: CondRule; priority: number }[] = [];
    const seen = new Set<string>();
    const parseSqref = (sqref: string | null): Bounds[] => {
        const out: Bounds[] = [];
        for (const token of String(sqref || '').trim().split(/\s+/)) {
            if (!token) continue;
            const parts = token.split(':');
            const a = xlsxRefPos(parts[0]);
            const b = parts.length > 1 ? xlsxRefPos(parts[1]) : a;
            if (!a || !b) continue;
            const range = {
                startRow: Math.min(a.row, b.row),
                endRow: Math.max(a.row, b.row),
                startCol: Math.min(a.col, b.col),
                endCol: Math.max(a.col, b.col) };
            if (range.startRow >= ROWS || range.startCol >= COLS) {
                stats.truncated = true;
                continue;
            }
            if (range.endRow >= ROWS || range.endCol >= COLS)
                stats.truncated = true;
            range.endRow = Math.min(range.endRow, ROWS - 1);
            range.endCol = Math.min(range.endCol, COLS - 1);
            out.push(range);
        }
        return out;
    };
    const literal = (formula: string | undefined): string | number | undefined => {
        const s = xlsxUnescape(String(formula || '')).trim();
        const quoted = s.match(/^"((?:[^"]|"")*)"$/);
        if (quoted) return quoted[1].replace(/""/g, '"');
        if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s))
            return parseFloat(s);
        if (/^TRUE$/i.test(s)) return 'TRUE';
        if (/^FALSE$/i.test(s)) return 'FALSE';
        return undefined; // cell ref / expression: no model field
    };
    const opMap: Record<string, string> = { greaterThan: '>', lessThan: '<',
        greaterThanOrEqual: '>=', lessThanOrEqual: '<=',
        equal: '=', notEqual: '<>' };
    const addRule = (rule: CondRule, priority: number) => {
        const key = JSON.stringify([rule.range, rule.op, rule.value,
                                    rule.value2]);
        if (seen.has(key)) return; // standard + x14 duplicate
        seen.add(key);
        if (rules.length >= XLSX_CAPS.condPerSheet) {
            stats.condDropped++;
            return;
        }
        rules.push({ rule, priority });
    };
    const handleRule = (attrs: string, inner: string, ranges: Bounds[]) => {
        const type = xlsxAttr(attrs, 'type');
        const priority = parseInt(String(xlsxAttr(attrs, 'priority')), 10);
        const dxfId = parseInt(String(xlsxAttr(attrs, 'dxfId')), 10);
        const style = styles.dxfStyle(dxfId);
        const formulas = xlsxEls(inner, 'formula')
            .map(el => el.inner);
        for (const range of ranges) {
            if (type === 'cellIs') {
                const operator = xlsxAttr(attrs, 'operator');
                if (operator === 'between') {
                    const v1 = literal(formulas[0]);
                    const v2 = literal(formulas[1]);
                    if (typeof v1 !== 'number' || typeof v2 !== 'number') {
                        stats.condDropped++;
                        continue;
                    }
                    addRule({ range, op: 'between', value: v1, value2: v2,
                              style }, priority);
                } else if (opMap[operator as string]) {
                    const value = literal(formulas[0]);
                    if (value === undefined) {
                        stats.condDropped++;
                        continue;
                    }
                    addRule({ range, op: opMap[operator as string], value, style },
                            priority);
                } else stats.condDropped++; // notBetween etc.
            } else if (type === 'containsText' &&
                       xlsxAttr(attrs, 'operator') === 'containsText') {
                let text = xlsxAttr(attrs, 'text');
                if (text === null && formulas[0]) {
                    const m = xlsxUnescape(formulas[0])
                        .match(/SEARCH\(\s*"((?:[^"]|"")*)"/i);
                    if (m) text = m[1].replace(/""/g, '"');
                }
                if (text === null) { stats.condDropped++; continue; }
                addRule({ range, op: 'contains',
                          value: xlsxCleanText(text, 512), style }, priority);
            } else if (type === 'colorScale') {
                const scale = xlsxSection(inner, 'colorScale') || inner;
                const colors = xlsxEls(scale, 'color')
                    .map(el => xlsxParseColorAttrs(el.attrs));
                if (colors.length < 2 || !colors[0] ||
                    !colors[colors.length - 1]) {
                    stats.condDropped++;
                    continue;
                }
                addRule({ range, op: 'colorscale', style: {},
                    minColor: colors[0] as string,
                    midColor: colors.length > 2 ? (colors[1] || '') : '',
                    maxColor: colors[colors.length - 1] as string }, priority);
            } else if (type === 'dataBar') {
                const bar = xlsxSection(inner, 'dataBar') || inner;
                const color = xlsxEls(bar, 'color')[0];
                const hex = color && xlsxParseColorAttrs(color.attrs);
                addRule({ range, op: 'databar', style: {},
                          barColor: hex || '#638ec6' }, priority);
            } else {
                stats.condDropped++; // top10/expression/duplicate/...
            }
        }
    };
    const condBlocks = xlsxEls(sheetXml, 'conditionalFormatting', 1024);
    if (condBlocks.length >= 1024) stats.condDropped++;
    for (const block of condBlocks) {
        /* The x14 extension form carries its sqref in a child. */
        let sqref = xlsxAttr(block.attrs, 'sqref');
        if (!sqref) {
            const sq = xlsxEls(block.inner, 'sqref')[0];
            if (sq) sqref = xlsxUnescape(sq.inner).trim();
        }
        const ranges = parseSqref(sqref);
        if (!ranges.length) continue;
        for (const ruleEl of xlsxEls(block.inner, 'cfRule'))
            handleRule(ruleEl.attrs, ruleEl.inner, ranges);
    }
    /* Excel precedence: lower priority number wins; the model lets
       later rules win, so sort highest priority number first. */
    rules.sort((a, b) => (isFinite(b.priority) ? b.priority : 0) -
                         (isFinite(a.priority) ? a.priority : 0));
    return rules.map(entry => entry.rule);
}
/* Chart reference "Sheet1!$B$2:$B$5" -> bounds + sheet name, or
   null for whole-column/row or external references. */
function xlsxParseChartRef(ref: string | null | undefined): XlsxChartRef | null {
    let s = xlsxUnescape(String(ref || '')).trim().replace(/^=/, '');
    s = s.split(',')[0].trim();
    let sheetName: string | null = null;
    const qualified = s.match(/^(?:'((?:[^']|'')+)'|([^'!]+))!(.*)$/);
    if (qualified) {
        sheetName = qualified[1] !== undefined
            ? qualified[1].replace(/''/g, "'") : qualified[2];
        s = qualified[3];
    }
    if (/^\[.*\]/.test(sheetName || '')) return null; // external book
    const parts = s.split(':');
    const a = xlsxRefPos(parts[0]);
    const b = parts.length > 1 ? xlsxRefPos(parts[1]) : a;
    if (!a || !b) return null;
    return { sheetName,
             startRow: Math.min(a.row, b.row),
             endRow: Math.max(a.row, b.row),
             startCol: Math.min(a.col, b.col),
             endCol: Math.max(a.col, b.col) };
}
function xlsxChartCachePoints(sectionXml: string | null): string[] {
    if (!sectionXml) return [];
    return xlsxEls(sectionXml, 'pt', XLSX_CAPS.chartPoints)
        .map(el => ({ idx: parseInt(String(xlsxAttr(el.attrs, 'idx')), 10),
                      v: xlsxUnescape(
                          xlsxEls(el.inner, 'v')[0]?.inner || '') }))
        .sort((a, b) => (a.idx || 0) - (b.idx || 0))
        .map(pt => pt.v);
}
/* One chart part -> model charts (one per series; the model is
   single-series). Range-linked where the references land inside
   the grid, otherwise a snapshot from the cached points. */
function xlsxParseChartPart(chartXml: string, ownerName: string, sheetNames: string[], stats: XlsxStats): SheetChart[] {
    /* Prefix-agnostic: openpyxl writes chart parts in the default
       namespace (<barChart>), Excel/LibreOffice use <c:barChart>. */
    const typeAt = ['barChart', 'lineChart', 'pieChart']
        .map(tag => ({ tag, at: chartXml.search(new RegExp(
            '<(?:[A-Za-z_][\\w.-]*:)?' + tag + '(?=[\\s/>])')) }))
        .filter(entry => entry.at !== -1)
        .sort((a, b) => a.at - b.at)[0];
    if (!typeAt) { stats.chartsDropped++; return []; }
    const type = ({ barChart: 'bar', lineChart: 'line',
                   pieChart: 'pie' } as Record<string, string>)[typeAt.tag];
    let title = '';
    const titleXml = xlsxSection(chartXml, 'title');
    if (titleXml) {
        title = xlsxEls(titleXml, 't')
            .map(el => xlsxUnescape(el.inner)).join('').trim();
        if (!title) {
            const cached = xlsxChartCachePoints(titleXml);
            if (cached.length) title = cached[0];
        }
    }
    title = xlsxCleanText(title, 512);
    const seriesEls = xlsxEls(chartXml, 'ser', XLSX_CAPS.seriesPerChart);
    const charts: SheetChart[] = [];
    seriesEls.forEach((ser, seriesIndex) => {
        const catXml = xlsxSection(ser.inner, 'cat');
        const valXml = xlsxSection(ser.inner, 'val');
        const refOf = (section: string | null) => {
            if (!section) return null;
            const f = xlsxEls(section, 'f')[0];
            return f ? xlsxParseChartRef(f.inner) : null;
        };
        const valRef = refOf(valXml);
        const catRef = refOf(catXml);
        const chartTitle = seriesEls.length > 1 && title
            ? title + ' (' + (seriesIndex + 1) + ')' : title;
        const inGrid = (ref: XlsxChartRef | null) => !!ref && ref.endRow < ROWS &&
            ref.endCol < COLS && ref.startRow >= 0 && ref.startCol >= 0;
        const sheetIndexOf = (ref: XlsxChartRef | null) => {
            if (!ref) return -1;
            if (!ref.sheetName)
                return sheetNames.findIndex(n =>
                    n.toLowerCase() === ownerName.toLowerCase());
            return sheetNames.findIndex(n =>
                n.toLowerCase() === (ref.sheetName as string).toLowerCase());
        };
        if (valRef && inGrid(valRef) && sheetIndexOf(valRef) !== -1) {
            const valSheet = sheetNames[sheetIndexOf(valRef)];
            const qualify = (ref: Bounds, sheet: string) =>
                sheet.toLowerCase() === ownerName.toLowerCase()
                    ? xlsxRangeRef(ref.startRow, ref.startCol,
                                   ref.endRow, ref.endCol)
                    : qualifySheetName(sheet) + '!' +
                      xlsxRangeRef(ref.startRow, ref.startCol,
                                   ref.endRow, ref.endCol);
            let range: string, categoriesRange: string | null = null;
            if (catRef && inGrid(catRef) && sheetIndexOf(catRef) !== -1 &&
                sheetIndexOf(catRef) === sheetIndexOf(valRef) &&
                catRef.endCol === valRef.startCol - 1 &&
                catRef.startCol === catRef.endCol &&
                catRef.startRow === valRef.startRow &&
                catRef.endRow === valRef.endRow) {
                range = qualify({ startRow: valRef.startRow,
                    endRow: valRef.endRow, startCol: catRef.startCol,
                    endCol: valRef.endCol }, valSheet);
            } else {
                range = qualify(valRef, valSheet);
                if (catRef && inGrid(catRef) &&
                    sheetIndexOf(catRef) !== -1)
                    categoriesRange = qualify(catRef,
                        sheetNames[sheetIndexOf(catRef)]);
            }
            charts.push({ id: ++chartSeq, type, range, categoriesRange,
                          title: chartTitle });
            return;
        }
        const values = xlsxChartCachePoints(valXml)
            .slice(0, XLSX_CAPS.chartPoints)
            .map(v => parseFloat(v)).filter(isFinite);
        if (!values.length) { stats.chartsDropped++; return; }
        const labels = xlsxChartCachePoints(catXml);
        charts.push({ id: ++chartSeq, type, range: null,
            title: chartTitle,
            data: { labels: values.map((_v, i) => xlsxCleanText(
                        labels[i] || ('Item ' + (i + 1)), 512)),
                    values } });
    });
    if (!seriesEls.length) stats.chartsDropped++;
    return charts;
}
async function parseXLSX(buffer: ArrayBuffer | Uint8Array) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    if (bytes.length > XLSX_CAPS.inputBytes)
        throw new Error('XLSX file is too large (over ' +
            Math.round(XLSX_CAPS.inputBytes / 1048576) + ' MB)');
    const entries = readZipDirectory(bytes);
    if (entries.size > XLSX_CAPS.entries)
        throw new Error('XLSX file has too many parts');
    const dec = new TextDecoder('utf-8');
    let totalBytes = 0;
    const read = async (name: string) => {
        if (!entries.has(name)) return null;
        const entry = entries.get(name)!;
        if (entry.uncompSize > XLSX_CAPS.partBytes)
            throw new Error('XLSX part ' + name + ' is too large');
        totalBytes += entry.uncompSize;
        if (totalBytes > XLSX_CAPS.totalBytes)
            throw new Error('XLSX file expands to too much data');
        const xml = dec.decode(await extractZipEntry(bytes, entry));
        if (/<!DOCTYPE/i.test(xml))
            throw new Error('XLSX part ' + name +
                ' has a DOCTYPE/entity declaration');
        const unclosed = xlsxUnclosedTag(xml);
        if (unclosed)
            throw new Error('XLSX part ' + name +
                ' has too many unclosed <' + unclosed + '> elements');
        return xml;
    };
    const workbookXml = await read('xl/workbook.xml');
    if (!workbookXml) throw new Error('Not an .xlsx file (no xl/workbook.xml)');
    const wbRels = xlsxParseRels(
        await read('xl/_rels/workbook.xml.rels'), 'xl');
    let stylesPart = 'xl/styles.xml';
    for (const rel of wbRels.values())
        if (/\/styles$/.test(rel.type)) stylesPart = rel.target;
    const stylesXmlText = await read(stylesPart);
    const styles = xlsxParseStyles(stylesXmlText);
    let sharedPart = 'xl/sharedStrings.xml';
    for (const rel of wbRels.values())
        if (/\/sharedStrings$/.test(rel.type)) sharedPart = rel.target;
    let shared: { text: string; rich: boolean }[] = [];
    const sharedXml = await read(sharedPart);
    if (sharedXml) {
        const siEls = xlsxEls(sharedXml, 'si',
            XLSX_CAPS.sharedStrings + 1);
        if (siEls.length > XLSX_CAPS.sharedStrings)
            throw new Error('XLSX file has too many shared strings');
        shared = siEls.map(si => {
            /* Rich-text runs keep their text; run formatting has
               no model field and is counted when a cell uses it. */
            const rich = /<(?:[A-Za-z_][\w.-]*:)?rPr(?=[\s/>])/
                .test(si.inner);
            return { text: xlsxEls(si.inner, 't')
                .map(t => xlsxUnescape(t.inner)).join(''), rich };
        });
        if (shared.length > XLSX_CAPS.sharedStrings)
            throw new Error('XLSX file has too many shared strings');
    }
    const sheetTags: RegExpMatchArray[] = [];
    for (const m of workbookXml.matchAll(/<sheet\b[^>]*>/g)) {
        sheetTags.push(m);
        if (sheetTags.length > XLSX_CAPS.sheets) break;
    }
    if (!sheetTags.length) throw new Error('XLSX workbook contains no sheets');
    const stats = { truncated: sheetTags.length > XLSX_CAPS.sheets,
                    condDropped: 0, chartsDropped: 0,
                    dataValidations: 0, printSetup: 0, arrayFormulas: 0,
                    externalLinks: 0, richText: 0, borders: 0,
                    comments: 0, hyperlinks: 0, images: 0 };
    /* Borders/comments/hyperlinks/images have no model field:
       count them so the import report never drops them silently.
       (Corpus check-ooxml-corpus.mjs found all four silent.) */
    if (stylesXmlText)
        stats.borders = xlsxEls(
            xlsxSection(stylesXmlText, 'borders') || '', 'border')
            .filter(b => /style\s*=/.test(b.inner)).length;
    for (const partName of entries.keys()) {
        if (/^xl\/media\//.test(partName)) stats.images++;
        if (/^xl\/(comments\d*|comments\/comment\d+|threadedComments\/threadedComment\d+)\.xml$/.test(partName)) {
            const commentsXml = await read(partName);
            if (commentsXml)
                stats.comments += xlsxEls(commentsXml, 'comment').length +
                    xlsxEls(commentsXml, 'threadedComment').length;
        }
    }
    /* 1904 date system (old Mac workbooks): serials run 1462
       behind the 1900 system this app stores. */
    const wbPr = xlsxEls(workbookXml, 'workbookPr')[0];
    const date1904 = wbPr &&
        xlsxFlag(wbPr.attrs, 'date1904') === true;
    stats.externalLinks +=
        xlsxEls(workbookXml, 'externalReference').length;
    let untranslated = 0, chartCount = 0, condCount = 0;
    const sheetNames = sheetTags.slice(0, XLSX_CAPS.sheets)
        .map((tag, i) => xlsxAttr(tag[0], 'name') || ('Sheet' + (i + 1)));
    const sheetsOut: OdsSheetOut[] = [];
    for (let si = 0; si < sheetNames.length; si++) {
        const name = sheetNames[si];
        const rid = xlsxAttr(sheetTags[si][0], 'r:id');
        const rel = rid ? wbRels.get(rid) : null;
        const target = rel ? rel.target
            : 'xl/worksheets/sheet' + (si + 1) + '.xml';
        const xml = await read(target);
        if (!xml) throw new Error('XLSX sheet ' + name +
            ' is missing (' + target + ')');
        const outCells: Record<string, SerializedCell> = {};
        let cellsScanned = 0;
        for (const cm of xml.matchAll(
                /<c(?=[\s/>])([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
            if (++cellsScanned > 250000) { stats.truncated = true; break; }
            const attrs = cm[1] || '';
            const inner = cm[2] || '';
            const pos = xlsxRefPos(xlsxAttr(attrs, 'r'));
            if (!pos) continue;
            if (pos.row < 0 || pos.col < 0) continue;
            if (pos.row >= ROWS || pos.col >= COLS) {
                stats.truncated = true;
                continue;
            }
            let format: CellFormat = {};
            const styleIndex = xlsxAttr(attrs, 's');
            if (styleIndex !== null) {
                const parsed = styles.formatForXf(
                    parseInt(styleIndex, 10));
                if (parsed === null)
                    throw new Error('XLSX cell ' + getCellRef(pos.row, pos.col) +
                        ' references missing style ' + styleIndex);
                format = parsed;
            }
            const t = xlsxAttr(attrs, 't');
            const fEl = xlsxEls(inner, 'f')[0];
            const vEl = xlsxEls(inner, 'v')[0];
            const v = vEl ? xlsxUnescape(vEl.inner) : null;
            let value = '';
            const formula = fEl ? xlsxUnescape(fEl.inner).trim() : '';
            if (formula) {
                /* Shared-formula masters carry the formula; followers
                   (empty <f t="shared"/>) degrade to cached values.
                   Array formulas keep their text as a plain formula
                   (no array semantics in the model) and external-book
                   references cannot resolve; both are counted. */
                if (fEl && xlsxAttr(fEl.attrs, 't') === 'array')
                    stats.arrayFormulas++;
                if (/\[\d+\]/.test(formula)) stats.externalLinks++;
                value = '=' + formula.replace(/_xlfn\./g, '');
            } else if (t === 's') {
                const index = parseInt(String(v), 10);
                if (!isFinite(index) || index < 0 ||
                    index >= shared.length)
                    throw new Error('XLSX cell ' +
                        getCellRef(pos.row, pos.col) +
                        ' references missing shared string ' + v);
                value = shared[index].text;
                if (shared[index].rich) stats.richText++;
            } else if (t === 'inlineStr') {
                value = xlsxEls(inner, 't')
                    .map(x => xlsxUnescape(x.inner)).join('');
                if (/<(?:[A-Za-z_][\w.-]*:)?rPr(?=[\s/>])/.test(inner))
                    stats.richText++;
            } else if (t === 'b') {
                value = (v === '1' || /^true$/i.test(v || ''))
                    ? 'TRUE' : 'FALSE';
            } else if (v !== null) {
                value = v;
            }
            if (fEl && !formula) untranslated++;
            if (value.length > XLSX_CAPS.cellText) {
                value = value.slice(0, XLSX_CAPS.cellText);
                stats.truncated = true;
            }
            /* A date-formatted serial becomes the app's ISO date
               literal (time-only formats keep the serial fraction,
               as ODS import does). */
            if (!formula && format.numberFormat &&
                isDateFormat(format.numberFormat) &&
                /(yyyy|yy|dd)/.test(format.numberFormat) &&
                /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value.trim())) {
                const serial = parseFloat(value) + (date1904 ? 1462 : 0);
                if (serial >= 1 && serial <= 2958465) {
                    const p = serialToParts(serial);
                    const pad = (n: number) => String(n).padStart(2, '0');
                    value = String(p.year).padStart(4, '0') + '-' +
                        pad(p.month) + '-' + pad(p.day);
                    if (serial % 1 !== 0 || /hh/.test(format.numberFormat))
                        value += 'T' + pad(p.hour) + ':' + pad(p.minute) +
                            ':' + pad(p.second);
                }
            }
            if (value !== '' || Object.keys(format).length)
                outCells[getCellRef(pos.row, pos.col)] = { value, format };
        }
        /* Merges, freeze panes, AutoFilter: model features, kept.
           Data validation and print setup have no model field:
           counted as dropped, never silently swallowed. */
        const merges: Bounds[] = [];
        for (const mc of xlsxEls(xml, 'mergeCell', 4096)) {
            const ref = xlsxAttr(mc.attrs, 'ref') || '';
            const ends = ref.split(':').map(xlsxRefPos);
            if (!ends[0]) continue;
            const b = ends[1] || ends[0];
            const bounds = { startRow: Math.min(ends[0].row, b.row),
                endRow: Math.max(ends[0].row, b.row),
                startCol: Math.min(ends[0].col, b.col),
                endCol: Math.max(ends[0].col, b.col) };
            if (bounds.startRow >= ROWS || bounds.startCol >= COLS ||
                    merges.length >= 1024) {
                stats.truncated = true;
                continue;
            }
            if (bounds.endRow >= ROWS || bounds.endCol >= COLS)
                stats.truncated = true;
            merges.push(cleanBounds(bounds) as Bounds);
        }
        let freeze = { rows: 0, cols: 0 };
        const pane = xlsxEls(xml, 'pane')[0];
        if (pane && /frozen/i.test(xlsxAttr(pane.attrs, 'state') || '')) {
            freeze = {
                rows: Math.max(0, Math.min(ROWS - 1,
                    parseInt(String(xlsxAttr(pane.attrs, 'ySplit')), 10) || 0)),
                cols: Math.max(0, Math.min(COLS - 1,
                    parseInt(String(xlsxAttr(pane.attrs, 'xSplit')), 10) || 0)) };
        }
        let filter: SheetFilter | null = null;
        const autoFilter = xlsxEls(xml, 'autoFilter')[0];
        if (autoFilter) {
            const ref = xlsxAttr(autoFilter.attrs, 'ref') || '';
            const ends = ref.split(':').map(xlsxRefPos);
            if (ends[0]) {
                const b = ends[1] || ends[0];
                const range = cleanBounds({
                    startRow: Math.min(ends[0].row, b.row),
                    endRow: Math.max(ends[0].row, b.row),
                    startCol: Math.min(ends[0].col, b.col),
                    endCol: Math.max(ends[0].col, b.col) }) as Bounds;
                const criteria: Record<string, FilterCriterion> = {};
                const opMap: Record<string, string> = { greaterThan: '>', lessThan: '<',
                    greaterThanOrEqual: '>=', lessThanOrEqual: '<=',
                    equal: '=', notEqual: '<>' };
                for (const fc of xlsxEls(autoFilter.inner, 'filterColumn')) {
                    const colId = parseInt(String(xlsxAttr(fc.attrs, 'colId')), 10);
                    const custom = xlsxEls(fc.inner, 'customFilter')[0];
                    if (!isFinite(colId) || !custom) continue;
                    const op = opMap[xlsxAttr(custom.attrs, 'operator') ||
                                       'equal'];
                    const val = xlsxAttr(custom.attrs, 'val') || '';
                    if (!op) continue;
                    if (op === '=' && /^\*.*\*$/.test(val) &&
                            val.length > 2) {
                        criteria[range.startCol + colId] =
                            { op: 'contains', value: val.slice(1, -1) };
                    } else {
                        criteria[range.startCol + colId] = { op,
                            value: isFinite(Number(val)) && val !== ''
                                ? Number(val) : val };
                    }
                }
                filter = { range, criteria };
            }
        }
        stats.dataValidations += xlsxEls(xml, 'dataValidation').length;
        stats.hyperlinks += xlsxEls(xml, 'hyperlink').length;
        /* Column widths: Excel width units (~characters of the
           default font) <-> model pixels. */
        const colWidths: number[] = new Array(COLS).fill(DEFAULT_COL_WIDTH);
        for (const colEl of xlsxEls(xml, 'col')) {
            const min = parseInt(String(xlsxAttr(colEl.attrs, 'min')), 10);
            const max = parseInt(String(xlsxAttr(colEl.attrs, 'max')), 10);
            const width = parseFloat(String(xlsxAttr(colEl.attrs, 'width')));
            if (!isFinite(min) || !isFinite(width)) continue;
            const px = Math.max(30, Math.min(600,
                Math.round(width * 7 + 5)));
            for (let c = min - 1; c <= Math.min((isFinite(max) ? max : min) - 1, COLS - 1); c++)
                if (c >= 0) colWidths[c] = px;
        }
        for (const tag of ['pageSetup', 'printOptions', 'headerFooter',
                           'pageMargins'])
            if (xlsxEls(xml, tag).length) stats.printSetup++;
        const condFormats = xlsxParseCondFormats(xml, styles, stats);
        condCount += condFormats.length;
        /* Charts via sheet -> drawing -> chart relationships. A
           broken chart part drops that chart, not the workbook. */
        let sheetCharts: SheetChart[] = [];
        const drawingTag = xml.match(/<drawing\b[^>]*>/);
        const drawingId = drawingTag
            ? xlsxAttr(drawingTag[0], 'r:id') : null;
        if (drawingId) {
            const sheetRels = xlsxParseRels(
                await read(xlsxRelsPathFor(target)),
                target.slice(0, target.lastIndexOf('/')));
            const drawingRel = sheetRels.get(drawingId);
            const drawingXml = drawingRel
                ? await read(drawingRel.target) : null;
            if (drawingXml) {
                const drawingRels = xlsxParseRels(
                    await read(xlsxRelsPathFor((drawingRel as XlsxRel).target)),
                    (drawingRel as XlsxRel).target.slice(0,
                        (drawingRel as XlsxRel).target.lastIndexOf('/')));
                const chartIds = [...drawingXml.matchAll(
                    /<(?:[A-Za-z_][\w.-]*:)?chart(?=[\s/>])[^>]*>/g)]
                    .map(m => xlsxAttr(m[0], 'r:id'))
                    .filter((x): x is string => !!x)
                    .slice(0, XLSX_CAPS.chartsPerSheet);
                for (const chartId of chartIds) {
                    const chartRel = drawingRels.get(chartId);
                    const chartXml = chartRel
                        ? await read(chartRel.target) : null;
                    if (!chartXml) { stats.chartsDropped++; continue; }
                    sheetCharts = sheetCharts.concat(
                        xlsxParseChartPart(chartXml, name, sheetNames,
                                           stats));
                }
            } else {
                stats.chartsDropped++;
            }
        }
        chartCount += sheetCharts.length;
        sheetsOut.push({ name, cells: outCells, charts: sheetCharts,
            colWidths, merges, freeze, filter, condFormats });
    }
    /* Defined names: workbook-level ranges the model can hold.
       Built-ins (_xlnm.Print_Area etc.) and sheet-local names
       have no model field; print ones count as print setup. */
    const namedRangesOut: Record<string, string> = {};
    for (const dn of xlsxEls(workbookXml, 'definedName')) {
        const name = (xlsxAttr(dn.attrs, 'name') || '').trim();
        const local = xlsxAttr(dn.attrs, 'localSheetId');
        if (/^_xlnm\./i.test(name)) {
            if (/print/i.test(name)) stats.printSetup++;
            continue;
        }
        if (local !== null || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ||
                /^[A-Za-z]{1,3}[0-9]+$/i.test(name) ||
                Object.keys(namedRangesOut).length >= 1024) continue;
        const target = xlsxUnescape(dn.inner).trim().replace(/\$/g, '');
        const b = parseRangeString(target,
            sheetNames.map(n => ({ name: n })));
        if (!b || b.sheetIndex < 0) continue;
        namedRangesOut[name.toUpperCase()] = normalizeRangeString(
            qualifySheetName(sheetNames[b.sheetIndex]) + '!' +
            getCellRef(b.startRow, b.startCol) + ':' +
            getCellRef(b.endRow, b.endCol));
    }
    return { sheets: sheetsOut, sheetCount: sheetsOut.length,
             chartCount, condCount, truncated: stats.truncated,
             untranslated, namedRanges: namedRangesOut,
             dropped: { charts: stats.chartsDropped,
                        condFormats: stats.condDropped,
                        dataValidations: stats.dataValidations,
                        printSetup: stats.printSetup,
                        arrayFormulas: stats.arrayFormulas,
                        externalLinks: stats.externalLinks,
                        richText: stats.richText,
                        borders: stats.borders,
                        comments: stats.comments,
                        hyperlinks: stats.hyperlinks,
                        images: stats.images } };
}
async function importXLSXBuffer(buffer: ArrayBuffer | Uint8Array, fileName?: string) {
    const parsed = await parseXLSX(buffer);
    pushUndo();
    loadStateData({ sheets: parsed.sheets,
                    namedRanges: parsed.namedRanges || {}, activeSheet: 0,
                    fileName: fileName ? nativeFileName(fileName) : null });
    markDirty();
    selectCell(0, 0, false);
    const notes: string[] = [];
    if (parsed.sheetCount > 1) notes.push(parsed.sheetCount + ' sheets');
    if (parsed.chartCount) notes.push(parsed.chartCount + ' chart(s)');
    if (parsed.condCount)
        notes.push(parsed.condCount + ' conditional format(s)');
    if (parsed.truncated) notes.push('truncated to ' + COLS + '×' + ROWS + ' grid');
    if (parsed.untranslated)
        notes.push(parsed.untranslated + ' shared formula(s) kept as cached values');
    if (parsed.dropped && (parsed.dropped.charts ||
        parsed.dropped.condFormats))
        notes.push('dropped ' + parsed.dropped.charts + ' unsupported ' +
            'chart(s), ' + parsed.dropped.condFormats +
            ' unsupported conditional format(s)');
    if (parsed.dropped) {
        const d = parsed.dropped;
        if (d.dataValidations)
            notes.push('dropped ' + d.dataValidations +
                ' data validation rule(s)');
        if (d.printSetup)
            notes.push('print setup not imported');
        if (d.arrayFormulas)
            notes.push(d.arrayFormulas +
                ' array formula(s) kept as plain formulas');
        if (d.externalLinks)
            notes.push(d.externalLinks +
                ' external link(s) cannot resolve');
        if (d.richText)
            notes.push(d.richText +
                ' rich-text cell(s) flattened to plain text');
        if (d.borders)
            notes.push('cell borders not imported');
        if (d.comments)
            notes.push('dropped ' + d.comments + ' cell comment(s)');
        if (d.hyperlinks)
            notes.push('dropped ' + d.hyperlinks +
                ' cell hyperlink target(s) (text kept)');
        if (d.images)
            notes.push('dropped ' + d.images + ' embedded image(s)');
    }
    const nameCount = Object.keys(parsed.namedRanges || {}).length;
    if (nameCount) notes.push(nameCount + ' named range(s)');
    setStatus('Imported ' + (fileName || 'XLSX file') +
        (notes.length ? ' (' + notes.join('; ') + ')' : ''));
    return parsed;
}
function importXLSX() {
    pickFile('.xlsx,' + XLSX_MIMETYPE, (file) => {
        if (!confirmOverwrite('Importing this XLSX file')) return;
        const reader = new FileReader();
        reader.onload = () => {
            importXLSXBuffer(reader.result as ArrayBuffer, file.name)
                .catch(err => alert('Error importing XLSX file: ' + err.message));
        };
        reader.readAsArrayBuffer(file);
    });
}

function importODS() {
    pickFile('.ods,application/vnd.oasis.opendocument.spreadsheet', (file) => {
        if (!confirmOverwrite('Importing this ODS file')) return;
        const reader = new FileReader();
        reader.onload = () => {
            importODSBuffer(reader.result as ArrayBuffer, file.name)
                .catch(err => alert('Error importing ODS file: ' + err.message));
        };
        reader.readAsArrayBuffer(file);
    });
}

/* ============================================================
   Save / load (.jsheet = JSON content; old .json loads too)
   ============================================================ */
async function saveSpreadsheet() {
    const filename = prompt('Enter filename to save (.ods OpenDocument):',
        currentFileName.replace(/\.(jsheet|json)$/i, '.ods'));
    if (!filename) return;
    currentFileName = filename.replace(/\.[^.]+$/, '') + '.ods';
    downloadFile(currentFileName, await buildODSCompressed(), ODS_MIMETYPE);
    autosave(); // remember filename + latest state
    setStatus('Saved ' + currentFileName);
}
function loadSpreadsheet() {
    pickFile('.jsheet,.json,.csv,.ods,.xlsx,application/json,text/csv,' +
             'application/vnd.oasis.opendocument.spreadsheet', (file) => {
        if (!confirmOverwrite('Loading this file')) return;
        if (/\.xlsx$/i.test(file.name)) {
            const xlsxReader = new FileReader();
            xlsxReader.onload = () => {
                importXLSXBuffer(xlsxReader.result as ArrayBuffer, file.name)
                    .catch(err => alert('Error loading file: ' + err.message));
            };
            xlsxReader.readAsArrayBuffer(file);
            return;
        }
        if (/\.ods$/i.test(file.name)) {
            const odsReader = new FileReader();
            odsReader.onload = () => {
                importODSBuffer(odsReader.result as ArrayBuffer, file.name)
                    .catch(err => alert('Error loading file: ' + err.message));
            };
            odsReader.readAsArrayBuffer(file);
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            try {
                if (/\.csv$/i.test(file.name)) {
                    importCSVText(String(reader.result));
                } else {
                    const data = validateSheetData(JSON.parse(String(reader.result)));
                    pushUndo();
                    loadStateData(data);
                    currentFileName = nativeFileName(file.name);
                    markDirty();
                }
                selectCell(0, 0, false);
                setStatus('Loaded ' + file.name);
            } catch (err) {
                alert('Error loading file: ' + (err as Error).message);
            }
        };
        reader.readAsText(file);
    });
}
function printSheet() { window.print(); }

/* ============================================================
   Charts (live-linked to their source range)
   ============================================================ */
/* Parse "A1:B5", "Sheet2!A1:B5" or "'My Sheet'!A1:B5" (also a
   single cell). sheetList defaults to the live workbook; sheetIndex
   is -1 when the named sheet is not in it (syntax still valid). */
function parseRangeString(range: unknown, sheetList?: { name: string }[] | null, defaultSheetIndex?: number): RangeInfo | null {
    if (typeof range !== 'string') return null;
    let s = range.trim();
    let sheetName: string | null = null;
    const qualified = s.match(/^(?:'((?:[^']|'')+)'|([A-Za-z_][A-Za-z0-9_]*))!(.*)$/);
    if (qualified) {
        sheetName = qualified[1] !== undefined
            ? qualified[1].replace(/''/g, "'") : qualified[2];
        s = qualified[3];
    }
    const parts = s.split(':');
    let a: CellPos | null, b: CellPos | null;
    if (parts.length === 1) {
        a = parseCellRef(parts[0]); b = a;
    } else if (parts.length === 2) {
        // Second endpoint may repeat the qualifier: Sheet2!A1:Sheet2!B2
        const endQualified = parts[1].match(
            /^(?:'((?:[^']|'')+)'|([A-Za-z_][A-Za-z0-9_]*))!(.*)$/);
        if (endQualified) {
            const endSheet = endQualified[1] !== undefined
                ? endQualified[1].replace(/''/g, "'") : endQualified[2];
            if (sheetName && endSheet.toLowerCase() !== sheetName.toLowerCase())
                return null;
            sheetName = sheetName || endSheet;
            parts[1] = endQualified[3];
        }
        a = parseCellRef(parts[0]); b = parseCellRef(parts[1]);
    } else return null;
    if (!a || !b) return null;
    const list = sheetList || sheets;
    let sheetIndex = defaultSheetIndex === undefined
        ? activeSheetIndex : defaultSheetIndex;
    if (sheetName !== null) {
        sheetIndex = list.findIndex(sh =>
            sh.name.toLowerCase() === (sheetName as string).toLowerCase());
    } else if (sheetList) {
        sheetIndex = list.length - 1; // sheet being validated/built
    }
    return { startRow: Math.min(a.row, b.row), endRow: Math.max(a.row, b.row),
             startCol: Math.min(a.col, b.col), endCol: Math.max(a.col, b.col),
             sheetName, sheetIndex };
}
function normalizeRangeString(range: unknown) {
    const bounds = parseRangeString(range, []);
    if (!bounds) return String(range).trim().toUpperCase();
    const prefix = bounds.sheetName ? qualifySheetName(bounds.sheetName) + '!' : '';
    const start = getCellRef(bounds.startRow, bounds.startCol);
    const end = getCellRef(bounds.endRow, bounds.endCol);
    return prefix + (start === end ? start : start + ':' + end);
}
function getChartData(range: string, categoriesRange?: string | null, ownerSheetIndex?: number): ChartData {
    const b = parseRangeString(range, null, ownerSheetIndex);
    if (!b || b.sheetIndex === -1)
        throw new Error('Invalid range format (use e.g. A1:B5 or Sheet2!A1:B5)');
    const sheet = sheets[b.sheetIndex];
    const catBounds = categoriesRange
        ? parseRangeString(categoriesRange, null, ownerSheetIndex) : null;
    const data: ChartData = { labels: [], values: [] };
    const numCols = b.endCol - b.startCol + 1;
    const valueCol = (!catBounds && numCols >= 2) ? b.startCol + 1 : b.startCol;
    for (let r = b.startRow; r <= b.endRow; r++) {
        let label = '';
        if (catBounds && catBounds.sheetIndex !== -1) {
            const catRow = catBounds.startRow + (r - b.startRow);
            if (catRow <= catBounds.endRow) {
                const catCell = sheets[catBounds.sheetIndex]
                    .cells[getCellRef(catRow, catBounds.startCol)];
                label = displayToString(catCell.display, catCell.format);
            }
        } else if (numCols >= 2) {
            const labelCell = sheet.cells[getCellRef(r, b.startCol)];
            label = displayToString(labelCell.display, labelCell.format);
        }
        let value: number | null = null;
        try {
            const v = cellTypedValue(getCellRef(r, valueCol), b.sheetIndex);
            if (typeof v === 'number') value = v;
        } catch { /* error cell: skip */ }
        if (label === '' && value === null) continue;
        data.labels.push(label || ('Item ' + (data.labels.length + 1)));
        data.values.push(value === null ? 0 : value);
    }
    if (!data.labels.length) throw new Error('No numeric data found in selected range');
    return data;
}
function chartAutoRange() {
    const b = selectionBounds(); if (!b) return null;
    if (b.startRow !== b.endRow || b.startCol !== b.endCol) return b;
    // Single cell: expand to contiguous data block around it.
    let top=b.startRow,bottom=b.startRow,left=b.startCol,right=b.startCol;
    const has=(r: number,c: number)=>cells[getCellRef(r,c)]&&cells[getCellRef(r,c)].value!=='';
    if(!has(top,left)) return b;
    while(top>0&&has(top-1,left))top--;
    while(bottom<ROWS-1&&has(bottom+1,left))bottom++;
    while(left>0&&has(b.startRow,left-1))left--;
    while(right<COLS-1&&has(b.startRow,right+1))right++;
    return {startRow:top,endRow:bottom,startCol:left,endCol:right};
}
function showChartModal() {
    const b = chartAutoRange();
    (document.getElementById('chartRange') as LenaControl).value = b
        ? getCellRef(b.startRow, b.startCol) +
          (b.startRow !== b.endRow || b.startCol !== b.endCol
              ? ':' + getCellRef(b.endRow, b.endCol) : '')
        : '';
    (document.getElementById('chartTitle') as LenaControl).value = '';
    (document.getElementById('chartModal') as LenaControl).style.display = 'flex';
    setTimeout(() => (document.getElementById('chartRange') as LenaControl).focus(), 50);
}
function closeChartModal() {
    (document.getElementById('chartModal') as LenaControl).style.display = 'none';
}
function insertChart() {
    const type = (document.getElementById('chartType') as LenaControl).value;
    const range = normalizeRangeString((document.getElementById('chartRange') as LenaControl).value);
    const title = (document.getElementById('chartTitle') as LenaControl).value.trim();
    if (!range) { setStatus('Chart: specify a data range, e.g. A1:B5'); return; }
    try {
        getChartData(range); // validate before adding
    } catch (e) {
        setStatus('Chart: ' + (e as Error).message + ' — select numeric data first');
        return;
    }
    pushUndo();
    charts.push({ id: ++chartSeq, type, range, title });
    renderCharts();
    markDirty();
    closeChartModal();
    setStatus('Chart inserted from ' + range);
    const area=document.getElementById('chartsArea');
    if(area&&area.lastElementChild)area.lastElementChild.scrollIntoView({block:'nearest'});
}
/* Legacy entry point: creates a snapshot chart from explicit data. */
function createChart(type: string, data: ChartData, title?: string) {
    pushUndo();
    charts.push({ id: ++chartSeq, type, range: null, title: title || '', data });
    renderCharts();
    markDirty();
}
function deleteChart(id: number) {
    pushUndo();
    charts = charts.filter(c => c.id !== id);
    renderCharts();
    markDirty();
}
/* Rebuild chart DOM from the charts array (exactly once per chart —
   loading never duplicates). */
function renderCharts() {
    const area = document.getElementById('chartsArea');
    if (!area) return;
    area.innerHTML = '';
    charts.forEach(chart => {
        const container = document.createElement('div');
        container.className = 'chart-container';
        container.dataset.chartId = String(chart.id);
        const del = document.createElement('button');
        del.className = 'chart-delete';
        del.textContent = '×';
        del.title = 'Delete chart';
        del.onclick = () => deleteChart(chart.id);
        container.appendChild(del);
        if (chart.title) {
            const h = document.createElement('h3');
            h.textContent = chart.title;
            container.appendChild(h);
        }
        const canvas = document.createElement('canvas');
        canvas.width = 600;
        canvas.height = 400;
        container.appendChild(canvas);
        if (chart.range) {
            const label = document.createElement('div');
            label.className = 'chart-range-label';
            label.textContent = chart.range;
            container.appendChild(label);
        }
        area.appendChild(container);
        drawChartFor(canvas, chart);
    });
}
/* Live update: redraw each chart from its stored range. */
function redrawCharts() {
    const area = document.getElementById('chartsArea');
    if (!area || !charts.length) return;
    charts.forEach(chart => {
        const container = area.querySelector('[data-chart-id="' + chart.id + '"]');
        if (!container) return;
        const canvas = container.querySelector('canvas');
        if (canvas) drawChartFor(canvas, chart);
    });
}
function drawChartFor(canvas: HTMLCanvasElement, chart: SheetChart) {
    let data: ChartData | undefined;
    try {
        data = chart.range
            ? getChartData(chart.range, chart.categoriesRange, activeSheetIndex)
            : chart.data;
    } catch {
        data = { labels: [], values: [] };
    }
    drawChart(canvas, chart.type, data || { labels: [], values: [] });
}
function drawChart(canvas: HTMLCanvasElement, type: string, data: ChartData) {
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return;
    const width = canvas.width, height = canvas.height, padding = 60;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
    if (!data.values.length) {
        ctx.fillStyle = '#000';
        ctx.font = '16px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('No data to display', width / 2, height / 2);
        return;
    }
    if (type === 'pie') drawPieChart(ctx, data, width, height);
    else if (type === 'bar') drawBarChart(ctx, data, width, height, padding);
    else drawLineChart(ctx, data, width, height, padding);
}
/* Y-axis domain including zero, with gridlines + tick labels.
   Returns a value->y mapper. Handles all-negative data. */
function drawYAxis(ctx: CanvasRenderingContext2D, data: ChartData, width: number, height: number, padding: number) {
    let min = Math.min.apply(null, data.values.concat([0]));
    let max = Math.max.apply(null, data.values.concat([0]));
    if (min === max) { min -= 1; max += 1; }
    const chartH = height - padding * 2;
    const y = (v: number) => padding + (max - v) / (max - min) * chartH;
    ctx.font = '11px Arial';
    for (let i = 0; i <= 5; i++) {
        const v = min + (max - min) * i / 5;
        const yy = y(v);
        ctx.strokeStyle = Math.abs(v) < 1e-12 ? '#000' : '#e5e8e8';
        ctx.lineWidth = Math.abs(v) < 1e-12 ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(padding, yy);
        ctx.lineTo(width - padding, yy);
        ctx.stroke();
        ctx.fillStyle = '#333';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(trimNumber(Math.round(v * 100) / 100), padding - 6, yy);
    }
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padding, padding);
    ctx.lineTo(padding, height - padding);
    ctx.stroke();
    return y;
}
function drawXLabel(ctx: CanvasRenderingContext2D, label: string, x: number, y: number) {
    ctx.fillStyle = '#000';
    ctx.font = '12px Arial';
    ctx.textAlign = 'right';
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-Math.PI / 4);
    const text = String(label);
    ctx.fillText(text.length > 18 ? text.slice(0, 17) + '…' : text, 0, 0);
    ctx.restore();
}
function drawBarChart(ctx: CanvasRenderingContext2D, data: ChartData, width: number, height: number, padding: number) {
    const y = drawYAxis(ctx, data, width, height, padding);
    const slot = (width - padding * 2) / data.values.length;
    const barWidth = Math.max(4, slot - 10);
    const colors = generateColors(data.values.length);
    const zeroY = y(0);
    data.values.forEach((value, i) => {
        const x = padding + i * slot + (slot - barWidth) / 2;
        const top = Math.min(zeroY, y(value));
        const h = Math.abs(y(value) - zeroY);
        ctx.fillStyle = colors[i];
        ctx.fillRect(x, top, barWidth, Math.max(h, value === 0 ? 0 : 1));
        ctx.fillStyle = '#000';
        ctx.font = '12px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(trimNumber(value), x + barWidth / 2,
            value >= 0 ? top - 5 : top + h + 14);
        drawXLabel(ctx, data.labels[i], x + barWidth / 2, height - padding + 14);
    });
}
function drawLineChart(ctx: CanvasRenderingContext2D, data: ChartData, width: number, height: number, padding: number) {
    const y = drawYAxis(ctx, data, width, height, padding);
    const n = data.values.length;
    const spacing = n > 1 ? (width - padding * 2) / (n - 1) : 0;
    const xAt = (i: number) => n > 1 ? padding + i * spacing : width / 2;
    if (n > 1) {
        ctx.strokeStyle = '#3498db';
        ctx.lineWidth = 3;
        ctx.beginPath();
        data.values.forEach((value, i) => {
            if (i === 0) ctx.moveTo(xAt(i), y(value));
            else ctx.lineTo(xAt(i), y(value));
        });
        ctx.stroke();
    }
    data.values.forEach((value, i) => {
        ctx.fillStyle = '#3498db';
        ctx.beginPath();
        ctx.arc(xAt(i), y(value), 5, 0, 2 * Math.PI);
        ctx.fill();
        ctx.fillStyle = '#000';
        ctx.font = '12px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(trimNumber(value), xAt(i), y(value) - 10);
        drawXLabel(ctx, data.labels[i], xAt(i), height - padding + 14);
    });
}
function drawPieChart(ctx: CanvasRenderingContext2D, data: ChartData, width: number, height: number) {
    const centerX = width / 2 - 70, centerY = height / 2;
    const radius = Math.min(width, height) / 3;
    const total = data.values.reduce((sum, v) => sum + Math.abs(v), 0);
    if (total === 0) {
        ctx.fillStyle = '#000';
        ctx.font = '16px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('No data to display', width / 2, centerY);
        return;
    }
    let angle = -Math.PI / 2;
    const colors = generateColors(data.values.length);
    data.values.forEach((value, i) => {
        const slice = Math.abs(value) / total * 2 * Math.PI;
        ctx.beginPath();
        ctx.moveTo(centerX, centerY);
        ctx.arc(centerX, centerY, radius, angle, angle + slice);
        ctx.closePath();
        ctx.fillStyle = colors[i];
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
        if (slice > 0.12) {
            const mid = angle + slice / 2;
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 12px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText((Math.abs(value) / total * 100).toFixed(1) + '%',
                centerX + Math.cos(mid) * radius * 0.7,
                centerY + Math.sin(mid) * radius * 0.7);
        }
        angle += slice;
    });
    // Legend, capped to fit the canvas height.
    const legendX = width - 190;
    const itemH = 24;
    const maxItems = Math.floor((height - 30) / itemH);
    const shown = Math.min(data.labels.length, maxItems);
    for (let i = 0; i < shown; i++) {
        const yy = 16 + i * itemH;
        ctx.fillStyle = colors[i];
        ctx.fillRect(legendX, yy, 14, 14);
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 1;
        ctx.strokeRect(legendX, yy, 14, 14);
        ctx.fillStyle = '#000';
        ctx.font = '12px Arial';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        const pct = (Math.abs(data.values[i]) / total * 100).toFixed(1);
        let label = String(data.labels[i]);
        if (label.length > 14) label = label.slice(0, 13) + '…';
        ctx.fillText(label + ' ' + trimNumber(data.values[i]) + ' (' + pct + '%)',
            legendX + 20, yy + 1);
    }
    if (data.labels.length > shown) {
        ctx.fillStyle = '#555';
        ctx.font = '12px Arial';
        ctx.textAlign = 'left';
        ctx.fillText('+' + (data.labels.length - shown) + ' more',
            legendX + 20, 16 + shown * itemH);
    }
}
function generateColors(count: number): string[] {
    const palette = ['#3498db','#e74c3c','#2ecc71','#f39c12','#9b59b6',
                     '#1abc9c','#34495e','#e67e22','#95a5a6','#d35400'];
    const result: string[] = [];
    for (let i = 0; i < count; i++) result.push(palette[i % palette.length]);
    return result;
}

/* ============================================================
   Context menu
   ============================================================ */
function showContextMenu(x: number, y: number) {
    const menu = document.getElementById('contextMenu') as LenaControl;
    menu.style.display = 'block';
    menu.style.visibility = 'hidden';
    const w = menu.offsetWidth, h = menu.offsetHeight;
    menu.style.left = Math.max(5, Math.min(x, window.innerWidth - w - 5)) + 'px';
    menu.style.top = Math.max(5, Math.min(y, window.innerHeight - h - 5)) + 'px';
    menu.style.visibility = 'visible';
}
function hideContextMenu() {
    const menu = document.getElementById('contextMenu');
    if (menu) menu.style.display = 'none';
}
function contextMenuAction(action: string) {
    hideContextMenu();
    const actions: Record<string, () => void> = { cut: cutCell, copy: () => copyCell(false), paste: () => pasteCell(),
        insertRow, deleteRow, insertCol, deleteCol,
        clearFormat: clearFormatting, delete: deleteCell };
    if (actions[action]) actions[action]();
}
function contextMenuCopy() { contextMenuAction('copy'); }
function contextMenuPaste() { contextMenuAction('paste'); }
function contextMenuDelete() { contextMenuAction('delete'); }

/* ============================================================
   Initialisation + event delegation
   (One set of handlers on the table: re-rendering a cell can
   never strip its handlers, unlike per-cell binding.)
   ============================================================ */
function init() {
    const table = document.getElementById('spreadsheet') as HTMLTableElement;
    table.innerHTML = '';

    cellTdCache = [];
    colElCache = [];
    const colgroup = document.createElement('colgroup');
    const cornerCol = document.createElement('col');
    cornerCol.style.width = '46px';
    colgroup.appendChild(cornerCol);
    for (let c = 0; c < COLS; c++) {
        const col = document.createElement('col');
        colElCache.push(col);
        col.dataset.col = String(c);
        col.style.width = colWidths[c] + 'px';
        colgroup.appendChild(col);
    }
    table.appendChild(colgroup);

    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    const corner = document.createElement('th');
    corner.className = 'corner';
    corner.title = 'Select all';
    headerRow.appendChild(corner);
    for (let c = 0; c < COLS; c++) {
        const th = document.createElement('th');
        th.dataset.col = String(c);
        th.title = 'Select column ' + String.fromCharCode(65 + c) +
                   ' (drag edge to resize, double-click to auto-fit)';
        th.textContent = String.fromCharCode(65 + c);
        const handle = document.createElement('span');
        handle.className = 'col-resize';
        handle.dataset.col = String(c);
        th.appendChild(handle);
        headerRow.appendChild(th);
    }
    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (let r = 0; r < ROWS; r++) {
        cellTdCache.push([]);
        const tr = document.createElement('tr');
        const rowHeader = document.createElement('td');
        rowHeader.className = 'row-header';
        rowHeader.dataset.rowHeader = String(r);
        rowHeader.title = 'Select row ' + (r + 1);
        rowHeader.textContent = String(r + 1);
        tr.appendChild(rowHeader);
        for (let c = 0; c < COLS; c++) {
            const td: LenaControl = document.createElement('td') as unknown as LenaControl;
            td.dataset.row = String(r);
            td.dataset.col = String(c);
            const div = document.createElement('div');
            div.className = 'cell-display';
            td.appendChild(div);
            td._displayDiv = div;
            cellTdCache[r].push(td as unknown as SheetTd);
            tr.appendChild(td);
        }
        tbody.appendChild(tr);
    }
    table.appendChild(tbody);

    /* --- delegated pointer handling (mouse + touch) --- */
    let dragAnchor: CellPos | null = null, dragMoved = false, downAt = 0, downCell: CellPos | null = null;
    table.style.touchAction = 'pan-x pan-y';
    table.addEventListener('pointerdown', (e) => {
        const handle = (e.target as LenaControl).closest('.col-resize') as LenaControl;
        if (handle) { startColResize(e, parseInt(handle.dataset.col as string, 10)); return; }
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        const th = (e.target as LenaControl).closest('th[data-col]') as LenaControl;
        if (th) { commitActiveEditor(); selectWholeColumn(parseInt(th.dataset.col as string, 10)); e.preventDefault(); return; }
        if ((e.target as LenaControl).closest('th.corner')) {
            commitActiveEditor();
            selectionStart = { row: 0, col: 0 };
            selectCell(ROWS - 1, COLS - 1, true);
            selectedCell = { row: 0, col: 0 };
            e.preventDefault(); return;
        }
        const rowHeader = (e.target as LenaControl).closest('td[data-row-header]') as LenaControl;
        if (rowHeader) { commitActiveEditor(); selectWholeRow(parseInt(rowHeader.dataset.rowHeader as string, 10)); e.preventDefault(); return; }
        const td = (e.target as LenaControl).closest('td[data-row]') as LenaControl;
        if (td) {
            const row = parseInt(td.dataset.row as string, 10), col = parseInt(td.dataset.col as string, 10);
            if (activeEditor && (activeEditor.row !== row || activeEditor.col !== col))
                commitActiveEditor(); // single click/tap moves insertion point
            isMouseDown = true; dragMoved = false; downAt = Date.now();
            downCell = { row, col };
            dragAnchor = (e.shiftKey && selectionStart) ? selectionStart : { row, col };
            if (e.shiftKey && selectionStart) selectCell(row, col, true);
            else selectCell(row, col, false);
            try { table.setPointerCapture(e.pointerId); } catch {}
            if (e.pointerType === 'touch') table.style.touchAction = 'none';
            e.preventDefault();
        }
    });
    table.addEventListener('pointermove', (e) => {
        if (!isMouseDown || !dragAnchor) return;
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const td = (el && el.closest ? el.closest('td[data-row]') : null) as LenaControl | null;
        if (td) {
            const row = parseInt(td.dataset.row as string, 10), col = parseInt(td.dataset.col as string, 10);
            if (row !== (downCell as CellPos).row || col !== (downCell as CellPos).col) dragMoved = true;
            selectionStart = dragAnchor;
            selectCell(row, col, true);
            e.preventDefault();
        }
    });
    const endPointer = (e: PointerEvent) => {
        const wasDown = isMouseDown;
        isMouseDown = false;
        table.style.touchAction = 'pan-x pan-y';
        // Touch tap (no drag): open editor so typing goes to tapped cell.
        if (wasDown && e.pointerType === 'touch' && !dragMoved && downCell &&
            Date.now() - downAt < 600 && !activeEditor)
            editCell(downCell.row, downCell.col);
        dragAnchor = null; downCell = null;
    };
    table.addEventListener('pointerup', endPointer);
    table.addEventListener('pointercancel', endPointer);
    document.addEventListener('mouseup', () => { isMouseDown = false; });
    document.addEventListener('click', (e) => {
        if (!(e.target as LenaControl).closest('.context-menu')) {
            hideContextMenu();
            hideSheetTabMenu();
        }
    });
    (document.getElementById('sheetContainer') as LenaControl)
        .addEventListener('scroll', () => { hideContextMenu(); hideSheetTabMenu(); });

    /* --- formula bar --- */
    const bar: LenaControl = document.getElementById('formulaBar') as LenaControl;
    bar.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && selectedCell) {
            e.preventDefault();
            updateCellValue(selectedCell.row, selectedCell.col, bar.value);
            selectCell(selectedCell.row + (e.shiftKey ? -1 : 1), selectedCell.col, false);
            bar.blur();
        } else if (e.key === 'Escape' && selectedCell) {
            bar.value = cells[getCellRef(selectedCell.row, selectedCell.col)].value || '';
            bar.blur();
        }
    });

    /* --- find bar --- */
    ['findInput', 'replaceInput'].forEach(id => {
        (document.getElementById(id) as LenaControl).addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') { e.preventDefault(); findNext(); }
            else if (e.key === 'Escape') { closeFind(); (e.target as LenaControl).blur(); }
        });
    });

    /* --- chart modal: backdrop click closes --- */
    const modal = document.getElementById('chartModal') as LenaControl;
    modal.addEventListener('click', (e) => { if (e.target === modal) closeChartModal(); });

    /* --- system paste (browser menu / middle-click etc.) --- */
    document.addEventListener('paste', (e) => {
        const tag = (document.activeElement || {}).tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        const text = e.clipboardData && e.clipboardData.getData('text/plain');
        if (text) { e.preventDefault(); pasteTSV(text); }
    });

    /* --- warn only if changes are not safely autosaved --- */
    window.addEventListener('beforeunload', (e) => {
        if (dirty) { e.preventDefault(); e.returnValue = ''; }
    });

    if (!restoreAutosave()) renderAllCells();
    renderSheetTabs();
    selectCell(0, 0, false);
    updateUndoButtons();
    updateStatusBar();
}

/* Column resize drag + auto-fit */
function startColResize(e: PointerEvent, col: number) {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = colWidths[col];
    let undoPushed = false;
    const onMove = (ev: MouseEvent) => {
        if (!undoPushed) { pushUndo(); undoPushed = true; }
        colWidths[col] = Math.max(30, Math.min(600, startWidth + ev.clientX - startX));
        applyColWidths();
    };
    const onUp = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        if (undoPushed) markDirty();
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
}
function autofitColumn(col: number) {
    let maxLen = 1;
    for (let r = 0; r < ROWS; r++) {
        const cell = cells[getCellRef(r, col)];
        const text = displayToString(cell.display, cell.format);
        if (text.length > maxLen) maxLen = text.length;
    }
    let width = maxLen * 8 + 20;
    try {
        const ctx = document.createElement('canvas').getContext('2d');
        if (ctx) {
            ctx.font = '14px "Segoe UI", Tahoma, sans-serif';
            let maxPx = 0;
            for (let r = 0; r < ROWS; r++) {
                const cell = cells[getCellRef(r, col)];
                const text = displayToString(cell.display, cell.format);
                maxPx = Math.max(maxPx, ctx.measureText(text).width);
            }
            width = maxPx + 20;
        }
    } catch { /* fall back to length estimate */ }
    pushUndo();
    colWidths[col] = Math.max(40, Math.min(400, Math.round(width)));
    applyColWidths();
    markDirty();
}

/* ============================================================
   Keyboard
   ============================================================ */
function jumpCell(row: number, col: number, dRow: number, dCol: number) {
    // Ctrl+arrow: edge of the current data block, else next data / grid edge.
    const isData = (r: number, c: number) => cells[getCellRef(r, c)].value !== '';
    let r = row, c = col;
    const step = () => { r += dRow; c += dCol; };
    const inBounds = () => r >= 0 && r < ROWS && c >= 0 && c < COLS;
    step();
    if (!inBounds()) return { row, col };
    if (isData(r, c)) {
        while (true) {
            const nr = r + dRow, nc = c + dCol;
            if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || !isData(nr, nc)) break;
            r = nr; c = nc;
        }
        return { row: r, col: c };
    }
    while (inBounds() && !isData(r, c)) step();
    if (!inBounds()) return { row: dRow ? (dRow > 0 ? ROWS - 1 : 0) : row,
                                 col: dCol ? (dCol > 0 ? COLS - 1 : 0) : col };
    return { row: r, col: c };
}

document.addEventListener('keydown', (e) => {
    const modal = document.getElementById('chartModal');
    if (modal && modal.style.display === 'flex') {
        if (e.key === 'Escape') closeChartModal();
        return;
    }
    const active = document.activeElement;
    const tag = active && active.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!selectedCell) return;
    const ctrl = e.ctrlKey || e.metaKey;
    const key = e.key;
    const lower = key.length === 1 ? key.toLowerCase() : key;

    if (ctrl) {
        switch (lower) {
            case 'z': e.preventDefault(); e.shiftKey ? redo() : undo(); return;
            case 'y': e.preventDefault(); redo(); return;
            case 'c': e.preventDefault(); copyCell(false); return;
            case 'x': e.preventDefault(); cutCell(); return;
            case 'v': e.preventDefault(); pasteCell(); return;
            case 's': e.preventDefault(); saveSpreadsheet(); return;
            case 'b': e.preventDefault(); formatCell('fontWeight', 'bold'); return;
            case 'i': e.preventDefault(); formatCell('fontStyle', 'italic'); return;
            case 'u': e.preventDefault(); formatCell('textDecoration', 'underline'); return;
            case 'd': e.preventDefault(); fillDown(); return;
            case 'r': e.preventDefault(); fillRight(); return;
            case 'f': e.preventDefault(); openFind(); return;
            case 'p': e.preventDefault(); printSheet(); return;
            case 'a':
                e.preventDefault();
                selectionStart = { row: 0, col: 0 };
                selectCell(ROWS - 1, COLS - 1, true);
                selectedCell = { row: 0, col: 0 };
                return;
            case 'PageDown':
                e.preventDefault();
                switchSheet((activeSheetIndex + 1) % sheets.length); return;
            case 'PageUp':
                e.preventDefault();
                switchSheet((activeSheetIndex - 1 + sheets.length) % sheets.length); return;
            case 'Home':
                e.preventDefault();
                selectCell(0, 0, e.shiftKey); return;
            case 'End': {
                e.preventDefault();
                const used = usedRange();
                selectCell(Math.max(0, used.maxRow), Math.max(0, used.maxCol), e.shiftKey);
                return;
            }
            case 'ArrowUp': case 'ArrowDown': case 'ArrowLeft': case 'ArrowRight': {
                e.preventDefault();
                const d = ({ ArrowUp: [-1, 0], ArrowDown: [1, 0],
                            ArrowLeft: [0, -1], ArrowRight: [0, 1] } as
                            Record<string, number[]>)[key] as number[];
                const target = jumpCell(selectedCell.row, selectedCell.col, d[0], d[1]);
                selectCell(target.row, target.col, e.shiftKey);
                return;
            }
            default: return;
        }
    }

    switch (key) {
        case 'ArrowUp': e.preventDefault(); selectCell(selectedCell.row - 1, selectedCell.col, e.shiftKey); break;
        case 'ArrowDown': e.preventDefault(); selectCell(selectedCell.row + 1, selectedCell.col, e.shiftKey); break;
        case 'ArrowLeft': e.preventDefault(); selectCell(selectedCell.row, selectedCell.col - 1, e.shiftKey); break;
        case 'ArrowRight': e.preventDefault(); selectCell(selectedCell.row, selectedCell.col + 1, e.shiftKey); break;
        case 'Home': e.preventDefault(); selectCell(selectedCell.row, 0, e.shiftKey); break;
        case 'End': {
            e.preventDefault();
            let last = 0;
            for (let c = COLS - 1; c >= 0; c--)
                if (cells[getCellRef(selectedCell.row, c)].value !== '') { last = c; break; }
            selectCell(selectedCell.row, last, e.shiftKey);
            break;
        }
        case 'PageUp': e.preventDefault(); selectCell(selectedCell.row - 20, selectedCell.col, e.shiftKey); break;
        case 'PageDown': e.preventDefault(); selectCell(selectedCell.row + 20, selectedCell.col, e.shiftKey); break;
        case 'Tab':
            e.preventDefault();
            selectCell(selectedCell.row, selectedCell.col + (e.shiftKey ? -1 : 1), false);
            break;
        case 'Enter': case 'F2':
            e.preventDefault();
            editCell(selectedCell.row, selectedCell.col);
            break;
        case 'Delete':
            e.preventDefault();
            clearSelectionContents();
            break;
        case 'Backspace': {
            e.preventDefault();
            const b = selectionBounds();
            if (b && (b.startRow !== b.endRow || b.startCol !== b.endCol)) clearSelectionContents();
            else editCell(selectedCell.row, selectedCell.col, '');
            break;
        }
        case 'Escape':
            hideContextMenu();
            closeFind();
            break;
        default:
            if (key.length === 1 && !e.altKey) {
                e.preventDefault();
                editCell(selectedCell.row, selectedCell.col, key);
            }
            break;
    }
});

/* ============================================================
   Public API (used by sheet.test.html via iframe contentWindow)
   ============================================================ */
/* Clear the active sheet (other sheets kept). */
function clearSheet() {
    pushUndo();
    resetCells();
    charts = [];
    colWidths = new Array(COLS).fill(DEFAULT_COL_WIDTH);
    syncActiveSheet();
    applyColWidths();
    renderAllCells();
    renderCharts();
    recalculateAll();
    markDirty();
    selectCell(0, 0, false);
}
/* Reset to a single empty Sheet1. */
function clearWorkbook() {
    pushUndo();
    sheets = [makeSheet('Sheet1')];
    namedRanges = {};
    activeSheetIndex = 0;
    cells = sheets[0].cells;
    charts = sheets[0].charts;
    colWidths = sheets[0].colWidths;
    applyColWidths();
    renderAllCells();
    renderCharts();
    renderSheetTabs();
    recalculateAll();
    markDirty();
    selectCell(0, 0, false);
}
function getCellDisplay(ref: string, sheetIndex?: number) {
    const pos = parseCellRef(ref);
    const sheet = sheets[sheetIndex === undefined ? activeSheetIndex : sheetIndex];
    return pos && sheet ? sheet.cells[getCellRef(pos.row, pos.col)].display : undefined;
}
function getCellValue(ref: string, sheetIndex?: number) {
    const pos = parseCellRef(ref);
    const sheet = sheets[sheetIndex === undefined ? activeSheetIndex : sheetIndex];
    return pos && sheet ? sheet.cells[getCellRef(pos.row, pos.col)].value : undefined;
}
window.SheetApp = {
    get cells() { return cells; },
    get charts() { return charts; },
    get colWidths() { return colWidths; },
    get sheets() { syncActiveSheet(); return sheets; },
    get activeSheetIndex() { return activeSheetIndex; },
    get activeSheetName() { return sheets[activeSheetIndex].name; },
    addSheet, renameSheet, duplicateSheet, deleteSheet, moveSheet,
    switchSheet, clearWorkbook, qualifySheetName, rewriteSheetQualifier,
    evaluateFormula, parseFormula, parseCellRef, getCellRef, adjustFormula,
    shiftFormula, updateCellValue, recalculateAll, selectCell, selectionBounds,
    copyCell, cutCell, pasteCell, pasteTSV, selectionTSV, fillDown, fillRight,
    sortSelection, insertRow, deleteRow, insertCol, deleteCol,
    formatCell, clearFormatting, clearSheet, getCellDisplay, getCellValue,
    undo, redo, toCSV, parseCSV, importCSVText, validateSheetData,
    serializeState, nativeFileName, getChartData, formatNumber, trimNumber, ROWS, COLS,
    buildODS, buildODSEntries, buildODSCompressed, exportODS,
    parseODS, parseODSContent, parseODSChart, importODSBuffer,
    buildXLSX, buildXLSXEntries, exportXLSX, parseXLSX, importXLSXBuffer,
    formulaToODF, formulaFromODF, parseRangeString, normalizeRangeString,
    dateToSerial, serialToParts, parseDateLiteral, formatDateSerial,
    loadStateData, sheetIsEmpty, workbookIsEmpty,
    mergeCells, unmergeCells, mergeAt, setFreeze, condFormatMatches,
    condStyleFor, condVisualFor, colorScaleColor, dataBarFraction,
    condRangeStats, mixColors, filterHiddenRows, defineNamedRange, computePivot,
    refreshPivot, cleanSheetExtras,
    /* Template onclick handlers and legacy global helpers: not
       called from this script, but part of the public surface, so
       they are exported here rather than deleted as "unused". */
    sheetTabAction, mergeSelection, unmergeSelection, freezeAtSelection,
    toggleAutoFilter, addConditionalFormat, defineNamedRangeUI,
    createPivot, toggleWrap, replaceOne, replaceAll, exportCSV,
    importCSV, importXLSX, importODS, loadSpreadsheet, showChartModal,
    insertChart, setFilterCriteria, getRangeValues, sumRange, avgRange,
    minRange, maxRange, createChart, showContextMenu, contextMenuCopy,
    contextMenuPaste, contextMenuDelete, autofitColumn,
    get namedRanges() { return namedRanges; }
};

window.addEventListener('load', init);
if ('serviceWorker' in navigator && !TEST_MODE) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sheet-sw.js')
            .catch((error) => console.log('ServiceWorker registration failed:', error));
    });
}
    