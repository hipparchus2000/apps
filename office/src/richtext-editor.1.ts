
        'use strict';
        /* ================= Pure helpers (also exposed for tests) ================= */

        // Domain types (type-only, nothing emitted). Untrusted input
        // (files, drafts, BibTeX) enters as unknown / field bags and is
        // normalised into these shapes before use.
        interface CommentReply { author?: string; date?: string; text: string }
        interface Heading { level: number; text: string; id: string }
        interface BibEntry {
            id: string; key: string; type: string; author: string;
            editor: string; title: string; container: string;
            publisher: string; place: string; year: string; volume: string;
            issue: string; pages: string; edition: string; url: string;
            doi: string; isbn: string; accessed: string; note: string;
            [field: string]: string;
        }
        interface Bibliography {
            style: string; scope: string; entries: BibEntry[];
        }
        interface BibFormatOpts {
            style?: string; number?: number; yearSuffix?: string;
        }
        interface HeaderFooter { text: string; align: string }
        interface PageMargins {
            top: number; bottom: number; left: number; right: number;
            [side: string]: number;
        }
        interface PageLayout {
            size: string; orientation: string; margins: PageMargins;
        }
        interface PageSetup {
            layout: PageLayout; header: HeaderFooter; footer: HeaderFooter;
            differentFirstPage: boolean;
            firstHeader: HeaderFooter; firstFooter: HeaderFooter;
        }
        interface LoadedDocument {
            html: string; pageSetup: PageSetup; bibliography: Bibliography;
            bibTeXOnly?: boolean;
        }
        interface PdfFmt {
            bold?: boolean; italic?: boolean; code?: boolean;
            underline?: boolean; strike?: boolean;
            color?: number[] | null; size: number; leading?: number;
        }
        interface PdfNode {
            tag: string; text?: string;
            attrs: Record<string, string>; children: PdfNode[];
        }
        interface PdfRun { text?: string; br?: boolean; img?: PdfNode; fmt: PdfFmt }
        interface PdfTableCell {
            runs: PdfRun[]; header: boolean; colspan: number;
            _lines?: PdfLine[];
        }
        interface PdfTableRow { cells: PdfTableCell[]; header: boolean }
        interface PdfParaBlock {
            type: 'para'; runs: PdfRun[]; size: number; leading: number;
            align: string; indent: number; bullet: string;
            spaceBefore: number; spaceAfter: number; keepNext: boolean;
        }
        type PdfBlock = PdfParaBlock
            | { type: 'pre'; lines: string[]; indent: number }
            | { type: 'image'; node: PdfNode }
            | { type: 'table'; rows: PdfTableRow[]; indent: number }
            | { type: 'hr'; indent: number };
        interface PdfLineItem {
            text: string; fmt: PdfFmt; gap: number; width: number;
        }
        interface PdfLine { items: PdfLineItem[]; width: number }
        interface PdfSegment {
            text: string; fmt: PdfFmt; width: number; x?: number;
        }
        interface PdfImageInfo {
            width: number; height: number; bits: number;
            stream: Uint8Array; filter: string; colorSpace: string;
            decode: string;
        }
        interface PdfSetup {
            size: string; orientation: string; margins: PageMargins;
            header: HeaderFooter; footer: HeaderFooter;
            differentFirstPage: boolean;
            firstHeader: HeaderFooter; firstFooter: HeaderFooter;
        }
        interface PdfLayoutResult {
            pages: string[][]; images: PdfImageInfo[];
            pageW: number; pageH: number;
        }
        interface ZipEntryInput { name: string; data: string | Uint8Array }
        interface ZipEntryPrepared {
            name: string; data: Uint8Array; method: number;
            compressed: Uint8Array;
        }
        interface ZipContents {
            order: string[]; files: Record<string, Uint8Array>;
        }
        interface ZipCentralEntry {
            name: string; method: number; crc: number; compSize: number;
            size: number; localOffset: number;
        }
        interface OdtPicture {
            name: string; data: Uint8Array; mediaType: string;
        }
        interface OdtTracked {
            id: string; kind: string; author: string; date: string;
            deletedHtml: string;
        }
        interface OdtExportCtx {
            fonts: Record<string, number>;
            textStyles: Record<string, string>; textStyleXml: string[];
            paraStyles: Record<string, string>; paraStyleXml: string[];
            listStyleXml: string[]; tableStyleXml: string[];
            cellStyles: Record<string, string>; cellStyleXml: string[];
            pictures: OdtPicture[];
            counters: { T: number; P: number; L: number; Table: number;
                        Cell: number; Image: number };
            tracked: OdtTracked[]; commentSeq: number;
        }
        interface OdtBlockOpts {
            quote?: boolean; baseFmt?: LenaFmt; prefix?: string;
            pre?: boolean;
        }
        interface OdfStyleEntry {
            name: string; family?: string; parent?: string;
            display?: string; masterPage?: string;
            text: Record<string, string>; para: Record<string, string>;
            cell: Record<string, string>;
        }
        interface OdfResolvedStyle {
            text: Record<string, string>; para: Record<string, string>;
            cell: Record<string, string>; names: string[];
        }
        interface OdfListLevel {
            ordered: boolean; format?: string; bullet?: string;
        }
        type OdfStyles = Record<string, OdfStyleEntry>;
        type OdfListStyles = Record<string, Record<number, OdfListLevel>>;
        interface OdfPageLayout {
            name: string; widthMm: number | null; heightMm: number | null;
            orientation: string | null;
            margins: Record<string, number | null>;
        }
        interface OdfMasterPage {
            name: string; display: string; pageLayoutName: string | null;
            next: string | null; header: Element | null;
            footer: Element | null; headerFirst: Element | null;
            footerFirst: Element | null; headerLeft: Element | null;
            footerLeft: Element | null;
        }
        interface OdfAnnotation {
            author: string; date: string; replies: CommentReply[];
            text: string;
        }
        interface OdfChangeRegion {
            kind: string; author: string; date: string; deletedText: string;
        }
        interface DocxImageSize { width: number; height: number }
        interface DocxRel {
            id: string; type: string; target: string; external: boolean;
        }
        interface DocxExportCtx {
            nextRel: number; rels: DocxRel[]; media: ZipEntryInput[];
            imageExts: Record<string, number>; imageCount: number;
            mediaCount: number; imageBytes: number;
            linkIds: Record<string, string>; linkCount: number;
        }
        interface DocxRunState {
            b: number; i: number; u: number; s: number;
            [key: string]: number;
        }
        interface DocxImportCtx {
            zip: ZipContents;
            rels: Record<string, { type: string; target: string;
                                   external: boolean }>;
            imageCount: number; imageBytes: number; linkCount: number;
            numFmts: Record<string, string>;
            skipped: { images: number; svg: number;
                       externalImages: number; links: number;
                       styles: number; numbering: number;
                       tableCells: number; textBoxes: number };
        }

        function escapeHTML(s: unknown) {
            return String(s == null ? '' : s)
                .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
        }

        // True if a URL is safe to keep in href/src. Strips whitespace/control
        // characters first so "java\tscript:" style smuggling is caught.
        function isSafeUrl(url: unknown, isImage?: boolean) {
            if (typeof url !== 'string') return false;
            var cleaned = url.replace(/[\u0000-\u0020\u007f]/g, '');
            if (!cleaned) return false;
            if (/^(javascript|vbscript|livescript|mocha):/i.test(cleaned)) return false;
            if (/^data:/i.test(cleaned)) {
                return !!isImage && /^data:image\/(png|jpe?g|gif|webp|bmp|avif);/i.test(cleaned);
            }
            var scheme = cleaned.match(/^([a-z][a-z0-9+.-]*):/i);
            if (!scheme) return true; // relative URL, fragment, query
            var allowed = isImage ? ['http', 'https'] : ['http', 'https', 'mailto', 'tel'];
            return allowed.indexOf(scheme[1].toLowerCase()) !== -1;
        }

        // Image src sink guard: only URLs isSafeUrl accepts for images
        // (raster data:, http/https, relative); anything else becomes
        // '' so the img error path runs instead of loading it.
        function sanitizeImageSrc(src: unknown): string {
            return isSafeUrl(src, true) ? String(src) : '';
        }

        var ALLOWED_TAGS: Record<string, number> = {
            P:1, DIV:1, BR:1, SPAN:1, B:1, STRONG:1, I:1, EM:1, U:1, S:1, STRIKE:1,
            SUB:1, SUP:1, H1:1, H2:1, H3:1, H4:1, H5:1, H6:1, BLOCKQUOTE:1, PRE:1,
            CODE:1, UL:1, OL:1, LI:1, A:1, IMG:1, TABLE:1, THEAD:1, TBODY:1, INS:1, DEL:1,
            TFOOT:1, TR:1, TD:1, TH:1, HR:1, FONT:1, MARK:1, SMALL:1
        };
        // Dropped together with their contents.
        var DROP_TAGS: Record<string, number> = {
            SCRIPT:1, STYLE:1, IFRAME:1, OBJECT:1, EMBED:1, FORM:1, INPUT:1,
            BUTTON:1, TEXTAREA:1, SELECT:1, LINK:1, META:1, TITLE:1, NOSCRIPT:1,
            SVG:1, MATH:1, VIDEO:1, AUDIO:1, SOURCE:1, CANVAS:1, FRAME:1,
            FRAMESET:1, BASE:1, APPLET:1, TEMPLATE:1
        };
        var ALLOWED_CLASSES: Record<string, number> = { 'checklist':1, 'checked':1, 'check-box':1,
            'track-ins':1, 'track-del':1, 'comment':1,
            'toc':1, 'toc-title':1, 'toc-1':1, 'toc-2':1, 'toc-3':1,
            'citation':1, 'bibliography':1, 'bibliography-title':1,
            'bibliography-entry':1, 'bibliography-empty':1 };
        var ALLOWED_STYLE_PROPS: Record<string, number> = {
            'color':1, 'background-color':1, 'font-family':1, 'font-size':1,
            'font-weight':1, 'font-style':1, 'text-decoration':1,
            'text-decoration-line':1, 'text-align':1, 'margin-left':1,
            'vertical-align':1
        };

        function sanitiseStyle(style: unknown) {
            var out: string[] = [];
            String(style).split(';').forEach(function (decl) {
                var idx = decl.indexOf(':');
                if (idx === -1) return;
                var prop = decl.slice(0, idx).trim().toLowerCase();
                var value = decl.slice(idx + 1).trim();
                if (!ALLOWED_STYLE_PROPS[prop]) return;
                if (/url\s*\(|expression|javascript:|[<>{}\\]/i.test(value)) return;
                out.push(prop + ': ' + value);
            });
            return out.join('; ');
        }

        function sanitiseAttributes(el: Element) {
            var tag = el.tagName.toUpperCase();
            Array.prototype.slice.call(el.attributes).forEach(function (attr: Attr) {
                var name = attr.name.toLowerCase();
                var value = attr.value;
                var keep = false;
                if (name === 'style') {
                    var clean = sanitiseStyle(value);
                    if (clean) { el.setAttribute('style', clean); keep = true; }
                } else if (name === 'class') {
                    var classes = value.split(/\s+/).filter(function (c) { return ALLOWED_CLASSES[c]; });
                    if (classes.length) { el.setAttribute('class', classes.join(' ')); keep = true; }
                } else if (tag === 'A' && name === 'href') {
                    keep = isSafeUrl(value, false);
                } else if (tag === 'A' && name === 'title') {
                    keep = true;
                } else if (tag === 'IMG' && name === 'src') {
                    keep = isSafeUrl(value, true);
                } else if (tag === 'IMG' && (name === 'alt' || name === 'title')) {
                    keep = true;
                } else if (tag === 'IMG' && (name === 'width' || name === 'height')) {
                    keep = /^\d{1,5}$/.test(value.trim());
                } else if ((tag === 'TD' || tag === 'TH') && (name === 'colspan' || name === 'rowspan')) {
                    keep = /^\d{1,2}$/.test(value.trim());
                } else if (tag === 'OL' && name === 'start') {
                    keep = /^-?\d+$/.test(value.trim());
                } else if (tag === 'OL' && name === 'type') {
                    keep = /^[1aAiI]$/.test(value.trim());
                } else if (tag === 'FONT' && name === 'color') {
                    keep = /^#[0-9a-f]{3,8}$/i.test(value.trim()) || /^[a-z]+$/i.test(value.trim());
                } else if (tag === 'FONT' && name === 'face') {
                    keep = /^[\w\s,'-]+$/.test(value);
                } else if ((tag === 'INS' || tag === 'DEL' || tag === 'SPAN') &&
                           (name === 'data-author' || name === 'data-date' ||
                            name === 'data-comment' || name === 'data-resolved' ||
                            name === 'data-replies')) {
                    keep = value.length <= (name === 'data-replies' ? 8000 : 2000);
                } else if (name === 'id' && /^(H[1-6]|DIV)$/.test(tag)) {
                    keep = value === 'toc' || /^toc-[\w-]+$/.test(value) ||
                        value === 'bibliography';
                } else if (tag === 'SPAN' && name === 'data-cite') {
                    keep = /^[A-Za-z0-9_-]{1,80}$/.test(value);
                } else if (tag === 'SPAN' && name === 'title') {
                    keep = value.length <= 200;
                } else if (tag === 'P' && name === 'data-cite-entry') {
                    keep = /^[A-Za-z0-9_-]{1,80}$/.test(value);
                } else if (tag === 'DIV' && name === 'data-bibliography-style') {
                    keep = value === 'author-year' || value === 'numbered';
                } else if (tag === 'DIV' && name === 'data-bibliography-scope') {
                    keep = value === 'cited' || value === 'all';
                } else if (name === 'contenteditable') {
                    keep = value === 'false';
                } else if (tag === 'FONT' && name === 'size') {
                    keep = /^[1-7]$/.test(value.trim());
                }
                if (!keep) el.removeAttribute(attr.name);
            });
            // An image/link left without a safe target is useless; keep the
            // element (alt text / link text still show) but no bad URL.
        }

        // Allowlist-walk a DOM subtree in place.
        function sanitiseNode(node: Node) {
            Array.prototype.slice.call(node.childNodes).forEach(function (child: ChildNode) {
                if (child.nodeType === 8) { child.remove(); return; } // comments
                if (child.nodeType !== 1) return;
                var el = child as Element;
                var tag = el.tagName.toUpperCase();
                if (DROP_TAGS[tag]) { child.remove(); return; }
                sanitiseNode(child);
                if (!ALLOWED_TAGS[tag]) {
                    // Unwrap: keep the (already sanitised) children.
                    while (child.firstChild) node.insertBefore(child.firstChild, child);
                    child.remove();
                    return;
                }
                sanitiseAttributes(el);
            });
            return node;
        }

        function sanitizeHTML(html: unknown) {
            var doc = new DOMParser().parseFromString(String(html == null ? '' : html), 'text/html');
            sanitiseNode(doc.body);
            return doc.body.innerHTML;
        }

        function countStats(text: unknown) {
            var trimmed = String(text == null ? '' : text).trim();
            var words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
            var chars = trimmed.length;
            var minutes = words / 200;
            return {
                words: words,
                chars: chars,
                readingMinutes: minutes,
                readingLabel: words === 0 ? '0 min read'
                    : minutes < 1 ? '<1 min read'
                    : Math.ceil(minutes) + ' min read'
            };
        }

        /* ---- Tracked changes, comments, TOC (pure string helpers) ---- */
        function acceptTrackedChanges(html: unknown) {
            return String(html)
                .replace(/<del\b[^>]*>[\s\S]*?<\/del>/gi, '')
                .replace(/<ins\b[^>]*>([\s\S]*?)<\/ins>/gi, '$1');
        }
        function rejectTrackedChanges(html: unknown) {
            return String(html)
                .replace(/<ins\b[^>]*>[\s\S]*?<\/ins>/gi, '')
                .replace(/<del\b[^>]*>([\s\S]*?)<\/del>/gi, '$1');
        }
        /* One-by-one review: resolve only the first tracked change
           in document order, leaving the rest marked. */
        function countTrackedChanges(html: unknown) {
            var m = String(html).match(/<(ins|del)\b[^>]*>/gi);
            return m ? m.length : 0;
        }
        function resolveNextTrackedChange(html: unknown, accept: boolean) {
            var src = String(html);
            var re = /<(ins|del)\b[^>]*>([\s\S]*?)<\/\1>/i;
            var m = re.exec(src);
            if (!m) return { html: src, changed: false, kind: null,
                             text: '', remaining: 0 };
            var keepInner = (m[1].toLowerCase() === 'ins') === !!accept;
            var out = src.slice(0, m.index) + (keepInner ? m[2] : '') +
                src.slice(m.index + m[0].length);
            return { html: out, changed: true,
                     kind: m[1].toLowerCase() === 'ins'
                         ? 'insertion' : 'deletion',
                     text: m[2].replace(/<[^>]+>/g, ''),
                     remaining: countTrackedChanges(out) };
        }
        /* Comment replies thread: data-replies holds a JSON array
           of {author, date, text} on the comment span. */
        function parseCommentReplies(attr: string | null | undefined): CommentReply[] {
            try {
                var v: unknown = JSON.parse(attr || '[]');
                return Array.isArray(v) ? v.filter(function (r): r is CommentReply {
                    return !!r && typeof r === 'object' &&
                        typeof (r as CommentReply).text === 'string';
                }) : [];
            } catch { return []; }
        }
        function addCommentReply(html: unknown, index: number, reply: CommentReply) {
            var src = String(html);
            var re = /<span\b[^>]*class="[^"]*\bcomment\b[^"]*"[^>]*>/gi;
            var m, i = 0;
            while ((m = re.exec(src)) !== null) {
                if (i++ !== index) continue;
                var tag = m[0];
                var existing = /data-replies="([^"]*)"/.exec(tag);
                var replies = parseCommentReplies(existing
                    ? existing[1].replace(/&quot;/g, '"')
                        .replace(/&amp;/g, '&') : '[]');
                replies.push({ author: String(reply.author || ''),
                    date: String(reply.date || ''),
                    text: String(reply.text || '') });
                var attr = ' data-replies="' +
                    escapeHTML(JSON.stringify(replies)) + '"';
                var newTag = existing
                    ? tag.replace(/\s*data-replies="[^"]*"/, attr)
                    : tag.replace(/>$/, attr + '>');
                return src.slice(0, m.index) + newTag +
                    src.slice(m.index + tag.length);
            }
            return src;
        }
        function stripComments(html: unknown) {
            return String(html).replace(
                /<span\b[^>]*class="[^"]*\bcomment\b[^"]*"[^>]*>([\s\S]*?)<\/span>/gi, '$1');
        }
        function extractHeadings(html: unknown): Heading[] {
            var out: Heading[] = [], m: RegExpExecArray | null;
            var re = /<h([1-6])\b([^>]*)>([\s\S]*?)<\/h\1>/gi;
            while ((m = re.exec(String(html))) !== null) {
                var text = m[3].replace(/<[^>]+>/g, '')
                    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
                    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
                if (text) out.push({ level: Number(m[1]), text: text,
                                     id: 'toc-h-' + (out.length + 1) });
            }
            return out;
        }
        function buildTocHTML(headings: Heading[]) {
            var items = headings.filter(function (h) { return h.level <= 3; })
                .map(function (h) {
                    return '<p class="toc-' + h.level + '"><a href="#' + h.id + '">' +
                        escapeHTML(h.text) + '</a></p>';
                }).join('');
            return '<div class="toc" id="toc" contenteditable="false">' +
                '<p class="toc-title">Contents</p>' + items + '</div>';
        }
        /* Assign toc-h-N ids to headings (in order) and insert or
           replace the TOC block at the top of the document. */
        function upsertTOC(html: unknown) {
            var headings = extractHeadings(html);
            var i = 0;
            var withIds = String(html).replace(/<h([1-6])\b([^>]*)>([\s\S]*?)<\/h\1>/gi,
                function (whole: string, level: string, attrs: string, inner: string) {
                    var text = inner.replace(/<[^>]+>/g, '').trim();
                    if (!text) return whole;
                    i++;
                    var clean = attrs.replace(/\s+id="[^"]*"/i, '');
                    return '<h' + level + clean + ' id="toc-h-' + i + '">' +
                        inner + '</h' + level + '>';
                });
            var toc = buildTocHTML(headings);
            if (/<div\b[^>]*class="[^"]*\btoc\b[^"]*"[^>]*>[\s\S]*?<\/div>/i.test(withIds))
                return withIds.replace(
                    /<div\b[^>]*class="[^"]*\btoc\b[^"]*"[^>]*>[\s\S]*?<\/div>/i, toc);
            return toc + withIds;
        }

        /* ---- Bibliography & citations (pure helpers) ----
           Model (stored in .jdoc v3 and the autosave draft):
           { style: 'author-year'|'numbered', scope: 'cited'|'all',
             entries: [{id, key, type, author, editor, title, container,
                        publisher, place, year, volume, issue, pages,
                        edition, url, doi, isbn, accessed, note}] }
           In the document a citation is
             <span class="citation" data-cite="ENTRY_ID"
                   contenteditable="false">(Smith, 2020)</span>
           and the generated section is a div.bibliography (like the TOC)
           whose entry paragraphs carry data-cite-entry="ENTRY_ID".
           Labels/section are regenerated from the model, so editing an
           entry or switching style/scope updates the whole document.
           Author-year lists sort by author/year/title; numbered lists
           follow first-citation order (uncited entries, when scope is
           'all', follow alphabetically). Same author+year works get
           2020a/2020b suffixes. */
        var BIBLIOGRAPHY_TYPES: Record<string, number> = { book:1, article:1, chapter:1,
            conference:1, report:1, thesis:1, web:1, misc:1 };
        var BIBLIOGRAPHY_TYPE_ALIASES: Record<string, string> = { inbook:'chapter',
            incollection:'chapter', inproceedings:'conference',
            proceedings:'conference', techreport:'report',
            phdthesis:'thesis', mastersthesis:'thesis', www:'web',
            online:'web', journal:'article', booklet:'misc',
            manual:'misc', unpublished:'misc', email:'misc' };
        var BIBLIOGRAPHY_FIELDS = ['author', 'editor', 'title', 'container',
            'publisher', 'place', 'year', 'volume', 'issue', 'pages',
            'edition', 'url', 'doi', 'isbn', 'accessed', 'note'];
        function defaultBibliography(): Bibliography {
            return { style: 'author-year', scope: 'cited', entries: [] };
        }
        function cleanBibField(value: unknown, max?: number) {
            return String(value == null ? '' : value)
                .replace(/\s+/g, ' ').trim().slice(0, max || 1000);
        }
        function bibAuthors(author: unknown) {
            return cleanBibField(author).split(/\s+and\s+|;/i)
                .map(function (a) { return a.trim(); })
                .filter(function (a) { return a; });
        }
        function bibSurname(name: unknown) {
            var clean = cleanBibField(name).replace(/[{}]/g, '');
            if (!clean) return '';
            if (clean.indexOf(',') !== -1) return clean.split(',')[0].trim();
            var parts = clean.split(/\s+/);
            return parts[parts.length - 1];
        }
        function bibAuthorLabel(entry: BibEntry) {
            var authors = bibAuthors(entry.author || entry.editor);
            if (!authors.length) {
                var title = cleanBibField(entry.title);
                return title ? title.split(/\s+/).slice(0, 3).join(' ')
                             : (entry.key || 'Anonymous');
            }
            var names = authors.map(bibSurname).filter(function (n) { return n; });
            if (names.length <= 1) return names[0] || 'Anonymous';
            if (names.length === 2) return names[0] + ' & ' + names[1];
            return names[0] + ' et al.';
        }
        function bibGeneratedKey(entry: BibEntry) {
            var base = bibSurname(bibAuthors(entry.author || entry.editor)[0] || '')
                .replace(/[^A-Za-z0-9]/g, '');
            if (!base) {
                base = cleanBibField(entry.title).split(/\s+/)[0]
                    .replace(/[^A-Za-z0-9]/g, '') || 'ref';
            }
            var year = String(entry.year || '').match(/\d{4}/);
            return base + (year ? year[0] : '');
        }
        function uniqueBibValue(base: string, taken: Record<string, number>, isKey: boolean) {
            var value = base, n = 1;
            function clash(v: string) { return taken[isKey ? v.toLowerCase() : v]; }
            while (clash(value)) {
                n++;
                value = base + (isKey && n <= 27
                    ? String.fromCharCode(96 + n) : '-' + n);
            }
            taken[isKey ? value.toLowerCase() : value] = 1;
            return value;
        }
        // Validate one entry; takenIds/takenKeys (objects) are updated so a
        // whole list can be normalised with unique ids and keys. Returns
        // null for an entry with nothing worth keeping.
        function normaliseBibliographyEntry(
            input: Record<string, unknown> | null | undefined,
            takenIds?: Record<string, number>,
            takenKeys?: Record<string, number>): BibEntry | null {
            if (!input || typeof input !== 'object') return null;
            takenIds = takenIds || {}; takenKeys = takenKeys || {};
            var entry: BibEntry = { id: '', key: '', type: '', author: '',
                editor: '', title: '', container: '', publisher: '',
                place: '', year: '', volume: '', issue: '', pages: '',
                edition: '', url: '', doi: '', isbn: '', accessed: '',
                note: '' };
            BIBLIOGRAPHY_FIELDS.forEach(function (field) {
                entry[field] = cleanBibField(input[field],
                    field === 'note' ? 2000 : 1000);
            });
            var yearMatch = entry.year.match(/\d{4}/);
            entry.year = yearMatch ? yearMatch[0] : entry.year.slice(0, 12);
            entry.pages = entry.pages.replace(/--/g, '\u2013');
            entry.doi = entry.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
                                 .replace(/^doi:\s*/i, '');
            var type = cleanBibField(input.type).toLowerCase();
            entry.type = BIBLIOGRAPHY_TYPES[type] ? type
                : (BIBLIOGRAPHY_TYPE_ALIASES[type] || 'misc');
            if (!entry.author && !entry.title && !entry.editor) return null;
            var key = cleanBibField(input.key, 80)
                .replace(/[\s{},#%"'\\]/g, '');
            entry.key = uniqueBibValue(key || bibGeneratedKey(entry),
                                       takenKeys, true);
            var id = cleanBibField(input.id, 80);
            if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) {
                id = entry.key.replace(/[^A-Za-z0-9_-]/g, '-');
            }
            entry.id = uniqueBibValue(id, takenIds, false);
            // Stable field order for readable .jdoc files.
            return { id: entry.id, key: entry.key, type: entry.type,
                author: entry.author, editor: entry.editor,
                title: entry.title, container: entry.container,
                publisher: entry.publisher, place: entry.place,
                year: entry.year, volume: entry.volume, issue: entry.issue,
                pages: entry.pages, edition: entry.edition, url: entry.url,
                doi: entry.doi, isbn: entry.isbn, accessed: entry.accessed,
                note: entry.note };
        }
        function normaliseBibliography(input: unknown): Bibliography {
            var out = defaultBibliography();
            if (!input || typeof input !== 'object') return out;
            var bag = input as { style?: unknown; scope?: unknown;
                                 entries?: unknown };
            if (bag.style === 'numbered' || bag.style === 'author-year') {
                out.style = bag.style;
            }
            if (bag.scope === 'all' || bag.scope === 'cited') {
                out.scope = bag.scope;
            }
            var takenIds: Record<string, number> = {},
                takenKeys: Record<string, number> = {};
            (Array.isArray(bag.entries) ? bag.entries : [])
                .slice(0, 500).forEach(function (raw) {
                    var entry = normaliseBibliographyEntry(
                        raw as Record<string, unknown> | null,
                        takenIds, takenKeys);
                    if (entry) out.entries.push(entry);
                });
            return out;
        }
        function bibliographyEntryById(bib: Bibliography) {
            var map: Record<string, BibEntry> = {};
            bib.entries.forEach(function (e) { map[e.id] = e; });
            return map;
        }
        // Entry ids cited in the document, in first-citation order.
        function citedBibliographyIds(html: unknown) {
            var out: string[] = [], seen: Record<string, number> = {},
                m: RegExpExecArray | null;
            var re = /data-cite="([A-Za-z0-9_-]+)"/g;
            while ((m = re.exec(String(html))) !== null) {
                if (!seen[m[1]]) { seen[m[1]] = 1; out.push(m[1]); }
            }
            return out;
        }
        function bibSortKey(entry: BibEntry) {
            return (bibSurname(bibAuthors(entry.author || entry.editor)[0] || '')
                    || entry.title || entry.key).toLowerCase() + '|' +
                (entry.year || '9999') + '|' + entry.title.toLowerCase();
        }
        function bibCompareEntries(a: BibEntry, b: BibEntry) {
            var ka = bibSortKey(a), kb = bibSortKey(b);
            return ka < kb ? -1 : ka > kb ? 1 : 0;
        }
        // Entries for the bibliography section, in display order, each
        // {entry, number} where number is the citation number (numbered
        // style; uncited entries continue after the cited ones).
        function bibliographyListEntries(bib: Bibliography, html: unknown) {
            bib = normaliseBibliography(bib);
            var byId = bibliographyEntryById(bib);
            var cited = citedBibliographyIds(html || '')
                .filter(function (id) { return byId[id]; });
            var selected;
            if (bib.style === 'numbered') {
                selected = cited.map(function (id) { return byId[id]; });
                if (bib.scope === 'all') {
                    var citedSet: Record<string, number> = {};
                    cited.forEach(function (id) { citedSet[id] = 1; });
                    selected = selected.concat(bib.entries
                        .filter(function (e) { return !citedSet[e.id]; })
                        .sort(bibCompareEntries));
                }
            } else {
                selected = (bib.scope === 'all' ? bib.entries.slice()
                    : cited.map(function (id) { return byId[id]; }))
                    .sort(bibCompareEntries);
            }
            return selected.map(function (entry, i) {
                return { entry: entry, number: i + 1 };
            });
        }
        // 2020a/2020b suffixes for works sharing author label + year.
        function bibYearSuffixes(bib: Bibliography) {
            var groups: Record<string, BibEntry[]> = {};
            bib.entries.forEach(function (entry) {
                var group = bibAuthorLabel(entry).toLowerCase() + '|' +
                    (entry.year || '');
                (groups[group] = groups[group] || []).push(entry);
            });
            var suffixes: Record<string, string> = {};
            Object.keys(groups).forEach(function (group) {
                var entries = groups[group];
                if (entries.length < 2) return;
                entries.slice().sort(bibCompareEntries)
                    .forEach(function (entry, i) {
                        suffixes[entry.id] = String.fromCharCode(97 + i);
                    });
            });
            return suffixes;
        }
        function bibCitationCore(entry: BibEntry, suffix?: string) {
            return bibAuthorLabel(entry) + ', ' +
                (entry.year || 'n.d.') + (suffix || '');
        }
        function bibCitationLabel(entry: BibEntry, bib: Bibliography, number?: number, suffix?: string) {
            return bib.style === 'numbered' ? '[' + number + ']'
                : '(' + bibCitationCore(entry, suffix) + ')';
        }
        function bibSentence(parts: string[]) {
            var text = parts.filter(function (p) { return p; }).join(' ');
            if (text && !/[.!?]$/.test(text)) text += '.';
            return text;
        }
        // Formatted reference as HTML (title/container italicised, URL and
        // DOI linked when safe). opts: {style, number, yearSuffix}.
        function formatBibliographyEntryHTML(entry: BibEntry, opts?: BibFormatOpts) {
            opts = opts || {};
            var year = '(' + (entry.year || 'n.d.') +
                (opts.yearSuffix || '') + ')';
            var author = entry.author ||
                (entry.editor ? entry.editor + ' (Ed.)' : '');
            var title = entry.title
                ? (/^(book|web|report|thesis)$/.test(entry.type)
                    ? '<em>' + escapeHTML(entry.title) + '</em>'
                    : escapeHTML(entry.title))
                : '';
            if (entry.edition && entry.type === 'book') {
                title += ' (' + escapeHTML(entry.edition) + ' ed.)';
            }
            var container = '';
            if (entry.container) {
                container = (entry.type === 'chapter' && entry.editor &&
                             entry.author
                    ? 'In ' + escapeHTML(entry.editor) + ' (Ed.), '
                    : '') + '<em>' + escapeHTML(entry.container) + '</em>';
                if (entry.volume) {
                    container += ', ' + escapeHTML(entry.volume) +
                        (entry.issue ? '(' + escapeHTML(entry.issue) + ')' : '');
                } else if (entry.issue) {
                    container += ', (' + escapeHTML(entry.issue) + ')';
                }
                if (entry.pages) container += ', ' + escapeHTML(entry.pages);
            } else if (entry.pages && entry.type !== 'book') {
                container = escapeHTML(entry.pages);
            }
            var publisher = entry.publisher
                ? (entry.place ? escapeHTML(entry.place) + ': ' : '') +
                  escapeHTML(entry.publisher)
                : escapeHTML(entry.place);
            if (entry.edition && entry.type !== 'book') {
                publisher = (publisher ? publisher + ', ' : '') +
                    escapeHTML(entry.edition) + ' ed.';
            }
            var link = '';
            if (entry.doi) {
                var doiUrl = 'https://doi.org/' + entry.doi;
                link = isSafeUrl(doiUrl, false)
                    ? '<a href="' + escapeHTML(doiUrl) + '">' +
                      escapeHTML(doiUrl) + '</a>'
                    : escapeHTML(doiUrl);
            } else if (entry.url) {
                link = isSafeUrl(entry.url, false)
                    ? '<a href="' + escapeHTML(entry.url) + '">' +
                      escapeHTML(entry.url) + '</a>'
                    : escapeHTML(entry.url);
            }
            var accessed = entry.accessed
                ? 'Accessed ' + escapeHTML(entry.accessed) : '';
            var isbn = entry.isbn ? 'ISBN ' + escapeHTML(entry.isbn) : '';
            var body = bibSentence([
                author ? escapeHTML(author) + ' ' + escapeHTML(year) + '.'
                    : escapeHTML(year) + '.',
                title ? bibSentence([title]) : '',
                container ? bibSentence([container]) : '',
                publisher ? bibSentence([publisher]) : '',
                link ? bibSentence([link]) : '',
                accessed ? bibSentence([accessed]) : '',
                isbn ? bibSentence([isbn]) : '',
                entry.note ? bibSentence([escapeHTML(entry.note)]) : ''
            ]);
            return (opts.style === 'numbered'
                ? '[' + opts.number + '] ' : '') + body;
        }
        function formatBibliographyEntry(entry: BibEntry, opts?: BibFormatOpts) {
            return formatBibliographyEntryHTML(entry, opts)
                .replace(/<[^>]+>/g, '')
                .replace(/&amp;/g, '&').replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>').replace(/&quot;/g, '"')
                .replace(/&#39;/g, "'");
        }
        function buildBibliographyHTML(bib: Bibliography, html: unknown) {
            bib = normaliseBibliography(bib);
            var suffixes = bibYearSuffixes(bib);
            var items = bibliographyListEntries(bib, html).map(function (item) {
                return '<p class="bibliography-entry" data-cite-entry="' +
                    escapeHTML(item.entry.id) + '">' +
                    formatBibliographyEntryHTML(item.entry, {
                        style: bib.style, number: item.number,
                        yearSuffix: suffixes[item.entry.id] }) + '</p>';
            }).join('');
            if (!items) {
                items = '<p class="bibliography-empty">' +
                    (bib.entries.length
                        ? 'No cited references yet.'
                        : 'No references yet.') + '</p>';
            }
            return '<div class="bibliography" id="bibliography" ' +
                'data-bibliography-style="' + bib.style + '" ' +
                'data-bibliography-scope="' + bib.scope + '" ' +
                'contenteditable="false">' +
                '<p class="bibliography-title">Bibliography</p>' +
                items + '</div>';
        }
        var BIBLIOGRAPHY_DIV_RE =
            /<div\b[^>]*class="[^"]*\bbibliography\b[^"]*"[^>]*>[\s\S]*?<\/div>/i;
        // Regenerate citation labels and (if present) the bibliography
        // section from the model. Citations whose entry was deleted keep
        // their existing label text.
        function refreshBibliographyHTML(html: unknown, bib: Bibliography) {
            bib = normaliseBibliography(bib);
            var byId = bibliographyEntryById(bib);
            var suffixes = bibYearSuffixes(bib);
            var numbers: Record<string, number> = {};
            citedBibliographyIds(html).forEach(function (id, i) {
                numbers[id] = i + 1;
            });
            var out = String(html).replace(
                /<span\b([^>]*\bclass="[^"]*\bcitation\b[^"]*"[^>]*)>([\s\S]*?)<\/span>/gi,
                function (whole: string, attrs: string, _inner: string) {
                    var m = /data-cite="([A-Za-z0-9_-]+)"/.exec(attrs);
                    var entry = m && byId[m[1]];
                    if (!entry) return whole;
                    return '<span' + attrs + '>' + escapeHTML(
                        bibCitationLabel(entry, bib, numbers[entry.id],
                                         suffixes[entry.id])) + '</span>';
                });
            if (BIBLIOGRAPHY_DIV_RE.test(out)) {
                out = out.replace(BIBLIOGRAPHY_DIV_RE,
                                  buildBibliographyHTML(bib, out));
            }
            return out;
        }
        // Insert the bibliography section at the end of the document, or
        // update it in place if one already exists.
        function upsertBibliography(html: unknown, bib: Bibliography) {
            var out = refreshBibliographyHTML(html, bib);
            if (BIBLIOGRAPHY_DIV_RE.test(out)) return out;
            return out + buildBibliographyHTML(bib, out);
        }
        function citationHTML(entry: BibEntry, bib: Bibliography, number?: number, suffix?: string) {
            return '<span class="citation" data-cite="' +
                escapeHTML(entry.id) + '" title="' + escapeHTML(entry.key) +
                '" contenteditable="false">' + escapeHTML(
                    bibCitationLabel(entry, bib, number, suffix)) + '</span>';
        }
        // Best-effort model from document HTML alone (exports called
        // without the model, e.g. older .jdoc content): entries come from
        // the generated section's paragraphs as plain-text titles.
        function deriveBibliographyFromHTML(html: unknown) {
            var src = String(html || '');
            var bib = defaultBibliography();
            var div = /<div\b[^>]*class="[^"]*\bbibliography\b[^"]*"[^>]*>/i
                .exec(src);
            if (div) {
                if (/data-bibliography-style="numbered"/.test(div[0])) {
                    bib.style = 'numbered';
                }
                if (/data-bibliography-scope="all"/.test(div[0])) {
                    bib.scope = 'all';
                }
            }
            var takenIds: Record<string, number> = {},
                takenKeys: Record<string, number> = {},
                m: RegExpExecArray | null;
            var re = /<p\b[^>]*data-cite-entry="([A-Za-z0-9_-]+)"[^>]*>([\s\S]*?)<\/p>/gi;
            while ((m = re.exec(src)) !== null) {
                var text = m[2].replace(/<[^>]+>/g, '')
                    .replace(/&amp;/g, '&').replace(/&lt;/g, '<')
                    .replace(/&gt;/g, '>').trim()
                    .replace(/^\[\d+\]\s*/, '');
                var entry = normaliseBibliographyEntry(
                    { id: m[1], key: m[1], type: 'misc', title: text },
                    takenIds, takenKeys);
                if (entry) bib.entries.push(entry);
            }
            citedBibliographyIds(src).forEach(function (id) {
                if (!takenIds[id]) {
                    var entry = normaliseBibliographyEntry(
                        { id: id, key: id, type: 'misc', title: id },
                        takenIds, takenKeys);
                    if (entry) bib.entries.push(entry);
                }
            });
            return bib;
        }

        /* ---- BibTeX import / export ---- */
        var BIBTEX_TYPE_OUT: Record<string, string> = { book:'book', article:'article',
            chapter:'incollection', conference:'inproceedings',
            report:'techreport', thesis:'phdthesis', web:'online',
            misc:'misc' };
        function bibtexEscape(value: unknown) {
            return String(value).replace(/\\/g, '\\textbackslash{}')
                .replace(/([&%$#_{}])/g, '\\$1')
                .replace(/\u2013/g, '--').replace(/\u2014/g, '---');
        }
        function bibliographyToBibTeX(bib: Bibliography) {
            bib = normaliseBibliography(bib);
            return bib.entries.map(function (entry) {
                var fields: string[] = [];
                function add(name: string, value: string) {
                    if (value) fields.push('  ' + name + ' = {' +
                        bibtexEscape(value) + '}');
                }
                add('author', entry.author);
                add('editor', entry.editor);
                add('title', entry.title);
                add(entry.type === 'article' ? 'journal' : 'booktitle',
                    entry.container);
                add('publisher', entry.publisher);
                add('address', entry.place);
                add('year', entry.year);
                add('volume', entry.volume);
                add('number', entry.issue);
                add('pages', entry.pages);
                add('edition', entry.edition);
                add('url', entry.url);
                add('doi', entry.doi);
                add('isbn', entry.isbn);
                add('urldate', entry.accessed);
                add('note', entry.note);
                return '@' + (BIBTEX_TYPE_OUT[entry.type] || 'misc') +
                    '{' + entry.key + ',\n' + fields.join(',\n') + '\n}';
            }).join('\n\n') + (bib.entries.length ? '\n' : '');
        }
        function bibtexUnescape(value: unknown) {
            return String(value)
                .replace(/\\textbackslash\{\}/g, '\\')
                .replace(/\\([&%$#_{}])/g, '$1')
                .replace(/\\url\{([^}]*)\}/g, '$1')
                .replace(/[{}]/g, '')
                .replace(/\s+/g, ' ').trim();
        }
        // Parse BibTeX (brace- or quote-delimited values, nested braces,
        // bare numbers; @string/@preamble/@comment are skipped).
        // Returns normalised entries (unique ids/keys).
        function parseBibTeX(text: unknown) {
            var src = String(text || '');
            var entries: BibEntry[] = [], takenIds: Record<string, number> = {},
                takenKeys: Record<string, number> = {};
            var pos = 0;
            while (pos < src.length) {
                var at = src.indexOf('@', pos);
                if (at === -1) break;
                var head = /^@([A-Za-z]+)\s*([{(])/.exec(src.slice(at));
                if (!head) { pos = at + 1; continue; }
                var type = head[1].toLowerCase();
                var open = head[2], close = open === '{' ? '}' : ')';
                var start = at + head[0].length, depth = 1, i = start;
                while (i < src.length && depth > 0) {
                    if (src[i] === '\\') { i += 2; continue; }
                    if (src[i] === open) depth++;
                    else if (src[i] === close) depth--;
                    i++;
                }
                var body = src.slice(start, depth === 0 ? i - 1 : i);
                pos = i;
                if (/^(string|preamble|comment)$/.test(type)) continue;
                var comma = body.indexOf(',');
                if (comma === -1) continue;
                var raw: Record<string, string> = { key: body.slice(0, comma).trim(), type: type };
                var rest = body.slice(comma + 1), j = 0;
                while (j < rest.length) {
                    var fm = /^\s*([A-Za-z][A-Za-z0-9_-]*)\s*=\s*/
                        .exec(rest.slice(j));
                    if (!fm) {
                        var nextComma = rest.indexOf(',', j);
                        if (nextComma === -1) break;
                        j = nextComma + 1;
                        continue;
                    }
                    j += fm[0].length;
                    var value = '';
                    if (rest[j] === '{') {
                        var d = 1; j++;
                        var vStart = j;
                        while (j < rest.length && d > 0) {
                            if (rest[j] === '\\') { j += 2; continue; }
                            if (rest[j] === '{') d++;
                            else if (rest[j] === '}') d--;
                            j++;
                        }
                        value = rest.slice(vStart, d === 0 ? j - 1 : j);
                    } else if (rest[j] === '"') {
                        j++;
                        var qStart = j, qDepth = 0;
                        while (j < rest.length &&
                               (rest[j] !== '"' || qDepth > 0)) {
                            if (rest[j] === '\\') { j += 2; continue; }
                            if (rest[j] === '{') qDepth++;
                            else if (rest[j] === '}') qDepth--;
                            j++;
                        }
                        value = rest.slice(qStart, j);
                        j++;
                    } else {
                        var bare = /^[^,\s}]+/.exec(rest.slice(j));
                        value = bare ? bare[0] : '';
                        j += value.length;
                    }
                    // Concatenated values (a # b): keep the first part.
                    var hash = /^\s*#/.exec(rest.slice(j));
                    if (hash) {
                        var nc = rest.indexOf(',', j);
                        j = nc === -1 ? rest.length : nc;
                    }
                    var field = fm[1].toLowerCase();
                    var clean = bibtexUnescape(value);
                    if (field === 'journal' || field === 'booktitle') {
                        raw.container = clean;
                    } else if (field === 'address') raw.place = clean;
                    else if (field === 'number') raw.issue = clean;
                    else if (field === 'urldate') raw.accessed = clean;
                    else if (field === 'school' || field === 'institution' ||
                             field === 'organization') {
                        if (!raw.publisher) raw.publisher = clean;
                    } else if (BIBLIOGRAPHY_FIELDS.indexOf(field) !== -1) {
                        raw[field] = clean;
                    }
                    var sep = /^\s*,/.exec(rest.slice(j));
                    if (sep) j += sep[0].length;
                }
                var entry = normaliseBibliographyEntry(raw,
                                                       takenIds, takenKeys);
                if (entry) entries.push(entry);
            }
            return entries;
        }
        // Merge imported entries into a bibliography, skipping ones that
        // are already there (same key, DOI, or author+title).
        function mergeBibliographyEntries(bib: Bibliography, incoming: BibEntry[] | null | undefined) {
            var out = normaliseBibliography(bib);
            var seen: Record<string, number> = {};
            out.entries.forEach(function (e) {
                seen['key:' + e.key.toLowerCase()] = 1;
                if (e.doi) seen['doi:' + e.doi.toLowerCase()] = 1;
                seen['work:' + (e.author + '|' + e.title).toLowerCase()] = 1;
            });
            var added = 0, skipped = 0;
            (incoming || []).forEach(function (raw) {
                var probe = normaliseBibliographyEntry(raw, {}, {});
                if (!probe) { skipped++; return; }
                if (seen['key:' + probe.key.toLowerCase()] ||
                    (probe.doi && seen['doi:' + probe.doi.toLowerCase()]) ||
                    seen['work:' + (probe.author + '|' + probe.title)
                        .toLowerCase()]) {
                    skipped++;
                    return;
                }
                out.entries.push(raw);
                seen['key:' + probe.key.toLowerCase()] = 1;
                if (probe.doi) seen['doi:' + probe.doi.toLowerCase()] = 1;
                seen['work:' + (probe.author + '|' + probe.title)
                    .toLowerCase()] = 1;
                added++;
            });
            return { bibliography: normaliseBibliography(out),
                     added: added, skipped: skipped };
        }

        /* ---- HTML -> plain text ---- */
        function nodeToText(node: Node): string {
            var out = '';
            Array.prototype.forEach.call(node.childNodes, function (child: ChildNode) {
                if (child.nodeType === 3) { out += child.nodeValue || ''; return; }
                if (child.nodeType !== 1) return;
                var el = child as Element;
                var tag = el.tagName;
                if (tag === 'BR') { out += '\n'; return; }
                if (tag === 'HR') { out += '\n---\n'; return; }
                if (tag === 'IMG') { out += el.getAttribute('alt') ? '[Image: ' + el.getAttribute('alt') + ']' : '[Image]'; return; }
                if (tag === 'LI') {
                    var box = el.querySelector(':scope > .check-box');
                    var prefix = box ? (el.classList.contains('checked') ? '[x] ' : '[ ] ') : '- ';
                    out += prefix + nodeToText(child).replace(/^[☐☑]\s*/, '').trim() + '\n';
                    return;
                }
                if (tag === 'TR') {
                    var cells = Array.prototype.map.call(el.children, function (c: Element) {
                        return nodeToText(c).trim();
                    }) as string[];
                    out += cells.join('\t') + '\n';
                    return;
                }
                var inner = nodeToText(child);
                if (/^(P|DIV|H1|H2|H3|H4|H5|H6|BLOCKQUOTE|PRE|UL|OL|TABLE)$/.test(tag)) {
                    out += inner.replace(/\n+$/, '') + '\n\n';
                } else {
                    out += inner;
                }
                if (tag === 'A') {
                    var href = el.getAttribute('href');
                    if (href && href !== inner.trim()) out += ' (' + href + ')';
                }
            });
            return out;
        }
        function htmlToText(html: unknown) {
            var doc = new DOMParser().parseFromString(sanitizeHTML(html), 'text/html');
            return nodeToText(doc.body).replace(/\n{3,}/g, '\n\n').trim() + '\n';
        }

        /* ---- HTML -> Markdown ---- */
        function escapeMarkdownText(s: string) {
            return s.replace(/([\\`*_[\]])/g, '\\$1');
        }
        function inlineToMarkdown(node: Node): string {
            var out = '';
            Array.prototype.forEach.call(node.childNodes, function (child: ChildNode) {
                if (child.nodeType === 3) { out += escapeMarkdownText(child.nodeValue || ''); return; }
                if (child.nodeType !== 1) return;
                var el = child as Element;
                var tag = el.tagName;
                if (tag === 'BR') { out += '  \n'; return; }
                if (tag === 'IMG') {
                    out += '![' + escapeMarkdownText(el.getAttribute('alt') || '') + '](' +
                        (el.getAttribute('src') || '').replace(/ /g, '%20') + ')';
                    return;
                }
                if (el.classList && el.classList.contains('check-box')) return;
                var inner = inlineToMarkdown(child);
                switch (tag) {
                    case 'B': case 'STRONG': out += inner.trim() ? '**' + inner + '**' : inner; break;
                    case 'I': case 'EM': out += inner.trim() ? '*' + inner + '*' : inner; break;
                    case 'S': case 'STRIKE': out += inner.trim() ? '~~' + inner + '~~' : inner; break;
                    case 'CODE': out += '`' + (el.textContent || '').replace(/`/g, '\\`') + '`'; break;
                    case 'U': out += '<u>' + inner + '</u>'; break;
                    case 'SUB': out += '<sub>' + inner + '</sub>'; break;
                    case 'SUP': out += '<sup>' + inner + '</sup>'; break;
                    case 'MARK': out += '<mark>' + inner + '</mark>'; break;
                    case 'A': {
                        var href = (el.getAttribute('href') || '').replace(/ /g, '%20');
                        out += href ? '[' + (inner || href) + '](' + href + ')' : inner;
                        break;
                    }
                    default: out += inner;
                }
            });
            return out;
        }
        function listToMarkdown(list: Element, indent: string): string {
            var ordered = list.tagName === 'OL';
            var checklist = list.classList.contains('checklist');
            var start = parseInt(list.getAttribute('start') || '1', 10) || 1;
            var lines: string[] = [];
            Array.prototype.forEach.call(list.children, function (li: Element, i: number) {
                if (li.tagName !== 'LI') return;
                var marker = checklist
                    ? '- [' + (li.classList.contains('checked') ? 'x' : ' ') + '] '
                    : ordered ? (start + i) + '. ' : '- ';
                // Inline content excluding nested lists.
                var clone = li.cloneNode(true) as Element;
                Array.prototype.slice.call(clone.querySelectorAll(':scope > ul, :scope > ol'))
                    .forEach(function (n: Element) { n.remove(); });
                var text = inlineToMarkdown(clone).replace(/^[☐☑]\s*/, '').trim();
                lines.push(indent + marker + text);
                Array.prototype.forEach.call(li.children, function (sub: Element) {
                    if (sub.tagName === 'UL' || sub.tagName === 'OL') {
                        lines.push(listToMarkdown(sub, indent + '  '));
                    }
                });
            });
            return lines.join('\n');
        }
        function tableToMarkdown(table: Element): string {
            var rows: Element[] = Array.prototype.slice.call(table.querySelectorAll('tr'));
            if (!rows.length) return '';
            function cells(row: Element): string[] {
                return Array.prototype.map.call(row.children, function (c: Element) {
                    return inlineToMarkdown(c).trim().replace(/\|/g, '\\|').replace(/\n/g, ' ');
                }) as string[];
            }
            var header = cells(rows[0]);
            var lines = ['| ' + header.join(' | ') + ' |',
                         '| ' + header.map(function () { return '---'; }).join(' | ') + ' |'];
            rows.slice(1).forEach(function (row: Element) {
                var c = cells(row);
                while (c.length < header.length) c.push('');
                lines.push('| ' + c.slice(0, header.length).join(' | ') + ' |');
            });
            return lines.join('\n');
        }
        function blockToMarkdown(node: Node): string {
            var blocks: string[] = [];
            Array.prototype.forEach.call(node.childNodes, function (child: ChildNode) {
                if (child.nodeType === 3) {
                    if ((child.nodeValue || '').trim()) blocks.push(escapeMarkdownText((child.nodeValue || '').trim()));
                    return;
                }
                if (child.nodeType !== 1) return;
                var el = child as Element;
                var tag = el.tagName;
                if (tag === 'H1' || tag === 'H2' || tag === 'H3' || tag === 'H4' || tag === 'H5' || tag === 'H6') {
                    blocks.push(new Array(Number(tag[1]) + 1).join('#') + ' ' + inlineToMarkdown(child).trim());
                } else if (tag === 'HR') {
                    blocks.push('---');
                } else if (tag === 'BLOCKQUOTE') {
                    var inner = blockToMarkdown(child) || inlineToMarkdown(child).trim();
                    blocks.push(inner.split('\n').map(function (l) { return '> ' + l; }).join('\n'));
                } else if (tag === 'PRE') {
                    blocks.push('```\n' + (el.textContent || '').replace(/\n$/, '') + '\n```');
                } else if (tag === 'UL' || tag === 'OL') {
                    blocks.push(listToMarkdown(el, ''));
                } else if (tag === 'TABLE') {
                    blocks.push(tableToMarkdown(el));
                } else if (tag === 'P' || tag === 'DIV') {
                    // A div may itself contain blocks.
                    var hasBlock = el.querySelector('p,div,h1,h2,h3,ul,ol,table,blockquote,pre,hr');
                    if (hasBlock) blocks.push(blockToMarkdown(child));
                    else {
                        var t = inlineToMarkdown(child).trim();
                        if (t) blocks.push(t);
                    }
                } else {
                    var t2 = inlineToMarkdown(child).trim();
                    if (t2) blocks.push(t2);
                }
            });
            return blocks.filter(function (b) { return b && b.trim(); }).join('\n\n');
        }
        function htmlToMarkdown(html: unknown) {
            var doc = new DOMParser().parseFromString(sanitizeHTML(html), 'text/html');
            var md = blockToMarkdown(doc.body);
            return md ? md + '\n' : '';
        }

        /* ---- Plain text / Markdown -> HTML ---- */
        function textToHTML(text: unknown) {
            return String(text == null ? '' : text).replace(/\r\n?/g, '\n')
                .split(/\n{2,}/)
                .filter(function (p) { return p.trim(); })
                .map(function (p) {
                    return '<p>' + escapeHTML(p.trim()).replace(/\n/g, '<br>') + '</p>';
                }).join('');
        }
        function inlineMarkdownToHTML(s: string): string {
            var codeSpans: string[] = [];
            s = escapeHTML(s);
            s = s.replace(/`([^`]+)`/g, function (_m: string, code: string) {
                codeSpans.push('<code>' + code + '</code>');
                return '\u0001' + (codeSpans.length - 1) + '\u0001';
            });
            s = s.replace(/!\[([^\]]*)\]\(((?:[^()\s]|\([^)]*\))+)\)/g, function (_m: string, alt: string, src: string) {
                src = src.replace(/&amp;/g, '&');
                return isSafeUrl(src, true)
                    ? '<img src="' + escapeHTML(src) + '" alt="' + alt + '">' : alt;
            });
            s = s.replace(/\[([^\]]+)\]\(((?:[^()\s]|\([^)]*\))+)\)/g, function (_m: string, text: string, href: string) {
                href = href.replace(/&amp;/g, '&');
                return isSafeUrl(href, false)
                    ? '<a href="' + escapeHTML(href) + '">' + text + '</a>' : text;
            });
            s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
                 .replace(/__([^_]+)__/g, '<strong>$1</strong>')
                 .replace(/~~([^~]+)~~/g, '<s>$1</s>')
                 .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
                 .replace(/(^|[^A-Za-z0-9])_([^_\n]+)_/g, '$1<em>$2</em>');
            s = s.replace(/\u0001(\d+)\u0001/g, function (_m: string, i: string) { return codeSpans[Number(i)]; });
            return s;
        }
        function markdownToHTML(md: unknown): string {
            var lines = String(md == null ? '' : md).replace(/\r\n?/g, '\n').split('\n');
            var out: string[] = [];
            var i = 0;
            function isBlockStart(line: string) {
                return /^(#{1,6}\s|>\s?|[-*+]\s|\d+[.)]\s|```|\s*([-*_])(\s*\2){2,}\s*$)/.test(line);
            }
            while (i < lines.length) {
                var line = lines[i];
                if (!line.trim()) { i++; continue; }
                var m: RegExpMatchArray | null;
                if (/^```/.test(line)) {
                    var buf: string[] = []; i++;
                    while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
                    i++;
                    out.push('<pre>' + escapeHTML(buf.join('\n')) + '</pre>');
                } else if ((m = line.match(/^(#{1,6})\s+(.*)$/))) {
                    var level = Math.min(m[1].length, 6);
                    out.push('<h' + level + '>' + inlineMarkdownToHTML(m[2].trim()) + '</h' + level + '>');
                    i++;
                } else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
                    out.push('<hr>'); i++;
                } else if (/^>\s?/.test(line)) {
                    var quote: string[] = [];
                    while (i < lines.length && /^>\s?/.test(lines[i])) {
                        quote.push(lines[i].replace(/^>\s?/, '')); i++;
                    }
                    out.push('<blockquote>' + markdownToHTML(quote.join('\n')) + '</blockquote>');
                } else if (/^\s*[-*+]\s+\[[ xX]\]\s+/.test(line)) {
                    var items: string[] = [];
                    while (i < lines.length && (m = lines[i].match(/^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/))) {
                        var checked = m[1].toLowerCase() === 'x';
                        items.push('<li' + (checked ? ' class="checked"' : '') +
                            '><span class="check-box" contenteditable="false">' +
                            (checked ? '☑' : '☐') + '</span>' +
                            inlineMarkdownToHTML(m[2]) + '</li>');
                        i++;
                    }
                    out.push('<ul class="checklist">' + items.join('') + '</ul>');
                } else if (/^\s*[-*+]\s+/.test(line)) {
                    var ul: string[] = [];
                    while (i < lines.length && (m = lines[i].match(/^\s*[-*+]\s+(.*)$/)) &&
                           !/^\s*[-*+]\s+\[[ xX]\]/.test(lines[i])) {
                        ul.push('<li>' + inlineMarkdownToHTML(m[1]) + '</li>'); i++;
                    }
                    out.push('<ul>' + ul.join('') + '</ul>');
                } else if (/^\s*\d+[.)]\s+/.test(line)) {
                    var ol: string[] = [];
                    while (i < lines.length && (m = lines[i].match(/^\s*\d+[.)]\s+(.*)$/))) {
                        ol.push('<li>' + inlineMarkdownToHTML(m[1]) + '</li>'); i++;
                    }
                    out.push('<ol>' + ol.join('') + '</ol>');
                } else if (line.indexOf('|') !== -1 && i + 1 < lines.length &&
                           /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1]) && lines[i + 1].indexOf('-') !== -1) {
                    function splitRow(r: string) {
                        return r.trim().replace(/^\||\|$/g, '').split('|')
                            .map(function (c) { return c.trim(); });
                    }
                    var head = splitRow(line); i += 2;
                    var bodyRows: string[][] = [];
                    while (i < lines.length && lines[i].indexOf('|') !== -1 && lines[i].trim()) {
                        bodyRows.push(splitRow(lines[i])); i++;
                    }
                    out.push('<table><thead><tr>' +
                        head.map(function (c) { return '<th>' + inlineMarkdownToHTML(c) + '</th>'; }).join('') +
                        '</tr></thead><tbody>' +
                        bodyRows.map(function (r) {
                            return '<tr>' + head.map(function (_cell: string, j: number) {
                                return '<td>' + inlineMarkdownToHTML(r[j] || '') + '</td>';
                            }).join('') + '</tr>';
                        }).join('') + '</tbody></table>');
                } else {
                    var para: string[] = [line.trim()]; i++;
                    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) {
                        para.push(lines[i].trim()); i++;
                    }
                    out.push('<p>' + inlineMarkdownToHTML(para.join(' ')) + '</p>');
                }
            }
            return sanitizeHTML(out.join(''));
        }

        /* ---- Page setup: size / orientation / margins / header / footer ----
           Model (also stored in .jdoc v2 and the autosave draft):
           { layout: {size, orientation, margins:{top,bottom,left,right} (mm)},
             header:{text,align}, footer:{text,align},
             differentFirstPage, firstHeader:{text,align}, firstFooter:{text,align} }
           Header/footer text may contain {page} and {pages} field tokens. */
        var PAGE_SIZES_MM: Record<string, { width: number; height: number }> = {
            A4: { width: 210, height: 297 },
            A5: { width: 148, height: 210 },
            Letter: { width: 215.9, height: 279.4 },
            Legal: { width: 215.9, height: 355.6 }
        };
        function defaultPageSetup(): PageSetup {
            return {
                layout: { size: 'A4', orientation: 'portrait',
                          margins: { top: 20, bottom: 20, left: 15, right: 15 } },
                header: { text: '', align: 'center' },
                footer: { text: 'Page {page} of {pages}', align: 'center' },
                differentFirstPage: false,
                firstHeader: { text: '', align: 'center' },
                firstFooter: { text: '', align: 'center' }
            };
        }
        function pageDimensionsMm(layout: PageLayout) {
            var size = PAGE_SIZES_MM[layout.size] || PAGE_SIZES_MM.A4;
            return layout.orientation === 'landscape'
                ? { width: size.height, height: size.width }
                : { width: size.width, height: size.height };
        }
        function normaliseHeaderFooter(value: unknown,
                                       fallback: HeaderFooter): HeaderFooter {
            var bag = (value && typeof value === 'object')
                ? value as { align?: unknown; text?: unknown } : null;
            var align = bag ? String(bag.align || '').toLowerCase() : '';
            if (align === 'centre') align = 'center';
            if (align !== 'left' && align !== 'center' && align !== 'right') {
                align = fallback.align;
            }
            var text = bag && typeof bag.text === 'string'
                ? bag.text.replace(/\r\n?/g, ' ').replace(/\n/g, ' ').slice(0, 500)
                : fallback.text;
            return { text: text, align: align };
        }
        // Validate/clamp any page-setup-shaped input (file, draft, ODT import,
        // settings dialog) into a complete, safe model. Margins are clamped
        // so at least 20mm of content width/height always remains.
        function normalisePageSetup(input: unknown): PageSetup {
            var out = defaultPageSetup();
            if (!input || typeof input !== 'object') return out;
            var bag = input as { layout?: unknown; header?: unknown;
                footer?: unknown; differentFirstPage?: unknown;
                firstHeader?: unknown; firstFooter?: unknown };
            var layout = (bag.layout && typeof bag.layout === 'object'
                ? bag.layout : {}) as { size?: unknown;
                    orientation?: unknown; margins?: unknown };
            Object.keys(PAGE_SIZES_MM).forEach(function (name) {
                if (String(layout.size || '').toLowerCase() === name.toLowerCase()) {
                    out.layout.size = name;
                }
            });
            if (layout.orientation === 'landscape' || layout.orientation === 'portrait') {
                out.layout.orientation = layout.orientation;
            }
            var dims = pageDimensionsMm(out.layout);
            var margins = (layout.margins &&
                typeof layout.margins === 'object'
                ? layout.margins : {}) as Record<string, unknown>;
            var sides: [string, number][] =
                [['top', dims.height], ['bottom', dims.height],
                 ['left', dims.width], ['right', dims.width]];
            sides.forEach(function (pair) {
                var value = Number(margins[pair[0]]);
                if (isFinite(value)) {
                    var max = Math.max(0, pair[1] / 2 - 10);
                    out.layout.margins[pair[0]] =
                        Math.round(Math.min(max, Math.max(0, value)) * 10) / 10;
                }
            });
            out.header = normaliseHeaderFooter(bag.header, out.header);
            out.footer = normaliseHeaderFooter(bag.footer, out.footer);
            out.differentFirstPage = bag.differentFirstPage === true;
            out.firstHeader = normaliseHeaderFooter(bag.firstHeader, out.firstHeader);
            out.firstFooter = normaliseHeaderFooter(bag.firstFooter, out.firstFooter);
            return out;
        }
        // CSS content value for a header/footer: quoted text interleaved with
        // counter(page) / counter(pages) for the {page} / {pages} tokens.
        function headerFooterCssContent(text: unknown) {
            var parts = String(text || '').split(/(\{page\}|\{pages\})/);
            var out: string[] = [];
            parts.forEach(function (part) {
                if (part === '{page}') out.push('counter(page)');
                else if (part === '{pages}') out.push('counter(pages)');
                else if (part) {
                    out.push('"' + part.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
                        .replace(/[\u0000-\u001f]/g, ' ') + '"');
                }
            });
            return out.length ? out.join(' ') : 'none';
        }
        // @page rules honouring the layout, with header/footer in the page
        // margin boxes. Browsers without margin-box support (older Firefox/
        // Safari) still get the size and margins; the header/footer text is
        // then left to the browser's own print header/footer.
        function printCssForPageSetup(input: unknown) {
            var setup = normalisePageSetup(input);
            var dims = pageDimensionsMm(setup.layout);
            var m = setup.layout.margins;
            function boxes(header: HeaderFooter, footer: HeaderFooter,
                           overrideAll: boolean) {
                var map: Record<string, string> =
                    { 'top-left': 'none', 'top-center': 'none', 'top-right': 'none',
                      'bottom-left': 'none', 'bottom-center': 'none',
                      'bottom-right': 'none' };
                var used: Record<string, boolean> = {};
                if (header.text.trim()) {
                    map['top-' + header.align] = headerFooterCssContent(header.text);
                    used['top-' + header.align] = true;
                }
                if (footer.text.trim()) {
                    map['bottom-' + footer.align] = headerFooterCssContent(footer.text);
                    used['bottom-' + footer.align] = true;
                }
                return Object.keys(map).filter(function (box) {
                    return overrideAll || used[box];
                }).map(function (box) {
                    return '@' + box + ' { content: ' + map[box] +
                        '; font-size: 9pt; color: #444444; }';
                }).join(' ');
            }
            var base = 'size: ' + dims.width + 'mm ' + dims.height + 'mm; margin: ' +
                m.top + 'mm ' + m.right + 'mm ' + m.bottom + 'mm ' + m.left + 'mm;';
            var css = '@page { ' + base + ' ' +
                boxes(setup.header, setup.footer, false) + ' }';
            if (setup.differentFirstPage) {
                // overrideAll so a regular header/footer box is suppressed on
                // page 1 when the first-page version is blank or elsewhere.
                css += ' @page :first { ' + base + ' ' +
                    boxes(setup.firstHeader, setup.firstFooter, true) + ' }';
            }
            return css;
        }

        // Validate + convert a loaded file's text. Returns
        // {html, pageSetup, bibliography} or throws. Nothing is
        // renamed/applied by the caller unless this succeeds. Formats
        // without page setup/bibliography get the defaults, so a previous
        // document's header/footer/entries never leak into an import.
        // A .bib file is flagged bibTeXOnly: its entries merge into the
        // current document instead of replacing it.
        function parseDocumentFile(filename: unknown, text: string): LoadedDocument {
            var ext = (String(filename).split('.').pop() || '').toLowerCase();
            if (ext === 'jdoc' || ext === 'json') {
                var parsed: unknown = JSON.parse(text); // throws on invalid JSON
                if (!parsed || typeof parsed !== 'object' ||
                    typeof (parsed as { content?: unknown }).content !== 'string') {
                    throw new Error('Document file has no string "content" field');
                }
                var data = parsed as { content: string; format?: unknown;
                    version?: unknown; bibliography?: unknown;
                    pageSetup?: unknown };
                // .jdoc files carry a format marker; legacy .json saves have
                // none (version was the string '1.0'). Reject other formats.
                // v1 has no pageSetup; v2 adds layout/header/footer;
                // v3 adds the bibliography (entries/citation style).
                if (data.format !== undefined && data.format !== 'jdoc') {
                    throw new Error('Unsupported document format: ' + data.format);
                }
                if (data.version !== undefined && data.version !== 1 &&
                    data.version !== '1.0' && data.version !== 2 &&
                    data.version !== 3) {
                    throw new Error('Unsupported document version: ' + data.version);
                }
                var loadedBib = normaliseBibliography(data.bibliography);
                return { html: refreshBibliographyHTML(
                             sanitizeHTML(data.content), loadedBib),
                         pageSetup: normalisePageSetup(data.pageSetup),
                         bibliography: loadedBib };
            }
            if (ext === 'bib') {
                var bibEntries = parseBibTeX(text);
                if (!bibEntries.length) {
                    throw new Error('No BibTeX entries found in that file');
                }
                var bibOnly = defaultBibliography();
                bibOnly.entries = bibEntries;
                return { html: '', pageSetup: defaultPageSetup(),
                         bibliography: bibOnly, bibTeXOnly: true };
            }
            if (ext === 'txt') {
                return { html: textToHTML(text), pageSetup: defaultPageSetup(),
                         bibliography: defaultBibliography() };
            }
            if (ext === 'md' || ext === 'markdown') {
                return { html: markdownToHTML(text), pageSetup: defaultPageSetup(),
                         bibliography: defaultBibliography() };
            }
            if (ext === 'html' || ext === 'htm') {
                var doc = new DOMParser().parseFromString(String(text), 'text/html');
                var importedHtml = sanitizeHTML(doc.body.innerHTML);
                var derivedBib = deriveBibliographyFromHTML(importedHtml);
                return { html: refreshBibliographyHTML(importedHtml, derivedBib),
                         pageSetup: defaultPageSetup(),
                         bibliography: derivedBib };
            }
            throw new Error('Unsupported file type: .' + ext);
        }
        // Back-compat wrapper: sanitised HTML only.
        function parseLoadedDocument(filename: unknown, text: string) {
            return parseDocumentFile(filename, text).html;
        }

        /* ---- Native PDF export (own code, no library) ----
           .jdoc content (HTML subset) -> PDF 1.4, written from
           scratch: a small HTML parser, a serif layout engine
           (Times base-14 fonts, metric widths below), pagination
           with headers/footers/page numbers from the page setup,
           tables, lists, pre, and embedded images. JPEG is embedded
           as DCTDecode; 8-bit grayscale/RGB PNG is embedded by
           passing its IDAT zlib stream through as FlateDecode with
           PNG predictors (no decode/re-encode). Other image kinds
           (alpha/palette/interlaced PNG, GIF, WebP) become a labelled
           placeholder box rather than failing the export. Text is
           WinAnsi: box-drawing and arrows are transliterated to
           ASCII so diagrams stay readable; anything else unmappable
           becomes '?'. Deliberately DOM-free so the same code runs
           in LenaOS's browser and under Node for tests
           (tests/pdf_export.py extracts this marked section). */
        /*PDF-EXPORT-BEGIN*/
        var PDF_PAGE_MM: Record<string, number[]> = { A4: [210, 297], A5: [148, 210],
                            Letter: [215.9, 279.4], Legal: [215.9, 355.6] };
        // Times advance widths (1/1000 em), ASCII 32..126, for
        // regular/bold/italic/bold-italic. Liberation Serif metrics
        // (metric-compatible with Times) extracted 15 Dec 2026.
        var PDF_WIDTHS: Record<string, number[]> = {
            r: [250, 333, 408, 500, 500, 833, 778, 180, 333, 333, 500, 564, 250, 333, 250, 278, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 278, 278, 564, 564, 564, 444, 921, 722, 667, 667, 722, 611, 556, 722, 722, 333, 389, 722, 611, 889, 722, 722, 556, 722, 667, 556, 611, 722, 722, 944, 722, 722, 611, 333, 278, 333, 469, 500, 333, 444, 500, 444, 500, 444, 333, 500, 500, 278, 278, 500, 278, 778, 500, 500, 500, 500, 333, 389, 278, 500, 500, 722, 500, 500, 444, 480, 200, 480, 541], b: [250, 333, 555, 500, 500, 1000, 833, 278, 333, 333, 500, 570, 250, 333, 250, 278, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 333, 333, 570, 570, 570, 500, 930, 722, 667, 722, 722, 667, 611, 778, 778, 389, 500, 778, 667, 944, 722, 778, 611, 778, 722, 556, 667, 722, 722, 1000, 722, 722, 667, 333, 278, 333, 581, 500, 333, 500, 556, 444, 556, 444, 333, 500, 556, 278, 333, 556, 278, 833, 556, 500, 556, 556, 444, 389, 333, 556, 500, 722, 500, 500, 444, 394, 220, 394, 520], i: [250, 333, 420, 500, 500, 833, 778, 214, 333, 333, 500, 675, 250, 333, 250, 278, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 333, 333, 675, 675, 675, 500, 920, 611, 611, 667, 722, 611, 611, 722, 722, 333, 444, 667, 556, 833, 667, 722, 611, 722, 611, 500, 556, 722, 611, 833, 611, 556, 556, 389, 278, 389, 422, 500, 333, 500, 500, 444, 500, 444, 278, 500, 500, 278, 278, 444, 278, 722, 500, 500, 500, 500, 389, 389, 278, 500, 444, 667, 444, 444, 389, 400, 275, 400, 541], bi: [250, 389, 555, 500, 500, 833, 778, 278, 333, 333, 500, 570, 250, 333, 250, 278, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 333, 333, 570, 570, 570, 500, 832, 667, 667, 667, 722, 667, 667, 722, 778, 389, 500, 667, 611, 889, 722, 722, 611, 722, 667, 556, 611, 722, 667, 889, 667, 611, 611, 333, 278, 333, 570, 500, 333, 500, 500, 444, 500, 444, 333, 500, 556, 278, 278, 500, 278, 778, 556, 500, 500, 500, 389, 389, 278, 556, 444, 667, 500, 444, 389, 348, 220, 348, 570]
        };
        var PDF_WIDTHS_X: Record<string, Record<number, number>> = {
            r: {160: 250, 163: 500, 169: 760, 174: 760, 176: 400, 183: 333, 215: 564, 223: 500, 224: 444, 225: 444, 226: 444, 228: 444, 231: 444, 232: 444, 233: 444, 234: 444, 241: 500, 246: 500, 247: 549, 252: 500, 8211: 500, 8212: 1000, 8216: 333, 8217: 333, 8220: 444, 8221: 444, 8226: 350, 8230: 1000, 8364: 500}, b: {160: 250, 163: 500, 169: 747, 174: 747, 176: 400, 183: 333, 215: 570, 223: 556, 224: 500, 225: 500, 226: 500, 228: 500, 231: 444, 232: 444, 233: 444, 234: 444, 241: 556, 246: 500, 247: 549, 252: 556, 8211: 500, 8212: 1000, 8216: 333, 8217: 333, 8220: 500, 8221: 500, 8226: 350, 8230: 1000, 8364: 500}, i: {160: 250, 163: 500, 169: 760, 174: 760, 176: 400, 183: 250, 215: 675, 223: 500, 224: 500, 225: 500, 226: 500, 228: 500, 231: 444, 232: 444, 233: 444, 234: 444, 241: 500, 246: 500, 247: 549, 252: 500, 8211: 500, 8212: 889, 8216: 333, 8217: 333, 8220: 556, 8221: 556, 8226: 350, 8230: 889, 8364: 500}, bi: {160: 250, 163: 500, 169: 747, 174: 747, 176: 400, 183: 250, 215: 570, 223: 500, 224: 500, 225: 500, 226: 500, 228: 500, 231: 444, 232: 444, 233: 444, 234: 444, 241: 556, 246: 500, 247: 549, 252: 556, 8211: 500, 8212: 1000, 8216: 333, 8217: 333, 8220: 500, 8221: 500, 8226: 350, 8230: 1000, 8364: 500}
        };
        var PDF_WINANSI: Record<number, number> = { 8364: 0x80, 8218: 0x82, 402: 0x83, 8222: 0x84,
            8230: 0x85, 8224: 0x86, 8225: 0x87, 710: 0x88, 8240: 0x89,
            352: 0x8A, 8249: 0x8B, 338: 0x8C, 381: 0x8E, 8216: 0x91,
            8217: 0x92, 8220: 0x93, 8221: 0x94, 8226: 0x95, 8211: 0x96,
            8212: 0x97, 732: 0x98, 8482: 0x99, 353: 0x9A, 8250: 0x9B,
            339: 0x9C, 382: 0x9E, 376: 0x9F };
        var PDF_TRANSLIT: Record<number, string> = { 0x2500: '-', 0x2502: '|', 0x251C: '+',
            0x2524: '+', 0x250C: '+', 0x2510: '+', 0x2514: '+', 0x2518: '+',
            0x252C: '+', 0x2534: '+', 0x253C: '+', 0x2550: '=', 0x2551: '|',
            0x2192: '->', 0x2190: '<-', 0x2194: '<->', 0x21D2: '=>',
            0x2264: '<=', 0x2265: '>=', 0x2260: '!=', 0x2248: '~=',
            0x2713: '[x]', 0x2714: '[x]', 0x2717: '[ ]', 0x2610: '[ ]',
            0x2611: '[x]', 0x00D7: '\u00d7', 0x2212: '-', 0x2010: '-',
            0x2011: '-', 0x00AD: '', 0x200B: '', 0xFEFF: '' };
        function pdfCleanText(text: string) {
            var out = '';
            for (var i = 0; i < text.length; i++) {
                var cp = text.charCodeAt(i);
                if (cp === 0xD83D || (cp >= 0xD800 && cp <= 0xDFFF)) {
                    if (cp >= 0xD800 && cp <= 0xDBFF) i++; // surrogate pair
                    out += '?';
                } else if (cp < 0x20) {
                    out += (cp === 9 ? '    ' : ' ');
                } else if (PDF_TRANSLIT[cp] !== undefined &&
                           !(cp >= 0xA0 && cp <= 0xFF)) {
                    out += PDF_TRANSLIT[cp];
                } else if (cp <= 0xFF || PDF_WINANSI[cp] !== undefined) {
                    out += text[i];
                } else if (PDF_TRANSLIT[cp] !== undefined) {
                    out += PDF_TRANSLIT[cp];
                } else {
                    out += '?';
                }
            }
            return out;
        }
        function pdfFontKey(fmt: PdfFmt): string {
            if (fmt.code) return fmt.bold ? 'cb' : 'c';
            return fmt.bold ? (fmt.italic ? 'bi' : 'b')
                            : (fmt.italic ? 'i' : 'r');
        }
        function pdfTextWidth(text: string, fmt: PdfFmt, size: number) {
            var key = pdfFontKey(fmt);
            if (key === 'c' || key === 'cb') return text.length * 0.6 * size;
            var table = PDF_WIDTHS[key], extra = PDF_WIDTHS_X[key], w = 0;
            for (var i = 0; i < text.length; i++) {
                var cp = text.charCodeAt(i);
                w += (cp >= 32 && cp <= 126) ? table[cp - 32]
                     : (extra[cp] !== undefined ? extra[cp] : 500);
            }
            return w * size / 1000;
        }
        function pdfEscapeString(text: string) {
            var out = '';
            for (var i = 0; i < text.length; i++) {
                var cp = text.charCodeAt(i);
                var byte = cp <= 0xFF ? cp : (PDF_WINANSI[cp] || 0x3F);
                if (byte === 0x28 || byte === 0x29 || byte === 0x5C) {
                    out += '\\' + String.fromCharCode(byte);
                } else if (byte < 0x20 || byte > 0x7E) {
                    var oct = byte.toString(8);
                    out += '\\' + ('000' + oct).slice(-3);
                } else {
                    out += String.fromCharCode(byte);
                }
            }
            return out;
        }
        /* -- tiny HTML parser for the editor's subset -- */
        var PDF_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"',
            apos: "'", nbsp: '\u00a0', mdash: '\u2014', ndash: '\u2013',
            hellip: '\u2026', lsquo: '\u2018', rsquo: '\u2019',
            ldquo: '\u201c', rdquo: '\u201d', bull: '\u2022',
            middot: '\u00b7', copy: '\u00a9', reg: '\u00ae',
            deg: '\u00b0', times: '\u00d7', divide: '\u00f7',
            pound: '\u00a3', euro: '\u20ac', laquo: '\u00ab',
            raquo: '\u00bb', eacute: '\u00e9', egrave: '\u00e8' };
        function pdfDecodeEntities(text: unknown) {
            return String(text).replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g,
                function (whole: string, body: string) {
                    if (body[0] === '#') {
                        var cp = body[1] === 'x' || body[1] === 'X'
                            ? parseInt(body.slice(2), 16)
                            : parseInt(body.slice(1), 10);
                        return isFinite(cp) && cp > 0 && cp < 0x110000
                            ? String.fromCodePoint(cp) : whole;
                    }
                    return PDF_ENTITIES[body] !== undefined
                        ? PDF_ENTITIES[body] : whole;
                });
        }
        function pdfParseHtml(html: unknown): PdfNode {
            var root: PdfNode = { tag: '#root', attrs: {}, children: [] };
            var stack: PdfNode[] = [root];
            var voidTags: Record<string, number> =
                { img: 1, br: 1, hr: 1, meta: 1, link: 1, input: 1, col: 1 };
            var re = /<!--[\s\S]*?-->|<!DOCTYPE[^>]*>|<\/?[a-zA-Z][^>]*>|[^<]+/g;
            var m: RegExpExecArray | null;
            while ((m = re.exec(String(html || ''))) !== null) {
                var tok = m[0];
                if (tok[0] !== '<') {
                    stack[stack.length - 1].children.push(
                        { tag: '#text', text: pdfDecodeEntities(tok),
                          attrs: {}, children: [] });
                    continue;
                }
                if (tok[1] === '!') continue;
                var close = /^<\/\s*([a-zA-Z0-9]+)/.exec(tok);
                if (close) {
                    var name = close[1].toLowerCase();
                    for (var i = stack.length - 1; i > 0; i--) {
                        if (stack[i].tag === name) { stack.length = i; break; }
                    }
                    continue;
                }
                var open = /^<\s*([a-zA-Z0-9]+)([\s\S]*?)\/?>$/.exec(tok);
                if (!open) continue;
                var tag = open[1].toLowerCase();
                var attrs: Record<string, string> = {};
                var attrRe = /([a-zA-Z-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
                var am: RegExpExecArray | null;
                while ((am = attrRe.exec(open[2])) !== null) {
                    attrs[am[1].toLowerCase()] = pdfDecodeEntities(
                        am[2] !== undefined ? am[2]
                        : am[3] !== undefined ? am[3] : am[4]);
                }
                // Implicit closes the editor's HTML can rely on.
                var top = stack[stack.length - 1].tag;
                if ((tag === 'p' || tag === 'div' || /^h[1-6]$/.test(tag) ||
                     tag === 'ul' || tag === 'ol' || tag === 'table' ||
                     tag === 'blockquote' || tag === 'pre') && top === 'p') {
                    stack.pop();
                } else if (tag === 'li' && top === 'li') {
                    stack.pop();
                } else if ((tag === 'td' || tag === 'th') &&
                           (top === 'td' || top === 'th')) {
                    stack.pop();
                } else if (tag === 'tr') {
                    while (stack.length > 1 &&
                           /^(td|th|tr)$/.test(stack[stack.length - 1].tag)) {
                        stack.pop();
                    }
                }
                var node: PdfNode = { tag: tag, attrs: attrs, children: [] };
                stack[stack.length - 1].children.push(node);
                if (!voidTags[tag] && !/\/>$/.test(tok)) stack.push(node);
            }
            return root;
        }
        function pdfParseStyle(style: string | undefined): Record<string, string> {
            var out: Record<string, string> = {};
            String(style || '').split(';').forEach(function (decl) {
                var at = decl.indexOf(':');
                if (at > 0) {
                    out[decl.slice(0, at).trim().toLowerCase()] =
                        decl.slice(at + 1).trim().toLowerCase();
                }
            });
            return out;
        }
        function pdfStyleSize(style: Record<string, string>, fallback: number) {
            var v = style['font-size'];
            if (!v) return fallback;
            var n = parseFloat(v);
            if (!isFinite(n) || n <= 0) return fallback;
            if (/px$/.test(v)) n *= 0.75;
            else if (/em$/.test(v)) n *= fallback;
            else if (/%$/.test(v)) n = fallback * n / 100;
            return Math.min(72, Math.max(6, n));
        }
        function pdfStyleColor(style: Record<string, string>): number[] | null {
            var v = style.color;
            if (!v) return null;
            var m = /^#([0-9a-f]{6})$/.exec(v) || /^#([0-9a-f]{3})$/.exec(v);
            if (m) {
                var h = m[1];
                if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
                return [parseInt(h.slice(0, 2), 16) / 255,
                        parseInt(h.slice(2, 4), 16) / 255,
                        parseInt(h.slice(4, 6), 16) / 255];
            }
            m = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(v);
            if (m) return [+m[1] / 255, +m[2] / 255, +m[3] / 255];
            return null;
        }
        /* -- flatten the tree into layout blocks -- */
        function pdfBase64Decode(text: string) {
            var table: Record<string, number> = {};
            var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' +
                        'abcdefghijklmnopqrstuvwxyz0123456789+/';
            for (var i = 0; i < chars.length; i++) table[chars[i]] = i;
            var clean = String(text).replace(/[^A-Za-z0-9+/=]/g, '');
            var bytes: number[] = [];
            for (var j = 0; j < clean.length; j += 4) {
                var a = table[clean[j]], b = table[clean[j + 1]];
                var c = clean[j + 2] === '=' ? 0 : table[clean[j + 2]];
                var d = clean[j + 3] === '=' ? 0 : table[clean[j + 3]];
                if (a === undefined || b === undefined) break;
                bytes.push((a << 2) | (b >> 4));
                if (clean[j + 2] !== '=' && c !== undefined) {
                    bytes.push(((b & 15) << 4) | (c >> 2));
                }
                if (clean[j + 3] !== '=' && d !== undefined) {
                    bytes.push(((c & 3) << 6) | d);
                }
            }
            return new Uint8Array(bytes);
        }
        // Image XObject description, or null (placeholder) when the
        // encoding cannot be embedded without a decoder.
        function pdfImageInfo(src: string | undefined): PdfImageInfo | null {
            var m = /^data:image\/(png|jpe?g);base64,([\s\S]+)$/i
                .exec(String(src || ''));
            if (!m) return null;
            var data = pdfBase64Decode(m[2]);
            if (/^jpe?g$/i.test(m[1])) {
                var i = 2;
                while (i + 9 < data.length) {
                    if (data[i] !== 0xFF) { i++; continue; }
                    var marker = data[i + 1];
                    if (marker === 0xC0 || marker === 0xC1 || marker === 0xC2) {
                        var comps = data[i + 9];
                        return { width: (data[i + 7] << 8) | data[i + 8],
                                 height: (data[i + 5] << 8) | data[i + 6],
                                 bits: data[i + 4], stream: data,
                                 filter: 'DCTDecode',
                                 colorSpace: comps === 1 ? 'DeviceGray'
                                     : comps === 4 ? 'DeviceCMYK' : 'DeviceRGB',
                                 decode: comps === 4
                                     ? ' /Decode [1 0 1 0 1 0 1 0]' : '' };
                    }
                    if (marker === 0xD8 || marker === 0x01 ||
                        (marker >= 0xD0 && marker <= 0xD7)) { i += 2; continue; }
                    i += 2 + ((data[i + 2] << 8) | data[i + 3]);
                }
                return null;
            }
            // PNG: 8-bit gray/RGB, non-interlaced. IDAT is a zlib
            // stream; PDF FlateDecode with PNG predictors reads it
            // as-is, so pixels are never decoded here.
            if (data.length < 33 || data[0] !== 0x89 || data[1] !== 0x50) {
                return null;
            }
            var width = 0, height = 0, depth = 0, colour = -1, interlace = 1;
            var idat: Uint8Array[] = [], pos = 8;
            while (pos + 12 <= data.length) {
                var len = (data[pos] << 24 | data[pos + 1] << 16 |
                           data[pos + 2] << 8 | data[pos + 3]) >>> 0;
                var type = String.fromCharCode(data[pos + 4], data[pos + 5],
                                               data[pos + 6], data[pos + 7]);
                if (type === 'IHDR' && len >= 13) {
                    width = (data[pos + 8] << 24 | data[pos + 9] << 16 |
                             data[pos + 10] << 8 | data[pos + 11]) >>> 0;
                    height = (data[pos + 12] << 24 | data[pos + 13] << 16 |
                              data[pos + 14] << 8 | data[pos + 15]) >>> 0;
                    depth = data[pos + 16]; colour = data[pos + 17];
                    interlace = data[pos + 20];
                } else if (type === 'IDAT') {
                    idat.push(data.subarray(pos + 8, pos + 8 + len));
                } else if (type === 'IEND') break;
                pos += 12 + len;
            }
            if (!width || !height || depth !== 8 || interlace !== 0 ||
                (colour !== 0 && colour !== 2) || !idat.length) return null;
            var total = idat.reduce(function (n, c) { return n + c.length; }, 0);
            var stream = new Uint8Array(total), at = 0;
            idat.forEach(function (c) { stream.set(c, at); at += c.length; });
            var colours = colour === 0 ? 1 : 3;
            return { width: width, height: height, bits: 8, stream: stream,
                     filter: 'FlateDecode',
                     colorSpace: colours === 1 ? 'DeviceGray' : 'DeviceRGB',
                     decode: ' /DecodeParms << /Predictor 15 /Colors ' +
                         colours + ' /BitsPerComponent 8 /Columns ' +
                         width + ' >>' };
        }
        function pdfFlatten(root: PdfNode): PdfBlock[] {
            var blocks: PdfBlock[] = [];
            var HEADINGS: Record<string, number> =
                { h1: 22, h2: 16, h3: 13.5, h4: 12, h5: 11, h6: 10.5 };
            function inlineRuns(node: PdfNode, fmt: PdfFmt, runs: PdfRun[]): PdfRun[] {
                node.children.forEach(function (child) {
                    if (child.tag === '#text') {
                        runs.push({ text: pdfCleanText(child.text || ''), fmt: fmt });
                        return;
                    }
                    var style = pdfParseStyle(child.attrs.style);
                    var next: PdfFmt = { bold: fmt.bold, italic: fmt.italic,
                                 code: fmt.code, underline: fmt.underline,
                                 strike: fmt.strike, size: fmt.size,
                                 color: fmt.color, leading: fmt.leading };
                    if (child.tag === 'strong' || child.tag === 'b') next.bold = true;
                    if (child.tag === 'em' || child.tag === 'i') next.italic = true;
                    if (child.tag === 'code' || child.tag === 'kbd' ||
                        child.tag === 'samp') next.code = true;
                    if (child.tag === 'u') next.underline = true;
                    if (child.tag === 's' || child.tag === 'del' ||
                        child.tag === 'strike') next.strike = true;
                    if (child.tag === 'small') next.size = fmt.size * 0.85;
                    if (child.tag === 'big') next.size = fmt.size * 1.2;
                    if (child.tag === 'sub' || child.tag === 'sup') {
                        next.size = fmt.size * 0.75;
                    }
                    if (/bold|[6-9]00/.test(style['font-weight'] || '')) next.bold = true;
                    if (/italic|oblique/.test(style['font-style'] || '')) next.italic = true;
                    if (/underline/.test(style['text-decoration'] || '')) next.underline = true;
                    if (/line-through/.test(style['text-decoration'] || '')) next.strike = true;
                    if (/mono|courier|consolas/.test(style['font-family'] || '')) next.code = true;
                    next.size = pdfStyleSize(style, next.size);
                    var colour = pdfStyleColor(style);
                    if (colour) next.color = colour;
                    if (child.tag === 'br') {
                        runs.push({ br: true, fmt: next });
                    } else if (child.tag === 'img') {
                        runs.push({ img: child, fmt: next });
                    } else if (child.tag !== 'script' && child.tag !== 'style') {
                        inlineRuns(child, next, runs);
                    }
                });
                return runs;
            }
            function runsText(runs: PdfRun[]) {
                return runs.map(function (r) { return r.text || ''; }).join('');
            }
            function emitPara(node: PdfNode, fmt: PdfFmt,
                              opts?: { align?: string; indent?: number;
                                  bullet?: string; spaceBefore?: number;
                                  spaceAfter?: number; keepNext?: boolean }) {
                opts = opts || {};
                var runs = inlineRuns(node, fmt, []);
                // An image alone (or among images) is its own block.
                var images = runs.filter(function (r) { return r.img; });
                if (images.length &&
                    !runsText(runs).trim()) {
                    images.forEach(function (r) {
                        if (r.img) blocks.push({ type: 'image', node: r.img });
                    });
                    return;
                }
                runs = runs.filter(function (r) { return !r.img; });
                images.forEach(function (r) {
                    if (r.img) blocks.push({ type: 'image', node: r.img });
                });
                if (!runsText(runs).trim() &&
                    !runs.some(function (r) { return r.br; })) return;
                var style = pdfParseStyle(node.attrs.style);
                blocks.push({ type: 'para', runs: runs,
                    size: fmt.size, leading: fmt.leading || 1.45,
                    align: opts.align || style['text-align'] || 'left',
                    indent: opts.indent || 0, bullet: opts.bullet || '',
                    spaceBefore: opts.spaceBefore || 0,
                    spaceAfter: opts.spaceAfter !== undefined
                        ? opts.spaceAfter : fmt.size * 0.55,
                    keepNext: !!opts.keepNext });
            }
            function walk(node: PdfNode, fmt: PdfFmt, indent: number) {
                var inline: PdfNode = { tag: '#inline', attrs: {}, children: [] };
                function flush() {
                    if (inline.children.length) {
                        emitPara(inline, fmt, { indent: indent });
                        inline.children = [];
                    }
                }
                node.children.forEach(function (child) {
                    if (child.tag === '#text') {
                        inline.children.push(child);
                        return;
                    }
                    var style = pdfParseStyle(child.attrs.style);
                    var next: PdfFmt = { bold: fmt.bold, italic: fmt.italic,
                                 code: fmt.code, underline: fmt.underline,
                                 strike: fmt.strike, color: fmt.color,
                                 size: pdfStyleSize(style, fmt.size),
                                 leading: fmt.leading };
                    var lh = parseFloat(style['line-height']);
                    if (isFinite(lh) && lh > 0) {
                        next.leading = lh < 4 ? lh : lh / next.size;
                    }
                    if (/mono|courier|consolas/.test(style['font-family'] || '')) next.code = true;
                    var colour = pdfStyleColor(style);
                    if (colour) next.color = colour;
                    if (HEADINGS[child.tag]) {
                        flush();
                        var hfmt: PdfFmt = { bold: true, italic: next.italic,
                            code: false, underline: false, strike: false,
                            color: next.color,
                            size: pdfStyleSize(style, HEADINGS[child.tag]),
                            leading: 1.25 };
                        emitPara(child, hfmt, { indent: indent, keepNext: true,
                            spaceBefore: HEADINGS[child.tag] * 0.9,
                            spaceAfter: HEADINGS[child.tag] * 0.45,
                            align: style['text-align'] });
                    } else if (child.tag === 'p') {
                        flush();
                        emitPara(child, next, { indent: indent });
                    } else if (child.tag === 'pre') {
                        flush();
                        var text = '';
                        (function collect(n: PdfNode) {
                            n.children.forEach(function (c) {
                                if (c.tag === '#text') text += c.text || '';
                                else if (c.tag === 'br') text += '\n';
                                else collect(c);
                            });
                        })(child);
                        blocks.push({ type: 'pre',
                            lines: text.replace(/\n$/, '').split('\n')
                                .map(function (line) {
                                    return pdfCleanText(line);
                                }),
                            indent: indent });
                    } else if (child.tag === 'hr') {
                        flush();
                        blocks.push({ type: 'hr', indent: indent });
                    } else if (child.tag === 'blockquote') {
                        flush();
                        walk(child, { bold: next.bold, italic: true,
                            code: next.code, underline: false, strike: false,
                            color: next.color, size: next.size,
                            leading: next.leading }, indent + 18);
                    } else if (child.tag === 'ul' || child.tag === 'ol') {
                        flush();
                        var n = 0;
                        child.children.forEach(function (li) {
                            if (li.tag !== 'li') return;
                            n++;
                            var bullet = child.tag === 'ol'
                                ? n + '.' : '\u2022';
                            var sublists = li.children.filter(function (c) {
                                return c.tag === 'ul' || c.tag === 'ol';
                            });
                            var own: PdfNode = { tag: 'li', attrs: li.attrs,
                                children: li.children.filter(function (c) {
                                    return c.tag !== 'ul' && c.tag !== 'ol';
                                }) };
                            emitPara(own, next, { indent: indent + 18,
                                bullet: bullet, spaceAfter: next.size * 0.3 });
                            sublists.forEach(function (sub) {
                                walk({ tag: '#root', attrs: {}, children: [sub] }, next, indent + 18);
                            });
                        });
                    } else if (child.tag === 'table') {
                        flush();
                        var rows: PdfTableRow[] = [];
                        (function collectRows(n: PdfNode, inHead: boolean) {
                            n.children.forEach(function (c) {
                                if (c.tag === 'tr') {
                                    var cells = c.children.filter(function (x) {
                                        return x.tag === 'td' || x.tag === 'th';
                                    }).map(function (cell) {
                                        return { runs: inlineRuns(cell,
                                                { bold: inHead ||
                                                        cell.tag === 'th',
                                                  italic: false, code: false,
                                                  underline: false,
                                                  strike: false,
                                                  color: next.color,
                                                  size: Math.min(next.size, 10.5),
                                                  leading: 1.3 }, []),
                                            header: inHead || cell.tag === 'th',
                                            colspan: Math.max(1,
                                                parseInt(cell.attrs.colspan, 10) || 1) };
                                    });
                                    if (cells.length) {
                                        rows.push({ cells: cells,
                                            header: cells.every(function (x) {
                                                return x.header;
                                            }) });
                                    }
                                } else if (c.tag === 'thead') {
                                    collectRows(c, true);
                                } else if (c.tag === 'tbody' || c.tag === 'tfoot') {
                                    collectRows(c, false);
                                }
                            });
                        })(child, false);
                        if (rows.length) {
                            blocks.push({ type: 'table', rows: rows,
                                          indent: indent });
                        }
                    } else if (child.tag === 'img') {
                        flush();
                        blocks.push({ type: 'image', node: child });
                    } else if (child.tag === 'div' || child.tag === 'section' ||
                               child.tag === 'article' || child.tag === 'main' ||
                               child.tag === 'figure' || child.tag === 'body' ||
                               child.tag === 'html' || child.tag === 'figcaption' ||
                               child.tag === 'header' || child.tag === 'footer') {
                        flush();
                        walk(child, next, indent);
                    } else if (child.tag !== 'script' && child.tag !== 'style' &&
                               child.tag !== 'head') {
                        inline.children.push(child);
                    }
                });
                flush();
            }
            walk(root, { bold: false, italic: false, code: false,
                         underline: false, strike: false, color: null,
                         size: 11, leading: 1.45 }, 0);
            return blocks;
        }
        /* Wrap runs into lines of positioned segments. */
        function pdfWrapRuns(runs: PdfRun[], width: number,
                             baseSize: number): PdfLine[] {
            var words: { text?: string; br?: boolean; fmt: PdfFmt;
                         trailingSpace?: boolean }[] = [];
            runs.forEach(function (run) {
                if (run.br) { words.push({ br: true, fmt: run.fmt }); return; }
                var parts = String(run.text || '').split(/(\s+)/);
                parts.forEach(function (part) {
                    if (!part) return;
                    if (/^\s+$/.test(part)) {
                        if (words.length && !words[words.length - 1].br) {
                            words[words.length - 1].trailingSpace = true;
                        }
                    } else {
                        words.push({ text: part, fmt: run.fmt });
                    }
                });
            });
            var lines: PdfLine[] = [], line: PdfLineItem[] = [], lineWidth = 0;
            function spaceWidth(fmt: PdfFmt) {
                return pdfTextWidth(' ', fmt, fmt.size || baseSize);
            }
            function pushLine() {
                lines.push({ items: line, width: lineWidth });
                line = []; lineWidth = 0;
            }
            words.forEach(function (word) {
                if (word.br) { pushLine(); return; }
                var size = word.fmt.size || baseSize;
                var wordText = word.text || '';
                var w = pdfTextWidth(wordText, word.fmt, size);
                var gap = line.length ? spaceWidth(word.fmt) : 0;
                if (line.length && lineWidth + gap + w > width) {
                    pushLine(); gap = 0;
                }
                if (w > width) {
                    // Split an over-long word by characters.
                    var rest = wordText;
                    while (rest) {
                        var room = width - lineWidth - gap;
                        var take = 0, tw = 0;
                        while (take < rest.length) {
                            var cw = pdfTextWidth(rest[take], word.fmt, size);
                            if (tw + cw > room && take > 0) break;
                            tw += cw; take++;
                        }
                        if (!take) take = 1;
                        line.push({ text: rest.slice(0, take), fmt: word.fmt,
                                    gap: gap, width: tw });
                        lineWidth += gap + tw;
                        rest = rest.slice(take);
                        gap = 0;
                        if (rest) pushLine();
                    }
                    return;
                }
                line.push({ text: wordText, fmt: word.fmt, gap: gap, width: w });
                lineWidth += gap + w;
            });
            if (line.length || !lines.length) pushLine();
            return lines;
        }
        function pdfNormaliseSetup(input: unknown): PdfSetup {
            var out: PdfSetup = { size: 'A4', orientation: 'portrait',
                        margins: { top: 20, bottom: 20, left: 15, right: 15 },
                        header: { text: '', align: 'center' },
                        footer: { text: 'Page {page} of {pages}', align: 'center' },
                        differentFirstPage: false,
                        firstHeader: { text: '', align: 'center' },
                        firstFooter: { text: '', align: 'center' } };
            if (!input || typeof input !== 'object') return out;
            var bag = input as { layout?: unknown; header?: unknown;
                footer?: unknown; differentFirstPage?: unknown;
                firstHeader?: unknown; firstFooter?: unknown };
            var layout = (bag.layout && typeof bag.layout === 'object'
                ? bag.layout : {}) as { size?: unknown;
                    orientation?: unknown; margins?: unknown };
            Object.keys(PDF_PAGE_MM).forEach(function (name) {
                if (String(layout.size || '').toLowerCase() ===
                    name.toLowerCase()) out.size = name;
            });
            if (layout.orientation === 'landscape') out.orientation = 'landscape';
            var margins = (layout.margins && typeof layout.margins === 'object'
                ? layout.margins : {}) as Record<string, unknown>;
            ['top', 'bottom', 'left', 'right'].forEach(function (side) {
                var v = Number(margins[side]);
                if (isFinite(v)) out.margins[side] = Math.min(60, Math.max(5, v));
            });
            function hf(value: unknown, fallback: HeaderFooter): HeaderFooter {
                var v = (value && typeof value === 'object')
                    ? value as { text?: unknown; align?: unknown } : null;
                if (!v || typeof v.text !== 'string') return fallback;
                var align = String(v.align || '').toLowerCase();
                if (align === 'centre') align = 'center';
                return { text: v.text.slice(0, 500),
                         align: /^(left|center|right)$/.test(align)
                             ? align : fallback.align };
            }
            out.header = hf(bag.header, out.header);
            out.footer = hf(bag.footer, out.footer);
            out.differentFirstPage = bag.differentFirstPage === true;
            out.firstHeader = hf(bag.firstHeader, out.firstHeader);
            out.firstFooter = hf(bag.firstFooter, out.firstFooter);
            return out;
        }
        var PDF_FONT_NAMES: Record<string, string> = { r: 'F1', b: 'F2', i: 'F3', bi: 'F4',
                               c: 'F5', cb: 'F6' };
        function pdfNum(n: number) {
            return String(Math.round(n * 100) / 100);
        }
        /* Layout blocks into pages of content-stream operators. */
        function pdfLayout(blocks: PdfBlock[], setup: PdfSetup): PdfLayoutResult {
            var dims = PDF_PAGE_MM[setup.size];
            var pageWmm = setup.orientation === 'landscape' ? dims[1] : dims[0];
            var pageHmm = setup.orientation === 'landscape' ? dims[0] : dims[1];
            var mm = 72 / 25.4;
            var pageW = pageWmm * mm, pageH = pageHmm * mm;
            var left = setup.margins.left * mm;
            var right = pageW - setup.margins.right * mm;
            var top = setup.margins.top * mm;
            var bottom = pageH - setup.margins.bottom * mm;
            var contentW = right - left;
            var pages: string[][] = [[]], images: PdfImageInfo[] = [];
            var y = top; // cursor, points from the top of the page
            function ops() { return pages[pages.length - 1]; }
            function newPage() { pages.push([]); y = top; }
            function ensure(height: number) {
                if (y > top && y + height > bottom) newPage();
            }
            function textOp(x: number, baselineFromTop: number,
                        segments: Omit<PdfSegment, 'x'>[]) {
                var out = '';
                segments.forEach(function (seg) {
                    var colour = seg.fmt.color
                        ? seg.fmt.color.map(pdfNum).join(' ') + ' rg '
                        : '0 g ';
                    out += 'BT ' + colour + '/' +
                        PDF_FONT_NAMES[pdfFontKey(seg.fmt)] + ' ' +
                        pdfNum(seg.fmt.size) + ' Tf 1 0 0 1 ' + pdfNum(x) +
                        ' ' + pdfNum(pageH - baselineFromTop) + ' Tm (' +
                        pdfEscapeString(seg.text) + ') Tj ET\n';
                    if (seg.fmt.underline || seg.fmt.strike) {
                        var ly = pageH - baselineFromTop +
                            (seg.fmt.underline ? -seg.fmt.size * 0.12
                                               : seg.fmt.size * 0.28);
                        out += '0.6 w ' + pdfNum(x) + ' ' + pdfNum(ly) +
                            ' m ' + pdfNum(x + seg.width) + ' ' + pdfNum(ly) +
                            ' l S\n';
                    }
                    x += seg.width;
                });
                ops().push(out);
            }
            function drawLine(line: PdfLine, x: number, width: number, align: string, baselineFromTop: number) {
                var startX = x;
                if (align === 'center') startX = x + (width - line.width) / 2;
                else if (align === 'right') startX = x + width - line.width;
                // Merge adjacent same-format words (with their space)
                // into one Tj so text extraction sees whole runs.
                var segments: PdfSegment[] = [], cursor = startX;
                line.items.forEach(function (item, index) {
                    var fmt: PdfFmt = { bold: item.fmt.bold, italic: item.fmt.italic,
                                code: item.fmt.code,
                                underline: item.fmt.underline,
                                strike: item.fmt.strike,
                                color: item.fmt.color,
                                size: item.fmt.size };
                    var last = segments[segments.length - 1];
                    var sameFmt = last &&
                        pdfFontKey(last.fmt) === pdfFontKey(fmt) &&
                        last.fmt.size === fmt.size &&
                        last.fmt.underline === fmt.underline &&
                        last.fmt.strike === fmt.strike &&
                        String(last.fmt.color) === String(fmt.color);
                    if (index > 0 && sameFmt && item.gap > 0) {
                        last.text += ' ' + item.text;
                        last.width += item.gap + item.width;
                    } else {
                        if (index > 0) cursor += item.gap;
                        segments.push({ text: item.text, fmt: fmt,
                                        width: item.width, x: cursor });
                        cursor += item.width;
                    }
                    if (index > 0 && sameFmt && item.gap > 0) {
                        cursor += item.gap + item.width;
                    }
                });
                segments.forEach(function (seg) {
                    textOp(seg.x || 0, baselineFromTop, [seg]);
                });
            }
            function layoutPara(block: PdfParaBlock) {
                var x = left + block.indent + (block.bullet ? 24 : 0);
                var width = contentW - block.indent - (block.bullet ? 24 : 0);
                var lines = pdfWrapRuns(block.runs, width, block.size);
                var leading = block.size * (block.leading || 1.45);
                if (block.spaceBefore && y > top) y += block.spaceBefore;
                // Keep a heading with the line after it; avoid a
                // lone first line at the foot of a page.
                var need = leading * (block.keepNext ? 3.4
                                      : lines.length > 1 ? 2 : 1);
                ensure(Math.min(need, bottom - top));
                lines.forEach(function (line, index) {
                    ensure(leading);
                    var baseline = y + block.size;
                    if (index === 0 && block.bullet) {
                        textOp(left + block.indent, baseline, [{
                            text: pdfCleanText(block.bullet),
                            fmt: { bold: false, italic: false, code: false,
                                   size: block.size, color: null },
                            width: 24 }]);
                    }
                    drawLine(line, x, width, block.align, baseline);
                    y += leading;
                });
                y += block.spaceAfter || 0;
            }
            function layoutPre(block: { type: 'pre'; lines: string[]; indent: number }) {
                var longest = block.lines.reduce(function (n, l) {
                    return Math.max(n, l.length);
                }, 1);
                var width = contentW - block.indent;
                var size = Math.min(9.5, width / (longest * 0.6));
                size = Math.max(5.5, size);
                var leading = size * 1.35;
                if (y > top) y += 6;
                block.lines.forEach(function (line) {
                    var rest = line;
                    do {
                        ensure(leading);
                        var take = Math.max(1,
                            Math.floor(width / (size * 0.6)));
                        var part = rest.slice(0, take);
                        rest = rest.slice(take);
                        textOp(left + block.indent, y + size, [{
                            text: part,
                            fmt: { bold: false, italic: false, code: true,
                                   size: size, color: null },
                            width: part.length * size * 0.6 }]);
                        y += leading;
                    } while (rest);
                });
                y += 6;
            }
            function layoutImage(block: { type: 'image'; node: PdfNode }) {
                var info = pdfImageInfo(block.node.attrs.src);
                var alt = pdfCleanText(block.node.attrs.alt || 'Image');
                if (!info) {
                    ensure(54);
                    var by = pageH - (y + 48);
                    ops().push('0.7 g 0.8 w ' + pdfNum(left) + ' ' +
                        pdfNum(by) + ' ' + pdfNum(contentW) + ' 48 re S\n');
                    var lines = pdfWrapRuns([{ text: '[Image: ' + alt + ']',
                        fmt: { italic: true, size: 9.5 } }], contentW - 16, 9.5);
                    lines.slice(0, 3).forEach(function (line, i) {
                        drawLine(line, left + 8, contentW - 16, 'left',
                                 y + 16 + i * 13);
                    });
                    y += 56;
                    return;
                }
                var w = contentW;
                var attrW = parseFloat(block.node.attrs.width);
                if (isFinite(attrW) && attrW > 0) {
                    w = Math.min(contentW, attrW * 0.75);
                }
                var h = w * info.height / info.width;
                var maxH = bottom - top;
                if (h > maxH) { h = maxH; w = h * info.width / info.height; }
                ensure(h + 8);
                var index = images.length;
                images.push(info);
                var x = left + (contentW - w) / 2;
                ops().push('q ' + pdfNum(w) + ' 0 0 ' + pdfNum(h) + ' ' +
                    pdfNum(x) + ' ' + pdfNum(pageH - y - h) +
                    ' cm /Im' + index + ' Do Q\n');
                y += h + 8;
            }
            function layoutTable(block: { type: 'table'; rows: PdfTableRow[]; indent: number }) {
                var cols = block.rows.reduce(function (n, row) {
                    return Math.max(n, row.cells.reduce(function (m, c) {
                        return m + c.colspan;
                    }, 0));
                }, 1);
                var width = contentW - block.indent;
                // Column widths by longest cell content, bounded.
                var weights: number[] = [];
                for (var i = 0; i < cols; i++) weights.push(1);
                block.rows.forEach(function (row) {
                    var col = 0;
                    row.cells.forEach(function (cell) {
                        var text = cell.runs.map(function (r) {
                            return r.text || '';
                        }).join('');
                        var w = Math.min(60, Math.max(4, text.length));
                        for (var k = 0; k < cell.colspan; k++) {
                            weights[col + k] = Math.max(weights[col + k],
                                w / cell.colspan);
                        }
                        col += cell.colspan;
                    });
                });
                var totalWeight = weights.reduce(function (a, b) {
                    return a + b;
                }, 0);
                var colW = weights.map(function (w) {
                    return width * w / totalWeight;
                });
                var headerRows = block.rows.filter(function (r) {
                    return r.header;
                });
                function rowHeight(row: PdfTableRow) {
                    var maxLines = 1;
                    var col = 0;
                    row.cells.forEach(function (cell) {
                        var w = 0;
                        for (var k = 0; k < cell.colspan; k++) w += colW[col + k];
                        col += cell.colspan;
                        cell._lines = pdfWrapRuns(cell.runs, w - 10, 10.5);
                        maxLines = Math.max(maxLines, cell._lines.length);
                    });
                    return maxLines * 13.5 + 7;
                }
                function drawRow(row: PdfTableRow, height: number) {
                    var x = left + block.indent;
                    var col = 0;
                    row.cells.forEach(function (cell) {
                        var w = 0;
                        for (var k = 0; k < cell.colspan; k++) w += colW[col + k];
                        col += cell.colspan;
                        var ry = pageH - y - height;
                        if (cell.header) {
                            ops().push('0.93 g ' + pdfNum(x) + ' ' +
                                pdfNum(ry) + ' ' + pdfNum(w) + ' ' +
                                pdfNum(height) + ' re f\n');
                        }
                        ops().push('0.55 g 0.6 w ' + pdfNum(x) + ' ' +
                            pdfNum(ry) + ' ' + pdfNum(w) + ' ' +
                            pdfNum(height) + ' re S\n0 g\n');
                        (cell._lines || []).forEach(function (line, li) {
                            drawLine(line, x + 5, w - 10, 'left',
                                     y + 13 + li * 13.5);
                        });
                        x += w;
                    });
                    y += height;
                }
                if (y > top) y += 6;
                block.rows.forEach(function (row, rowIndex) {
                    var height = rowHeight(row);
                    if (y > top && y + height > bottom) {
                        newPage();
                        if (!row.header) {
                            headerRows.forEach(function (hr) {
                                drawRow(hr, rowHeight(hr));
                            });
                        }
                    }
                    drawRow(row, height);
                    void rowIndex;
                });
                y += 8;
            }
            blocks.forEach(function (block) {
                if (block.type === 'para') layoutPara(block);
                else if (block.type === 'pre') layoutPre(block);
                else if (block.type === 'image') layoutImage(block);
                else if (block.type === 'table') layoutTable(block);
                else if (block.type === 'hr') {
                    ensure(14);
                    y += 6;
                    ops().push('0.6 g 0.8 w ' + pdfNum(left + block.indent) +
                        ' ' + pdfNum(pageH - y) + ' m ' + pdfNum(right) +
                        ' ' + pdfNum(pageH - y) + ' l S\n0 g\n');
                    y += 8;
                }
            });
            // Headers/footers last, when the page count is known.
            pages.forEach(function (pageOps, index) {
                var first = index === 0 && setup.differentFirstPage;
                var hfPairs: [string, HeaderFooter, number][] =
                    [['header', first ? setup.firstHeader : setup.header,
                      Math.max(24, top - 16)],
                     ['footer', first ? setup.firstFooter : setup.footer,
                      pageH - Math.max(24, setup.margins.bottom * mm - 16)]];
                hfPairs.forEach(function (pair) {
                    var hf = pair[1];
                    if (!hf.text.trim()) return;
                    var text = pdfCleanText(hf.text
                        .replace(/\{page\}/g, String(index + 1))
                        .replace(/\{pages\}/g, String(pages.length)));
                    var fmt: PdfFmt = { bold: false, italic: false, code: false,
                                size: 9, color: [0.27, 0.27, 0.27] };
                    var w = pdfTextWidth(text, fmt, 9);
                    var x = hf.align === 'left' ? left
                        : hf.align === 'right' ? right - w
                        : (pageW - w) / 2;
                    var saved = pages;
                    void saved;
                    pageOps.push('BT 0.27 g /F1 9 Tf 1 0 0 1 ' + pdfNum(x) +
                        ' ' + pdfNum(pageH - pair[2]) + ' Tm (' +
                        pdfEscapeString(text) + ') Tj ET\n0 g\n');
                });
            });
            return { pages: pages, images: images,
                     pageW: pageW, pageH: pageH };
        }
        /* Assemble the PDF file (xref table, no compression of the
           text streams; images keep their own compression). */
        function pdfAssemble(layout: PdfLayoutResult, title: string) {
            var objects: (string | Uint8Array | null)[] = [];
            function addObject(body: string | Uint8Array | null) {
                objects.push(body);
                return objects.length; // 1-based object number
            }
            function streamObject(dict: string, bytes: Uint8Array) {
                var head = '<< ' + dict + ' /Length ' + bytes.length +
                           ' >>\nstream\n';
                var tail = '\nendstream';
                var out = new Uint8Array(head.length + bytes.length +
                                         tail.length);
                for (var i = 0; i < head.length; i++) {
                    out[i] = head.charCodeAt(i) & 0xFF;
                }
                out.set(bytes, head.length);
                for (var j = 0; j < tail.length; j++) {
                    out[head.length + bytes.length + j] =
                        tail.charCodeAt(j) & 0xFF;
                }
                return addObject(out);
            }
            var fontIds: Record<string, number> = {};
            var fontDefs: [string, string][] =
                [['r', 'Times-Roman'], ['b', 'Times-Bold'],
                 ['i', 'Times-Italic'], ['bi', 'Times-BoldItalic'],
                 ['c', 'Courier'], ['cb', 'Courier-Bold']];
            fontDefs.forEach(function (f) {
                fontIds[f[0]] = addObject('<< /Type /Font /Subtype /Type1 ' +
                    '/BaseFont /' + f[1] + ' /Encoding /WinAnsiEncoding >>');
            });
            var imageIds = layout.images.map(function (info) {
                return streamObject('/Type /XObject /Subtype /Image' +
                    ' /Width ' + info.width + ' /Height ' + info.height +
                    ' /ColorSpace /' + info.colorSpace +
                    ' /BitsPerComponent ' + info.bits +
                    ' /Filter /' + info.filter + info.decode, info.stream);
            });
            var resources = '<< /Font << ' +
                Object.keys(PDF_FONT_NAMES).map(function (key) {
                    return '/' + PDF_FONT_NAMES[key] + ' ' +
                        fontIds[key] + ' 0 R';
                }).join(' ') + ' >>' +
                (imageIds.length ? ' /XObject << ' + imageIds.map(
                    function (id, i) { return '/Im' + i + ' ' + id + ' 0 R'; }
                ).join(' ') + ' >>' : '') + ' /ProcSet [/PDF /Text /ImageB' +
                ' /ImageC /ImageI] >>';
            // Reserve the Pages object number, then page objects.
            var pagesId = objects.length + 1;
            objects.push(null);
            var pageIds = layout.pages.map(function (pageOps) {
                var content = pageOps.join('');
                var bytes = new Uint8Array(content.length);
                for (var i = 0; i < content.length; i++) {
                    bytes[i] = content.charCodeAt(i) & 0xFF;
                }
                var contentId = streamObject('', bytes);
                return addObject('<< /Type /Page /Parent ' + pagesId +
                    ' 0 R /MediaBox [0 0 ' + pdfNum(layout.pageW) + ' ' +
                    pdfNum(layout.pageH) + '] /Resources ' + resources +
                    ' /Contents ' + contentId + ' 0 R >>');
            });
            objects[pagesId - 1] = '<< /Type /Pages /Kids [' +
                pageIds.map(function (id) { return id + ' 0 R'; }).join(' ') +
                '] /Count ' + pageIds.length + ' >>';
            var catalogId = addObject('<< /Type /Catalog /Pages ' +
                                      pagesId + ' 0 R >>');
            var now = new Date();
            function pad(n: number) { return ('0' + n).slice(-2); }
            var stamp = 'D:' + now.getFullYear() + pad(now.getMonth() + 1) +
                pad(now.getDate()) + pad(now.getHours()) +
                pad(now.getMinutes()) + pad(now.getSeconds());
            var infoId = addObject('<< /Title (' +
                pdfEscapeString(pdfCleanText(title || 'Document')) +
                ') /Producer (LenaOS Writer native PDF exporter) ' +
                '/Creator (LenaOS Writer) /CreationDate (' + stamp +
                ') /ModDate (' + stamp + ') >>');
            var chunks: Uint8Array[] = [], offsets: number[] = [0], length = 0;
            function push(bytes: Uint8Array) { chunks.push(bytes); length += bytes.length; }
            function pushText(text: string) {
                var bytes = new Uint8Array(text.length);
                for (var i = 0; i < text.length; i++) {
                    bytes[i] = text.charCodeAt(i) & 0xFF;
                }
                push(bytes);
            }
            pushText('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
            objects.forEach(function (body, index) {
                offsets.push(length);
                pushText((index + 1) + ' 0 obj\n');
                if (typeof body === 'string') pushText(body);
                else if (body) push(body);
                pushText('\nendobj\n');
            });
            var xrefAt = length;
            var xref = 'xref\n0 ' + (objects.length + 1) +
                '\n0000000000 65535 f \n';
            for (var i = 1; i <= objects.length; i++) {
                xref += ('0000000000' + offsets[i]).slice(-10) +
                        ' 00000 n \n';
            }
            xref += 'trailer\n<< /Size ' + (objects.length + 1) +
                ' /Root ' + catalogId + ' 0 R /Info ' + infoId +
                ' 0 R >>\nstartxref\n' + xrefAt + '\n%%EOF\n';
            pushText(xref);
            var out = new Uint8Array(length), at = 0;
            chunks.forEach(function (chunk) {
                out.set(chunk, at); at += chunk.length;
            });
            return out;
        }
        function pdfExportHtml(html: unknown, pageSetup: unknown,
                               title?: string) {
            var setup = pdfNormaliseSetup(pageSetup);
            var blocks = pdfFlatten(pdfParseHtml(html));
            if (!title) {
                var heading = blocks.filter(
                    function (b): b is PdfParaBlock {
                        return b.type === 'para' && b.keepNext;
                    })[0];
                title = heading ? heading.runs.map(function (r) {
                    return r.text || '';
                }).join('').trim() : 'Document';
            }
            return pdfAssemble(pdfLayout(blocks, setup), title);
        }
        function pdfExportJdoc(jdoc: unknown, title?: string) {
            var parsed: unknown = typeof jdoc === 'string'
                ? JSON.parse(jdoc) : jdoc;
            var data = (parsed && typeof parsed === 'object')
                ? parsed as { content?: unknown; pageSetup?: unknown }
                : null;
            if (!data || typeof data.content !== 'string') {
                throw new Error('Document file has no string "content" field');
            }
            return pdfExportHtml(data.content, data.pageSetup, title);
        }
        /*PDF-EXPORT-END*/

        /* ---- ODT (OpenDocument Text) export / import ----
           Hand-rolled, no library: a zip writer that deflates entries with
           CompressionStream (mimetype first and stored, per the ODF spec;
           stored fallback) and a central-directory zip
           reader that inflates deflated entries (as LibreOffice writes)
           with DecompressionStream('deflate-raw'). Conversion covers the
           editor's own subset: headings, paragraphs, bold/italic/
           underline/strike/sub/sup, colour/highlight/font/size, links,
           nested ordered/unordered/check lists, tables, blockquote, pre,
           horizontal rule, alignment/indent and embedded raster images. */
        var ODT_MIME = 'application/vnd.oasis.opendocument.text';

        var CRC_TABLE: number[] | null = null;
        function crc32(bytes: Uint8Array) {
            var table = CRC_TABLE;
            if (!table) {
                table = [];
                for (var n = 0; n < 256; n++) {
                    var c = n;
                    for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
                    table[n] = c >>> 0;
                }
                CRC_TABLE = table;
            }
            var crc = 0xFFFFFFFF;
            for (var i = 0; i < bytes.length; i++) {
                crc = table[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
            }
            return (crc ^ 0xFFFFFFFF) >>> 0;
        }
        function encodeUTF8(input: unknown) {
            var out: number[] = [];
            var str = String(input);
            for (var i = 0; i < str.length; i++) {
                var cp = str.charCodeAt(i);
                if (cp >= 0xD800 && cp <= 0xDBFF && i + 1 < str.length) {
                    var lo = str.charCodeAt(i + 1);
                    if (lo >= 0xDC00 && lo <= 0xDFFF) {
                        cp = 0x10000 + ((cp - 0xD800) << 10) + (lo - 0xDC00);
                        i++;
                    }
                }
                /* Lone surrogates have no UTF-8 encoding; writing
                   them as CESU-8 produces invalid XML parts. */
                if (cp >= 0xD800 && cp <= 0xDFFF) cp = 0xFFFD;
                if (cp < 0x80) out.push(cp);
                else if (cp < 0x800) out.push(0xC0 | (cp >> 6), 0x80 | (cp & 0x3F));
                else if (cp < 0x10000) out.push(0xE0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F));
                else out.push(0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3F), 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F));
            }
            return new Uint8Array(out);
        }
        function decodeUTF8(bytes: Uint8Array) {
            // TextDecoder where available: the hand loop below is
            // per-character string concatenation, which takes
            // seconds on a multi-MB part (crafted or legitimate).
            if (typeof TextDecoder !== 'undefined')
                return new TextDecoder('utf-8').decode(bytes);
            var parts: string[] = [], out = '';
            var i = 0;
            while (i < bytes.length) {
                var b = bytes[i];
                var cp = 0, len = 1;
                if (b < 0x80) { cp = b; len = 1; }
                else if ((b & 0xE0) === 0xC0) { cp = b & 0x1F; len = 2; }
                else if ((b & 0xF0) === 0xE0) { cp = b & 0x0F; len = 3; }
                else if ((b & 0xF8) === 0xF0) { cp = b & 0x07; len = 4; }
                else { out += '�'; i++; continue; }
                if (i + len > bytes.length) { out += '�'; break; }
                var valid = true;
                for (var j = 1; j < len; j++) {
                    if ((bytes[i + j] & 0xC0) !== 0x80) { valid = false; break; }
                    cp = (cp << 6) | (bytes[i + j] & 0x3F);
                }
                if (!valid) { out += '�'; i++; continue; }
                i += len;
                if (cp > 0x10FFFF || (cp >= 0xD800 && cp <= 0xDFFF)) {
                    out += '\uFFFD';
                } else if (cp > 0xFFFF) {
                    cp -= 0x10000;
                    out += String.fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 0x3FF));
                } else {
                    out += String.fromCharCode(cp);
                }
                if (out.length >= 8192) { parts.push(out); out = ''; }
            }
            parts.push(out);
            var joined = parts.join('');
            // Strip a UTF-8 BOM if present.
            return joined.charCodeAt(0) === 0xFEFF ? joined.slice(1) : joined;
        }
        function bytesToBase64(bytes: Uint8Array) {
            var binary = '';
            for (var i = 0; i < bytes.length; i += 0x8000) {
                binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
            }
            return btoa(binary);
        }
        function base64ToBytes(b64: unknown) {
            var binary = atob(String(b64).replace(/\s/g, ''));
            var bytes = new Uint8Array(binary.length);
            for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
            return bytes;
        }

        function zipEntryData(entry: ZipEntryInput): Uint8Array {
            return typeof entry.data === 'string' ? encodeUTF8(entry.data) : entry.data;
        }
        // Zip from prepared entries: [{name, data, method, compressed}].
        // CRC and uncompressed size always describe `data`; the stored bytes
        // are `compressed` (identical to data for method 0 / stored).
        function zipBuild(entries: ZipEntryPrepared[]) {
            var chunks: Uint8Array[] = [];
            var central: Uint8Array[] = [];
            var offset = 0;
            var now = new Date();
            var dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) |
                ((Math.floor(now.getSeconds() / 2)) & 31);
            var dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 127) << 9) |
                (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);
            function u16(v: number): number[] { return [v & 0xFF, (v >>> 8) & 0xFF]; }
            function u32(v: number): number[] { return [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF]; }
            entries.forEach(function (entry) {
                var nameBytes = encodeUTF8(entry.name);
                var data = entry.data;
                var compressed = entry.compressed || data;
                var method = entry.method || 0;
                var crc = crc32(data);
                var local = new Uint8Array(([] as number[]).concat(
                    u32(0x04034b50), u16(20), u16(0x0800), u16(method), u16(dosTime), u16(dosDate),
                    u32(crc), u32(compressed.length), u32(data.length),
                    u16(nameBytes.length), u16(0)));
                chunks.push(local, nameBytes, compressed);
                central.push(new Uint8Array(([] as number[]).concat(
                    u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(method),
                    u16(dosTime), u16(dosDate), u32(crc), u32(compressed.length),
                    u32(data.length),
                    u16(nameBytes.length), u16(0), u16(0), u16(0), u16(0),
                    u32(0), u32(offset))), nameBytes);
                offset += local.length + nameBytes.length + compressed.length;
            });
            var centralSize = central.reduce(function (sum, c) { return sum + c.length; }, 0);
            var end = new Uint8Array(([] as number[]).concat(
                u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length),
                u32(centralSize), u32(offset), u16(0)));
            var total = offset + centralSize + end.length;
            var out = new Uint8Array(total);
            var pos = 0;
            chunks.concat(central, [end]).forEach(function (chunk) {
                out.set(chunk, pos);
                pos += chunk.length;
            });
            return out;
        }
        // Stored (uncompressed) zip. entries: [{name, data:Uint8Array|string}]
        function zipStore(entries: ZipEntryInput[]) {
            return zipBuild(entries.map(function (entry) {
                var data = zipEntryData(entry);
                return { name: entry.name, data: data, method: 0, compressed: data };
            }));
        }
        function deflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
            var source: ReadableStream<Uint8Array>;
            try {
                source = new Blob([bytes as BlobPart]).stream();
            } catch {
                source = new Response(bytes as BodyInit).body as
                    ReadableStream<Uint8Array>;
            }
            var stream = source.pipeThrough(new CompressionStream('deflate-raw') as
                TransformStream<Uint8Array, Uint8Array>);
            return new Response(stream).arrayBuffer().then(function (buf) {
                return new Uint8Array(buf);
            });
        }
        // Deflated zip (method 8) via CompressionStream('deflate-raw'), as
        // LibreOffice writes. The ODF mimetype entry stays first and stored
        // (spec requirement, and it lets tools sniff the type); entries that
        // do not shrink (already-compressed images) stay stored. Any failure
        // — no CompressionStream, unsupported format — falls back to a fully
        // stored zip rather than failing the export. Resolves to Uint8Array.
        function zipDeflate(entries: ZipEntryInput[]): Promise<Uint8Array> {
            var ordered = entries.slice();
            var mimeIndex = -1;
            ordered.forEach(function (entry, i) {
                if (entry.name === 'mimetype') mimeIndex = i;
            });
            if (mimeIndex > 0) ordered.unshift(ordered.splice(mimeIndex, 1)[0]);
            if (typeof CompressionStream === 'undefined') {
                return Promise.resolve(zipStore(ordered));
            }
            var jobs = ordered.map(function (entry) {
                var data = zipEntryData(entry);
                var stored = { name: entry.name, data: data, method: 0, compressed: data };
                if (entry.name === 'mimetype' || !data.length) {
                    return Promise.resolve(stored);
                }
                return deflateRaw(data).then(function (compressed) {
                    return compressed.length < data.length
                        ? { name: entry.name, data: data, method: 8, compressed: compressed }
                        : stored;
                }, function () { return stored; });
            });
            return Promise.all(jobs).then(zipBuild, function () {
                return zipStore(ordered);
            });
        }

        // Inflate with a hard cap: a zip entry that lies about its
        // uncompressed size (zip bomb) is aborted as soon as the
        // output passes the declared size, instead of expanding the
        // whole payload into memory before the size check.
        function inflateRaw(bytes: Uint8Array,
                            maxBytes: number): Promise<Uint8Array> {
            if (typeof DecompressionStream === 'undefined') {
                return Promise.reject(new Error(
                    'This browser cannot inflate compressed ODT entries ' +
                    '(no DecompressionStream). Try a current Chrome/Edge/Firefox/Safari, ' +
                    'or re-save the document uncompressed.'));
            }
            var source: ReadableStream<Uint8Array>;
            try {
                source = new Blob([bytes as BlobPart]).stream();
            } catch {
                source = new Response(bytes as BodyInit).body as
                    ReadableStream<Uint8Array>;
            }
            if (typeof TransformStream === 'undefined') {
                return Promise.reject(new Error('This browser cannot capped-inflate compressed ODT entries'));
            }
            var stream = source.pipeThrough(new DecompressionStream('deflate-raw') as
                TransformStream<Uint8Array, Uint8Array>)
                .pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
                    transform: function (chunk, controller) {
                        for (var i = 0; i < chunk.length; i += 65536)
                            controller.enqueue(chunk.subarray(i, i + 65536));
                    }
                }));
            if (!stream.getReader) {
                return Promise.reject(new Error('This browser cannot capped-inflate compressed ODT entries'));
            }
            var reader = stream.getReader();
            var chunks: Uint8Array[] = [], total = 0;
            function step(): Promise<Uint8Array> {
                return reader.read().then(function (res) {
                    if (res.done) {
                        var out = new Uint8Array(total), pos = 0;
                        chunks.forEach(function (ch) { out.set(ch, pos); pos += ch.length; });
                        return out;
                    }
                    var value = res.value;
                    if (!value) return step();
                    if (value.length > 65536 || total + value.length > maxBytes) {
                        reader.cancel();
                        throw new Error('Zip entry expands beyond its declared size');
                    }
                    total += value.length;
                    chunks.push(value);
                    return step();
                });
            }
            return step();
        }

        // Parse a zip via its central directory. Resolves to
        // {order:[names], files:{name:Uint8Array}}; rejects with a clear
        // message on non-zip, encrypted, zip64, duplicate-part or
        // unsupported-method input. Entries are extracted one at a
        // time (bounded transient memory, deterministic duplicate
        // handling, no leaked unhandled rejections from parallel jobs).
        function readZipEntries(buffer: unknown): Promise<ZipContents> {
            var bytes: Uint8Array;
            try {
                bytes = buffer instanceof Uint8Array ? buffer
                    : new Uint8Array(buffer as ArrayBuffer);
            } catch {
                return Promise.reject(new Error('Not a valid ODT file (no data)'));
            }
            function u16(off: number) { return bytes[off] | (bytes[off + 1] << 8); }
            function u32(off: number) {
                return (bytes[off] | (bytes[off + 1] << 8) | (bytes[off + 2] << 16) |
                    (bytes[off + 3] << 24)) >>> 0;
            }
            var eocd = -1;
            var scanFrom = Math.max(0, bytes.length - 22 - 65536);
            for (var i = bytes.length - 22; i >= scanFrom; i--) {
                if (u32(i) === 0x06054b50 && i + 22 + u16(i + 20) === bytes.length) { eocd = i; break; }
            }
            if (eocd === -1) {
                return Promise.reject(new Error('Not a valid ODT file (no zip directory found)'));
            }
            var count = u16(eocd + 10);
            var cdOffset = u32(eocd + 16);
            if (count === 0xFFFF || cdOffset === 0xFFFFFFFF) {
                return Promise.reject(new Error('Zip64 ODT files are not supported'));
            }
            if (count > 4096) {
                return Promise.reject(new Error('ODT file has too many zip entries (' + count + ')'));
            }
            var entries: ZipCentralEntry[] = [];
            var seen: Record<string, boolean> = Object.create(null);
            var pos = cdOffset;
            var totalUncompressed = 0;
            for (var n = 0; n < count; n++) {
                if (pos + 46 > bytes.length || u32(pos) !== 0x02014b50) {
                    return Promise.reject(new Error('Corrupt ODT file (bad zip directory)'));
                }
                var flags = u16(pos + 8);
                var method = u16(pos + 10);
                var crc = u32(pos + 16);
                var compSize = u32(pos + 20);
                var size = u32(pos + 24);
                var nameLen = u16(pos + 28);
                var extraLen = u16(pos + 30);
                var commentLen = u16(pos + 32);
                var localOffset = u32(pos + 42);
                if (pos + 46 + nameLen + extraLen + commentLen > bytes.length) {
                    return Promise.reject(new Error('Corrupt ODT file (truncated zip directory entry)'));
                }
                var name = decodeUTF8(bytes.subarray(pos + 46, pos + 46 + nameLen));
                if (flags & 1) {
                    return Promise.reject(new Error('Encrypted ODT files are not supported'));
                }
                if (compSize === 0xFFFFFFFF || size === 0xFFFFFFFF || localOffset === 0xFFFFFFFF) {
                    return Promise.reject(new Error('Zip64 ODT files are not supported'));
                }
                if (name.length > 1024) {
                    return Promise.reject(new Error('Corrupt ODT file (zip entry name too long)'));
                }
                if (seen[name]) {
                    return Promise.reject(new Error('Corrupt ODT file (duplicate zip entry ' + name + ')'));
                }
                seen[name] = true;
                totalUncompressed += size;
                if (size > 100 * 1024 * 1024 || totalUncompressed > 200 * 1024 * 1024) {
                    return Promise.reject(new Error('ODT file is implausibly large when uncompressed'));
                }
                entries.push({ name: name, method: method, crc: crc, compSize: compSize,
                               size: size, localOffset: localOffset });
                pos += 46 + nameLen + extraLen + commentLen;
            }
            var files: Record<string, Uint8Array> = Object.create(null);
            var chain: Promise<void> = Promise.resolve();
            entries.filter(function (e) { return e.name.slice(-1) !== '/'; })
                .forEach(function (entry) {
                    chain = chain.then(function () {
                        var lo = entry.localOffset;
                        if (lo + 30 > bytes.length || u32(lo) !== 0x04034b50) {
                            throw new Error('Corrupt ODT file (bad local header for ' + entry.name + ')');
                        }
                        var dataStart = lo + 30 + u16(lo + 26) + u16(lo + 28);
                        var comp = bytes.subarray(dataStart, dataStart + entry.compSize);
                        if (comp.length !== entry.compSize) {
                            throw new Error('Corrupt ODT file (truncated ' + entry.name + ')');
                        }
                        var dataPromise: Promise<Uint8Array>;
                        if (entry.method === 0) dataPromise = Promise.resolve(new Uint8Array(comp));
                        else if (entry.method === 8) dataPromise = inflateRaw(comp, entry.size);
                        else {
                            throw new Error('Unsupported zip compression method ' + entry.method +
                                ' for ' + entry.name);
                        }
                        return dataPromise.then(function (data) {
                            if (data.length !== entry.size) {
                                throw new Error('Corrupt ODT file (size mismatch for ' + entry.name + ')');
                            }
                            if (entry.crc && crc32(data) !== entry.crc) {
                                throw new Error('Corrupt ODT file (checksum mismatch for ' + entry.name + ')');
                            }
                            files[entry.name] = data;
                        });
                    });
                });
            return chain.then(function () {
                return { order: entries.map(function (e) { return e.name; })
                    .filter(function (name) { return name.slice(-1) !== '/'; }),
                    files: files };
            });
        }

        function escapeXML(s: unknown) { return escapeHTML(s); }
        // ODF collapses runs of spaces/tabs/newlines; spell them out.
        function odfEncodeText(input: unknown, preserve?: boolean) {
            var out = '';
            var i = 0;
            var text = String(input);
            if (!preserve) text = text.replace(/[\r\n]+/g, ' ');
            while (i < text.length) {
                var ch = text[i];
                if (ch === ' ') {
                    var run = 0;
                    while (i < text.length && text[i] === ' ') { run++; i++; }
                    out += ' ';
                    if (run > 1) out += '<text:s text:c="' + (run - 1) + '"/>';
                } else if (ch === '\t') {
                    out += '<text:tab/>'; i++;
                } else if (ch === '\n') {
                    out += '<text:line-break/>'; i++;
                } else {
                    var start = i;
                    while (i < text.length && ' \t\n'.indexOf(text[i]) === -1) i++;
                    out += escapeXML(text.slice(start, i));
                }
            }
            return out;
        }
        // Header/footer text -> ODF inline XML, with {page}/{pages} tokens
        // becoming real page-number / page-count fields.
        function headerFooterToOdf(text: unknown) {
            return String(text || '').split(/(\{page\}|\{pages\})/).map(function (part) {
                if (part === '{page}') {
                    return '<text:page-number text:select-page="current">1</text:page-number>';
                }
                if (part === '{pages}') return '<text:page-count>1</text:page-count>';
                return odfEncodeText(part, false);
            }).join('');
        }
        function mmToCm(mm: number) {
            return (Math.round(mm * 100) / 1000).toFixed(3)
                .replace(/0+$/, '').replace(/\.$/, '') + 'cm';
        }
        // styles.xml page layout + master page (with header/footer) for a
        // page setup. Returns {automatic, master} XML fragments.
        function odtPageStylesXML(input: unknown) {
            var setup = normalisePageSetup(input);
            var dims = pageDimensionsMm(setup.layout);
            var m = setup.layout.margins;
            function alignAttr(hf: HeaderFooter) {
                return hf.align === 'center' ? 'center'
                    : hf.align === 'right' ? 'end' : 'start';
            }
            function paraStyle(name: string, hf: HeaderFooter) {
                return '<style:style style:name="' + name + '" style:family="paragraph">' +
                    '<style:paragraph-properties fo:text-align="' + alignAttr(hf) + '"/>' +
                    '<style:text-properties fo:font-size="9pt" ' +
                    'style:font-name="Liberation Serif"/></style:style>';
            }
            function hfElement(tag: string, hf: HeaderFooter, styleName: string, always: boolean) {
                if (!always && !hf.text.trim()) return '';
                return '<style:' + tag + '><text:p text:style-name="' + styleName + '">' +
                    headerFooterToOdf(hf.text) + '</text:p></style:' + tag + '>';
            }
            var hasHeader = !!(setup.header.text.trim() ||
                (setup.differentFirstPage && setup.firstHeader.text.trim()));
            var hasFooter = !!(setup.footer.text.trim() ||
                (setup.differentFirstPage && setup.firstFooter.text.trim()));
            var automatic = paraStyle('HeaderPara', setup.header) +
                paraStyle('FooterPara', setup.footer) +
                paraStyle('HeaderFirstPara', setup.firstHeader) +
                paraStyle('FooterFirstPara', setup.firstFooter) +
                '<style:page-layout style:name="Mpm1">' +
                '<style:page-layout-properties fo:page-width="' + mmToCm(dims.width) +
                '" fo:page-height="' + mmToCm(dims.height) +
                '" style:print-orientation="' + setup.layout.orientation +
                '" fo:margin-top="' + mmToCm(m.top) +
                '" fo:margin-bottom="' + mmToCm(m.bottom) +
                '" fo:margin-left="' + mmToCm(m.left) +
                '" fo:margin-right="' + mmToCm(m.right) + '"/>' +
                (hasHeader
                    ? '<style:header-style><style:header-footer-properties ' +
                      'fo:min-height="0.5cm" fo:margin-left="0cm" fo:margin-right="0cm" ' +
                      'fo:margin-bottom="0.3cm"/></style:header-style>' : '') +
                (hasFooter
                    ? '<style:footer-style><style:header-footer-properties ' +
                      'fo:min-height="0.5cm" fo:margin-left="0cm" fo:margin-right="0cm" ' +
                      'fo:margin-top="0.3cm"/></style:footer-style>' : '') +
                '</style:page-layout>';
            // When a different first page is wanted, all four elements are
            // emitted even when blank: a blank header-first stops page 1
            // inheriting the regular header, and LibreOffice ignores
            // header-first altogether unless a regular header element (even
            // an empty one) enables the header area. Likewise for footers.
            var master = '<style:master-page style:name="Standard" ' +
                'style:page-layout-name="Mpm1">' +
                hfElement('header', setup.header, 'HeaderPara',
                    setup.differentFirstPage) +
                (setup.differentFirstPage
                    ? hfElement('header-first', setup.firstHeader, 'HeaderFirstPara', true)
                    : '') +
                hfElement('footer', setup.footer, 'FooterPara',
                    setup.differentFirstPage) +
                (setup.differentFirstPage
                    ? hfElement('footer-first', setup.firstFooter, 'FooterFirstPara', true)
                    : '') +
                '</style:master-page>';
            return { automatic: automatic, master: master };
        }
        var NAMED_COLOURS: Record<string, string> = {
            black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000',
            blue: '#0000ff', yellow: '#ffff00', orange: '#ffa500', purple: '#800080',
            grey: '#808080', gray: '#808080', silver: '#c0c0c0', maroon: '#800000',
            navy: '#000080', teal: '#008080', aqua: '#00ffff', fuchsia: '#ff00ff',
            lime: '#00ff00', olive: '#808000', brown: '#a52a2a', pink: '#ffc0cb'
        };
        function normaliseColour(value: unknown): string | null {
            if (!value) return null;
            var v = String(value).trim().toLowerCase();
            if (NAMED_COLOURS[v]) return NAMED_COLOURS[v];
            var m = v.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
            if (m) {
                if (m[1].length === 3) {
                    return '#' + m[1].split('').map(function (ch) { return ch + ch; }).join('');
                }
                return '#' + m[1];
            }
            m = v.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
            if (m) {
                return '#' + [m[1], m[2], m[3]].map(function (part) {
                    var hex = Math.max(0, Math.min(255, Number(part))).toString(16);
                    return hex.length === 1 ? '0' + hex : hex;
                }).join('');
            }
            return null;
        }
        function parseStyleAttr(el: Element): Record<string, string> {
            var out: Record<string, string> = {};
            var style = el.getAttribute('style');
            if (!style) return out;
            style.split(';').forEach(function (decl) {
                var idx = decl.indexOf(':');
                if (idx === -1) return;
                out[decl.slice(0, idx).trim().toLowerCase()] = decl.slice(idx + 1).trim();
            });
            return out;
        }
        // CSS length -> points (for font-size / margins), or null.
        function cssLengthToPt(value: unknown): number | null {
            if (!value) return null;
            var m = String(value).trim().match(/^(-?[\d.]+)(pt|px|em|rem|%|cm|mm|in)?$/);
            if (!m) return null;
            var n = parseFloat(m[1]);
            switch (m[2] || 'px') {
                case 'pt': return n;
                case 'px': return n * 0.75;
                case 'em': case 'rem': return n * 12;
                case '%': return n * 0.12;
                case 'cm': return n * 28.3465;
                case 'mm': return n * 2.83465;
                case 'in': return n * 72;
            }
            return null;
        }
        function pt(value: number) {
            return (Math.round(value * 100) / 100) + 'pt';
        }

        /* ---- HTML -> ODT ---- */
        function odtNamedStylesXML() {
            var headingSizes = [20, 16, 14, 12, 11, 10];
            var xml = '<style:style style:name="Default_20_Paragraph_20_Style" ' +
                'style:family="paragraph"><style:text-properties fo:font-size="12pt" ' +
                'style:font-name="Liberation Serif"/></style:style>' +
                '<style:style style:name="Text_20_Body" style:display-name="Text Body" ' +
                'style:family="paragraph" style:parent-style-name="Default_20_Paragraph_20_Style" ' +
                'style:class="text"><style:paragraph-properties fo:margin-top="0cm" ' +
                'fo:margin-bottom="0.25cm"/></style:style>' +
                '<style:style style:name="Heading" style:family="paragraph" ' +
                'style:parent-style-name="Default_20_Paragraph_20_Style" style:class="text">' +
                '<style:paragraph-properties fo:margin-top="0.5cm" fo:margin-bottom="0.2cm" ' +
                'fo:keep-with-next="always"/><style:text-properties fo:font-weight="bold"/>' +
                '</style:style>';
            headingSizes.forEach(function (size, i) {
                xml += '<style:style style:name="Heading_20_' + (i + 1) + '" ' +
                    'style:display-name="Heading ' + (i + 1) + '" style:family="paragraph" ' +
                    'style:parent-style-name="Heading" style:next-style-name="Text_20_Body" ' +
                    'style:default-outline-level="' + (i + 1) + '" style:class="text">' +
                    '<style:text-properties fo:font-size="' + size + 'pt"/></style:style>';
            });
            xml += '<style:style style:name="Quotations" style:family="paragraph" ' +
                'style:parent-style-name="Text_20_Body" style:class="text">' +
                '<style:paragraph-properties fo:margin-left="1cm" fo:margin-right="1cm" ' +
                'fo:padding-left="0.3cm" fo:border-left="0.06cm solid #3498db"/></style:style>' +
                '<style:style style:name="Preformatted_20_Text" style:display-name="Preformatted Text" ' +
                'style:family="paragraph" style:parent-style-name="Default_20_Paragraph_20_Style" ' +
                'style:class="text"><style:paragraph-properties fo:background-color="#f4f4f4" ' +
                'fo:padding="0.15cm"/><style:text-properties fo:font-size="11pt" ' +
                'style:font-name="Courier New"/></style:style>' +
                '<style:style style:name="Bibliography_20_Heading" ' +
                'style:display-name="Bibliography Heading" style:family="paragraph" ' +
                'style:parent-style-name="Heading" style:class="index">' +
                '<style:text-properties fo:font-size="16pt"/></style:style>' +
                '<style:style style:name="Bibliography_20_1" ' +
                'style:display-name="Bibliography 1" style:family="paragraph" ' +
                'style:parent-style-name="Text_20_Body" style:class="index">' +
                '<style:paragraph-properties fo:margin-left="1cm" ' +
                'fo:text-indent="-1cm" fo:margin-bottom="0.15cm"/></style:style>' +
                '<style:style style:name="Internet_20_Link" style:display-name="Internet Link" ' +
                'style:family="text" style:class="text"><style:text-properties fo:color="#0563c1" ' +
                'style:text-underline-style="solid" style:text-underline-width="auto" ' +
                'style:text-underline-color="font-color"/></style:style>';
            return xml;
        }
        function odtFontFaceDeclsXML(fonts: Record<string, number>) {
            var xml = '<office:font-face-decls>' +
                '<style:font-face style:name="Liberation Serif" svg:font-family="Liberation Serif" ' +
                'style:font-family-generic="roman" style:font-pitch="variable"/>';
            Object.keys(fonts).forEach(function (font) {
                if (font === 'Liberation Serif') return;
                var generic = /courier|mono/i.test(font) ? 'modern'
                    : /times|georgia|serif/i.test(font) ? 'roman' : 'swiss';
                var pitch = /courier|mono/i.test(font) ? 'fixed' : 'variable';
                xml += '<style:font-face style:name="' + escapeXML(font) + '" svg:font-family="' +
                    escapeXML(font) + '" style:font-family-generic="' + generic +
                    '" style:font-pitch="' + pitch + '"/>';
            });
            return xml + '</office:font-face-decls>';
        }

        /* Bibliography in ODF: citations are text:bibliography-mark
           elements carrying the full entry as attributes (so the data
           survives a round trip), the section is a text:bibliography
           index with entry templates, and office:styles carries a
           text:bibliography-configuration. LibreOffice renders a
           citation from the configuration, not the mark's text:
           numbered style shows [n] by position; author-year shows
           (identifier), so the identifier is the author-year label
           ("Smith, 2020") and the BibTeX key/DOI/accessed date ride in
           custom1/custom2/custom3 (ODF has no DOI field; LibreOffice
           preserves the custom fields). Verified against LibreOffice
           headless conversion. */
        var ODT_BIBLIOGRAPHY_TYPE: Record<string, string> = { book:'book', article:'article',
            chapter:'incollection', conference:'inproceedings',
            report:'techreport', thesis:'phdthesis', web:'www',
            misc:'misc' };
        function odtBibliographyMarkXML(entry: BibEntry, bib: Bibliography, label: string, core: string) {
            var attrs = ' text:identifier="' + escapeXML(
                    bib.style === 'numbered' ? entry.key : core) + '"' +
                ' text:bibliography-type="' +
                    (ODT_BIBLIOGRAPHY_TYPE[entry.type] || 'misc') + '"';
            function attr(name: string, value: string) {
                if (value) attrs += ' text:' + name + '="' +
                    escapeXML(value) + '"';
            }
            attr('author', entry.author);
            attr('editor', entry.editor);
            attr('title', entry.title);
            attr('year', entry.year);
            attr('publisher', entry.publisher);
            attr('address', entry.place);
            attr('journal', entry.container);
            attr('volume', entry.volume);
            attr('number', entry.issue);
            attr('pages', entry.pages);
            attr('edition', entry.edition);
            attr('url', entry.url);
            attr('isbn', entry.isbn);
            attr('note', entry.note);
            attr('custom1', 'key:' + entry.key);
            if (entry.doi) attr('custom2', 'doi:' + entry.doi);
            if (entry.accessed) attr('custom3', 'accessed:' + entry.accessed);
            return '<text:bibliography-mark' + attrs + '>' +
                escapeXML(label) + '</text:bibliography-mark>';
        }
        function odtBibliographyConfigurationXML(bib: Bibliography) {
            return bib.style === 'numbered'
                ? '<text:bibliography-configuration text:sort-by="position" ' +
                  'text:numbered-entries="true" text:prefix="[" text:suffix="]"/>'
                : '<text:bibliography-configuration text:sort-by="author" ' +
                  'text:numbered-entries="false" text:prefix="(" text:suffix=")"/>';
        }
        // Entry templates so LibreOffice can regenerate the index in
        // roughly our format if the user updates it there.
        function odtBibliographyTemplatesXML() {
            function field(name: string) {
                return '<text:index-entry-bibliography ' +
                    'text:bibliography-data-field="' + name + '"/>';
            }
            function span(text: string) {
                return '<text:index-entry-span>' + escapeXML(text) +
                    '</text:index-entry-span>';
            }
            function template(type: string, parts: string[]) {
                return '<text:bibliography-entry-template ' +
                    'text:bibliography-type="' + type + '" ' +
                    'text:style-name="Bibliography_20_1">' +
                    parts.join('') + '</text:bibliography-entry-template>';
            }
            var head = [field('author'), span(' ('), field('year'),
                        span('). '), field('title')];
            return '<text:index-title-template ' +
                    'text:style-name="Bibliography_20_Heading">' +
                    'Bibliography</text:index-title-template>' +
                template('book', head.concat([span('. '), field('address'),
                    span(': '), field('publisher'), span('.')])) +
                template('article', head.concat([span('. '), field('journal'),
                    span(', '), field('volume'), span('('), field('number'),
                    span('), '), field('pages'), span('.')])) +
                template('incollection', head.concat([span('. In '),
                    field('editor'), span(' (Ed.), '), field('journal'),
                    span(', '), field('pages'), span('. '),
                    field('publisher'), span('.')])) +
                template('inproceedings', head.concat([span('. '),
                    field('journal'), span(', '), field('pages'), span('.')])) +
                template('techreport', head.concat([span('. '),
                    field('publisher'), span('.')])) +
                template('phdthesis', head.concat([span('. '),
                    field('publisher'), span('.')])) +
                template('www', head.concat([span('. '), field('journal'),
                    span('. '), field('url'), span('.')])) +
                template('misc', head.concat([span('. '), field('publisher'),
                    span('. '), field('url'), span('.')]));
        }
        function odtBibliographySectionXML(bib: Bibliography, html: unknown) {
            var suffixes = bibYearSuffixes(bib);
            var entries = bibliographyListEntries(bib, html)
                .map(function (item) {
                    return '<text:p text:style-name="Bibliography_20_1">' +
                        escapeXML(formatBibliographyEntry(item.entry, {
                            style: bib.style, number: item.number,
                            yearSuffix: suffixes[item.entry.id] })) +
                        '</text:p>';
                }).join('');
            if (!entries) {
                entries = '<text:p text:style-name="Bibliography_20_1">' +
                    (bib.entries.length ? 'No cited references yet.'
                                        : 'No references yet.') + '</text:p>';
            }
            return '<text:bibliography text:name="Bibliography" ' +
                'text:protected="true"><text:bibliography-source>' +
                odtBibliographyTemplatesXML() +
                '</text:bibliography-source><text:index-body>' +
                '<text:index-title><text:p ' +
                'text:style-name="Bibliography_20_Heading">Bibliography' +
                '</text:p></text:index-title>' + entries +
                '</text:index-body></text:bibliography>';
        }

        function buildOdtEntries(html: unknown, title?: string,
                                 pageSetup?: unknown,
                                 bibliography?: Bibliography | null): ZipEntryInput[] {
            var doc = new DOMParser().parseFromString(sanitizeHTML(html), 'text/html');
            var ctx: OdtExportCtx = {
                fonts: { 'Courier New': 1 },
                textStyles: {}, textStyleXml: [],
                paraStyles: {}, paraStyleXml: [],
                listStyleXml: [], tableStyleXml: [], cellStyles: {}, cellStyleXml: [],
                pictures: [], counters: { T: 0, P: 0, L: 0, Table: 0, Cell: 0, Image: 0 },
                tracked: [], commentSeq: 0
            };
            var bib = normaliseBibliography(bibliography &&
                Array.isArray(bibliography.entries) &&
                bibliography.entries.length
                ? bibliography : deriveBibliographyFromHTML(html));
            if (bibliography && (bibliography.style || bibliography.scope)) {
                bib.style = normaliseBibliography(bibliography).style;
                bib.scope = normaliseBibliography(bibliography).scope;
            }
            var bibById = bibliographyEntryById(bib);
            var bibSuffixes = bibYearSuffixes(bib);
            var bibNumbers: Record<string, number> = {};
            citedBibliographyIds(html).forEach(function (id, i) {
                bibNumbers[id] = i + 1;
            });

            function textStyleName(fmt: LenaFmt): string | null {
                var props = '';
                if (fmt.bold) props += ' fo:font-weight="bold"';
                if (fmt.italic) props += ' fo:font-style="italic"';
                if (fmt.underline) {
                    props += ' style:text-underline-style="solid" style:text-underline-width="auto" ' +
                        'style:text-underline-color="font-color"';
                }
                if (fmt.strike) props += ' style:text-line-through-style="solid"';
                if (fmt.sub) props += ' style:text-position="sub 58%"';
                else if (fmt.sup) props += ' style:text-position="super 58%"';
                if (fmt.color) props += ' fo:color="' + fmt.color + '"';
                if (fmt.bg) props += ' fo:background-color="' + fmt.bg + '"';
                if (fmt.font) {
                    ctx.fonts[fmt.font] = 1;
                    props += ' style:font-name="' + escapeXML(fmt.font) + '"';
                }
                if (fmt.sizePt) props += ' fo:font-size="' + pt(fmt.sizePt) + '"';
                if (!props) return null;
                if (!ctx.textStyles[props]) {
                    var name = 'T' + (++ctx.counters.T);
                    ctx.textStyles[props] = name;
                    ctx.textStyleXml.push('<style:style style:name="' + name +
                        '" style:family="text"><style:text-properties' + props +
                        '/></style:style>');
                }
                return ctx.textStyles[props];
            }
            function paraStyleName(parent: string, paraProps: string, textProps: string) {
                var key = parent + '|' + paraProps + '|' + textProps;
                if (!ctx.paraStyles[key]) {
                    var name = 'P' + (++ctx.counters.P);
                    ctx.paraStyles[key] = name;
                    ctx.paraStyleXml.push('<style:style style:name="' + name +
                        '" style:family="paragraph" style:parent-style-name="' + parent + '">' +
                        (paraProps ? '<style:paragraph-properties' + paraProps + '/>' : '') +
                        (textProps ? '<style:text-properties' + textProps + '/>' : '') +
                        '</style:style>');
                }
                return ctx.paraStyles[key];
            }
            function cellStyleName(isHeader: boolean, bg: string | null) {
                var key = (isHeader ? 'h' : 'd') + '|' + (bg || '');
                if (!ctx.cellStyles[key]) {
                    var name = 'Cell' + (++ctx.counters.Cell);
                    ctx.cellStyles[key] = name;
                    ctx.cellStyleXml.push('<style:style style:name="' + name +
                        '" style:family="table-cell"><style:table-cell-properties ' +
                        'fo:border="0.05pt solid #bdc3c7" fo:padding="0.1cm" ' +
                        'style:vertical-align="top"' +
                        (bg ? ' fo:background-color="' + bg + '"'
                            : isHeader ? ' fo:background-color="#ecf0f1"' : '') +
                        '/></style:style>');
                }
                return ctx.cellStyles[key];
            }

            function encodeOdfText(text: string, preserve?: boolean) {
                return odfEncodeText(text, preserve);
            }
            function deriveFmt(fmt: LenaFmt, el: Element): LenaFmt {
                var next: LenaFmt = {};
                Object.keys(fmt).forEach(function (k) { next[k] = fmt[k]; });
                var tag = el.tagName;
                if (tag === 'B' || tag === 'STRONG') next.bold = true;
                if (tag === 'I' || tag === 'EM') next.italic = true;
                if (tag === 'U') next.underline = true;
                if (tag === 'S' || tag === 'STRIKE') next.strike = true;
                if (tag === 'SUB') { next.sub = true; next.sup = false; }
                if (tag === 'SUP') { next.sup = true; next.sub = false; }
                if (tag === 'CODE') { next.font = 'Courier New'; next.bg = next.bg || '#f4f4f4'; }
                if (tag === 'MARK') next.bg = '#ffff00';
                if (tag === 'SMALL') next.sizePt = 10;
                if (tag === 'FONT') {
                    var colour = normaliseColour(el.getAttribute('color'));
                    if (colour) next.color = colour;
                    var face = el.getAttribute('face');
                    if (face) next.font = face.split(',')[0].replace(/['"]/g, '').trim();
                    var size = parseInt(el.getAttribute('size') || '', 10);
                    if (size >= 1 && size <= 7) {
                        next.sizePt = [8, 10, 12, 14, 18, 24, 36][size - 1];
                    }
                }
                var style = parseStyleAttr(el);
                if (style.color) next.color = normaliseColour(style.color) || next.color;
                if (style['background-color']) {
                    next.bg = normaliseColour(style['background-color']) || next.bg;
                }
                if (style['font-family']) {
                    next.font = style['font-family'].split(',')[0].replace(/['"]/g, '').trim();
                }
                if (style['font-size']) {
                    var sizePt = cssLengthToPt(style['font-size']);
                    if (sizePt) next.sizePt = sizePt;
                }
                if (style['font-weight']) {
                    next.bold = /bold/i.test(style['font-weight']) ||
                        parseInt(style['font-weight'], 10) >= 600;
                }
                if (style['font-style']) next.italic = /italic|oblique/i.test(style['font-style']);
                var decoration = (style['text-decoration'] || '') + ' ' +
                    (style['text-decoration-line'] || '');
                if (/underline/.test(decoration)) next.underline = true;
                if (/line-through/.test(decoration)) next.strike = true;
                if (style['vertical-align'] === 'sub') { next.sub = true; next.sup = false; }
                if (style['vertical-align'] === 'super') { next.sup = true; next.sub = false; }
                return next;
            }
            function pictureXml(img: Element) {
                var src = img.getAttribute('src') || '';
                var alt = img.getAttribute('alt') || '';
                var m = src.match(/^data:image\/(png|jpe?g|gif|webp);base64,([\s\S]+)$/i);
                if (!m) return escapeXML(alt ? '[Image: ' + alt + ']' : '[Image]');
                var ext = m[1].toLowerCase().replace('jpeg', 'jpg');
                var bytes: Uint8Array;
                try { bytes = base64ToBytes(m[2]); } catch {
                    return escapeXML(alt ? '[Image: ' + alt + ']' : '[Image]');
                }
                var n = ++ctx.counters.Image;
                var name = 'Pictures/image' + n + '.' + ext;
                ctx.pictures.push({ name: name, data: bytes,
                    mediaType: 'image/' + (ext === 'jpg' ? 'jpeg' : ext) });
                var widthPx = parseInt(img.getAttribute('width') || '', 10);
                var heightPx = parseInt(img.getAttribute('height') || '', 10);
                var widthCm = widthPx ? widthPx * 0.02646 : 8;
                var heightCm = heightPx ? heightPx * 0.02646 : 6;
                return '<draw:frame draw:name="Image' + n + '" text:anchor-type="as-char" ' +
                    'svg:width="' + widthCm.toFixed(2) + 'cm" svg:height="' +
                    heightCm.toFixed(2) + 'cm"><draw:image xlink:href="' + name +
                    '" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/>' +
                    (alt ? '<svg:title>' + escapeXML(alt) + '</svg:title>' : '') +
                    '</draw:frame>';
            }
            function inlineToOdf(node: { childNodes: ArrayLike<ChildNode> },
                                 fmt: LenaFmt): string {
                var out = '';
                Array.prototype.forEach.call(node.childNodes, function (child: ChildNode) {
                    if (child.nodeType === 3) {
                        if (!child.nodeValue) return;
                        var encoded = encodeOdfText(child.nodeValue, fmt.preserve);
                        var styleName = textStyleName(fmt);
                        out += styleName
                            ? '<text:span text:style-name="' + styleName + '">' + encoded + '</text:span>'
                            : encoded;
                        return;
                    }
                    if (child.nodeType !== 1) return;
                    var el = child as Element;
                    if (el.classList && el.classList.contains('check-box')) return;
                    var tag = el.tagName;
                    if (tag === 'INS' || tag === 'DEL') {
                        var cid = 'ct' + (ctx.tracked.length + 1);
                        ctx.tracked.push({ id: cid,
                            kind: tag === 'INS' ? 'insertion' : 'deletion',
                            author: el.getAttribute('data-author') || 'Unknown',
                            date: el.getAttribute('data-date') || '',
                            deletedHtml: tag === 'DEL' ? inlineToOdf(child, fmt) : '' });
                        if (tag === 'INS')
                            out += '<text:change-start text:change-id="' + cid + '"/>' +
                                inlineToOdf(child, fmt) +
                                '<text:change-end text:change-id="' + cid + '"/>';
                        else
                            out += '<text:change text:change-id="' + cid + '"/>';
                        return;
                    }
                    if (tag === 'SPAN' && el.classList &&
                        el.classList.contains('citation')) {
                        var citeId = el.getAttribute('data-cite') || '';
                        var citeEntry = bibById[citeId];
                        if (citeEntry) {
                            out += odtBibliographyMarkXML(citeEntry, bib,
                                bibCitationLabel(citeEntry, bib,
                                    bibNumbers[citeId],
                                    bibSuffixes[citeId]),
                                bibCitationCore(citeEntry,
                                    bibSuffixes[citeId]));
                        } else {
                            // Entry deleted: keep the visible label as a
                            // mark so the citation is not silently lost.
                            var orphan = normaliseBibliographyEntry({
                                id: citeId || 'missing', key: citeId || 'missing',
                                type: 'misc',
                                title: el.textContent || citeId }, {}, {});
                            out += odtBibliographyMarkXML(orphan as BibEntry, bib,
                                el.textContent || '',
                                (el.textContent || '')
                                    .replace(/^\(|\)$/g, ''));
                        }
                        return;
                    }
                    if (tag === 'SPAN' && el.classList &&
                        el.classList.contains('comment')) {
                        var cname = 'comment' + (++ctx.commentSeq);
                        out += '<office:annotation-start office:name="' + cname + '"/>' +
                            inlineToOdf(child, fmt) +
                            '<office:annotation-end office:name="' + cname + '"/>' +
                            '<office:annotation office:name="' + cname + '">' +
                            '<dc:creator>' + escapeXML(el.getAttribute('data-author') || 'Unknown') + '</dc:creator>' +
                            (el.getAttribute('data-date')
                                ? '<dc:date>' + escapeXML(el.getAttribute('data-date')) + '</dc:date>' : '') +
                            '<text:p>' + escapeXML(el.getAttribute('data-comment') || '') + '</text:p>' +
                            parseCommentReplies(el.getAttribute('data-replies'))
                                .map(function (r) {
                                    return '<text:p>\u21b3 ' +
                                        escapeXML(r.author || '') + ': ' +
                                        escapeXML(r.text) + '</text:p>';
                                }).join('') +
                            '</office:annotation>';
                        return;
                    }
                    if (tag === 'BR') { out += '<text:line-break/>'; return; }
                    if (tag === 'IMG') { out += pictureXml(el); return; }
                    var childFmt: LenaFmt = deriveFmt(fmt, el);
                    if (tag === 'A') {
                        var href = el.getAttribute('href') || '';
                        if (!childFmt.color) childFmt.color = '#0563c1';
                        childFmt.underline = true;
                        var inner = inlineToOdf(child, childFmt);
                        out += href
                            ? '<text:a xlink:type="simple" xlink:href="' + escapeXML(href) + '">' +
                                inner + '</text:a>'
                            : inner;
                        return;
                    }
                    out += inlineToOdf(child, childFmt);
                });
                return out;
            }

            function paraToOdf(el: Element, opts?: OdtBlockOpts) {
                opts = opts || {};
                var tag = el.tagName;
                var heading = /^H[1-6]$/.test(tag) ? Number(tag[1]) : 0;
                var style = parseStyleAttr(el);
                var align = (style['text-align'] || '').toLowerCase();
                var paraProps = '';
                if (align === 'center') paraProps += ' fo:text-align="center"';
                else if (align === 'right' || align === 'end') paraProps += ' fo:text-align="end"';
                else if (align === 'justify') paraProps += ' fo:text-align="justify"';
                else if (align === 'left' || align === 'start') paraProps += ' fo:text-align="start"';
                var marginLeft = cssLengthToPt(style['margin-left']);
                if (marginLeft && !opts.quote) paraProps += ' fo:margin-left="' + pt(marginLeft) + '"';
                var parent = heading ? 'Heading_20_' + heading
                    : opts.pre ? 'Preformatted_20_Text'
                    : opts.quote ? 'Quotations' : 'Text_20_Body';
                var styleName = paraStyleName(parent, paraProps, '');
                var fmt: LenaFmt = {};
                const baseFmt = opts.baseFmt;
                if (baseFmt) {
                    Object.keys(baseFmt).forEach(function (k) { fmt[k] = baseFmt[k]; });
                }
                fmt = deriveFmt(fmt, el);
                if (opts.pre) fmt.preserve = true; // Preformatted Text style carries the font
                var inner = (opts.prefix || '') + inlineToOdf(el, fmt);
                if (heading) {
                    var bid = el.getAttribute('id');
                    var bookmark = bid && /^toc-/.test(bid)
                        ? '<text:bookmark text:name="' + escapeXML(bid) + '"/>' : '';
                    return '<text:h text:outline-level="' + heading + '" text:style-name="' +
                        styleName + '">' + bookmark + inner + '</text:h>';
                }
                return inner
                    ? '<text:p text:style-name="' + styleName + '">' + inner + '</text:p>'
                    : '<text:p text:style-name="' + styleName + '"/>';
            }

            function listStyleName(list: Element, checklist: boolean) {
                var name = 'L' + (++ctx.counters.L);
                var ordered = list.tagName === 'OL';
                var type = (list.getAttribute('type') || '1');
                var numFormat = /^[1aAiI]$/.test(type) ? type : '1';
                var bullets = ['•', '◦', '▪'];
                var xml = '<text:list-style style:name="' + name + '">';
                for (var level = 1; level <= 10; level++) {
                    var props = '<style:list-level-properties text:min-label-width="0.6cm" ' +
                        'text:space-before="' + ((level - 1) * 0.6).toFixed(1) + 'cm"/>';
                    if (ordered) {
                        xml += '<text:list-level-style-number text:level="' + level +
                            '" style:num-format="' + numFormat + '" style:num-suffix=".">' +
                            props + '</text:list-level-style-number>';
                    } else {
                        xml += '<text:list-level-style-bullet text:level="' + level +
                            '" text:bullet-char="' + (checklist ? '' : bullets[(level - 1) % 3]) +
                            '">' + props + '</text:list-level-style-bullet>';
                    }
                }
                ctx.listStyleXml.push(xml + '</text:list-style>');
                return name;
            }
            function listToOdf(list: Element, opts?: OdtBlockOpts) {
                var checklist = list.classList.contains('checklist');
                var start = parseInt(list.getAttribute('start') || '1', 10);
                if (isNaN(start)) start = 1;
                var out = '<text:list text:style-name="' + listStyleName(list, checklist) + '">';
                var first = true;
                Array.prototype.forEach.call(list.children, function (li: Element) {
                    if (li.tagName !== 'LI') return;
                    var itemOpts: OdtBlockOpts = { quote: opts ? opts.quote : undefined };
                    if (checklist) {
                        var checked = li.classList.contains('checked');
                        itemOpts.prefix = (checked ? '☑ ' : '☐ ');
                        if (checked) itemOpts.baseFmt = { strike: true };
                    }
                    var content = blocksToOdf(li, itemOpts);
                    if (!content) content = '<text:p/>';
                    out += '<text:list-item' +
                        (first && list.tagName === 'OL' && start !== 1
                            ? ' text:start-value="' + start + '"' : '') +
                        '>' + content + '</text:list-item>';
                    first = false;
                });
                return out + '</text:list>';
            }

            function tableToOdf(table: Element) {
                var rows: Element[] = Array.prototype.slice.call(table.querySelectorAll('tr'))
                    .filter(function (row: Element) { return row.closest('table') === table; });
                if (!rows.length) return '';
                // Place cells on a grid so colspan/rowspan get the covered
                // placeholder cells ODF requires.
                var grid: boolean[][] = [];
                var entries: Record<number, { cell?: Element; cs?: number;
                    rs?: number; header?: boolean; covered?: boolean }>[] = [];
                var colCount = 0;
                rows.forEach(function (row, r) {
                    entries[r] = entries[r] || {};
                    grid[r] = grid[r] || [];
                    var c = 0;
                    Array.prototype.forEach.call(row.children, function (cell: Element) {
                        if (cell.tagName !== 'TD' && cell.tagName !== 'TH') return;
                        while (grid[r][c]) c++;
                        var cs = Math.max(1, parseInt(cell.getAttribute('colspan') || '1', 10) || 1);
                        var rs = Math.max(1, parseInt(cell.getAttribute('rowspan') || '1', 10) || 1);
                        var thead = cell.closest('thead');
                        entries[r][c] = { cell: cell, cs: cs, rs: rs,
                            header: cell.tagName === 'TH' ||
                                !!(thead && thead.closest('table') === table) };
                        for (var dr = 0; dr < rs; dr++) {
                            grid[r + dr] = grid[r + dr] || [];
                            entries[r + dr] = entries[r + dr] || {};
                            for (var dc = 0; dc < cs; dc++) {
                                grid[r + dr][c + dc] = true;
                                if (dr || dc) entries[r + dr][c + dc] = { covered: true };
                            }
                        }
                        c += cs;
                        if (c > colCount) colCount = c;
                    });
                });
                var tableName = 'Table' + (++ctx.counters.Table);
                ctx.tableStyleXml.push('<style:style style:name="' + tableName +
                    '" style:family="table"><style:table-properties style:width="17cm" ' +
                    'table:align="margins"/></style:style>');
                function rowXml(r: number) {
                    var out = '<table:table-row>';
                    for (var c = 0; c < colCount; c++) {
                        var entry = entries[r] && entries[r][c];
                        if (!entry) {
                            out += '<table:table-cell table:style-name="' +
                                cellStyleName(false, null) + '"><text:p/></table:table-cell>';
                        } else if (entry.covered) {
                            out += '<table:covered-table-cell/>';
                        } else {
                            var bg = normaliseColour(parseStyleAttr(entry.cell as Element)['background-color']);
                            var content = blocksToOdf(entry.cell as Element,
                                entry.header ? { baseFmt: { bold: true } } : {});
                            if (!content) content = '<text:p/>';
                            out += '<table:table-cell table:style-name="' +
                                cellStyleName(entry.header || false, bg) + '"' +
                                ((entry.cs || 1) > 1 ? ' table:number-columns-spanned="' + entry.cs + '"' : '') +
                                ((entry.rs || 1) > 1 ? ' table:number-rows-spanned="' + entry.rs + '"' : '') +
                                '>' + content + '</table:table-cell>';
                        }
                    }
                    return out + '</table:table-row>';
                }
                var out = '<table:table table:name="' + tableName + '" table:style-name="' +
                    tableName + '"><table:table-column table:number-columns-repeated="' +
                    Math.max(1, colCount) + '"/>';
                var r = 0;
                var headerRows = '';
                while (r < rows.length) {
                    var rowEntries = entries[r] || {};
                    var cellsHere = Object.keys(rowEntries)
                        .map(function (k) { return rowEntries[Number(k)]; })
                        .filter(function (e) { return e.cell; });
                    if (cellsHere.length && cellsHere.every(function (e) { return e.header; })) {
                        headerRows += rowXml(r);
                        r++;
                    } else break;
                }
                if (headerRows) out += '<table:table-header-rows>' + headerRows + '</table:table-header-rows>';
                for (; r < rows.length; r++) out += rowXml(r);
                return out + '</table:table>';
            }

            var BLOCK_TAGS: Record<string, number> =
                { P:1, DIV:1, H1:1, H2:1, H3:1, H4:1, H5:1, H6:1,
                  BLOCKQUOTE:1, PRE:1, UL:1, OL:1, TABLE:1, HR:1 };
            function blocksToOdf(node: Node, opts?: OdtBlockOpts): string {
                var blockOpts: OdtBlockOpts = opts || {};
                var out = '';
                var pendingInline: ChildNode[] = [];
                var prefixPending = blockOpts.prefix || '';
                function flushInline() {
                    var hasContent = pendingInline.some(function (n) {
                        return n.nodeType === 1 || (n.nodeValue && n.nodeValue.trim());
                    });
                    if (hasContent) {
                        var holder = { childNodes: pendingInline };
                        var styleName = paraStyleName(
                            blockOpts.quote ? 'Quotations' : 'Text_20_Body', '', '');
                        var fmt: LenaFmt = {};
                        const pendingBaseFmt = blockOpts.baseFmt;
                        if (pendingBaseFmt) {
                            Object.keys(pendingBaseFmt).forEach(function (k) { fmt[k] = pendingBaseFmt[k]; });
                        }
                        out += '<text:p text:style-name="' + styleName + '">' +
                            prefixPending + inlineToOdf(holder, fmt) + '</text:p>';
                        prefixPending = '';
                    }
                    pendingInline = [];
                }
                Array.prototype.forEach.call(node.childNodes, function (child: ChildNode) {
                    if (child.nodeType === 3) { pendingInline.push(child); return; }
                    if (child.nodeType !== 1) return;
                    var el = child as Element;
                    var tag = el.tagName;
                    if (!BLOCK_TAGS[tag]) { pendingInline.push(child); return; }
                    flushInline();
                    var childOpts = { quote: blockOpts.quote, baseFmt: blockOpts.baseFmt,
                                      prefix: prefixPending };
                    prefixPending = '';
                    if (tag === 'HR') {
                        var hrStyle = paraStyleName('Text_20_Body',
                            ' fo:border-bottom="0.05cm solid #bdc3c7" fo:margin-top="0.4cm" ' +
                            'fo:margin-bottom="0.4cm"', '');
                        out += '<text:p text:style-name="' + hrStyle + '"/>';
                    } else if (tag === 'UL' || tag === 'OL') {
                        out += listToOdf(el, childOpts);
                    } else if (tag === 'TABLE') {
                        out += tableToOdf(el);
                    } else if (tag === 'BLOCKQUOTE') {
                        var inner = blocksToOdf(el, { quote: true, baseFmt: blockOpts.baseFmt });
                        out += inner || paraToOdf(el, { quote: true, baseFmt: blockOpts.baseFmt });
                    } else if (tag === 'PRE') {
                        out += paraToOdf(el, { pre: true, baseFmt: blockOpts.baseFmt,
                                                  prefix: childOpts.prefix });
                    } else if (tag === 'DIV' && el.classList &&
                               el.classList.contains('bibliography')) {
                        out += odtBibliographySectionXML(bib, html);
                    } else if (tag === 'DIV' && el.classList &&
                               el.classList.contains('toc')) {
                        var entries = '';
                        Array.prototype.forEach.call(el.querySelectorAll('p'), function (pp: Element) {
                            var a = pp.querySelector('a');
                            if (!a) return;
                            entries += '<text:p><text:a xlink:type="simple" xlink:href="' +
                                escapeXML(a.getAttribute('href') || '#') + '">' +
                                escapeXML(a.textContent) + '</text:a></text:p>';
                        });
                        out += '<text:table-of-content text:name="Contents">' +
                            '<text:table-of-content-source text:outline-level="3"/>' +
                            '<text:index-body><text:index-title>' +
                            '<text:p>Contents</text:p></text:index-title>' +
                            entries + '</text:index-body></text:table-of-content>';
                    } else if (tag === 'DIV' &&
                               el.querySelector('p,div,h1,h2,h3,h4,h5,h6,ul,ol,table,blockquote,pre,hr')) {
                        out += blocksToOdf(el, childOpts);
                    } else {
                        out += paraToOdf(el, childOpts);
                    }
                });
                flushInline();
                return out;
            }

            var bodyXml = blocksToOdf(doc.body, {});
            if (!bodyXml) bodyXml = '<text:p/>';
            if (ctx.tracked.length) {
                var regions = ctx.tracked.map(function (t) {
                    var info = '<office:change-info><dc:creator>' + escapeXML(t.author) +
                        '</dc:creator>' +
                        (t.date ? '<dc:date>' + escapeXML(t.date) + '</dc:date>' : '') +
                        '</office:change-info>';
                    return '<text:changed-region xml:id="' + t.id + '">' +
                        (t.kind === 'insertion'
                            ? '<text:insertion>' + info + '</text:insertion>'
                            : '<text:deletion>' + info + '<text:p>' + t.deletedHtml +
                              '</text:p></text:deletion>') +
                        '</text:changed-region>';
                }).join('');
                bodyXml = '<text:tracked-changes>' + regions +
                    '</text:tracked-changes>' + bodyXml;
            }
            var automaticStyles = ctx.paraStyleXml.join('') + ctx.textStyleXml.join('') +
                ctx.listStyleXml.join('') + ctx.tableStyleXml.join('') + ctx.cellStyleXml.join('');
            var ns = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" ' +
                'xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" ' +
                'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" ' +
                'xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" ' +
                'xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" ' +
                'xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" ' +
                'xmlns:xlink="http://www.w3.org/1999/xlink" ' +
                'xmlns:dc="http://purl.org/dc/elements/1.1/" ' +
                'xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"';
            var contentXml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
                '<office:document-content ' + ns + ' office:version="1.2">' +
                odtFontFaceDeclsXML(ctx.fonts) +
                '<office:styles>' + odtNamedStylesXML() +
                (bib.entries.length
                    ? odtBibliographyConfigurationXML(bib) : '') +
                '</office:styles>' +
                '<office:automatic-styles>' + automaticStyles + '</office:automatic-styles>' +
                '<office:body><office:text>' + bodyXml + '</office:text></office:body>' +
                '</office:document-content>';
            var pageStyles = odtPageStylesXML(pageSetup);
            var stylesXml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
                '<office:document-styles ' + ns + ' office:version="1.2">' +
                odtFontFaceDeclsXML(ctx.fonts) +
                '<office:styles>' + odtNamedStylesXML() + '</office:styles>' +
                '<office:automatic-styles>' + pageStyles.automatic +
                '</office:automatic-styles>' +
                '<office:master-styles>' + pageStyles.master + '</office:master-styles>' +
                '</office:document-styles>';
            var nowIso = new Date().toISOString().replace(/\.\d+Z$/, '');
            var metaXml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
                '<office:document-meta ' + ns + ' office:version="1.2"><office:meta>' +
                '<meta:generator xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0">' +
                'LenaWord</meta:generator>' +
                (title ? '<dc:title>' + escapeXML(title) + '</dc:title>' : '') +
                '<meta:creation-date xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0">' +
                nowIso + '</meta:creation-date>' +
                (bib.entries.length
                    ? '<meta:user-defined ' +
                      'xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" ' +
                      'meta:name="LenaOSBibliography">' +
                      escapeXML(JSON.stringify(bib)) +
                      '</meta:user-defined>'
                    : '') +
                '</office:meta></office:document-meta>';
            var manifest = '<?xml version="1.0" encoding="UTF-8"?>\n' +
                '<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" ' +
                'manifest:version="1.2">' +
                '<manifest:file-entry manifest:full-path="/" manifest:media-type="' + ODT_MIME + '"/>' +
                '<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>' +
                '<manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>' +
                '<manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>' +
                ctx.pictures.map(function (pic) {
                    return '<manifest:file-entry manifest:full-path="' + pic.name +
                        '" manifest:media-type="' + pic.mediaType + '"/>';
                }).join('') +
                '</manifest:manifest>';
            var entries: ZipEntryInput[] = [
                { name: 'mimetype', data: ODT_MIME },
                { name: 'META-INF/manifest.xml', data: manifest },
                { name: 'content.xml', data: contentXml },
                { name: 'styles.xml', data: stylesXml },
                { name: 'meta.xml', data: metaXml }
            ];
            ctx.pictures.forEach(function (pic) {
                entries.push({ name: pic.name, data: pic.data });
            });
            return entries;
        }
        // Synchronous stored-entry ODT (kept for callers/tests that need
        // bytes immediately); the Export menu uses the compressed variant.
        function htmlToOdt(html: unknown, title?: string, pageSetup?: unknown,
                           bibliography?: Bibliography | null) {
            return zipStore(buildOdtEntries(html, title, pageSetup, bibliography));
        }
        // Compressed ODT: deflated entries, mimetype stored first, stored
        // fallback when CompressionStream is unavailable. Promise<Uint8Array>.
        function htmlToOdtCompressed(html: unknown, title?: string,
                                         pageSetup?: unknown,
                                         bibliography?: Bibliography | null) {
            return zipDeflate(buildOdtEntries(html, title, pageSetup, bibliography));
        }

        /* ---- ODT -> HTML ---- */
        function odfLocal(el: Element) { return (el.localName || el.tagName || '').toLowerCase(); }
        function odfAttr(el: Element, local: string): string | null {
            for (var i = 0; i < el.attributes.length; i++) {
                var attr = el.attributes[i];
                if ((attr.localName || attr.name) === local) return attr.value;
            }
            return null;
        }
        function odfChildren(el: Element, local: string): Element[] {
            return Array.prototype.filter.call(el.childNodes, function (child: ChildNode) {
                return child.nodeType === 1 &&
                    odfLocal(child as Element) === local;
            }) as Element[];
        }
        function odfDescendants(el: Node, local: string): Element[] {
            var out: Element[] = [];
            Array.prototype.forEach.call(el.childNodes, function (child: ChildNode) {
                if (child.nodeType !== 1) return;
                var childEl = child as Element;
                if (odfLocal(childEl) === local) out.push(childEl);
                out = out.concat(odfDescendants(childEl, local));
            });
            return out;
        }
        function parseOdfXml(bytes: Uint8Array, label: string) {
            var doc = new DOMParser().parseFromString(decodeUTF8(bytes), 'text/xml');
            var errors = doc.getElementsByTagName('parsererror');
            if (errors.length) throw new Error('Invalid ' + label + ' in ODT file (XML parse error)');
            return doc;
        }
        function collectOdfStyles(doc: Document, styles: OdfStyles,
                                  listStyles: OdfListStyles) {
            odfDescendants(doc.documentElement, 'style').forEach(function (el) {
                var name = odfAttr(el, 'name');
                if (!name) return;
                var entry = styles[name] || { name: name, text: {}, para: {}, cell: {} };
                entry.family = odfAttr(el, 'family') || entry.family;
                entry.parent = odfAttr(el, 'parent-style-name') || entry.parent;
                entry.display = odfAttr(el, 'display-name') || entry.display;
                entry.masterPage = odfAttr(el, 'master-page-name') || entry.masterPage;
                var propKinds: [string, 'text' | 'para' | 'cell'][] =
                    [['text-properties', 'text'],
                     ['paragraph-properties', 'para'],
                     ['table-cell-properties', 'cell']];
                propKinds.forEach(function (pair) {
                    odfChildren(el, pair[0]).forEach(function (propsEl) {
                        Array.prototype.forEach.call(propsEl.attributes, function (attr: Attr) {
                            entry[pair[1]][attr.name] = attr.value;
                        });
                    });
                });
                styles[name] = entry;
            });
            odfDescendants(doc.documentElement, 'list-style').forEach(function (el) {
                var name = odfAttr(el, 'name');
                if (!name) return;
                var levels: Record<number, OdfListLevel> = {};
                Array.prototype.forEach.call(el.childNodes, function (child: ChildNode) {
                    if (child.nodeType !== 1) return;
                    var childEl = child as Element;
                    var local = odfLocal(childEl);
                    var level = parseInt(odfAttr(childEl, 'level') || '1', 10) || 1;
                    if (local === 'list-level-style-number') {
                        levels[level] = { ordered: true,
                            format: odfAttr(childEl, 'num-format') || '1' };
                    } else if (local === 'list-level-style-bullet') {
                        levels[level] = { ordered: false,
                            bullet: odfAttr(childEl, 'bullet-char') || '•' };
                    }
                });
                listStyles[name] = levels;
            });
        }
        // Resolved (parent-merged) style + normalised name chain.
        function resolveOdfStyle(styles: OdfStyles,
                                 name: string | null | undefined): OdfResolvedStyle {
            var chain: OdfStyleEntry[] = [];
            var seen: Record<string, boolean> = {};
            var current: string | undefined = name || undefined;
            while (current && styles[current] && !seen[current]) {
                seen[current] = true;
                chain.unshift(styles[current]);
                current = styles[current].parent;
            }
            var resolved: OdfResolvedStyle = { text: {}, para: {}, cell: {}, names: [] };
            chain.forEach(function (entry) {
                (['text', 'para', 'cell'] as const).forEach(function (kind) {
                    Object.keys(entry[kind]).forEach(function (k) {
                        resolved[kind][k] = entry[kind][k];
                    });
                });
                var label = entry.display || entry.name.replace(/_20_/g, ' ').replace(/_/g, ' ');
                resolved.names.push(label);
            });
            if (name && !chain.length) {
                resolved.names.push(name.replace(/_20_/g, ' ').replace(/_/g, ' '));
            }
            return resolved;
        }
        function odfLengthToMm(value: unknown): number | null {
            if (!value) return null;
            var m = String(value).trim().match(/^(-?[\d.]+)(cm|mm|in|pt|pc|px)?$/);
            if (!m) return null;
            var n = parseFloat(m[1]);
            switch (m[2] || 'cm') {
                case 'cm': return n * 10;
                case 'mm': return n;
                case 'in': return n * 25.4;
                case 'pt': return n * 25.4 / 72;
                case 'pc': return n * 25.4 / 6;
                case 'px': return n * 25.4 / 96;
            }
            return null;
        }
        // Text of a header/footer paragraph, with page-number/page-count
        // fields turned back into {page}/{pages} tokens. Other fields
        // (date, title, chapter, ...) keep their cached display text.
        function odfHeaderFooterParaText(node: Node): string {
            var out = '';
            Array.prototype.forEach.call(node.childNodes, function (child: ChildNode) {
                if (child.nodeType === 3) { out += child.nodeValue || ''; return; }
                if (child.nodeType !== 1) return;
                var el = child as Element;
                var local = odfLocal(el);
                if (local === 'page-number') out += '{page}';
                else if (local === 'page-count') out += '{pages}';
                else if (local === 's') {
                    var count = parseInt(odfAttr(el, 'c') || '1', 10) || 1;
                    out += new Array(count + 1).join(' ');
                } else if (local === 'tab') out += '\t';
                else if (local === 'line-break') out += ' ';
                else if (/^(date|time|title|chapter|file-name|author-name|sender-.*|initial-creator|creation-date|creation-time|modification-date|modification-time|print-date|print-time|document-statistic|word-count|paragraph-count|character-count|table-count|image-count|object-count|page-variable-get|user-field-get|variable-get|sequence|bookmark|reference-get)$/.test(local)) {
                    out += el.textContent || '';
                } else {
                    out += odfHeaderFooterParaText(el);
                }
            });
            return out;
        }
        // One style:header/footer(-first/-left) element -> {text, align,
        // paragraphs}. Multiple paragraphs flatten to one line (the editor's
        // header/footer model is a single aligned line).
        function odfHeaderFooterValue(el: Element | null, styles: OdfStyles,
                                      defaultAlign: string) {
            if (!el) return { text: '', align: defaultAlign, paragraphs: 0 };
            var paras = Array.prototype.filter.call(el.childNodes, function (child: ChildNode) {
                return child.nodeType === 1 &&
                    (odfLocal(child as Element) === 'p' ||
                     odfLocal(child as Element) === 'h');
            }) as Element[];
            if (!paras.length) paras = odfDescendants(el, 'p');
            var texts: string[] = [];
            var align = defaultAlign;
            paras.forEach(function (para) {
                var text = odfHeaderFooterParaText(para).trim();
                if (!text) return;
                if (!texts.length) {
                    var resolved = resolveOdfStyle(styles, odfAttr(para, 'style-name'));
                    var rawAlign = (resolved.para['fo:text-align'] || '').toLowerCase();
                    if (rawAlign === 'center') align = 'center';
                    else if (rawAlign === 'end' || rawAlign === 'right') align = 'right';
                    else if (rawAlign === 'start' || rawAlign === 'left' ||
                             rawAlign === 'justify') align = 'left';
                }
                texts.push(text);
            });
            return { text: texts.join(' '), align: align, paragraphs: texts.length };
        }
        // Page layout + header/footer from an ODT's styles/content docs.
        // Handles both first-page mechanisms: style:header-first/footer-first
        // on the master page, and LibreOffice's separate "First Page" master
        // page whose style:next-style-name points at the regular master.
        // Returns {pageSetup, notes}.
        function extractOdfPageSetup(docs: (Document | null)[],
                                     styles: OdfStyles) {
            var layouts: Record<string, OdfPageLayout> = {};
            var mastersByName: Record<string, OdfMasterPage> = {};
            var masterOrder: string[] = [];
            docs.forEach(function (doc) {
                if (!doc || !doc.documentElement) return;
                odfDescendants(doc.documentElement, 'page-layout').forEach(function (el) {
                    var name = odfAttr(el, 'name');
                    if (!name) return;
                    var props = odfChildren(el, 'page-layout-properties')[0];
                    if (!props) return;
                    var layout: OdfPageLayout = { name: name, widthMm: null,
                        heightMm: null, orientation: null, margins: {} };
                    layout.widthMm = odfLengthToMm(odfAttr(props, 'page-width'));
                    layout.heightMm = odfLengthToMm(odfAttr(props, 'page-height'));
                    layout.orientation = odfAttr(props, 'print-orientation');
                    var shorthand = odfLengthToMm(odfAttr(props, 'margin'));
                    ['top', 'bottom', 'left', 'right'].forEach(function (side) {
                        var value = odfLengthToMm(odfAttr(props, 'margin-' + side));
                        layout.margins[side] = value === null ? shorthand : value;
                    });
                    layouts[name] = layout;
                });
                odfDescendants(doc.documentElement, 'master-page').forEach(function (el) {
                    var name = odfAttr(el, 'name');
                    if (!name) return;
                    if (!mastersByName[name]) masterOrder.push(name);
                    mastersByName[name] = {
                        name: name,
                        display: odfAttr(el, 'display-name') || '',
                        pageLayoutName: odfAttr(el, 'page-layout-name'),
                        next: odfAttr(el, 'next-style-name'),
                        header: odfChildren(el, 'header')[0] || null,
                        footer: odfChildren(el, 'footer')[0] || null,
                        headerFirst: odfChildren(el, 'header-first')[0] || null,
                        footerFirst: odfChildren(el, 'footer-first')[0] || null,
                        headerLeft: odfChildren(el, 'header-left')[0] || null,
                        footerLeft: odfChildren(el, 'footer-left')[0] || null
                    };
                });
            });
            var masters = masterOrder.map(function (name) { return mastersByName[name]; });
            var notes: string[] = [];
            var setup = defaultPageSetup();
            // An imported document with no header/footer elements has none;
            // do not invent the editor's default page-number footer.
            setup.header = { text: '', align: 'left' };
            setup.footer = { text: '', align: 'center' };
            setup.firstHeader = { text: '', align: 'left' };
            setup.firstFooter = { text: '', align: 'center' };
            if (!masters.length && !Object.keys(layouts).length) {
                return { pageSetup: setup, notes: notes };
            }
            var primary: OdfMasterPage | null = null;
            for (var mi = 0; mi < masters.length; mi++) {
                if (!primary &&
                    /^(standard|default|html)$/i.test(masters[mi].name)) {
                    primary = masters[mi];
                }
            }
            if (!primary) {
                for (var mj = 0; mj < masters.length; mj++) {
                    var nextName = masters[mj].next;
                    if (!primary && nextName && mastersByName[nextName] &&
                        nextName !== masters[mj].name) {
                        primary = mastersByName[nextName];
                    }
                }
            }
            if (!primary) {
                primary = masters.filter(function (master) {
                    return !/first/i.test(master.name + ' ' + master.display);
                })[0] || masters[0] || null;
            }
            var firstMaster: OdfMasterPage | null = null;
            for (var mk = 0; mk < masters.length; mk++) {
                if (primary && masters[mk] !== primary &&
                    masters[mk].next === primary.name &&
                    (!firstMaster ||
                     /first/i.test(masters[mk].name + ' ' +
                                   masters[mk].display))) {
                    firstMaster = masters[mk];
                }
            }
            var layout: OdfPageLayout | null =
                (primary && primary.pageLayoutName
                    ? layouts[primary.pageLayoutName] : undefined) ||
                (firstMaster && firstMaster.pageLayoutName
                    ? layouts[firstMaster.pageLayoutName] : undefined) ||
                layouts[Object.keys(layouts)[0]] || null;
            if (layout && layout.widthMm && layout.heightMm) {
                var checkedLayout = layout;
                var landscape = layout.orientation === 'landscape' ||
                    (layout.orientation !== 'portrait' && layout.widthMm > layout.heightMm);
                var portraitW = Math.min(layout.widthMm, layout.heightMm);
                var portraitH = Math.max(layout.widthMm, layout.heightMm);
                var best: string | null = null, bestDiff = Infinity;
                Object.keys(PAGE_SIZES_MM).forEach(function (name) {
                    var size = PAGE_SIZES_MM[name];
                    var diff = Math.abs(size.width - portraitW) +
                        Math.abs(size.height - portraitH);
                    if (diff < bestDiff) { bestDiff = diff; best = name; }
                });
                setup.layout.size = best || setup.layout.size;
                setup.layout.orientation = landscape ? 'landscape' : 'portrait';
                if (bestDiff > 3) {
                    notes.push('page size ' + Math.round(layout.widthMm) + '×' +
                        Math.round(layout.heightMm) + 'mm approximated as ' + best);
                }
                ['top', 'bottom', 'left', 'right'].forEach(function (side) {
                    var marginValue = checkedLayout.margins[side];
                    if (marginValue !== null && marginValue !== undefined) {
                        setup.layout.margins[side] =
                            Math.round(marginValue * 10) / 10;
                    }
                });
            }
            if (primary) {
                var header = odfHeaderFooterValue(
                    primary.header || primary.headerLeft, styles, 'left');
                var footer = odfHeaderFooterValue(
                    primary.footer || primary.footerLeft, styles, 'center');
                if (primary.header && primary.headerLeft &&
                    odfHeaderFooterValue(primary.headerLeft, styles, 'left').text !==
                        header.text) {
                    notes.push('even-page (left) header ignored');
                }
                if (primary.footer && primary.footerLeft &&
                    odfHeaderFooterValue(primary.footerLeft, styles, 'center').text !==
                        footer.text) {
                    notes.push('even-page (left) footer ignored');
                }
                if (header.paragraphs > 1 || footer.paragraphs > 1) {
                    notes.push('multi-paragraph header/footer flattened to one line');
                }
                setup.header = { text: header.text, align: header.align };
                setup.footer = { text: footer.text, align: footer.align };
                if (firstMaster || primary.headerFirst || primary.footerFirst) {
                    setup.differentFirstPage = true;
                    var firstHeader = firstMaster
                        ? odfHeaderFooterValue(firstMaster.header, styles, 'left')
                        : primary.headerFirst
                            ? odfHeaderFooterValue(primary.headerFirst, styles, 'left')
                            : { text: setup.header.text, align: setup.header.align };
                    var firstFooter = firstMaster
                        ? odfHeaderFooterValue(firstMaster.footer, styles, 'center')
                        : primary.footerFirst
                            ? odfHeaderFooterValue(primary.footerFirst, styles, 'center')
                            : { text: setup.footer.text, align: setup.footer.align };
                    setup.firstHeader = { text: firstHeader.text, align: firstHeader.align };
                    setup.firstFooter = { text: firstFooter.text, align: firstFooter.align };
                }
            }
            return { pageSetup: normalisePageSetup(setup), notes: notes };
        }
        function odfTextPropsToFmt(props: Record<string, string>,
                                   includeFontAndSize: boolean): LenaFmt {
            var fmt: LenaFmt = {};
            var weight = props['fo:font-weight'];
            if (weight && (/bold/i.test(weight) || parseInt(weight, 10) >= 600)) fmt.bold = true;
            if (props['fo:font-style'] && /italic|oblique/i.test(props['fo:font-style'])) fmt.italic = true;
            var underline = props['style:text-underline-style'];
            if (underline && underline !== 'none') fmt.underline = true;
            var strike = props['style:text-line-through-style'];
            if (strike && strike !== 'none') fmt.strike = true;
            var position = props['style:text-position'];
            if (position) {
                var first = position.trim().split(/\s+/)[0];
                if (first === 'sub') fmt.sub = true;
                else if (first === 'super') fmt.sup = true;
                else if (/^-?[\d.]+%$/.test(first)) {
                    if (parseFloat(first) < 0) fmt.sub = true;
                    else if (parseFloat(first) > 0) fmt.sup = true;
                }
            }
            var colour = normaliseColour(props['fo:color']);
            if (colour) fmt.color = colour;
            var bg = normaliseColour(props['fo:background-color']);
            if (bg) fmt.bg = bg;
            if (includeFontAndSize) {
                if (props['style:font-name']) fmt.font = props['style:font-name'];
                var size = props['fo:font-size'];
                if (size && /pt$/.test(size)) fmt.sizePt = parseFloat(size);
                else if (size && /%$/.test(size)) fmt.sizePt = parseFloat(size) * 0.12;
            }
            return fmt;
        }
        function fmtToHtml(html: string, fmt: LenaFmt) {
            if (!html || !html.trim()) return html;
            var out = html;
            if (fmt.sub) out = '<sub>' + out + '</sub>';
            if (fmt.sup) out = '<sup>' + out + '</sup>';
            if (fmt.strike) out = '<s>' + out + '</s>';
            if (fmt.underline) out = '<u>' + out + '</u>';
            if (fmt.italic) out = '<em>' + out + '</em>';
            if (fmt.bold) out = '<strong>' + out + '</strong>';
            var styleParts: string[] = [];
            if (fmt.color) styleParts.push('color: ' + fmt.color);
            if (fmt.bg) styleParts.push('background-color: ' + fmt.bg);
            if (fmt.font) styleParts.push('font-family: ' + fmt.font);
            if (fmt.sizePt) styleParts.push('font-size: ' + (Math.round(fmt.sizePt * 100) / 100) + 'pt');
            if (styleParts.length) {
                out = '<span style="' + escapeHTML(styleParts.join('; ')) + '">' + out + '</span>';
            }
            return out;
        }

        // Resolves to {html, notes:[strings], pageSetup, bibliography};
        // html is sanitised.
        function odtToHtml(buffer: unknown) {
            return readZipEntries(buffer).then(function (zip) {
                if (!zip.files['content.xml']) {
                    throw new Error('Not an ODT text document (no content.xml inside)');
                }
                var styles: OdfStyles = {};
                var listStyles: OdfListStyles = {};
                var stylesDoc: Document | null = null;
                if (zip.files['styles.xml']) {
                    try {
                        stylesDoc = parseOdfXml(zip.files['styles.xml'], 'styles.xml');
                        collectOdfStyles(stylesDoc, styles, listStyles);
                    } catch { /* styles are best-effort; content still converts */ }
                }
                var contentDoc = parseOdfXml(zip.files['content.xml'], 'content.xml');
                collectOdfStyles(contentDoc, styles, listStyles);
                var textEl: Element | null = null;
                odfDescendants(contentDoc.documentElement, 'text').forEach(function (el) {
                    if (!textEl && el.parentNode &&
                        odfLocal(el.parentNode as Element) === 'body') textEl = el;
                });
                if (!textEl) throw new Error('ODT file has no document body (office:text)');

                var skipped = { images: 0, tracked: 0, notes: 0, annotations: 0,
                                objects: 0, shapes: 0 };
                // Tracked-change regions + annotations, by id/name.
                var changeRegions: Record<string, OdfChangeRegion> = {};
                odfDescendants(contentDoc, 'changed-region').forEach(function (region) {
                    var id = odfAttr(region, 'id');
                    var del = odfDescendants(region, 'deletion')[0];
                    var creator = odfDescendants(region, 'creator')[0];
                    var date = odfDescendants(region, 'date')[0];
                    changeRegions[String(id)] = {
                        kind: del ? 'deletion' : 'insertion',
                        author: creator ? creator.textContent || '' : '',
                        date: date ? date.textContent || '' : '',
                        deletedText: del ? odfDescendants(del, 'p')
                            .map(function (pp) { return pp.textContent || ''; }).join(' ') : ''
                    };
                });
                var annotations: Record<string, OdfAnnotation> = {};
                odfDescendants(contentDoc, 'annotation').forEach(function (ann) {
                    var creator = odfDescendants(ann, 'creator')[0];
                    var date = odfDescendants(ann, 'date')[0];
                    var paras = odfDescendants(ann, 'p')
                        .map(function (pp) { return pp.textContent || ''; });
                    var replies: CommentReply[] = [];
                    var bodyParas: string[] = [];
                    paras.forEach(function (para, pi) {
                        var rm = pi > 0 &&
                            /^\u21b3\s*([^:]*):\s*([\s\S]*)$/.exec(para);
                        if (rm) replies.push({ author: rm[1], date: '',
                                               text: rm[2] });
                        else bodyParas.push(para);
                    });
                    annotations[odfAttr(ann, 'name') || ''] = {
                        author: creator ? creator.textContent || '' : '',
                        date: date ? date.textContent || '' : '',
                        replies: replies,
                        text: bodyParas.join('\n')
                    };
                });

                // Bibliography: entries are collected from
                // text:bibliography-mark attributes (citations carry the
                // full entry); the text:bibliography index gives the
                // section and its entry order/scope. Style comes from
                // text:bibliography-configuration when present.
                var bibConfig = odfDescendants(contentDoc,
                    'bibliography-configuration')[0] || null;
                var bibMetaModel: Bibliography | null = null;
                if (zip.files['meta.xml']) {
                    try {
                        var metaDoc = parseOdfXml(zip.files['meta.xml'],
                                                  'meta.xml');
                        odfDescendants(metaDoc, 'user-defined')
                            .forEach(function (el) {
                                if (odfAttr(el, 'name') ===
                                        'LenaOSBibliography') {
                                    bibMetaModel = normaliseBibliography(
                                        JSON.parse(el.textContent || 'null'));
                                }
                            });
                    } catch { bibMetaModel = null; }
                }
                var bibImported: { entries: BibEntry[];
                        byMark: Record<string, BibEntry>;
                        sectionIds: string[]; hasSection: boolean } =
                    { entries: [], byMark: {}, sectionIds: [],
                      hasSection: false };
                var ODT_BIB_TYPE_IN: Record<string, string> = { book:'book', article:'article',
                    incollection:'chapter', inbook:'chapter',
                    inproceedings:'conference', conference:'conference',
                    techreport:'report', phdthesis:'thesis',
                    mastersthesis:'thesis', www:'web', journal:'article' };
                function bibCustomField(mark: Element, name: string, prefix: string) {
                    var value = odfAttr(mark, name) || '';
                    return value.indexOf(prefix) === 0
                        ? value.slice(prefix.length) : '';
                }
                function registerBibEntry(raw: Record<string, unknown>): BibEntry | null {
                    var probe = normaliseBibliographyEntry(raw, {}, {});
                    if (!probe) return null;
                    var existing: BibEntry | null = null;
                    for (var ei = 0; ei < bibImported.entries.length; ei++) {
                        var candidate = bibImported.entries[ei];
                        if (candidate.key.toLowerCase() ===
                                probe.key.toLowerCase() ||
                            (probe.doi && candidate.doi &&
                             candidate.doi.toLowerCase() ===
                                 probe.doi.toLowerCase())) {
                            existing = candidate;
                        }
                    }
                    if (existing) {
                        // Fill any fields the first sighting lacked.
                        const foundEntry = existing;
                        const probeEntry = probe;
                        BIBLIOGRAPHY_FIELDS.forEach(function (field) {
                            if (!foundEntry[field] && probeEntry[field]) {
                                foundEntry[field] = probeEntry[field];
                            }
                        });
                        return existing;
                    }
                    bibImported.entries.push(probe);
                    return probe;
                }
                function bibEntryFromMark(mark: Element) {
                    var identifier = odfAttr(mark, 'identifier') || '';
                    var key = bibCustomField(mark, 'custom1', 'key:') ||
                        (/^[^\s,()[\]]+$/.test(identifier) ? identifier : '');
                    return registerBibEntry({
                        key: key,
                        type: ODT_BIB_TYPE_IN[odfAttr(mark,
                            'bibliography-type') || ''] || 'misc',
                        author: odfAttr(mark, 'author') || '',
                        editor: odfAttr(mark, 'editor') || '',
                        title: odfAttr(mark, 'title') || identifier,
                        container: odfAttr(mark, 'journal') || '',
                        publisher: odfAttr(mark, 'publisher') ||
                            odfAttr(mark, 'institution') ||
                            odfAttr(mark, 'school') || '',
                        place: odfAttr(mark, 'address') || '',
                        year: odfAttr(mark, 'year') || '',
                        volume: odfAttr(mark, 'volume') || '',
                        issue: odfAttr(mark, 'number') || '',
                        pages: odfAttr(mark, 'pages') || '',
                        edition: odfAttr(mark, 'edition') || '',
                        url: odfAttr(mark, 'url') || '',
                        doi: bibCustomField(mark, 'custom2', 'doi:') ||
                            odfAttr(mark, 'doi') || '',
                        isbn: odfAttr(mark, 'isbn') || '',
                        accessed: bibCustomField(mark, 'custom3',
                                                 'accessed:'),
                        note: odfAttr(mark, 'note') || ''
                    });
                }
                function bibSectionEntryMatch(paraText: string): BibEntry | null {
                    var text = paraText.replace(/^\[\d+\]\s*/, '');
                    var found: BibEntry | null = null;
                    bibImported.entries.forEach(function (entry) {
                        if (found) return;
                        ['', 'a', 'b', 'c', 'd'].forEach(function (suffix) {
                            if (!found && text === formatBibliographyEntry(
                                    entry, { yearSuffix: suffix })) {
                                found = entry;
                            }
                        });
                        if (!found && entry.title &&
                            text.indexOf(entry.title) !== -1 &&
                            (!entry.year || text.indexOf(entry.year) !== -1)) {
                            found = entry;
                        }
                    });
                    return found;
                }
                function bibliographyFromOdf(html: string) {
                    if (bibMetaModel) {
                        // Supplement with entries that have no citation
                        // mark (uncited ones); marks already collected
                        // win, so edits made in another editor stick.
                        var knownKeys: Record<string, number> = {};
                        bibImported.entries.forEach(function (e) {
                            knownKeys[e.key.toLowerCase()] = 1;
                        });
                        bibMetaModel.entries.forEach(function (e) {
                            if (!knownKeys[e.key.toLowerCase()]) {
                                bibImported.entries.push(e);
                            }
                        });
                    }
                    // Drop text-only section entries that duplicate a
                    // real entry (section seen before its citations),
                    // remapping section ids onto the real entries.
                    var real = bibImported.entries.filter(function (e) {
                        return e.author || e.year || e.container;
                    });
                    var remap: Record<string, string> = {};
                    bibImported.entries = bibImported.entries
                        .filter(function (entry) {
                            if (entry.author || entry.year ||
                                entry.container) return true;
                            var match: BibEntry | null = null;
                            for (var oi = 0; oi < real.length; oi++) {
                                var other = real[oi];
                                if (!match && other !== entry &&
                                    other.title &&
                                    entry.title.indexOf(other.title) !== -1) {
                                    match = other;
                                }
                            }
                            if (match) remap[entry.id] = match.id;
                            return !match;
                        });
                    bibImported.sectionIds = bibImported.sectionIds
                        .map(function (id) { return remap[id] || id; })
                        .filter(function (id, i, all) {
                            return all.indexOf(id) === i;
                        });
                    var style = 'author-year';
                    if (bibConfig) {
                        style = odfAttr(bibConfig, 'numbered-entries') ===
                            'true' ? 'numbered' : 'author-year';
                    } else if (/class="citation"[^>]*>\[\d+\]</.test(html)) {
                        style = 'numbered';
                    }
                    var cited = citedBibliographyIds(html);
                    var scope = bibImported.sectionIds.some(function (id) {
                        return cited.indexOf(id) === -1;
                    }) || (bibMetaModel && bibMetaModel.scope === 'all' &&
                           bibImported.hasSection)
                        ? 'all' : 'cited';
                    return normaliseBibliography({
                        style: style, scope: scope,
                        entries: bibImported.entries });
                }

                function imageHtml(frame: Element) {
                    var images = odfDescendants(frame, 'image');
                    var href = images.length ? odfAttr(images[0], 'href') : null;
                    var titleEls = odfDescendants(frame, 'title');
                    var alt = titleEls.length ? (titleEls[0].textContent || '').trim() : '';
                    if (href) {
                        var path = href.replace(/^\.\//, '');
                        var data = zip.files[path];
                        var ext = (path.split('.').pop() || '').toLowerCase();
                        var mimeMap: Record<string, string> =
                            { png: 'image/png', jpg: 'image/jpeg',
                              jpeg: 'image/jpeg', gif: 'image/gif',
                              webp: 'image/webp' };
                        var mime = mimeMap[ext];
                        if (data && mime && data.length <= 4 * 1024 * 1024) {
                            var widthCm = parseFloat(odfAttr(frame, 'width') || '');
                            var widthAttr = widthCm
                                ? ' width="' + Math.round(widthCm / 0.02646) + '"' : '';
                            return '<img src="data:' + mime + ';base64,' + bytesToBase64(data) +
                                '" alt="' + escapeHTML(alt) + '"' + widthAttr + '>';
                        }
                    }
                    skipped.images++;
                    return alt ? escapeHTML('[Image: ' + alt + ']') : '';
                }
                function inlineFromOdf(node: Node, inLink?: boolean): string {
                    var out = '';
                    Array.prototype.forEach.call(node.childNodes, function (child: ChildNode) {
                        if (child.nodeType === 3) { out += escapeHTML(child.nodeValue); return; }
                        if (child.nodeType !== 1) return;
                        var el = child as Element;
                        var local = odfLocal(el);
                        if (local === 's') {
                            var count = parseInt(odfAttr(el, 'c') || '1', 10) || 1;
                            out += new Array(count + 1).join(' ');
                        } else if (local === 'tab') {
                            out += '\t';
                        } else if (local === 'line-break') {
                            out += '<br>';
                        } else if (local === 'span') {
                            var resolved = resolveOdfStyle(styles, odfAttr(el, 'style-name'));
                            var spanFmt = odfTextPropsToFmt(resolved.text, true);
                            if (inLink) {
                                if (spanFmt.color === '#0563c1') delete spanFmt.color;
                                delete spanFmt.underline;
                            }
                            out += fmtToHtml(inlineFromOdf(el, inLink), spanFmt);
                        } else if (local === 'a') {
                            var href = odfAttr(el, 'href') || '';
                            var linkStyle = resolveOdfStyle(styles, odfAttr(el, 'style-name'));
                            var linkFmt = odfTextPropsToFmt(linkStyle.text, true);
                            // The editor styles links itself; drop the usual
                            // ODF link colour/underline if that's all it is.
                            if (linkFmt.color === '#0563c1') delete linkFmt.color;
                            delete linkFmt.underline;
                            var inner = fmtToHtml(inlineFromOdf(el, true), linkFmt);
                            out += href && isSafeUrl(href, false)
                                ? '<a href="' + escapeHTML(href) + '">' + inner + '</a>'
                                : inner;
                        } else if (local === 'frame') {
                            var textBoxes = odfDescendants(el, 'text-box');
                            if (textBoxes.length && !odfDescendants(el, 'image').length) {
                                out += blocksFromOdf(textBoxes[0]);
                            } else {
                                out += imageHtml(el);
                            }
                        } else if (local === 'image') {
                            out += imageHtml(el);
                        } else if (local === 'note') {
                            skipped.notes++;
                        } else if (local === 'annotation') {
                            // Range comments are wrapped by
                            // annotation-start/end; a lone annotation
                            // becomes a comment on a marker.
                            if (!odfAttr(el, 'name'))
                                out += '<span class="comment" data-comment="' +
                                    escapeHTML(odfDescendants(el, 'p')
                                        .map(function (pp) { return pp.textContent; }).join(' ')) +
                                    '">\u{1F4AC}</span>';
                        } else if (local === 'annotation-start') {
                            var ann: Partial<OdfAnnotation> =
                                annotations[odfAttr(el, 'name') || ''] || {};
                            out += '<span class="comment" data-author="' +
                                escapeHTML(ann.author || '') + '" data-date="' +
                                escapeHTML(ann.date || '') + '" data-comment="' +
                                escapeHTML(ann.text || '') + '"' +
                                (ann.replies && ann.replies.length
                                    ? ' data-replies="' +
                                      escapeHTML(JSON.stringify(ann.replies)) + '"'
                                    : '') + '>';
                        } else if (local === 'annotation-end') {
                            out += '</span>';
                        } else if (local === 'change-start') {
                            var reg: Partial<OdfChangeRegion> =
                                changeRegions[odfAttr(el, 'change-id') || ''] || {};
                            out += '<ins class="track-ins" data-author="' +
                                escapeHTML(reg.author || '') + '" data-date="' +
                                escapeHTML(reg.date || '') + '">';
                        } else if (local === 'change-end') {
                            out += '</ins>';
                        } else if (local === 'change') {
                            var reg2: Partial<OdfChangeRegion> =
                                changeRegions[odfAttr(el, 'change-id') || ''] || {};
                            if (reg2.kind === 'deletion')
                                out += '<del class="track-del" data-author="' +
                                    escapeHTML(reg2.author || '') + '" data-date="' +
                                    escapeHTML(reg2.date || '') + '">' +
                                    escapeHTML(reg2.deletedText || '') + '</del>';
                        } else if (local === 'bibliography-mark') {
                            var bibEntry = bibEntryFromMark(el);
                            var markText = el.textContent ||
                                odfAttr(el, 'identifier') || '';
                            out += bibEntry
                                ? '<span class="citation" data-cite="' +
                                  escapeHTML(bibEntry.id) + '" title="' +
                                  escapeHTML(bibEntry.key) +
                                  '" contenteditable="false">' +
                                  escapeHTML(markText) + '</span>'
                                : escapeHTML(markText);
                        } else if (local === 'object' || local === 'object-ole' ||
                                   local === 'plugin') {
                            skipped.objects++;
                        } else if (local === 'tracked-changes' || local === 'deletion') {
                            // Regions already mapped above; not content.
                        } else if (/^(bookmark|reference-mark|soft-page-break|sequence|ruby-text)/.test(local)) {
                            // Structural markers: no visible text of their own.
                        } else {
                            out += inlineFromOdf(el, inLink);
                        }
                    });
                    return out;
                }
                function paraInfo(el: Element) {
                    var resolved = resolveOdfStyle(styles, odfAttr(el, 'style-name'));
                    var names = resolved.names.join(' | ');
                    var heading = 0;
                    if (odfLocal(el) === 'h') {
                        heading = Math.min(6, Math.max(1,
                            parseInt(odfAttr(el, 'outline-level') || '1', 10) || 1));
                    } else {
                        var m = names.match(/Heading\s*([1-6])\b/);
                        if (m) heading = Number(m[1]);
                        else if (/\bTitle\b/.test(names)) heading = 1;
                        else if (/\bSubtitle\b/.test(names)) heading = 2;
                    }
                    return {
                        resolved: resolved,
                        heading: heading,
                        quote: /Quotations|\bQuote\b|Blockquote/.test(names),
                        pre: /Preformatted|Source Code/.test(names),
                        names: names
                    };
                }
                function paraInnerHtml(el: Element,
                                       info: ReturnType<typeof paraInfo>) {
                    var fmt = odfTextPropsToFmt(info.resolved.text, false);
                    if (info.heading) { delete fmt.bold; delete fmt.sizePt; }
                    if (info.quote) delete fmt.color;
                    if (info.pre) { delete fmt.font; delete fmt.bg; }
                    return fmtToHtml(inlineFromOdf(el), fmt);
                }
                function paraFromOdf(el: Element) {
                    var info = paraInfo(el);
                    var inner = paraInnerHtml(el, info);
                    // An empty paragraph with only a bottom border is how a
                    // horizontal rule is represented in ODF.
                    if (!inner.trim() && info.resolved.para['fo:border-bottom'] &&
                        info.resolved.para['fo:border-bottom'] !== 'none') {
                        return '<hr>';
                    }
                    if (info.pre) return '<pre>' + inner + '</pre>';
                    var styleParts: string[] = [];
                    var align = (info.resolved.para['fo:text-align'] || '').toLowerCase();
                    if (align === 'center') styleParts.push('text-align: center');
                    else if (align === 'end' || align === 'right') styleParts.push('text-align: right');
                    else if (align === 'justify') styleParts.push('text-align: justify');
                    if (!info.quote) {
                        var marginPt = cssLengthToPt(info.resolved.para['fo:margin-left']);
                        // List paragraphs carry their indent in the list style;
                        // only a substantial extra indent is worth keeping.
                        if (marginPt && marginPt > 36) {
                            styleParts.push('margin-left: ' + Math.round(marginPt / 0.75) + 'px');
                        }
                    }
                    var styleAttr = styleParts.length
                        ? ' style="' + escapeHTML(styleParts.join('; ')) + '"' : '';
                    var tag = info.heading ? 'h' + info.heading : 'p';
                    var para = '<' + tag + styleAttr + '>' + inner + '</' + tag + '>';
                    return info.quote ? '<blockquote>' + para + '</blockquote>' : para;
                }
                function listFromOdf(el: Element, level: number): string {
                    var levels = listStyles[odfAttr(el, 'style-name') || ''] || {};
                    var levelDef = levels[level] || levels[1] || { ordered: false };
                    var items = odfChildren(el, 'list-item');
                    var checklist = items.some(function (li) {
                        return /^[☐☑]/.test((li.textContent || '').trim());
                    });
                    var startValue = items.length
                        ? parseInt(odfAttr(items[0], 'start-value') || '', 10) : NaN;
                    var tag = levelDef.ordered ? 'ol' : 'ul';
                    var out = '<' + tag +
                        (checklist && tag === 'ul' ? ' class="checklist"' : '') +
                        (tag === 'ol' && startValue && startValue !== 1
                            ? ' start="' + startValue + '"' : '') +
                        (tag === 'ol' && levelDef.format && levelDef.format !== '1'
                            ? ' type="' + escapeHTML(levelDef.format) + '"' : '') + '>';
                    items.forEach(function (li) {
                        var checked = /^☑/.test((li.textContent || '').trim());
                        var content = '';
                        var firstPara = true;
                        Array.prototype.forEach.call(li.childNodes, function (child: ChildNode) {
                            if (child.nodeType !== 1) return;
                            var childEl = child as Element;
                            var local = odfLocal(childEl);
                            if (local === 'p' || local === 'h') {
                                if (firstPara) {
                                    content += paraInnerHtml(childEl, paraInfo(childEl));
                                    firstPara = false;
                                } else {
                                    content += paraFromOdf(childEl);
                                }
                            } else if (local === 'list') {
                                content += listFromOdf(childEl, level + 1);
                                firstPara = false;
                            } else if (local === 'table') {
                                content += tableFromOdf(childEl);
                                firstPara = false;
                            } else {
                                content += blocksFromOdf(childEl);
                            }
                        });
                        if (checklist && tag === 'ul') {
                            content = content.replace(/^[☐☑]\s?/, '');
                            // Checked items are struck through in ODF for
                            // display; the checked class already does that here.
                            if (checked) content = content.replace(/^<s>([\s\S]*)<\/s>$/, '$1');
                            content = '<span class="check-box" contenteditable="false">' +
                                (checked ? '☑' : '☐') + '</span>' + content;
                        }
                        out += '<li' + (checklist && checked ? ' class="checked"' : '') +
                            '>' + content + '</li>';
                    });
                    return out + '</' + tag + '>';
                }
                function tableFromOdf(el: Element): string {
                    var rows: { row: Element; header: boolean }[] = [];
                    Array.prototype.forEach.call(el.childNodes, function (child: ChildNode) {
                        if (child.nodeType !== 1) return;
                        var childEl = child as Element;
                        var local = odfLocal(childEl);
                        if (local === 'table-header-rows') {
                            odfChildren(childEl, 'table-row').forEach(function (row) {
                                rows.push({ row: row, header: true });
                            });
                        } else if (local === 'table-row') {
                            rows.push({ row: childEl, header: false });
                        } else if (local === 'table-rows') {
                            odfChildren(childEl, 'table-row').forEach(function (row) {
                                rows.push({ row: row, header: false });
                            });
                        }
                    });
                    var out = '<table>';
                    var inHeader = false;
                    rows.forEach(function (entry, idx) {
                        if (entry.header && !inHeader) { out += '<thead>'; inHeader = true; }
                        if (!entry.header && inHeader) { out += '</thead><tbody>'; inHeader = false; }
                        if (idx === 0 && !entry.header) out += '<tbody>';
                        out += '<tr>';
                        Array.prototype.forEach.call(entry.row.childNodes, function (cellNode: ChildNode) {
                            if (cellNode.nodeType !== 1) return;
                            var cell = cellNode as Element;
                            var local = odfLocal(cell);
                            if (local === 'covered-table-cell') return;
                            if (local !== 'table-cell') return;
                            var resolved = resolveOdfStyle(styles, odfAttr(cell, 'style-name'));
                            var isHeader = entry.header ||
                                /Table Heading/.test(resolved.names.join(' | '));
                            var cs = parseInt(odfAttr(cell, 'number-columns-spanned') || '1', 10) || 1;
                            var rs = parseInt(odfAttr(cell, 'number-rows-spanned') || '1', 10) || 1;
                            var repeated = parseInt(
                                odfAttr(cell, 'number-columns-repeated') || '1', 10) || 1;
                            var content = blocksFromOdf(cell);
                            var singlePara = content.match(/^<p(?:\s[^>]*)?>([\s\S]*)<\/p>$/);
                            if (singlePara) content = singlePara[1];
                            var bg = normaliseColour(resolved.cell['fo:background-color']);
                            var cellTag = isHeader ? 'th' : 'td';
                            var cellHtml = '<' + cellTag +
                                (cs > 1 ? ' colspan="' + cs + '"' : '') +
                                (rs > 1 ? ' rowspan="' + rs + '"' : '') +
                                (bg && bg !== '#ffffff'
                                    ? ' style="background-color: ' + bg + '"' : '') +
                                '>' + content + '</' + cellTag + '>';
                            for (var i = 0; i < Math.min(repeated, 50); i++) out += cellHtml;
                        });
                        out += '</tr>';
                    });
                    if (inHeader) out += '</thead>';
                    else if (rows.length) out += '</tbody>';
                    return out + '</table>';
                }
                function blocksFromOdf(node: Node): string {
                    var out = '';
                    Array.prototype.forEach.call(node.childNodes, function (child: ChildNode) {
                        if (child.nodeType !== 1) return;
                        var el = child as Element;
                        var local = odfLocal(el);
                        if (local === 'p' || local === 'h') {
                            out += paraFromOdf(el);
                        } else if (local === 'list') {
                            out += listFromOdf(el, 1);
                        } else if (local === 'table') {
                            out += tableFromOdf(el);
                        } else if (local === 'tracked-changes') {
                            // Mapped to ins/del inline; not content itself.
                        } else if (local === 'bibliography') {
                            bibImported.hasSection = true;
                            var bibItems = '';
                            var indexBodies = odfChildren(el, 'index-body');
                            var bibRoot = indexBodies.length
                                ? indexBodies[0] : el;
                            Array.prototype.forEach.call(bibRoot.childNodes,
                                function (paraNode: ChildNode) {
                                    if (paraNode.nodeType !== 1) return;
                                    var para = paraNode as Element;
                                    var paraLocal = odfLocal(para);
                                    if (paraLocal !== 'p' && paraLocal !== 'h') {
                                        return;
                                    }
                                    var marks = odfDescendants(para,
                                        'bibliography-mark');
                                    var entry = marks.length
                                        ? bibEntryFromMark(marks[0]) : null;
                                    var paraText = (para.textContent || '').trim()
                                        .replace(/^\[\d+\]\s*/, '');
                                    var markLabel = marks.length
                                        ? marks[0].textContent : null;
                                    if (markLabel &&
                                        paraText.indexOf(markLabel) === 0) {
                                        paraText = paraText.slice(
                                            markLabel.length)
                                            .replace(/^[\s:.-]+/, '');
                                    }
                                    if (!entry && paraText) {
                                        entry = bibSectionEntryMatch(paraText) ||
                                            registerBibEntry({
                                                type: 'misc',
                                                title: paraText });
                                    }
                                    if (!entry) return;
                                    if (bibImported.sectionIds
                                            .indexOf(entry.id) === -1) {
                                        bibImported.sectionIds.push(entry.id);
                                    }
                                    bibItems += '<p class="bibliography-entry" ' +
                                        'data-cite-entry="' +
                                        escapeHTML(entry.id) + '">' +
                                        escapeHTML(paraText || entry.title) +
                                        '</p>';
                                });
                            out += '<div class="bibliography" ' +
                                'id="bibliography" contenteditable="false">' +
                                '<p class="bibliography-title">Bibliography</p>' +
                                bibItems + '</div>';
                        } else if (local === 'table-of-content') {
                            var tocEntries = '';
                            odfDescendants(el, 'a').forEach(function (a) {
                                tocEntries += '<p class="toc-1"><a href="' +
                                    escapeHTML(odfAttr(a, 'href') || '#') + '">' +
                                    escapeHTML(a.textContent) + '</a></p>';
                            });
                            out += '<div class="toc" id="toc" contenteditable="false">' +
                                '<p class="toc-title">Contents</p>' + tocEntries + '</div>';
                        } else if (local === 'frame') {
                            var img = imageHtml(el);
                            if (img) out += '<p>' + img + '</p>';
                        } else if (local === 'section' || local === 'text-box' ||
                                   local === 'index-body' ||
                                   local === 'illustration-index' || local === 'user-index') {
                            out += blocksFromOdf(el);
                        } else if (local === 'forms' || local === 'sequence-decls' ||
                                   local === 'settings' ||
                                   local === 'bibliography-source' ||
                                   local === 'bibliography-configuration' ||
                                   local === 'bibliography-entry-template' ||
                                   local === 'index-title-template') {
                            // Not document content.
                        } else if (/^(custom-shape|shape|line|rect|ellipse|path|polygon|polyline|connector|measure|caption|g)$/.test(local)) {
                            var boxes = odfDescendants(el, 'text-box');
                            if (boxes.length) {
                                boxes.forEach(function (box) { out += blocksFromOdf(box); });
                            } else {
                                skipped.shapes++;
                            }
                        } else {
                            // Unknown wrapper: convert any block children, else
                            // keep its inline text as a paragraph.
                            var inner = blocksFromOdf(el);
                            if (inner) out += inner;
                            else {
                                var inline = inlineFromOdf(el);
                                if (inline.trim()) out += '<p>' + inline + '</p>';
                            }
                        }
                    });
                    return out;
                }

                var html = blocksFromOdf(textEl as Element);
                var notes: string[] = [];
                function note(count: number, singular: string, plural: string) {
                    if (count) notes.push('skipped ' + count + ' ' + (count === 1 ? singular : plural));
                }
                note(skipped.images, 'image (unsupported or too large)', 'images (unsupported or too large)');
                note(skipped.tracked, 'tracked-changes block', 'tracked-changes blocks');
                note(skipped.notes, 'footnote/endnote', 'footnotes/endnotes');
                note(skipped.annotations, 'comment', 'comments');
                note(skipped.objects, 'embedded object', 'embedded objects');
                note(skipped.shapes, 'drawing shape', 'drawing shapes');
                // A document of nothing but empty paragraphs is empty.
                if (!/<(img|table|hr)\b/.test(html) &&
                    !html.replace(/<p[^>]*>(\s|<br>)*<\/p>/g, '').trim()) {
                    html = '';
                }
                var page = extractOdfPageSetup([stylesDoc, contentDoc], styles);
                var cleanHtml = sanitizeHTML(html);
                var importedBib = bibliographyFromOdf(cleanHtml);
                if (importedBib.entries.length) {
                    cleanHtml = refreshBibliographyHTML(cleanHtml, importedBib);
                }
                return { html: cleanHtml, notes: notes.concat(page.notes),
                         pageSetup: page.pageSetup,
                         bibliography: importedBib };
            });
        }


        /* ---- OOXML (.docx) export/import: gate before charging ----
           Hand-rolled, no library. Export/import: headings,
           paragraphs, bold/italic/underline/strike runs, bullet
           lists, tables, blockquotes, hyperlinks (external rels,
           http/https/mailto only; anchor formatting kept) and
           inline images (png/jpeg/gif data URIs <-> word/media
           parts + DrawingML, with size and alt text). SVG and
           other image types are not converted: export leaves an
           alt-text placeholder, import skips them with a note.
           Externally linked images are never fetched. Caps:
           100 images, 4 MiB each, 32 MiB total, intrinsic size
           20000px/100Mpx, display size clamped to 10000px,
           1000 distinct links, 4096-char URLs. Native save
           stays .odt; .docx is Export/Load only. */
        var DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
        var DOCX_MAX_IMAGES = 100;
        var DOCX_MAX_IMAGE_BYTES = 4 * 1024 * 1024;
        var DOCX_MAX_IMAGES_TOTAL_BYTES = 32 * 1024 * 1024;
        var DOCX_MAX_IMAGE_DIMENSION = 20000;
        var DOCX_MAX_IMAGE_PIXELS = 100 * 1000 * 1000;
        var DOCX_MAX_DISPLAY_PX = 10000;
        var DOCX_MAX_LINKS = 1000;
        var DOCX_MAX_URL_LENGTH = 4096;
        var DOCX_EMU_PER_PX = 9525; // 914400 EMU/inch at 96dpi
        var DOCX_REL_BASE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
        function docxDecodeEntities(s: unknown) {
            function chr(cp: number) {
                return (cp > 0 && cp <= 0x10FFFF &&
                        !(cp >= 0xD800 && cp <= 0xDFFF))
                    ? String.fromCodePoint(cp) : '�';
            }
            return String(s).replace(/&#x([0-9a-fA-F]+);/g, function (_m: string, h: string) {
                return chr(parseInt(h, 16));
            }).replace(/&#(\d+);/g, function (_m: string, d: string) {
                return chr(parseInt(d, 10));
            }).replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"')
              .replace(/&apos;/g, "'").replace(/&lt;/g, '<')
              .replace(/&gt;/g, '>').replace(/&amp;/g, '&');
        }
        // Attribute value from an HTML or XML tag string, entity-decoded,
        // or null. Handles double, single and unquoted values.
        var docxAttrCache: Record<string, RegExp> = Object.create(null);
        function docxAttr(tag: string, name: string): string | null {
            var re = docxAttrCache[name] || (docxAttrCache[name] = new RegExp(
                '(?:^|\\s)' + name.replace(/[:]/g, '\\:') +
                '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i'));
            var m = String(tag).match(re);
            if (!m) return null;
            return docxDecodeEntities(
                m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3]);
        }
        // Only http/https/mailto become .docx hyperlinks. Anything else
        // (javascript:, data:, file:, tel:, relative, fragment-only,
        // whitespace/control smuggling, overlong) keeps its text only.
        function docxSafeLinkUrl(raw: unknown): string | null {
            if (typeof raw !== 'string') return null;
            var url = raw.trim();
            if (!url || url.length > DOCX_MAX_URL_LENGTH ||
                    /[\u0000-\u0020\u007f<>"`\\]/.test(url)) return null;
            if (/^https?:\/\/[^\/?#]+/i.test(url)) return url;
            if (/^mailto:[^?#\s@]+@[^?#\s@]+(\?[^#]*)?$/i.test(url))
                return url;
            return null;
        }
        // Intrinsic size from the image header, verifying the magic
        // bytes match the claimed type. ext: 'png' | 'jpg' | 'gif'.
        function docxImageInfo(bytes: Uint8Array,
                               ext: string): DocxImageSize | null {
            function u16be(o: number) { return (bytes[o] << 8) | bytes[o + 1]; }
            function u32be(o: number) {
                return ((bytes[o] << 24) | (bytes[o + 1] << 16) |
                        (bytes[o + 2] << 8) | bytes[o + 3]) >>> 0;
            }
            if (ext === 'png') {
                var sig = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
                if (bytes.length < 24) return null;
                for (var i = 0; i < 8; i++)
                    if (bytes[i] !== sig[i]) return null;
                if (bytes[12] !== 0x49 || bytes[13] !== 0x48 ||
                        bytes[14] !== 0x44 || bytes[15] !== 0x52) return null;
                return { width: u32be(16), height: u32be(20) };
            }
            if (ext === 'gif') {
                if (bytes.length < 10 || bytes[0] !== 0x47 ||
                        bytes[1] !== 0x49 || bytes[2] !== 0x46 ||
                        bytes[3] !== 0x38 ||
                        (bytes[4] !== 0x37 && bytes[4] !== 0x39) ||
                        bytes[5] !== 0x61) return null;
                return { width: bytes[6] | (bytes[7] << 8),
                         height: bytes[8] | (bytes[9] << 8) };
            }
            if (ext === 'jpg') {
                if (bytes.length < 4 || bytes[0] !== 0xFF ||
                        bytes[1] !== 0xD8) return null;
                var sof: Record<number, number> = { 0xC0:1, 0xC1:1, 0xC2:1, 0xC3:1, 0xC5:1,
                            0xC6:1, 0xC7:1, 0xC9:1, 0xCA:1, 0xCB:1,
                            0xCD:1, 0xCE:1, 0xCF:1 };
                var p = 2;
                while (p + 3 < bytes.length) {
                    if (bytes[p] !== 0xFF) { p++; continue; }
                    var marker = bytes[p + 1];
                    if (marker === 0xFF) { p++; continue; }
                    if (marker === 0xD9 || marker === 0xDA) break;
                    if (marker === 0x01 ||
                            (marker >= 0xD0 && marker <= 0xD7)) {
                        p += 2; continue;
                    }
                    var segLen = u16be(p + 2);
                    if (segLen < 2) return null;
                    if (sof[marker]) {
                        if (p + 9 > bytes.length) return null;
                        return { width: u16be(p + 7),
                                 height: u16be(p + 5) };
                    }
                    p += 2 + segLen;
                }
                return null;
            }
            return null;
        }
        function docxImageSizeOk(info: DocxImageSize | null): info is DocxImageSize {
            return !!info && info.width >= 1 && info.height >= 1 &&
                info.width <= DOCX_MAX_IMAGE_DIMENSION &&
                info.height <= DOCX_MAX_IMAGE_DIMENSION &&
                info.width * info.height <= DOCX_MAX_IMAGE_PIXELS;
        }
        function docxClampDisplay(px: number) {
            return Math.max(1, Math.min(DOCX_MAX_DISPLAY_PX,
                                        Math.round(px) || 1));
        }
        // Display size in px: explicit width/height win (one given,
        // the other follows the aspect ratio); neither given, use
        // the intrinsic size scaled down to fit a page width.
        function docxDisplaySize(info: DocxImageSize, widthAttr: unknown,
                                 heightAttr: unknown): DocxImageSize {
            function parsePx(v: unknown) {
                var m = v == null ? null
                    : String(v).trim().match(/^(\d{1,7})(?:px)?$/i);
                return m ? parseInt(m[1], 10) : 0;
            }
            var w = parsePx(widthAttr), h = parsePx(heightAttr);
            if (w && h) return { width: docxClampDisplay(w),
                                 height: docxClampDisplay(h) };
            if (w) return { width: docxClampDisplay(w),
                height: docxClampDisplay(w * info.height / info.width) };
            if (h) return { width: docxClampDisplay(h * info.width / info.height),
                            height: docxClampDisplay(h) };
            var scale = Math.min(1, 640 / info.width, 900 / info.height);
            return { width: docxClampDisplay(info.width * scale),
                     height: docxClampDisplay(info.height * scale) };
        }
        function docxNewExportCtx(): DocxExportCtx {
            return { nextRel: 3, rels: [], media: [], imageExts: {},
                     imageCount: 0, mediaCount: 0, imageBytes: 0,
                     linkIds: {}, linkCount: 0 };
        }
        function docxTextRun(text: string, state: DocxRunState, inLink: boolean) {
            var rPr = '';
            if (inLink) rPr += '<w:rStyle w:val="Hyperlink"/>';
            if (state.b) rPr += '<w:b/>';
            if (state.i) rPr += '<w:i/>';
            if (state.u) rPr += '<w:u w:val="single"/>';
            if (state.s) rPr += '<w:strike/>';
            return '<w:r>' + (rPr ? '<w:rPr>' + rPr + '</w:rPr>' : '') +
                '<w:t xml:space="preserve">' + escapeXML(text) +
                '</w:t></w:r>';
        }
        function docxImagePlaceholderRun(alt: string, state: DocxRunState, inLink: boolean) {
            return docxTextRun(alt ? '[Image: ' + alt + ']' : '[Image]',
                               state, inLink);
        }
        // <img> -> DrawingML inline picture run, or an alt-text
        // placeholder run when the image is not an embeddable
        // png/jpeg/gif data URI within the caps.
        function docxExportImage(tag: string, ctx: DocxExportCtx,
                                 state: DocxRunState, inLink: boolean) {
            var alt = (docxAttr(tag, 'alt') || docxAttr(tag, 'title') ||
                       '').slice(0, 1024);
            ctx.imageCount++;
            var src = docxAttr(tag, 'src') || '';
            var m = src.match(
                /^data:image\/(png|jpe?g|gif);base64,([\s\S]+)$/i);
            if (!m || ctx.imageCount > DOCX_MAX_IMAGES)
                return docxImagePlaceholderRun(alt, state, inLink);
            var b64 = m[2].replace(/\s/g, '');
            // Reject on encoded size before decoding anything huge.
            if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64) ||
                    b64.length % 4 === 1 ||
                    b64.length > Math.ceil(DOCX_MAX_IMAGE_BYTES / 3) * 4 + 4)
                return docxImagePlaceholderRun(alt, state, inLink);
            var bytes: Uint8Array;
            try { bytes = base64ToBytes(b64); } catch {
                return docxImagePlaceholderRun(alt, state, inLink);
            }
            var ext = m[1].toLowerCase().replace('jpeg', 'jpg');
            var info = docxImageInfo(bytes, ext);
            if (!bytes.length || bytes.length > DOCX_MAX_IMAGE_BYTES ||
                    ctx.imageBytes + bytes.length >
                        DOCX_MAX_IMAGES_TOTAL_BYTES ||
                    !docxImageSizeOk(info))
                return docxImagePlaceholderRun(alt, state, inLink);
            ctx.imageBytes += bytes.length;
            var n = ++ctx.mediaCount;
            var name = 'media/image' + n + '.' + ext;
            var relId = 'rId' + (ctx.nextRel++);
            ctx.media.push({ name: 'word/' + name, data: bytes });
            ctx.rels.push({ id: relId, type: DOCX_REL_BASE + 'image',
                            target: name, external: false });
            ctx.imageExts[ext] = 1;
            var size = docxDisplaySize(info, docxAttr(tag, 'width'),
                                       docxAttr(tag, 'height'));
            var cx = size.width * DOCX_EMU_PER_PX;
            var cy = size.height * DOCX_EMU_PER_PX;
            var descr = alt ? ' descr="' + escapeXML(alt) + '"' : '';
            return '<w:r><w:drawing>' +
                '<wp:inline distT="0" distB="0" distL="0" distR="0">' +
                '<wp:extent cx="' + cx + '" cy="' + cy + '"/>' +
                '<wp:effectExtent l="0" t="0" r="0" b="0"/>' +
                '<wp:docPr id="' + n + '" name="Picture ' + n + '"' +
                    descr + '/>' +
                '<wp:cNvGraphicFramePr>' +
                '<a:graphicFrameLocks noChangeAspect="1"/>' +
                '</wp:cNvGraphicFramePr>' +
                '<a:graphic><a:graphicData uri="http://schemas.' +
                'openxmlformats.org/drawingml/2006/picture">' +
                '<pic:pic><pic:nvPicPr>' +
                '<pic:cNvPr id="0" name="image' + n + '.' + ext + '"' +
                    descr + '/>' +
                '<pic:cNvPicPr/></pic:nvPicPr>' +
                '<pic:blipFill><a:blip r:embed="' + relId + '"/>' +
                '<a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
                '<pic:spPr><a:xfrm><a:off x="0" y="0"/>' +
                '<a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm>' +
                '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' +
                '</pic:spPr></pic:pic></a:graphicData></a:graphic>' +
                '</wp:inline></w:drawing></w:r>';
        }
        function docxLinkRelId(ctx: DocxExportCtx, url: string): string | null {
            if (ctx.linkIds[url]) return ctx.linkIds[url];
            if (ctx.linkCount >= DOCX_MAX_LINKS) return null;
            ctx.linkCount++;
            var relId = 'rId' + (ctx.nextRel++);
            ctx.linkIds[url] = relId;
            ctx.rels.push({ id: relId,
                            type: DOCX_REL_BASE + 'hyperlink',
                            target: url, external: true });
            return relId;
        }
        function docxRuns(inner: unknown, ctx?: DocxExportCtx) {
            ctx = ctx || docxNewExportCtx();
            var out = '', state: DocxRunState = { b: 0, i: 0, u: 0, s: 0 };
            var linkStack: ({ id: string; title: string } | null)[] = [],
                emittedKey: string | null = null;
            function setLink(desired: { id: string; title: string } | null) {
                var key = desired
                    ? desired.id + ' ' + desired.title : null;
                if (key === emittedKey) return;
                if (emittedKey !== null) out += '</w:hyperlink>';
                if (desired) {
                    out += '<w:hyperlink r:id="' + desired.id + '"' +
                        (desired.title
                            ? ' w:tooltip="' + escapeXML(desired.title) + '"'
                            : '') + '>';
                }
                emittedKey = key;
            }
            var tokens = String(inner)
                .split(/(<(?:[^>"']|"[^"]*"|'[^']*')+>)/g);
            tokens.forEach(function (tok) {
                if (!tok) return;
                if (tok.charAt(0) === '<') {
                    var m = tok.match(/^<\s*(\/?)\s*([a-zA-Z0-9]+)/);
                    if (!m) return;
                    var tag = m[2].toLowerCase(), close = m[1] === '/';
                    var keyMap: Record<string, string> =
                        { b: 'b', strong: 'b', i: 'i', em: 'i',
                          u: 'u', s: 's', strike: 's', del: 's' };
                    var key = keyMap[tag];
                    if (key) {
                        state[key] = Math.max(0,
                            state[key] + (close ? -1 : 1));
                    } else if (tag === 'br' && !close) {
                        out += '<w:r><w:br/></w:r>';
                    } else if (tag === 'img' && !close) {
                        out += docxExportImage(tok, ctx, state,
                                               emittedKey !== null);
                    } else if (tag === 'a' && !close) {
                        var url = docxSafeLinkUrl(docxAttr(tok, 'href'));
                        var relId = url ? docxLinkRelId(ctx, url) : null;
                        linkStack.push(relId ? {
                            id: relId,
                            title: (docxAttr(tok, 'title') || '')
                                .slice(0, 512)
                        } : null);
                        setLink(linkStack[linkStack.length - 1]);
                    } else if (tag === 'a' && close) {
                        if (linkStack.length) linkStack.pop();
                        setLink(linkStack.length
                            ? linkStack[linkStack.length - 1] : null);
                    }
                    return;
                }
                var text = docxDecodeEntities(tok);
                if (text) out += docxTextRun(text, state,
                                             emittedKey !== null);
            });
            setLink(null);
            return out.replace(/<w:hyperlink[^>]*><\/w:hyperlink>/g, '');
        }
        function docxParagraph(inner: string, style: string | null,
                               bullet: string | boolean, ctx: DocxExportCtx,
                               align?: string | null) {
            var pPr = '';
            if (style) pPr += '<w:pStyle w:val="' + style + '"/>';
            if (align) pPr += '<w:jc w:val="' +
                (align === 'justify' ? 'both' : align) + '"/>';
            if (bullet) pPr += '<w:numPr><w:ilvl w:val="0"/>' +
                '<w:numId w:val="' + (bullet === 'ol' ? '2' : '1') +
                '"/></w:numPr>';
            return '<w:p>' + (pPr ? '<w:pPr>' + pPr + '</w:pPr>' : '') +
                docxRuns(inner, ctx) + '</w:p>';
        }
        function htmlToDocx(html: unknown) {
            var ctx = docxNewExportCtx();
            var blocks: { tag: string; inner: string;
                          align?: string | null; listType?: string }[] = [],
                re = /<(h[1-6]|p|li|blockquote|pre|tr)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi,
                m: RegExpExecArray | null;
            var srcHtml = String(html || '');
            while ((m = re.exec(srcHtml)) !== null) {
                var alignM = (m[2] || '').match(
                    /text-align\s*:\s*(left|center|right|justify)/i);
                var block: { tag: string; inner: string; align?: string | null; listType?: string } = { tag: m[1].toLowerCase(), inner: m[3],
                              align: alignM ? alignM[1].toLowerCase() : null };
                if (block.tag === 'li') {
                    /* Nearest enclosing list tag before this item
                       decides bullet vs numbered export. */
                    var before = srcHtml.slice(0, m.index);
                    var listTags = [...before.matchAll(
                        /<(\/?)(ol|ul)\b[^>]*>/gi)];
                    var last = listTags[listTags.length - 1];
                    block.listType = last && !last[1] &&
                        last[2].toLowerCase() === 'ol' ? 'ol' : 'ul';
                }
                blocks.push(block);
            }
            if (!blocks.length && String(html || '').trim())
                blocks.push({ tag: 'p', inner: String(html) });
            var body = '';
            for (var i = 0; i < blocks.length; i++) {
                var b = blocks[i];
                if (b.tag === 'tr') {
                    var rows = '';
                    while (i < blocks.length && blocks[i].tag === 'tr') {
                        var cells = '', cm: RegExpExecArray | null,
                            cre = /<(t[dh])\b[^>]*>([\s\S]*?)<\/\1\s*>/gi;
                        while ((cm = cre.exec(blocks[i].inner)) !== null)
                            cells += '<w:tc>' +
                                docxParagraph(cm[2], null, false, ctx) +
                                '</w:tc>';
                        rows += '<w:tr>' + (cells || '<w:tc>' +
                            docxParagraph(blocks[i].inner, null, false, ctx) +
                            '</w:tc>') + '</w:tr>';
                        i++;
                    }
                    i--;
                    body += '<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/>' +
                        '</w:tblPr>' + rows + '</w:tbl>';
                } else if (/^h[1-6]$/.test(b.tag)) {
                    body += docxParagraph(b.inner,
                        'Heading' + b.tag.charAt(1), false, ctx, b.align);
                } else if (b.tag === 'li') {
                    body += docxParagraph(b.inner, null,
                        b.listType || true, ctx, b.align);
                } else if (b.tag === 'blockquote') {
                    body += docxParagraph(b.inner, 'Quote', false, ctx, b.align);
                } else {
                    body += docxParagraph(b.inner, null, false, ctx, b.align);
                }
            }
            var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
                '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
                '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
                [1,2,3,4,5,6].map(function (n) {
                    return '<w:style w:type="paragraph" w:styleId="Heading' + n +
                        '"><w:name w:val="heading ' + n + '"/><w:basedOn w:val="Normal"/>' +
                        '<w:pPr><w:outlineLvl w:val="' + (n - 1) + '"/></w:pPr>' +
                        '<w:rPr><w:b/><w:sz w:val="' + (36 - n * 2) + '"/></w:rPr></w:style>';
                }).join('') +
                '<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/>' +
                '<w:basedOn w:val="Normal"/><w:rPr><w:i/></w:rPr></w:style>' +
                '<w:style w:type="character" w:styleId="Hyperlink">' +
                '<w:name w:val="Hyperlink"/><w:basedOn w:val="Normal"/>' +
                '<w:rPr><w:color w:val="0563C1"/>' +
                '<w:u w:val="single"/></w:rPr></w:style>' +
                '<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/>' +
                '<w:tblPr><w:tblBorders>' +
                ['top','left','bottom','right','insideH','insideV'].map(function (e) {
                    return '<w:' + e + ' w:val="single" w:sz="4" w:space="0" w:color="auto"/>';
                }).join('') + '</w:tblBorders></w:tblPr></w:style></w:styles>';
            var numbering = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
                '<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
                '<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0">' +
                '<w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/>' +
                '<w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>' +
                '<w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0">' +
                '<w:start w:val="1"/><w:numFmt w:val="decimal"/>' +
                '<w:lvlText w:val="%1."/>' +
                '<w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>' +
                '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>' +
                '<w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num></w:numbering>';
            var documentXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
                '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"' +
                ' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"' +
                ' xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"' +
                ' xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"' +
                ' xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
                '<w:body>' + body + '<w:sectPr/></w:body></w:document>';
            var imageTypes: Record<string, string> =
                { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif' };
            var contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
                '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
                '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
                '<Default Extension="xml" ContentType="application/xml"/>' +
                Object.keys(ctx.imageExts).map(function (ext) {
                    return '<Default Extension="' + ext +
                        '" ContentType="' + imageTypes[ext] + '"/>';
                }).join('') +
                '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
                '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
                '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>' +
                '</Types>';
            var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
                '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
                '<Relationship Id="rId1" Type="' + DOCX_REL_BASE +
                'officeDocument" Target="word/document.xml"/>' +
                '</Relationships>';
            var docRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
                '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
                '<Relationship Id="rId1" Type="' + DOCX_REL_BASE +
                'styles" Target="styles.xml"/>' +
                '<Relationship Id="rId2" Type="' + DOCX_REL_BASE +
                'numbering" Target="numbering.xml"/>' +
                ctx.rels.map(function (rel) {
                    return '<Relationship Id="' + rel.id + '" Type="' +
                        rel.type + '" Target="' + escapeXML(rel.target) + '"' +
                        (rel.external ? ' TargetMode="External"' : '') +
                        '/>';
                }).join('') +
                '</Relationships>';
            return zipStore(([
                { name: '[Content_Types].xml', data: contentTypes },
                { name: '_rels/.rels', data: rels },
                { name: 'word/document.xml', data: documentXml },
                { name: 'word/styles.xml', data: styles },
                { name: 'word/numbering.xml', data: numbering },
                { name: 'word/_rels/document.xml.rels', data: docRels }
            ] as ZipEntryInput[]).concat(ctx.media));
        }
        function docxNewImportCtx(zip: ZipContents): DocxImportCtx {
            var rels: DocxImportCtx['rels'] = Object.create(null);
            var relsEntry = zip.files['word/_rels/document.xml.rels'];
            if (relsEntry) {
                var relsXml = decodeUTF8(relsEntry);
                /* Balance guard skipped: the rel scanner below is
                   linear and count-capped, so unclosed tags cannot
                   make it quadratic. */
                docxCheckXmlSafe(relsXml, 'word/_rels/document.xml.rels', true);
                /* Linear quote-aware tag scan. A regex for this
                   backtracks catastrophically when corrupted
                   quotes leave the last attribute unterminated. */
                var relCount = 0, relPos = 0;
                while (relCount < 10000) {
                    var relStart = relsXml.indexOf('<Relationship', relPos);
                    if (relStart < 0) break;
                    var afterName = relsXml[relStart + 13];
                    if (afterName && !/[\s\/>]/.test(afterName)) {
                        relPos = relStart + 13;
                        continue;
                    }
                    var quote: string | null = null, relEnd = relStart + 13;
                    while (relEnd < relsXml.length) {
                        var ch = relsXml[relEnd];
                        if (quote) { if (ch === quote) quote = null; }
                        else if (ch === '"' || ch === "'") quote = ch;
                        else if (ch === '>') break;
                        relEnd++;
                    }
                    if (relEnd >= relsXml.length) break;
                    var tag = relsXml.slice(relStart, relEnd + 1);
                    relPos = relEnd + 1;
                    relCount++;
                    /* No legitimate relationship tag is anywhere
                       near this long (URLs are capped at 4096);
                       skip absurd tags instead of scanning them. */
                    if (tag.length > 8192) continue;
                    var id = docxAttr(tag, 'Id');
                    if (id) rels[id] = {
                        type: docxAttr(tag, 'Type') || '',
                        target: docxAttr(tag, 'Target') || '',
                        external: /^external$/i.test(
                            docxAttr(tag, 'TargetMode') || '')
                    };
                }
            }
            /* Numbering definitions, so ordered/nested lists can
               be told apart from the bullet lists the model holds
               and reported instead of silently flattened. */
            var numFmts: Record<string, string> = {};
            var numberingEntry = zip.files['word/numbering.xml'];
            if (numberingEntry) {
                var numberingXml = decodeUTF8(numberingEntry);
                if (docxUnclosedTag(numberingXml)) numberingXml = '';
                var abstractFmt: Record<string, string> = {},
                    am: RegExpExecArray | null;
                var are = /<w:abstractNum\b[^>]*w:abstractNumId="(\d+)"[^>]*>([\s\S]*?)<\/w:abstractNum>/g;
                while ((am = are.exec(numberingXml)) !== null) {
                    var fmtM = am[2].match(
                        /<w:numFmt[^>]*w:val="([^"]+)"/);
                    abstractFmt[am[1]] = fmtM ? fmtM[1] : '';
                }
                var nre = /<w:num\b[^>]*w:numId="(\d+)"[^>]*>([\s\S]*?)<\/w:num>/g,
                    nm: RegExpExecArray | null;
                while ((nm = nre.exec(numberingXml)) !== null) {
                    var absM = nm[2].match(
                        /<w:abstractNumId[^>]*w:val="(\d+)"/);
                    if (absM) numFmts[nm[1]] = abstractFmt[absM[1]] || '';
                }
            }
            return { zip: zip, rels: rels, imageCount: 0, imageBytes: 0,
                     linkCount: 0, numFmts: numFmts,
                     skipped: { images: 0, svg: 0, externalImages: 0,
                                links: 0, styles: 0, numbering: 0,
                                tableCells: 0, textBoxes: 0 } };
        }
        function docxImportPlaceholder(alt: string) {
            return escapeHTML(alt ? '[Image: ' + alt + ']' : '[Image]');
        }
        // <w:drawing> -> <img> data URI, or an alt-text placeholder.
        // Only embedded png/jpeg/gif media parts are imported;
        // external (r:link / TargetMode="External") images are
        // rejected outright and never fetched, and SVG is skipped
        // (a raster fallback blip, when present, is used instead).
        function docxImportImage(drawing: string, ctx: DocxImportCtx) {
            if (/txbxContent/.test(drawing)) {
                /* Text box: the model has no floating boxes, so
                   its text is kept inline and the loss of the box
                   is reported. */
                ctx.skipped.textBoxes++;
                var boxText = '';
                var tre = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g,
                    tm: RegExpExecArray | null;
                while ((tm = tre.exec(drawing)) !== null)
                    boxText += (boxText ? ' ' : '') +
                        docxDecodeEntities(tm[1]);
                return escapeHTML(boxText);
            }
            var docPr = drawing.match(/<wp:docPr\b[^>]*>/);
            var cNvPr = drawing.match(/<pic:cNvPr\b[^>]*>/);
            var alt = '';
            [docPr && docPr[0], cNvPr && cNvPr[0]].forEach(function (tag) {
                if (!alt && tag)
                    alt = docxAttr(tag, 'descr') ||
                          docxAttr(tag, 'title') || '';
            });
            alt = alt.slice(0, 1024);
            ctx.imageCount++;
            if (ctx.imageCount > DOCX_MAX_IMAGES) {
                ctx.skipped.images++;
                return docxImportPlaceholder(alt);
            }
            var blip = drawing.match(/<a:blip\b[^>]*>/);
            if (!blip) {
                if (/svgBlip/.test(drawing)) ctx.skipped.svg++;
                else ctx.skipped.images++;
                return docxImportPlaceholder(alt);
            }
            var embed = docxAttr(blip[0], 'r:embed');
            if (!embed) {
                if (docxAttr(blip[0], 'r:link'))
                    ctx.skipped.externalImages++;
                else if (/svgBlip/.test(drawing)) ctx.skipped.svg++;
                else ctx.skipped.images++;
                return docxImportPlaceholder(alt);
            }
            var rel = ctx.rels[embed];
            if (!rel || !/\/image$/.test(rel.type)) {
                ctx.skipped.images++;
                return docxImportPlaceholder(alt);
            }
            if (rel.external || /^[a-z][a-z0-9+.-]*:/i.test(rel.target) ||
                    rel.target.slice(0, 2) === '//') {
                ctx.skipped.externalImages++;
                return docxImportPlaceholder(alt);
            }
            var target = rel.target;
            try { target = decodeURIComponent(target); } catch { }
            var parts = (target.charAt(0) === '/'
                ? target.slice(1) : 'word/' + target).split('/');
            var resolved: string[] | null = [];
            for (var i = 0; i < parts.length; i++) {
                if (parts[i] === '' || parts[i] === '.') continue;
                if (parts[i] === '..') {
                    if (!resolved.length) { resolved = null; break; }
                    resolved.pop();
                } else resolved.push(parts[i]);
            }
            var path = resolved ? resolved.join('/') : '';
            if (path.slice(0, 5) !== 'word/') {
                ctx.skipped.images++;
                return docxImportPlaceholder(alt);
            }
            var ext = (path.split('.').pop() || '').toLowerCase()
                .replace('jpeg', 'jpg');
            if (ext === 'svg') {
                ctx.skipped.svg++;
                return docxImportPlaceholder(alt);
            }
            var mimeMap: Record<string, string> =
                { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif' };
            var mime = mimeMap[ext];
            var data = ctx.zip.files[path];
            if (!mime || !data || !data.length ||
                    data.length > DOCX_MAX_IMAGE_BYTES ||
                    ctx.imageBytes + data.length >
                        DOCX_MAX_IMAGES_TOTAL_BYTES) {
                ctx.skipped.images++;
                return docxImportPlaceholder(alt);
            }
            var info = docxImageInfo(data, ext);
            if (!docxImageSizeOk(info)) {
                ctx.skipped.images++;
                return docxImportPlaceholder(alt);
            }
            ctx.imageBytes += data.length;
            var extent = drawing.match(/<wp:extent\b[^>]*>/);
            var cx = extent ? parseInt(docxAttr(extent[0], 'cx') || '', 10) : 0;
            var cy = extent ? parseInt(docxAttr(extent[0], 'cy') || '', 10) : 0;
            var size: DocxImageSize;
            if (cx > 0 && cy > 0) {
                size = { width: docxClampDisplay(cx / DOCX_EMU_PER_PX),
                         height: docxClampDisplay(cy / DOCX_EMU_PER_PX) };
            } else if (cx > 0) {
                size = docxDisplaySize(info,
                    String(Math.round(cx / DOCX_EMU_PER_PX)), null);
            } else if (cy > 0) {
                size = docxDisplaySize(info, null,
                    String(Math.round(cy / DOCX_EMU_PER_PX)));
            } else {
                size = docxDisplaySize(info, null, null);
            }
            return '<img src="data:' + mime + ';base64,' +
                bytesToBase64(data) + '" alt="' + escapeHTML(alt) +
                '" width="' + size.width + '" height="' + size.height +
                '">';
        }
        var docxFmtCache: Record<string, RegExp> = Object.create(null);
        function docxRunToHtml(run: string, ctx: DocxImportCtx) {
            function fmtOn(name: string) {
                var re = docxFmtCache[name] || (docxFmtCache[name] = new RegExp(
                    '<w:' + name + '(?:\\s[^>]*)?/?>'));
                var m = run.match(re);
                if (!m) return false;
                var val = docxAttr(m[0], 'w:val');
                return !/^(0|false|none|off)$/i.test(val || '');
            }
            var bold = fmtOn('b'), italic = fmtOn('i'),
                underline = fmtOn('u'), strike = fmtOn('strike');
            var vertM = run.match(
                /<w:vertAlign[^>]*w:val="([^"]+)"/);
            var sub = vertM && vertM[1] === 'subscript';
            var sup = vertM && vertM[1] === 'superscript';
            if (/<w:(sz|color|rFonts|highlight|shd)\b/.test(run))
                ctx.skipped.styles++;
            var hasDrawing = /<w:drawing>/.test(run);
            var html = '';
            var re = /<w:br\b[^>]*\/>|<w:cr\b[^>]*\/>|<w:tab\b[^>]*\/>|<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:drawing>([\s\S]*?)<\/w:drawing>|<w:pict>([\s\S]*?)<\/w:pict>/g,
                m: RegExpExecArray | null;
            while ((m = re.exec(run)) !== null) {
                if (m[1] !== undefined) {
                    var text = escapeHTML(docxDecodeEntities(m[1]));
                    if (sub) text = '<sub>' + text + '</sub>';
                    if (sup) text = '<sup>' + text + '</sup>';
                    if (strike) text = '<s>' + text + '</s>';
                    if (underline) text = '<u>' + text + '</u>';
                    if (italic) text = '<em>' + text + '</em>';
                    if (bold) text = '<strong>' + text + '</strong>';
                    html += text;
                } else if (m[2] !== undefined) {
                    html += docxImportImage(m[2], ctx);
                } else if (m[3] !== undefined) {
                    // Legacy VML picture; skip when a DrawingML
                    // fallback choice already supplied the image.
                    if (!hasDrawing) {
                        var shape = m[3].match(/<v:shape\b[^>]*>/);
                        var alt = shape
                            ? (docxAttr(shape[0], 'alt') || '') : '';
                        ctx.skipped.images++;
                        html += docxImportPlaceholder(alt.slice(0, 1024));
                    }
                } else if (/^<w:tab/.test(m[0])) {
                    html += ' ';
                } else {
                    html += '<br>';
                }
            }
            return html;
        }
        function docxRunsToHtml(fragment: string, ctx: DocxImportCtx) {
            var html = '', m: RegExpExecArray | null;
            var re = /<w:r\b[^>]*>([\s\S]*?)<\/w:r>|<w:r\b[^>]*\/>/g;
            while ((m = re.exec(fragment)) !== null)
                if (m[1] !== undefined) html += docxRunToHtml(m[1], ctx);
            return html;
        }
        function docxParaToHtml(inner: string, ctx?: DocxImportCtx) {
            ctx = ctx || docxNewImportCtx({ order: [], files: {} });
            var styleM = inner.match(/<w:pStyle[^>]*w:val="([^"]+)"/);
            var style = styleM ? styleM[1] : '';
            var listStyleM = style.match(
                /^List\s*(Bullet|Number)\s*(\d)?$/i);
            if (style && !listStyleM &&
                    !/^(Heading[1-6]|heading\s*[1-6]|Quote|IntenseQuote|Normal|ListParagraph|Title|Subtitle)$/i.test(style))
                ctx.skipped.styles++;
            var bullet = /<w:numPr>/.test(inner) || !!listStyleM;
            var ordered = !!(listStyleM &&
                /^number$/i.test(listStyleM[1]));
            if (bullet) {
                var ilvlM = inner.match(/<w:ilvl[^>]*w:val="(\d+)"/);
                var numIdM = inner.match(/<w:numId[^>]*w:val="(\d+)"/);
                var fmt = numIdM ? ctx.numFmts[numIdM[1]] : '';
                if (fmt && fmt !== 'bullet' && fmt !== 'none')
                    ordered = true;
                var level = ilvlM ? parseInt(ilvlM[1], 10)
                    : (listStyleM && listStyleM[2]
                        ? parseInt(listStyleM[2], 10) - 1 : 0);
                if (level > 0) ctx.skipped.numbering++;
            }
            var html = '', m: RegExpExecArray | null;
            var re = /<w:hyperlink\b([^>]*)>([\s\S]*?)<\/w:hyperlink>|<w:hyperlink\b[^>]*\/>|<w:r\b[^>]*>([\s\S]*?)<\/w:r>|<w:r\b[^>]*\/>/g;
            while ((m = re.exec(inner)) !== null) {
                if (m[2] !== undefined) {
                    var innerHtml = docxRunsToHtml(m[2], ctx);
                    var relId = docxAttr('<w:hyperlink' + m[1] + '>',
                                         'r:id');
                    var rel = relId ? ctx.rels[relId] : null;
                    var url = rel && /\/hyperlink$/.test(rel.type)
                        ? docxSafeLinkUrl(rel.target) : null;
                    ctx.linkCount++;
                    if (url && innerHtml &&
                            ctx.linkCount <= DOCX_MAX_LINKS) {
                        var tooltip = docxAttr(
                            '<w:hyperlink' + m[1] + '>', 'w:tooltip');
                        html += '<a href="' + escapeHTML(url) + '"' +
                            (tooltip
                                ? ' title="' +
                                  escapeHTML(tooltip.slice(0, 512)) + '"'
                                : '') +
                            '>' + innerHtml + '</a>';
                    } else {
                        if (relId ||
                                docxAttr('<w:hyperlink' + m[1] + '>',
                                         'w:anchor'))
                            ctx.skipped.links++;
                        html += innerHtml;
                    }
                } else if (m[3] !== undefined) {
                    html += docxRunToHtml(m[3], ctx);
                }
            }
            var jcM = inner.match(/<w:jc[^>]*w:val="([^"]+)"/);
            var alignMap: Record<string, string> =
                { center: 'center', right: 'right', both: 'justify',
                  distribute: 'justify' };
            var align = jcM ? alignMap[jcM[1]] : null;
            var styleAttr = align
                ? ' style="text-align: ' + align + '"' : '';
            var hm = style.match(/^Heading([1-6])$/i) ||
                     style.match(/^heading\s*([1-6])$/i);
            if (hm) return '<h' + hm[1] + styleAttr + '>' + html + '</h' + hm[1] + '>';
            if (/^(intense)?quote$/i.test(style)) return '<blockquote' + styleAttr + '>' + html + '</blockquote>';
            if (/^title$/i.test(style)) return '<h1' + styleAttr + '>' + html + '</h1>';
            if (/^subtitle$/i.test(style)) return '<h2' + styleAttr + '>' + html + '</h2>';
            if (bullet) return ordered
                ? '<ol><li' + styleAttr + '>' + html + '</li></ol>'
                : '<ul><li' + styleAttr + '>' + html + '</li></ul>';
            return '<p' + styleAttr + '>' + html + '</p>';
        }
        // Linear tag-balance guard: the regex element scanners below
        // are quadratic on thousands of unclosed tags (crafted
        // <w:p><w:p><w:p>... with no closes), so reject a part with
        // an implausible unclosed excess before scanning it. Valid
        // OOXML is balanced; 128 of slack absorbs minor malformation.
        function docxUnclosedTag(xml: string): string | null {
            var counts: Record<string, number> = Object.create(null);
            var i = 0, lt;
            while ((lt = xml.indexOf('<', i)) >= 0) {
                if (xml.startsWith('<!--', lt)) {
                    var e1 = xml.indexOf('-->', lt + 4);
                    i = e1 < 0 ? xml.length : e1 + 3;
                    continue;
                }
                if (xml.startsWith('<![CDATA[', lt)) {
                    var e2 = xml.indexOf(']]>', lt + 9);
                    i = e2 < 0 ? xml.length : e2 + 3;
                    continue;
                }
                var c1 = xml[lt + 1];
                if (c1 === '?' || c1 === '!') {
                    var e3 = xml.indexOf('>', lt + 2);
                    i = e3 < 0 ? xml.length : e3 + 1;
                    continue;
                }
                var closing = c1 === '/';
                var nameStart = lt + (closing ? 2 : 1);
                var c0 = xml[nameStart];
                if (!c0 || !/[A-Za-z_]/.test(c0)) { i = lt + 1; continue; }
                var j = nameStart;
                while (j < xml.length && /[\w:.-]/.test(xml[j])) j++;
                var name = xml.slice(nameStart, j);
                var local = name.slice(name.lastIndexOf(':') + 1);
                // scan to '>' respecting quoted attribute values
                var quote: string | null = null, k = j;
                while (k < xml.length) {
                    var ch = xml[k];
                    if (quote) { if (ch === quote) quote = null; }
                    else if (ch === '"' || ch === "'") quote = ch;
                    else if (ch === '>') break;
                    k++;
                }
                if (closing) counts[local] = (counts[local] || 0) - 1;
                else if (xml[k - 1] !== '/')
                    counts[local] = (counts[local] || 0) + 1;
                i = k + 1;
            }
            for (var key in counts)
                if (counts[key] > 128) return key;
            return null;
        }
        function docxCheckXmlSafe(xml: string, partName: string, skipBalance?: boolean) {
            // Entities are never expanded by this parser, but a
            // DOCTYPE with ENTITY/SYSTEM/PUBLIC is an XXE attempt
            // (or a file no Word would write): reject it outright.
            if (/<!DOCTYPE[^>]*(ENTITY|SYSTEM|PUBLIC)/i.test(xml))
                throw new Error('Not a .docx file (' + partName +
                    ' has a DOCTYPE/entity declaration)');
            var unclosed = skipBalance ? null : docxUnclosedTag(xml);
            if (unclosed)
                throw new Error('Corrupt .docx file (' + partName +
                    ' has too many unclosed <' + unclosed + '> elements)');
        }
        function docxToHtml(buffer: unknown) {
            return readZipEntries(buffer).then(function (zip) {
                var entry = zip.files['word/document.xml'];
                if (!entry) throw new Error('Not a .docx file (no word/document.xml)');
                var xml = decodeUTF8(entry);
                docxCheckXmlSafe(xml, 'word/document.xml');
                /* Shield text-box paragraphs from the block regex
                   below (their </w:p> would end the outer paragraph
                   early and swallow following text), and drop the
                   mc:Fallback duplicate of a text box. */
                xml = xml.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g,
                    function (block: string) {
                        return /txbxContent/.test(block) ? '' : block;
                    });
                xml = xml.replace(
                    /<w:txbxContent>([\s\S]*?)<\/w:txbxContent>/g,
                    function (_m: string, inner: string) {
                        return '<w:txbxContent>' + inner
                            .replace(/<w:p(?=[\s>])/g, '<w:txp')
                            .replace(/<\/w:p>/g, '<\/w:txp>') +
                            '</w:txbxContent>';
                    });
                var ctx = docxNewImportCtx(zip);
                var html = '';
                var re = /<w:tbl\b[^>]*>([\s\S]*?)<\/w:tbl>|<w:p\b[^>]*>([\s\S]*?)<\/w:p>|<w:p\b[^>]*\/>/g,
                    m: RegExpExecArray | null;
                while ((m = re.exec(xml)) !== null) {
                    if (m[1] !== undefined) {
                        var rows = '', trm: RegExpExecArray | null,
                            trre = /<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g;
                        while ((trm = trre.exec(m[1])) !== null) {
                            var cells = '', tcm: RegExpExecArray | null,
                                tcre = /<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g;
                            while ((tcm = tcre.exec(trm[1])) !== null) {
                                if (/<w:(gridSpan|vMerge|shd)\b/.test(tcm[1]))
                                    ctx.skipped.tableCells++;
                                var cellParas = [...tcm[1].matchAll(
                                    /<w:p\b[^>]*>([\s\S]*?)<\/w:p>|<w:p\b[^>]*\/>/g)]
                                    .map(function (pm) {
                                        return pm[1] === undefined ? ''
                                            : docxParaToHtml(pm[1], ctx)
                                                .replace(/^<(p|h[1-6]|blockquote)(\s[^>]*)?>|<\/(p|h[1-6]|blockquote)>$/g, '');
                                    })
                                    .filter(function (x) { return x !== ''; });
                                cells += '<td>' +
                                    cellParas.join('<br>') + '</td>';
                            }
                            rows += '<tr>' + cells + '</tr>';
                        }
                        html += '<table>' + rows + '</table>';
                    } else if (m[2] !== undefined) {
                        html += docxParaToHtml(m[2], ctx);
                    } else {
                        html += '<p></p>';
                    }
                }
                html = html.replace(/<\/ul><ul>/g, '')
                           .replace(/<\/ol><ol>/g, '');
                var notes: string[] = [], sk = ctx.skipped;
                function note(count: number, singular: string, plural: string) {
                    if (count) notes.push('skipped ' + count + ' ' +
                        (count === 1 ? singular : plural));
                }
                note(sk.svg, 'SVG image (SVG import not supported)',
                     'SVG images (SVG import not supported)');
                note(sk.externalImages,
                     'externally linked image (not fetched)',
                     'externally linked images (not fetched)');
                note(sk.images,
                     'image (unsupported, missing, or too large)',
                     'images (unsupported, missing, or too large)');
                if (sk.links) notes.push('dropped ' + sk.links +
                    ' unsafe, unsupported, or internal link target' +
                    (sk.links === 1 ? '' : 's') + ' (text kept)');
                /* Features the html model cannot hold: counted and
                   reported, never silently swallowed. */
                if (sk.styles) notes.push(sk.styles +
                    ' custom style/direct formatting run(s) flattened');
                if (sk.numbering) notes.push(sk.numbering +
                    ' nested list item(s) flattened to one level');
                if (sk.tableCells) notes.push(sk.tableCells +
                    ' merged/shaded table cell(s) flattened');
                var textBoxes = Math.max(sk.textBoxes,
                    (xml.match(/<w:txbxContent>/g) || []).length);
                if (textBoxes) notes.push(textBoxes +
                    ' text box(es) kept as inline text');
                var partCount = function (re: RegExp) {
                    return Object.keys(zip.files)
                        .filter(function (n) { return re.test(n); }).length;
                };
                var headers = partCount(/^word\/header\d*\.xml$/);
                var footers = partCount(/^word\/footer\d*\.xml$/);
                if (headers) notes.push('dropped ' + headers +
                    ' header part(s) (headers not imported)');
                if (footers) notes.push('dropped ' + footers +
                    ' footer part(s) (footers not imported)');
                var footnotes = partCount(
                    /^word\/(footnotes|endnotes)\.xml$/);
                if (footnotes || /<w:(footnote|endnote)Reference\b/.test(xml))
                    notes.push('dropped footnotes/endnotes (not imported)');
                if (partCount(/^word\/comments\.xml$/) ||
                        /<w:commentReference\b/.test(xml))
                    notes.push('dropped comments (not imported)');
                var tracked = (xml.match(/<w:(ins|del)\b/g) || []).length;
                if (tracked) notes.push(tracked +
                    ' tracked change(s) accepted as final text');
                var fields = (xml.match(/<w:(fldSimple|instrText)\b/g) ||
                    []).length;
                if (fields) notes.push(fields +
                    ' field(s) kept as their cached result');
                var sections = (xml.match(/<w:sectPr\b/g) || []).length;
                var colsM = xml.match(/<w:cols[^>]*w:num="(\d+)"/);
                if (colsM && colsM[1] !== '1')
                    notes.push(colsM[1] +
                        '-column section shown as one column');
                else if (sections > 1)
                    notes.push(sections +
                        ' sections shown as one section');
                return { html: typeof DOMParser !== 'undefined' ? sanitizeHTML(html) : html,
                         notes: notes,
                         pageSetup: null, bibliography: null };
            });
        }
        if (typeof window !== 'undefined') {
            window.RichTextEditor = {
                sanitizeHTML: sanitizeHTML, isSafeUrl: isSafeUrl,
                htmlToMarkdown: htmlToMarkdown, htmlToText: htmlToText,
                markdownToHTML: markdownToHTML, textToHTML: textToHTML,
                countStats: countStats, parseLoadedDocument: parseLoadedDocument,
                escapeHTML: escapeHTML, htmlToOdt: htmlToOdt,
                htmlToOdtCompressed: htmlToOdtCompressed, odtToHtml: odtToHtml,
                htmlToDocx: htmlToDocx, docxToHtml: docxToHtml,
                zipStore: zipStore, zipDeflate: zipDeflate,
                readZipEntries: readZipEntries, crc32: crc32,
                defaultPageSetup: defaultPageSetup,
                normalisePageSetup: normalisePageSetup,
                pageDimensionsMm: pageDimensionsMm,
                printCssForPageSetup: printCssForPageSetup,
                parseDocumentFile: parseDocumentFile,
                acceptTrackedChanges: acceptTrackedChanges,
                rejectTrackedChanges: rejectTrackedChanges,
                countTrackedChanges: countTrackedChanges,
                resolveNextTrackedChange: resolveNextTrackedChange,
                parseCommentReplies: parseCommentReplies,
                addCommentReply: addCommentReply,
                stripComments: stripComments,
                extractHeadings: extractHeadings,
                buildTocHTML: buildTocHTML, upsertTOC: upsertTOC,
                defaultBibliography: defaultBibliography,
                normaliseBibliography: normaliseBibliography,
                bibliographyListEntries: bibliographyListEntries,
                citedBibliographyIds: citedBibliographyIds,
                formatBibliographyEntry: formatBibliographyEntry,
                buildBibliographyHTML: buildBibliographyHTML,
                refreshBibliographyHTML: refreshBibliographyHTML,
                upsertBibliography: upsertBibliography,
                deriveBibliographyFromHTML: deriveBibliographyFromHTML,
                bibliographyToBibTeX: bibliographyToBibTeX,
                parseBibTeX: parseBibTeX,
                mergeBibliographyEntries: mergeBibliographyEntries
            };
        }

        /* ================= Editor state ================= */
        var editor = document.getElementById('editor') as LenaControl;
        var DRAFT_KEY = 'richtext-editor-draft-v1';
        var PREFS_KEY = 'richtext-editor-prefs-v1';
        var currentFileName = 'untitled.odt';
        var pageSetup = defaultPageSetup();
        var dirty = false;
        var clipboardData = '';
        var savedRange: Range | null = null;
        var statusTimer: ReturnType<typeof setTimeout> | null = null;
        var autosaveTimer: ReturnType<typeof setTimeout> | null = null;
        var autosaveWarned = false;
        var confirmAction: (() => void) | null = null;
        var lastFocusedBeforeModal: HTMLElement | null = null;

        function baseName(name: unknown) {
            return String(name || 'untitled').replace(/\.[^.]+$/, '') || 'untitled';
        }
        function isEditorEmpty() {
            return !editor.querySelector('img, table, hr') && !(editor.textContent || '').trim();
        }
        function refreshEmptyClass() {
            editor.classList.toggle('is-empty', isEditorEmpty());
        }
        function editorPlainText() {
            // innerText respects block layout; fall back for environments without it.
            if (typeof editor.innerText === 'string') return editor.innerText;
            var doc = new DOMParser().parseFromString(editor.innerHTML, 'text/html');
            return nodeToText(doc.body);
        }
        function updateCounts() {
            var stats = countStats(editorPlainText());
            (document.getElementById('countText') as LenaControl).textContent =
                stats.words + (stats.words === 1 ? ' word' : ' words') + ' · ' +
                stats.chars + (stats.chars === 1 ? ' character' : ' characters') + ' · ' +
                stats.readingLabel;
        }
        function updateDocMeta() {
            (document.getElementById('docMeta') as LenaControl).textContent =
                currentFileName + (dirty ? ' ● Unsaved' : ' ✓ Saved');
            document.title = baseName(currentFileName) + ' — LenaWord';
        }
        function setStatus(message: string) {
            var el = (document.getElementById('statusText') as LenaControl);
            el.textContent = message;
            if (statusTimer) clearTimeout(statusTimer);
            statusTimer = setTimeout(function () {
                el.textContent = dirty ? 'Unsaved changes (draft autosaved locally)' : 'Ready';
                statusTimer = null;
            }, 3000);
        }
        function scheduleAutosave() {
            if (autosaveTimer) clearTimeout(autosaveTimer);
            autosaveTimer = setTimeout(saveDraft, 500);
        }
        function saveDraft() {
            autosaveTimer = null;
            try {
                localStorage.setItem(DRAFT_KEY, JSON.stringify({
                    content: editor.innerHTML,
                    pageSetup: pageSetup,
                    bibliography: bibliography,
                    filename: currentFileName,
                    dirty: dirty,
                    savedAt: new Date().toISOString()
                }));
            } catch {
                if (!autosaveWarned) {
                    autosaveWarned = true;
                    setStatus('Autosave failed (storage full?) — save the document to a file');
                }
            }
        }
        function markDirty() {
            dirty = true;
            refreshEmptyClass();
            updateDocMeta();
            updateCounts();
            scheduleAutosave();
            if ((document.getElementById('findBar') as LenaControl).classList.contains('active')) runFind(false);
        }
        function markClean() {
            dirty = false;
            refreshEmptyClass();
            updateDocMeta();
            updateCounts();
            scheduleAutosave();
        }
        window.addEventListener('beforeunload', function (e) {
            if (dirty) { e.preventDefault(); e.returnValue = ''; }
        });

        /* ================= Selection handling ================= */
        function selectionInEditor() {
            var sel = window.getSelection();
            return !!sel && sel.rangeCount > 0 && editor.contains(sel.anchorNode);
        }
        function saveSelection() {
            var sel = window.getSelection();
            if (sel && sel.rangeCount > 0 && editor.contains(sel.anchorNode)) {
                // Android: opening a toolbar dropdown collapses the editor
                // selection; do not overwrite a real selection with that.
                if (sel.isCollapsed && savedRange && !savedRange.collapsed &&
                    document.activeElement !== editor) return;
                savedRange = sel.getRangeAt(0).cloneRange();
            }
        }
        function restoreSelection() {
            editor.focus();
            if (savedRange) {
                var sel = window.getSelection();
                if (sel) {
                    sel.removeAllRanges();
                    try { sel.addRange(savedRange); } catch { /* stale range */ }
                }
            }
        }
        document.addEventListener('selectionchange', function () {
            saveSelection();
            syncToolbar();
        });
        // Keep the editor selection when toolbar buttons are clicked.
        (document.querySelector('.toolbar') as LenaControl).addEventListener('mousedown', function (e) {
            if ((e.target as LenaControl).closest('button')) e.preventDefault();
        });
        // Capture selection before touch focus moves to a toolbar control.
        (document.querySelector('.toolbar') as LenaControl).addEventListener('pointerdown', function () {
            saveSelection();
        }, true);

        var TOGGLE_COMMANDS = ['bold', 'italic', 'underline', 'strikeThrough',
            'subscript', 'superscript', 'justifyLeft', 'justifyCenter',
            'justifyRight', 'justifyFull', 'insertOrderedList', 'insertUnorderedList'];
        function syncToolbar() {
            if (!selectionInEditor()) return;
            TOGGLE_COMMANDS.forEach(function (cmd) {
                var btn = document.querySelector('button[data-cmd="' + cmd + '"]');
                if (!btn) return;
                var active = false;
                try { active = document.queryCommandState(cmd); } catch { /* unsupported */ }
                btn.classList.toggle('active', !!active);
                btn.setAttribute('aria-pressed', active ? 'true' : 'false');
            });
            try {
                if (['fontSelect','sizeSelect','styleSelect'].indexOf(document.activeElement ? document.activeElement.id : '') !== -1) return;
                var font = String(document.queryCommandValue('fontName') || '')
                    .replace(/['"]/g, '').split(',')[0].trim();
                var fontSelect: LenaControl = document.getElementById('fontSelect') as LenaControl;
                var match = Array.prototype.find.call(fontSelect.options, function (o: HTMLOptionElement) {
                    return o.value && o.value.split(',')[0].replace(/['"]/g,'').trim().toLowerCase() === font.toLowerCase();
                }) as HTMLOptionElement | undefined;
                fontSelect.value = match ? match.value : '';
                var size = String(document.queryCommandValue('fontSize') || '');
                var legacySizes: Record<string, string> = {'1':'10px','2':'13px','3':'16px','4':'18px','5':'24px','6':'32px','7':'48px'};
                if (legacySizes[size]) size = legacySizes[size];
                var sizeSelect: LenaControl = document.getElementById('sizeSelect') as LenaControl;
                sizeSelect.value = Array.prototype.some.call(sizeSelect.options, function (o: HTMLOptionElement) {
                    return o.value === size;
                }) ? size : '';
                var block = String(document.queryCommandValue('formatBlock') || '').toLowerCase();
                var styleSelect: LenaControl = document.getElementById('styleSelect') as LenaControl;
                if (['h1', 'h2', 'h3', 'blockquote', 'pre'].indexOf(block) !== -1) {
                    styleSelect.value = block;
                } else {
                    styleSelect.value = 'p';
                }
            } catch { /* queryCommandValue unsupported */ }
        }

        /* ================= Formatting ================= */
        function exec(command: string, value?: string | boolean | null) {
            var ok = false;
            try { ok = document.execCommand(command, false,
                        value == null ? null as unknown as string : String(value)); }
            catch { ok = false; }
            return ok;
        }
        function formatText(command: string, value?: string | boolean) {
            if ((command === 'fontName' || command === 'fontSize') && !value) return;
            restoreSelection();
            if (command === 'fontName' || command === 'fontSize') {
                try { exec('styleWithCSS', true); } catch {}
                if (command === 'fontSize') {
                    // execCommand fontSize only accepts legacy 1-7; passing
                    // px (e.g. '10px') clamps to 7/xxx-large in browsers.
                    var sizeMap: Record<string, string> =
                        {'10px':'1','13px':'2','16px':'3','18px':'4',
                         '24px':'5','32px':'6','48px':'7'};
                    value = sizeMap[String(value)] || String(value);
                }
                var _sel = window.getSelection();
                if (_sel && _sel.isCollapsed && _sel.anchorNode &&
                    _sel.anchorNode.nodeType === 3) {
                    var _t = _sel.anchorNode.textContent || '', _o = _sel.anchorOffset;
                    var _a = _o, _b = _o;
                    while (_a > 0 && /\S/.test(_t[_a - 1])) _a--;
                    while (_b < _t.length && /\S/.test(_t[_b])) _b++;
                    if (_b > _a) { var _r = document.createRange();
                        _r.setStart(_sel.anchorNode, _a); _r.setEnd(_sel.anchorNode, _b);
                        _sel.removeAllRanges(); _sel.addRange(_r); }
                }
            }
            if (command === 'hiliteColor' && !exec('hiliteColor', value)) {
                exec('backColor', value);
            } else {
                exec(command, value);
            }
            saveSelection();
            markDirty();
            syncToolbar();
        }
        function clearFormatting() {
            restoreSelection();
            var sel = window.getSelection();
            if (!sel || !sel.rangeCount || sel.isCollapsed) {
                setStatus('Select some text first, then Clear format'); return;
            }
            exec('removeFormat');
            // removeFormat leaves styleWithCSS spans (font/size/colour); unwrap them.
            sel = window.getSelection();
            if (sel && sel.rangeCount) {
                var range = sel.getRangeAt(0);
                var scope: Node = range.commonAncestorContainer;
                if (scope.nodeType === 3 && scope.parentNode) {
                    scope = scope.parentNode;
                }
                Array.prototype.slice.call((scope as Element).querySelectorAll('span,font')).forEach(function (el: Element) {
                    var parent = el.parentNode;
                    if (range.intersectsNode(el) && parent) {
                        while (el.firstChild) parent.insertBefore(el.firstChild, el);
                        parent.removeChild(el);
                    }
                });
            }
            saveSelection(); markDirty(); syncToolbar();
            setStatus('Formatting cleared');
        }
        function applyStyle(tag: string) {
            restoreSelection();
            // formatBlock wants e.g. 'h1' / '<h1>' depending on browser; plain works in modern ones.
            if (!exec('formatBlock', tag)) exec('formatBlock', '<' + tag + '>');
            saveSelection();
            markDirty();
            syncToolbar();
        }
        function currentBlockTag() {
            try { return String(document.queryCommandValue('formatBlock') || '').toLowerCase(); }
            catch { return ''; }
        }
        function toggleBlockquote() {
            applyStyle(currentBlockTag() === 'blockquote' ? 'p' : 'blockquote');
        }
        function insertHTMLAtCaret(html: unknown) {
            restoreSelection();
            if (!exec('insertHTML', sanitizeHTML(html))) {
                var sel = window.getSelection();
                if (sel && sel.rangeCount) {
                    var range = sel.getRangeAt(0);
                    range.deleteContents();
                    var frag = range.createContextualFragment(sanitizeHTML(html));
                    range.insertNode(frag);
                    range.collapse(false);
                    sel.removeAllRanges(); sel.addRange(range);
                } else {
                    editor.insertAdjacentHTML('beforeend', sanitizeHTML(html));
                }
            }
            saveSelection();
            markDirty();
            syncToolbar();
        }
        function insertTextAtCaret(text: string) {
            restoreSelection();
            if (!exec('insertText', text)) {
                insertHTMLAtCaret(escapeHTML(text).replace(/\n/g, '<br>'));
                return;
            }
            saveSelection();
            markDirty();
        }
        /* ---- Tracked changes / comments / TOC UI ---- */
        var tracking = false;
        var trackAuthor = '';
        function nowIso() { return new Date().toISOString().replace(/\.\d+Z$/, ''); }
        function ensureAuthor() {
            if (!trackAuthor)
                trackAuthor = prompt('Your name (shown on tracked changes/comments):', '') || 'Author';
            return trackAuthor;
        }
        function toggleTracking() {
            tracking = !tracking;
            if (tracking) ensureAuthor();
            var btn = (document.getElementById('trackToggle') as LenaControl);
            if (btn) btn.classList.toggle('active', tracking);
            setStatus(tracking ? 'Tracking changes as ' + trackAuthor
                               : 'Tracking off');
            editor.focus();
        }
        editor.addEventListener('beforeinput', function (e) {
            if (!tracking) return;
            var sel = window.getSelection();
            if (!sel || !sel.rangeCount || !editor.contains(sel.anchorNode)) return;
            var range = sel.getRangeAt(0);
            if (e.inputType === 'insertText' && e.data) {
                e.preventDefault();
                if (!range.collapsed) range.deleteContents();
                var ins = document.createElement('ins');
                ins.className = 'track-ins';
                ins.setAttribute('data-author', trackAuthor);
                ins.setAttribute('data-date', nowIso());
                ins.textContent = e.data;
                // Merge with a directly preceding insertion.
                var prev: Node | null = (range.startContainer.nodeType === 3 &&
                    range.startOffset === 0
                    ? range.startContainer.previousSibling
                    : null);
                if (prev && prev.nodeType === 1 &&
                    (prev as Element).tagName === 'INS') {
                    (prev as Element).textContent =
                        ((prev as Element).textContent || '') + e.data;
                    range.setStartAfter(prev);
                } else {
                    range.insertNode(ins);
                    range.setStartAfter(ins);
                }
                range.collapse(true);
                sel.removeAllRanges(); sel.addRange(range);
                saveSelection(); markDirty();
            } else if ((e.inputType === 'deleteContentBackward' ||
                        e.inputType === 'deleteContentForward') && range.collapsed) {
                var node = range.startContainer;
                if (node.nodeType !== 3) return;
                var nodeValue = node.nodeValue || '';
                var offset = range.startOffset;
                var idx = e.inputType === 'deleteContentBackward' ? offset - 1 : offset;
                if (idx < 0 || idx >= nodeValue.length) return;
                e.preventDefault();
                var parentIns = node.parentElement &&
                    node.parentElement.closest('ins.track-ins');
                if (parentIns) {
                    // Deleting own tracked insertion just removes it.
                    node.nodeValue = nodeValue.slice(0, idx) +
                        nodeValue.slice(idx + 1);
                    range.setStart(node, idx);
                } else {
                    var del = document.createElement('del');
                    del.className = 'track-del';
                    del.setAttribute('data-author', trackAuthor);
                    del.setAttribute('data-date', nowIso());
                    del.textContent = nodeValue[idx];
                    var after = (node as Text).splitText(idx + 1);
                    node.nodeValue = nodeValue.slice(0, idx);
                    if (after.parentNode) {
                        after.parentNode.insertBefore(del, after);
                    }
                    range.setStartBefore(del);
                }
                range.collapse(true);
                sel.removeAllRanges(); sel.addRange(range);
                saveSelection(); markDirty();
            }
        });
        function resolveNextTracked(accept: boolean) {
            var result = resolveNextTrackedChange(editor.innerHTML, accept);
            if (!result.changed) {
                setStatus('No tracked changes'); return;
            }
            editor.innerHTML = sanitizeHTML(result.html);
            markDirty();
            setStatus((accept ? 'Accepted' : 'Rejected') + ' ' +
                result.kind + ' "' + result.text.slice(0, 40) + '" — ' +
                result.remaining + ' remaining');
        }
        function acceptAllTracked() {
            editor.innerHTML = sanitizeHTML(acceptTrackedChanges(editor.innerHTML));
            markDirty(); setStatus('All tracked changes accepted');
        }
        function rejectAllTracked() {
            editor.innerHTML = sanitizeHTML(rejectTrackedChanges(editor.innerHTML));
            markDirty(); setStatus('All tracked changes rejected');
        }
        function addComment() {
            restoreSelection();
            var sel = window.getSelection();
            if (!sel || !sel.rangeCount || sel.isCollapsed ||
                !editor.contains(sel.anchorNode)) {
                setStatus('Select the text to comment on first');
                return;
            }
            var text = prompt('Comment:', '');
            if (!text) return;
            ensureAuthor();
            var range = sel.getRangeAt(0);
            var span = document.createElement('span');
            span.className = 'comment';
            span.setAttribute('data-author', trackAuthor);
            span.setAttribute('data-date', nowIso());
            span.setAttribute('data-comment', text);
            try { range.surroundContents(span); }
            catch {
                span.appendChild(range.extractContents());
                range.insertNode(span);
            }
            markDirty(); setStatus('Comment added');
        }
        function listComments() {
            var comments = editor.querySelectorAll('.comment');
            if (!comments.length) { setStatus('No comments'); return; }
            var lines = Array.prototype.map.call(comments, function (c: Element, i: number) {
                var line = (i + 1) + '. ' + (c.getAttribute('data-author') || '') +
                    ': ' + (c.getAttribute('data-comment') || '') +
                    (c.getAttribute('data-resolved') ? ' (resolved)' : '');
                parseCommentReplies(c.getAttribute('data-replies'))
                    .forEach(function (r) {
                        line += '\n   \u21b3 ' + r.author + ': ' + r.text;
                    });
                return line;
            }) as string[];
            alert(lines.join('\n'));
        }
        editor.addEventListener('click', function (e) {
            var c = (e.target as LenaControl).closest ? (e.target as LenaControl).closest('.comment') : null;
            if (!c) return;
            var thread = parseCommentReplies(c.getAttribute('data-replies'))
                .map(function (r) {
                    return '\n\u21b3 ' + r.author + ': ' + r.text;
                }).join('');
            var action = prompt(
                (c.getAttribute('data-author') || '') + ': ' +
                (c.getAttribute('data-comment') || '') + thread +
                '\n\nType a reply, "resolve" to resolve, "delete" to remove the comment, or Cancel:', '');
            if (action && action !== 'resolve' && action !== 'delete') {
                ensureAuthor();
                var replies = parseCommentReplies(c.getAttribute('data-replies'));
                replies.push({ author: trackAuthor, date: nowIso(),
                               text: action });
                c.setAttribute('data-replies', JSON.stringify(replies));
                markDirty(); setStatus('Reply added');
            } else if (action === 'resolve') {
                c.setAttribute('data-resolved', '1'); markDirty();
            } else if (action === 'delete') {
                var parent = c.parentNode;
                while (parent && c.firstChild) parent.insertBefore(c.firstChild, c);
                c.remove(); markDirty();
            }
        });
        function insertTOC() {
            if (!extractHeadings(editor.innerHTML).length) {
                setStatus('Add headings first — the contents list is built from them');
                return;
            }
            editor.innerHTML = sanitizeHTML(upsertTOC(sanitizeHTML(editor.innerHTML)));
            markDirty(); setStatus('Table of contents updated');
        }
        /* ---- Bibliography / citations UI ---- */
        var bibliography = defaultBibliography();
        var editingBibliographyId: string | null = null;
        var BIB_FORM_FIELDS: Record<string, string> =
            { bibAuthor:'author', bibEditor:'editor',
            bibTitle:'title', bibContainer:'container',
            bibPublisher:'publisher', bibPlace:'place', bibYear:'year',
            bibVolume:'volume', bibIssue:'issue', bibPages:'pages',
            bibEdition:'edition', bibUrl:'url', bibDoi:'doi',
            bibIsbn:'isbn', bibAccessed:'accessed', bibNote:'note',
            bibKey:'key', bibType:'type' };
        function bibliographyEntryLabel(entry: BibEntry) {
            return bibAuthorLabel(entry) + ' (' + (entry.year || 'n.d.') +
                ') — ' + (entry.title || entry.key) + ' [' + entry.key + ']';
        }
        function fillBibliographyForm(entry: BibEntry | null) {
            Object.keys(BIB_FORM_FIELDS).forEach(function (id) {
                (document.getElementById(id) as LenaControl).value =
                    entry ? (entry[BIB_FORM_FIELDS[id]] || '') : '';
            });
            if (!entry) (document.getElementById('bibType') as LenaControl).value = 'book';
        }
        function bibliographyFormEntry(): Record<string, string> {
            var entry: Record<string, string> =
                { id: editingBibliographyId || '' };
            Object.keys(BIB_FORM_FIELDS).forEach(function (id) {
                entry[BIB_FORM_FIELDS[id]] =
                    (document.getElementById(id) as LenaControl).value.trim();
            });
            return entry;
        }
        function bibliographyFormIsDirty() {
            var form = bibliographyFormEntry();
            var current = editingBibliographyId
                ? bibliographyEntryById(bibliography)[editingBibliographyId]
                : null;
            if (!current) {
                return !!(form.author || form.title || form.editor);
            }
            const currentEntry: Record<string, string> = current;
            return Object.keys(BIB_FORM_FIELDS).some(function (id) {
                var field = BIB_FORM_FIELDS[id];
                return (form[field] || '') !== (currentEntry[field] || '');
            });
        }
        function renderBibliographyModal() {
            (document.getElementById('bibliographyStyle') as LenaControl).value =
                bibliography.style;
            (document.getElementById('bibliographyScope') as LenaControl).value =
                bibliography.scope;
            var list: LenaControl = document.getElementById('bibliographyList') as LenaControl;
            list.innerHTML = '';
            bibliography.entries.slice().sort(bibCompareEntries)
                .forEach(function (entry) {
                    var option = document.createElement('option');
                    option.value = entry.id;
                    option.textContent = bibliographyEntryLabel(entry);
                    list.appendChild(option);
                });
            if (editingBibliographyId &&
                bibliographyEntryById(bibliography)[editingBibliographyId]) {
                list.value = editingBibliographyId;
            } else if (bibliography.entries.length) {
                editingBibliographyId =
                    bibliography.entries.slice().sort(bibCompareEntries)[0].id;
                list.value = editingBibliographyId;
            } else {
                editingBibliographyId = null;
            }
            fillBibliographyForm(editingBibliographyId
                ? bibliographyEntryById(bibliography)[editingBibliographyId]
                : null);
        }
        function openBibliography(mode: string) {
            saveSelection();
            renderBibliographyModal();
            openModal('bibliographyModal');
            setTimeout(function () {
                var target = mode === 'cite' && bibliography.entries.length
                    ? (document.getElementById('bibliographyList') as LenaControl)
                    : (document.getElementById('bibAuthor') as LenaControl);
                if (target) target.focus();
            }, 80);
        }
        function selectBibliographyEntry() {
            editingBibliographyId =
                (document.getElementById('bibliographyList') as LenaControl).value || null;
            fillBibliographyForm(editingBibliographyId
                ? bibliographyEntryById(bibliography)[editingBibliographyId]
                : null);
        }
        function newBibliographyEntry() {
            editingBibliographyId = null;
            (document.getElementById('bibliographyList') as LenaControl).value = '';
            fillBibliographyForm(null);
            (document.getElementById('bibAuthor') as LenaControl).focus();
        }
        function refreshBibliographyDocument() {
            editor.innerHTML = sanitizeHTML(refreshBibliographyHTML(
                editor.innerHTML, bibliography));
        }
        // Save the form into the model. Returns the entry or null (with a
        // status message) when the form has nothing usable.
        function saveBibliographyForm() {
            var form = bibliographyFormEntry();
            if (!form.author && !form.title && !form.editor) {
                setStatus('Enter at least an author or a title for the entry');
                return null;
            }
            var others = bibliography.entries.filter(function (e) {
                return e.id !== editingBibliographyId;
            });
            var takenIds: Record<string, number> = {},
                takenKeys: Record<string, number> = {};
            others.forEach(function (e) {
                takenIds[e.id] = 1; takenKeys[e.key.toLowerCase()] = 1;
            });
            var entry = normaliseBibliographyEntry(form, takenIds, takenKeys);
            if (!entry) {
                setStatus('Enter at least an author or a title for the entry');
                return null;
            }
            bibliography.entries = others.concat([entry]);
            bibliography = normaliseBibliography(bibliography);
            editingBibliographyId = entry.id;
            refreshBibliographyDocument();
            markDirty();
            return bibliographyEntryById(bibliography)[entry.id];
        }
        function saveBibliographyEntry() {
            var entry = saveBibliographyForm();
            if (!entry) return;
            renderBibliographyModal();
            setStatus('Bibliography entry saved: ' +
                      bibliographyEntryLabel(entry));
        }
        function deleteBibliographyEntry() {
            if (!editingBibliographyId) {
                setStatus('Select an entry to delete first');
                return;
            }
            var entry = bibliographyEntryById(bibliography)
                [editingBibliographyId];
            if (!entry) return;
            var cited = citedBibliographyIds(editor.innerHTML)
                .indexOf(entry.id) !== -1;
            if (!confirm('Delete bibliography entry "' +
                    bibliographyEntryLabel(entry) + '"?' +
                    (cited ? '\n\nIt is cited in the document; those ' +
                             'citations will keep their label text but ' +
                             'lose their entry.' : ''))) {
                return;
            }
            bibliography.entries = bibliography.entries.filter(function (e) {
                return e.id !== entry.id;
            });
            editingBibliographyId = null;
            refreshBibliographyDocument();
            markDirty();
            renderBibliographyModal();
            setStatus('Bibliography entry deleted: ' + entry.key);
        }
        function bibliographyStyleChanged() {
            bibliography.style =
                (document.getElementById('bibliographyStyle') as LenaControl).value;
            bibliography.scope =
                (document.getElementById('bibliographyScope') as LenaControl).value;
            bibliography = normaliseBibliography(bibliography);
            refreshBibliographyDocument();
            markDirty();
            setStatus('Citation style: ' +
                (bibliography.style === 'numbered'
                    ? 'numbered' : 'author–year') + ', bibliography: ' +
                (bibliography.scope === 'all'
                    ? 'all entries' : 'cited entries only'));
        }
        function caretInBibliographySection() {
            var node = savedRange ? savedRange.startContainer : null;
            var el: Element | null = node && node.nodeType === 1
                ? node as Element
                : node ? node.parentElement : null;
            return !!(el && el.closest && el.closest('.bibliography'));
        }
        function insertCitation() {
            var entry: BibEntry | null = null;
            if (bibliographyFormIsDirty() || !editingBibliographyId) {
                entry = saveBibliographyForm();
                if (!entry) return;
            } else {
                entry = bibliographyEntryById(bibliography)
                    [editingBibliographyId];
            }
            if (!entry) {
                setStatus('Add a bibliography entry first');
                return;
            }
            if (caretInBibliographySection()) {
                setStatus('Place the cursor in the document text (not in ' +
                          'the bibliography section) to insert a citation');
                return;
            }
            closeModal();
            var cited = citedBibliographyIds(editor.innerHTML);
            var number = cited.indexOf(entry.id) !== -1
                ? cited.indexOf(entry.id) + 1 : cited.length + 1;
            insertHTMLAtCaret(citationHTML(entry, bibliography, number,
                                           bibYearSuffixes(bibliography)
                                               [entry.id]));
            // Renumber / resort everything now the citation is in.
            refreshBibliographyDocument();
            markDirty();
            setStatus('Citation inserted: ' + bibCitationLabel(entry,
                bibliography, number,
                bibYearSuffixes(bibliography)[entry.id]));
            editor.focus();
        }
        function insertBibliographySection() {
            if (bibliographyFormIsDirty()) {
                if (!saveBibliographyForm()) return;
            }
            if (!bibliography.entries.length) {
                setStatus('Add a bibliography entry first');
                return;
            }
            var existed = BIBLIOGRAPHY_DIV_RE.test(editor.innerHTML);
            closeModal();
            editor.innerHTML = sanitizeHTML(upsertBibliography(
                editor.innerHTML, bibliography));
            markDirty();
            setStatus(existed ? 'Bibliography section updated'
                              : 'Bibliography section inserted at the end');
            editor.focus();
        }
        function exportBibTeX() {
            if (!bibliography.entries.length) {
                setStatus('No bibliography entries to export');
                return;
            }
            download(baseName(currentFileName) + '.bib',
                     bibliographyToBibTeX(bibliography),
                     'application/x-bibtex');
            setStatus('Exported ' + bibliography.entries.length +
                      ' BibTeX entr' +
                      (bibliography.entries.length === 1 ? 'y' : 'ies'));
        }
        function importBibTeXText(text: string, sourceName: string) {
            var entries = parseBibTeX(text);
            if (!entries.length) {
                setStatus('No BibTeX entries found in ' + sourceName);
                alert('No BibTeX entries found in ' + sourceName);
                return;
            }
            var result = mergeBibliographyEntries(bibliography, entries);
            bibliography = result.bibliography;
            refreshBibliographyDocument();
            markDirty();
            if ((document.getElementById('bibliographyModal') as LenaControl)
                    .classList.contains('active')) {
                renderBibliographyModal();
            }
            setStatus('BibTeX import from ' + sourceName + ': ' +
                result.added + ' added' +
                (result.skipped
                    ? ', ' + result.skipped + ' already present' : ''));
        }
        function importBibTeXFile(event: Event) {
            var input = event.target as LenaControl;
            var file = input.files ? input.files[0] : undefined;
            input.value = '';
            if (!file) return;
            const chosenFile: File = file;
            var reader = new FileReader();
            reader.onload = function (e) {
                importBibTeXText(
                    String(e.target ? e.target.result : ''), chosenFile.name);
            };
            reader.onerror = function () {
                setStatus('Error reading ' + chosenFile.name);
            };
            reader.readAsText(chosenFile);
        }
        // Clicking a citation opens its entry for editing.
        editor.addEventListener('click', function (e) {
            var cite = (e.target as LenaControl).closest ? (e.target as LenaControl).closest('.citation') : null;
            if (!cite) return;
            var id = cite.getAttribute('data-cite');
            if (id && bibliographyEntryById(bibliography)[id]) {
                editingBibliographyId = id;
            }
            openBibliography('manage');
        });

        function toggleChecklist() {
            restoreSelection();
            var sel = window.getSelection();
            var node = (sel ? sel.anchorNode : null) as LenaControl | null;
            var li = node && node.nodeType === 1 ? node.closest('li')
                : node && node.parentElement ? node.parentElement.closest('li') : null;
            if (li && li.parentElement && li.parentElement.classList.contains('checklist')) {
                // Already a checklist: turn it back into a plain list.
                li.parentElement.classList.remove('checklist');
                li.parentElement.querySelectorAll('.check-box').forEach(function (b) { b.remove(); });
                li.parentElement.querySelectorAll('li.checked').forEach(function (n) { n.classList.remove('checked'); });
                markDirty();
                return;
            }
            if (li && li.parentElement) {
                var list = li.parentElement;
                list.classList.add('checklist');
                list.querySelectorAll(':scope > li').forEach(function (item) {
                    if (!item.querySelector(':scope > .check-box')) {
                        var box = document.createElement('span');
                        box.className = 'check-box';
                        box.setAttribute('contenteditable', 'false');
                        box.textContent = '☐';
                        item.insertBefore(box, item.firstChild);
                    }
                });
                markDirty();
                return;
            }
            insertHTMLAtCaret('<ul class="checklist"><li><span class="check-box" contenteditable="false">☐</span>Task</li></ul><p><br></p>');
        }
        editor.addEventListener('click', function (e) {
            var box = (e.target as LenaControl).closest ? (e.target as LenaControl).closest('.check-box') : null;
            if (box) {
                var li = box.closest('li');
                if (li) {
                    li.classList.toggle('checked');
                    box.textContent = li.classList.contains('checked') ? '☑' : '☐';
                    markDirty();
                }
            }
        });

        /* ================= Clipboard ================= */
        function copySelection() {
            var sel = window.getSelection();
            if (!sel || sel.rangeCount === 0 || sel.isCollapsed || !editor.contains(sel.anchorNode)) {
                // Fall back to the saved range if focus is on the toolbar.
                if (savedRange && !savedRange.collapsed) {
                    restoreSelection();
                    sel = window.getSelection();
                } else {
                    setStatus('Nothing selected to copy');
                    return;
                }
            }
            if (!sel) { setStatus('Nothing selected to copy'); return; }
            var range = sel.getRangeAt(0);
            var container = document.createElement('div');
            container.appendChild(range.cloneContents());
            clipboardData = container.innerHTML;
            var text = sel.toString();
            if (window.LenaAndroid && LenaAndroid.copyText) {
                try { LenaAndroid.copyText(text); setStatus('Selection copied to clipboard'); return; }
                catch { /* fall through */ }
            }
            if (navigator.clipboard && navigator.clipboard.write && window.ClipboardItem) {
                try {
                    navigator.clipboard.write([new ClipboardItem({
                        'text/plain': new Blob([text], { type: 'text/plain' }),
                        'text/html': new Blob([clipboardData], { type: 'text/html' })
                    })]).then(function () { setStatus('Selection copied to clipboard'); },
                    function () { if (!exec('copy')) setStatus('Copy failed — use Ctrl/Cmd+C'); });
                    return;
                } catch { /* fall through */ }
            }
            if (exec('copy')) {
                setStatus('Selection copied to clipboard');
                return;
            }
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text).then(function () {
                    setStatus('Selection copied to clipboard');
                }, function () {
                    setStatus('Copy failed — use Ctrl/Cmd+C');
                });
            } else {
                setStatus('Copy failed — use Ctrl/Cmd+C');
            }
        }
        function pasteText(plain?: boolean) {
            restoreSelection();
            if (window.LenaAndroid && LenaAndroid.getClipboardText) {
                try { var _ct = LenaAndroid.getClipboardText();
                    if (_ct) { insertTextAtCaret(_ct); setStatus('Content pasted'); return; } }
                catch { /* fall through */ }
            }
            function fallback() {
                if (clipboardData && !plain) {
                    insertHTMLAtCaret(clipboardData);
                    setStatus('Content pasted');
                } else if (clipboardData && plain) {
                    var tmp = document.createElement('div');
                    tmp.innerHTML = sanitizeHTML(clipboardData);
                    insertTextAtCaret(tmp.textContent || '');
                    setStatus('Content pasted as plain text');
                } else {
                    setStatus('Clipboard unavailable — use Ctrl/Cmd+V in the editor');
                }
            }
            if (navigator.clipboard && navigator.clipboard.read && !plain) {
                navigator.clipboard.read().then(function (items) {
                    var htmlItem: ClipboardItem | null =
                            null as ClipboardItem | null,
                        textItem: ClipboardItem | null =
                            null as ClipboardItem | null,
                        imageItem: { item: ClipboardItem;
                                     type: string } | null =
                            null as { item: ClipboardItem;
                                      type: string } | null;
                    items.forEach(function (item) {
                        if (item.types.indexOf('text/html') !== -1) htmlItem = item;
                        if (item.types.indexOf('text/plain') !== -1) textItem = item;
                        var imgType = item.types.find(function (t) { return t.indexOf('image/') === 0; });
                        if (imgType) imageItem = { item: item, type: imgType };
                    });
                    if (htmlItem) {
                        return htmlItem.getType('text/html').then(function (blob) { return blob.text(); })
                            .then(function (html) {
                                insertHTMLAtCaret(html);
                                setStatus('Content pasted');
                            });
                    }
                    if (imageItem) {
                        return imageItem.item.getType(imageItem.type).then(function (blob) {
                            insertImageBlob(blob, 'Pasted image');
                        });
                    }
                    if (textItem) {
                        return textItem.getType('text/plain').then(function (blob) { return blob.text(); })
                            .then(function (text) {
                                insertTextAtCaret(text);
                                setStatus('Content pasted');
                            });
                    }
                    fallback();
                }).catch(function () {
                    // Permission denied etc.: try readText, then internal stash.
                    if (navigator.clipboard.readText) {
                        navigator.clipboard.readText().then(function (text) {
                            if (text) { insertTextAtCaret(text); setStatus('Content pasted'); }
                            else fallback();
                        }).catch(fallback);
                    } else fallback();
                });
            } else if (navigator.clipboard && navigator.clipboard.readText) {
                navigator.clipboard.readText().then(function (text) {
                    if (text) {
                        insertTextAtCaret(text);
                        setStatus(plain ? 'Content pasted as plain text' : 'Content pasted');
                    } else fallback();
                }).catch(fallback);
            } else {
                fallback();
            }
        }
        editor.addEventListener('paste', function (e) {
            var cd = e.clipboardData;
            if (!cd) return;
            var imageFile: File | null = null;
            if (cd.files) {
                for (var i = 0; i < cd.files.length; i++) {
                    if (cd.files[i].type.indexOf('image/') === 0) imageFile = cd.files[i];
                }
            }
            e.preventDefault();
            saveSelection();
            if (imageFile && !cd.getData('text/html') && !cd.getData('text/plain')) {
                insertImageBlob(imageFile, imageFile.name || 'Pasted image');
                return;
            }
            var html = cd.getData('text/html');
            if (html) {
                insertHTMLAtCaret(html); // sanitised inside
            } else {
                insertTextAtCaret(cd.getData('text/plain'));
            }
            setStatus('Content pasted');
        });
        editor.addEventListener('drop', function (e) {
            var files = e.dataTransfer && e.dataTransfer.files;
            if (!files || !files.length) return;
            var images = Array.prototype.filter.call(files, function (f: File) {
                return f.type.indexOf('image/') === 0;
            }) as File[];
            if (!images.length) return;
            e.preventDefault();
            images.forEach(function (f) { insertImageBlob(f, f.name || 'Dropped image'); });
        });
        editor.addEventListener('input', function () {
            // Normalise a lone <br> left by deleting everything, so the
            // placeholder shows and nothing phantom is saved.
            if (isEditorEmpty() && editor.innerHTML && editor.innerHTML !== '<br>') {
                // keep as-is; is-empty class handles the placeholder
            }
            markDirty();
        });

        /* ================= Modals ================= */
        function anyModalOpen() {
            return !!document.querySelector('.modal.active');
        }
        function openModal(id: string) {
            lastFocusedBeforeModal =
                document.activeElement as HTMLElement | null;
            var modal = (document.getElementById(id) as LenaControl);
            modal.classList.add('active');
            var focusable = modal.querySelectorAll('input, textarea, button:not([style*="display:none"]), select');
            setTimeout(function () {
                var target: LenaControl = (modal.querySelector('input') || focusable[0]) as LenaControl;
                if (target) target.focus();
                if (target && target.select && target.id !== 'filenameInput') target.select();
            }, 30);
        }
        function closeModal() {
            document.querySelectorAll('.modal.active').forEach(function (m) {
                m.classList.remove('active');
            });
            confirmAction = null;
            if (lastFocusedBeforeModal && document.contains(lastFocusedBeforeModal) &&
                lastFocusedBeforeModal !== document.body) {
                lastFocusedBeforeModal.focus();
            } else {
                editor.focus();
            }
        }
        document.querySelectorAll('.modal').forEach(function (modal) {
            modal.addEventListener('click', function (e) {
                if (e.target === modal) closeModal();
            });
            (modal as HTMLElement).addEventListener('keydown', function (e) {
                if ((e.ctrlKey || e.metaKey) && (e.key || '').toLowerCase() === 's') {
                    e.preventDefault();
                    var saveBtn: LenaControl = modal.querySelector('.btn-primary') as LenaControl;
                    if (saveBtn) saveBtn.click();
                    return;
                }
                if (e.key === 'Escape') { e.preventDefault(); closeModal(); return; }
                if (e.key === 'Enter' && (e.target as LenaControl).tagName === 'INPUT') {
                    e.preventDefault();
                    var primary: LenaControl = modal.querySelector('.btn-primary, .btn-danger') as LenaControl;
                    if (primary) primary.click();
                    return;
                }
                if (e.key !== 'Tab') return;
                // Focus trap.
                var focusable = Array.prototype.filter.call(
                    modal.querySelectorAll('input, textarea, button, select'),
                    function (el: LenaControl) { return el.offsetParent !== null || el === document.activeElement; }) as LenaControl[];
                if (!focusable.length) return;
                var first = focusable[0], last = focusable[focusable.length - 1];
                if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault(); last.focus();
                } else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault(); first.focus();
                }
            });
        });
        function askConfirm(title: string, message: string,
                            buttonLabel: string, action: () => void) {
            (document.getElementById('confirmTitle') as LenaControl).textContent = title;
            (document.getElementById('confirmMessage') as LenaControl).textContent = message;
            (document.getElementById('confirmButton') as LenaControl).textContent = buttonLabel;
            confirmAction = action;
            openModal('confirmModal');
        }
        function runConfirmAction() {
            var action = confirmAction;
            closeModal();
            if (action) action();
        }

        /* ================= File operations ================= */
        function download(filename: string,
                          content: string | Uint8Array, type: string) {
            var blob = new Blob([content as BlobPart], { type: type });
            if (window.LenaOfficeDownload && LenaOfficeDownload(filename, blob)) return;
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        }
        function cleanedContent() {
            return isEditorEmpty() ? ''
                : refreshBibliographyHTML(sanitizeHTML(editor.innerHTML),
                                          bibliography);
        }
        function newDocument() {
            if (isEditorEmpty() && !dirty) { confirmNewDocument(); return; }
            askConfirm('Create New Document',
                'Are you sure you want to create a new document? Any unsaved changes will be lost.',
                'Create New', confirmNewDocument);
        }
        function confirmNewDocument() {
            editor.innerHTML = '';
            currentFileName = 'untitled.odt';
            pageSetup = defaultPageSetup();
            bibliography = defaultBibliography();
            editingBibliographyId = null;
            applyPageSetup();
            clipboardData = '';
            savedRange = null;
            markClean();
            setStatus('New document created');
            editor.focus();
        }
        function saveDocument() {
            (document.getElementById('filenameInput') as LenaControl).value = baseName(currentFileName) + '.odt';
            openModal('saveModal');
            setTimeout(function () {
                var input: LenaControl = document.getElementById('filenameInput') as LenaControl;
                input.focus();
                var lastDot = input.value.lastIndexOf('.');
                if (lastDot > 0) input.setSelectionRange(0, lastDot);
                else input.select();
            }, 60);
        }
        function confirmSave() {
            var filename = (document.getElementById('filenameInput') as LenaControl).value.trim();
            if (!filename) { setStatus('Please enter a filename'); return; }
            filename = baseName(filename) + '.odt'; // native format is OpenDocument
            currentFileName = filename;
            if (/\.odt$/i.test(filename)) { closeModal(); exportDocument('odt'); return; }
            var content = cleanedContent();
            var data = {
                format: 'jdoc',
                // v3 when the bibliography model/citations are in use,
                // so plain documents stay readable by older versions.
                version: bibliography.entries.length ||
                    content.indexOf('data-cite=') !== -1 ? 3 : 2,
                content: content,
                pageSetup: normalisePageSetup(pageSetup),
                bibliography: normaliseBibliography(bibliography),
                timestamp: new Date().toISOString()
            };
            download(currentFileName, JSON.stringify(data, null, 2), 'application/json'); // .jdoc is JSON content
            closeModal();
            markClean();
            setStatus('Document saved as ' + currentFileName);
        }
        window.LenaWriterPdf = { exportHtml: pdfExportHtml,
                                 exportJdoc: pdfExportJdoc };
        function exportDocument(format: string) {
            if (!format) return;
            var base = baseName(currentFileName);
            var content = cleanedContent();
            if (format === 'html') {
                var doc = '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="UTF-8">\n' +
                    '<meta name="viewport" content="width=device-width, initial-scale=1.0">\n' +
                    '<title>' + escapeHTML(base) + '</title>\n<style>\n' +
                    'body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;' +
                    'max-width:800px;margin:40px auto;padding:0 20px;line-height:1.6;color:#222}\n' +
                    'blockquote{border-left:4px solid #3498db;margin:1em 0;padding-left:1em;color:#555}\n' +
                    'pre{background:#f4f4f4;padding:12px;border-radius:4px;overflow-x:auto}\n' +
                    'table{border-collapse:collapse}th,td{border:1px solid #bbb;padding:6px 10px}\n' +
                    'img{max-width:100%;height:auto}\n' +
                    'ul.checklist{list-style:none;padding-left:0.4em}' +
                    'li.checked{color:#777;text-decoration:line-through}\n' +
                    '.bibliography{border-top:2px solid #bbb;margin-top:1.2em;padding-top:0.6em}' +
                    '.bibliography-title{font-weight:bold;font-size:1.25em}' +
                    '.bibliography-entry{margin:0 0 0.55em 1.6em;text-indent:-1.6em}\n' +
                    printCssForPageSetup(pageSetup) +
                    '@media print{body{margin:0;max-width:none;padding:0}}\n</style>\n</head>\n<body>\n' +
                    content + '\n</body>\n</html>\n';
                download(base + '.html', doc, 'text/html');
                setStatus('Exported as ' + base + '.html');
            } else if (format === 'md') {
                download(base + '.md', htmlToMarkdown(content), 'text/markdown');
                setStatus('Exported as ' + base + '.md');
            } else if (format === 'txt') {
                download(base + '.txt', htmlToText(content), 'text/plain');
                setStatus('Exported as ' + base + '.txt');
            } else if (format === 'pdf') {
                // Native exporter above: own layout/PDF writer, no
                // print dialog and no external library.
                try {
                    var pdfBytes = pdfExportHtml(content, pageSetup, base);
                    download(base + '.pdf', pdfBytes, 'application/pdf');
                    setStatus('Exported as ' + base + '.pdf');
                } catch (err) {
                    setStatus('PDF export failed: ' + (err as Error).message);
                    alert('PDF export failed: ' + (err as Error).message);
                }
            } else if (format === 'jdoc') {
                (document.getElementById('filenameInput') as LenaControl).value = base + '.odt';
                confirmSave();
            } else if (format === 'docx') {
                try {
                    download(base + '.docx', htmlToDocx(content), DOCX_MIME);
                    setStatus('Exported as ' + base + '.docx');
                } catch (err) {
                    setStatus('DOCX export failed: ' + (err as Error).message);
                    alert('DOCX export failed: ' + (err as Error).message);
                }
            } else if (format === 'bib') {
                exportBibTeX();
            } else if (format === 'odt') {
                // Compressed entries (mimetype stored first); zipDeflate
                // itself falls back to stored when compression is unavailable.
                htmlToOdtCompressed(content, base, pageSetup, bibliography).then(function (bytes) {
                    download(base + '.odt', bytes, ODT_MIME);
                    setStatus('Exported as ' + base + '.odt');
                }, function (err: Error) {
                    setStatus('ODT export failed: ' + err.message);
                    alert('ODT export failed: ' + err.message);
                });
            }
        }
        function triggerLoad() {
            (document.getElementById('fileInput') as LenaControl).click();
        }
        function loadDocument(event: Event) {
            var input = event.target as LenaControl;
            var file = input.files ? input.files[0] : undefined;
            input.value = '';
            if (!file) return;
            const chosenFile: File = file;
            // Validate + convert BEFORE touching the document or its name,
            // then confirm replacement (warning about unsaved changes).
            function offerLoaded(html: string, notes: string[] | null,
                                 loadedPageSetup: unknown,
                                 loadedBib: unknown) {
                function apply() {
                    bibliography = normaliseBibliography(loadedBib);
                    editingBibliographyId = null;
                    editor.innerHTML = sanitizeHTML(refreshBibliographyHTML(
                        html, bibliography));
                    pageSetup = normalisePageSetup(loadedPageSetup);
                    applyPageSetup();
                    currentFileName = chosenFile.name;
                    clipboardData = '';
                    savedRange = null;
                    markClean();
                    setStatus('Document loaded: ' + currentFileName +
                        (notes && notes.length ? ' (' + notes.join('; ') + ')' : ''));
                    editor.focus();
                }
                if (!isEditorEmpty()) {
                    askConfirm('Load Document',
                        'Loading "' + chosenFile.name + '" will replace the current document' +
                        (dirty ? ', which has unsaved changes' : '') + '. Continue?',
                        'Load and replace', apply);
                } else {
                    apply();
                }
            }
            function loadFailed(err: unknown) {
                setStatus('Error loading document: ' + (err as Error).message);
                alert('Error loading document: ' + (err as Error).message);
            }
            var reader = new FileReader();
            reader.onerror = function () { setStatus('Error reading file'); };
            if (/\.docx$/i.test(chosenFile.name)) {
                reader.onload = function (e) {
                    docxToHtml(e.target ? e.target.result : null).then(function (result) {
                        offerLoaded(result.html, result.notes, result.pageSetup,
                                    result.bibliography);
                    }, loadFailed);
                };
                reader.readAsArrayBuffer(chosenFile);
            } else if (/\.odt$/i.test(chosenFile.name)) {
                reader.onload = function (e) {
                    odtToHtml(e.target ? e.target.result : null).then(function (result) {
                        offerLoaded(result.html, result.notes, result.pageSetup,
                                    result.bibliography);
                    }, loadFailed);
                };
                reader.readAsArrayBuffer(chosenFile);
            } else {
                reader.onload = function (e) {
                    try {
                        var parsed = parseDocumentFile(chosenFile.name,
                            String(e.target ? e.target.result : ''));
                        if (parsed.bibTeXOnly) {
                            // A .bib file merges into the current
                            // document's bibliography; it does not
                            // replace the document.
                            importBibTeXText(
                                String(e.target ? e.target.result : ''),
                                chosenFile.name);
                            return;
                        }
                        offerLoaded(parsed.html, null, parsed.pageSetup,
                                    parsed.bibliography);
                    } catch (err) {
                        loadFailed(err);
                    }
                };
                reader.readAsText(chosenFile);
            }
        }

        /* ================= Link / table / image ================= */
        function ancestorAnchor() {
            var sel = window.getSelection();
            var node: Node | null = sel ? sel.anchorNode : null;
            if (!node && savedRange) node = savedRange.startContainer;
            var el: Element | null = node && node.nodeType === 1
                ? node as Element : node ? node.parentElement : null;
            var a = el && el.closest ? el.closest('a') : null;
            return a && editor.contains(a) ? a : null;
        }
        function openLinkModal() {
            saveSelection();
            var anchor = ancestorAnchor();
            var sel = window.getSelection();
            var selectedText = sel && !sel.isCollapsed && editor.contains(sel.anchorNode)
                ? sel.toString()
                : (savedRange && !savedRange.collapsed ? savedRange.toString() : '');
            (document.getElementById('linkTitle') as LenaControl).textContent = anchor ? 'Edit Link' : 'Insert Link';
            (document.getElementById('linkUrlInput') as LenaControl).value = anchor ? (anchor.getAttribute('href') || '') : '';
            (document.getElementById('linkTextInput') as LenaControl).value = anchor ? (anchor.textContent || '') : selectedText;
            (document.getElementById('removeLinkButton') as LenaControl).style.display = anchor ? '' : 'none';
            openModal('linkModal');
        }
        function normaliseLinkUrl(input: unknown) {
            var url = String(input || '').trim();
            if (!url) return '';
            if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url[0] === '#' || url[0] === '/') return url;
            if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(url)) return 'mailto:' + url;
            return 'https://' + url;
        }
        function confirmLink() {
            var url = normaliseLinkUrl((document.getElementById('linkUrlInput') as LenaControl).value);
            var text = (document.getElementById('linkTextInput') as LenaControl).value.trim();
            if (!url || !isSafeUrl(url, false)) {
                setStatus('Please enter a valid URL (http, https, mailto, tel or relative)');
                (document.getElementById('linkUrlInput') as LenaControl).focus();
                return;
            }
            var anchor = ancestorAnchor();
            closeModal();
            restoreSelection();
            if (anchor && (!text || text === anchor.textContent)) {
                anchor.setAttribute('href', url);
                markDirty();
            } else if (anchor) {
                anchor.setAttribute('href', url);
                anchor.textContent = text;
                markDirty();
            } else {
                var sel = window.getSelection();
                if (sel && !sel.isCollapsed &&
                    (!text || text === sel.toString())) {
                    if (!exec('createLink', url)) {
                        insertHTMLAtCaret('<a href="' + escapeHTML(url) + '">' +
                            escapeHTML(sel.toString()) + '</a>');
                    } else {
                        markDirty();
                    }
                } else {
                    insertHTMLAtCaret('<a href="' + escapeHTML(url) + '">' +
                        escapeHTML(text || url) + '</a>');
                }
            }
            setStatus('Link applied');
            editor.focus();
        }
        function removeLink() {
            closeModal();
            restoreSelection();
            exec('unlink');
            markDirty();
            setStatus('Link removed');
            editor.focus();
        }
        function openTableModal() {
            saveSelection();
            openModal('tableModal');
        }
        function confirmTable() {
            var rows = Math.max(1, Math.min(50, parseInt((document.getElementById('tableRowsInput') as LenaControl).value, 10) || 0));
            var cols = Math.max(1, Math.min(12, parseInt((document.getElementById('tableColsInput') as LenaControl).value, 10) || 0));
            if (!rows || !cols) { setStatus('Enter rows and columns for the table'); return; }
            var html = '<table><thead><tr>';
            for (var c = 0; c < cols; c++) html += '<th>Header ' + (c + 1) + '</th>';
            html += '</tr></thead><tbody>';
            for (var r = 1; r < rows; r++) {
                html += '<tr>';
                for (var c2 = 0; c2 < cols; c2++) html += '<td><br></td>';
                html += '</tr>';
            }
            html += '</tbody></table><p><br></p>';
            closeModal();
            insertHTMLAtCaret(html);
            setStatus('Table inserted (' + rows + '×' + cols + ')');
        }
        function insertImageFile(event: Event) {
            var input = event.target as LenaControl;
            var file = input.files ? input.files[0] : undefined;
            input.value = '';
            if (file) insertImageBlob(file, file.name || 'Image');
        }
        function insertImageBlob(blob: Blob, altText: string) {
            var MAX_DIM = 1200;
            function insert(src: unknown) {
                insertHTMLAtCaret('<img src="' + src + '" alt="' + escapeHTML(altText) + '">');
                setStatus('Image inserted');
            }
            if (blob.type === 'image/gif' || blob.type === 'image/svg+xml') {
                if (blob.type === 'image/svg+xml') {
                    setStatus('SVG images are not embedded (script risk) — use PNG/JPEG');
                    return;
                }
                var gifReader = new FileReader();
                gifReader.onload = function () { insert(gifReader.result); };
                gifReader.readAsDataURL(blob);
                return;
            }
            setStatus('Inserting image…');
            var imgReader = new FileReader();
            imgReader.onerror = function () { setStatus('Could not read that image'); };
            imgReader.onload = function () {
            var img = new Image();
            img.onload = function () {
                var scale = Math.min(1, MAX_DIM / Math.max(img.naturalWidth, img.naturalHeight));
                if (scale >= 1 && blob.size < 1500000) {
                    var reader = new FileReader();
                    reader.onload = function () { insert(reader.result); };
                    reader.readAsDataURL(blob);
                    return;
                }
                var canvas = document.createElement('canvas');
                canvas.width = Math.round(img.naturalWidth * scale);
                canvas.height = Math.round(img.naturalHeight * scale);
                var canvasCtx = canvas.getContext('2d');
                if (canvasCtx) canvasCtx.drawImage(img, 0, 0, canvas.width, canvas.height);
                var type = (blob.type === 'image/png' && blob.size < 800000) ? 'image/png' : 'image/jpeg';
                insert(canvas.toDataURL(type, 0.85));
            };
            img.onerror = function () {
                setStatus('Could not read that image (HEIC/HEIF may need converting to JPEG)');
            };
            img.src = sanitizeImageSrc(imgReader.result);
            };
            imgReader.readAsDataURL(blob);
        }

        /* ================= Find & replace ================= */
        var findMatches: { node: Node; start: number; end: number }[] = [];
        var findIndex = -1;
        function openFind(focusReplace?: boolean) {
            var bar = (document.getElementById('findBar') as LenaControl);
            bar.classList.add('active');
            var sel = window.getSelection();
            var selected = sel && !sel.isCollapsed && editor.contains(sel.anchorNode)
                ? sel.toString() : '';
            var input: LenaControl = document.getElementById('findInput') as LenaControl;
            if (selected && selected.indexOf('\n') === -1) input.value = selected;
            runFind(true);
            var target: LenaControl = (focusReplace ? document.getElementById('replaceInput') as LenaControl : input);
            target.focus();
            target.select();
        }
        function closeFind() {
            (document.getElementById('findBar') as LenaControl).classList.remove('active');
            clearFindHighlights();
            findMatches = []; findIndex = -1;
            editor.focus();
        }
        function clearFindHighlights() {
            if (window.CSS && CSS.highlights) {
                CSS.highlights.delete('find-match');
                CSS.highlights.delete('find-current');
            }
        }
        function collectFindMatches() {
            var query = (document.getElementById('findInput') as LenaControl).value;
            var matchCase = (document.getElementById('findCase') as LenaControl).checked;
            findMatches = [];
            if (!query) return;
            var walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT, {
                acceptNode: function (node) {
                    return node.parentElement && node.parentElement.closest('.check-box')
                        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
                }
            });
            var needle = matchCase ? query : query.toLowerCase();
            var node: Node | null;
            while ((node = walker.nextNode())) {
                var hay = matchCase ? (node.nodeValue || '')
                    : (node.nodeValue || '').toLowerCase();
                var pos = 0, idx: number;
                while ((idx = hay.indexOf(needle, pos)) !== -1) {
                    findMatches.push({ node: node, start: idx, end: idx + query.length });
                    pos = idx + Math.max(1, query.length);
                }
            }
        }
        function renderFindHighlights() {
            clearFindHighlights();
            var countEl = (document.getElementById('findCount') as LenaControl);
            if (!(document.getElementById('findInput') as LenaControl).value) { countEl.textContent = ''; return; }
            if (!findMatches.length) { countEl.textContent = 'No matches'; return; }
            countEl.textContent = (findIndex + 1) + ' of ' + findMatches.length +
                (findMatches.length === 1 ? ' match' : ' matches');
            if (window.CSS && CSS.highlights && typeof Highlight !== 'undefined') {
                var ranges = findMatches.map(function (m) {
                    var r = document.createRange();
                    r.setStart(m.node, m.start); r.setEnd(m.node, m.end);
                    return r;
                });
                CSS.highlights.set('find-match', new Highlight(...ranges));
                if (findIndex >= 0 && ranges[findIndex]) {
                    CSS.highlights.set('find-current', new Highlight(ranges[findIndex]));
                }
            }
        }
        function runFind(resetIndex: boolean) {
            collectFindMatches();
            if (resetIndex || findIndex >= findMatches.length) {
                findIndex = findMatches.length ? 0 : -1;
            }
            renderFindHighlights();
        }
        function findStep(dir: number) {
            if (!findMatches.length) { runFind(true); if (!findMatches.length) return; }
            findIndex = (findIndex + dir + findMatches.length) % findMatches.length;
            renderFindHighlights();
            var m = findMatches[findIndex];
            var range = document.createRange();
            range.setStart(m.node, m.start); range.setEnd(m.node, m.end);
            var sel = window.getSelection();
            if (sel) { sel.removeAllRanges(); sel.addRange(range); }
            var el = m.node.parentElement;
            if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center' });
            (document.getElementById('findInput') as LenaControl).focus();
        }
        function replaceOne() {
            if (findIndex < 0 || !findMatches[findIndex]) { runFind(true); return; }
            var m = findMatches[findIndex];
            var replacement = (document.getElementById('replaceInput') as LenaControl).value;
            m.node.nodeValue = (m.node.nodeValue || '').slice(0, m.start) +
                replacement + (m.node.nodeValue || '').slice(m.end);
            markDirty(); // re-runs find via markDirty
            if (findIndex >= findMatches.length) findIndex = findMatches.length - 1;
            renderFindHighlights();
            setStatus('Replaced 1 occurrence');
        }
        function replaceAll() {
            collectFindMatches();
            if (!findMatches.length) { setStatus('Nothing to replace'); return; }
            var replacement = (document.getElementById('replaceInput') as LenaControl).value;
            var count = findMatches.length;
            // Reverse order so earlier offsets in the same text node stay valid.
            for (var i = findMatches.length - 1; i >= 0; i--) {
                var m = findMatches[i];
                m.node.nodeValue = (m.node.nodeValue || '').slice(0, m.start) +
                    replacement + (m.node.nodeValue || '').slice(m.end);
            }
            markDirty();
            setStatus('Replaced ' + count + (count === 1 ? ' occurrence' : ' occurrences'));
        }
        (document.getElementById('findInput') as LenaControl).addEventListener('input', function () { runFind(true); });
        ['findInput', 'replaceInput'].forEach(function (id) {
            (document.getElementById(id) as LenaControl).addEventListener('keydown', function (e) {
                if (e.key === 'Enter') { e.preventDefault(); findStep(e.shiftKey ? -1 : 1); }
                else if (e.key === 'Escape') { e.preventDefault(); closeFind(); }
            });
        });

        /* ================= Page setup + print ================= */
        // Reflect pageSetup on screen (page width, editor margins, header/
        // footer previews) and in print (@page size/margins/margin boxes).
        function applyPageSetup() {
            pageSetup = normalisePageSetup(pageSetup);
            var dims = pageDimensionsMm(pageSetup.layout);
            var m = pageSetup.layout.margins;
            var rootStyle = document.documentElement.style;
            rootStyle.setProperty('--page-width', dims.width + 'mm');
            rootStyle.setProperty('--page-margin-top', m.top + 'mm');
            rootStyle.setProperty('--page-margin-bottom', m.bottom + 'mm');
            rootStyle.setProperty('--page-margin-left', m.left + 'mm');
            rootStyle.setProperty('--page-margin-right', m.right + 'mm');
            (document.getElementById('pageSetupStyle') as LenaControl).textContent =
                printCssForPageSetup(pageSetup);
            ([['headerPreview', pageSetup.header],
              ['footerPreview', pageSetup.footer]] as
                [string, HeaderFooter][]).forEach(function (pair) {
                var el = document.getElementById(pair[0]) as LenaControl;
                el.textContent = pair[1].text;
                el.style.textAlign = pair[1].align;
                el.classList.toggle('empty', !pair[1].text.trim());
            });
        }
        var lastHeaderFooterField: LenaControl | null = null;
        ['headerTextInput', 'footerTextInput',
         'firstHeaderTextInput', 'firstFooterTextInput'].forEach(function (id) {
            (document.getElementById(id) as LenaControl).addEventListener('focus', function (e) {
                lastHeaderFooterField = e.target as LenaControl;
            });
        });
        function insertFieldToken(token: string) {
            var field = lastHeaderFooterField &&
                document.contains(lastHeaderFooterField)
                ? lastHeaderFooterField
                : (document.getElementById('footerTextInput') as LenaControl);
            var start = field.selectionStart === null || field.selectionStart === undefined
                ? field.value.length : field.selectionStart;
            var end = field.selectionEnd === null || field.selectionEnd === undefined
                ? start : field.selectionEnd;
            field.value = field.value.slice(0, start) + token + field.value.slice(end);
            field.focus();
            try { field.setSelectionRange(start + token.length, start + token.length); }
            catch { /* selection unsupported */ }
        }
        function toggleFirstPageFields() {
            (document.getElementById('firstPageFields') as LenaControl).style.display =
                (document.getElementById('differentFirstPageCheckbox') as LenaControl).checked ? '' : 'none';
        }
        function openPageSetup() {
            var setup = normalisePageSetup(pageSetup);
            (document.getElementById('pageSizeSelect') as LenaControl).value = setup.layout.size;
            (document.getElementById('pageOrientationSelect') as LenaControl).value =
                setup.layout.orientation;
            (document.getElementById('marginTopInput') as LenaControl).value = String(setup.layout.margins.top);
            (document.getElementById('marginBottomInput') as LenaControl).value =
                String(setup.layout.margins.bottom);
            (document.getElementById('marginLeftInput') as LenaControl).value = String(setup.layout.margins.left);
            (document.getElementById('marginRightInput') as LenaControl).value =
                String(setup.layout.margins.right);
            (document.getElementById('headerTextInput') as LenaControl).value = setup.header.text;
            (document.getElementById('headerAlignSelect') as LenaControl).value = setup.header.align;
            (document.getElementById('footerTextInput') as LenaControl).value = setup.footer.text;
            (document.getElementById('footerAlignSelect') as LenaControl).value = setup.footer.align;
            (document.getElementById('differentFirstPageCheckbox') as LenaControl).checked =
                setup.differentFirstPage;
            (document.getElementById('firstHeaderTextInput') as LenaControl).value =
                setup.firstHeader.text;
            (document.getElementById('firstHeaderAlignSelect') as LenaControl).value =
                setup.firstHeader.align;
            (document.getElementById('firstFooterTextInput') as LenaControl).value =
                setup.firstFooter.text;
            (document.getElementById('firstFooterAlignSelect') as LenaControl).value =
                setup.firstFooter.align;
            toggleFirstPageFields();
            lastHeaderFooterField = (document.getElementById('footerTextInput') as LenaControl);
            openModal('pageSetupModal');
        }
        function confirmPageSetup() {
            pageSetup = normalisePageSetup({
                layout: {
                    size: (document.getElementById('pageSizeSelect') as LenaControl).value,
                    orientation: (document.getElementById('pageOrientationSelect') as LenaControl).value,
                    margins: {
                        top: Number((document.getElementById('marginTopInput') as LenaControl).value),
                        bottom: Number((document.getElementById('marginBottomInput') as LenaControl).value),
                        left: Number((document.getElementById('marginLeftInput') as LenaControl).value),
                        right: Number((document.getElementById('marginRightInput') as LenaControl).value)
                    }
                },
                header: { text: (document.getElementById('headerTextInput') as LenaControl).value,
                          align: (document.getElementById('headerAlignSelect') as LenaControl).value },
                footer: { text: (document.getElementById('footerTextInput') as LenaControl).value,
                          align: (document.getElementById('footerAlignSelect') as LenaControl).value },
                differentFirstPage:
                    (document.getElementById('differentFirstPageCheckbox') as LenaControl).checked,
                firstHeader: {
                    text: (document.getElementById('firstHeaderTextInput') as LenaControl).value,
                    align: (document.getElementById('firstHeaderAlignSelect') as LenaControl).value },
                firstFooter: {
                    text: (document.getElementById('firstFooterTextInput') as LenaControl).value,
                    align: (document.getElementById('firstFooterAlignSelect') as LenaControl).value }
            });
            applyPageSetup();
            closeModal();
            markDirty(); // layout/header/footer are part of the document
            setStatus('Page setup applied: ' + pageSetup.layout.size + ' ' +
                pageSetup.layout.orientation);
            editor.focus();
        }
        function printDocument() {
            applyPageSetup();
            window.print();
        }
        window.addEventListener('beforeprint', applyPageSetup);

        /* ================= Preferences: theme ================= */
        function loadPrefs(): { theme?: string } {
            try {
                var parsed: unknown =
                    JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
                return (parsed && typeof parsed === 'object')
                    ? parsed as { theme?: string } : {};
            } catch { return {}; }
        }
        function savePrefs(patch: { theme?: string }) {
            var prefs = loadPrefs();
            Object.assign(prefs, patch);
            try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* ignore */ }
        }
        function applyTheme(theme: string) {
            document.documentElement.setAttribute('data-theme', theme);
            var btn = (document.getElementById('themeToggle') as LenaControl);
            btn.textContent = theme === 'dark' ? 'Light' : 'Dark';
            btn.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
            btn.classList.toggle('active', theme === 'dark');
        }
        function toggleTheme() {
            var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
            applyTheme(next);
            savePrefs({ theme: next });
        }

        /* ================= Keyboard shortcuts ================= */
        document.addEventListener('keydown', function (e) {
            if (anyModalOpen()) return; // modal handles its own keys
            var target: LenaControl = e.target as LenaControl;
            var inField = target && (target.tagName === 'INPUT' ||
                target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
            var mod = e.ctrlKey || e.metaKey;
            var key = (e.key || '').toLowerCase();

            if (mod && key === 'f') { e.preventDefault(); openFind(false); return; }
            if (mod && key === 'h') { e.preventDefault(); openFind(true); return; }
            if (inField) return; // don't format the document behind a field
            if (e.key === 'Escape' &&
                (document.getElementById('findBar') as LenaControl).classList.contains('active')) {
                closeFind(); return;
            }
            if (!mod) {
                if (e.key === 'Tab' && editor.contains(target)) {
                    e.preventDefault();
                    formatText(e.shiftKey ? 'outdent' : 'indent');
                }
                if (e.key === 'Enter' && editor.contains(target)) {
                    var sel = window.getSelection();
                    var node: Node | null = sel ? sel.anchorNode : null;
                    var el: Element | null = node && node.nodeType === 1
                        ? node as Element
                        : node ? node.parentElement : null;
                    var li = el && el.closest ? el.closest('ul.checklist > li') : null;
                    if (li) {
                        e.preventDefault();
                        var newLi = document.createElement('li');
                        newLi.innerHTML = '<span class="check-box" contenteditable="false">☐</span>';
                        if (li.parentNode) {
                            li.parentNode.insertBefore(newLi, li.nextSibling);
                        }
                        var range = document.createRange();
                        if (newLi.firstChild) {
                            range.setStartAfter(newLi.firstChild);
                        }
                        range.collapse(true);
                        if (sel) {
                            sel.removeAllRanges(); sel.addRange(range);
                        }
                        markDirty();
                    }
                }
                return;
            }
            switch (key) {
                case 'b': e.preventDefault(); formatText('bold'); break;
                case 'i': e.preventDefault(); formatText('italic'); break;
                case 'u': e.preventDefault(); formatText('underline'); break;
                case 's':
                    e.preventDefault();
                    if (e.shiftKey) formatText('strikeThrough');
                    else saveDocument();
                    break;
                case 'p': e.preventDefault(); printDocument(); break;
                case 'k': e.preventDefault(); openLinkModal(); break;
                case 'v':
                    if (e.shiftKey) { e.preventDefault(); pasteText(true); }
                    // plain Ctrl/Cmd+V: native paste event, sanitised there
                    break;
                // Ctrl/Cmd+Z/Y/X/C: native behaviour (undo stack, cut, copy)
            }
        });

        /* ================= Init ================= */
        (function init() {
            var prefs = loadPrefs();
            var theme = prefs.theme ||
                (typeof window.matchMedia === 'function' &&
                 window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
            applyTheme(theme);
            applyPageSetup();

            var restored = false;
            try {
                var parsedDraft: unknown =
                    JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
                var draft = (parsedDraft && typeof parsedDraft === 'object')
                    ? parsedDraft as { bibliography?: unknown;
                        pageSetup?: unknown; content?: unknown;
                        filename?: unknown; dirty?: unknown }
                    : null;
                if (draft) {
                    if (draft.bibliography) {
                        bibliography =
                            normaliseBibliography(draft.bibliography);
                    }
                    if (draft.pageSetup) {
                        pageSetup = normalisePageSetup(draft.pageSetup);
                        applyPageSetup();
                    }
                    if (typeof draft.content === 'string' && draft.content.trim() &&
                        sanitizeHTML(draft.content) !== '<p>Start typing your rich text document here...</p>') {
                        editor.innerHTML = sanitizeHTML(refreshBibliographyHTML(
                            sanitizeHTML(draft.content), bibliography));
                        if (typeof draft.filename === 'string' && draft.filename) {
                            currentFileName = draft.filename;
                        }
                        dirty = draft.dirty !== false;
                        restored = true;
                    } else if (draft.pageSetup) {
                        // Layout-only draft (empty document): keep its name
                        // and dirty flag so the setup is not silently lost.
                        if (typeof draft.filename === 'string' && draft.filename) {
                            currentFileName = draft.filename;
                        }
                        dirty = draft.dirty === true;
                    }
                }
            } catch { /* corrupt draft: start empty */ }
            refreshEmptyClass();
            updateDocMeta();
            updateCounts();
            if (restored) setStatus('Draft restored from autosave');
            editor.focus();
        })();

        // Template onclick handlers: referenced here so the
        // linter sees the use the HTML template makes of them.
        window.clearFormatting = clearFormatting;
        window.toggleBlockquote = toggleBlockquote;
        window.toggleTracking = toggleTracking;
        window.resolveNextTracked = resolveNextTracked;
        window.acceptAllTracked = acceptAllTracked;
        window.rejectAllTracked = rejectAllTracked;
        window.addComment = addComment;
        window.listComments = listComments;
        window.insertTOC = insertTOC;
        window.selectBibliographyEntry = selectBibliographyEntry;
        window.newBibliographyEntry = newBibliographyEntry;
        window.saveBibliographyEntry = saveBibliographyEntry;
        window.deleteBibliographyEntry = deleteBibliographyEntry;
        window.bibliographyStyleChanged = bibliographyStyleChanged;
        window.insertCitation = insertCitation;
        window.insertBibliographySection = insertBibliographySection;
        window.importBibTeXFile = importBibTeXFile;
        window.toggleChecklist = toggleChecklist;
        window.copySelection = copySelection;
        window.runConfirmAction = runConfirmAction;
        window.newDocument = newDocument;
        window.triggerLoad = triggerLoad;
        window.loadDocument = loadDocument;
        window.confirmLink = confirmLink;
        window.removeLink = removeLink;
        window.openTableModal = openTableModal;
        window.confirmTable = confirmTable;
        window.insertImageFile = insertImageFile;
        window.replaceOne = replaceOne;
        window.replaceAll = replaceAll;
        window.insertFieldToken = insertFieldToken;
        window.openPageSetup = openPageSetup;
        window.confirmPageSetup = confirmPageSetup;
        window.toggleTheme = toggleTheme;

        // Register service worker for PWA functionality
        if ('serviceWorker' in navigator) {
            window.addEventListener('load', function () {
                navigator.serviceWorker.register('./richtext-editor-sw.js')
                    .then(function (registration) {
                        console.log('ServiceWorker registration successful:', registration.scope);
                    })
                    .catch(function (error) {
                        console.log('ServiceWorker registration failed:', error);
                    });
            });
        }
    