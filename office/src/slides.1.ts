
'use strict';
/* ============================================================
   Slides — single-file Impress-style presentation app.
   No libraries, no eval. Text/shape/image/table/chart elements
   (bar/line/pie, TSV-edited, SVG-rendered). Native .jslides
   JSON; hand-rolled
   OpenDocument (.odp, native) and PowerPoint (.pptx, export/
   import only) zip+XML import/export (mimetype stored
   first, other entries deflated via CompressionStream with a
   stored fallback; reader via central directory +
   DecompressionStream), following the pattern in sheet.html.
   Core model/ODF logic is DOM-independent (own small XML
   parser instead of DOMParser) so it can be driven from Node
   tests; all user text reaches the DOM via textContent and
   XML via xmlEscape/xmlAttr.
   Slide geometry: 960 x 540 logical units (16:9), exported
   to a 25.4cm x 14.288cm ODP page.
   ============================================================ */
interface Theme {
  id: string; name: string; bg: string; bg2: string | null; angle: number;
  titleColor: string; bodyColor: string; accent: string;
}
interface Anim { effect: string; trigger: string; order: number; duration: number; }
interface Transition { effect: string; duration: number; }
interface ChartSeries { name: string; values: number[]; color: string; }
interface ChartData { categories: string[]; series: ChartSeries[]; }
/* One element bag discriminated by `type` (text/shape/image/table/
   chart), as in sheet's AST: field names/types are still checked,
   and normalizeElement is the single gate that builds these from
   untrusted input. */
interface SlideElement {
  id: string; type: string; x: number; y: number; w: number; h: number;
  anim?: Anim | null;
  role?: string; text?: string; fontSize?: number; bold?: boolean;
  italic?: boolean; color?: string; align?: string;
  shape?: string; fill?: string; stroke?: string; strokeWidth?: number;
  flipX?: boolean; flipY?: boolean;
  rows?: string[][]; header?: boolean; headerFill?: string;
  chartType?: string; title?: string; categories?: string[];
  series?: ChartSeries[]; src?: string; alt?: string;
}
interface Slide {
  id: string; name: string; background: string | null; notes: string;
  transition: Transition | null; elements: SlideElement[];
}
interface Deck {
  format: string; version: number; title: string; theme: string;
  slides: Slide[];
}
/* Raw loaded-file shapes: every field unknown until normalize*
   checks it; nothing from a file is trusted. */
interface RawAnim { effect?: unknown; trigger?: unknown; order?: unknown; duration?: unknown; }
interface RawTransition { effect?: unknown; duration?: unknown; }
interface RawChartSeries { name?: unknown; values?: unknown; color?: unknown; }
interface RawElement {
  id?: unknown; type?: unknown; x?: unknown; y?: unknown; w?: unknown;
  h?: unknown; anim?: unknown; role?: unknown; text?: unknown;
  fontSize?: unknown; bold?: unknown; italic?: unknown; color?: unknown;
  align?: unknown; shape?: unknown; fill?: unknown; stroke?: unknown;
  strokeWidth?: unknown; flipX?: unknown; flipY?: unknown; rows?: unknown;
  header?: unknown; headerFill?: unknown; chartType?: unknown;
  title?: unknown; categories?: unknown; series?: unknown; src?: unknown;
  alt?: unknown;
}
interface RawSlide {
  id?: unknown; name?: unknown; background?: unknown; notes?: unknown;
  transition?: unknown; elements?: unknown;
}
interface RawDeck {
  format?: unknown; title?: unknown; theme?: unknown; slides?: unknown;
}
interface ZipEntry {
  name: string; data: string | Uint8Array; method?: number;
  compData?: Uint8Array;
}
interface ZipDirEntry {
  name?: string; flags: number; method: number; compSize: number;
  uncompSize: number; crc: number; localOffset: number;
}
interface OdfStyle {
  family: string | null; parent: string | null;
  graphic: Record<string, string>; paragraph: Record<string, string>;
  text: Record<string, string>; drawingPage: Record<string, string>;
  chart: Record<string, string>;
}
type MergedStyle = Omit<OdfStyle, 'family' | 'parent'>;
interface ChartObjectData {
  chartType: string; title: string; categories: string[];
  series: ChartSeries[]; approximated: boolean;
}
/* Slide under construction during import: normalizeElement may
   reject an element, leaving nulls filtered out at the end. */
interface ImportSlide extends Omit<Slide, 'elements'> {
  elements: (SlideElement | null)[];
}
interface PptxRel { id: string; type: string; target: string; }
interface PptxRelInfo { type: string; target: string; external: boolean; }
interface AnimEntry { id: number; anim: Anim; }
interface Geom {
  x: number; y: number; w: number; h: number;
  flipX?: boolean; flipY?: boolean;
}
interface Xform { x: number; y: number; chX: number; chY: number; sx: number; sy: number; }
interface PptxChartData {
  chartType: string; title: string; categories: string[];
  series: ChartSeries[];
}
interface PptxSlide extends Slide { _pptxIds?: Map<string, SlideElement>; }
interface AnimState {
  revealed: Set<string>; justRevealed: Set<string>;
  groups: { auto: boolean; elements: SlideElement[] }[];
}
/* el() builds form controls by tag name and callers use the union
   of their properties (as LenaControl does for getElementById). */
type ElControl = LenaControl & {
  min: string; max: string; step: string;
  src: string; alt: string; draggable: boolean;
};
type DomEvent = Event & { target: LenaControl };
interface XmlNode {
  tag?: string; local?: string; attrs?: Record<string, string>;
  children?: XmlNode[]; text?: string;
}
const SLIDE_W = 960, SLIDE_H = 540;
const ODP_MIMETYPE = 'application/vnd.oasis.opendocument.presentation';
const ODP_PAGE_W_CM = 25.4, ODP_PAGE_H_CM = 14.288;
const AUTOSAVE_KEY = 'jslides-autosave-v1';
const TEST_MODE = typeof location !== 'undefined' && /[?&]test\b/.test(location.search || '');

const THEMES: Theme[] = [
  { id:'light',  name:'Light',  bg:'#ffffff', bg2:null,      angle:0,   titleColor:'#1a1a2e', bodyColor:'#333333', accent:'#7d3c98' },
  { id:'dark',   name:'Dark',   bg:'#1a1a2e', bg2:null,      angle:0,   titleColor:'#ffffff', bodyColor:'#d5d8dc', accent:'#af7ac5' },
  { id:'ocean',  name:'Ocean',  bg:'#154360', bg2:'#2e86c1', angle:135, titleColor:'#ffffff', bodyColor:'#d6eaf8', accent:'#f9e79f' },
  { id:'sunset', name:'Sunset', bg:'#7b241c', bg2:'#e67e22', angle:135, titleColor:'#ffffff', bodyColor:'#fdebd0', accent:'#f9e79f' },
  { id:'forest', name:'Forest', bg:'#145a32', bg2:'#229954', angle:135, titleColor:'#ffffff', bodyColor:'#d5f5e3', accent:'#f9e79f' },
  { id:'paper',  name:'Paper',  bg:'#fdf6e3', bg2:null,      angle:0,   titleColor:'#586e75', bodyColor:'#657b83', accent:'#b58900' },
  { id:'mono',   name:'Mono',   bg:'#000000', bg2:null,      angle:0,   titleColor:'#ffffff', bodyColor:'#bbbbbb', accent:'#ffffff' }
];
function themeById(id: unknown): Theme { return THEMES.find(t => t.id === id) || THEMES[0] as Theme; }

/* ---------------- utils ---------------- */
let uidCounter = 0;
function uid(prefix?: string) {
  uidCounter++;
  return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + uidCounter.toString(36) +
    '-' + Math.floor(Math.random() * 0xffffff).toString(36);
}
function clampNum(v: unknown, lo: number, hi: number, fallback: number) {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  if (!isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, n));
}
function validColor(c: unknown, fallback: string): string;
function validColor(c: unknown, fallback: null): string | null;
function validColor(c: unknown, fallback: string | null): string | null {
  return (typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c)) ? c.toLowerCase() : fallback;
}
function xmlEscape(s: unknown) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function xmlAttr(s: unknown) { return xmlEscape(s).replace(/"/g, '&quot;'); }
function clone<T>(o: T): T { return JSON.parse(JSON.stringify(o)); }
function bytesToBase64(bytes: Uint8Array) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000) as unknown as number[]);
  return btoa(s);
}
function base64ToBytes(b64: unknown) {
  const bin = atob(String(b64).replace(/\s+/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const IMAGE_MIME_EXT: Record<string, string> = { 'image/png':'png', 'image/jpeg':'jpg', 'image/gif':'gif',
  'image/webp':'webp', 'image/bmp':'bmp', 'image/svg+xml':'svg' };
const EXT_IMAGE_MIME: Record<string, string> = { png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', gif:'image/gif',
  webp:'image/webp', bmp:'image/bmp', svg:'image/svg+xml', tif:'image/tiff', tiff:'image/tiff' };
function validImageSrc(src: unknown) {
  return typeof src === 'string' &&
    /^data:image\/(png|jpeg|gif|webp|bmp|svg\+xml);base64,[A-Za-z0-9+/=\s]+$/.test(src);
}
/* Image src sink guard: model srcs are already validated data: URIs
   (validImageSrc at load/import); re-checking at the sink means a
   src that bypassed the model boundary loads nothing, not a URL. */
function sanitizeImageSrc(src: unknown): string {
  return validImageSrc(src) ? src as string : '';
}

/* ---------------- model ---------------- */
function createTextElement(role: string, theme: Theme | null | undefined, text?: unknown): SlideElement {
  theme = theme || THEMES[0] as Theme;
  const isTitle = role === 'title';
  return { id: uid('el'), type:'text', role: isTitle ? 'title' : 'body',
    x: isTitle ? 60 : 80, y: isTitle ? 50 : 170, w: isTitle ? 840 : 800, h: isTitle ? 100 : 300,
    text: text != null ? String(text) : (isTitle ? 'Title' : '• Point one\n• Point two'),
    fontSize: isTitle ? 48 : 28, bold: !!isTitle, italic: false,
    color: isTitle ? theme.titleColor : theme.bodyColor, align: isTitle ? 'center' : 'left' };
}
function createShapeElement(shape: string, theme: Theme | null | undefined): SlideElement {
  theme = theme || THEMES[0] as Theme;
  const lineLike = shape === 'line' || shape === 'arrow';
  return { id: uid('el'), type:'shape', shape: shape,
    x: 330, y: lineLike ? 250 : 200, w: 300, h: lineLike ? 60 : 160,
    fill: theme.accent, stroke: theme.accent, strokeWidth: lineLike ? 5 : 3,
    flipX: false, flipY: false };
}
const ANIM_EFFECTS = ['none','appear','fade','fly-in','zoom'];
const ANIM_TRIGGERS = ['click','withPrevious','afterPrevious'];
function normalizeAnim(raw: unknown): Anim | null {
  const r = raw as RawAnim | null;
  if (!r || typeof r !== 'object' || !ANIM_EFFECTS.includes(r.effect as string) ||
      r.effect === 'none') return null;
  return { effect: r.effect as string,
    trigger: ANIM_TRIGGERS.includes(r.trigger as string) ? r.trigger as string : 'click',
    order: clampNum(r.order, 0, 999, 0),
    duration: clampNum(r.duration, 0, 10000, 600) };
}
function createTableElement(theme: Theme | null | undefined, rows?: unknown, cols?: unknown): SlideElement {
  theme = theme || THEMES[0] as Theme;
  const rowCount = clampNum(rows, 1, 20, 3), colCount = clampNum(cols, 1, 10, 3);
  const data: string[][] = [];
  for (let r = 0; r < rowCount; r++) {
    const row: string[] = [];
    for (let c = 0; c < colCount; c++)
      row.push(r === 0 ? 'Heading ' + (c + 1) : '');
    data.push(row);
  }
  return { id: uid('el'), type:'table', x: 130, y: 150, w: 700, h: 260,
    rows: data, header: true, fontSize: 22,
    headerFill: theme.accent, fill: '#ffffff', color: '#222222' };
}
/* Charts: {type:'chart', chartType:'bar'|'line'|'pie', title,
   categories:[String], series:[{name, values:[Number], color}],
   fill (panel background), color (text/axes), fontSize}.
   Pie renders the first series, one palette colour per category.
   Edited in the props panel as TSV (see parseChartTSV). */
const CHART_TYPES = ['bar', 'line', 'pie'];
const CHART_COLORS = ['#7d3c98', '#2980b9', '#27ae60', '#e67e22',
  '#c0392b', '#16a085', '#b7950b', '#8e44ad'];
function formatChartNumber(v: unknown) {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  if (!isFinite(n)) return '0';
  return String(Math.round(n * 100) / 100);
}
/* Coerce raw categories/series into a rectangular, capped shape:
   at most 50 categories and 8 series, every series padded with
   zeros (or truncated) to the category count. */
function normalizeChartData(categories: unknown, series: unknown): ChartData {
  const rawCats: unknown[] = Array.isArray(categories) ? categories : [];
  const rawSeries = (Array.isArray(series) ? series.slice(0, 8) : []) as RawChartSeries[];
  let n = rawCats.length;
  for (const s of rawSeries)
    if (s && Array.isArray(s.values)) n = Math.max(n, s.values.length);
  n = Math.min(50, Math.max(1, n));
  const cats: string[] = [];
  for (let i = 0; i < n; i++)
    cats.push(String(rawCats[i] == null || rawCats[i] === ''
      ? 'Category ' + (i + 1) : rawCats[i]).slice(0, 200));
  const out = rawSeries.map((rawS, si) => {
    const s: RawChartSeries = (rawS && typeof rawS === 'object') ? rawS : {};
    const values: number[] = [];
    for (let i = 0; i < n; i++)
      values.push(clampNum(Array.isArray(s.values) ? s.values[i] : 0,
        -1e12, 1e12, 0));
    return { name: String(s.name == null || s.name === ''
               ? 'Series ' + (si + 1) : s.name).slice(0, 200),
             values: values,
             color: validColor(s.color, CHART_COLORS[si % CHART_COLORS.length] as string) };
  });
  if (!out.length)
    out.push({ name: 'Series 1', values: cats.map(() => 0),
               color: CHART_COLORS[0] as string });
  return { categories: cats, series: out };
}
function createChartElement(theme: Theme | null | undefined, chartType?: unknown): SlideElement {
  theme = theme || THEMES[0] as Theme;
  const colors = CHART_COLORS.slice();
  // Theme accent leads unless it is too pale to read as a series.
  if (validColor(theme.accent, null) &&
      ['#ffffff', '#f9e79f'].indexOf(theme.accent) < 0)
    colors[0] = theme.accent;
  const data = normalizeChartData(['Q1', 'Q2', 'Q3', 'Q4'], [
    { name: 'Sales', values: [12, 19, 15, 25], color: colors[0] },
    { name: 'Costs', values: [8, 11, 10, 14], color: colors[1] } ]);
  return { id: uid('el'), type: 'chart',
    chartType: CHART_TYPES.includes(chartType as string) ? chartType as string : 'bar',
    x: 180, y: 120, w: 600, h: 370, title: 'Chart title',
    categories: data.categories, series: data.series,
    fill: '#ffffff', color: '#222222', fontSize: 20 };
}
/* TSV form: a header row (empty corner cell, then series names)
   and one row per category (label, then one value per series):
       <TAB>Sales<TAB>Costs
       Q1<TAB>12<TAB>8
   A header row is also recognised by non-numeric series names;
   without one, series are named Series 1, Series 2, ... A single
   numeric column gets generated category labels. Returns null
   when there is no data row at all. */
function chartDataToTSV(chart: SlideElement) {
  const data = normalizeChartData(chart.categories, chart.series);
  const lines = ['\t' + data.series.map(s => s.name).join('\t')];
  data.categories.forEach((cat, i) => {
    lines.push(cat + '\t' +
      data.series.map(s => formatChartNumber(s.values[i])).join('\t'));
  });
  return lines.join('\n');
}
function parseChartTSV(text: unknown): ChartData | null {
  const lines = String(text == null ? '' : text).split(/\r?\n/)
    .filter(line => line.trim() !== '');
  if (!lines.length) return null;
  const rows = lines.map(line => line.split('\t'));
  const isNum = (cell: unknown) => cell != null && String(cell).trim() !== '' &&
    isFinite(parseFloat(String(cell)));
  let names: string[] | null = null, dataRows = rows;
  const first = rows[0];
  if (first.length > 1 && (String(first[0]).trim() === '' ||
      first.slice(1).some(cell => !isNum(cell)))) {
    names = first.slice(1).map((cell, i) =>
      String(cell).trim() || ('Series ' + (i + 1)));
    dataRows = rows.slice(1);
  } else if (first.length === 1 && !isNum(first[0]) && rows.length > 1) {
    names = [String(first[0]).trim() || 'Series 1'];
    dataRows = rows.slice(1);
  }
  if (!dataRows.length) return null;
  const singleColumn = dataRows.every(r => r.length === 1);
  const categories: string[] = [], columns: number[][] = [];
  dataRows.forEach((r, ri) => {
    if (singleColumn) {
      categories.push('Category ' + (ri + 1));
      if (!columns[0]) columns[0] = [];
      (columns[0] as number[]).push(isNum(r[0]) ? parseFloat(r[0] as string) : 0);
      return;
    }
    categories.push(String(r[0] == null ? '' : r[0]).trim() ||
      ('Category ' + (ri + 1)));
    for (let c = 1; c < r.length; c++) {
      if (!columns[c - 1]) columns[c - 1] = [];
      (columns[c - 1] as number[])[ri] = isNum(r[c]) ? parseFloat(r[c] as string) : 0;
    }
  });
  if (!columns.length) return null;
  const series = columns.map((values, i) => ({
    name: (names && names[i]) || ('Series ' + (i + 1)),
    values: values, color: CHART_COLORS[i % CHART_COLORS.length] as string }));
  return normalizeChartData(categories, series);
}
/* Animation groups for present mode: click-triggered elements
   start a group; with/after-previous join the current group (or
   form an auto-playing first group). */
function animationGroups(slide: Slide) {
  const animated = slide.elements
    .filter(e => e.anim && e.anim.effect !== 'none')
    .slice().sort((a, b) => (a.anim as Anim).order - (b.anim as Anim).order);
  const groups: { auto: boolean; elements: SlideElement[] }[] = [];
  for (const e of animated) {
    if ((e.anim as Anim).trigger === 'click' || !groups.length)
      groups.push({ auto: (e.anim as Anim).trigger !== 'click', elements: [e] });
    else (groups[groups.length - 1] as { elements: SlideElement[] }).elements.push(e);
  }
  return groups;
}
function createImageElement(src: string, alt?: unknown): SlideElement {
  return { id: uid('el'), type:'image', x: 280, y: 120, w: 400, h: 300,
    src: src, alt: String(alt || '') };
}
const TRANSITION_EFFECTS = ['none','fade','push','wipe','dissolve'];
function normalizeTransition(raw: unknown): Transition | null {
  const r = raw as RawTransition | null;
  if (!r || typeof r !== 'object' ||
      !TRANSITION_EFFECTS.includes(r.effect as string) ||
      r.effect === 'none') return null;
  return { effect: r.effect as string,
    duration: clampNum(r.duration, 0, 10000, 500) };
}
function createSlide(theme: Theme, titleText?: unknown, bodyText?: unknown): Slide {
  const elements: SlideElement[] = [];
  if (titleText != null) elements.push(createTextElement('title', theme, titleText));
  if (bodyText != null) elements.push(createTextElement('body', theme, bodyText));
  return { id: uid('slide'), name: '', background: null, notes: '',
    transition: null, elements: elements };
}
function createDeck(title?: unknown): Deck {
  const theme = THEMES[0] as Theme;
  return { format:'jslides', version:1, title: (title || 'Untitled presentation') as string,
    theme: theme.id,
    slides: [ createSlide(theme, 'Title', 'Subtitle or first points'),
              createSlide(theme, 'Second slide', '• Point one\n• Point two') ] };
}

function normalizeElement(raw: unknown): SlideElement | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as RawElement;
  const base = { id: typeof r.id === 'string' && r.id ? r.id : uid('el'),
    x: clampNum(r.x, -SLIDE_W, SLIDE_W * 2, 80), y: clampNum(r.y, -SLIDE_H, SLIDE_H * 2, 80),
    w: clampNum(r.w, 4, SLIDE_W * 2, 300), h: clampNum(r.h, 4, SLIDE_H * 2, 120),
    anim: normalizeAnim(r.anim) };
  if (r.type === 'text') {
    return Object.assign(base, { type:'text',
      role: r.role === 'title' ? 'title' : 'body',
      text: String(r.text == null ? '' : r.text).slice(0, 20000),
      fontSize: clampNum(r.fontSize, 8, 200, 28),
      bold: !!r.bold, italic: !!r.italic,
      color: validColor(r.color, '#333333'),
      align: ['left','center','right','justify'].includes(r.align as string) ? r.align as string : 'left' });
  }
  if (r.type === 'shape') {
    const shape = ['rect','ellipse','line','arrow'].includes(r.shape as string) ? r.shape as string : 'rect';
    return Object.assign(base, { type:'shape', shape: shape,
      fill: validColor(r.fill, '#7d3c98'), stroke: validColor(r.stroke, '#7d3c98'),
      strokeWidth: clampNum(r.strokeWidth, 0, 40, 3),
      flipX: !!r.flipX, flipY: !!r.flipY });
  }
  if (r.type === 'table') {
    const rawRows = Array.isArray(r.rows) ? r.rows.slice(0, 20) : [];
    const cols = Math.max(1, Math.min(10,
      rawRows.reduce((m: number, row: unknown) => Math.max(m, Array.isArray(row) ? row.length : 0), 0) || 1));
    const rows = (rawRows.length ? rawRows : [['']]).map(row =>
      Array.from({ length: cols }, (_, c) =>
        String((Array.isArray(row) && row[c] != null) ? row[c] : '').slice(0, 2000)));
    return Object.assign(base, { type:'table', rows: rows,
      header: r.header !== false,
      fontSize: clampNum(r.fontSize, 8, 80, 22),
      headerFill: validColor(r.headerFill, '#7d3c98'),
      fill: validColor(r.fill, '#ffffff'),
      color: validColor(r.color, '#222222') });
  }
  if (r.type === 'chart') {
    const data = normalizeChartData(r.categories, r.series);
    return Object.assign(base, { type:'chart',
      chartType: CHART_TYPES.includes(r.chartType as string) ? r.chartType as string : 'bar',
      title: String(r.title == null ? '' : r.title).slice(0, 300),
      categories: data.categories, series: data.series,
      fill: validColor(r.fill, '#ffffff'),
      color: validColor(r.color, '#222222'),
      fontSize: clampNum(r.fontSize, 10, 48, 20) });
  }
  if (r.type === 'image') {
    if (!validImageSrc(r.src)) return null;
    return Object.assign(base, { type:'image', src: r.src as string,
      alt: String(r.alt || '').slice(0, 500) });
  }
  return null;
}
function normalizeDeck(raw: unknown): Deck {
  if (!raw || typeof raw !== 'object') throw new Error('Not a slides file');
  const r = raw as RawDeck;
  if (r.format !== 'jslides') throw new Error('Not a .jslides file (format=' + r.format + ')');
  if (!Array.isArray(r.slides) || r.slides.length === 0)
    throw new Error('.jslides file has no slides');
  const slides = r.slides.slice(0, 500).map((rawS: unknown) => {
    const s: RawSlide = (rawS && typeof rawS === 'object') ? rawS as RawSlide : {};
    return { id: typeof s.id === 'string' && s.id ? s.id : uid('slide'),
      name: String(s.name || '').slice(0, 200),
      background: validColor(s.background, null),
      notes: String(s.notes == null ? '' : s.notes).slice(0, 20000),
      transition: normalizeTransition(s.transition),
      elements: (Array.isArray(s.elements) ? s.elements : [])
        .slice(0, 1000).map(normalizeElement)
        .filter((el): el is SlideElement => !!el) };
  });
  return { format:'jslides', version:1,
    title: String(r.title || 'Untitled presentation').slice(0, 300),
    theme: themeById(r.theme).id, slides: slides };
}
function serializeDeck(d: Deck) { return JSON.stringify(normalizeDeck(d), null, 2); }
function parseDeck(text: string) { return normalizeDeck(JSON.parse(text)); }
function slideTitle(slide: Slide) {
  const t = slide.elements.find(e => e.type === 'text' && e.role === 'title') ||
            slide.elements.find(e => e.type === 'text');
  const first = t ? (t.text as string).split('\n')[0].trim() : '';
  return slide.name || first || '(untitled)';
}

/* ---------------- state, undo, autosave ---------------- */
let deck = createDeck();
let currentSlide = 0;
let selectedId: string | null = null;
let dirty = false;
let undoStack: string[] = [], redoStack: string[] = [];
let statusMessage = '';
let autosaveTimer: ReturnType<typeof setTimeout> | null = null;

function current(): Slide { return deck.slides[Math.min(currentSlide, deck.slides.length - 1)] as Slide; }
function selectedElement() {
  return current() ? current().elements.find(e => e.id === selectedId) || null : null;
}
function snapshot() { return JSON.stringify({ deck: deck, currentSlide: currentSlide }); }
function restoreSnapshot(s: string) {
  const o = JSON.parse(s);
  deck = normalizeDeck(o.deck);
  currentSlide = clampNum(o.currentSlide, 0, deck.slides.length - 1, 0);
  selectedId = null;
}
function pushUndo() {
  undoStack.push(snapshot());
  if (undoStack.length > 100) undoStack.shift();
  redoStack = [];
}
function undo() {
  if (!undoStack.length) return false;
  redoStack.push(snapshot());
  restoreSnapshot(undoStack.pop() as string);
  markDirty(); renderAll();
  return true;
}
function redo() {
  if (!redoStack.length) return false;
  undoStack.push(snapshot());
  restoreSnapshot(redoStack.pop() as string);
  markDirty(); renderAll();
  return true;
}
function markDirty() {
  dirty = true;
  updateChrome();
  if (TEST_MODE || typeof localStorage === 'undefined') return;
  if (autosaveTimer !== null) clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    try { localStorage.setItem(AUTOSAVE_KEY, serializeDeck(deck)); }
    catch (e) { setStatus('Autosave failed (storage full?): ' + (e as Error).message); }
  }, 400);
}
function setStatus(msg?: string) { statusMessage = msg || ''; updateChrome(); }
function setDeck(d: unknown, msg?: string) {
  deck = normalizeDeck(d);
  currentSlide = 0; selectedId = null;
  undoStack = []; redoStack = [];
  if (msg) statusMessage = msg;
  renderAll();
}

/* Slide / element operations (all undoable, UI-safe in Node). */
function addSlide(afterIndex?: number) {
  pushUndo();
  const idx = afterIndex == null ? currentSlide : afterIndex;
  deck.slides.splice(idx + 1, 0, createSlide(themeById(deck.theme), 'New slide', '• Point'));
  currentSlide = idx + 1; selectedId = null;
  markDirty(); renderAll();
  return current();
}
function duplicateSlide(index?: number) {
  const i = index == null ? currentSlide : index;
  if (!deck.slides[i]) return null;
  pushUndo();
  const copy = clone(deck.slides[i] as Slide);
  copy.id = uid('slide');
  copy.elements.forEach(e => { e.id = uid('el'); });
  deck.slides.splice(i + 1, 0, copy);
  currentSlide = i + 1; selectedId = null;
  markDirty(); renderAll();
  return copy;
}
function deleteSlide(index?: number) {
  const i = index == null ? currentSlide : index;
  if (deck.slides.length <= 1 || !deck.slides[i]) return false;
  pushUndo();
  deck.slides.splice(i, 1);
  currentSlide = Math.min(currentSlide, deck.slides.length - 1);
  selectedId = null;
  markDirty(); renderAll();
  return true;
}
function moveSlide(from: number, to: number) {
  if (from === to || !deck.slides[from] || to < 0 || to >= deck.slides.length) return false;
  pushUndo();
  const s = deck.slides.splice(from, 1)[0] as Slide;
  deck.slides.splice(to, 0, s);
  currentSlide = to; selectedId = null;
  markDirty(); renderAll();
  return true;
}
function addElement(el: unknown) {
  const norm = normalizeElement(el);
  if (!norm) throw new Error('Invalid element');
  pushUndo();
  current().elements.push(norm);
  selectedId = norm.id;
  markDirty(); renderAll();
  return norm;
}
function deleteElement(id?: string) {
  const els = current().elements;
  const i = els.findIndex(e => e.id === (id || selectedId));
  if (i < 0) return false;
  pushUndo();
  els.splice(i, 1);
  if (selectedId === (els[i] as unknown) && els[i]) selectedId = null;
  selectedId = null;
  markDirty(); renderAll();
  return true;
}
function duplicateElement(id?: string) {
  const el = current().elements.find(e => e.id === (id || selectedId));
  if (!el) return null;
  const copy = clone(el);
  copy.id = uid('el'); copy.x += 24; copy.y += 24;
  return addElement(copy);
}
/* dir +1 = bring forward (later in array = on top), -1 = send back. */
function moveElementZ(id: string | null | undefined, dir: number) {
  const els = current().elements;
  const i = els.findIndex(e => e.id === (id || selectedId));
  const j = i + (dir > 0 ? 1 : -1);
  if (i < 0 || j < 0 || j >= els.length) return false;
  pushUndo();
  const t = els[i] as SlideElement; els[i] = els[j] as SlideElement; els[j] = t;
  markDirty(); renderAll();
  return true;
}
function applyTheme(themeId: string) {
  pushUndo();
  deck.theme = themeById(themeId).id;
  markDirty(); renderAll();
}
function setSlideBackground(color: unknown) {
  pushUndo();
  current().background = validColor(color, null);
  markDirty(); renderAll();
}

/* ============================================================
   Zip writer/reader — same hand-rolled pattern as sheet.html.
   ============================================================ */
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
  for (let i = 0; i < bytes.length; i++) c = (CRC_TABLE[(c ^ (bytes[i] as number)) & 0xFF] as number) ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
/* entries: [{name, data: string|Uint8Array, method?, compData?}]
   Caller puts "mimetype" first, as ODF requires. */
function zipEntries(entries: ZipEntry[]) {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [], central: { name: Uint8Array; crc: number; method: number; compSize: number; size: number; offset: number }[] = [];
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
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);      // UTF-8 filenames
    local.setUint16(8, method, true);
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, compData.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    chunks.push(new Uint8Array(local.buffer), name, compData);
    central.push({ name, crc, method, compSize: compData.length, size: data.length, offset });
    offset += 30 + name.length + compData.length;
  }
  const centralStart = offset;
  for (const c of central) {
    const head = new DataView(new ArrayBuffer(46));
    head.setUint32(0, 0x02014b50, true);
    head.setUint16(4, 20, true);
    head.setUint16(6, 20, true);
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
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
/* Deflate everything except "mimetype" (stored first per ODF);
   stored fallback if compression is unavailable/fails. */
async function zipDeflate(entries: ZipEntry[]) {
  const enc = new TextEncoder();
  const prepared: ZipEntry[] = [];
  for (const entry of entries) {
    const data = typeof entry.data === 'string' ? enc.encode(entry.data) : entry.data;
    if (entry.name === 'mimetype') { prepared.push({ name: entry.name, data, method: 0 }); continue; }
    try {
      prepared.push({ name: entry.name, data, method: 8, compData: await deflateRaw(data) });
    } catch {
      prepared.push({ name: entry.name, data, method: 0 });
    }
  }
  return zipEntries(prepared);
}
function readZipDirectory(bytes: Uint8Array): Map<string, ZipDirEntry> {
  if (bytes.length < 22) throw new Error('Not a zip/ODP file (too small)');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  const min = Math.max(0, bytes.length - 22 - 65536);
  for (let i = bytes.length - 22; i >= min; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      if (i + 22 + view.getUint16(i + 20, true) === bytes.length) { eocd = i; break; }
    }
  }
  if (eocd < 0) throw new Error('Not a zip/ODP file (no end-of-central-directory record)');
  const count = view.getUint16(eocd + 10, true);
  let off = view.getUint32(eocd + 16, true);
  if (count === 0xFFFF || off === 0xFFFFFFFF) throw new Error('ZIP64 ODP files are not supported');
  const dec = new TextDecoder();
  const entries = new Map<string, ZipDirEntry>();
  for (let n = 0; n < count; n++) {
    if (off + 46 > bytes.length || view.getUint32(off, true) !== 0x02014b50)
      throw new Error('Corrupt zip central directory');
    const entry: ZipDirEntry = {
      flags: view.getUint16(off + 8, true), method: view.getUint16(off + 10, true),
      crc: view.getUint32(off + 16, true), compSize: view.getUint32(off + 20, true),
      uncompSize: view.getUint32(off + 24, true), localOffset: view.getUint32(off + 42, true)
    };
    const nameLen = view.getUint16(off + 28, true);
    const extraLen = view.getUint16(off + 30, true);
    const commentLen = view.getUint16(off + 32, true);
    if (entry.compSize === 0xFFFFFFFF || entry.uncompSize === 0xFFFFFFFF ||
        entry.localOffset === 0xFFFFFFFF)
      throw new Error('ZIP64 ODP files are not supported');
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
  if (entry.flags & 1) throw new Error('Encrypted ODP entries are not supported');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const off = entry.localOffset;
  if (off + 30 > bytes.length || view.getUint32(off, true) !== 0x04034b50)
    throw new Error('Corrupt zip local header for ' + entry.name);
  const nameLen = view.getUint16(off + 26, true);
  const extraLen = view.getUint16(off + 28, true);
  const start = off + 30 + nameLen + extraLen;
  const comp = bytes.subarray(start, start + entry.compSize);
  if (comp.length !== entry.compSize) throw new Error('Truncated zip entry ' + entry.name);
  let data: Uint8Array;
  if (entry.method === 0) {
    data = new Uint8Array(comp);
  } else if (entry.method === 8) {
    if (typeof DecompressionStream === 'undefined')
      throw new Error('This browser cannot inflate compressed ODP entries (no DecompressionStream)');
    try {
      data = await inflateCappedEntry(comp, entry.uncompSize);
    } catch (e) {
      throw new Error('Could not inflate ODP entry ' + entry.name + ': ' + ((e && (e as Error).message) || e));
    }
  } else {
    throw new Error('Unsupported zip compression method ' + entry.method + ' in ODP file');
  }
  if (data.length !== entry.uncompSize)
    throw new Error('Zip entry ' + entry.name + ' has the wrong uncompressed size');
  if (crc32(data) !== entry.crc)
    throw new Error('Zip entry ' + entry.name + ' failed its CRC check');
  return data;
}

/* ============================================================
   Minimal XML parser (elements, attributes, text, CDATA,
   entities, comments/PIs/DOCTYPE skipped). Enough for ODF
   content.xml/styles.xml, identical in browser and Node.
   Node: {tag, local, attrs:{fullName:value}, children:[node|
   {text}]}. No eval, no external entities (XXE-safe: unknown
   entities are left literal).
   ============================================================ */
function xmlDecodeEntities(s: unknown) {
  return String(s).replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_m, e) => {
    if (e === 'amp') return '&';
    if (e === 'lt') return '<';
    if (e === 'gt') return '>';
    if (e === 'quot') return '"';
    if (e === 'apos') return "'";
    const code = e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return (code >= 0 && code <= 0x10FFFF) ? String.fromCodePoint(code) : _m;
  });
}
function parseXML(xml: unknown): XmlNode {
  const s = String(xml);
  let i = 0;
  const root: XmlNode = { tag:'#root', local:'#root', attrs:{}, children:[] };
  const stack: XmlNode[] = [root];
  /* Open-tag counts make a mismatched close O(1) to reject;
     scanning the stack for every close is quadratic on crafted
     deep XML with mismatched closes. Depth/node caps bound the
     tree a crafted part can force us to build. */
  const openCounts = new Map<string, number>();
  let nodeCount = 0;
  const attrRe = /([^\s=\/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  function pushText(t: string) { if (t) (stack[stack.length - 1] as XmlNode).children!.push({ text: xmlDecodeEntities(t) }); }
  while (i < s.length) {
    const lt = s.indexOf('<', i);
    if (lt < 0) { pushText(s.slice(i)); break; }
    if (lt > i) pushText(s.slice(i, lt));
    if (s.startsWith('<!--', lt)) {
      const e = s.indexOf('-->', lt + 4); i = e < 0 ? s.length : e + 3;
    } else if (s.startsWith('<![CDATA[', lt)) {
      const e = s.indexOf(']]>', lt + 9);
      const t = e < 0 ? s.slice(lt + 9) : s.slice(lt + 9, e);
      if (t) (stack[stack.length - 1] as XmlNode).children!.push({ text: t });
      i = e < 0 ? s.length : e + 3;
    } else if (s.startsWith('<?', lt)) {
      const e = s.indexOf('?>', lt + 2); i = e < 0 ? s.length : e + 2;
    } else if (s.startsWith('<!', lt)) {           // DOCTYPE etc.
      let j = lt + 2, depth = 0;
      while (j < s.length && (depth > 0 || s[j] !== '>')) {
        if (s[j] === '[') depth++; else if (s[j] === ']') depth--;
        j++;
      }
      /* Entities are never expanded here, but a DOCTYPE carrying
         ENTITY/SYSTEM/PUBLIC is an XXE attempt: reject it. */
      if (/ENTITY|SYSTEM|PUBLIC/i.test(s.slice(lt, j + 1)))
        throw new Error('XML has a DOCTYPE/entity declaration');
      i = j + 1;
    } else if (s.startsWith('</', lt)) {
      const e = s.indexOf('>', lt + 2);
      if (e < 0) break;
      const name = s.slice(lt + 2, e).trim();
      if (openCounts.get(name)) {
        for (let k = stack.length - 1; k > 0; k--) {
          const popped = (stack[k] as XmlNode).tag as string;
          openCounts.set(popped, (openCounts.get(popped) as number) - 1);
          if (popped === name) { stack.length = k; break; }
        }
      }
      i = e + 1;
    } else {
      // start tag: scan to '>' respecting quoted attribute values
      let j = lt + 1, quote: string | null = null;
      while (j < s.length) {
        const c = s[j];
        if (quote) { if (c === quote) quote = null; }
        else if (c === '"' || c === "'") quote = c;
        else if (c === '>') break;
        j++;
      }
      if (j >= s.length) break;
      let inside = s.slice(lt + 1, j);
      const selfClose = /\/\s*$/.test(inside);
      if (selfClose) inside = inside.replace(/\/\s*$/, '');
      const nameMatch = inside.match(/^\s*([^\s\/>]+)/);
      if (!nameMatch) { i = j + 1; continue; }
      const tag = nameMatch[1];
      if (++nodeCount > 1000000)
        throw new Error('XML has too many elements');
      const attrs: Record<string, string> = Object.create(null);
      let m: RegExpExecArray | null;
      const rest = inside.slice(nameMatch[0].length);
      attrRe.lastIndex = 0;
      while ((m = attrRe.exec(rest)) !== null)
        attrs[m[1] as string] = xmlDecodeEntities(m[2] != null ? m[2] : m[3]);
      const node: XmlNode = { tag: tag, local: tag.split(':').pop() as string, attrs: attrs, children: [] };
      (stack[stack.length - 1] as XmlNode).children!.push(node);
      if (!selfClose) {
        if (stack.length > 512)
          throw new Error('XML is nested too deeply');
        stack.push(node);
        openCounts.set(tag, (openCounts.get(tag) || 0) + 1);
      }
      i = j + 1;
    }
  }
  const el = (root.children as XmlNode[]).find(c => c.tag);
  if (!el) throw new Error('Empty XML document');
  return el;
}
function xmlAttrOf(node: XmlNode | null | undefined, local: string): string | null {
  if (!node || !node.attrs) return null;
  for (const k of Object.keys(node.attrs))
    if (k === local || k.split(':').pop() === local) return node.attrs[k] as string;
  return null;
}
function xmlChildEls(node: XmlNode | null | undefined, local?: string): XmlNode[] {
  return ((node ? node.children : []) as XmlNode[])
    .filter(c => c.tag && (local == null || c.local === local));
}
function xmlFindAll(node: XmlNode | null | undefined, local: string, out?: XmlNode[]): XmlNode[] {
  out = out || [];
  if (!node || !node.tag) return out;
  if (node.local === local) out.push(node);
  for (const c of node.children as XmlNode[]) if (c.tag) xmlFindAll(c, local, out);
  return out;
}
function xmlTextOf(node: XmlNode | null | undefined) {
  let t = '';
  for (const c of ((node ? node.children : []) as XmlNode[])) {
    if (c.text != null) t += c.text;
    else if (c.local === 's') t += ' '.repeat(parseInt(xmlAttrOf(c, 'c') || '1', 10) || 1);
    else if (c.local === 'tab') t += '\t';
    else if (c.local === 'line-break') t += '\n';
    else t += xmlTextOf(c);
  }
  return t;
}

/* ============================================================
   ODP export.
   ============================================================ */
const ODF_NS = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" ' +
  'xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" ' +
  'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" ' +
  'xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" ' +
  'xmlns:presentation="urn:oasis:names:tc:opendocument:xmlns:presentation:1.0" ' +
  'xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" ' +
  'xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" ' +
  'xmlns:xlink="http://www.w3.org/1999/xlink" ' +
  'xmlns:dc="http://purl.org/dc/elements/1.1/" ' +
  'xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" ' +
  'xmlns:anim="urn:oasis:names:tc:opendocument:xmlns:animation:1.0" ' +
  'xmlns:smil="urn:oasis:names:tc:opendocument:xmlns:smil-compatible:1.0" ' +
  'xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0"';
function cm(px: number) { return (px * ODP_PAGE_W_CM / SLIDE_W).toFixed(3) + 'cm'; }
function pt(px: number) { return (px * 72 / 96).toFixed(1) + 'pt'; }  // 960px = 10in

function buildODPEntries(d?: Deck | null): ZipEntry[] {
  d = normalizeDeck(d || deck);
  const theme = themeById(d.theme);
  const pictures: { path: string; mime: string; bytes: Uint8Array }[] = [];
  const chartObjects: { path: string; contentXml: string }[] = [];
  const autoStyles: string[] = [];
  let styleSeq = 0;
  function graphicStyle(props: string) {
    const name = 'G' + (++styleSeq);
    autoStyles.push('<style:style style:name="' + name + '" style:family="graphic">' +
      '<style:graphic-properties ' + props + '/></style:style>');
    return name;
  }
  function textStyles(el: SlideElement) {
    const pName = 'P' + (++styleSeq), tName = 'T' + styleSeq;
    const align = el.align === 'justify' ? 'justify' : el.align;
    autoStyles.push('<style:style style:name="' + pName + '" style:family="paragraph">' +
      '<style:paragraph-properties fo:text-align="' + align + '"/>' +
      '<style:text-properties fo:font-size="' + pt(el.fontSize as number) + '" fo:color="' + el.color + '"' +
      (el.bold ? ' fo:font-weight="bold"' : '') +
      (el.italic ? ' fo:font-style="italic"' : '') + '/></style:style>');
    autoStyles.push('<style:style style:name="' + tName + '" style:family="text">' +
      '<style:text-properties fo:font-size="' + pt(el.fontSize as number) + '" fo:color="' + el.color + '"' +
      (el.bold ? ' fo:font-weight="bold"' : '') +
      (el.italic ? ' fo:font-style="italic"' : '') + '/></style:style>');
    return { p: pName, t: tName };
  }
  // Backgrounds are a full-page rect (gradient via draw:gradient),
  // so per-slide overrides and theme gradients survive in any reader.
  const gradientStyles: Record<string, string> = {};
  function backgroundRect(slide: Slide) {
    if (slide.background) {
      const g = graphicStyle('draw:fill="solid" draw:fill-color="' + slide.background +
        '" draw:stroke="none"');
      return '<draw:rect draw:style-name="' + g + '" svg:x="0cm" svg:y="0cm" svg:width="' +
        ODP_PAGE_W_CM + 'cm" svg:height="' + ODP_PAGE_H_CM + 'cm"/>';
    }
    if (theme.bg2) {
      if (!gradientStyles[theme.id]) {
        const gName = 'Grad' + theme.id;
        autoStyles.push('<draw:gradient draw:name="' + gName + '" draw:style="linear" ' +
          'draw:start-color="' + theme.bg + '" draw:end-color="' + theme.bg2 +
          '" draw:angle="' + Math.round(theme.angle * 10) + '" draw:border="0%"/>');
        gradientStyles[theme.id] =
          graphicStyle('draw:fill="gradient" draw:fill-gradient-name="' + gName + '" draw:stroke="none"');
      }
      return '<draw:rect draw:style-name="' + gradientStyles[theme.id] +
        '" svg:x="0cm" svg:y="0cm" svg:width="' + ODP_PAGE_W_CM + 'cm" svg:height="' +
        ODP_PAGE_H_CM + 'cm"/>';
    }
    const g = graphicStyle('draw:fill="solid" draw:fill-color="' + theme.bg + '" draw:stroke="none"');
    return '<draw:rect draw:style-name="' + g + '" svg:x="0cm" svg:y="0cm" svg:width="' +
      ODP_PAGE_W_CM + 'cm" svg:height="' + ODP_PAGE_H_CM + 'cm"/>';
  }
  function paragraphs(text: unknown, styles: { p: string; t: string }) {
    return String(text).split('\n').map(line =>
      '<text:p text:style-name="' + styles.p + '">' +
      (line ? '<text:span text:style-name="' + styles.t + '">' + xmlEscape(line) + '</text:span>' : '') +
      '</text:p>').join('');
  }
  function tableXML(el: SlideElement, geom: string, idAttr: string) {
    const rows = el.rows as string[][];
    const cols = (rows[0] as string[]).length;
    const colW = el.w / cols, rowH = el.h / rows.length;
    const colStyle = 'TC' + (++styleSeq);
    autoStyles.push('<style:style style:name="' + colStyle + '" style:family="table-column">' +
      '<style:table-column-properties style:column-width="' + cm(colW) + '"/></style:style>');
    const rowStyle = 'TR' + (++styleSeq);
    autoStyles.push('<style:style style:name="' + rowStyle + '" style:family="table-row">' +
      '<style:table-row-properties style:row-height="' + cm(rowH) + '"/></style:style>');
    const cellStyle = (fill: string | undefined, bold: boolean, color: string | undefined) => {
      const name = 'TD' + (++styleSeq);
      autoStyles.push('<style:style style:name="' + name + '" style:family="table-cell">' +
        '<style:table-cell-properties fo:background-color="' + fill +
        '" fo:border="0.03cm solid #8e7cc3" fo:padding="0.12cm"/>' +
        '<style:text-properties fo:font-size="' + pt(el.fontSize as number) + '" fo:color="' + color + '"' +
        (bold ? ' fo:font-weight="bold"' : '') + '/></style:style>');
      return name;
    };
    const headStyle = cellStyle(el.headerFill, true, '#ffffff');
    const bodyStyle = cellStyle(el.fill, false, el.color);
    const paraStyle = 'TP' + (++styleSeq);
    autoStyles.push('<style:style style:name="' + paraStyle + '" style:family="paragraph">' +
      '<style:text-properties fo:font-size="' + pt(el.fontSize as number) + '"/></style:style>');
    let xml = '<draw:frame' + idAttr + ' ' + geom + '><table:table>' +
      ('<table:table-column table:style-name="' + colStyle + '"/>').repeat(cols);
    rows.forEach((row, r) => {
      xml += '<table:table-row table:style-name="' + rowStyle + '">';
      for (const cell of row) {
        const st = (el.header && r === 0) ? headStyle : bodyStyle;
        xml += '<table:table-cell table:style-name="' + st + '">' +
          String(cell).split('\n').map(line =>
            '<text:p text:style-name="' + paraStyle + '">' + xmlEscape(line) + '</text:p>').join('') +
          '</table:table-cell>';
      }
      xml += '</table:table-row>';
    });
    return xml + '</table:table></draw:frame>';
  }
  /* Entrance animations in the form LibreOffice Impress writes:
     timing-root > main-sequence > click/withPrevious pars, each
     setting visibility then animating opacity/transform. */
  function animationsXML(slide: Slide) {
    const groups = animationGroups(slide);
    if (!groups.length) return '';
    const preset: Record<string, string> = { appear:'ooo-entrance-appear', fade:'ooo-entrance-fade-in',
      'fly-in':'ooo-entrance-fly-in', zoom:'ooo-entrance-expand' };
    let seq = '';
    for (const group of groups) {
      for (const el of group.elements) {
        const anim = el.anim as Anim;
        const dur = (anim.duration / 1000).toFixed(3) + 's';
        const nodeType = anim.trigger === 'click' ? 'click'
          : anim.trigger === 'withPrevious' ? 'withPrevious' : 'afterPrevious';
        let inner = '<anim:set smil:targetElement="' + xmlAttr(el.id) +
          '" smil:attributeName="visibility" smil:to="visible" smil:begin="0s" ' +
          'smil:dur="0.001s" smil:fill="hold"/>';
        if (anim.effect === 'fade' || anim.effect === 'fly-in' || anim.effect === 'zoom')
          inner += '<anim:animate smil:targetElement="' + xmlAttr(el.id) +
            '" smil:attributeName="opacity" smil:from="0" smil:to="1" smil:begin="0s" ' +
            'smil:dur="' + dur + '" smil:fill="hold"/>';
        if (anim.effect === 'fly-in')
          inner += '<anim:animateTransform smil:targetElement="' + xmlAttr(el.id) +
            '" smil:attributeName="transform" smil:type="translate" smil:from="0 0.2" ' +
            'smil:to="0 0" smil:begin="0s" smil:dur="' + dur + '" smil:fill="hold"/>';
        if (anim.effect === 'zoom')
          inner += '<anim:animateTransform smil:targetElement="' + xmlAttr(el.id) +
            '" smil:attributeName="transform" smil:type="scale" smil:from="0.6" ' +
            'smil:to="1" smil:begin="0s" smil:dur="' + dur + '" smil:fill="hold"/>';
        seq += '<anim:par smil:begin="' + (anim.trigger === 'click' ? 'indefinite' : '0s') + '">' +
          '<anim:par smil:begin="0s">' +
          '<anim:par presentation:node-type="' + nodeType + '" presentation:preset-id="' +
          preset[anim.effect] + '" presentation:preset-class="entrance" smil:begin="0s">' +
          inner + '</anim:par></anim:par></anim:par>';
      }
    }
    return '<anim:par presentation:node-type="timing-root"><anim:seq ' +
      'presentation:node-type="main-sequence" smil:concurrent="true">' +
      seq + '</anim:seq></anim:par>';
  }
  /* Embedded chart object (Object N/content.xml), the form
     LibreOffice Impress writes: chart:chart over a cached
     local-table (header row = series names, first column =
     categories), series/categories pointing into that table.
     chart:bar is a column chart with chart:vertical="false"
     (verified in LibreOffice: "true" renders horizontal bars);
     pie is chart:circle. */
  function chartObjectXml(el: SlideElement) {
    const classMap: Record<string, string> = { bar:'chart:bar', line:'chart:line', pie:'chart:circle' };
    const chartClass = classMap[el.chartType as string] || 'chart:bar';
    const categories = el.categories as string[];
    const series = el.series as ChartSeries[];
    const n = categories.length;
    const addr = (col: number, r1: number, r2: number) => "'local-table'.$" +
      String.fromCharCode(65 + col) + '$' + r1 +
      ":'local-table'.$" + String.fromCharCode(65 + col) + '$' + r2;
    const plotAddr = "'local-table'.$A$1:'local-table'.$" +
      String.fromCharCode(65 + series.length) + '$' + (n + 1);
    let styles = '<style:style style:name="ch1" style:family="chart">' +
      '<style:chart-properties chart:include-hidden-cells="true"/></style:style>' +
      '<style:style style:name="ch2" style:family="chart">' +
      (el.chartType === 'bar'
        ? '<style:chart-properties chart:vertical="false"/>' : '') +
      '</style:style>' +
      '<style:style style:name="chAxis" style:family="chart">' +
      '<style:chart-properties chart:display-label="true"/></style:style>';
    series.forEach((s, i) => {
      styles += '<style:style style:name="chS' + i + '" style:family="chart">' +
        '<style:graphic-properties draw:fill="solid" draw:fill-color="' + s.color +
        '" draw:stroke="solid" svg:stroke-color="' + s.color +
        '" svg:stroke-width="0.05cm"/></style:style>';
    });
    if (el.chartType === 'pie')
      categories.forEach((_cat, i) => {
        const c = CHART_COLORS[i % CHART_COLORS.length];
        styles += '<style:style style:name="chP' + i + '" style:family="chart">' +
          '<style:graphic-properties draw:fill="solid" draw:fill-color="' + c +
          '" draw:stroke="solid" svg:stroke-color="#ffffff" ' +
          'svg:stroke-width="0.03cm"/></style:style>';
      });
    const headerRow = '<table:table-row><table:table-cell ' +
      'office:value-type="string"><text:p>Categories</text:p></table:table-cell>' +
      series.map(s => '<table:table-cell office:value-type="string"><text:p>' +
        xmlEscape(s.name) + '</text:p></table:table-cell>').join('') +
      '</table:table-row>';
    let localRows = '';
    categories.forEach((cat, i) => {
      localRows += '<table:table-row><table:table-cell ' +
        'office:value-type="string"><text:p>' + xmlEscape(cat) +
        '</text:p></table:table-cell>' +
        series.map(s => '<table:table-cell office:value-type="float" ' +
          'office:value="' + String(s.values[i]) + '"><text:p>' +
          formatChartNumber(s.values[i]) + '</text:p></table:table-cell>').join('') +
        '</table:table-row>';
    });
    const seriesXml = series.map((_s, i) =>
      '<chart:series chart:style-name="chS' + i + '" chart:class="' + chartClass +
      '" chart:values-cell-range-address="' + xmlAttr(addr(i + 1, 2, n + 1)) +
      '" chart:label-cell-address="' +
      xmlAttr("'local-table'.$" + String.fromCharCode(66 + i) + '$1') + '">' +
      (el.chartType === 'pie' && i === 0
        ? categories.map((_cat, ci) =>
            '<chart:data-point chart:style-name="chP' + ci + '"/>').join('')
        : '<chart:data-point chart:repeated="' + n + '"/>') +
      '</chart:series>').join('');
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
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<office:document-content ' + ns + ' office:version="1.2">' +
      '<office:automatic-styles>' + styles + '</office:automatic-styles>' +
      '<office:body><office:chart>' +
      '<chart:chart chart:class="' + chartClass + '" chart:style-name="ch1" ' +
      'svg:width="' + cm(el.w) + '" svg:height="' + cm(el.h) + '">' +
      (el.title ? '<chart:title><text:p>' + xmlEscape(el.title) +
        '</text:p></chart:title>' : '') +
      (el.chartType === 'pie' || series.length > 1
        ? '<chart:legend chart:legend-position="end"/>' : '') +
      '<chart:plot-area chart:style-name="ch2" table:cell-range-address="' +
      xmlAttr(plotAddr) +
      '" chart:data-source-has-labels="both" ' +
      'chart:series-source="columns">' +
      '<chart:axis chart:dimension="x" chart:name="primary-x" ' +
      'chart:style-name="chAxis">' +
      '<chart:categories table:cell-range-address="' +
      xmlAttr(addr(0, 2, n + 1)) + '"/></chart:axis>' +
      '<chart:axis chart:dimension="y" chart:name="primary-y" ' +
      'chart:style-name="chAxis"/>' +
      seriesXml + '</chart:plot-area>' +
      // Header column/rows marked as LibreOffice writes them, so
      // it reads column A as categories, not as a data series.
      '<table:table table:name="local-table">' +
      '<table:table-header-columns><table:table-column/>' +
      '</table:table-header-columns>' +
      '<table:table-columns><table:table-column ' +
      'table:number-columns-repeated="' + series.length + '"/>' +
      '</table:table-columns>' +
      '<table:table-header-rows>' + headerRow + '</table:table-header-rows>' +
      '<table:table-rows>' + localRows + '</table:table-rows>' +
      '</table:table>' +
      '</chart:chart></office:chart></office:body></office:document-content>';
  }
  function elementXML(el: SlideElement) {
    const geom = 'svg:x="' + cm(el.x) + '" svg:y="' + cm(el.y) +
      '" svg:width="' + cm(el.w) + '" svg:height="' + cm(el.h) + '"';
    const idAttr = ' draw:id="' + xmlAttr(el.id) + '"';
    if (el.type === 'table') return tableXML(el, geom, idAttr);
    if (el.type === 'text') {
      const g = graphicStyle('draw:fill="none" draw:stroke="none" fo:padding="0.15cm"');
      const st = textStyles(el);
      const cls = el.role === 'title' ? 'title' : 'outline';
      return '<draw:frame' + idAttr + ' draw:style-name="' + g + '" presentation:class="' + cls + '" ' + geom +
        '><draw:text-box>' + paragraphs(el.text, st) + '</draw:text-box></draw:frame>';
    }
    if (el.type === 'image') {
      const m = (el.src as string).match(/^data:([^;]+);base64,([\s\S]*)$/);
      const mime = m ? m[1] as string : 'image/png';
      const ext = IMAGE_MIME_EXT[mime] || 'png';
      const path = 'Pictures/image' + (pictures.length + 1) + '.' + ext;
      pictures.push({ path: path, mime: mime, bytes: base64ToBytes(m ? m[2] : '') });
      const g = graphicStyle('draw:fill="none" draw:stroke="none"');
      return '<draw:frame' + idAttr + ' draw:style-name="' + g + '" ' + geom +
        '><draw:image xlink:href="' + path + '" xlink:type="simple" xlink:show="embed" ' +
        'xlink:actuate="onLoad"/></draw:frame>';
    }
    if (el.type === 'chart') {
      const path = 'Object ' + (chartObjects.length + 1);
      chartObjects.push({ path: path, contentXml: chartObjectXml(el) });
      const g = graphicStyle('draw:fill="none" draw:stroke="none"');
      return '<draw:frame' + idAttr + ' draw:style-name="' + g + '" ' + geom +
        '><draw:object xlink:href="./' + path + '" xlink:type="simple" ' +
        'xlink:show="embed" xlink:actuate="onLoad"/></draw:frame>';
    }
    // shapes
    if (el.shape === 'line' || el.shape === 'arrow') {
      const marker = el.shape === 'arrow'
        ? ' draw:marker-end-name="Arrow" draw:marker-end-width="0.45cm"' : '';
      const g = graphicStyle('draw:fill="none" draw:stroke="solid" svg:stroke-color="' +
        el.stroke + '" svg:stroke-width="' + cm(el.strokeWidth as number) + '"' + marker);
      const x1 = el.flipX ? el.x + el.w : el.x, x2 = el.flipX ? el.x : el.x + el.w;
      const y1 = el.flipY ? el.y + el.h : el.y, y2 = el.flipY ? el.y : el.y + el.h;
      let xml = '<draw:line' + idAttr + ' draw:style-name="' + g + '" svg:x1="' + cm(x1) + '" svg:y1="' + cm(y1) +
        '" svg:x2="' + cm(x2) + '" svg:y2="' + cm(y2) + '"/>';
      if (el.shape === 'arrow') {
        // LibreOffice 24.2 drops draw:marker-end-name on import, so
        // also draw the head as an explicit filled triangle. It is
        // tagged so our importer folds it back into the arrow.
        const dx = x2 - x1, dy = y2 - y1;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len, uy = dy / len;
        const headLen = 30, headHalf = 13;
        const bx = x2 - ux * headLen, by = y2 - uy * headLen;
        const pts = [[x2, y2],
                     [bx - uy * headHalf, by + ux * headHalf],
                     [bx + uy * headHalf, by - ux * headHalf]];
        const minX = Math.min(...pts.map(p => p[0])), minY = Math.min(...pts.map(p => p[1]));
        const w = Math.max(1, Math.max(...pts.map(p => p[0])) - minX);
        const h = Math.max(1, Math.max(...pts.map(p => p[1])) - minY);
        const points = pts.map(p => Math.round((p[0] - minX) / w * 1000) + ',' +
                                     Math.round((p[1] - minY) / h * 1000)).join(' ');
        const hg = graphicStyle('draw:fill="solid" draw:fill-color="' + el.stroke +
          '" draw:stroke="solid" svg:stroke-color="' + el.stroke + '" svg:stroke-width="0.02cm"');
        xml += '<draw:polygon draw:name="slides-arrowhead" draw:style-name="' + hg +
          '" svg:x="' + cm(minX) + '" svg:y="' + cm(minY) + '" svg:width="' + cm(w) +
          '" svg:height="' + cm(h) + '" svg:viewBox="0 0 1000 1000" draw:points="' + points + '"/>';
      }
      return xml;
    }
    const g = graphicStyle('draw:fill="solid" draw:fill-color="' + el.fill +
      '" draw:stroke="solid" svg:stroke-color="' + el.stroke +
      '" svg:stroke-width="' + cm(el.strokeWidth as number) + '"');
    const tag = el.shape === 'ellipse' ? 'draw:ellipse' : 'draw:rect';
    return '<' + tag + idAttr + ' draw:style-name="' + g + '" ' + geom + '/>';
  }

  const pages = d.slides.map((slide, i) => {
    let pageStyle = '';
    if (slide.transition) {
      const styleName = 'dpTrans' + i;
      const smil = ({ fade: ['fade', 'crossfade'],
        dissolve: ['fade', 'crossfade'],
        push: ['slideWipe', 'fromLeft'],
        wipe: ['barWipe', 'leftToRight'] } as Record<string, string[]>)[slide.transition.effect] as string[];
      const oldStyle = ({ fade: 'fade-from-center',
        dissolve: 'dissolve', push: 'move-from-right',
        wipe: 'uncover-to-right' } as Record<string, string>)[slide.transition.effect];
      autoStyles.push('<style:style style:name="' + styleName +
        '" style:family="drawing-page"><style:drawing-page-properties ' +
        'presentation:transition-type="manual" ' +
        'presentation:transition-style="' + oldStyle + '" ' +
        'presentation:transition-speed="medium" ' +
        'smil:type="' + smil[0] + '" smil:subtype="' + smil[1] + '"/>' +
        '</style:style>');
      pageStyle = ' draw:style-name="' + styleName + '"';
    }
    let xml = '<draw:page draw:name="' + xmlAttr(slideTitle(slide).slice(0, 80) || ('Slide ' + (i + 1))) +
      '" draw:master-page-name="Default"' + pageStyle + '>';
    xml += backgroundRect(slide);
    xml += slide.elements.map(elementXML).join('');
    xml += animationsXML(slide);
    if (slide.notes.trim()) {
      const g = graphicStyle('draw:fill="none" draw:stroke="none"');
      const st = textStyles({ fontSize: 18, color:'#000000', bold:false, italic:false, align:'left' } as SlideElement);
      xml += '<presentation:notes><draw:frame draw:style-name="' + g +
        '" presentation:class="notes" svg:x="1cm" svg:y="10cm" svg:width="23cm" svg:height="8cm">' +
        '<draw:text-box>' + paragraphs(slide.notes, st) + '</draw:text-box></draw:frame>' +
        '</presentation:notes>';
    }
    return xml + '</draw:page>';
  }).join('');

  // Marker definition in the form LibreOffice itself writes, so the
  // arrowhead survives an Impress round-trip.
  const markerDef = '<draw:marker draw:name="Arrow" svg:viewBox="0 0 20 30" ' +
    'svg:d="M10 0l-10 30h20z"/>';
  const contentXml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<office:document-content ' + ODF_NS + ' office:version="1.2">' +
    '<office:automatic-styles>' + autoStyles.join('') + '</office:automatic-styles>' +
    '<office:body><office:presentation>' + pages + '</office:presentation></office:body>' +
    '</office:document-content>';

  const stylesXml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<office:document-styles ' + ODF_NS + ' office:version="1.2">' +
    '<office:styles>' + markerDef +
    '<style:default-style style:family="graphic"><style:graphic-properties ' +
    'draw:fill="none" draw:stroke="none"/></style:default-style>' +
    '</office:styles>' +
    '<office:automatic-styles>' +
    '<style:page-layout style:name="PL1"><style:page-layout-properties fo:page-width="' +
    ODP_PAGE_W_CM + 'cm" fo:page-height="' + ODP_PAGE_H_CM + 'cm" fo:margin-top="0cm" ' +
    'fo:margin-bottom="0cm" fo:margin-left="0cm" fo:margin-right="0cm" ' +
    'style:print-orientation="landscape"/></style:page-layout>' +
    '<style:style style:name="Mdp1" style:family="drawing-page">' +
    '<style:drawing-page-properties draw:fill="solid" draw:fill-color="' + theme.bg + '"/>' +
    '</style:style></office:automatic-styles>' +
    '<office:master-styles><style:master-page style:name="Default" ' +
    'style:page-layout-name="PL1" draw:style-name="Mdp1"/></office:master-styles>' +
    '</office:document-styles>';

  const metaXml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<office:document-meta ' + ODF_NS + ' office:version="1.2"><office:meta>' +
    '<dc:title>' + xmlEscape(d.title) + '</dc:title>' +
    '<meta:generator>slides.html (single-file)</meta:generator>' +
    '</office:meta></office:document-meta>';

  let manifest = '<manifest:file-entry manifest:full-path="/" manifest:media-type="' + ODP_MIMETYPE + '"/>' +
    '<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>' +
    '<manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>' +
    '<manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>';
  for (const p of pictures)
    manifest += '<manifest:file-entry manifest:full-path="' + p.path +
      '" manifest:media-type="' + p.mime + '"/>';
  for (const obj of chartObjects)
    manifest += '<manifest:file-entry manifest:full-path="' + obj.path +
      '/" manifest:media-type="application/vnd.oasis.opendocument.chart"/>' +
      '<manifest:file-entry manifest:full-path="' + obj.path +
      '/content.xml" manifest:media-type="text/xml"/>' +
      '<manifest:file-entry manifest:full-path="' + obj.path +
      '/styles.xml" manifest:media-type="text/xml"/>' +
      '<manifest:file-entry manifest:full-path="' + obj.path +
      '/meta.xml" manifest:media-type="text/xml"/>';
  const manifestXml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" ' +
    'manifest:version="1.2">' + manifest + '</manifest:manifest>';

  const entries: ZipEntry[] = [
    { name:'mimetype', data: ODP_MIMETYPE },
    { name:'content.xml', data: contentXml },
    { name:'styles.xml', data: stylesXml },
    { name:'meta.xml', data: metaXml },
    { name:'META-INF/manifest.xml', data: manifestXml }
  ];
  for (const p of pictures) entries.push({ name: p.path, data: p.bytes });
  for (const obj of chartObjects) {
    entries.push({ name: obj.path + '/content.xml', data: obj.contentXml });
    entries.push({ name: obj.path + '/styles.xml', data: stylesXml });
    entries.push({ name: obj.path + '/meta.xml', data: metaXml });
  }
  return entries;
}
function buildODPStored(d?: Deck | null) { return zipStore(buildODPEntries(d)); }
async function buildODP(d?: Deck | null) { return zipDeflate(buildODPEntries(d)); }

/* ============================================================
   ODP import. Recovers slides/text/shapes/images/notes;
   anything else is counted in `skipped` and reported.
   ============================================================ */
function odfLengthToCm(s: unknown): number | null {
  if (!s) return null;
  const m = String(s).trim().match(/^([+-]?[\d.]+)\s*(cm|mm|in|pt|pc|px)?$/);
  if (!m) return null;
  const v = parseFloat(m[1] as string), u = m[2] || 'cm';
  if (u === 'cm') return v;
  if (u === 'mm') return v / 10;
  if (u === 'in') return v * 2.54;
  if (u === 'pt') return v * 2.54 / 72;
  if (u === 'pc') return v * 2.54 / 6;
  return v * 2.54 / 96; // px
}
function collectStyles(rootNode: XmlNode, map: Map<string, OdfStyle>): Map<string, OdfStyle> {
  for (const st of xmlFindAll(rootNode, 'style')) {
    const name = xmlAttrOf(st, 'name');
    if (!name) continue;
    const rec: OdfStyle = { family: xmlAttrOf(st, 'family'), parent: xmlAttrOf(st, 'parent-style-name'),
      graphic: {}, paragraph: {}, text: {}, drawingPage: {}, chart: {} };
    for (const child of xmlChildEls(st)) {
      const bucket = child.local === 'graphic-properties' ? rec.graphic
        : child.local === 'paragraph-properties' ? rec.paragraph
        : child.local === 'text-properties' ? rec.text
        : child.local === 'drawing-page-properties' ? rec.drawingPage
        : child.local === 'chart-properties' ? rec.chart : null;
      if (!bucket) continue;
      for (const k of Object.keys(child.attrs as Record<string, string>))
        bucket[k.split(':').pop() as string] = (child.attrs as Record<string, string>)[k] as string;
    }
    map.set(name, rec);
  }
  return map;
}
function resolveStyle(map: Map<string, OdfStyle>, name: string | null | undefined, seen?: Set<string>): MergedStyle {
  const merged: MergedStyle = { graphic:{}, paragraph:{}, text:{}, drawingPage:{}, chart:{} };
  seen = seen || new Set<string>();
  const chain: OdfStyle[] = [];
  let cur: string | null | undefined = name;
  while (cur && map.has(cur) && !seen.has(cur)) {
    seen.add(cur);
    chain.unshift(map.get(cur) as OdfStyle);
    cur = (map.get(cur) as OdfStyle).parent;
  }
  for (const rec of chain)
    for (const b of Object.keys(merged) as (keyof MergedStyle)[])
      Object.assign(merged[b], rec[b]);
  return merged;
}
function odfColor(c: unknown, fallback: string): string;
function odfColor(c: unknown, fallback: null): string | null;
function odfColor(c: unknown, fallback: string | null): string | null {
  if (!c) return fallback;
  const s = String(c).trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  const m = s.match(/^#([0-9a-fA-F]{3})$/);
  if (m) return ('#' + (m[1] as string).split('').map(ch => ch + ch).join('')).toLowerCase();
  return fallback;
}
function fontSizeToPx(s: unknown, fallback: number) {
  if (!s) return fallback;
  const m = String(s).match(/^([\d.]+)\s*(pt|px|cm|mm|in)?$/);
  if (!m) return fallback;
  const v = parseFloat(m[1] as string), u = m[2] || 'pt';
  const px = u === 'pt' ? v * 96 / 72 : u === 'px' ? v
    : u === 'cm' ? v * 96 / 2.54 : u === 'mm' ? v * 96 / 25.4 : v * 96;
  return clampNum(px, 8, 200, fallback);
}

/* Parse an embedded chart object (Object N/content.xml, already
   run through parseXML) back into chart-element fields. Data
   comes from the cached local-table (header row = series names,
   first column = categories), which Impress always writes;
   series colours come from the series styles. Returns null for
   non-chart objects or charts with no readable local table. */
function parseChartObjectXml(rootNode: XmlNode | null | undefined): ChartObjectData | null {
  if (!rootNode) return null;
  const chartEl = xmlFindAll(rootNode, 'chart')
    .find(n => xmlAttrOf(n, 'class'));
  if (!chartEl) return null;
  const chartClass = xmlAttrOf(chartEl, 'class') || '';
  const classMap: Record<string, string> = { 'chart:bar':'bar', 'chart:column':'bar',
    'chart:line':'line', 'chart:circle':'pie' };
  const approxMap: Record<string, string> = { 'chart:area':'line', 'chart:scatter':'line',
    'chart:ring':'pie' };
  const chartType = classMap[chartClass] || approxMap[chartClass];
  if (!chartType) return null;
  let title = '';
  const titleEl = xmlChildEls(chartEl, 'title')[0];
  if (titleEl)
    title = xmlChildEls(titleEl, 'p').map(p => xmlTextOf(p)).join(' ').trim();
  const tables = xmlFindAll(chartEl, 'table');
  const localTable = tables.find(t => xmlAttrOf(t, 'name') === 'local-table') ||
    tables[0];
  if (!localTable) return null;
  const cellText = (td: XmlNode) => xmlChildEls(td, 'p').map(p => xmlTextOf(p)).join('\n');
  // LibreOffice nests rows in table-header-rows / table-rows.
  const rows = xmlFindAll(localTable, 'table-row').map(tr =>
    xmlChildEls(tr, 'table-cell')
      .concat(xmlChildEls(tr, 'covered-table-cell')));
  if (rows.length < 2 || !(rows[0] as XmlNode[]).length) return null;
  const header = (rows[0] as XmlNode[]).map(cellText);
  const categories: string[] = [], columns: number[][] = [];
  rows.slice(1).forEach((cells, ri) => {
    categories.push((cells.length ? cellText(cells[0] as XmlNode).trim() : '') ||
      ('Category ' + (ri + 1)));
    for (let c = 1; c < cells.length; c++) {
      if (!columns[c - 1]) columns[c - 1] = [];
      const raw = xmlAttrOf(cells[c] as XmlNode, 'value');
      const v = raw != null ? parseFloat(raw) : parseFloat(cellText(cells[c] as XmlNode));
      (columns[c - 1] as number[])[ri] = isFinite(v) ? v : 0;
    }
  });
  if (!columns.length) return null;
  const styleMap = collectStyles(rootNode, new Map<string, OdfStyle>());
  const seriesEls = xmlFindAll(chartEl, 'series');
  const series = columns.map((values, i) => {
    let color = CHART_COLORS[i % CHART_COLORS.length] as string;
    if (seriesEls[i]) {
      const st = resolveStyle(styleMap, xmlAttrOf(seriesEls[i] as XmlNode, 'style-name'));
      color = odfColor(st.graphic['fill-color'], color);
    }
    return { name: (header[i + 1] || '').trim() || ('Series ' + (i + 1)),
             values: values, color: color };
  });
  const data = normalizeChartData(categories, series);
  // A horizontal bar chart (chart:vertical="true") becomes our
  // vertical bar chart: same data, rotated presentation.
  let horizontal = false;
  const plotArea = xmlFindAll(chartEl, 'plot-area')[0];
  if (chartType === 'bar' && plotArea) {
    const st = resolveStyle(styleMap, xmlAttrOf(plotArea, 'style-name'));
    horizontal = st.chart['vertical'] === 'true';
  }
  return { chartType: chartType, title: title,
    categories: data.categories, series: data.series,
    approximated: !classMap[chartClass] || horizontal };
}

async function parseODP(input: ArrayBuffer | Uint8Array) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const entries = readZipDirectory(bytes);
  const skipped: string[] = [];
  const skip = (what: string) => { if (!skipped.includes(what)) skipped.push(what); };
  const dec = new TextDecoder();
  if (entries.has('mimetype')) {
    const mt = dec.decode(await extractZipEntry(bytes, entries.get('mimetype')!)).trim();
    if (mt && mt !== ODP_MIMETYPE)
      throw new Error('Not an ODP presentation (mimetype ' + mt + ')');
  }
  if (!entries.has('content.xml')) throw new Error('ODP file has no content.xml');
  const content = parseXML(dec.decode(await extractZipEntry(bytes, entries.get('content.xml')!)));
  const styleMap = new Map<string, OdfStyle>();
  let stylesRoot: XmlNode | null = null;
  if (entries.has('styles.xml')) {
    try {
      stylesRoot = parseXML(dec.decode(await extractZipEntry(bytes, entries.get('styles.xml')!)));
      collectStyles(stylesRoot, styleMap);
    } catch { skip('unreadable styles.xml'); }
  }
  collectStyles(content, styleMap);   // content automatic styles win on name clash

  // Gradients defined in either file: name -> start colour (flattened).
  const gradients = new Map<string, string | null>();
  for (const rootNode of [stylesRoot, content]) {
    if (!rootNode) continue;
    for (const g of xmlFindAll(rootNode, 'gradient'))
      gradients.set(xmlAttrOf(g, 'name') as string, odfColor(xmlAttrOf(g, 'start-color'), null));
  }
  // Page layouts by name. NB the first layout in a LibreOffice file
  // is usually the A4-portrait notes layout, so scaling must go via
  // each slide's master page -> its layout, never "first layout".
  const pageLayouts = new Map<string, { w: number; h: number }>();
  for (const rootNode of [stylesRoot, content]) {
    if (!rootNode) continue;
    for (const pl of xmlFindAll(rootNode, 'page-layout')) {
      const props = xmlChildEls(pl, 'page-layout-properties')[0];
      if (!props) continue;
      const w = odfLengthToCm(xmlAttrOf(props, 'page-width'));
      const h = odfLengthToCm(xmlAttrOf(props, 'page-height'));
      if (w !== null && h !== null && w > 0 && h > 0)
        pageLayouts.set(xmlAttrOf(pl, 'name') as string, { w: w, h: h });
    }
  }
  let pageWCm = ODP_PAGE_W_CM, pageHCm = ODP_PAGE_H_CM;
  const sx = (v: number | null) => (v == null ? null : v / pageWCm * SLIDE_W);
  const sy = (v: number | null) => (v == null ? null : v / pageHCm * SLIDE_H);
  // Master pages: name -> background colour + page-layout name.
  const masterBg = new Map<string, string>(), masterLayout = new Map<string, string | null>();
  if (stylesRoot) {
    for (const mp of xmlFindAll(stylesRoot, 'master-page')) {
      const st = resolveStyle(styleMap, xmlAttrOf(mp, 'style-name'));
      const col = odfColor(st.drawingPage['fill-color'], null);
      if (col) masterBg.set(xmlAttrOf(mp, 'name') as string, col);
      masterLayout.set(xmlAttrOf(mp, 'name') as string, xmlAttrOf(mp, 'page-layout-name'));
    }
  }
  let title = 'Imported presentation';
  if (entries.has('meta.xml')) {
    try {
      const meta = parseXML(dec.decode(await extractZipEntry(bytes, entries.get('meta.xml')!)));
      const t = xmlFindAll(meta, 'title')[0];
      if (t && xmlTextOf(t).trim()) title = xmlTextOf(t).trim();
    } catch { /* title is optional */ }
  }

  const pictureCache = new Map<string, string | null>();
  async function imageSrc(href: string | null, frameNode: XmlNode | null): Promise<string | null> {
    if (href && pictureCache.has(href)) return pictureCache.get(href) as string | null;
    let src: string | null = null;
    const bin = frameNode ? xmlFindAll(frameNode, 'binary-data')[0] : null;
    if (bin) {
      const b64 = xmlTextOf(bin).replace(/\s+/g, '');
      const ext = ((href || '').split('.').pop() as string).toLowerCase();
      src = 'data:' + (EXT_IMAGE_MIME[ext] || 'image/png') + ';base64,' + b64;
    } else if (href && entries.has(href.replace(/^\.\//, ''))) {
      const path = href.replace(/^\.\//, '');
      const data = await extractZipEntry(bytes, entries.get(path)!);
      const ext = (path.split('.').pop() as string).toLowerCase();
      src = 'data:' + (EXT_IMAGE_MIME[ext] || 'image/png') + ';base64,' + bytesToBase64(data);
    }
    if (href) pictureCache.set(href, src);
    return src;
  }

  function geomOf(node: XmlNode) {
    return { x: sx(odfLengthToCm(xmlAttrOf(node, 'x'))),
             y: sy(odfLengthToCm(xmlAttrOf(node, 'y'))),
             w: sx(odfLengthToCm(xmlAttrOf(node, 'width'))),
             h: sy(odfLengthToCm(xmlAttrOf(node, 'height'))) };
  }
  function textFromBox(box: XmlNode, cls: string | null) {
    const paras = xmlChildEls(box, 'p').concat(xmlChildEls(box, 'h'));
    const lines: string[] = [];
    let style: { text: Record<string, string>; paragraph: Record<string, string> } | null = null;
    for (const p of paras.length ? paras : [box]) {
      lines.push(xmlTextOf(p));
      if (!style) {
        const pStyle = resolveStyle(styleMap, xmlAttrOf(p, 'style-name'));
        const span = xmlFindAll(p, 'span')[0];
        const sStyle = span ? resolveStyle(styleMap, xmlAttrOf(span, 'style-name'))
                            : { text:{}, paragraph:{} };
        style = { text: Object.assign({}, pStyle.text, sStyle.text),
                  paragraph: Object.assign({}, pStyle.paragraph, sStyle.paragraph) };
      }
    }
    const isTitle = cls === 'title' || cls === 'subtitle';
    const alignRaw = style ? style.paragraph['text-align'] : null;
    return { text: lines.join('\n').replace(/\n+$/, ''),
      role: isTitle ? 'title' : 'body',
      fontSize: fontSizeToPx(style && style.text['font-size'], isTitle ? 48 : 28),
      bold: !!(style && /bold|[6-9]00/.test(style.text['font-weight'] || '')),
      italic: !!(style && style.text['font-style'] === 'italic'),
      color: odfColor(style && style.text['color'], isTitle ? '#1a1a2e' : '#333333'),
      align: ['left','center','right','justify'].includes(alignRaw as string) ? alignRaw as string
        : (alignRaw === 'end' ? 'right' : isTitle ? 'center' : 'left') };
  }

  async function convertNode(node: XmlNode, slide: ImportSlide, inGroup: boolean) {
    const cls = xmlAttrOf(node, 'class');
    const g = geomOf(node);
    const style = resolveStyle(styleMap, xmlAttrOf(node, 'style-name'));
    const gp = style.graphic;
    const fill = gp['fill'] === 'gradient'
      ? (gradients.get(gp['fill-gradient-name']) || '#7d3c98')
      : odfColor(gp['fill-color'], '#7d3c98');
    if (gp['fill'] === 'gradient') skip('gradient fills (flattened to start colour)');
    const stroke = odfColor(gp['stroke-color'], fill);
    const strokeWidth = clampNum(sx(odfLengthToCm(gp['stroke-width'])), 0, 40, 3);

    switch (node.local) {
      case 'frame': {
        const img = xmlChildEls(node, 'image')[0];
        const box = xmlChildEls(node, 'text-box')[0];
        const tbl = xmlChildEls(node, 'table')[0] ||
          (box ? xmlFindAll(box, 'table')[0] : null);
        if (tbl) {
          const rows = xmlChildEls(tbl, 'table-row').map(tr =>
            xmlChildEls(tr, 'table-cell').concat(xmlChildEls(tr, 'covered-table-cell'))
              .map(td => xmlChildEls(td, 'p').map(pp => xmlTextOf(pp)).join('\n')));
          if (rows.length)
            slide.elements.push(normalizeElement({ type:'table',
              id: xmlAttrOf(node, 'id') || undefined,
              x: g.x, y: g.y, w: g.w || 700, h: g.h || 260,
              rows: rows, header: true }));
          return;
        }
        const obj = xmlChildEls(node, 'object')[0] ||
          xmlFindAll(node, 'object')[0];
        if (obj || xmlFindAll(node, 'object-ole').length) {
          // Embedded chart object: recover it as a chart element.
          // (A fallback draw:image beside it is then ignored.)
          let chartData: ChartObjectData | null = null;
          const href = obj ? xmlAttrOf(obj, 'href') : null;
          if (href) {
            let path = href.replace(/^\.\//, '');
            try { path = decodeURIComponent(path); } catch { /* keep raw */ }
            const entry = entries.get(path + '/content.xml') ||
              (path.endsWith('.xml') ? entries.get(path) : null);
            if (entry) {
              try {
                chartData = parseChartObjectXml(parseXML(
                  dec.decode(await extractZipEntry(bytes, entry))));
              } catch { chartData = null; }
            }
          }
          if (chartData) {
            if (chartData.approximated)
              skip('chart type approximated as ' + chartData.chartType);
            slide.elements.push(normalizeElement(Object.assign(
              { type:'chart', id: xmlAttrOf(node, 'id') || undefined,
                x: g.x, y: g.y, w: g.w || 600, h: g.h || 370 },
              chartData)));
          } else skip('embedded objects/charts');
          return;
        }
        if (img) {
          const src = await imageSrc(xmlAttrOf(img, 'href'), img);
          if (src && validImageSrc(src)) {
            slide.elements.push(normalizeElement({ type:'image', id: xmlAttrOf(node, 'id') || undefined, src: src,
              alt: '', x: g.x, y: g.y, w: g.w || 300, h: g.h || 200 }));
          } else skip('unreadable/linked images');
          return;
        }
        if (box) {
          const t = textFromBox(box, cls);
          if (t.text.trim() || cls === 'title')
            slide.elements.push(normalizeElement(Object.assign({ type:'text',
              id: xmlAttrOf(node, 'id') || undefined,
              x: g.x, y: g.y, w: g.w || 800, h: g.h || 100 }, t)));
          return;
        }
        skip('empty/unsupported frames');
        return;
      }
      case 'rect': case 'ellipse': case 'circle': {
        // A full-page rect is the slide background (our own export
        // writes one; other tools sometimes do too).
        if (node.local === 'rect' && !inGroup && slide.elements.length === 0 &&
            g.w != null && g.h != null && g.w > SLIDE_W * 0.95 && g.h > SLIDE_H * 0.95 &&
            (g.x || 0) < SLIDE_W * 0.05 && (g.y || 0) < SLIDE_H * 0.05) {
          slide.background = fill;
          return;
        }
        const boxText = xmlChildEls(node, 'text-box')[0] || node;
        const innerText = xmlChildEls(node, 'p').length ? textFromBox(node, cls).text : '';
        slide.elements.push(normalizeElement({ type:'shape',
          id: xmlAttrOf(node, 'id') || undefined,
          shape: node.local === 'rect' ? 'rect' : 'ellipse',
          x: g.x, y: g.y, w: g.w || 200, h: g.h || 120,
          fill: gp['fill'] === 'none' ? '#ffffff' : fill, stroke: stroke,
          strokeWidth: strokeWidth }));
        if (innerText.trim()) {
          const t = textFromBox(boxText, cls);
          slide.elements.push(normalizeElement(Object.assign({ type:'text',
            x: g.x, y: g.y, w: g.w || 200, h: g.h || 120 }, t)));
          skip('text inside shapes (kept as separate text box)');
        }
        return;
      }
      case 'polygon': case 'path': {
        if (xmlAttrOf(node, 'name') === 'slides-arrowhead') {
          // Head triangle written by our own exporter: fold it back
          // into the line just before it, turning it into an arrow.
          for (let k = slide.elements.length - 1; k >= 0; k--) {
            const prev = slide.elements[k];
            if (prev && prev.type === 'shape' && prev.shape === 'line') {
              prev.shape = 'arrow';
              break;
            }
          }
          return;
        }
        skip('polygons/paths');
        return;
      }
      case 'custom-shape': {
        if (xmlAttrOf(node, 'name') === 'slides-arrowhead') {
          for (let k = slide.elements.length - 1; k >= 0; k--) {
            const prev = slide.elements[k];
            if (prev && prev.type === 'shape' && prev.shape === 'line') {
              prev.shape = 'arrow';
              break;
            }
          }
          return;
        }
        const enhanced = xmlChildEls(node, 'enhanced-geometry')[0];
        const type = enhanced ? (xmlAttrOf(enhanced, 'type') || '') : '';
        const shape = /ellipse|circle|oval/.test(type) ? 'ellipse' : 'rect';
        if (!/rectangle|ellipse|circle|oval/.test(type))
          skip('custom shapes (approximated as ' + shape + ')');
        slide.elements.push(normalizeElement({ type:'shape', shape: shape,
          x: g.x, y: g.y, w: g.w || 200, h: g.h || 120,
          fill: gp['fill'] === 'none' ? '#ffffff' : fill, stroke: stroke,
          strokeWidth: strokeWidth }));
        if (xmlChildEls(node, 'p').length && xmlTextOf(node).trim()) {
          const t = textFromBox(node, cls);
          slide.elements.push(normalizeElement(Object.assign({ type:'text',
            x: g.x, y: g.y, w: g.w || 200, h: g.h || 120 }, t)));
        }
        return;
      }
      case 'line': case 'connector': {
        const x1 = sx(odfLengthToCm(xmlAttrOf(node, 'x1'))), y1 = sy(odfLengthToCm(xmlAttrOf(node, 'y1')));
        const x2 = sx(odfLengthToCm(xmlAttrOf(node, 'x2'))), y2 = sy(odfLengthToCm(xmlAttrOf(node, 'y2')));
        const isArrow = !!(gp['marker-end-name'] || gp['marker-start-name'] ||
          gp['marker-end'] || gp['marker-start']);
        slide.elements.push(normalizeElement({ type:'shape',
          id: xmlAttrOf(node, 'id') || undefined,
          shape: isArrow ? 'arrow' : 'line',
          x: Math.min(x1 || 0, x2 || 0), y: Math.min(y1 || 0, y2 || 0),
          w: Math.max(4, Math.abs((x2 || 0) - (x1 || 0))),
          h: Math.max(4, Math.abs((y2 || 0) - (y1 || 0))),
          fill: stroke, stroke: stroke, strokeWidth: Math.max(1, strokeWidth),
          flipX: (x2 || 0) < (x1 || 0), flipY: (y2 || 0) < (y1 || 0) }));
        return;
      }
      case 'g': {
        skip('grouped shapes (flattened, group transform ignored)');
        for (const child of xmlChildEls(node)) await convertNode(child, slide, true);
        return;
      }
      case 'notes': case 'page-thumbnail': case 'form': case 'controls':
        return; // notes handled by caller; the rest is chrome
      default:
        skip('unsupported element <' + node.tag + '>');
    }
  }

  const presentation = xmlFindAll(content, 'presentation')[0] || content;
  const pages = xmlChildEls(presentation, 'page');
  if (!pages.length) throw new Error('ODP file contains no slides (draw:page)');
  const slides: ImportSlide[] = [];
  for (const page of pages) {
    const layout = pageLayouts.get(masterLayout.get(xmlAttrOf(page, 'master-page-name') as string) as string);
    pageWCm = layout ? layout.w : ODP_PAGE_W_CM;
    pageHCm = layout ? layout.h : ODP_PAGE_H_CM;
    const pageStyle = resolveStyle(styleMap,
      xmlAttrOf(page, 'style-name'));
    const dp = pageStyle.drawingPage;
    const smilMap: Record<string, string> = { 'fade': 'fade', 'slideWipe': 'push',
      'barWipe': 'wipe' };
    const styleMap2: Record<string, string> = { 'dissolve': 'dissolve' };
    let transEffect: string | null = null;
    if (dp['type'] && smilMap[dp['type'] as string])
      transEffect = dp['transition-style'] === 'dissolve'
        ? 'dissolve' : smilMap[dp['type'] as string] as string;
    else if (dp['transition-style']) {
      const st = dp['transition-style'];
      transEffect = styleMap2[st] ||
        (st.startsWith('fade') ? 'fade'
          : st.startsWith('move') ? 'push'
          : st.startsWith('uncover') ? 'wipe' : null);
      if (!transEffect && st !== 'none')
        skip('unsupported slide transition "' + st + '"');
    }
    const transition = transEffect
      ? { effect: transEffect, duration: 500 } : null;
    const slide: ImportSlide = { id: uid('slide'), name: xmlAttrOf(page, 'name') || '',
      background: masterBg.get(xmlAttrOf(page, 'master-page-name') as string) || null,
      notes: '', transition: transition, elements: [] };
    for (const child of xmlChildEls(page)) {
      if (child.local === 'notes') {
        const boxes = xmlFindAll(child, 'text-box');
        const texts = boxes.map(b => xmlChildEls(b, 'p').map(p => xmlTextOf(p)).join('\n'))
          .filter(t => t.trim());
        slide.notes = texts.join('\n');
      } else if (child.local === 'par' || child.local === 'seq') {
        // animation timing tree, handled below
      } else {
        await convertNode(child, slide, false);
      }
    }
    slide.elements = slide.elements.filter((el): el is SlideElement => !!el);
    // Entrance animations: preset pars in document order.
    let animOrder = 0;
    for (const par of xmlFindAll(page, 'par')) {
      const preset = xmlAttrOf(par, 'preset-id') || '';
      if (!preset) continue;
      const target = xmlFindAll(par, 'set').concat(xmlFindAll(par, 'animate'),
        xmlFindAll(par, 'animateTransform'))
        .map(n => xmlAttrOf(n, 'targetElement'))
        .filter((x): x is string => !!x)[0];
      const el = slide.elements.find(e => e && e.id === target);
      if (!el) { skip('animations on unsupported elements'); continue; }
      const effect = /fade/.test(preset) ? 'fade'
        : /fly/.test(preset) ? 'fly-in'
        : /zoom|expand|grow/.test(preset) ? 'zoom' : 'appear';
      const nodeType = xmlAttrOf(par, 'node-type') || '';
      el.anim = { effect,
        trigger: nodeType === 'withPrevious' ? 'withPrevious'
          : nodeType === 'afterPrevious' ? 'afterPrevious' : 'click',
        order: animOrder++, duration: 600 };
    }
    slides.push(slide);
  }
  const imported = normalizeDeck({ format:'jslides', version:1, title: title,
    theme: 'light', slides: slides });
  return { deck: imported, skipped: skipped };
}

/* ============================================================
   PPTX (OOXML PresentationML) export/import. Native format
   stays .odp; .pptx is Export/Import only, like .docx/.xlsx
   in the other LenaOffice apps. Hand-rolled zip+XML on the
   same helpers as ODP: text (title/body placeholders, bullets),
   shapes (rect/ellipse/line/arrow, fill+line, flips), images
   (data-URI media parts), tables (a:tbl) and charts as native
   DrawingML chart parts (c:chartSpace with cached categories/
   values, so no embedded workbook is needed to render).
   Backgrounds (solid/gradient), speaker notes, fade/push/
   wipe/dissolve transitions and entrance animations (preset
   timing: appear/fly-in/fade/zoom, click/with/after triggers)
   are carried too. Import is bounded (PPTX_LIMITS), rejects
   non-presentation packages, never fetches external
   relationships, and validates every relationship target
   stays inside the package.
   Geometry: 960x540 logical units = 10in x 5.625in, so
   1 unit = 9525 EMU and font pt = px * 72/96.
   ============================================================ */
const PPTX_MIMETYPE =
  'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const PPTX_LIMITS = {
  slides: 500, elementsPerSlide: 1000, textChars: 20000,
  totalTextChars: 5000000,
  /* 500 slides with notes alone need 2000+ parts (slide, rels,
     notes, notes rels each) before media/charts/layouts, so the
     entry cap must clear the largest deck the slide cap allows
     or our own export would not re-import. */
  zipEntries: 8192,
  zipEntryBytes: 32 * 1024 * 1024, zipTotalBytes: 128 * 1024 * 1024,
  xmlBytes: 16 * 1024 * 1024, imageBytes: 16 * 1024 * 1024,
  groupDepth: 10
};
const PPTX_EMU = 9525;               // EMU per logical unit
const PPTX_NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
  'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const PPTX_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';

function pptxHex(color: unknown) {
  return validColor(color, '#000000').slice(1).toUpperCase();
}
function pptxSolidFill(color: unknown) {
  return '<a:solidFill><a:srgbClr val="' + pptxHex(color) + '"/></a:solidFill>';
}
function pptxLineXML(stroke: unknown, strokeWidth: number | undefined, arrow: boolean) {
  if (!strokeWidth || strokeWidth <= 0) return '<a:ln><a:noFill/></a:ln>';
  return '<a:ln w="' + Math.max(1, Math.round(strokeWidth * PPTX_EMU)) + '">' +
    pptxSolidFill(stroke) +
    (arrow ? '<a:tailEnd type="triangle" w="med" len="med"/>' : '') + '</a:ln>';
}
function pptxXfrm(el: SlideElement, flip: boolean) {
  return '<a:xfrm' + (flip && el.flipX ? ' flipH="1"' : '') +
    (flip && el.flipY ? ' flipV="1"' : '') + '>' +
    '<a:off x="' + Math.round(el.x * PPTX_EMU) + '" y="' +
    Math.round(el.y * PPTX_EMU) + '"/>' +
    '<a:ext cx="' + Math.max(1, Math.round(el.w * PPTX_EMU)) + '" cy="' +
    Math.max(1, Math.round(el.h * PPTX_EMU)) + '"/></a:xfrm>';
}
function pptxRunProps(el: SlideElement) {
  return ' lang="en-GB" sz="' + Math.round((el.fontSize as number) * 75) + '"' +
    (el.bold ? ' b="1"' : '') + (el.italic ? ' i="1"' : '') + ' dirty="0"';
}
function pptxTextBody(el: SlideElement) {
  const algn = ({ left:'l', center:'ctr', right:'r', justify:'just' } as Record<string, string>)[el.align as string] || 'l';
  const paras = String(el.text).split('\n').map(line => {
    const bullet = line.match(/^(\s*)•\s?(.*)$/);
    const lvl = bullet ? Math.min(4, Math.floor((bullet[1] as string).length / 2)) : 0;
    const text = bullet ? bullet[2] : line;
    const pPr = '<a:pPr lvl="' + lvl + '" algn="' + algn + '">' +
      (bullet ? '<a:buFont typeface="Arial"/><a:buChar char="•"/>'
              : '<a:buNone/>') + '</a:pPr>';
    if (!text)
      return '<a:p>' + pPr + '<a:endParaRPr' + pptxRunProps(el) + '>' +
        pptxSolidFill(el.color) + '</a:endParaRPr></a:p>';
    return '<a:p>' + pPr + '<a:r><a:rPr' + pptxRunProps(el) + '>' +
      pptxSolidFill(el.color) +
      '<a:latin typeface="Calibri"/></a:rPr><a:t>' + xmlEscape(text) +
      '</a:t></a:r></a:p>';
  }).join('');
  return '<a:txBody><a:bodyPr wrap="square"><a:normAutofit/></a:bodyPr>' +
    '<a:lstStyle/>' + paras + '</a:txBody>';
}
function pptxChartXML(el: SlideElement) {
  const cats = el.categories as string[];
  const allSeries = el.series as ChartSeries[];
  const series = el.chartType === 'pie' ? allSeries.slice(0, 1) : allSeries;
  const strCache = (values: string[]) => '<c:strCache><c:ptCount val="' + values.length +
    '"/>' + values.map((v, i) => '<c:pt idx="' + i + '"><c:v>' +
      xmlEscape(v) + '</c:v></c:pt>').join('') + '</c:strCache>';
  const serXML = series.map((s, si) => {
    const col = String.fromCharCode(66 + si);   // B, C, ... (A = categories)
    let xml = '<c:ser><c:idx val="' + si + '"/><c:order val="' + si + '"/>' +
      '<c:tx><c:strRef><c:f>Sheet1!$' + col + '$1</c:f>' +
      strCache([s.name]) + '</c:strRef></c:tx>';
    if (el.chartType === 'pie') {
      xml += cats.map((_cat, ci) => '<c:dPt><c:idx val="' + ci + '"/><c:spPr>' +
        pptxSolidFill(CHART_COLORS[ci % CHART_COLORS.length]) +
        '<a:ln w="19050">' + pptxSolidFill('#ffffff') + '</a:ln></c:spPr></c:dPt>').join('');
    } else if (el.chartType === 'line') {
      xml += '<c:spPr><a:ln w="28575">' + pptxSolidFill(s.color) +
        '</a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="7"/>' +
        '<c:spPr>' + pptxSolidFill(s.color) + '<a:ln>' +
        pptxSolidFill(s.color) + '</a:ln></c:spPr></c:marker>';
    } else {
      xml += '<c:spPr>' + pptxSolidFill(s.color) + '<a:ln>' +
        pptxSolidFill(s.color) + '</a:ln></c:spPr>';
    }
    xml += '<c:cat><c:strRef><c:f>Sheet1!$A$2:$A$' + (cats.length + 1) +
      '</c:f>' + strCache(cats) + '</c:strRef></c:cat>' +
      '<c:val><c:numRef><c:f>Sheet1!$' + col + '$2:$' + col + '$' +
      (cats.length + 1) + '</c:f><c:numCache><c:formatCode>General</c:formatCode>' +
      '<c:ptCount val="' + cats.length + '"/>' +
      s.values.map((v, i) => '<c:pt idx="' + i + '"><c:v>' +
        String(isFinite(v) ? v : 0) + '</c:v></c:pt>').join('') +
      '</c:numCache></c:numRef></c:val>';
    if (el.chartType === 'line') xml += '<c:smooth val="0"/>';
    return xml + '</c:ser>';
  }).join('');
  let plot = '';
  if (el.chartType === 'pie') {
    plot = '<c:pieChart><c:varyColors val="1"/>' + serXML +
      '<c:firstSliceAng val="0"/></c:pieChart>';
  } else if (el.chartType === 'line') {
    plot = '<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>' +
      serXML + '<c:axId val="111111111"/><c:axId val="222222222"/></c:lineChart>';
  } else {
    plot = '<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/>' +
      '<c:varyColors val="0"/>' + serXML +
      '<c:gapWidth val="100"/><c:overlap val="-10"/>' +
      '<c:axId val="111111111"/><c:axId val="222222222"/></c:barChart>';
  }
  const axes = el.chartType === 'pie' ? '' :
    '<c:catAx><c:axId val="111111111"/><c:scaling><c:orientation val="minMax"/>' +
    '</c:scaling><c:delete val="0"/><c:axPos val="b"/><c:crossAx val="222222222"/>' +
    '<c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/></c:catAx>' +
    '<c:valAx><c:axId val="222222222"/><c:scaling><c:orientation val="minMax"/>' +
    '</c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines/>' +
    '<c:numFmt formatCode="General" sourceLinked="1"/>' +
    '<c:crossAx val="111111111"/><c:crosses val="autoZero"/></c:valAx>';
  const title = el.title
    ? '<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr>' +
      '<a:defRPr/></a:pPr><a:r><a:rPr lang="en-GB"/><a:t>' +
      xmlEscape(el.title) + '</a:t></a:r></a:p></c:rich></c:tx>' +
      '<c:layout/><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>'
    : '<c:autoTitleDeleted val="1"/>';
  const legend = (el.chartType === 'pie' || series.length > 1)
    ? '<c:legend><c:legendPos val="b"/><c:layout/><c:overlay val="0"/></c:legend>'
    : '';
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" ' +
    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<c:date1904 val="0"/><c:lang val="en-GB"/><c:roundedCorners val="0"/>' +
    '<c:style val="2"/><c:chart>' + title +
    '<c:plotArea><c:layout/>' + plot + axes + '</c:plotArea>' + legend +
    '<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>';
}
function pptxRelsXML(rels: PptxRel[]) {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    rels.map(r => '<Relationship Id="' + r.id + '" Type="' + r.type +
      '" Target="' + xmlAttr(r.target) + '"/>').join('') + '</Relationships>';
}
const PPTX_EMPTY_SPTREE = '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/>' +
  '<p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm>' +
  '<a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/>' +
  '<a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree>';
function pptxThemeXML() {
  const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const ln = '<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/>' +
    '</a:solidFill></a:ln>';
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'name="LenaSlides"><a:themeElements>' +
    '<a:clrScheme name="LenaSlides">' +
    '<a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1>' +
    '<a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>' +
    '<a:dk2><a:srgbClr val="44546A"/></a:dk2>' +
    '<a:lt2><a:srgbClr val="E7E6E6"/></a:lt2>' +
    '<a:accent1><a:srgbClr val="7D3C98"/></a:accent1>' +
    '<a:accent2><a:srgbClr val="2980B9"/></a:accent2>' +
    '<a:accent3><a:srgbClr val="27AE60"/></a:accent3>' +
    '<a:accent4><a:srgbClr val="E67E22"/></a:accent4>' +
    '<a:accent5><a:srgbClr val="C0392B"/></a:accent5>' +
    '<a:accent6><a:srgbClr val="16A085"/></a:accent6>' +
    '<a:hlink><a:srgbClr val="0563C1"/></a:hlink>' +
    '<a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme>' +
    '<a:fontScheme name="LenaSlides"><a:majorFont>' +
    '<a:latin typeface="Calibri Light"/><a:ea typeface=""/><a:cs typeface=""/>' +
    '</a:majorFont><a:minorFont><a:latin typeface="Calibri"/>' +
    '<a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>' +
    '<a:fmtScheme name="LenaSlides"><a:fillStyleLst>' + fill + fill + fill +
    '</a:fillStyleLst><a:lnStyleLst>' + ln + ln + ln + '</a:lnStyleLst>' +
    '<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle>' +
    '<a:effectStyle><a:effectLst/></a:effectStyle>' +
    '<a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>' +
    '<a:bgFillStyleLst>' + fill + fill + fill + '</a:bgFillStyleLst>' +
    '</a:fmtScheme></a:themeElements></a:theme>';
}
function pptxMasterXML() {
  const style = (sz: number) => '<p:lvl1pPr><a:defRPr sz="' + sz + '"/></p:lvl1pPr>';
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<p:sldMaster ' + PPTX_NS + '><p:cSld><p:bg><p:bgPr>' +
    pptxSolidFill('#ffffff') + '<a:effectLst/></p:bgPr></p:bg>' +
    PPTX_EMPTY_SPTREE + '</p:cSld>' +
    '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" ' +
    'accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" ' +
    'accent6="accent6" hlink="hlink" folHlink="folHlink"/>' +
    '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/>' +
    '</p:sldLayoutIdLst><p:txStyles>' +
    '<p:titleStyle>' + style(4400) + '</p:titleStyle>' +
    '<p:bodyStyle>' + style(2400) + '</p:bodyStyle>' +
    '<p:otherStyle>' + style(1800) + '</p:otherStyle>' +
    '</p:txStyles></p:sldMaster>';
}
function pptxNotesMasterXML() {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<p:notesMaster ' + PPTX_NS + '><p:cSld>' + PPTX_EMPTY_SPTREE +
    '</p:cSld>' +
    '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" ' +
    'accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" ' +
    'accent6="accent6" hlink="hlink" folHlink="folHlink"/>' +
    '<p:notesStyle><a:lvl1pPr><a:defRPr sz="1200"/></a:lvl1pPr></p:notesStyle>' +
    '</p:notesMaster>';
}
/* Entrance animations as preset timing. Preset IDs verified
   against LibreOffice 24.2 conversion (appear 1, fly-in 2,
   fade 10, zoom 23); triggers ride on nodeType. */
function pptxTimingXML(anims: AnimEntry[]) {
  if (!anims.length) return '';
  const preset: Record<string, number> = { appear: 1, 'fly-in': 2, fade: 10, zoom: 23 };
  const ordered = anims.slice()
    .sort((a, b) => a.anim.order - b.anim.order);
  let seq = '';
  ordered.forEach((entry, i) => {
    const anim = entry.anim;
    const nodeType = anim.trigger === 'click' ? 'clickEffect'
      : anim.trigger === 'withPrevious' ? 'withEffect' : 'afterEffect';
    const cond = anim.trigger === 'click'
      ? '<p:cond delay="indefinite" evt="onClick"/>'
      : '<p:cond delay="0"/>';
    const base = 3 + i * 3;
    seq += '<p:par><p:cTn id="' + base + '" fill="hold">' +
      '<p:stCondLst>' + cond + '</p:stCondLst><p:childTnLst>' +
      '<p:par><p:cTn id="' + (base + 1) + '" presetID="' +
      preset[anim.effect] + '" presetClass="entr" presetSubtype="0" ' +
      'fill="hold" dur="' + Math.round(anim.duration) +
      '" nodeType="' + nodeType + '"><p:childTnLst>' +
      '<p:set><p:cBhvr><p:cTn id="' + (base + 2) +
      '" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/>' +
      '</p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="' + entry.id +
      '"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility' +
      '</p:attrName></p:attrNameLst></p:cBhvr>' +
      '<p:to><p:strVal val="visible"/></p:to></p:set>' +
      '</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>';
  });
  return '<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" ' +
    'restart="never" nodeType="tmRoot"><p:childTnLst>' +
    '<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" ' +
    'dur="indefinite" nodeType="mainSeq"><p:childTnLst>' + seq +
    '</p:childTnLst></p:cTn></p:seq></p:childTnLst></p:cTn>' +
    '</p:par></p:tnLst></p:timing>';
}
function buildPPTXEntries(d?: Deck | null): ZipEntry[] {
  d = normalizeDeck(d || deck);
  const theme = themeById(d.theme);
  const media: { path: string; ext: string; bytes: Uint8Array }[] = [];
  const charts: { path: string; xml: string }[] = [];
  const notesParts: { path: string; xml: string; slideIndex: number }[] = [];
  const slideParts: { xml: string; rels: PptxRel[] }[] = [];
  const extsUsed = new Set<string>();

  function backgroundXML(slide: Slide) {
    if (slide.background)
      return '<p:bg><p:bgPr>' + pptxSolidFill(slide.background) +
        '<a:effectLst/></p:bgPr></p:bg>';
    if (theme.bg2) {
      // CSS angle (0=up, clockwise) -> DrawingML lin angle (0=right).
      const ang = Math.round((((theme.angle - 90) % 360) + 360) % 360 * 60000);
      return '<p:bg><p:bgPr><a:gradFill rotWithShape="1"><a:gsLst>' +
        '<a:gs pos="0"><a:srgbClr val="' + pptxHex(theme.bg) + '"/></a:gs>' +
        '<a:gs pos="100000"><a:srgbClr val="' + pptxHex(theme.bg2) +
        '"/></a:gs></a:gsLst><a:lin ang="' + ang + '" scaled="1"/></a:gradFill>' +
        '<a:effectLst/></p:bgPr></p:bg>';
    }
    return '<p:bg><p:bgPr>' + pptxSolidFill(theme.bg) +
      '<a:effectLst/></p:bgPr></p:bg>';
  }
  function tableXML(el: SlideElement, id: number) {
    const rows = el.rows as string[][];
    const cols = (rows[0] as string[]).length;
    const colW = Math.round(el.w * PPTX_EMU / cols);
    const rowH = Math.round(el.h * PPTX_EMU / rows.length);
    const cell = (text: string, r: number) => {
      const head = el.header && r === 0;
      const paras = String(text).split('\n').map(line =>
        '<a:p><a:pPr algn="l"><a:buNone/></a:pPr>' +
        (line ? '<a:r><a:rPr lang="en-GB" sz="' +
          Math.round((el.fontSize as number) * 75) + '"' + (head ? ' b="1"' : '') +
          ' dirty="0">' + pptxSolidFill(head ? '#ffffff' : el.color) +
          '<a:latin typeface="Calibri"/></a:rPr><a:t>' + xmlEscape(line) +
          '</a:t></a:r>' : '') + '</a:p>').join('');
      return '<a:tc><a:txBody><a:bodyPr wrap="square"><a:normAutofit/>' +
        '</a:bodyPr><a:lstStyle/>' + paras + '</a:txBody>' +
        '<a:tcPr marL="91440" marR="91440" marT="45720" marB="45720" anchor="t">' +
        pptxSolidFill(head ? el.headerFill : el.fill) + '</a:tcPr></a:tc>';
    };
    return '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="' + id +
      '" name="Table ' + id + '"/><p:cNvGraphicFramePr>' +
      '<a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/>' +
      '</p:nvGraphicFramePr>' + pptxXfrm(el, false).replace('a:xfrm', 'p:xfrm')
        .replace('/a:xfrm', '/p:xfrm') +
      '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/' +
      'drawingml/2006/table"><a:tbl><a:tblPr firstRow="' +
      (el.header ? '1' : '0') + '" bandRow="0"><a:tableStyleId>' +
      '{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}</a:tableStyleId></a:tblPr>' +
      '<a:tblGrid>' + ('<a:gridCol w="' + colW + '"/>').repeat(cols) +
      '</a:tblGrid>' + rows.map((row, r) => '<a:tr h="' + rowH + '">' +
        row.map(c => cell(c, r)).join('') + '</a:tr>').join('') +
      '</a:tbl></a:graphicData></a:graphic></p:graphicFrame>';
  }

  d.slides.forEach((slide, si) => {
    const rels: PptxRel[] = [{ id:'rId1', type: PPTX_REL + 'slideLayout',
      target:'../slideLayouts/slideLayout1.xml' }];
    let relSeq = 1, shapeSeq = 1;
    let titleSeen = false, bodySeen = false;
    const shapes: string[] = [];
    const anims: AnimEntry[] = [];
    for (const el of slide.elements) {
      const id = ++shapeSeq;
      if (el.anim && el.anim.effect !== 'none')
        anims.push({ id: id, anim: el.anim });
      if (el.type === 'text') {
        let ph = '';
        if (el.role === 'title' && !titleSeen) {
          ph = '<p:ph type="title"/>'; titleSeen = true;
        } else if (el.role !== 'title' && !bodySeen) {
          ph = '<p:ph type="body" idx="1"/>'; bodySeen = true;
        }
        shapes.push('<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' +
          (el.role === 'title' ? 'Title' : 'TextBox') + ' ' + id + '"/>' +
          '<p:cNvSpPr' + (ph ? '' : ' txBox="1"') + '/><p:nvPr>' + ph +
          '</p:nvPr></p:nvSpPr><p:spPr>' + pptxXfrm(el, false) +
          '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/>' +
          '<a:ln><a:noFill/></a:ln></p:spPr>' + pptxTextBody(el) + '</p:sp>');
      } else if (el.type === 'shape' &&
                 (el.shape === 'line' || el.shape === 'arrow')) {
        shapes.push('<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="' + id +
          '" name="' + (el.shape === 'arrow' ? 'Arrow' : 'Line') + ' ' + id +
          '"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr>' +
          pptxXfrm(el, true) +
          '<a:prstGeom prst="line"><a:avLst/></a:prstGeom>' +
          pptxLineXML(el.stroke, Math.max(1, el.strokeWidth as number),
            el.shape === 'arrow') + '</p:spPr></p:cxnSp>');
      } else if (el.type === 'shape') {
        shapes.push('<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' +
          (el.shape === 'ellipse' ? 'Oval' : 'Rectangle') + ' ' + id +
          '"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>' +
          pptxXfrm(el, false) + '<a:prstGeom prst="' +
          (el.shape === 'ellipse' ? 'ellipse' : 'rect') +
          '"><a:avLst/></a:prstGeom>' + pptxSolidFill(el.fill) +
          pptxLineXML(el.stroke, el.strokeWidth, false) +
          '</p:spPr></p:sp>');
      } else if (el.type === 'image') {
        const m = (el.src as string).match(/^data:([^;]+);base64,([\s\S]*)$/);
        const mime = m ? m[1] as string : 'image/png';
        const ext = IMAGE_MIME_EXT[mime] || 'png';
        const name = 'image' + (media.length + 1) + '.' + ext;
        media.push({ path:'ppt/media/' + name, ext: ext,
          bytes: base64ToBytes(m ? m[2] : '') });
        extsUsed.add(ext);
        const rid = 'rId' + (++relSeq);
        rels.push({ id: rid, type: PPTX_REL + 'image',
          target:'../media/' + name });
        shapes.push('<p:pic><p:nvPicPr><p:cNvPr id="' + id +
          '" name="Picture ' + id + '" descr="' + xmlAttr(el.alt || '') +
          '"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr>' +
          '<p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="' + rid +
          '"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>' +
          pptxXfrm(el, false) +
          '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>');
      } else if (el.type === 'table') {
        shapes.push(tableXML(el, id));
      } else if (el.type === 'chart') {
        const name = 'chart' + (charts.length + 1) + '.xml';
        charts.push({ path:'ppt/charts/' + name, xml: pptxChartXML(el) });
        const rid = 'rId' + (++relSeq);
        rels.push({ id: rid, type: PPTX_REL + 'chart',
          target:'../charts/' + name });
        shapes.push('<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="' + id +
          '" name="Chart ' + id + '"/><p:cNvGraphicFramePr>' +
          '<a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/>' +
          '</p:nvGraphicFramePr>' +
          pptxXfrm(el, false).replace('a:xfrm', 'p:xfrm')
            .replace('/a:xfrm', '/p:xfrm') +
          '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/' +
          'drawingml/2006/chart"><c:chart xmlns:c="http://schemas.' +
          'openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.' +
          'openxmlformats.org/officeDocument/2006/relationships" r:id="' +
          rid + '"/></a:graphicData></a:graphic></p:graphicFrame>');
      }
    }
    let transition = '';
    if (slide.transition) {
      const inner = ({ fade:'<p:fade/>',
        push:'<p:push dir="l"/>', wipe:'<p:wipe dir="r"/>',
        dissolve:'<p:fade thruBlk="1"/>' } as Record<string, string>)[slide.transition.effect];
      if (inner) transition = '<p:transition spd="med" dur="' +
        Math.round(slide.transition.duration) + '">' + inner +
        '</p:transition>';
    }
    const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<p:sld ' + PPTX_NS + '><p:cSld>' + backgroundXML(slide) +
      '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/>' +
      '<p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/>' +
      '<a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/>' +
      '</a:xfrm></p:grpSpPr>' + shapes.join('') + '</p:spTree></p:cSld>' +
      '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>' + transition +
      pptxTimingXML(anims) + '</p:sld>';
    if (slide.notes.trim()) {
      const nName = 'notesSlide' + (notesParts.length + 1) + '.xml';
      const rid = 'rId' + (++relSeq);
      rels.push({ id: rid, type: PPTX_REL + 'notesSlide',
        target:'../notesSlides/' + nName });
      const notesEl = { text: slide.notes, fontSize: 16, bold:false,
        italic:false, color:'#000000', align:'left' } as SlideElement;
      notesParts.push({ path:'ppt/notesSlides/' + nName, slideIndex: si,
        xml: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
          '<p:notes ' + PPTX_NS + '><p:cSld><p:spTree>' +
          '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/>' +
          '</p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/>' +
          '<a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/>' +
          '<a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' +
          '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image Placeholder 1"/>' +
          '<p:cNvSpPr/><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr>' +
          '<p:spPr><a:xfrm><a:off x="685800" y="1143000"/>' +
          '<a:ext cx="5486400" cy="3086100"/></a:xfrm></p:spPr></p:sp>' +
          '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes Placeholder 2"/>' +
          '<p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr>' +
          '<p:spPr><a:xfrm><a:off x="685800" y="4368800"/>' +
          '<a:ext cx="5486400" cy="3600450"/></a:xfrm></p:spPr>' +
          pptxTextBody(notesEl) + '</p:sp></p:spTree></p:cSld>' +
          '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>' });
    }
    slideParts.push({ xml: xml, rels: rels });
  });

  const hasNotes = notesParts.length > 0;
  const presRels: PptxRel[] = [
    { id:'rId1', type: PPTX_REL + 'slideMaster',
      target:'slideMasters/slideMaster1.xml' },
    { id:'rId2', type: PPTX_REL + 'theme', target:'theme/theme1.xml' }];
  if (hasNotes)
    presRels.push({ id:'rId3', type: PPTX_REL + 'notesMaster',
      target:'notesMasters/notesMaster1.xml' });
  const slideIds = slideParts.map((_sp, i) => {
    const rid = 'rId' + (presRels.length + 1);
    presRels.push({ id: rid, type: PPTX_REL + 'slide',
      target:'slides/slide' + (i + 1) + '.xml' });
    return '<p:sldId id="' + (256 + i) + '" r:id="' + rid + '"/>';
  }).join('');
  const presentationXML = '<?xml version="1.0" encoding="UTF-8" ' +
    'standalone="yes"?>\n<p:presentation ' + PPTX_NS + '>' +
    '<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/>' +
    '</p:sldMasterIdLst>' +
    (hasNotes ? '<p:notesMasterIdLst><p:notesMasterId r:id="rId3"/>' +
      '</p:notesMasterIdLst>' : '') +
    '<p:sldIdLst>' + slideIds + '</p:sldIdLst>' +
    '<p:sldSz cx="' + (SLIDE_W * PPTX_EMU) + '" cy="' +
    (SLIDE_H * PPTX_EMU) + '" type="screen16x9"/>' +
    '<p:notesSz cx="6858000" cy="9144000"/></p:presentation>';
  const layoutXML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<p:sldLayout ' + PPTX_NS + ' type="blank" preserve="1"><p:cSld ' +
    'name="Blank">' + PPTX_EMPTY_SPTREE + '</p:cSld>' +
    '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>';
  const coreXML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/' +
    'package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/' +
    'elements/1.1/"><dc:title>' + xmlEscape(d.title) + '</dc:title>' +
    '<dc:creator>LenaSlides</dc:creator></cp:coreProperties>';
  const appXML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/' +
    '2006/extended-properties"><Application>LenaSlides</Application>' +
    '<Slides>' + slideParts.length + '</Slides></Properties>';

  const ctBase = 'application/vnd.openxmlformats-officedocument.';
  const overrides: string[][] = [
    ['/ppt/presentation.xml', ctBase + 'presentationml.presentation.main+xml'],
    ['/ppt/slideMasters/slideMaster1.xml', ctBase + 'presentationml.slideMaster+xml'],
    ['/ppt/slideLayouts/slideLayout1.xml', ctBase + 'presentationml.slideLayout+xml'],
    ['/ppt/theme/theme1.xml', ctBase + 'theme+xml'],
    ['/docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml'],
    ['/docProps/app.xml', ctBase + 'extended-properties+xml']];
  if (hasNotes) overrides.push(['/ppt/notesMasters/notesMaster1.xml',
    ctBase + 'presentationml.notesMaster+xml']);
  slideParts.forEach((_sp, i) => overrides.push(
    ['/ppt/slides/slide' + (i + 1) + '.xml',
     ctBase + 'presentationml.slide+xml']));
  notesParts.forEach(np => overrides.push(['/' + np.path,
    ctBase + 'presentationml.notesSlide+xml']));
  charts.forEach(c => overrides.push(['/' + c.path,
    ctBase + 'drawingml.chart+xml']));
  const imgCT: Record<string, string> = { png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg',
    gif:'image/gif', bmp:'image/bmp', webp:'image/webp', svg:'image/svg+xml' };
  const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-' +
    'package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    [...extsUsed].map(ext => '<Default Extension="' + ext +
      '" ContentType="' + (imgCT[ext] || 'application/octet-stream') +
      '"/>').join('') +
    overrides.map(o => '<Override PartName="' + o[0] + '" ContentType="' +
      o[1] + '"/>').join('') + '</Types>';

  const entries: ZipEntry[] = [
    { name:'[Content_Types].xml', data: contentTypes },
    { name:'_rels/.rels', data: pptxRelsXML([
      { id:'rId1', type: PPTX_REL + 'officeDocument',
        target:'ppt/presentation.xml' },
      { id:'rId2', type: 'http://schemas.openxmlformats.org/package/2006/' +
          'relationships/metadata/core-properties',
        target:'docProps/core.xml' },
      { id:'rId3', type: PPTX_REL + 'extended-properties',
        target:'docProps/app.xml' }]) },
    { name:'docProps/core.xml', data: coreXML },
    { name:'docProps/app.xml', data: appXML },
    { name:'ppt/presentation.xml', data: presentationXML },
    { name:'ppt/_rels/presentation.xml.rels', data: pptxRelsXML(presRels) },
    { name:'ppt/slideMasters/slideMaster1.xml', data: pptxMasterXML() },
    { name:'ppt/slideMasters/_rels/slideMaster1.xml.rels',
      data: pptxRelsXML([
        { id:'rId1', type: PPTX_REL + 'slideLayout',
          target:'../slideLayouts/slideLayout1.xml' },
        { id:'rId2', type: PPTX_REL + 'theme', target:'../theme/theme1.xml' }]) },
    { name:'ppt/slideLayouts/slideLayout1.xml', data: layoutXML },
    { name:'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
      data: pptxRelsXML([
        { id:'rId1', type: PPTX_REL + 'slideMaster',
          target:'../slideMasters/slideMaster1.xml' }]) },
    { name:'ppt/theme/theme1.xml', data: pptxThemeXML() }
  ];
  if (hasNotes) {
    entries.push({ name:'ppt/notesMasters/notesMaster1.xml',
      data: pptxNotesMasterXML() });
    entries.push({ name:'ppt/notesMasters/_rels/notesMaster1.xml.rels',
      data: pptxRelsXML([
        { id:'rId1', type: PPTX_REL + 'theme',
          target:'../theme/theme1.xml' }]) });
  }
  slideParts.forEach((sp, i) => {
    entries.push({ name:'ppt/slides/slide' + (i + 1) + '.xml', data: sp.xml });
    entries.push({ name:'ppt/slides/_rels/slide' + (i + 1) + '.xml.rels',
      data: pptxRelsXML(sp.rels) });
  });
  notesParts.forEach(np => {
    entries.push({ name: np.path, data: np.xml });
    entries.push({ name: np.path.replace('ppt/notesSlides/',
        'ppt/notesSlides/_rels/') + '.rels',
      data: pptxRelsXML([
        { id:'rId1', type: PPTX_REL + 'slide',
          target:'../slides/slide' + (np.slideIndex + 1) + '.xml' }]) });
  });
  charts.forEach(c => entries.push({ name: c.path, data: c.xml }));
  media.forEach(m => entries.push({ name: m.path, data: m.bytes }));
  return entries;
}
function buildPPTXStored(d?: Deck | null) { return zipStore(buildPPTXEntries(d)); }
async function buildPPTX(d?: Deck | null) { return zipDeflate(buildPPTXEntries(d)); }

/* ---- PPTX import helpers (iterative, so crafted deep XML
   cannot overflow the stack the way recursive walks could) ---- */
function pptxAttr(node: XmlNode | null | undefined, name: string): string | null {
  if (!node || !node.attrs) return null;
  /* attrs are parser-created plain objects with own enumerable
     string keys, so this is the hasOwnProperty test. */
  if (Object.keys(node.attrs).includes(name))
    return node.attrs[name] as string;
  return xmlAttrOf(node, name.split(':').pop() as string);
}
function pptxFindAll(node: XmlNode, local: string): XmlNode[] {
  const out: XmlNode[] = [], stack: XmlNode[] = [node];
  while (stack.length) {
    const n = stack.pop() as XmlNode;
    if (!n || !n.tag) continue;
    if (n.local === local) out.push(n);
    const children = n.children as XmlNode[];
    for (let i = children.length - 1; i >= 0; i--)
      if ((children[i] as XmlNode).tag) stack.push(children[i] as XmlNode);
  }
  return out;
}
function pptxChild(node: XmlNode | null | undefined, local: string): XmlNode | null {
  return xmlChildEls(node, local)[0] || null;
}
function pptxTextOf(node: XmlNode | null | undefined) {
  // Concatenate a:t text under node, iteratively.
  let out = '';
  const stack: (XmlNode | null | undefined)[] = [node];
  while (stack.length) {
    const n = stack.pop();
    if (!n) continue;
    if (n.text != null) { out += n.text; continue; }
    if (n.local === 't' && n !== node) {
      for (const c of n.children as XmlNode[]) if (c.text != null) out += c.text;
      continue;
    }
    const children = n.children as XmlNode[];
    for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
  }
  return out;
}
/* Resolve a relationship target against its source part.
   Returns a package-internal path, or null for anything that
   is external, absolute-escaping, or otherwise unsafe. */
function pptxResolveTarget(sourcePart: string, target: unknown): string | null {
  if (typeof target !== 'string' || !target) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(target)) return null;   // scheme: http:, file:, ...
  if (target.startsWith('//') || target.indexOf('\\') >= 0) return null;
  let t = target.split('#')[0];
  try { t = decodeURIComponent(t); } catch { return null; }
  if (!t) return null;
  const segs = t.startsWith('/') ? []
    : sourcePart.split('/').slice(0, -1);
  for (const seg of t.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      if (!segs.length) return null;      // escapes the package
      segs.pop();
    } else segs.push(seg);
  }
  return segs.length ? segs.join('/') : null;
}
function pptxRelsPath(part: string) {
  const dir = part.split('/').slice(0, -1).join('/');
  const base = part.split('/').pop() as string;
  return (dir ? dir + '/' : '') + '_rels/' + base + '.rels';
}
function pptxParseRels(xmlText: string): Map<string, PptxRelInfo> {
  const root = parseXML(xmlText);
  const map = new Map<string, PptxRelInfo>();
  for (const rel of xmlChildEls(root, 'Relationship').slice(0, 2000)) {
    const id = pptxAttr(rel, 'Id');
    if (!id) continue;
    map.set(id, { type: pptxAttr(rel, 'Type') || '',
      target: pptxAttr(rel, 'Target') || '',
      external: pptxAttr(rel, 'TargetMode') === 'External' });
  }
  return map;
}

async function parsePPTX(input: ArrayBuffer | Uint8Array) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length > PPTX_LIMITS.zipTotalBytes)
    throw new Error('PPTX file is too large (' + bytes.length + ' bytes)');
  let entries: Map<string, ZipDirEntry>;
  try { entries = readZipDirectory(bytes); }
  catch (e) { throw new Error('Not a .pptx file (' + (e as Error).message + ')'); }
  if (entries.size > PPTX_LIMITS.zipEntries)
    throw new Error('PPTX package has too many parts (' + entries.size +
      ' > ' + PPTX_LIMITS.zipEntries + ')');
  let totalBytes = 0;
  for (const [name, entry] of entries) {
    if (name.startsWith('/') || name.indexOf('\\') >= 0 ||
        name.split('/').includes('..'))
      throw new Error('PPTX package has an unsafe part name: ' + name);
    if (entry.uncompSize > PPTX_LIMITS.zipEntryBytes)
      throw new Error('PPTX part ' + name + ' is too large (' +
        entry.uncompSize + ' bytes)');
    totalBytes += entry.uncompSize;
    if (totalBytes > PPTX_LIMITS.zipTotalBytes)
      throw new Error('PPTX package expands too large (> ' +
        PPTX_LIMITS.zipTotalBytes + ' bytes)');
  }
  const skipped: string[] = [];
  const skip = (what: string) => { if (!skipped.includes(what)) skipped.push(what); };
  /* The model has one blank layout/master; a foreign deck's
     layout/master set is flattened to it (theme colours are
     still read from the master). */
  const layoutCount = [...entries.keys()]
    .filter(n => /^ppt\/slideLayouts\/[^/]+\.xml$/.test(n)).length;
  const masterCount = [...entries.keys()]
    .filter(n => /^ppt\/slideMasters\/[^/]+\.xml$/.test(n)).length;
  if (layoutCount > 1 || masterCount > 1)
    skip('slide layouts/masters flattened to one blank layout (' +
      layoutCount + ' layout(s), ' + masterCount + ' master(s))');
  const dec = new TextDecoder();
  async function readPart(name: string, cap: number) {
    const entry = entries.get(name);
    if (!entry) return null;
    if (entry.uncompSize > cap) {
      skip('oversized part ' + name);
      return null;
    }
    return extractZipEntry(bytes, entry);
  }
  async function readXML(name: string) {
    const data = await readPart(name, PPTX_LIMITS.xmlBytes);
    if (!data) return null;
    return parseXML(dec.decode(data));
  }
  async function relsFor(part: string): Promise<Map<string, PptxRelInfo>> {
    const data = await readPart(pptxRelsPath(part), PPTX_LIMITS.xmlBytes);
    if (!data) return new Map<string, PptxRelInfo>();
    try { return pptxParseRels(dec.decode(data)); }
    catch { skip('unreadable relationships for ' + part); return new Map<string, PptxRelInfo>(); }
  }
  function relTarget(part: string, rels: Map<string, PptxRelInfo>, rid: string | null | undefined, what?: string) {
    const rel = rid ? rels.get(rid) : null;
    if (!rel) { if (what) skip(what + ' (missing relationship)'); return null; }
    if (rel.external) {
      if (what) skip(what + ' (external, not fetched)');
      return null;
    }
    const target = pptxResolveTarget(part, rel.target);
    if (!target || !entries.has(target)) {
      if (what) skip(what + ' (target outside package or missing)');
      return null;
    }
    return target;
  }

  // Reject non-presentations: a .docx/.xlsx renamed .pptx has a
  // different main-part content type and no presentation part.
  const ctData = await readPart('[Content_Types].xml', PPTX_LIMITS.xmlBytes);
  if (!ctData) throw new Error('Not a .pptx file (no [Content_Types].xml)');
  const ctRoot = parseXML(dec.decode(ctData));
  const overrides = new Map<string, string>();
  for (const o of xmlChildEls(ctRoot, 'Override'))
    overrides.set((pptxAttr(o, 'PartName') || '').replace(/^\//, ''),
      pptxAttr(o, 'ContentType') || '');
  const rootRels = await relsFor('');
  let mainPart: string | null = null;
  for (const rel of rootRels.values()) {
    if (rel.type.endsWith('/officeDocument') && !rel.external)
      mainPart = pptxResolveTarget('', rel.target);
  }
  if (!mainPart) mainPart = 'ppt/presentation.xml';
  const mainPartName: string = mainPart;
  const mainCT = overrides.get(mainPartName) || '';
  if (!/presentationml\.(presentation|macroEnabled\.presentation)\.main\+xml$/
        .test(mainCT) || !entries.has(mainPartName))
    throw new Error('Not a .pptx presentation (main part ' + mainPartName +
      (mainCT ? ', content type ' + mainCT : ' missing') + ')');
  const pres = await readXML(mainPartName);
  if (!pres) throw new Error('PPTX presentation part is unreadable');
  const presRels = await relsFor(mainPartName);
  const sldSz = pptxFindAll(pres, 'sldSz')[0];
  const pageCx = clampNum(sldSz && pptxAttr(sldSz, 'cx'), 1, 1e9, SLIDE_W * PPTX_EMU);
  const pageCy = clampNum(sldSz && pptxAttr(sldSz, 'cy'), 1, 1e9, SLIDE_H * PPTX_EMU);
  const sx = (v: number) => v / pageCx * SLIDE_W;
  const sy = (v: number) => v / pageCy * SLIDE_H;

  // Theme colours (schemeClr) via the master's colour map.
  const themeColors: Record<string, string> = {};
  const clrMap: Record<string, string> = {};
  const masterRel = [...presRels.values()]
    .find(r => r.type.endsWith('/slideMaster') && !r.external);
  if (masterRel) {
    const masterPart = pptxResolveTarget(mainPartName, masterRel.target);
    if (masterPart && entries.has(masterPart)) {
      try {
        const master = await readXML(masterPart);
        const cm = master && pptxFindAll(master, 'clrMap')[0];
        if (cm) for (const k of Object.keys(cm.attrs as Record<string, string>))
          clrMap[k] = (cm.attrs as Record<string, string>)[k] as string;
        const mRels = await relsFor(masterPart);
        const themeRel = [...mRels.values()]
          .find(r => r.type.endsWith('/theme') && !r.external);
        const themePart = themeRel &&
          pptxResolveTarget(masterPart, themeRel.target);
        if (themePart && entries.has(themePart)) {
          const themeRoot = await readXML(themePart);
          const scheme = themeRoot && pptxFindAll(themeRoot, 'clrScheme')[0];
          if (scheme) for (const c of xmlChildEls(scheme)) {
            const srgb = pptxChild(c, 'srgbClr');
            const sys = pptxChild(c, 'sysClr');
            const v = srgb ? pptxAttr(srgb, 'val')
              : sys ? pptxAttr(sys, 'lastClr') : null;
            if (v && /^[0-9a-fA-F]{6}$/.test(v))
              themeColors[c.local as string] = '#' + v.toLowerCase();
          }
        }
      } catch { skip('unreadable slide master/theme'); }
    }
  }
  const PRST_COLORS: Record<string, string> = { black:'#000000', white:'#ffffff', red:'#ff0000',
    green:'#008000', blue:'#0000ff', yellow:'#ffff00', gray:'#808080',
    grey:'#808080', orange:'#ffa500', purple:'#800080' };
  function colorOf(fillNode: XmlNode | null | undefined, fallback: string | null): string | null {
    if (!fillNode) return fallback;
    const srgb = pptxChild(fillNode, 'srgbClr');
    if (srgb && /^[0-9a-fA-F]{6}$/.test(pptxAttr(srgb, 'val') || ''))
      return '#' + (pptxAttr(srgb, 'val') as string).toLowerCase();
    const sys = pptxChild(fillNode, 'sysClr');
    if (sys && /^[0-9a-fA-F]{6}$/.test(pptxAttr(sys, 'lastClr') || ''))
      return '#' + (pptxAttr(sys, 'lastClr') as string).toLowerCase();
    const scheme = pptxChild(fillNode, 'schemeClr');
    if (scheme) {
      const name = pptxAttr(scheme, 'val') || '';
      const mapped = themeColors[clrMap[name] || name] || themeColors[name];
      if (mapped) return mapped;
      skip('theme colours approximated');
      return fallback;
    }
    const prst = pptxChild(fillNode, 'prstClr');
    if (prst && PRST_COLORS[pptxAttr(prst, 'val') as string])
      return PRST_COLORS[pptxAttr(prst, 'val') as string] as string;
    return fallback;
  }
  function fillColorOf(spPr: XmlNode | null | undefined, fallback: string | null): string | null {
    if (!spPr) return fallback;
    if (pptxChild(spPr, 'noFill')) return null;
    const solid = pptxChild(spPr, 'solidFill');
    if (solid) return colorOf(solid, fallback);
    const grad = pptxChild(spPr, 'gradFill');
    if (grad) {
      skip('gradient fills (flattened to first stop)');
      const gs = pptxFindAll(grad, 'gs')[0];
      return gs ? colorOf(gs, fallback) : fallback;
    }
    if (pptxChild(spPr, 'blipFill') || pptxChild(spPr, 'pattFill'))
      skip('picture/pattern fills approximated');
    return fallback;
  }
  function lineOf(spPr: XmlNode | null | undefined, fallbackColor: string) {
    const ln = spPr && pptxChild(spPr, 'ln');
    if (!ln) return { color: fallbackColor, width: 0, arrow: false };
    if (pptxChild(ln, 'noFill')) return { color: fallbackColor, width: 0, arrow: false };
    const solid = pptxChild(ln, 'solidFill');
    const tail = pptxChild(ln, 'tailEnd'), head = pptxChild(ln, 'headEnd');
    const arrow = [tail, head].some(e => e &&
      pptxAttr(e, 'type') && pptxAttr(e, 'type') !== 'none');
    return { color: solid ? colorOf(solid, fallbackColor) as string : fallbackColor,
      width: clampNum(sx(clampNum(pptxAttr(ln, 'w'), 0, 1e8, 9525)), 0, 40, 1),
      arrow: arrow };
  }
  function geomOf(spPr: XmlNode | null | undefined): Geom | null {
    const xfrm = spPr && pptxChild(spPr, 'xfrm');
    if (!xfrm) return null;
    const off = pptxChild(xfrm, 'off'), ext = pptxChild(xfrm, 'ext');
    if (!off || !ext) return null;
    if (pptxAttr(xfrm, 'rot') && pptxAttr(xfrm, 'rot') !== '0')
      skip('rotated shapes (rotation ignored)');
    return { x: sx(clampNum(pptxAttr(off, 'x'), -1e9, 1e9, 0)),
      y: sy(clampNum(pptxAttr(off, 'y'), -1e9, 1e9, 0)),
      w: Math.max(4, sx(clampNum(pptxAttr(ext, 'cx'), 0, 1e9, 0))),
      h: Math.max(4, sy(clampNum(pptxAttr(ext, 'cy'), 0, 1e9, 0))),
      flipX: pptxAttr(xfrm, 'flipH') === '1',
      flipY: pptxAttr(xfrm, 'flipV') === '1' };
  }
  let totalText = 0;
  function capText(text: string) {
    if (text.length > PPTX_LIMITS.textChars) {
      skip('text truncated at ' + PPTX_LIMITS.textChars + ' characters');
      text = text.slice(0, PPTX_LIMITS.textChars);
    }
    totalText += text.length;
    if (totalText > PPTX_LIMITS.totalTextChars)
      throw new Error('PPTX contains too much text (> ' +
        PPTX_LIMITS.totalTextChars + ' characters)');
    return text;
  }
  /* Paragraphs of a txBody -> model lines + first-run style.
     Bullet paragraphs get the model's "• " prefix (indented by
     level); body placeholders bullet by default unless buNone. */
  function textFromTxBody(txBody: XmlNode, phType: string | null) {
    const lines: string[] = [];
    let style: XmlNode | null = null;
    for (const p of xmlChildEls(txBody, 'p')) {
      const pPr = pptxChild(p, 'pPr');
      const lvl = clampNum(pPr && pptxAttr(pPr, 'lvl'), 0, 8, 0);
      let bullet = false;
      if (pPr && (pptxChild(pPr, 'buChar') || pptxChild(pPr, 'buAutoNum') ||
                  pptxChild(pPr, 'buBlip'))) bullet = true;
      else if (pPr && pptxChild(pPr, 'buNone')) bullet = false;
      else if (phType === 'body' || phType === 'subTitle') bullet = true;
      let text = '';
      for (const child of xmlChildEls(p)) {
        if (child.local === 'r' || child.local === 'fld')
          text += pptxTextOf(child);
        else if (child.local === 'br') text += '\n';
        if (!style && child.local === 'r') {
          const rPr = pptxChild(child, 'rPr');
          if (rPr) style = rPr;
        }
      }
      if (!style && pPr) style = pptxChild(pPr, 'defRPr');
      const parts = text.split('\n');
      parts.forEach((part, i) => {
        lines.push(bullet && (part.trim() || i === 0)
          ? '  '.repeat(Math.min(4, lvl)) + '• ' + part : part);
      });
    }
    while (lines.length && (lines[lines.length - 1] as string).trim() === '' &&
           lines.length > 1) lines.pop();
    const isTitle = phType === 'title' || phType === 'ctrTitle';
    const sz = style && pptxAttr(style, 'sz');
    const fill = style && pptxChild(style, 'solidFill');
    const firstPPr = pptxChild(xmlChildEls(txBody, 'p')[0], 'pPr');
    const algn = firstPPr && pptxAttr(firstPPr, 'algn');
    return { text: capText(lines.join('\n')),
      role: isTitle ? 'title' : 'body',
      fontSize: sz ? clampNum(parseFloat(sz) / 100 * 96 / 72, 8, 200, 28)
        : (isTitle ? 48 : 28),
      bold: !!(style && pptxAttr(style, 'b') === '1') || isTitle,
      italic: !!(style && pptxAttr(style, 'i') === '1'),
      color: fill ? colorOf(fill, isTitle ? '#1a1a2e' : '#333333')
        : (isTitle ? '#1a1a2e' : '#333333'),
      align: ({ l:'left', ctr:'center', r:'right', just:'justify' } as Record<string, string>)[algn as string] ||
        (isTitle ? 'center' : 'left') };
  }
  function chartFromXML(root: XmlNode): PptxChartData | null {
    const plotArea = pptxFindAll(root, 'plotArea')[0];
    if (!plotArea) return null;
    const typeMap: Record<string, string> = { barChart:'bar', lineChart:'line', pieChart:'pie',
      doughnutChart:'pie', areaChart:'line' };
    let chartEl: XmlNode | null = null, chartType: string | null = null;
    for (const child of xmlChildEls(plotArea)) {
      if (typeMap[child.local as string]) {
        chartEl = child; chartType = typeMap[child.local as string] as string;
        if (child.local === 'doughnutChart' || child.local === 'areaChart')
          skip(child.local + ' approximated as ' + chartType);
        break;
      }
      if (/Chart$/.test(child.local as string)) skip('unsupported chart type ' + child.local);
    }
    if (!chartEl) return null;
    if (chartType === 'bar') {
      const dir = pptxChild(chartEl, 'barDir');
      if (dir && pptxAttr(dir, 'val') === 'bar')
        skip('horizontal bar chart shown as vertical bars (same data)');
    }
    const cacheValues = (cache: XmlNode | null | undefined) => {
      if (!cache) return [];
      return xmlChildEls(cache, 'pt')
        .map(pt => ({ idx: clampNum(pptxAttr(pt, 'idx'), 0, 10000, 0),
          v: pptxTextOf(pptxChild(pt, 'v')) }))
        .sort((a, b) => a.idx - b.idx).map(p => p.v);
    };
    const categories: string[] = [];
    const series: ChartSeries[] = [];
    for (const ser of xmlChildEls(chartEl, 'ser').slice(0, 8)) {
      const tx = pptxChild(ser, 'tx');
      let name = '';
      if (tx) {
        const cache = pptxFindAll(tx, 'strCache')[0];
        name = cache ? (cacheValues(cache)[0] || '')
          : pptxTextOf(pptxChild(tx, 'v'));
      }
      const cat = pptxChild(ser, 'cat');
      if (cat && !categories.length) {
        const cache = pptxFindAll(cat, 'strCache')[0] ||
          pptxFindAll(cat, 'numCache')[0];
        for (const v of cacheValues(cache).slice(0, 50)) categories.push(v);
      }
      const val = pptxChild(ser, 'val');
      const numCache = val && pptxFindAll(val, 'numCache')[0];
      const values = cacheValues(numCache)
        .map(v => { const n = parseFloat(v); return isFinite(n) ? n : 0; });
      const spPr = pptxChild(ser, 'spPr');
      let color = fillColorOf(spPr, null);
      if (!color && spPr) {
        const ln = pptxChild(spPr, 'ln');
        const solid = ln && pptxChild(ln, 'solidFill');
        if (solid) color = colorOf(solid, null);
      }
      series.push({ name: name || ('Series ' + (series.length + 1)),
        values: values,
        color: color || CHART_COLORS[series.length % CHART_COLORS.length] as string });
    }
    if (!series.length || !series.some(s => s.values.length)) return null;
    let title = '';
    const titleEl = pptxFindAll(root, 'title')[0];
    if (titleEl) title = pptxTextOf(titleEl).trim();
    const data = normalizeChartData(categories, series);
    return { chartType: chartType as string, title: title.slice(0, 300),
      categories: data.categories, series: data.series };
  }

  async function convertShape(node: XmlNode, slide: PptxSlide, slidePart: string, slideRels: Map<string, PptxRelInfo>, xform: Xform | null, depth: number) {
    if (slide.elements.length >= PPTX_LIMITS.elementsPerSlide) {
      skip('elements beyond ' + PPTX_LIMITS.elementsPerSlide + ' per slide');
      return;
    }
    const apply = (g: Geom | null): Geom | null => {
      if (!g) return g;
      if (!xform) return g;
      return { x: xform.x + (g.x - xform.chX) * xform.sx,
        y: xform.y + (g.y - xform.chY) * xform.sy,
        w: Math.max(4, g.w * xform.sx), h: Math.max(4, g.h * xform.sy),
        flipX: g.flipX, flipY: g.flipY };
    };
    const push = (raw: unknown) => {
      const el = normalizeElement(raw);
      if (el && slide.elements.length < PPTX_LIMITS.elementsPerSlide) {
        slide.elements.push(el);
        const cNvPr = pptxFindAll(node, 'cNvPr')[0];
        const shapeId = cNvPr && pptxAttr(cNvPr, 'id');
        if (shapeId && slide._pptxIds && !slide._pptxIds.has(shapeId))
          slide._pptxIds.set(shapeId, el);
      } else if (el) skip('elements beyond ' +
        PPTX_LIMITS.elementsPerSlide + ' per slide');
      return el;
    };
    if (node.local === 'grpSp') {
      if (depth >= PPTX_LIMITS.groupDepth) { skip('deeply nested groups'); return; }
      const grpPr = pptxChild(node, 'grpSpPr');
      const gx = grpPr && pptxChild(grpPr, 'xfrm');
      let childXform: Xform | null = xform;
      if (gx) {
        const off = pptxChild(gx, 'off'), ext = pptxChild(gx, 'ext');
        const chOff = pptxChild(gx, 'chOff'), chExt = pptxChild(gx, 'chExt');
        if (off && ext && chOff && chExt) {
          const base: Xform = { x: sx(clampNum(pptxAttr(off, 'x'), -1e9, 1e9, 0)),
            y: sy(clampNum(pptxAttr(off, 'y'), -1e9, 1e9, 0)),
            chX: sx(clampNum(pptxAttr(chOff, 'x'), -1e9, 1e9, 0)),
            chY: sy(clampNum(pptxAttr(chOff, 'y'), -1e9, 1e9, 0)),
            sx: clampNum(pptxAttr(ext, 'cx'), 0, 1e9, 1) /
                Math.max(1, clampNum(pptxAttr(chExt, 'cx'), 0, 1e9, 1)),
            sy: clampNum(pptxAttr(ext, 'cy'), 0, 1e9, 1) /
                Math.max(1, clampNum(pptxAttr(chExt, 'cy'), 0, 1e9, 1)) };
          if (xform) {
            base.x = xform.x + (base.x - xform.chX) * xform.sx;
            base.y = xform.y + (base.y - xform.chY) * xform.sy;
            base.sx *= xform.sx; base.sy *= xform.sy;
          }
          childXform = base;
        }
      }
      skip('grouped shapes (flattened)');
      for (const child of xmlChildEls(node)) {
        if (child.local === 'nvGrpSpPr' || child.local === 'grpSpPr') continue;
        await convertShape(child, slide, slidePart, slideRels, childXform, depth + 1);
      }
      return;
    }
    if (node.local === 'sp' || node.local === 'cxnSp') {
      const nvPr = pptxFindAll(node, 'nvPr')[0];
      const ph = nvPr && pptxChild(nvPr, 'ph');
      const phType = ph ? (pptxAttr(ph, 'type') || 'body') : null;
      if (phType && ['dt', 'ftr', 'sldNum', 'hdr'].includes(phType)) return;
      const spPr = pptxChild(node, 'spPr');
      const g = apply(geomOf(spPr)) ||
        { x: 80, y: 80, w: 400, h: 120, flipX:false, flipY:false };
      const geom = spPr && pptxChild(spPr, 'prstGeom');
      const prst = geom ? (pptxAttr(geom, 'prst') || 'rect') : 'rect';
      const fill = fillColorOf(spPr, '#7d3c98');
      const line = lineOf(spPr, fill || '#7d3c98');
      const txBody = pptxChild(node, 'txBody');
      const text = txBody ? textFromTxBody(txBody, phType) : null;
      const hasText = text && text.text.trim();
      if (node.local === 'cxnSp' || prst === 'line') {
        push({ type:'shape', shape: line.arrow ? 'arrow' : 'line',
          x: g.x, y: g.y, w: g.w, h: g.h, flipX: g.flipX, flipY: g.flipY,
          fill: line.color, stroke: line.color,
          strokeWidth: Math.max(1, line.width || 3) });
        if (hasText) push(Object.assign({ type:'text' }, g, text));
        return;
      }
      const shapeKind = (prst === 'ellipse' || prst === 'oval') ? 'ellipse'
        : 'rect';
      if (!['rect', 'roundRect', 'ellipse', 'oval'].includes(prst))
        skip('shape "' + prst + '" approximated as ' + shapeKind);
      const cNvSpPr = pptxFindAll(node, 'cNvSpPr')[0];
      const isTextBox = phType || (cNvSpPr && pptxAttr(cNvSpPr, 'txBox') === '1') ||
        fill === null;
      if (hasText && isTextBox) {
        push(Object.assign({ type:'text' }, g, text));
      } else {
        push({ type:'shape', shape: shapeKind, x: g.x, y: g.y, w: g.w,
          h: g.h, fill: fill || '#ffffff', stroke: line.color,
          strokeWidth: line.width });
        if (hasText) {
          push(Object.assign({ type:'text' }, g, text));
          skip('text inside shapes (kept as separate text box)');
        }
      }
      return;
    }
    if (node.local === 'pic') {
      if (pptxFindAll(node, 'videoFile').length ||
          pptxFindAll(node, 'audioFile').length)
        skip('video/audio media (poster image kept)');
      const blip = pptxFindAll(node, 'blip')[0];
      const rid = blip && (pptxAttr(blip, 'r:embed') || pptxAttr(blip, 'embed'));
      const target = relTarget(slidePart, slideRels, rid, 'image');
      const g = apply(geomOf(pptxChild(node, 'spPr'))) ||
        { x: 280, y: 120, w: 400, h: 300 };
      if (!target) return;
      const ext = (target.split('.').pop() as string).toLowerCase();
      const mime = EXT_IMAGE_MIME[ext];
      if (!mime || !validImageSrc('data:' + mime + ';base64,AA==')) {
        skip('unsupported image type .' + ext);
        return;
      }
      const data = await readPart(target, PPTX_LIMITS.imageBytes);
      if (!data) { skip('oversized image'); return; }
      const magic = ({ 'image/png':[0x89,0x50], 'image/jpeg':[0xFF,0xD8],
        'image/gif':[0x47,0x49], 'image/bmp':[0x42,0x4D] } as Record<string, number[]>)[mime];
      if (magic && (data[0] !== magic[0] || data[1] !== magic[1])) {
        skip('image with mismatched content (.' + ext + ')');
        return;
      }
      const cNvPr = pptxFindAll(node, 'cNvPr')[0];
      push({ type:'image', src:'data:' + mime + ';base64,' + bytesToBase64(data),
        alt: (cNvPr && pptxAttr(cNvPr, 'descr')) || '',
        x: g.x, y: g.y, w: g.w, h: g.h });
      return;
    }
    if (node.local === 'graphicFrame') {
      const g = apply(geomOf(node)) ||
        { x: 130, y: 150, w: 700, h: 300, flipX:false, flipY:false };
      const graphicData = pptxFindAll(node, 'graphicData')[0];
      const uri = graphicData ? (pptxAttr(graphicData, 'uri') || '') : '';
      if (uri.endsWith('/table')) {
        const tbl = pptxFindAll(node, 'tbl')[0];
        const allRows = tbl ? xmlChildEls(tbl, 'tr') : [];
        if (allRows.length > 20 ||
            allRows.some(tr => xmlChildEls(tr, 'tc').length > 10))
          skip('table truncated to 20 rows x 10 columns');
        const rows = tbl ? allRows.slice(0, 20).map(tr =>
          xmlChildEls(tr, 'tc').slice(0, 10).map(tc => {
            const tb = pptxChild(tc, 'txBody');
            return tb ? capText(xmlChildEls(tb, 'p')
              .map(p => pptxTextOf(p)).join('\n')) : '';
          })) : [];
        if (rows.length) {
          const firstTc = pptxFindAll(tbl as XmlNode, 'tc')[0];
          const tcPr = firstTc && pptxChild(firstTc, 'tcPr');
          const headFill = tcPr ? fillColorOf(tcPr, '#7d3c98') : '#7d3c98';
          push({ type:'table', x: g.x, y: g.y, w: g.w, h: g.h, rows: rows,
            header: true, headerFill: headFill || '#7d3c98' });
        }
        return;
      }
      if (uri.endsWith('/chart')) {
        const chartRef = pptxFindAll(node, 'chart')[0];
        const rid = chartRef && (pptxAttr(chartRef, 'r:id') ||
          pptxAttr(chartRef, 'id'));
        const target = relTarget(slidePart, slideRels, rid, 'chart');
        let chart: PptxChartData | null = null;
        if (target) {
          try {
            const root = await readXML(target);
            if (root) chart = chartFromXML(root);
          } catch { chart = null; }
        }
        if (chart) {
          push(Object.assign({ type:'chart', x: g.x, y: g.y, w: g.w,
            h: g.h }, chart));
        } else {
          // Honest fallback: keep the chart's data as text rather
          // than dropping it silently.
          skip('chart kept as text (unsupported or unreadable chart part)');
          push({ type:'text', role:'body', x: g.x, y: g.y, w: g.w, h: g.h,
            text:'[Chart: data could not be read from this .pptx]',
            fontSize: 20, bold:false, italic:true, color:'#333333',
            align:'left' });
        }
        return;
      }
      skip('unsupported graphic frame (' + (uri.split('/').pop() || 'unknown') + ')');
      return;
    }
    if (node.local === 'contentPart') { skip('content parts'); return; }
    skip('unsupported element <' + node.tag + '>');
  }

  const sldIdLst = pptxFindAll(pres, 'sldIdLst')[0];
  const sldIds = sldIdLst ? xmlChildEls(sldIdLst, 'sldId') : [];
  if (!sldIds.length) throw new Error('PPTX presentation contains no slides');
  if (sldIds.length > PPTX_LIMITS.slides)
    skip('slides beyond ' + PPTX_LIMITS.slides + ' (only first ' +
      PPTX_LIMITS.slides + ' imported)');
  const slides: PptxSlide[] = [];
  for (const sldId of sldIds.slice(0, PPTX_LIMITS.slides)) {
    const rid = pptxAttr(sldId, 'r:id') || pptxAttr(sldId, 'id');
    const slidePart = relTarget(mainPartName, presRels, rid, 'slide');
    if (!slidePart) continue;
    let root: XmlNode | null;
    try { root = await readXML(slidePart); }
    catch { skip('unreadable slide part ' + slidePart); continue; }
    if (!root) { skip('oversized slide part ' + slidePart); continue; }
    const slideRels = await relsFor(slidePart);
    const slide: PptxSlide = { id: uid('slide'), name: '', background: null,
      notes: '', transition: null, elements: [] };
    const bg = pptxFindAll(root, 'bg')[0];
    if (bg) {
      const bgPr = pptxChild(bg, 'bgPr');
      const col = bgPr ? fillColorOf(bgPr, null) : null;
      if (col) slide.background = col;
    }
    const transition = pptxChild(root, 'transition');
    if (transition) {
      const kind = xmlChildEls(transition)[0];
      const map: Record<string, string> = { fade:'fade', push:'push', wipe:'wipe' };
      if (kind && map[kind.local as string]) {
        const effect = kind.local === 'fade' &&
            pptxAttr(kind, 'thruBlk') === '1' ? 'dissolve' : map[kind.local as string] as string;
        slide.transition = { effect: effect, duration: 500 };
      }
      else if (kind) skip('unsupported slide transition "' + kind.local + '"');
    }
    slide._pptxIds = new Map();
    const spTree = pptxFindAll(root, 'spTree')[0];
    if (spTree) {
      for (const child of xmlChildEls(spTree)) {
        if (child.local === 'nvGrpSpPr' || child.local === 'grpSpPr') continue;
        if (slide.elements.length >= PPTX_LIMITS.elementsPerSlide) {
          skip('elements beyond ' + PPTX_LIMITS.elementsPerSlide + ' per slide');
          break;
        }
        await convertShape(child, slide, slidePart, slideRels, null, 0);
      }
    }
    /* Entrance animations: preset timing the model can hold
       (appear/fly-in/fade/zoom; IDs verified against
       LibreOffice). Other presets/classes are reported. */
    const timing = pptxChild(root, 'timing');
    if (timing) {
      const presetMap: Record<number, string> = { 1: 'appear', 2: 'fly-in', 7: 'fly-in',
                          10: 'fade', 23: 'zoom' };
      let order = 0;
      for (const cTn of pptxFindAll(timing, 'cTn')) {
        const presetId = pptxAttr(cTn, 'presetID');
        if (presetId === null || presetId === undefined) continue;
        const presetClass = pptxAttr(cTn, 'presetClass') || 'entr';
        const effect = presetClass === 'entr'
          ? presetMap[parseInt(presetId, 10)] : null;
        if (!effect) {
          skip('unsupported animation preset ' + presetId +
            ' (' + presetClass + ')');
          continue;
        }
        const spTgt = pptxFindAll(cTn, 'spTgt')[0];
        const el = spTgt && (slide._pptxIds as Map<string, SlideElement>)
          .get(pptxAttr(spTgt, 'spid') as string);
        if (!el) {
          skip('animation on unsupported element');
          continue;
        }
        const nodeType = pptxAttr(cTn, 'nodeType') || '';
        el.anim = { effect: effect,
          trigger: nodeType === 'withEffect' ? 'withPrevious'
            : nodeType === 'afterEffect' ? 'afterPrevious' : 'click',
          order: order++,
          duration: clampNum(pptxAttr(cTn, 'dur'), 0, 10000, 600) };
      }
    }
    delete slide._pptxIds;
    // Speaker notes via the slide's notesSlide relationship.
    for (const rel of slideRels.values()) {
      if (!rel.type.endsWith('/notesSlide')) continue;
      if (rel.external) { skip('notes (external, not fetched)'); break; }
      const notesPart = pptxResolveTarget(slidePart, rel.target);
      if (!notesPart || !entries.has(notesPart)) break;
      try {
        const notesRoot = await readXML(notesPart);
        if (notesRoot) {
          const texts: string[] = [];
          for (const sp of pptxFindAll(notesRoot, 'sp')) {
            const nvPr = pptxFindAll(sp, 'nvPr')[0];
            const ph = nvPr && pptxChild(nvPr, 'ph');
            const phType = ph ? pptxAttr(ph, 'type') : null;
            if (phType && phType !== 'body') continue;
            const tb = pptxChild(sp, 'txBody');
            if (!tb) continue;
            const t = xmlChildEls(tb, 'p').map(p => pptxTextOf(p)).join('\n');
            if (t.trim()) texts.push(t);
          }
          slide.notes = capText(texts.join('\n'));
        }
      } catch { skip('unreadable speaker notes'); }
      break;
    }
    slides.push(slide);
  }
  if (!slides.length)
    throw new Error('PPTX presentation contains no readable slides');
  let title = 'Imported presentation';
  const corePart = entries.has('docProps/core.xml') ? 'docProps/core.xml' : null;
  if (corePart) {
    try {
      const core = await readXML(corePart);
      const t = core && pptxFindAll(core, 'title')[0];
      if (t && pptxTextOf(t).trim()) title = pptxTextOf(t).trim();
    } catch { /* title is optional */ }
  }
  if (title === 'Imported presentation' && slides[0]) {
    const firstTitle = (slides[0] as PptxSlide).elements
      .find(e => e.type === 'text' && e.role === 'title');
    if (firstTitle && (firstTitle.text as string).trim())
      title = ((firstTitle.text as string).split('\n')[0] as string).trim();
  }
  const imported = normalizeDeck({ format:'jslides', version:1,
    title: title, theme:'light', slides: slides });
  return { deck: imported, skipped: skipped };
}

/* ============================================================
   Rendering (browser only; guarded so Node can load the core).
   ============================================================ */
const hasDOM = typeof document !== 'undefined' && !!document.getElementById;
let svgSeq = 0;
function el(tag: string, className?: string | null, text?: unknown): ElControl {
  const n = document.createElement(tag) as ElControl;
  if (className) n.className = className;
  if (text != null) n.textContent = text as string;
  return n;
}
function slideBackgroundCSS(slide: Slide, theme: Theme) {
  if (slide.background) return slide.background;
  if (theme.bg2)
    return 'linear-gradient(' + theme.angle + 'deg,' + theme.bg + ',' + theme.bg2 + ')';
  return theme.bg;
}
/* Chart as inline SVG built with createElementNS + textContent
   (no innerHTML, so user labels can never become markup). The
   viewBox is the element's logical size, so the same drawing
   serves thumbnail, stage, present mode and print. */
function renderChartSVG(node: SlideElement) {
  const NS = 'http://www.w3.org/2000/svg';
  const W = Math.max(40, node.w), H = Math.max(40, node.h);
  const fs = clampNum(node.fontSize, 10, 48, 20);
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', node.title || 'Chart');
  function mk(tag: string, attrs: Record<string, unknown>, text?: unknown) {
    const n = document.createElementNS(NS, tag);
    for (const k of Object.keys(attrs || {})) n.setAttribute(k, String(attrs[k]));
    if (text != null) n.textContent = text as string;
    svg.appendChild(n);
    return n;
  }
  function label(x: number, y: number, text: unknown, anchor?: string, size?: number, bold?: boolean, fill?: string) {
    return mk('text', { x: x, y: y, 'text-anchor': anchor || 'middle',
      'font-size': size || fs, 'font-family': 'sans-serif',
      'font-weight': bold ? 'bold' : 'normal',
      fill: fill || node.color as string }, text);
  }
  function trunc(text: unknown, maxChars: number): string {
    const s = String(text);
    return s.length > maxChars && maxChars > 3
      ? s.slice(0, maxChars - 1) + '…' : s;
  }
  mk('rect', { x: 0, y: 0, width: W, height: H, fill: node.fill });
  let top = 8;
  if (node.title) {
    label(W / 2, top + fs * 1.25, trunc(node.title, Math.floor(W / (fs * 0.62))),
      'middle', fs * 1.25, true);
    top += fs * 1.25 + 10;
  }
  // Legend: categories for pie, series (when more than one) else.
  const categories = node.categories as string[];
  const series = node.series as ChartSeries[];
  const legend: { name: string; color: string }[] = node.chartType === 'pie'
    ? categories.map((c, i) => ({ name: c,
        color: CHART_COLORS[i % CHART_COLORS.length] as string }))
    : (series.length > 1
        ? series.map(s => ({ name: s.name, color: s.color })) : []);
  if (legend.length) {
    let lx = 14, ly = top;
    for (const item of legend) {
      const name = trunc(item.name, 24);
      const itemW = 20 + name.length * fs * 0.62 + 16;
      if (lx + itemW > W - 8 && lx > 14) { lx = 14; ly += fs + 8; }
      mk('rect', { x: lx, y: ly, width: fs * 0.8, height: fs * 0.8,
        fill: item.color });
      label(lx + fs * 0.8 + 6, ly + fs * 0.8, name, 'start');
      lx += itemW;
    }
    top = ly + fs + 12;
  }
  if (node.chartType === 'pie') {
    const values = (series[0] as ChartSeries).values.map(v => Math.max(0, v));
    const total = values.reduce((a, b) => a + b, 0);
    const cx = W / 2, cy = top + (H - top) / 2;
    const r = Math.max(10, Math.min(W, H - top) / 2 - 8);
    if (!(total > 0)) {
      label(cx, cy, 'No data', 'middle', fs, false);
      return svg;
    }
    let angle = -Math.PI / 2;
    values.forEach((v, i) => {
      if (!(v > 0)) return;
      const frac = v / total, sweep = frac * Math.PI * 2;
      const color = CHART_COLORS[i % CHART_COLORS.length] as string;
      if (frac >= 0.9999) {
        mk('circle', { cx: cx, cy: cy, r: r, fill: color });
      } else {
        const x1 = cx + r * Math.cos(angle), y1 = cy + r * Math.sin(angle);
        const x2 = cx + r * Math.cos(angle + sweep);
        const y2 = cy + r * Math.sin(angle + sweep);
        mk('path', { d: 'M ' + cx + ' ' + cy + ' L ' + x1.toFixed(2) + ' ' +
            y1.toFixed(2) + ' A ' + r + ' ' + r + ' 0 ' +
            (sweep > Math.PI ? 1 : 0) + ' 1 ' + x2.toFixed(2) + ' ' +
            y2.toFixed(2) + ' Z',
          fill: color, stroke: node.fill, 'stroke-width': 2 });
      }
      if (frac >= 0.07) {
        const mid = angle + sweep / 2;
        label(cx + r * 0.65 * Math.cos(mid), cy + r * 0.65 * Math.sin(mid) + fs * 0.35,
          Math.round(frac * 100) + '%', 'middle', fs * 0.95, true, '#ffffff');
      }
      angle += sweep;
    });
    return svg;
  }
  // Bar / line share axes. Domain always includes zero so bars
  // and negative values read honestly.
  let minV = 0, maxV = 0;
  for (const s of series)
    for (const v of s.values) { minV = Math.min(minV, v); maxV = Math.max(maxV, v); }
  if (maxV === minV) maxV = minV + 1;
  // Nice axis step (1/2/2.5/5 x 10^k, about four intervals).
  const rawStep = (maxV - minV) / 4;
  const mag = Math.pow(10, Math.floor(Math.log(rawStep) / Math.LN10));
  const norm = rawStep / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5
    : norm <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(minV / step) * step;
  let hi = Math.ceil(maxV / step) * step;
  if (hi === lo) hi = lo + step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(v);
  const tickLabels = ticks.map(formatChartNumber);
  const plotL = Math.max(44,
    Math.max.apply(null, tickLabels.map(t => t.length)) * fs * 0.62 + 14);
  const plotR = W - 16, plotT = top + 4, plotB = H - fs - 16;
  const y = (v: number) => plotB - (v - lo) / (hi - lo) * (plotB - plotT);
  for (let i = 0; i < ticks.length; i++) {
    const ty = y(ticks[i] as number);
    mk('line', { x1: plotL, y1: ty, x2: plotR, y2: ty,
      stroke: node.color, 'stroke-opacity': 0.18, 'stroke-width': 1 });
    label(plotL - 8, ty + fs * 0.35, tickLabels[i] as string, 'end', fs * 0.9);
  }
  const zeroY = y(0);
  mk('line', { x1: plotL, y1: plotT, x2: plotL, y2: plotB,
    stroke: node.color, 'stroke-opacity': 0.55, 'stroke-width': 1.5 });
  mk('line', { x1: plotL, y1: zeroY, x2: plotR, y2: zeroY,
    stroke: node.color, 'stroke-opacity': 0.55, 'stroke-width': 1.5 });
  const n = categories.length;
  const slot = (plotR - plotL) / Math.max(1, n);
  categories.forEach((cat, i) => {
    const t = label(plotL + slot * (i + 0.5), plotB + fs + 4,
      trunc(cat, Math.max(3, Math.floor(slot / (fs * 0.6)))),
      'middle', fs * 0.95);
    const tip = document.createElementNS(NS, 'title');
    tip.textContent = cat;
    t.appendChild(tip);
  });
  if (node.chartType === 'line') {
    for (const s of series) {
      const pts = s.values.map((v, i) =>
        (plotL + slot * (i + 0.5)).toFixed(2) + ',' + y(v).toFixed(2)).join(' ');
      mk('polyline', { points: pts, fill: 'none', stroke: s.color,
        'stroke-width': Math.max(2, fs / 7),
        'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
      s.values.forEach((v, i) => {
        mk('circle', { cx: plotL + slot * (i + 0.5), cy: y(v),
          r: Math.max(3, fs / 6), fill: s.color,
          stroke: node.fill, 'stroke-width': 1.5 });
      });
    }
  } else {  // grouped bars
    const groupW = slot * 0.72, barW = groupW / series.length;
    series.forEach((s, si) => {
      s.values.forEach((v, i) => {
        const vy = y(v);
        mk('rect', { x: plotL + slot * i + (slot - groupW) / 2 + barW * si,
          y: Math.min(vy, zeroY), width: Math.max(1, barW - 2),
          height: Math.abs(zeroY - vy), fill: s.color });
      });
    });
  }
  return svg;
}
function renderElement(node: SlideElement, interactive: boolean, scale?: number | null, animState?: AnimState | null) {
  const wrap = el('div', 'el');
  wrap.dataset.id = node.id;
  wrap.style.left = (node.x / SLIDE_W * 100) + '%';
  wrap.style.top = (node.y / SLIDE_H * 100) + '%';
  wrap.style.width = (node.w / SLIDE_W * 100) + '%';
  wrap.style.height = (node.h / SLIDE_H * 100) + '%';
  if (interactive && node.id === selectedId) wrap.classList.add('selected');
  if (animState && node.anim) {
    if (!animState.revealed.has(node.id)) wrap.classList.add('anim-hidden');
    else if (animState.justRevealed.has(node.id) && node.anim.effect !== 'appear')
      wrap.classList.add('anim-play-' + node.anim.effect);
  }
  if (node.type === 'table') {
    wrap.classList.add('el-table');
    wrap.style.fontSize = Math.max(6, Math.round((node.fontSize as number) * (scale || 0.6))) + 'px';
    if (!scale) wrap.style.fontSize = ((node.fontSize as number) / 9.6) + 'cqw';
    const table = el('table');
    (node.rows as string[][]).forEach((row, r) => {
      const tr = el('tr');
      for (const cell of row) {
        const td = el(node.header && r === 0 ? 'th' : 'td', null, cell);
        td.style.background = ((node.header && r === 0) ? node.headerFill : node.fill) as string;
        td.style.color = ((node.header && r === 0) ? '#ffffff' : node.color) as string;
        tr.appendChild(td);
      }
      table.appendChild(tr);
    });
    wrap.appendChild(table);
  } else if (node.type === 'text') {
    wrap.classList.add('el-text');
    /* px first (thumbnail scale, or a stage-sized fallback),
       then cqw for browsers that support container units;
       browsers without cqw keep the px size instead of
       inheriting full-size text into a small thumbnail. */
    wrap.style.fontSize = Math.max(6, Math.round((node.fontSize as number) * (scale || 0.6))) + 'px';
    if (!scale) wrap.style.fontSize = ((node.fontSize as number) / 9.6) + 'cqw';
    wrap.style.fontWeight = node.bold ? 'bold' : 'normal';
    wrap.style.fontStyle = node.italic ? 'italic' : 'normal';
    wrap.style.color = node.color as string;
    wrap.style.textAlign = node.align as string;
    wrap.textContent = node.text as string;
  } else if (node.type === 'image') {
    wrap.classList.add('el-image');
    const img = el('img');
    img.src = sanitizeImageSrc(node.src);  // validated data: URI only
    img.alt = node.alt || '';
    img.draggable = false;
    wrap.appendChild(img);
  } else if (node.type === 'chart') {
    wrap.classList.add('el-chart');
    wrap.style.background = node.fill as string;
    wrap.appendChild(renderChartSVG(node));
  } else if (node.shape === 'line' || node.shape === 'arrow') {
    wrap.classList.add('el-shape');
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + node.w + ' ' + node.h);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.style.width = '100%'; svg.style.height = '100%'; svg.style.overflow = 'visible';
    let markerUrl = '';
    if (node.shape === 'arrow') {
      const defs = document.createElementNS(NS, 'defs');
      const marker = document.createElementNS(NS, 'marker');
      const mid = 'arrowhead-' + (++svgSeq);
      marker.setAttribute('id', mid);
      marker.setAttribute('viewBox', '0 0 10 10');
      marker.setAttribute('refX', '8'); marker.setAttribute('refY', '5');
      marker.setAttribute('markerWidth', '6'); marker.setAttribute('markerHeight', '6');
      marker.setAttribute('orient', 'auto-start-reverse');
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', 'M 0 0 L 10 5 L 0 10 z');
      path.setAttribute('fill', node.stroke as string);
      marker.appendChild(path); defs.appendChild(marker); svg.appendChild(defs);
      markerUrl = 'url(#' + mid + ')';
    }
    const line = document.createElementNS(NS, 'line');
    line.setAttribute('x1', String(node.flipX ? node.w : 0));
    line.setAttribute('y1', String(node.flipY ? node.h : 0));
    line.setAttribute('x2', String(node.flipX ? 0 : node.w));
    line.setAttribute('y2', String(node.flipY ? 0 : node.h));
    line.setAttribute('stroke', node.stroke as string);
    line.setAttribute('stroke-width', String(node.strokeWidth));
    line.setAttribute('vector-effect', 'non-scaling-stroke');
    if (node.shape === 'arrow') line.setAttribute('marker-end', markerUrl);
    svg.appendChild(line);
    wrap.appendChild(svg);
  } else {
    wrap.classList.add('el-shape');
    wrap.style.background = node.fill as string;
    wrap.style.border = Math.max(1, Math.round((node.strokeWidth as number) * (scale || 0.6))) + 'px solid ' + node.stroke;
    if (!scale) wrap.style.border = ((node.strokeWidth as number) / 9.6) + 'cqw solid ' + node.stroke;
    if (node.shape === 'ellipse') wrap.style.borderRadius = '50%';
    else wrap.style.borderRadius = scale ? '2px' : '0.6cqw';
  }
  if (interactive && node.id === selectedId) {
    const handle = el('div', 'resize-handle');
    handle.dataset.resize = '1';
    wrap.appendChild(handle);
  }
  return wrap;
}
function renderSlideSurface(slide: Slide, interactive: boolean, scale?: number | null, animState?: AnimState | null) {
  const surface = el('div', 'slide-surface');
  surface.style.background = slideBackgroundCSS(slide, themeById(deck.theme));
  for (const node of slide.elements)
    surface.appendChild(renderElement(node, interactive, scale, animState));
  return surface;
}
function updateChrome() {
  if (!hasDOM) return;
  const dot = document.getElementById('dirtyDot');
  if (dot) dot.style.visibility = dirty ? 'visible' : 'hidden';
  const counter = document.getElementById('slideCounter');
  if (counter) counter.textContent = 'Slide ' + (currentSlide + 1) + ' of ' + deck.slides.length;
  const msg = document.getElementById('statusMsg');
  if (msg) msg.textContent = statusMessage;
  const undoBtn: LenaControl = document.getElementById('btnUndo') as LenaControl;
  const redoBtn: LenaControl = document.getElementById('btnRedo') as LenaControl;
  if (undoBtn) undoBtn.disabled = !undoStack.length;
  if (redoBtn) redoBtn.disabled = !redoStack.length;
  document.title = (dirty ? '● ' : '') + deck.title + ' — Slides';
}
function renderAll() {
  if (!hasDOM || !document.getElementById('slideList')) { updateChrome(); return; }
  // thumbnails
  const list = document.getElementById('slideList') as LenaControl;
  list.textContent = '';
  deck.slides.forEach((slide, i) => {
    const thumb = el('div', 'thumb' + (i === currentSlide ? ' selected' : ''));
    thumb.appendChild(renderSlideSurface(slide, false, 168 / 960));
    const label = el('div', 'thumb-label');
    label.appendChild(el('span', null, (i + 1) + '. ' + slideTitle(slide)));
    thumb.appendChild(label);
    thumb.addEventListener('click', () => {
      currentSlide = i; selectedId = null; renderAll();
    });
    list.appendChild(thumb);
  });
  const selThumb = list.children[currentSlide];
  if (selThumb && selThumb.scrollIntoView) selThumb.scrollIntoView({ block:'nearest' });
  // stage
  const holder = document.getElementById('stageHolder') as LenaControl;
  holder.textContent = '';
  const surface = renderSlideSurface(current(), true);
  surface.id = 'stageSurface';
  holder.appendChild(surface);
  attachStageHandlers(surface);
  // notes + title + theme (don't clobber while typing)
  const notes: LenaControl = document.getElementById('notesText') as LenaControl;
  if (document.activeElement !== notes) notes.value = current().notes;
  const titleInput: LenaControl = document.getElementById('deckTitle') as LenaControl;
  if (document.activeElement !== titleInput) titleInput.value = deck.title;
  (document.getElementById('themeSelect') as LenaControl).value = deck.theme;
  const bg: LenaControl = document.getElementById('bgColor') as LenaControl;
  bg.value = current().background || themeById(deck.theme).bg;
  renderProps();
  updateChrome();
}
function renderProps() {
  const panel = document.getElementById('propsPanel') as LenaControl | null;
  if (!panel) return;
  panel.textContent = '';
  const node = selectedElement();
  panel.appendChild(el('h3', null, node ? 'Selected: ' + node.type +
    (node.type === 'shape' ? ' (' + node.shape + ')' : node.type === 'text' ? ' (' + node.role + ')'
      : node.type === 'chart' ? ' (' + node.chartType + ')' : '')
    : 'Nothing selected'));
  if (!node) {
    panel.appendChild(el('div', 'hint',
      'Tap or click an element to select it. Drag to move, drag the blue corner to resize. ' +
      'Double-tap or double-click text to edit it. Chart data is edited below when a chart is selected. ' +
      'arrow keys nudge it.'));
    const slide = current();
    if (slide) {
      const r = el('div', 'row'); panel.appendChild(r);
      r.appendChild(el('label', null, 'Slide transition'));
      const sel = el('select');
      for (const fx of TRANSITION_EFFECTS) {
        const o = el('option', null, fx); o.value = fx;
        sel.appendChild(o);
      }
      sel.value = slide.transition ? slide.transition.effect : 'none';
      sel.addEventListener('change', () => {
        pushUndo();
        slide.transition = sel.value === 'none' ? null
          : { effect: sel.value,
              duration: slide.transition
                ? slide.transition.duration : 500 };
        markDirty(); renderAll();
      });
      r.appendChild(sel);
    }
    return;
  }
  const panelEl = panel;
  function row() { const r = el('div', 'row'); panelEl.appendChild(r); return r; }
  function button(parent: LenaControl, label: string, fn: () => void, active?: boolean | null) {
    const b = el('button', active ? 'active' : null, label);
    b.addEventListener('click', fn);
    parent.appendChild(b);
    return b;
  }
  function mutate(fn: (n: SlideElement) => void) {
    pushUndo(); fn(node as SlideElement); markDirty(); renderAll();
  }
  if (node.type === 'text') {
    const ta = el('textarea');
    ta.value = node.text as string;
    ta.addEventListener('change', () => mutate(n => { n.text = ta.value; }));
    panel.appendChild(ta);
    let r = row();
    r.appendChild(el('label', null, 'Size'));
    const size = el('input'); size.type = 'number'; size.min = '8'; size.max = '200';
    size.value = String(node.fontSize);
    size.addEventListener('change', () =>
      mutate(n => { n.fontSize = clampNum(size.value, 8, 200, 28); }));
    r.appendChild(size);
    button(r, 'B', () => mutate(n => { n.bold = !n.bold; }), node.bold);
    button(r, 'I', () => mutate(n => { n.italic = !n.italic; }), node.italic);
    r = row();
    r.appendChild(el('label', null, 'Colour'));
    const col = el('input'); col.type = 'color'; col.value = node.color as string;
    col.addEventListener('change', () => mutate(n => { n.color = col.value; }));
    r.appendChild(col);
    for (const a of ['left','center','right'])
      button(r, (a[0] as string).toUpperCase() + a.slice(1),
        () => mutate(n => { n.align = a; }), node.align === a);
  }
  if (node.type === 'shape') {
    let r = row();
    if (node.shape === 'rect' || node.shape === 'ellipse') {
      r.appendChild(el('label', null, 'Fill'));
      const fill = el('input'); fill.type = 'color'; fill.value = node.fill as string;
      fill.addEventListener('change', () => mutate(n => { n.fill = fill.value; }));
      r.appendChild(fill);
    }
    r.appendChild(el('label', null, 'Line'));
    const stroke = el('input'); stroke.type = 'color'; stroke.value = node.stroke as string;
    stroke.addEventListener('change', () => mutate(n => { n.stroke = stroke.value; }));
    r.appendChild(stroke);
    const width = el('input'); width.type = 'number'; width.min = '0'; width.max = '40';
    width.value = String(node.strokeWidth); width.title = 'Stroke width';
    width.addEventListener('change', () =>
      mutate(n => { n.strokeWidth = clampNum(width.value, 0, 40, 3); }));
    r.appendChild(width);
  }
  if (node.type === 'image') {
    const r = row();
    r.appendChild(el('label', null, 'Alt text'));
    const alt = el('input'); alt.type = 'text'; alt.value = node.alt || '';
    alt.addEventListener('change', () => mutate(n => { n.alt = alt.value; }));
    r.appendChild(alt);
  }
  if (node.type === 'table') {
    const ta = el('textarea');
    ta.value = (node.rows as string[][]).map(r2 => r2.join('\t')).join('\n');
    ta.title = 'Table cells: Tab between columns, Enter for a new row';
    ta.addEventListener('change', () => mutate(n => {
      n.rows = ta.value.split('\n').filter(l => l.length || true)
        .map(l => l.split('\t'));
      const cols = Math.max(...(n.rows as string[][]).map(r2 => r2.length));
      (n.rows as string[][]).forEach(r2 => { while (r2.length < cols) r2.push(''); });
    }));
    panel.appendChild(ta);
    let r2 = row();
    button(r2, node.header ? 'Header row: on' : 'Header row: off',
      () => mutate(n => { n.header = !n.header; }), node.header);
    button(r2, '+ Row', () => mutate(n =>
      (n.rows as string[][]).push(new Array(((n.rows as string[][])[0] as string[]).length).fill(''))));
    button(r2, '+ Col', () => mutate(n => (n.rows as string[][]).forEach(r3 => r3.push(''))));
    r2 = row();
    r2.appendChild(el('label', null, 'Header colour'));
    const hc = el('input'); hc.type = 'color'; hc.value = node.headerFill as string;
    hc.addEventListener('change', () => mutate(n => { n.headerFill = hc.value; }));
    r2.appendChild(hc);
  }
  if (node.type === 'chart') {
    const titleInput = el('input'); titleInput.type = 'text';
    titleInput.value = node.title as string; titleInput.placeholder = 'Chart title';
    titleInput.title = 'Chart title';
    titleInput.addEventListener('change', () =>
      mutate(n => { n.title = titleInput.value; }));
    panel.appendChild(titleInput);
    let r = row();
    r.appendChild(el('label', null, 'Type'));
    const typeSel = el('select');
    for (const t of CHART_TYPES) {
      const o = el('option', null, (t[0] as string).toUpperCase() + t.slice(1));
      o.value = t; typeSel.appendChild(o);
    }
    typeSel.value = node.chartType as string;
    typeSel.addEventListener('change', () =>
      mutate(n => { n.chartType = typeSel.value; }));
    r.appendChild(typeSel);
    r.appendChild(el('label', null, 'Text size'));
    const size = el('input'); size.type = 'number'; size.min = '10'; size.max = '48';
    size.value = String(node.fontSize);
    size.addEventListener('change', () =>
      mutate(n => { n.fontSize = clampNum(size.value, 10, 48, 20); }));
    r.appendChild(size);
    const ta = el('textarea', 'chart-data');
    ta.value = chartDataToTSV(node);
    ta.title = 'Chart data (TSV): header row of series names, then ' +
      'one row per category — label, Tab, value per series';
    ta.addEventListener('change', () => {
      const parsed = parseChartTSV(ta.value);
      if (!parsed) {
        setStatus('Chart data unchanged: need a header row plus ' +
          'at least one category row (Tab between columns)');
        renderAll();
        return;
      }
      const oldColors = (node.series as ChartSeries[]).map(s => s.color);
      mutate(n => {
        n.categories = parsed.categories;
        n.series = parsed.series;
        (n.series as ChartSeries[]).forEach((s, i) => {
          if (oldColors[i]) s.color = oldColors[i] as string;
        });
      });
    });
    panel.appendChild(ta);
    panel.appendChild(el('div', 'hint',
      'Data as TSV (paste from a spreadsheet): first row series names ' +
      'after an empty corner cell, then one row per category — label, ' +
      'Tab, one value per series. Pie uses the first series.'));
    r = row();
    r.appendChild(el('label', null, 'Background'));
    const bg = el('input'); bg.type = 'color'; bg.value = node.fill as string;
    bg.addEventListener('change', () => mutate(n => { n.fill = bg.value; }));
    r.appendChild(bg);
    r.appendChild(el('label', null, 'Text'));
    const fg = el('input'); fg.type = 'color'; fg.value = node.color as string;
    fg.addEventListener('change', () => mutate(n => { n.color = fg.value; }));
    r.appendChild(fg);
  }
  // Animation controls for any element.
  {
    let r2 = row();
    r2.appendChild(el('label', null, 'Animate'));
    const sel = el('select');
    for (const fx of ANIM_EFFECTS) {
      const o = el('option', null, fx); o.value = fx; sel.appendChild(o);
    }
    sel.value = node.anim ? node.anim.effect : 'none';
    sel.addEventListener('change', () => mutate(n => {
      n.anim = sel.value === 'none' ? null : Object.assign(
        { trigger:'click', order: current().elements.filter(e => e.anim).length, duration:600 },
        n.anim || {}, { effect: sel.value });
    }));
    r2.appendChild(sel);
    if (node.anim) {
      const trig = el('select');
      for (const t of ANIM_TRIGGERS) {
        const o = el('option', null, t === 'click' ? 'on click'
          : t === 'withPrevious' ? 'with previous' : 'after previous');
        o.value = t; trig.appendChild(o);
      }
      trig.value = node.anim.trigger;
      trig.addEventListener('change', () => mutate(n => { (n.anim as Anim).trigger = trig.value; }));
      r2.appendChild(trig);
      r2 = row();
      r2.appendChild(el('label', null, 'Order'));
      const ord = el('input'); ord.type = 'number'; ord.min = '0'; ord.max = '999';
      ord.value = String(node.anim.order);
      ord.addEventListener('change', () =>
        mutate(n => { (n.anim as Anim).order = clampNum(ord.value, 0, 999, 0); }));
      r2.appendChild(ord);
      r2.appendChild(el('label', null, 'ms'));
      const dur = el('input'); dur.type = 'number'; dur.min = '0'; dur.max = '10000'; dur.step = '100';
      dur.value = String(node.anim.duration);
      dur.addEventListener('change', () =>
        mutate(n => { (n.anim as Anim).duration = clampNum(dur.value, 0, 10000, 600); }));
      r2.appendChild(dur);
    }
  }
  let r = row();
  r.appendChild(el('label', null, 'Position ' + Math.round(node.x) + ',' + Math.round(node.y) +
    '  size ' + Math.round(node.w) + '×' + Math.round(node.h)));
  r = row();
  button(r, 'Bring forward', () => moveElementZ(node.id, 1));
  button(r, 'Send back', () => moveElementZ(node.id, -1));
  r = row();
  button(r, 'Duplicate', () => duplicateElement(node.id));
  button(r, 'Delete', () => deleteElement(node.id));
}

/* Drag move / resize / inline text edit on the stage. */
function attachStageHandlers(surface: LenaControl & { _lastTapId?: string; _lastTapAt?: number }) {
  surface.addEventListener('pointerdown', ev => {
    const target = (ev.target as LenaControl).closest
      ? (ev.target as LenaControl).closest('.el') as LenaControl | null : null;
    if (!target) { selectedId = null; renderAll(); return; }
    const found = current().elements.find(e => e.id === target.dataset.id);
    if (!found) return;
    const node: SlideElement = found;
    const targetEl: LenaControl = target;
    if (target.getAttribute('contenteditable') === 'true') return; // editing text
    const wasSelected = selectedId === node.id;
    selectedId = node.id;
    const resizing = !!((ev.target as LenaControl).dataset &&
      (ev.target as LenaControl).dataset.resize);
    const rect = surface.getBoundingClientRect();
    const scale = SLIDE_W / rect.width;
    const startX = ev.clientX, startY = ev.clientY;
    const orig = { x: node.x, y: node.y, w: node.w, h: node.h };
    let moved = false, undoPushed = false;
    function onMove(e2: PointerEvent) {
      const dx = (e2.clientX - startX) * scale, dy = (e2.clientY - startY) * scale;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 2) return;
      if (!undoPushed) { pushUndo(); undoPushed = true; }
      moved = true;
      if (resizing) {
        node.w = clampNum(orig.w + dx, 16, SLIDE_W * 1.5, orig.w);
        node.h = clampNum(orig.h + dy, 12, SLIDE_H * 1.5, orig.h);
      } else {
        node.x = clampNum(orig.x + dx, -node.w + 30, SLIDE_W - 30, orig.x);
        node.y = clampNum(orig.y + dy, -node.h + 20, SLIDE_H - 20, orig.y);
      }
      // live-update just this element, full render on release
      targetEl.style.left = (node.x / SLIDE_W * 100) + '%';
      targetEl.style.top = (node.y / SLIDE_H * 100) + '%';
      targetEl.style.width = (node.w / SLIDE_W * 100) + '%';
      targetEl.style.height = (node.h / SLIDE_H * 100) + '%';
    }
    function onUp() {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      if (moved) markDirty();
      renderAll();
      if (!moved && node.type === 'text') {
        const now = Date.now();
        if (surface._lastTapId === node.id && now - (surface._lastTapAt || 0) < 450) {
          surface._lastTapAt = 0;
          const fresh = (surface.querySelector('.el-text[data-id="' + node.id + '"]') ||
            document.querySelector('#stageSurface .el-text[data-id="' + node.id + '"]')) as LenaControl | null;
          if (fresh) fresh.dispatchEvent(new MouseEvent('dblclick', { bubbles:true }));
        } else { surface._lastTapId = node.id; surface._lastTapAt = now; }
      }
    }
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
    try { surface.setPointerCapture(ev.pointerId); } catch {}
    if (!wasSelected) {
      // Do not renderAll() here: it would replace the element being dragged.
      surface.querySelectorAll('.el.selected').forEach(n => n.classList.remove('selected'));
      targetEl.classList.add('selected');
      renderProps();
    }
    ev.preventDefault();
  });
  surface.addEventListener('dblclick', ev => {
    const target = (ev.target as LenaControl).closest
      ? (ev.target as LenaControl).closest('.el-text') as LenaControl | null : null;
    if (!target) return;
    const found = current().elements.find(e => e.id === target.dataset.id);
    if (!found || found.type !== 'text') return;
    const node: SlideElement = found;
    const targetEl: LenaControl = target;
    selectedId = node.id;
    pushUndo();
    targetEl.setAttribute('contenteditable', 'true');
    targetEl.focus();
    document.execCommand &&
      document.execCommand('selectAll', false, null as unknown as string);
    function finish() {
      targetEl.removeEventListener('blur', finish);
      node.text = targetEl.innerText.replace(/\n$/, '');
      targetEl.removeAttribute('contenteditable');
      markDirty(); renderAll();
    }
    targetEl.addEventListener('blur', finish);
  });
}

/* ---------------- present mode ---------------- */
let presenting = false, presentIndex = 0, presentNotesShown = false, presentAnimStep = 0;
function presentAnimState(slide: Slide): AnimState {
  const groups = animationGroups(slide);
  const revealed = new Set<string>(), justRevealed = new Set<string>();
  groups.forEach((g, i) => {
    if (i < presentAnimStep) g.elements.forEach(e => revealed.add(e.id));
    if (i === presentAnimStep - 1) g.elements.forEach(e => justRevealed.add(e.id));
  });
  return { revealed, justRevealed, groups };
}
function initialAnimStep(slide: Slide) {
  const groups = animationGroups(slide);
  return (groups.length && (groups[0] as { auto: boolean }).auto) ? 1 : 0;
}
let lastPresentIndex = -1;
function renderPresent() {
  const holder = document.getElementById('presentHolder') as LenaControl;
  holder.textContent = '';
  const slide = deck.slides[presentIndex] as Slide;
  const surface = renderSlideSurface(slide, false, null,
    presentAnimState(slide));
  const trans = slide.transition;
  if (trans && presentIndex !== lastPresentIndex) {
    surface.classList.add('trans-play-' + trans.effect);
    surface.style.animationDuration = trans.duration + 'ms';
  }
  lastPresentIndex = presentIndex;
  holder.appendChild(surface);
  (document.getElementById('presentCounter') as LenaControl).textContent =
    (presentIndex + 1) + ' / ' + deck.slides.length;
  const notes = document.getElementById('presentNotes') as LenaControl;
  notes.textContent = slide.notes;
  notes.style.display = (presentNotesShown && slide.notes) ? 'block' : 'none';
}
function startPresent() {
  presenting = true; presentIndex = currentSlide; presentNotesShown = false;
  presentAnimStep = initialAnimStep(deck.slides[presentIndex] as Slide);
  const overlay = document.getElementById('presentOverlay') as LenaControl;
  overlay.classList.add('open');
  try { history.pushState({ presenting:true }, ''); } catch {}
  renderPresent();
  if (overlay.requestFullscreen) overlay.requestFullscreen().catch(() => {});
}
function stopPresent() {
  if (!presenting) return;
  presenting = false;
  (document.getElementById('presentOverlay') as LenaControl).classList.remove('open');
  currentSlide = presentIndex;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  renderAll();
}
function presentStep(d: number) {
  const groups = animationGroups(deck.slides[presentIndex] as Slide);
  if (d > 0 && presentAnimStep < groups.length) {
    presentAnimStep++;
  } else if (d < 0 && presentAnimStep > initialAnimStep(deck.slides[presentIndex] as Slide)) {
    presentAnimStep--;
  } else {
    const next = clampNum(presentIndex + d, 0, deck.slides.length - 1, presentIndex);
    if (next !== presentIndex) {
      presentIndex = next;
      presentAnimStep = d > 0 ? initialAnimStep(deck.slides[presentIndex] as Slide)
        : animationGroups(deck.slides[presentIndex] as Slide).length;
    }
  }
  renderPresent();
}

/* ---------------- file IO ---------------- */
function download(filename: string, blob: Blob) {
  if (window.LenaOfficeDownload && LenaOfficeDownload(filename, blob)) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function fileBase() {
  return (deck.title || 'slides').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'slides';
}
async function openFile(file: File) {
  try {
    if (/\.(odp|pptx)$/i.test(file.name) ||
        file.type === PPTX_MIMETYPE || file.type === ODP_MIMETYPE) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const result = (/\.pptx$/i.test(file.name) ||
          file.type === PPTX_MIMETYPE)
        ? await parsePPTX(bytes) : await parseODP(bytes);
      setDeck(result.deck);
      dirty = true;
      setStatus('Imported ' + file.name + ': ' + deck.slides.length + ' slide(s)' +
        (result.skipped.length ? '. Skipped/approximated: ' + result.skipped.join('; ') : ''));
      markDirty();
    } else {
      const text = await file.text();
      setDeck(parseDeck(text));
      dirty = false;
      setStatus('Opened ' + file.name);
      updateChrome();
    }
  } catch (e) {
    setStatus('Could not open ' + file.name + ': ' + (e as Error).message);
  }
}
function buildPrintArea() {
  const area = document.getElementById('printArea') as LenaControl;
  area.textContent = '';
  for (const slide of deck.slides) {
    const page = el('div', 'print-slide');
    page.appendChild(renderSlideSurface(slide, false));
    area.appendChild(page);
  }
}

/* ---------------- init / wiring ---------------- */
function init() {
  const themeSelect = document.getElementById('themeSelect') as LenaControl;
  for (const t of THEMES) {
    const opt = el('option', null, t.name);
    opt.value = t.id;
    themeSelect.appendChild(opt);
  }
  // restore autosave
  if (!TEST_MODE) {
    try {
      const saved = localStorage.getItem(AUTOSAVE_KEY);
      if (saved) {
        deck = parseDeck(saved);
        statusMessage = 'Restored autosaved deck';
      }
    } catch { /* corrupt autosave: start fresh */ }
  }
  const on = (id: string, ev: string, fn: (ev: DomEvent) => void) =>
    (document.getElementById(id) as LenaControl)
      .addEventListener(ev, fn as EventListener);
  on('btnNew', 'click', () => {
    if (dirty && !confirm('Start a new deck? Unsaved changes will be lost (autosave will be replaced).')) return;
    setDeck(createDeck()); dirty = false; setStatus('New deck'); markDirty(); dirty = true; updateChrome();
  });
  on('btnOpen', 'click', () => (document.getElementById('fileInput') as LenaControl).click());
  on('fileInput', 'change', ev => {
    const f = ev.target.files && ev.target.files[0];
    if (f) openFile(f);
    ev.target.value = '';
  });
  on('btnSave', 'click', async () => {
    try {
      const bytes = await buildODP(deck);
      download(fileBase() + '.odp', new Blob([bytes as BlobPart], { type: ODP_MIMETYPE }));
      dirty = false; setStatus('Saved ' + fileBase() + '.odp'); updateChrome();
    } catch (e) { setStatus('ODP save failed: ' + (e as Error).message); }
  });
  on('btnExportPptx', 'click', async () => {
    try {
      const bytes = await buildPPTX(deck);
      download(fileBase() + '.pptx', new Blob([bytes as BlobPart], { type: PPTX_MIMETYPE }));
      setStatus('Exported ' + fileBase() + '.pptx (native format stays .odp)');
    } catch (e) { setStatus('PPTX export failed: ' + (e as Error).message); }
  });
  document.getElementById('btnExportOdp') && on('btnExportOdp', 'click', () => {
    download(fileBase() + '.jslides', new Blob([serializeDeck(deck)], { type:'application/json' }));
    setStatus('Exported ' + fileBase() + '.jslides');
  });
  on('btnPrint', 'click', () => { buildPrintArea(); window.print(); });
  window.addEventListener('beforeprint', buildPrintArea);
  on('btnUndo', 'click', undo);
  on('btnRedo', 'click', redo);
  on('btnAddSlide', 'click', () => addSlide());
  on('btnDupSlide', 'click', () => duplicateSlide());
  on('btnDelSlide', 'click', () => {
    if (deck.slides.length <= 1) { setStatus('A deck needs at least one slide'); return; }
    deleteSlide();
  });
  on('btnSlideUp', 'click', () => moveSlide(currentSlide, currentSlide - 1));
  on('btnSlideDown', 'click', () => moveSlide(currentSlide, currentSlide + 1));
  on('btnAddTitle', 'click', () => addElement(createTextElement('title', themeById(deck.theme))));
  on('btnAddTable', 'click', () => addElement(createTableElement(themeById(deck.theme))));
  on('btnAddChart', 'click', () => addElement(createChartElement(themeById(deck.theme))));
  on('btnAddBody', 'click', () => addElement(createTextElement('body', themeById(deck.theme))));
  ([['btnAddRect','rect'], ['btnAddEllipse','ellipse'],
    ['btnAddLine','line'], ['btnAddArrow','arrow']] as [string, string][])
    .forEach(([id, shape]) =>
      on(id, 'click', () => addElement(createShapeElement(shape, themeById(deck.theme)))));
  on('btnAddImage', 'click', () => (document.getElementById('imageInput') as LenaControl).click());
  on('imageInput', 'change', ev => {
    const file = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result);
      if (!validImageSrc(src)) { setStatus('Unsupported image type: ' + file.type); return; }
      addElement(createImageElement(src, file.name));
      setStatus('Inserted image ' + file.name);
    };
    reader.readAsDataURL(file);
  });
  on('themeSelect', 'change', ev => applyTheme(ev.target.value));
  on('bgColor', 'change', ev => setSlideBackground(ev.target.value));
  on('btnClearBg', 'click', () => setSlideBackground(null));
  on('btnPresent', 'click', startPresent);
  on('deckTitle', 'input', ev => { deck.title = ev.target.value; markDirty(); });
  let notesUndoPushed = false;
  const notes: LenaControl = document.getElementById('notesText') as LenaControl;
  notes.addEventListener('focus', () => { notesUndoPushed = false; });
  notes.addEventListener('input', () => {
    if (!notesUndoPushed) { pushUndo(); notesUndoPushed = true; }
    current().notes = notes.value;
    markDirty();
  });
  (document.getElementById('presentOverlay') as LenaControl)
    .addEventListener('click', () => presentStep(1));
  for (const [id, fn] of [['presentExit', () => stopPresent()],
      ['presentPrev', () => presentStep(-1)], ['presentNext', () => presentStep(1)]] as [string, () => void][]) {
    const b = document.getElementById(id);
    if (b) b.addEventListener('click', ev => { ev.stopPropagation(); fn(); });
  }
  window.addEventListener('popstate', () => { if (presenting) stopPresent(); });
  document.addEventListener('fullscreenchange', () => {
    if (presenting && !document.fullscreenElement) stopPresent();
  });
  document.addEventListener('keydown', ev => {
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    const editing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' ||
      (document.activeElement && document.activeElement.getAttribute &&
       document.activeElement.getAttribute('contenteditable') === 'true');
    if (presenting) {
      if (ev.key === 'Escape') stopPresent();
      else if (['ArrowRight','ArrowDown','PageDown',' '].includes(ev.key)) { presentStep(1); ev.preventDefault(); }
      else if (['ArrowLeft','ArrowUp','PageUp'].includes(ev.key)) { presentStep(-1); ev.preventDefault(); }
      else if (ev.key === 'Home') { presentIndex = 0; renderPresent(); }
      else if (ev.key === 'End') { presentIndex = deck.slides.length - 1; renderPresent(); }
      else if (ev.key === 'n' || ev.key === 'N') { presentNotesShown = !presentNotesShown; renderPresent(); }
      return;
    }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
      ev.shiftKey ? redo() : undo(); ev.preventDefault(); return;
    }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') { redo(); ev.preventDefault(); return; }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') {
      (document.getElementById('btnSave') as LenaControl).click(); ev.preventDefault(); return;
    }
    if (editing) return;
    const node = selectedElement();
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && node) { deleteElement(node.id); ev.preventDefault(); }
    else if (node && ev.key.startsWith('Arrow')) {
      pushUndo();
      const d = ev.shiftKey ? 10 : 1;
      if (ev.key === 'ArrowLeft') node.x -= d;
      if (ev.key === 'ArrowRight') node.x += d;
      if (ev.key === 'ArrowUp') node.y -= d;
      if (ev.key === 'ArrowDown') node.y += d;
      markDirty(); renderAll(); ev.preventDefault();
    }
    else if (ev.key === 'PageDown') { currentSlide = Math.min(currentSlide + 1, deck.slides.length - 1); selectedId = null; renderAll(); }
    else if (ev.key === 'PageUp') { currentSlide = Math.max(currentSlide - 1, 0); selectedId = null; renderAll(); }
  });
  window.addEventListener('beforeunload', ev => {
    if (dirty) { ev.preventDefault(); ev.returnValue = ''; }
  });
  renderAll();
}

(globalThis as Record<string, unknown>).SlidesApp = {
  get deck() { return deck; },
  get currentSlide() { return currentSlide; },
  get dirty() { return dirty; },
  THEMES, SLIDE_W, SLIDE_H, ODP_MIMETYPE,
  createDeck, createSlide, createTextElement, createShapeElement, createImageElement,
  createTableElement, createChartElement, CHART_TYPES, CHART_COLORS,
  normalizeChartData, chartDataToTSV, parseChartTSV, parseChartObjectXml,
  animationGroups, normalizeAnim,
  TRANSITION_EFFECTS, normalizeTransition,
  normalizeDeck, normalizeElement, serializeDeck, parseDeck, slideTitle,
  setDeck, addSlide, duplicateSlide, deleteSlide, moveSlide,
  addElement, deleteElement, duplicateElement, moveElementZ,
  applyTheme, setSlideBackground, undo, redo,
  buildODPEntries, buildODP, buildODPStored, parseODP,
  PPTX_MIMETYPE, PPTX_LIMITS, buildPPTXEntries, buildPPTX, buildPPTXStored, parsePPTX,
  parseXML, crc32, zipStore, zipDeflate, readZipDirectory, extractZipEntry,
  validImageSrc, xmlEscape
};

if (hasDOM && document.getElementById('slideList')) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  if ('serviceWorker' in navigator && !TEST_MODE) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./slides-sw.js')
        .catch(error => console.log('ServiceWorker registration failed:', error));
    });
  }
}
