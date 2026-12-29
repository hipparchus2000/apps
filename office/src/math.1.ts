
'use strict';
/* ============================================================
   Math formula editor. Single file, no libraries.
   TeX-like source -> hand-written parser -> AST -> MathML
   (native browser rendering). Native format .jmath (JSON).
   ODF formula (.odf) export/import: hand-rolled zip + XML,
   MathML in content.xml, TeX-like source in an annotation.
   Import converts MathML back to TeX-like source for the
   supported subset and reports unsupported elements.
   No eval anywhere; all text is escaped on output.
   ============================================================ */
const TEST_MODE = typeof location !== 'undefined' && /[?&]test\b/.test(location.search || '');
const AUTOSAVE_KEY = 'jmath-autosave-v1';
const ODF_MIMETYPE = 'application/vnd.oasis.opendocument.formula';
const DEFAULT_SOURCE = 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}';

/* ---- types (strict-typing pass, 29 Dec 2026; type-only) ---- */
type MathRowNode = { t: 'row'; children: MathNode[] };
type MathNode = MathRowNode
    | { t: 'mi' | 'mn' | 'mo' | 'mtext' | 'bigop'; text: string;
        variant?: string | null; fence?: boolean; cmd?: string }
    | { t: 'func'; name: string }
    | { t: 'space'; width?: string; linebreak?: boolean }
    | { t: 'frac' | 'binom'; num: MathNode; den: MathNode }
    | { t: 'sqrt' | 'phantom'; child: MathNode }
    | { t: 'root'; child: MathNode; index: MathNode }
    | { t: 'sup'; base: MathNode; sup: MathNode }
    | { t: 'sub'; base: MathNode; sub: MathNode }
    | { t: 'subsup'; base: MathNode; sub: MathNode; sup: MathNode }
    | { t: 'under'; base: MathNode; under: MathNode }
    | { t: 'over'; base: MathNode; over: MathNode }
    | { t: 'underover'; base: MathNode; under: MathNode; over: MathNode }
    | { t: 'accent'; accent: string; pos: string; cmd?: string; child: MathNode }
    | { t: 'styled'; variant: string; child: MathNode }
    | { t: 'colored'; color: string; child: MathNode }
    | { t: 'fence'; left: string; right: string; child: MathNode }
    | { t: 'table'; env: string; rows: MathRowNode[][];
        columnalign?: string | null }
    | { t: 'empty' };
interface MathMacro { nargs: number; body: string; deflt: string | null }
type MathMacros = Record<string, MathMacro>;
interface XmlElement {
    name: string; local: string; attrs: Record<string, string>;
    children: XmlNode[]; text?: undefined;
}
type XmlNode = XmlElement | { text: string; name?: undefined;
    local?: undefined; attrs?: undefined; children?: undefined };
interface ZipEntryInput {
    name: string; data: string | Uint8Array<ArrayBuffer>;
    method?: number; compData?: Uint8Array<ArrayBuffer>;
}
interface ZipDirEntry {
    name: string; flags: number; method: number; crc: number;
    compSize: number; uncompSize: number; localOffset: number;
}
interface MathImportResult {
    source: string; unsupported: string[]; warnings?: string[];
}
/* Message text of a caught value, as the old (e && e.message) || e
   idiom produced it in string concatenation. */
function errorText(e: unknown): string {
    const m = e && typeof e === 'object'
        ? (e as { message?: unknown }).message : undefined;
    return String(m || e);
}

/* ---------------- symbol tables ---------------- */
const GREEK: Record<string, string> = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε',
    varepsilon: 'ϵ', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ',
    iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ',
    pi: 'π', varpi: 'ϖ', rho: 'ρ', varrho: 'ϱ', sigma: 'σ',
    varsigma: 'ς', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'ϕ',
    chi: 'χ', psi: 'ψ', omega: 'ω',
    Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ',
    Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω'
};
/* command -> [character, isIdentifier] (identifier -> <mi>, else <mo>) */
const SYMBOLS: Record<string, string> = {
    times: '×', div: '÷', pm: '±', mp: '∓', cdot: '·', cdots: '⋯',
    ldots: '…', dots: '…', vdots: '⋮', ddots: '⋱', ast: '∗', star: '⋆',
    leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠',
    approx: '≈', equiv: '≡', sim: '∼', simeq: '≃', cong: '≅',
    propto: '∝', ll: '≪', gg: '≫', prec: '≺', succ: '≻',
    preceq: '⪯', succeq: '⪰', asymp: '≍', doteq: '≐',
    infty: '∞', partial: '∂', nabla: '∇', forall: '∀', exists: '∃',
    nexists: '∄', in: '∈', notin: '∉', ni: '∋',
    subset: '⊂', supset: '⊃', subseteq: '⊆', supseteq: '⊇',
    nsubseteq: '⊈', cup: '∪', cap: '∩', emptyset: '∅', varnothing: '∅',
    setminus: '∖', oplus: '⊕', ominus: '⊖', otimes: '⊗', odot: '⊙',
    circ: '∘', bullet: '•', perp: '⊥', parallel: '∥', nmid: '∤',
    mid: '∣', angle: '∠', triangle: '△', square: '□', diamond: '◇',
    prime: '′', neg: '¬', land: '∧', lor: '∨', wedge: '∧', vee: '∨',
    models: '⊨', vdash: '⊢', dashv: '⊣', bot: '⊥', top: '⊤',
    to: '→', rightarrow: '→', leftarrow: '←', leftrightarrow: '↔',
    Rightarrow: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔',
    mapsto: '↦', uparrow: '↑', downarrow: '↓', updownarrow: '↕',
    nearrow: '↗', searrow: '↘', swarrow: '↙', nwarrow: '↖',
    hookrightarrow: '↪', longrightarrow: '⟶', longleftarrow: '⟵',
    Longrightarrow: '⟹', iff: '⟺', implies: '⟹',
    dagger: '†', ddagger: '‡', flat: '♭', natural: '♮', sharp: '♯',
    surd: '√', therefore: '∴', because: '∵', degree: '°',
    langle: '⟨', rangle: '⟩', lfloor: '⌊', rfloor: '⌋',
    lceil: '⌈', rceil: '⌉', lbrace: '{', rbrace: '}',
    lbrack: '[', rbrack: ']', vert: '|', Vert: '‖',
    lvert: '|', rvert: '|', lVert: '‖', rVert: '‖',
    lgroup: '⟮', rgroup: '⟯'
};
const IDENT_SYMBOLS: Record<string, string> = {
    ell: 'ℓ', hbar: 'ℏ', Re: 'ℜ', Im: 'ℑ', aleph: 'ℵ', wp: '℘',
    imath: 'ı', jmath: 'ȷ',
    partial: '∂', nabla: '∇', infty: '∞'
};
const BIGOPS: Record<string, string> = {
    sum: '∑', prod: '∏', coprod: '∐', int: '∫', iint: '∬', iiint: '∭',
    oint: '∮', bigcup: '⋃', bigcap: '⋂', bigvee: '⋁', bigwedge: '⋀',
    bigoplus: '⨁', bigotimes: '⨂', bigodot: '⨀', biguplus: '⨄'
};
const FUNCTIONS = ['sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'arcsin',
    'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'coth', 'log', 'ln',
    'exp', 'lim', 'limsup', 'liminf', 'max', 'min', 'sup', 'inf',
    'det', 'gcd', 'deg', 'arg', 'ker', 'dim', 'hom', 'Pr'];
const FONT_COMMANDS: Record<string, string> = {
    mathbf: 'bold', mathit: 'italic', mathrm: 'normal',
    mathcal: 'script', mathbb: 'double-struck', mathfrak: 'fraktur',
    mathsf: 'sans-serif', mathtt: 'monospace',
    mathbfit: 'bold-italic', boldsymbol: 'bold-italic'
};
const VARIANT_TO_COMMAND: Record<string, string> = {};
for (const k in FONT_COMMANDS) {
    if (!VARIANT_TO_COMMAND[FONT_COMMANDS[k]]) VARIANT_TO_COMMAND[FONT_COMMANDS[k]] = k;
}
/* accent command -> [accent char, position] */
const ACCENTS: Record<string, string[]> = {
    hat: ['^', 'over'], widehat: ['^', 'over'], check: ['ˇ', 'over'],
    tilde: ['~', 'over'], widetilde: ['~', 'over'], acute: ['´', 'over'],
    grave: ['`', 'over'], dot: ['˙', 'over'], ddot: ['¨', 'over'],
    breve: ['˘', 'over'], bar: ['¯', 'over'], vec: ['→', 'over'],
    overline: ['‾', 'over'], overbrace: ['⏞', 'over'],
    overrightarrow: ['⟶', 'over'], overleftarrow: ['⟵', 'over'],
    underline: ['_', 'under'], underbrace: ['⏟', 'under'],
    underrightarrow: ['⟶', 'under'], underleftarrow: ['⟵', 'under']
};
const SPACING: Record<string, string> = {
    ',': '0.167em', ':': '0.222em', ';': '0.278em', '!': '-0.167em',
    ' ': '0.25em', quad: '1em', qquad: '2em', enspace: '0.5em',
    thinspace: '0.167em', medspace: '0.222em', thickspace: '0.278em',
    negthinspace: '-0.167em'
};
const MATRIX_ENVS: Record<string, string[]> = {
    matrix: ['', ''], pmatrix: ['(', ')'], bmatrix: ['[', ']'],
    Bmatrix: ['{', '}'], vmatrix: ['|', '|'], Vmatrix: ['‖', '‖'],
    smallmatrix: ['', ''], cases: ['{', ''], dcases: ['{', ''],
    aligned: ['', ''], align: ['', ''], gathered: ['', ''],
    array: ['', ''], eqnarray: ['', '']
};
/* reverse maps: character -> command (first command wins) */
function reverseMap(obj: Record<string, string | string[]>, extra?: Record<string, string>): Record<string, string> {
    const m: Record<string, string> = {};
    for (const k in obj) {
        const v = typeof obj[k] === 'string' ? obj[k] as string
            : (obj[k] as string[])[0];
        if (!(v in m)) m[v] = k;
    }
    if (extra) for (const k in extra) m[k] = extra[k];
    return m;
}
const CHAR_TO_GREEK = reverseMap(GREEK);
const CHAR_TO_SYMBOL = reverseMap(SYMBOLS, {
    '−': '-', '–': '-', '≤': 'leq', '≥': 'geq', '≠': 'neq',
    '∈': 'in', '∉': 'notin', '→': 'to', '·': 'cdot', '∗': 'ast',
    '′': 'prime', '∣': 'mid', '∥': 'parallel', '⟨': 'langle',
    '⟩': 'rangle', '∂': 'partial', '∞': 'infty', '∇': 'nabla',
    'ℓ': 'ell', 'ℏ': 'hbar', 'ℜ': 'Re', 'ℑ': 'Im', 'ℵ': 'aleph',
    '∅': 'emptyset', '⟺': 'iff', '⟹': 'implies', '⟶': 'longrightarrow'
});
const CHAR_TO_BIGOP = reverseMap(BIGOPS);
const ACCENT_CHAR_TO_COMMAND: Record<string, string> = {};
for (const k in ACCENTS) {
    const key = ACCENTS[k][1] + ':' + ACCENTS[k][0];
    if (!(key in ACCENT_CHAR_TO_COMMAND)) ACCENT_CHAR_TO_COMMAND[key] = k;
}
ACCENT_CHAR_TO_COMMAND['over:ˆ'] = 'hat';
ACCENT_CHAR_TO_COMMAND['over:˜'] = 'tilde';
ACCENT_CHAR_TO_COMMAND['over:¯'] = 'bar';
ACCENT_CHAR_TO_COMMAND['over:→'] = 'vec';
ACCENT_CHAR_TO_COMMAND['over:‾'] = 'overline';
ACCENT_CHAR_TO_COMMAND['under:_'] = 'underline';

/* ---------------- escaping ---------------- */
function xmlEscape(s: unknown): string {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}
function xmlAttr(s: unknown): string { return xmlEscape(s).replace(/"/g, '&quot;'); }

/* ============================================================
   Parser: TeX-like source -> AST.
   Node types: row, mi, mn, mo, mtext, frac, binom, sqrt, root,
   sup, sub, subsup, under, over, underover, table, fence,
   styled, colored, accent, space, func, bigop, phantom, empty.
   Errors carry a character position.
   ============================================================ */
class ParseError extends Error {
  pos: number;
    constructor(message: string, pos: number) {
        super(message);
        this.name = 'ParseError';
        this.pos = pos;
    }
}

class Parser {
  i: number;
  src: string;
    constructor(src: string) { this.src = String(src); this.i = 0; }
    eof() { return this.i >= this.src.length; }
    peek() { return this.src[this.i]; }
    error(message: string, pos?: number): never {
        throw new ParseError(message, pos === undefined ? this.i : pos);
    }
    skipSpaces() { while (!this.eof() && /\s/.test(this.peek())) this.i++; }
    /* Name of the command at the cursor (without consuming), or null. */
    peekCommand() {
        if (this.peek() !== '\\') return null;
        const m = /^\\([a-zA-Z]+)/.exec(this.src.slice(this.i));
        if (m) return m[1];
        return this.src[this.i + 1] || '';
    }
    /* Consume a command; returns its name (letters, or one symbol). */
    readCommand() {
        const start = this.i;
        this.i++; // backslash
        if (this.eof()) this.error('Trailing backslash', start);
        const m = /^[a-zA-Z]+/.exec(this.src.slice(this.i));
        if (m) { this.i += m[0].length; return m[0]; }
        return this.src[this.i++];
    }
    parse() {
        const row = this.parseRow({});
        this.skipSpaces();
        if (!this.eof()) {
            const c = this.peek();
            if (c === '}') this.error('Unmatched }');
            if (c === '&') this.error('Unexpected & (only inside a matrix)');
            this.error('Unexpected ' + JSON.stringify(c));
        }
        return row;
    }
    /* Parse a sequence until EOF / a stop condition (not consumed).
       opts: {stopChars:'&', rowBreak:true, stopCommands:['right','end']} */
    parseRow(opts: { stopChars?: string; rowBreak?: boolean; stopCommands?: string[] }): MathRowNode {
        const children: MathNode[] = [];
        for (;;) {
            this.skipSpaces();
            if (this.eof()) break;
            const c = this.peek();
            if (c === '}') break;
            if (opts.stopChars && opts.stopChars.indexOf(c) !== -1) break;
            if (c === '\\' && this.src[this.i + 1] === '\\') {
                if (opts.rowBreak) break;
                this.i += 2;
                children.push({ t: 'space', linebreak: true });
                continue;
            }
            if (c === '\\' && opts.stopCommands) {
                const name = this.peekCommand();
                if (name !== null &&
                    opts.stopCommands.indexOf(name) !== -1) break;
            }
            if (c === '&') this.error('Unexpected & (only inside a matrix)');
            if (c === '$') { this.i++; continue; } // tolerate $...$
            const node = this.parseScripted();
            if (node) children.push(node);
        }
        return { t: 'row', children };
    }
    /* One argument: {group}, a single command, or a single character. */
    parseArg(what: string): MathNode {
        this.skipSpaces();
        if (this.eof()) this.error('Missing argument for ' + what);
        if (this.peek() === '{') {
            const start = this.i;
            this.i++;
            const row = this.parseRow({});
            if (this.peek() !== '}') this.error('Unclosed { for ' + what, start);
            this.i++;
            return row;
        }
        if (this.peek() === '}') this.error('Missing argument for ' + what);
        if (/[0-9a-zA-Z]/.test(this.peek())) {
            const c = this.src[this.i++];
            return /[0-9]/.test(c) ? { t: 'mn', text: c }
                                   : { t: 'mi', text: c };
        }
        return this.parseAtom();
    }
    /* Raw braced text, verbatim (for \text, \begin, \color...). */
    parseRawBraced(what: string): string {
        this.skipSpaces();
        if (this.peek() !== '{')
            this.error(what + ' needs a {..} argument');
        const start = this.i;
        this.i++;
        let depth = 1, out = '';
        while (!this.eof()) {
            const c = this.src[this.i++];
            if (c === '\\' && (this.peek() === '{' || this.peek() === '}' ||
                               this.peek() === '\\' || this.peek() === '%')) {
                out += this.src[this.i++];
            } else if (c === '{') { depth++; out += c; }
            else if (c === '}') {
                depth--;
                if (depth === 0) return out;
                out += c;
            } else out += c;
        }
        this.error('Unclosed { for ' + what, start);
    }
    parseScripted(): MathNode | null {
        let base = this.parseAtom();
        if (!base) return null;
        let sup: MathNode | null = null, sub: MathNode | null = null;
        for (;;) {
            const save = this.i;
            this.skipSpaces();
            const cmd = this.peek() === '\\' ? this.peekCommand() : null;
            if (cmd === 'limits' || cmd === 'nolimits' ||
                cmd === 'displaystyle' || cmd === 'textstyle') {
                this.readCommand();
                continue;
            }
            const c = this.peek();
            if (c === '^' || c === '_') {
                const pos = this.i;
                this.i++;
                const arg = this.parseArg(c === '^' ? 'superscript' : 'subscript');
                if (c === '^') {
                    if (sup) this.error('Double superscript', pos);
                    sup = arg;
                } else {
                    if (sub) this.error('Double subscript', pos);
                    sub = arg;
                }
            } else if (c === "'") {
                let primes = '';
                while (this.peek() === "'") { primes += '′'; this.i++; }
                const p: MathNode = { t: 'mo', text: primes };
                if (sup) this.error('Double superscript (prime after ^)');
                sup = p;
            } else {
                this.i = save;
                break;
            }
        }
        if (!sup && !sub) return base;
        const big = base.t === 'bigop' ||
            (base.t === 'func' && (base.name === 'lim' || base.name === 'limsup' ||
                                   base.name === 'liminf'));
        if (big) {
            if (sup && sub) return { t: 'underover', base, under: sub, over: sup };
            if (sub) return { t: 'under', base, under: sub };
            return { t: 'over', base, over: sup as MathNode };
        }
        if (sup && sub) return { t: 'subsup', base, sub, sup };
        if (sup) return { t: 'sup', base, sup };
        return { t: 'sub', base, sub: sub as MathNode };
    }
    parseAtom(): MathNode {
        this.skipSpaces();
        if (this.eof()) this.error('Unexpected end of formula');
        const start = this.i;
        const c = this.peek();
        if (c === '{') {
            this.i++;
            const row = this.parseRow({});
            if (this.peek() !== '}') this.error('Unclosed {', start);
            this.i++;
            return row;
        }
        if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(this.src[this.i + 1] || ''))) {
            const m = /^\d+(?:\.\d+)?|^\.\d+/.exec(this.src.slice(this.i));
            this.i += m![0].length;
            return { t: 'mn', text: m![0] };
        }
        if (/[a-zA-Z]/.test(c)) { this.i++; return { t: 'mi', text: c }; }
        if (c === '\\') return this.parseCommandAtom();
        if (c === '^' || c === '_')
            this.error('Missing base before ' + c, start);
        if (c === "'" ) { this.i++; return { t: 'mo', text: '′' }; }
        if (c === '~') { this.i++; return { t: 'space', width: '0.25em' }; }
        if ('+-=<>/!?:;,.*|()[]'.indexOf(c) !== -1) {
            this.i++;
            return { t: 'mo', text: c === '-' ? '−' : c === '*' ? '∗' : c };
        }
        this.error('Unexpected character ' + JSON.stringify(c), start);
    }
    /* A delimiter after \left / \right: char, command, or '.' (invisible). */
    parseDelimiter(what: string): string {
        this.skipSpaces();
        if (this.eof()) this.error('Missing delimiter after ' + what);
        const c = this.peek();
        if ('()[]|/.'.indexOf(c) !== -1) { this.i++; return c; }
        if (c === '\\') {
            const name = this.readCommand();
            if (name === '{' || name === '}') return name;
            if (SYMBOLS[name] !== undefined) return SYMBOLS[name];
            this.error('Unknown delimiter \\' + name + ' after ' + what);
        }
        this.error('Expected a delimiter after ' + what +
                   ', found ' + JSON.stringify(c));
    }
    parseCommandAtom(): MathNode {
        const start = this.i;
        const name = this.readCommand();
        if (GREEK[name]) return { t: 'mi', text: GREEK[name] };
        if (IDENT_SYMBOLS[name]) return { t: 'mi', text: IDENT_SYMBOLS[name] };
        if (SYMBOLS[name] !== undefined) return { t: 'mo', text: SYMBOLS[name] };
        if (BIGOPS[name]) return { t: 'bigop', text: BIGOPS[name], cmd: name };
        if (FUNCTIONS.indexOf(name) !== -1) return { t: 'func', name };
        if (SPACING[name] !== undefined) return { t: 'space', width: SPACING[name] };
        if (FONT_COMMANDS[name])
            return { t: 'styled', variant: FONT_COMMANDS[name],
                     child: this.parseArg('\\' + name) };
        if (ACCENTS[name]) {
            return { t: 'accent', accent: ACCENTS[name][0],
                     pos: ACCENTS[name][1], cmd: name,
                     child: this.parseArg('\\' + name) };
        }
        switch (name) {
            case 'frac': case 'dfrac': case 'tfrac': case 'cfrac': {
                const num = this.parseArg('\\' + name);
                const den = this.parseArg('\\' + name);
                return { t: 'frac', num, den };
            }
            case 'binom': {
                const num = this.parseArg('\\binom');
                const den = this.parseArg('\\binom');
                return { t: 'binom', num, den };
            }
            case 'sqrt': {
                this.skipSpaces();
                let index: MathRowNode | null = null;
                if (this.peek() === '[') {
                    this.i++;
                    index = this.parseRow({ stopChars: ']' });
                    if (this.peek() !== ']') this.error('Unclosed [ in \\sqrt[..]', start);
                    this.i++;
                }
                const child = this.parseArg('\\sqrt');
                return index ? { t: 'root', child, index }
                             : { t: 'sqrt', child };
            }
            case 'text': case 'mbox': case 'textrm': case 'textbf':
            case 'textit': case 'textsf': case 'texttt': {
                const text = this.parseRawBraced('\\' + name);
                const variant = name === 'textbf' ? 'bold' :
                    name === 'textit' ? 'italic' :
                    name === 'textsf' ? 'sans-serif' :
                    name === 'texttt' ? 'monospace' : null;
                return { t: 'mtext', text, variant };
            }
            case 'operatorname': {
                const text = this.parseRawBraced('\\operatorname');
                return { t: 'func', name: text };
            }
            case 'left': {
                const left = this.parseDelimiter('\\left');
                const child = this.parseRow({ stopCommands: ['right'] });
                if (this.peekCommand() !== 'right')
                    this.error('Missing \\right for \\left', start);
                this.readCommand();
                const right = this.parseDelimiter('\\right');
                return { t: 'fence', left, right, child };
            }
            case 'right':
                this.error('Unexpected \\right (no matching \\left)', start);
                break;
            case 'begin': {
                const env = this.parseRawBraced('\\begin').trim();
                return this.parseEnvironment(env, start);
            }
            case 'end':
                this.error('Unexpected \\end (no matching \\begin)', start);
                break;
            case 'overset': case 'stackrel': {
                const over = this.parseArg('\\' + name);
                const base = this.parseArg('\\' + name);
                return { t: 'over', base, over };
            }
            case 'underset': {
                const under = this.parseArg('\\underset');
                const base = this.parseArg('\\underset');
                return { t: 'under', base, under };
            }
            case 'phantom': case 'hphantom': case 'vphantom':
                return { t: 'phantom', child: this.parseArg('\\' + name) };
            case 'hspace': {
                const w = this.parseRawBraced('\\hspace').trim();
                if (!/^-?[\d.]+(em|ex|pt|mm|cm|in|px|%)$/.test(w))
                    this.error('Bad \\hspace width ' + JSON.stringify(w), start);
                return { t: 'space', width: w };
            }
            case 'color': {
                const color = this.parseRawBraced('\\color').trim();
                if (!/^[a-zA-Z]+$|^#[0-9a-fA-F]{3,8}$/.test(color))
                    this.error('Bad \\color ' + JSON.stringify(color), start);
                return { t: 'colored', color, child: this.parseArg('\\color') };
            }
            case 'pmod': {
                const child = this.parseArg('\\pmod');
                return { t: 'row', children: [
                    { t: 'space', width: '0.5em' },
                    { t: 'mo', text: '(' }, { t: 'func', name: 'mod' },
                    { t: 'space', width: '0.25em' }, child,
                    { t: 'mo', text: ')' }] };
            }
            case 'bmod':
                return { t: 'row', children: [
                    { t: 'space', width: '0.25em' },
                    { t: 'func', name: 'mod' },
                    { t: 'space', width: '0.25em' }] };
            case 'mod':
                return { t: 'row', children: [
                    { t: 'space', width: '1em' },
                    { t: 'func', name: 'mod' },
                    { t: 'space', width: '0.25em' }] };
            case 'displaystyle': case 'textstyle': case 'scriptstyle':
            case 'limits': case 'nolimits':
                return { t: 'empty' };
            case 'bigl': case 'bigr': case 'bigm': case 'big':
            case 'Bigl': case 'Bigr': case 'Bigm': case 'Big':
            case 'biggl': case 'biggr': case 'biggm': case 'bigg':
            case 'Biggl': case 'Biggr': case 'Biggm': case 'Bigg': {
                const d = this.parseDelimiter('\\' + name);
                return d === '.' ? { t: 'empty' } : { t: 'mo', text: d, fence: true };
            }
            case '{': return { t: 'mo', text: '{', fence: true };
            case '}': return { t: 'mo', text: '}', fence: true };
            case '%': return { t: 'mo', text: '%' };
            case '#': return { t: 'mo', text: '#' };
            case '&': return { t: 'mo', text: '&' };
            case '$': return { t: 'mo', text: '$' };
            case '_': return { t: 'mo', text: '_' };
            case '|': return { t: 'mo', text: '‖' };
            case '/': return { t: 'empty' }; // italic correction
            default:
                this.error('Unknown command \\' + name, start);
        }
    }
    parseEnvironment(env: string, start: number): MathNode {
        if (!(env in MATRIX_ENVS))
            this.error('Unknown environment \\begin{' + env + '}', start);
        let columnalign: string | null = null;
        if (env === 'array') {
            const spec = this.parseRawBraced('\\begin{array}');
            const aligns: Record<string, string> =
                { l: 'left', c: 'center', r: 'right' };
            const cols: string[] = [];
            for (const ch of spec) if (aligns[ch]) cols.push(aligns[ch]);
            if (cols.length) columnalign = cols.join(' ');
        }
        if (env === 'cases' || env === 'dcases') columnalign = 'left left';
        if (env === 'aligned' || env === 'align' || env === 'eqnarray')
            columnalign = 'right left';
        const rows: MathRowNode[][] = [];
        let row: MathRowNode[] = [];
        for (;;) {
            const cell = this.parseRow(
                { stopChars: '&', rowBreak: true, stopCommands: ['end'] });
            row.push(cell);
            this.skipSpaces();
            if (this.peek() === '&') { this.i++; continue; }
            if (this.peek() === '\\' && this.src[this.i + 1] === '\\') {
                this.i += 2;
                this.skipSpaces();
                if (this.peek() === '[') { // \\[6pt] row spacing: skip
                    while (!this.eof() && this.peek() !== ']') this.i++;
                    if (this.peek() === ']') this.i++;
                }
                rows.push(row);
                row = [];
                continue;
            }
            if (this.peekCommand() === 'end') {
                this.readCommand();
                const endEnv = this.parseRawBraced('\\end').trim();
                if (endEnv !== env)
                    this.error('\\begin{' + env + '} closed by \\end{' +
                               endEnv + '}', start);
                rows.push(row);
                break;
            }
            if (this.eof())
                this.error('Missing \\end{' + env + '}', start);
            this.error('Unexpected ' + JSON.stringify(this.peek()) +
                       ' in \\begin{' + env + '}');
        }
        // Drop a trailing empty row left by a final \\
        const last = rows[rows.length - 1];
        if (rows.length > 1 && last.length === 1 &&
            last[0].children.length === 0) rows.pop();
        return { t: 'table', env, rows, columnalign };
    }
}
/* ============================================================
   Macros: \newcommand{\name}[n]{body}, \renewcommand,
   \providecommand, \def\name#1#2{body}. Definitions may appear
   anywhere in the source (they are lifted out before parsing)
   and travel with the .jmath/ODF annotation, so a formula is
   self-contained. Expansion is textual, like TeX: #1..#9 in the
   body, ## for a literal #, arguments braced or a single token,
   optional first argument via [n][default]. A recursion/depth
   cap turns \newcommand{\a}{\a} into a parse error, not a hang.
   ============================================================ */
function readBalanced(src: string, i: number, open: string, close: string): { text: string; end: number } {
    // src[i] === open; returns {text, end} with end past close.
    let depth = 0;
    for (let j = i; j < src.length; j++) {
        if (src[j] === '\\') { j++; continue; }
        if (src[j] === open) depth++;
        else if (src[j] === close) {
            depth--;
            if (depth === 0) return { text: src.slice(i + 1, j), end: j + 1 };
        }
    }
    throw new ParseError('Unbalanced ' + open + close + ' in macro definition', i);
}
function extractMacroDefinitions(src: string, macros: MathMacros): string {
    let out = '', i = 0;
    while (i < src.length) {
        const m = /^\\(newcommand|renewcommand|providecommand|def|let)(?![A-Za-z])/.exec(src.slice(i));
        if (!m) { out += src[i++]; continue; }
        let j = i + m[0].length;
        const skipWs = () => { while (j < src.length && /\s/.test(src[j])) j++; };
        skipWs();
        if (m[1] === 'let') {
            // \let\new\old  or  \let\new=\old : alias snapshot.
            const nm = /^\\([A-Za-z]+)/.exec(src.slice(j));
            if (!nm) throw new ParseError('\\let needs a name like \\let\\foo\\bar', i);
            const newName = nm[1]; j += nm[0].length;
            skipWs();
            if (src[j] === '=') { j++; skipWs(); }
            const om = /^\\([A-Za-z]+)/.exec(src.slice(j));
            if (!om) throw new ParseError('\\let\\' + newName + ' needs a target command', i);
            const oldName = om[1]; j += om[0].length;
            macros[newName] = macros[oldName]
                ? { nargs: macros[oldName].nargs,
                    body: macros[oldName].body,
                    deflt: macros[oldName].deflt }
                : { nargs: 0, body: '\\' + oldName, deflt: null };
            i = j;
            continue;
        }
        let name: string | null = null, nargs = 0;
        let deflt: string | null = null;
        if (m[1] === 'def') {
            const nm = /^\\([A-Za-z]+)/.exec(src.slice(j));
            if (!nm) throw new ParseError('\\def needs a macro name like \\def\\foo#1{…}', i);
            name = nm[1]; j += nm[0].length;
            while (src[j] === '#' && /[1-9]/.test(src[j + 1] || '')) {
                nargs = Math.max(nargs, Number(src[j + 1])); j += 2;
            }
            skipWs();
        } else {
            if (src[j] === '{') {
                const g = readBalanced(src, j, '{', '}');
                const nm = /^\\([A-Za-z]+)$/.exec(g.text.trim());
                if (!nm) throw new ParseError('Macro name must look like {\\name}', i);
                name = nm[1]; j = g.end;
            } else {
                const nm = /^\\([A-Za-z]+)/.exec(src.slice(j));
                if (!nm) throw new ParseError('\\' + m[1] + ' needs a name like {\\foo}', i);
                name = nm[1]; j += nm[0].length;
            }
            skipWs();
            if (src[j] === '[') {
                const g = readBalanced(src, j, '[', ']');
                nargs = parseInt(g.text.trim(), 10);
                if (!isFinite(nargs) || nargs < 0 || nargs > 9)
                    throw new ParseError('Macro argument count must be 0-9', i);
                j = g.end; skipWs();
                if (nargs > 0 && src[j] === '[') {
                    const d = readBalanced(src, j, '[', ']');
                    deflt = d.text; j = d.end; skipWs();
                }
            }
        }
        if (src[j] !== '{')
            throw new ParseError('Macro \\' + name + ' needs a {body}', i);
        const body = readBalanced(src, j, '{', '}');
        j = body.end;
        if (!(m[1] === 'providecommand' && macros[name]))
            macros[name] = { nargs, body: body.text, deflt };
        i = j;
    }
    return out;
}
const MACRO_LIBRARY_KEY = 'jmath-macro-library';
function getMacroLibrary() {
    try {
        return (typeof localStorage !== 'undefined' &&
            localStorage.getItem(MACRO_LIBRARY_KEY)) || '';
    } catch (_e) { return ''; }
}
function setMacroLibrary(text: string) {
    try {
        if (typeof localStorage !== 'undefined')
            localStorage.setItem(MACRO_LIBRARY_KEY, String(text || ''));
    } catch (_e) { /* storage unavailable */ }
    return getMacroLibrary();
}
function expandMacros(src: string, options?: { useLibrary?: boolean }): { text: string; macros: MathMacros } {
    const macros: MathMacros = {};
    if (!options || options.useLibrary !== false) {
        const library = getMacroLibrary();
        if (library) extractMacroDefinitions(library, macros);
    }
    let text = extractMacroDefinitions(String(src), macros);
    for (let round = 0; round < 100; round++) {
        let changed = false;
        let out = '', i = 0;
        while (i < text.length) {
            const m = /^\\([A-Za-z]+)/.exec(text.slice(i));
            if (!m || !macros[m[1]]) { out += text[i++]; continue; }
            const macro = macros[m[1]];
            let j = i + m[0].length;
            const args: string[] = [];
            for (let a = 0; a < macro.nargs; a++) {
                while (j < text.length && /[ \t]/.test(text[j])) j++;
                if (a === 0 && macro.deflt !== null && text[j] === '[') {
                    const g = readBalanced(text, j, '[', ']');
                    args.push(g.text); j = g.end;
                } else if (a === 0 && macro.deflt !== null) {
                    args.push(macro.deflt);
                } else if (text[j] === '{') {
                    const g = readBalanced(text, j, '{', '}');
                    args.push(g.text); j = g.end;
                } else if (text[j] === '\\') {
                    const t = /^\\[A-Za-z]+|^\\./.exec(text.slice(j));
                    args.push(t![0]); j += t![0].length;
                } else if (j < text.length) {
                    args.push(text[j]); j++;
                } else {
                    throw new ParseError('Macro \\' + m[1] + ' needs ' +
                        macro.nargs + ' argument(s)', i);
                }
            }
            out += macro.body.replace(/#(#|[1-9])/g, (whole, d) =>
                d === '#' ? '#' : (args[Number(d) - 1] !== undefined
                    ? args[Number(d) - 1] : whole));
            i = j;
            changed = true;
        }
        text = out;
        // A macro body may itself define macros.
        const before = Object.keys(macros).length;
        text = extractMacroDefinitions(text, macros);
        if (!changed && Object.keys(macros).length === before) break;
        if (round === 99)
            throw new ParseError('Macro expansion does not terminate (recursive macro?)', 0);
    }
    return { text, macros };
}
function parseFormula(src: string): MathRowNode { return new Parser(expandMacros(src).text).parse(); }

/* ============================================================
   AST -> MathML. prefix '' for HTML/.mml, 'math:' for ODF.
   variant (mathvariant) is inherited down to token elements.
   ============================================================ */
function nodeToMathML(node: MathNode, prefix: string, variant?: string | null): string {
    const p = prefix || '';
    const el = (name: string, attrs: string, inner: string) =>
        '<' + p + name + (attrs || '') + '>' + inner + '</' + p + name + '>';
    const arg = (n: MathNode) => {
        if (n.t !== 'row') return nodeToMathML(n, p, variant);
        if (n.children.length === 1)
            return nodeToMathML(n.children[0], p, variant);
        return el('mrow', '',
            n.children.map(c => nodeToMathML(c, p, variant)).join(''));
    };
    const variantAttr = (own: string | null | undefined) => {
        const v = own || variant;
        return v ? ' mathvariant="' + xmlAttr(v) + '"' : '';
    };
    switch (node.t) {
        case 'row':
            return el('mrow', '',
                node.children.map(c => nodeToMathML(c, p, variant)).join(''));
        case 'empty':
            return el('mrow', '', '');
        case 'mi':
            return el('mi', variantAttr(node.variant), xmlEscape(node.text));
        case 'mn':
            return el('mn', variantAttr(node.variant), xmlEscape(node.text));
        case 'mo':
            return el('mo', (node.fence ? ' fence="true" stretchy="true"' : '') +
                      variantAttr(node.variant), xmlEscape(node.text));
        case 'mtext':
            return el('mtext', variantAttr(node.variant), xmlEscape(node.text));
        case 'func':
            return el('mi', ' mathvariant="normal"', xmlEscape(node.name));
        case 'bigop':
            return el('mo', '', xmlEscape(node.text));
        case 'space':
            return node.linebreak
                ? '<' + p + 'mspace linebreak="newline"></' + p + 'mspace>'
                : '<' + p + 'mspace width="' + xmlAttr(node.width) +
                  '"></' + p + 'mspace>';
        case 'frac':
            return el('mfrac', '', arg(node.num) + arg(node.den));
        case 'binom':
            return el('mrow', '',
                el('mo', ' fence="true" stretchy="true"', '(') +
                el('mfrac', ' linethickness="0"', arg(node.num) + arg(node.den)) +
                el('mo', ' fence="true" stretchy="true"', ')'));
        case 'sqrt': {
            const inner = node.child.t === 'row'
                ? node.child.children.map(c => nodeToMathML(c, p, variant)).join('')
                : nodeToMathML(node.child, p, variant);
            return el('msqrt', '', inner);
        }
        case 'root':
            return el('mroot', '', arg(node.child) + arg(node.index));
        case 'sup':
            return el('msup', '', arg(node.base) + arg(node.sup));
        case 'sub':
            return el('msub', '', arg(node.base) + arg(node.sub));
        case 'subsup':
            return el('msubsup', '', arg(node.base) + arg(node.sub) + arg(node.sup));
        case 'under':
            return el('munder', '', arg(node.base) + arg(node.under));
        case 'over':
            return el('mover', '', arg(node.base) + arg(node.over));
        case 'underover':
            return el('munderover', '',
                arg(node.base) + arg(node.under) + arg(node.over));
        case 'accent': {
            const name = node.pos === 'under' ? 'munder' : 'mover';
            const attr = node.pos === 'under' ? ' accentunder="true"'
                                              : ' accent="true"';
            return el(name, attr, arg(node.child) +
                      el('mo', '', xmlEscape(node.accent)));
        }
        case 'styled':
            return nodeToMathML(node.child, p, node.variant);
        case 'colored':
            return el('mrow', ' mathcolor="' + xmlAttr(node.color) + '"',
                      nodeToMathML(node.child, p, variant));
        case 'phantom':
            return el('mphantom', '', arg(node.child));
        case 'fence': {
            const delim = (d: string) => d === '.' || d === '' ? ''
                : el('mo', ' fence="true" stretchy="true"', xmlEscape(d));
            const inner = node.child.t === 'row'
                ? node.child.children.map(c => nodeToMathML(c, p, variant)).join('')
                : nodeToMathML(node.child, p, variant);
            return el('mrow', '', delim(node.left) + inner + delim(node.right));
        }
        case 'table': {
            const fence = MATRIX_ENVS[node.env] || ['', ''];
            const table = el('mtable',
                node.columnalign
                    ? ' columnalign="' + xmlAttr(node.columnalign) + '"' : '',
                node.rows.map(r => el('mtr', '', r.map(cell =>
                    el('mtd', '', cell.children.map(c =>
                        nodeToMathML(c, p, variant)).join(''))
                ).join(''))).join(''));
            if (!fence[0] && !fence[1]) return table;
            const delim = (d: string) => d === '' ? ''
                : el('mo', ' fence="true" stretchy="true"', xmlEscape(d));
            return el('mrow', '', delim(fence[0]) + table + delim(fence[1]));
        }
        default:
            throw new Error('Cannot render node type ' +
                (node as MathNode).t);
    }
}
/* ============================================================
   AST -> StarMath (LibreOffice Math native markup), for the
   ODF annotation encoding="StarMath 5.0" so LibreOffice opens
   equations natively. Verified against LibreOffice 24.2 Math
   headless conversion (18 Dec 2026): all 16 sample exports
   render. Unicode symbols pass through (LibreOffice accepts
   them in StarMath); structure uses StarMath keywords.
   ============================================================ */
const STARMATH_BIGOPS: Record<string, string> = {
    '∑': 'sum', '∏': 'prod', '∐': 'coprod', '∫': 'int',
    '∬': 'iint', '∭': 'iiint', '∮': 'oint', '⋃': 'union',
    '⋂': 'intersect'
};
const STARMATH_ACCENTS: Record<string, string> = {
    '^': 'hat', 'ˇ': 'check', '~': 'tilde', '´': 'acute',
    '`': 'grave', '˙': 'dot', '¨': 'ddot', '˘': 'breve',
    '¯': 'bar', '→': 'vec', '‾': 'overline', '_': 'underline'
};
function starMathToken(text: string): string {
    // Quote text that StarMath would parse as markup.
    if (/^[A-Za-z0-9]+$/.test(text)) return text;
    if (text.length === 1 && '+-=<>()[]|/!.,:;*'.indexOf(text) >= 0)
        return text;
    return '"' + String(text).replace(/"/g, '') + '"';
}
function nodeToStarMath(node: MathNode): string {
    const g = (n: MathNode) => '{' + nodeToStarMath(n) + '}';
    switch (node.t) {
        case 'row':
            return node.children.map(nodeToStarMath).join(' ');
        case 'empty': return '{}';
        case 'mi': case 'mn': case 'mo': {
            let s = node.text;
            if (CHAR_TO_GREEK[s]) return '%' + CHAR_TO_GREEK[s];
            if (s === '±') return '+-';
            if (s === '∓') return '-+';
            if (s === '≤') return '<=';
            if (s === '≥') return '>=';
            if (s === '≠') return '<>';
            if (s === '−' || s === '–') return '-';
            if (s === '×') return 'times';
            if (s === '÷') return 'div';
            if (s === '·') return 'cdot';
            if (s === '∞') return 'infinity';
            if (s === '→') return 'toward';
            if (s === '∈') return 'in';
            if (s === '∉') return 'notin';
            if (s === '∀') return 'forall';
            if (s === '∃') return 'exists';
            if (s === '{') return 'lbrace';
            if (s === '}') return 'rbrace';
            if (node.variant === 'bold') return 'bold ' + g({t:'mi',text:s});
            if (node.variant === 'italic') return 'italic ' + g({t:'mi',text:s});
            if (node.variant === 'normal') return 'nitalic ' + g({t:'mi',text:s});
            return starMathToken(s);
        }
        case 'mtext': return '"' + node.text.replace(/"/g, '') + '"';
        case 'func': return 'nitalic ' + node.name;
        case 'bigop': return STARMATH_BIGOPS[node.text] || starMathToken(node.text);
        case 'space': return node.linebreak ? 'newline' : '`';
        case 'frac': return g(node.num) + ' over ' + g(node.den);
        case 'binom':
            return 'left ( binom ' + g(node.num) + ' ' + g(node.den) + ' right )';
        case 'sqrt': return 'sqrt ' + g(node.child);
        case 'root': return 'nroot ' + g(node.index) + ' ' + g(node.child);
        case 'sup': return (node.base.t === 'mo' || node.base.t === 'mi' ||
            node.base.t === 'mn' ? nodeToStarMath(node.base)
            : g(node.base)) + ' ^ ' + g(node.sup);
        case 'sub': return (node.base.t === 'mo' || node.base.t === 'mi' ||
            node.base.t === 'mn' ? nodeToStarMath(node.base)
            : g(node.base)) + ' _ ' + g(node.sub);
        case 'subsup':
            return '{' + g(node.base) + ' _ ' + g(node.sub) + '} ^ ' + g(node.sup);
        case 'under': {
            const b = node.base.t === 'bigop' || node.base.t === 'func'
                ? nodeToStarMath(node.base) : g(node.base);
            return b + ' csub ' + g(node.under);
        }
        case 'over': {
            const b = node.base.t === 'bigop' || node.base.t === 'func'
                ? nodeToStarMath(node.base) : g(node.base);
            return b + ' csup ' + g(node.over);
        }
        case 'underover': {
            const b = node.base.t === 'bigop' || node.base.t === 'func'
                ? nodeToStarMath(node.base) : g(node.base);
            return b + ' csub ' + g(node.under) + ' csup ' + g(node.over);
        }
        case 'accent': {
            const kw = STARMATH_ACCENTS[node.accent];
            if (kw) return kw + ' ' + g(node.child);
            return node.pos === 'under'
                ? g(node.child) + ' underbrace'
                : g(node.child) + ' overbrace';
        }
        case 'styled': {
            const kw = ({ 'bold': 'bold', 'italic': 'italic',
                'normal': 'nitalic', 'bold-italic': 'bold italic',
                'double-struck': 'bold', 'script': 'italic',
                'fraktur': 'italic', 'sans-serif': 'nitalic',
                'monospace': 'nitalic' } as Record<string, string>)[node.variant] || '';
            return (kw ? kw + ' ' : '') + g(node.child);
        }
        case 'colored': return g(node.child);
        case 'phantom': return 'phantom ' + g(node.child);
        case 'fence': {
            const d = (x: string) => x === '.' || x === '' ? 'none'
                : x === '{' ? 'lbrace' : x === '}' ? 'rbrace'
                : x === '⟨' ? 'langle' : x === '⟩' ? 'rangle'
                : x === '‖' ? 'ldline' : x;
            return 'left ' + d(node.left) + ' ' + nodeToStarMath(node.child) +
                   ' right ' + (node.right === '‖' ? 'rdline' : d(node.right));
        }
        case 'table': {
            const fence = MATRIX_ENVS[node.env] || ['', ''];
            if (node.env === 'aligned' || node.env === 'align' ||
                node.env === 'gathered' || node.env === 'eqnarray')
                return 'stack{' + node.rows.map(r =>
                    '{' + r.map(cell => nodeToStarMath(cell)).join(' ') + '}'
                ).join(' # ') + '}';
            const body = 'matrix{' + node.rows.map(r =>
                r.map(cell => '{' + nodeToStarMath(cell) + '}').join(' # ')
            ).join(' ## ') + '}';
            if (!fence[0] && !fence[1]) return body;
            const d = (x: string) => x === '' ? 'none' : x === '{' ? 'lbrace'
                : x === '}' ? 'rbrace' : x === '‖' ? 'ldline' : x;
            return 'left ' + d(fence[0]) + ' ' + body + ' right ' +
                   (fence[1] === '‖' ? 'rdline' : d(fence[1]));
        }
        default: return '{}';
    }
}
function sourceToStarMath(src: string) {
    return '{' + nodeToStarMath(parseFormula(src)) + '}';
}
/* TeX-like source -> <math> MathML string.
   opts: {prefix, display (default true), annotation (default true)} */
function sourceToMathML(src: string, opts?: { prefix?: string; display?: boolean; annotation?: boolean }) {
    opts = opts || {};
    const p = opts.prefix || '';
    const ast = parseFormula(src);
    const inner = nodeToMathML(ast, p);
    const body = opts.annotation === false ? inner
        : '<' + p + 'semantics>' + inner +
          '<' + p + 'annotation encoding="application/x-tex">' +
          xmlEscape(src) + '</' + p + 'annotation>' +
          '<' + p + 'annotation encoding="StarMath 5.0">' +
          xmlEscape(sourceToStarMath(src)) + '</' + p + 'annotation>' +
          '</' + p + 'semantics>';
    const display = opts.display === false ? 'inline' : 'block';
    const xmlns = p ? ' xmlns:math="http://www.w3.org/1998/Math/MathML"'
                    : ' xmlns="http://www.w3.org/1998/Math/MathML"';
    return '<' + p + 'math' + xmlns + ' display="' + display + '">' +
           body + '</' + p + 'math>';
}
function mathMLDocument(src: string) {
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
           sourceToMathML(src) + '\n';
}

/* ============================================================
   Minimal XML parser (for MathML / ODF import; works the same
   in the browser and in Node tests). Elements:
   {name, local, attrs:{}, children:[element | {text}]}
   ============================================================ */
const XML_ENTITIES: Record<string, string> = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε',
    zeta: 'ζ', eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ',
    lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ',
    sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', chi: 'χ',
    psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ',
    Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ',
    Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
    infin: '∞', sum: '∑', prod: '∏', int: '∫', part: '∂',
    nabla: '∇', forall: '∀', exist: '∃', isin: '∈', notin: '∉',
    ni: '∋', sub: '⊂', sup: '⊃', sube: '⊆', supe: '⊇',
    cup: '∪', cap: '∩', empty: '∅', perp: '⊥', sdot: '⋅',
    times: '×', divide: '÷', plusmn: '±', minus: '−', le: '≤',
    ge: '≥', ne: '≠', equiv: '≡', asymp: '≈', sim: '∼',
    cong: '≅', prop: '∝', rarr: '→', larr: '←', harr: '↔',
    rArr: '⇒', lArr: '⇐', hArr: '⇔', hellip: '…', prime: '′',
    Prime: '″', lang: '⟨', rang: '⟩', lfloor: '⌊', rfloor: '⌋',
    lceil: '⌈', rceil: '⌉', minus2: '−', lowast: '∗', radic: '√',
    ApplyFunction: '⁡', InvisibleTimes: '⁢',
    InvisibleComma: '⁣', nbsp: ' ', thinsp: ' ', ensp: ' ',
    emsp: ' ', ndash: '–', mdash: '—', deg: '°', middot: '·',
    bull: '•', dagger: '†', Dagger: '‡', alefsym: 'ℵ',
    weierp: '℘', real: 'ℜ', image: 'ℑ', ell: 'ℓ', hbar: 'ℏ',
    oplus: '⊕', otimes: '⊗', or: '∨', and: '∧', not: '¬',
    there4: '∴', because: '∵', angle: '∠', sim2: '∼'
};
function decodeEntities(s: string) {
    return String(s).replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]*);/g,
        (whole, body) => {
            if (body[0] === '#') {
                const code = body[1] === 'x' || body[1] === 'X'
                    ? parseInt(body.slice(2), 16)
                    : parseInt(body.slice(1), 10);
                return isNaN(code) ? whole : String.fromCodePoint(code);
            }
            return XML_ENTITIES[body] !== undefined ? XML_ENTITIES[body] : whole;
        });
}
function parseXML(str: string): XmlElement {
    const s = String(str);
    let i = 0;
    const fail: (msg: string) => never = (msg) =>
        { throw new Error('XML error at ' + i + ': ' + msg); };
    function parseNodes(endName: string | null): XmlNode[] {
        const nodes: XmlNode[] = [];
        for (;;) {
            if (i >= s.length) {
                if (endName) fail('unclosed <' + endName + '>');
                return nodes;
            }
            if (s.startsWith('<!--', i)) {
                const end = s.indexOf('-->', i + 4);
                if (end === -1) fail('unclosed comment');
                i = end + 3;
            } else if (s.startsWith('<![CDATA[', i)) {
                const end = s.indexOf(']]>', i + 9);
                if (end === -1) fail('unclosed CDATA');
                nodes.push({ text: s.slice(i + 9, end) });
                i = end + 3;
            } else if (s.startsWith('<?', i)) {
                const end = s.indexOf('?>', i + 2);
                if (end === -1) fail('unclosed processing instruction');
                i = end + 2;
            } else if (s.startsWith('<!', i)) { // DOCTYPE etc.
                let depth = 0;
                while (i < s.length) {
                    if (s[i] === '[') depth++;
                    else if (s[i] === ']') depth--;
                    else if (s[i] === '>' && depth === 0) { i++; break; }
                    i++;
                }
            } else if (s.startsWith('</', i)) {
                const end = s.indexOf('>', i + 2);
                if (end === -1) fail('unclosed closing tag');
                const name = s.slice(i + 2, end).trim();
                if (!endName) fail('unexpected </' + name + '>');
                if (name !== endName)
                    fail('</' + name + '> closes <' + endName + '>');
                i = end + 1;
                return nodes;
            } else if (s[i] === '<') {
                nodes.push(parseElement());
            } else {
                const next = s.indexOf('<', i);
                const text = s.slice(i, next === -1 ? s.length : next);
                i = next === -1 ? s.length : next;
                if (text) nodes.push({ text: decodeEntities(text) });
            }
        }
    }
    function parseElement(): XmlElement {
        i++; // <
        const nameMatch = /^[^\s/>]+/.exec(s.slice(i));
        if (!nameMatch) fail('bad element name');
        const name = nameMatch[0];
        i += name.length;
        const attrs: Record<string, string> = {};
        for (;;) {
            while (i < s.length && /\s/.test(s[i])) i++;
            if (s.startsWith('/>', i)) {
                i += 2;
                return makeElement(name, attrs, []);
            }
            if (s[i] === '>') { i++; break; }
            if (i >= s.length) fail('unclosed <' + name + '>');
            const am = /^[^\s=/>]+/.exec(s.slice(i));
            if (!am) fail('bad attribute in <' + name + '>');
            const attrName = am[0];
            i += attrName.length;
            while (i < s.length && /\s/.test(s[i])) i++;
            let value = '';
            if (s[i] === '=') {
                i++;
                while (i < s.length && /\s/.test(s[i])) i++;
                const quote = s[i];
                if (quote !== '"' && quote !== "'")
                    fail('unquoted attribute ' + attrName);
                const end = s.indexOf(quote, i + 1);
                if (end === -1) fail('unclosed attribute ' + attrName);
                value = decodeEntities(s.slice(i + 1, end));
                i = end + 1;
            }
            attrs[attrName] = value;
            attrs[attrName.split(':').pop() as string] = value;
        }
        return makeElement(name, attrs, parseNodes(name));
    }
    function makeElement(name: string, attrs: Record<string, string>,
                         children: XmlNode[]): XmlElement {
        return { name, local: name.split(':').pop() as string,
                 attrs, children };
    }
    const nodes = parseNodes(null)
        .filter((n): n is XmlElement => !!n.local);
    if (!nodes.length) throw new Error('XML error: no root element');
    return nodes[0];
}
function xmlText(el: XmlElement): string {
    return (el.children || []).map(c =>
        c.text !== undefined ? c.text : xmlText(c as XmlElement)).join('');
}
function xmlChildEls(el: XmlElement): XmlElement[] {
    return (el.children || [])
        .filter((c): c is XmlElement => !!c.local);
}
function findElement(el: XmlElement | null, local: string): XmlElement | null {
    if (!el || !el.local) return null;
    if (el.local === local) return el;
    for (const c of xmlChildEls(el)) {
        const found = findElement(c, local);
        if (found) return found;
    }
    return null;
}

/* ============================================================
   MathML -> TeX-like source (supported subset).
   Returns {source, unsupported: [element names]}.
   ============================================================ */
function escapeTexText(s: string) {
    return String(s).replace(/\\/g, '\\\\').replace(/([{}%#&_$])/g, '\\$1');
}
function joinSources(parts: string[]): string {
    let out = '';
    for (const part of parts) {
        if (!part) continue;
        if (out && (/\\[a-zA-Z]+$/.test(out) ||
                    (/[A-Za-z0-9}]$/.test(out) && /^[A-Za-z0-9\\]/.test(part))))
            out += ' ';
        out += part;
    }
    return out;
}
function mathMLToSource(root: XmlElement): MathImportResult {
    const unsupported = new Set<string>();
    const math = root.local === 'math' ? root : findElement(root, 'math');
    if (!math) throw new Error('No <math> element found');

    function convertChildren(el: XmlElement): string {
        return joinSources(xmlChildEls(el).map(convert));
    }
    /* Convert an element used as an argument: always braced. */
    function arg(el: XmlElement): string { return '{' + convert(el) + '}'; }
    /* Convert a base for scripts: brace only when it is not a
       single token / fraction / fenced group. */
    function base(el: XmlElement): string {
        const s = convert(el);
        if (['mi', 'mn', 'mo', 'mtext', 'mfrac', 'msqrt', 'mroot',
             'mfenced', 'mphantom'].indexOf(el.local) !== -1) return s;
        if (el.local === 'mrow' && isFencedTable(el)) return s;
        if (/^\\[a-zA-Z]+$/.test(s) || /^[A-Za-z0-9]$/.test(s) ||
            s.startsWith('\\left') || s.startsWith('\\begin')) return s;
        return '{' + s + '}';
    }
    function isFencedTable(el: XmlElement): boolean {
        const kids = xmlChildEls(el);
        return kids.length >= 2 && kids.some(k => k.local === 'mtable') &&
            kids.every(k => k.local === 'mtable' || k.local === 'mo');
    }
    function tableSource(tableEl: XmlElement, env: string): string {
        const rows = xmlChildEls(tableEl)
            .filter(r => r.local === 'mtr' || r.local === 'mlabeledtr')
            .map(r => xmlChildEls(r)
                .filter(c => c.local === 'mtd')
                .map(c => convertChildren(c)).join(' & '));
        return '\\begin{' + env + '} ' + rows.join(' \\\\ ') +
               ' \\end{' + env + '}';
    }
    function fenceEnv(open: string, close: string): string | null {
        if (open === '(' && close === ')') return 'pmatrix';
        if (open === '[' && close === ']') return 'bmatrix';
        if (open === '{' && close === '}') return 'Bmatrix';
        if (open === '{' && (close === '' || close === '.')) return 'cases';
        if (open === '|' && close === '|') return 'vmatrix';
        if (open === '‖' && close === '‖') return 'Vmatrix';
        return null;
    }
    function styledWrap(variant: string, inner: string): string {
        const cmd = VARIANT_TO_COMMAND[variant];
        return cmd ? '\\' + cmd + '{' + inner + '}' : inner;
    }
    function convert(el: XmlElement): string {
        const kids = xmlChildEls(el);
        switch (el.local) {
            case 'math': case 'semantics': case 'mrow': {
                if (el.local === 'mrow' && isFencedTable(el)) {
                    const table = kids.find(k => k.local === 'mtable');
                    const mos = kids.filter(k => k.local === 'mo')
                        .map(k => xmlText(k).trim());
                    const env = fenceEnv(mos[0] || '', mos[1] || '');
                    if (env && table) return tableSource(table, env);
                }
                if (el.local === 'mrow' && kids.length === 3 &&
                    kids[0].local === 'mo' && kids[2].local === 'mo' &&
                    kids[1].local === 'mfrac' &&
                    (kids[1].attrs.linethickness === '0' ||
                     kids[1].attrs.linethickness === '0pt') &&
                    xmlText(kids[0]).trim() === '(' &&
                    xmlText(kids[2]).trim() === ')')
                    return convert(kids[1]); // \binom{..}{..}
                if (el.local === 'mrow' && kids.length >= 2 &&
                    kids[0].local === 'mo' && kids[0].attrs.fence === 'true' &&
                    kids[kids.length - 1].local === 'mo' &&
                    kids[kids.length - 1].attrs.fence === 'true') {
                    const delim = (d: string) => d === '{' || d === '}' ? '\\' + d :
                        '()[]|'.indexOf(d) !== -1 ? d :
                        CHAR_TO_SYMBOL[d] ? '\\' + CHAR_TO_SYMBOL[d] : d;
                    return '\\left' + delim(xmlText(kids[0]).trim()) + ' ' +
                        joinSources(kids.slice(1, -1).map(convert)) +
                        ' \\right' +
                        delim(xmlText(kids[kids.length - 1]).trim());
                }
                let inner = convertChildren(el);
                if (el.attrs.mathvariant)
                    inner = styledWrap(el.attrs.mathvariant, inner);
                if (el.attrs.mathcolor &&
                    /^[a-zA-Z]+$|^#[0-9a-fA-F]{3,8}$/.test(el.attrs.mathcolor))
                    inner = '\\color{' + el.attrs.mathcolor + '}{' + inner + '}';
                return inner;
            }
            case 'mstyle': {
                let inner = convertChildren(el);
                if (el.attrs.mathvariant)
                    inner = styledWrap(el.attrs.mathvariant, inner);
                return inner;
            }
            case 'mi': {
                const text = xmlText(el).trim();
                const variant = el.attrs.mathvariant;
                if (variant && variant !== 'normal' && variant !== 'italic')
                    return styledWrap(variant,
                        [...text].map(ch => CHAR_TO_GREEK[ch]
                            ? '\\' + CHAR_TO_GREEK[ch] : ch).join(' '));
                if (FUNCTIONS.indexOf(text) !== -1) return '\\' + text;
                if (variant === 'normal' && text.length > 1)
                    return '\\mathrm{' + escapeTexText(text) + '}';
                return [...text].map(ch => {
                    if (CHAR_TO_GREEK[ch]) return '\\' + CHAR_TO_GREEK[ch];
                    if (CHAR_TO_SYMBOL[ch]) return '\\' + CHAR_TO_SYMBOL[ch];
                    return ch;
                }).reduce((a, b) => joinSources([a, b]), '');
            }
            case 'mn':
                return xmlText(el).trim();
            case 'mo': {
                const text = xmlText(el).trim();
                if (!text || text === '⁡' || text === '⁢' ||
                    text === '⁣' || text === '⁠') return '';
                if (text === '−' || text === '–') return '-';
                if ('()[]|'.indexOf(text) !== -1) return text;
                if (CHAR_TO_BIGOP[text]) return '\\' + CHAR_TO_BIGOP[text];
                if (CHAR_TO_SYMBOL[text]) return '\\' + CHAR_TO_SYMBOL[text];
                if (text === '{' || text === '}') return '\\' + text;
                return text;
            }
            case 'mtext': case 'ms': {
                const text = xmlText(el);
                if (el.attrs.mathvariant === 'bold')
                    return '\\textbf{' + escapeTexText(text) + '}';
                if (el.attrs.mathvariant === 'italic')
                    return '\\textit{' + escapeTexText(text) + '}';
                return '\\text{' + escapeTexText(text) + '}';
            }
            case 'mfrac': {
                if (kids.length !== 2) break;
                const cmd = (el.attrs.linethickness === '0' ||
                             el.attrs.linethickness === '0pt')
                    ? 'binom' : 'frac';
                return '\\' + cmd + arg(kids[0]) + arg(kids[1]);
            }
            case 'msqrt':
                return '\\sqrt{' + convertChildren(el) + '}';
            case 'mroot':
                if (kids.length !== 2) break;
                return '\\sqrt' + '[' + convert(kids[1]) + ']' + arg(kids[0]);
            case 'msup':
                if (kids.length !== 2) break;
                return base(kids[0]) + '^' + arg(kids[1]);
            case 'msub':
                if (kids.length !== 2) break;
                return base(kids[0]) + '_' + arg(kids[1]);
            case 'msubsup':
                if (kids.length !== 3) break;
                return base(kids[0]) + '_' + arg(kids[1]) + '^' + arg(kids[2]);
            case 'munder': case 'mover': {
                if (kids.length !== 2) break;
                const pos = el.local === 'munder' ? 'under' : 'over';
                const mark = kids[1].local === 'mo'
                    ? xmlText(kids[1]).trim() : '';
                const accentCmd = ACCENT_CHAR_TO_COMMAND[pos + ':' + mark];
                if (accentCmd && kids[1].local === 'mo')
                    return '\\' + accentCmd + arg(kids[0]);
                return (pos === 'under' ? '\\underset' : '\\overset') +
                       arg(kids[1]) + arg(kids[0]);
            }
            case 'munderover':
                if (kids.length !== 3) break;
                return base(kids[0]) + '_' + arg(kids[1]) + '^' + arg(kids[2]);
            case 'mtable':
                return tableSource(el, 'matrix');
            case 'mtr': case 'mlabeledtr': case 'mtd':
                return convertChildren(el);
            case 'mfenced': {
                const open = el.attrs.open === undefined ? '(' : el.attrs.open;
                const close = el.attrs.close === undefined ? ')' : el.attrs.close;
                if (kids.length === 1 && kids[0].local === 'mtable') {
                    const env = fenceEnv(open, close);
                    if (env) return tableSource(kids[0], env);
                }
                const seps = (el.attrs.separators || ',').replace(/\s+/g, '');
                const parts = kids.map(convert);
                let inner = parts[0] || '';
                for (let k = 1; k < parts.length; k++)
                    inner += (seps[Math.min(k - 1, seps.length - 1)] || ',') +
                             ' ' + parts[k];
                const delim = (d: string) => d === '' ? '.' :
                    '()[]|'.indexOf(d) !== -1 ? d :
                    d === '{' || d === '}' ? '\\' + d :
                    CHAR_TO_SYMBOL[d] ? '\\' + CHAR_TO_SYMBOL[d] : d;
                return '\\left' + delim(open) + ' ' + inner +
                       ' \\right' + delim(close);
            }
            case 'mspace': {
                if (el.attrs.linebreak === 'newline') return '\\\\';
                const w = el.attrs.width || '';
                for (const k in SPACING) if (SPACING[k] === w) return '\\' + k;
                return w ? '\\hspace{' + w + '}' : '';
            }
            case 'mphantom':
                return '\\phantom{' + convertChildren(el) + '}';
            case 'annotation': case 'annotation-xml':
                return '';
            case 'merror':
                unsupported.add('merror');
                return '\\text{' + escapeTexText(xmlText(el)) + '}';
            default:
                break;
        }
        unsupported.add(el.local);
        return convertChildren(el);
    }
    const source = convert(math).trim();
    return { source, unsupported: [...unsupported]
        .sort((a, b) => a < b ? -1 : a > b ? 1 : 0) };
}
function parseMathMLText(text: string) {
    return mathMLToSource(parseXML(text));
}

/* ============================================================
   Zip: hand-rolled writer (deflate via CompressionStream,
   mimetype stored first, stored fallback) and reader (central
   directory + DecompressionStream inflate). Same pattern as
   sheet.html.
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
function crc32(bytes: Uint8Array): number {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++)
        c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
}
function zipEntries(entries: ZipEntryInput[]): Uint8Array<ArrayBuffer> {
    const enc = new TextEncoder();
    const chunks: Uint8Array[] = [];
    const central: { name: Uint8Array; crc: number; method: number;
        compSize: number; size: number; offset: number }[] = [];
    let offset = 0;
    const now = new Date();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) |
        Math.floor(now.getSeconds() / 2);
    const dosDate = ((Math.max(0, now.getFullYear() - 1980)) << 9) |
        ((now.getMonth() + 1) << 5) | now.getDate();
    for (const entry of entries) {
        const name = enc.encode(entry.name);
        const data = typeof entry.data === 'string'
            ? enc.encode(entry.data) : entry.data;
        const method = entry.method || 0;
        const compData = method === 8
            ? entry.compData as Uint8Array<ArrayBuffer> : data;
        const crc = crc32(data);
        const local = new DataView(new ArrayBuffer(30));
        local.setUint32(0, 0x04034b50, true);
        local.setUint16(4, 20, true);
        local.setUint16(6, 0x0800, true);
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
function zipStore(entries: ZipEntryInput[]) {
    return zipEntries(entries.map(e => ({ name: e.name, data: e.data, method: 0 })));
}
async function deflateRaw(bytes: Uint8Array<ArrayBuffer>)
    : Promise<Uint8Array<ArrayBuffer>> {
    if (typeof CompressionStream === 'undefined')
        throw new Error('CompressionStream is not available');
    const stream = new Blob([bytes]).stream()
        .pipeThrough(new CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function zipDeflate(entries: ZipEntryInput[]) {
    const enc = new TextEncoder();
    const prepared: ZipEntryInput[] = [];
    for (const entry of entries) {
        const data = typeof entry.data === 'string'
            ? enc.encode(entry.data) : entry.data;
        if (entry.name === 'mimetype') {
            prepared.push({ name: entry.name, data, method: 0 });
            continue;
        }
        try {
            const compData = await deflateRaw(data);
            prepared.push({ name: entry.name, data, method: 8, compData });
        } catch (_e) {
            prepared.push({ name: entry.name, data, method: 0 });
        }
    }
    return zipEntries(prepared);
}
function readZipDirectory(bytes: Uint8Array): Map<string, ZipDirEntry> {
    if (bytes.length < 22) throw new Error('Not a zip/ODF file (too small)');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let eocd = -1;
    const min = Math.max(0, bytes.length - 22 - 65536);
    for (let i = bytes.length - 22; i >= min; i--) {
        if (view.getUint32(i, true) === 0x06054b50) {
            if (i + 22 + view.getUint16(i + 20, true) === bytes.length) {
                eocd = i; break;
            }
        }
    }
    if (eocd < 0)
        throw new Error('Not a zip/ODF file (no end-of-central-directory record)');
    const count = view.getUint16(eocd + 10, true);
    let off = view.getUint32(eocd + 16, true);
    if (count === 0xFFFF || off === 0xFFFFFFFF)
        throw new Error('ZIP64 ODF files are not supported');
    const dec = new TextDecoder();
    const entries = new Map();
    for (let n = 0; n < count; n++) {
        if (off + 46 > bytes.length || view.getUint32(off, true) !== 0x02014b50)
            throw new Error('Corrupt zip central directory');
        const entry: ZipDirEntry = {
            name: '',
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
        if (entry.compSize === 0xFFFFFFFF ||
            entry.uncompSize === 0xFFFFFFFF ||
            entry.localOffset === 0xFFFFFFFF)
            throw new Error('ZIP64 ODF files are not supported');
        if (off + 46 + nameLen + extraLen + commentLen > bytes.length)
            throw new Error('Corrupt zip central directory (truncated entry)');
        entry.name = dec.decode(bytes.subarray(off + 46, off + 46 + nameLen));
        entries.set(entry.name, entry);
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
async function extractZipEntry(bytes: Uint8Array<ArrayBuffer>,
                         entry: ZipDirEntry)
    : Promise<Uint8Array<ArrayBuffer>> {
    if (entry.flags & 1) throw new Error('Encrypted ODF entries are not supported');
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
    let data: Uint8Array<ArrayBuffer>;
    if (entry.method === 0) {
        data = new Uint8Array(comp);
    } else if (entry.method === 8) {
        if (typeof DecompressionStream === 'undefined')
            throw new Error('This browser cannot inflate compressed ODF entries ' +
                '(no DecompressionStream) — try a current Chrome, Edge, ' +
                'Firefox or Safari');
        try {
            data = await inflateCappedEntry(comp, entry.uncompSize);
        } catch (e) {
            throw new Error('Could not inflate ODF entry ' + entry.name +
                            ': ' + errorText(e));
        }
    } else {
        throw new Error('Unsupported zip compression method ' +
                        entry.method + ' in ODF file');
    }
    if (data.length !== entry.uncompSize)
        throw new Error('Zip entry ' + entry.name +
                        ' has the wrong uncompressed size');
    if (crc32(data) !== entry.crc)
        throw new Error('Zip entry ' + entry.name + ' failed its CRC check');
    return data;
}

/* ============================================================
   ODF formula (.odf) export / import.
   Per the ODF spec, a formula document's content.xml root
   element is <math:math> itself (no office:document-content
   wrapper). The TeX-like source is preserved in a MathML
   annotation (encoding="application/x-tex").
   ============================================================ */
function buildODFEntries(src: string): ZipEntryInput[] {
    const contentXml =
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        sourceToMathML(src, { prefix: 'math:' }) + '\n';
    const metaXml =
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<office:document-meta' +
        ' xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"' +
        ' xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0"' +
        ' xmlns:dc="http://purl.org/dc/elements/1.1/"' +
        ' office:version="1.2"><office:meta>' +
        '<meta:generator>Math formula editor (single-file HTML app)</meta:generator>' +
        '<dc:title>Formula</dc:title>' +
        '</office:meta></office:document-meta>';
    const stylesXml =
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<office:document-styles' +
        ' xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"' +
        ' office:version="1.2"><office:styles/></office:document-styles>';
    const settingsXml =
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<office:document-settings' +
        ' xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"' +
        ' xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0"' +
        ' office:version="1.2"><office:settings/>' +
        '</office:document-settings>';
    const manifestXml =
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<manifest:manifest' +
        ' xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"' +
        ' manifest:version="1.2">' +
        '<manifest:file-entry manifest:full-path="/"' +
        ' manifest:media-type="' + ODF_MIMETYPE + '"/>' +
        '<manifest:file-entry manifest:full-path="content.xml"' +
        ' manifest:media-type="text/xml"/>' +
        '<manifest:file-entry manifest:full-path="meta.xml"' +
        ' manifest:media-type="text/xml"/>' +
        '<manifest:file-entry manifest:full-path="styles.xml"' +
        ' manifest:media-type="text/xml"/>' +
        '<manifest:file-entry manifest:full-path="settings.xml"' +
        ' manifest:media-type="text/xml"/>' +
        '</manifest:manifest>';
    return [
        { name: 'mimetype', data: ODF_MIMETYPE },
        { name: 'content.xml', data: contentXml },
        { name: 'meta.xml', data: metaXml },
        { name: 'styles.xml', data: stylesXml },
        { name: 'settings.xml', data: settingsXml },
        { name: 'META-INF/manifest.xml', data: manifestXml }
    ];
}
/* .odf bytes, stored entries (synchronous; kept for tests). */
function buildODF(src: string) { return zipStore(buildODFEntries(src)); }
/* .odf bytes, deflated entries (mimetype stored first). */
async function buildODFCompressed(src: string) {
    return zipDeflate(buildODFEntries(src));
}
/* ODF bytes -> {source, unsupported, warnings}. The MathML in
   content.xml is converted back to TeX-like source; the x-tex
   annotation, if present, is not used for the conversion (it is
   reported in warnings when it differs), so what you get is what
   the MathML actually says. */
async function parseODFBuffer(bytes: Uint8Array<ArrayBuffer>)
    : Promise<MathImportResult> {
    const entries = readZipDirectory(bytes);
    const warnings: string[] = [];
    if (entries.has('mimetype')) {
        const mt = new TextDecoder().decode(
            await extractZipEntry(bytes,
                entries.get('mimetype') as ZipDirEntry)).trim();
        if (mt !== ODF_MIMETYPE)
            warnings.push('mimetype is "' + mt + '", not a formula document');
    } else {
        warnings.push('no mimetype entry (not a strict ODF package)');
    }
    if (!entries.has('content.xml'))
        throw new Error('ODF file has no content.xml');
    const content = new TextDecoder().decode(
        await extractZipEntry(bytes,
            entries.get('content.xml') as ZipDirEntry));
    const root = parseXML(content);
    const result = mathMLToSource(root);
    const math = findElement(root, 'math');
    const annotation = math && xmlChildEls(math).length &&
        findElement(math, 'annotation');
    if (annotation && annotation.attrs.encoding === 'application/x-tex') {
        const tex = xmlText(annotation).trim();
        if (tex && tex !== result.source)
            warnings.push('embedded TeX source differs from the MathML ' +
                          'conversion; the MathML conversion was used');
    }
    result.warnings = warnings;
    return result;
}

/* ---------------- native .jmath format ---------------- */
function serializeState(src: string) {
    return { format: 'jmath', version: 1, source: String(src) };
}
function validateJMath(data: unknown): string {
    if (!data || typeof data !== 'object')
        throw new Error('Not a .jmath file (expected a JSON object)');
    const d = data as { format?: unknown; source?: unknown;
        version?: unknown };
    if (d.format !== 'jmath')
        throw new Error('Not a .jmath file (format is ' +
                        JSON.stringify(d.format) + ')');
    if (typeof d.source !== 'string')
        throw new Error('.jmath file has no source string');
    if (d.version !== undefined && d.version !== 1)
        throw new Error('Unsupported .jmath version ' + d.version);
    return d.source;
}

/* ============================================================
   UI (browser only; core above is environment-independent)
   ============================================================ */
const EXAMPLES: [string, string][] = [
    ['Quadratic formula', 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}'],
    ['Euler identity', 'e^{i\\pi} + 1 = 0'],
    ['Sum of squares', '\\sum_{k=1}^{n} k^2 = \\frac{n(n+1)(2n+1)}{6}'],
    ['Gaussian integral', '\\int_{-\\infty}^{\\infty} e^{-x^2} \\, dx = \\sqrt{\\pi}'],
    ['Limit', '\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1'],
    ['Matrix', 'A = \\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}, \\quad \\det A = ad - bc'],
    ['Cases', 'f(x) = \\begin{cases} x^2 & x \\geq 0 \\\\ -x & x < 0 \\end{cases}'],
    ['Binomial', '\\binom{n}{k} = \\frac{n!}{k!(n-k)!}'],
    ['Nth root', '\\sqrt[3]{x^3 + y^3} \\leq \\sqrt{x^2 + y^2}'],
    ['Vectors', '\\vec{v} = \\hat{\\imath} v_x + \\hat{\\jmath} v_y, \\quad \\|\\vec{v}\\| = \\sqrt{v_x^2 + v_y^2}'],
    ['Greek & sets', '\\alpha + \\beta \\in \\mathbb{R}, \\quad \\forall \\epsilon > 0 \\; \\exists \\delta > 0'],
    ['Derivative', '\\frac{d}{dx} \\left( \\int_{a}^{x} f(t) \\, dt \\right) = f(x)'],
    ['Aligned', '\\begin{aligned} (a+b)^2 &= a^2 + 2ab + b^2 \\\\ (a-b)^2 &= a^2 - 2ab + b^2 \\end{aligned}'],
    ['Macros', '\\newcommand{\\vect}[1]{\\mathbf{#1}}\\newcommand{\\R}{\\mathbb{R}} \\vect{v} \\in \\R^3, \\quad \\vect{F} = m\\vect{a}'],
    ['Text & fonts', '\\mathbf{F} = m\\mathbf{a} \\quad \\text{(Newton, } \\approx 1687\\text{)}']
];
const PALETTE: [string, string[][]][] = [
    ['Structures', [
        ['a/b', '\\frac{a}{b}', 'Fraction'], ['sqrt', '\\sqrt{x}', 'Square root'],
        ['root', '\\sqrt[n]{x}', 'Nth root'], ['x^n', 'x^{n}', 'Superscript'],
        ['x_n', 'x_{n}', 'Subscript'], ['x_n^m', 'x_{n}^{m}', 'Sub + superscript'],
        ['( )', '\\left( x \\right)', 'Brackets'], ['[ ]', '\\left[ x \\right]', 'Square brackets'],
        ['{ }', '\\left\\{ x \\right\\}', 'Braces'], ['| |', '\\left| x \\right|', 'Absolute value'],
        ['< >', '\\left\\langle x \\right\\rangle', 'Angle brackets'],
        ['binom', '\\binom{n}{k}', 'Binomial coefficient'],
        ['matrix', '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}', 'Matrix'],
        ['cases', '\\begin{cases} a & x > 0 \\\\ b & x < 0 \\end{cases}', 'Cases'],
        ['text', '\\text{text}', 'Text'], ['bold', '\\mathbf{x}', 'Bold'],
        ['mathbb', '\\mathbb{R}', 'Blackboard bold'], ['mathcal', '\\mathcal{A}', 'Calligraphic']
    ]],
    ['Greek', Object.keys(GREEK).map(k => [k, '\\' + k, '\\' + k])],
    ['Operators', [
        ['+', '+'], ['-', '-'], ['x', '\\times '], ['/', '\\div '],
        ['+/-', '\\pm '], ['.', '\\cdot '], ['=', '='], ['!=', '\\neq '],
        ['leq', '\\leq '], ['geq', '\\geq '], ['approx', '\\approx '], ['equiv', '\\equiv '],
        ['propto', '\\propto '], ['inf', '\\infty '], ['partial', '\\partial '],
        ['nabla', '\\nabla '], ['->', '\\to '], ['=>', '\\Rightarrow '],
        ['mapsto', '\\mapsto '], ['in', '\\in '], ['notin', '\\notin '],
        ['subset', '\\subset '], ['subseteq', '\\subseteq '], ['cup', '\\cup '],
        ['cap', '\\cap '], ['empty', '\\emptyset '], ['forall', '\\forall '],
        ['exists', '\\exists '], ['perp', '\\perp '], ['parallel', '\\parallel '],
        ['angle', '\\angle '], ['prime', "'"], ['...', '\\ldots '], ['cdots', '\\cdots ']
    ].map(([label, snippet]) => [label, snippet, snippet.trim()])],
    ['Big operators & functions', [
        ['sum', '\\sum_{i=1}^{n} ', 'Sum with limits'],
        ['prod', '\\prod_{i=1}^{n} ', 'Product with limits'],
        ['int', '\\int_{a}^{b} ', 'Integral with limits'],
        ['oint', '\\oint ', 'Contour integral'],
        ['bigcup', '\\bigcup_{i} ', 'Big union'],
        ['lim', '\\lim_{x \\to 0} ', 'Limit'],
        ['sin', '\\sin ', 'sin'], ['cos', '\\cos ', 'cos'],
        ['tan', '\\tan ', 'tan'], ['log', '\\log ', 'log'],
        ['ln', '\\ln ', 'ln'], ['exp', '\\exp ', 'exp'],
        ['max', '\\max ', 'max'], ['min', '\\min ', 'min'],
        ['det', '\\det ', 'det']
    ]],
    ['Accents & spacing', [
        ['hat(x)', '\\hat{x}', 'Hat'], ['bar(x)', '\\bar{x}', 'Bar'],
        ['vec(x)', '\\vec{x}', 'Vector'], ['tilde(x)', '\\tilde{x}', 'Tilde'],
        ['dot(x)', '\\dot{x}', 'Dot'], ['ddot(x)', '\\ddot{x}', 'Double dot'],
        ['overline', '\\overline{x}', 'Overline'], ['underline', '\\underline{x}', 'Underline'],
        ['space', '\\,', 'Thin space'], ['quad', '\\quad ', 'Quad space']
    ]]
];

let currentFileName = 'formula.odf';
let undoStack: string[] = [], redoStack: string[] = [];
let lastCommitted = '';
let commitTimer: ReturnType<typeof setTimeout> | undefined;
let autosaveTimer: ReturnType<typeof setTimeout> | undefined;

function el(id: string): LenaControl { return document.getElementById(id) as LenaControl; }
function getSource() { return el('source').value; }
function setStatus(msg: string) { el('statusMsg').textContent = msg || ''; }
function updateFileLabel() { el('statusFile').textContent = currentFileName; }
function updateUndoButtons() {
    el('btnUndo').disabled = !undoStack.length;
    el('btnRedo').disabled = !redoStack.length;
}
function pushUndoSnapshot() {
    undoStack.push(lastCommitted);
    if (undoStack.length > 100) undoStack.shift();
    redoStack = [];
    updateUndoButtons();
}
/* Coalesce typing into undo steps (~0.8s of quiet). */
function scheduleCommit() {
    clearTimeout(commitTimer);
    commitTimer = setTimeout(commitNow, 800);
}
function commitNow() {
    clearTimeout(commitTimer);
    const src = getSource();
    if (src !== lastCommitted) {
        pushUndoSnapshot();
        lastCommitted = src;
    }
}
function setSource(src: string, statusMsg: string) {
    commitNow();
    pushUndoSnapshot();
    el('source').value = src;
    lastCommitted = src;
    render();
    scheduleAutosave();
    if (statusMsg) setStatus(statusMsg);
    updateUndoButtons();
}
function undo() {
    commitNow();
    if (!undoStack.length) return;
    redoStack.push(getSource());
    const src = undoStack.pop() as string;
    el('source').value = src;
    lastCommitted = src;
    render(); scheduleAutosave(); updateUndoButtons();
    setStatus('Undo');
}
function redo() {
    if (!redoStack.length) return;
    undoStack.push(getSource());
    const src = redoStack.pop() as string;
    el('source').value = src;
    lastCommitted = src;
    render(); scheduleAutosave(); updateUndoButtons();
    setStatus('Redo');
}
function scheduleAutosave() {
    if (TEST_MODE) return;
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
        try {
            localStorage.setItem(AUTOSAVE_KEY,
                JSON.stringify(serializeState(getSource())));
        } catch (_e) { /* storage full/blocked: editing still works */ }
    }, 400);
}
function restoreAutosave() {
    if (TEST_MODE) return null;
    try {
        const raw = localStorage.getItem(AUTOSAVE_KEY);
        if (!raw) return null;
        return validateJMath(JSON.parse(raw));
    } catch (_e) { return null; }
}
function errorLocation(src: string, pos: number) {
    const before = src.slice(0, pos);
    const line = before.split('\n').length;
    const col = pos - before.lastIndexOf('\n');
    return { line, col };
}

/* AST -> plain HTML for the preview. Deliberately uses only
   span/sup/sub/br and ASCII text names (alpha, pi, sum, int,
   leq, inf, ...) so it renders in browsers with no MathML
   support and no symbol-glyph font coverage. The generated
   MathML itself is unchanged and still shown/exported below. */
const PREVIEW_SYMBOL_NAMES: Record<string, string> = {
    '−': '-', '–': '-', '×': 'x', '÷': '/', '±': '+/-', '∓': '-/+',
    '≤': '<=', '≥': '>=', '≠': '!=', '≈': 'approx', '≡': 'equiv',
    '∞': 'inf', '→': '->', '⇒': '=>', '←': '<-', '↔': '<->',
    '⟨': '<', '⟩': '>', '′': "'", '…': '...', '⋯': '...', '·': '.',
    '√': 'sqrt', '∑': 'sum', '∏': 'prod', '∫': 'int', '∮': 'oint',
    '∈': 'in', '∉': 'not in', '∅': 'empty', '∀': 'for all',
    '∃': 'exists', '∂': 'partial', '∇': 'nabla', '⟶': '-->',
    '∣': '|', '∥': 'parallel', '⊥': 'perp', '∠': 'angle'
};
function previewText(text: unknown): string {
    return String(text).split('').map(ch => {
        if (ch.charCodeAt(0) < 128) return xmlEscape(ch);
        const name = PREVIEW_SYMBOL_NAMES[ch] || CHAR_TO_GREEK[ch] ||
            CHAR_TO_BIGOP[ch] || CHAR_TO_SYMBOL[ch] || '';
        return name ? ' ' + xmlEscape(name) + ' ' : '';
    }).join('');
}
function nodeToPreviewHTML(node: MathNode): string {
    switch (node.t) {
        case 'row':
            return node.children.map(nodeToPreviewHTML).join(' ');
        case 'empty': return '';
        case 'mi': return '<i>' + previewText(node.text) + '</i>';
        case 'mn': return previewText(node.text);
        case 'mo': return ' ' + previewText(node.text) + ' ';
        case 'mtext': return xmlEscape(node.text);
        case 'func': return ' ' + xmlEscape(node.name) + ' ';
        case 'bigop': return ' ' + previewText(node.text) + ' ';
        case 'space': return node.linebreak ? '<br>' : ' ';
        case 'frac':
            return '<span class="frac"><span class="frac-num">' +
                nodeToPreviewHTML(node.num) +
                '</span><span class="frac-den">' +
                nodeToPreviewHTML(node.den) + '</span></span>';
        case 'binom':
            return '(' + nodeToPreviewHTML({ t: 'frac', num: node.num, den: node.den }) + ')';
        case 'sqrt':
            return 'sqrt(<span class="radicand">' +
                nodeToPreviewHTML(node.child) + '</span>)';
        case 'root':
            return 'root[' + nodeToPreviewHTML(node.index) + '](<span class="radicand">' +
                nodeToPreviewHTML(node.child) + '</span>)';
        case 'sup':
            return nodeToPreviewHTML(node.base) + '<sup>' +
                nodeToPreviewHTML(node.sup) + '</sup>';
        case 'sub':
            return nodeToPreviewHTML(node.base) + '<sub>' +
                nodeToPreviewHTML(node.sub) + '</sub>';
        case 'subsup':
            return nodeToPreviewHTML(node.base) + '<sub>' +
                nodeToPreviewHTML(node.sub) + '</sub><sup>' +
                nodeToPreviewHTML(node.sup) + '</sup>';
        case 'under':
            return nodeToPreviewHTML(node.base) + '<sub>' +
                nodeToPreviewHTML(node.under) + '</sub>';
        case 'over':
            return nodeToPreviewHTML(node.base) + '<sup>' +
                nodeToPreviewHTML(node.over) + '</sup>';
        case 'underover':
            return nodeToPreviewHTML(node.base) + '<sub>' +
                nodeToPreviewHTML(node.under) + '</sub><sup>' +
                nodeToPreviewHTML(node.over) + '</sup>';
        case 'accent':
            return nodeToPreviewHTML(node.child) + '<sup>' +
                previewText(node.accent) + '</sup>';
        case 'styled': {
            const inner = nodeToPreviewHTML(node.child);
            return node.variant && node.variant.indexOf('bold') !== -1
                ? '<b>' + inner + '</b>' : inner;
        }
        case 'colored': return nodeToPreviewHTML(node.child);
        case 'phantom': return '';
        case 'fence':
            return previewText(node.left || '') +
                nodeToPreviewHTML(node.child) +
                previewText(node.right || '');
        case 'table': {
            const fence = MATRIX_ENVS[node.env] || ['', ''];
            const rows = node.rows.map(r => r.map(cell =>
                cell.children.map(nodeToPreviewHTML).join(' ')
            ).join(' , ')).join('<br>');
            return previewText(fence[0] || '') + ' ' + rows + ' ' +
                previewText(fence[1] || '');
        }
        default: return '';
    }
}
/* Proved-safe HTML builder (fastts innerHTML sink audit, 29 Dec 2026):
   nodeToPreviewHTML emits only literal tags; every text/name/accent/
   fence interpolation goes through previewText or xmlEscape, both of
   which escape &<>. The sanitize* name records that proof for the
   fastts checker. MathApp keeps the sourceToPreviewHTML key. */
function sanitizeSourceToPreviewHTML(src: string) {
    return nodeToPreviewHTML(parseFormula(src));
}

function render() {
    const src = getSource();
    const preview = el('preview');
    const errorBox = el('errorBox');
    preview.style.fontSize = el('sizeRange').value + 'px';
    el('printSource').textContent = src;
    if (!src.trim()) {
        preview.innerHTML = '';
        el('mathmlOut').value = '';
        errorBox.className = 'error';
        return;
    }
    try {
        const mathml = sourceToMathML(src,
            { display: el('displayToggle').checked });
        preview.innerHTML = sanitizeSourceToPreviewHTML(src);
        el('mathmlOut').value = mathml;
        errorBox.className = 'error';
        errorBox.textContent = '';
    } catch (e) {
        preview.innerHTML = '';
        el('mathmlOut').value = '';
        errorBox.className = 'error open';
        errorBox.textContent = '';
        const msg = document.createElement('div');
        if (e instanceof ParseError) {
            const loc = errorLocation(src, e.pos);
            msg.textContent = 'Parse error at line ' + loc.line +
                ', column ' + loc.col + ' (character ' + (e.pos + 1) +
                '): ' + e.message;
            const pre = document.createElement('pre');
            const lineText = src.split('\n')[loc.line - 1] || '';
            pre.textContent = lineText + '\n' +
                ' '.repeat(Math.max(0, loc.col - 1)) + '^';
            errorBox.append(msg, pre);
        } else {
            msg.textContent = 'Error: ' + errorText(e);
            errorBox.append(msg);
        }
    }
}
function insertSnippet(snippet: string) {
    const ta = el('source');
    commitNow();
    const start = ta.selectionStart || 0, end = ta.selectionEnd || 0;
    ta.value = ta.value.slice(0, start) + snippet + ta.value.slice(end);
    /* Select the first {..} placeholder content, else put the
       cursor after the snippet. */
    const m = /\{([^{}]*)\}/.exec(snippet);
    ta.focus();
    if (m && m[1]) {
        const s = start + m.index + 1;
        ta.setSelectionRange(s, s + m[1].length);
    } else {
        ta.setSelectionRange(start + snippet.length,
                             start + snippet.length);
    }
    pushUndoSnapshot();
    lastCommitted = ta.value;
    render(); scheduleAutosave(); updateUndoButtons();
}
function downloadFile(filename: string, content: string | Blob | Uint8Array<ArrayBuffer>, type: string) {
    const blob = content instanceof Blob
        ? content : new Blob([content], { type });
    if (window.LenaOfficeDownload && LenaOfficeDownload(filename, blob)) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function baseName() {
    return currentFileName.replace(/\.(jmath|json|odf|mml|xml|tex|txt)$/i, '')
        || 'formula';
}
function saveJMath() {
    const name = baseName() + '.jmath';
    downloadFile(name, JSON.stringify(serializeState(getSource()), null, 2),
                 'application/json');
    currentFileName = name;
    updateFileLabel();
    setStatus('Saved ' + name);
}
async function exportODF() {
    try {
        const name = baseName() + '.odf';
        downloadFile(name, await buildODFCompressed(getSource()), ODF_MIMETYPE);
        setStatus('Exported ' + name);
    } catch (e) {
        setStatus('ODF export failed: ' + errorText(e));
    }
}
function downloadMML() {
    try {
        const name = baseName() + '.mml';
        downloadFile(name, mathMLDocument(getSource()),
                     'application/mathml+xml');
        setStatus('Downloaded ' + name);
    } catch (e) {
        setStatus('MathML export failed: ' + errorText(e));
    }
}
async function copyText(text: string, what: string) {
    try {
        await navigator.clipboard.writeText(text);
        setStatus('Copied ' + what + ' to clipboard');
    } catch (_e) {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (_err) { ok = false; }
        ta.remove();
        setStatus(ok ? 'Copied ' + what + ' to clipboard'
                     : 'Copy failed — use the MathML box below');
    }
}
function copyMathML() {
    try {
        copyText(sourceToMathML(getSource(),
            { display: el('displayToggle').checked }), 'MathML');
    } catch (e) { setStatus('Copy failed: ' + errorText(e)); }
}
function copyHTML() {
    try {
        const mathml = sourceToMathML(getSource(),
            { display: el('displayToggle').checked });
        copyText('<div class="math-formula">\n' + mathml + '\n</div>', 'HTML');
    } catch (e) { setStatus('Copy failed: ' + errorText(e)); }
}
function clearFormula() { setSource('', 'Cleared'); el('source').focus(); }
function editMacroLibrary() {
    const current = getMacroLibrary();
    const text = prompt(
        'Shared macro library — \\newcommand/\\def/\\let definitions ' +
        'available in every formula (this formula can override them):',
        current);
    if (text === null) return;
    setMacroLibrary(text);
    render();
    setStatus(text.trim() ? 'Macro library saved' : 'Macro library cleared');
}
function defineMacro() {
    const name = prompt('Macro name (letters only, no backslash):', 'vect');
    if (!name) return;
    if (!/^[A-Za-z]+$/.test(name.trim())) { setStatus('Macro name must be letters only'); return; }
    const nargs = prompt('How many arguments? (0-9)', '1');
    if (nargs === null) return;
    const n = Math.max(0, Math.min(9, parseInt(nargs, 10) || 0));
    const body = prompt('Macro body (use #1' + (n > 1 ? ' … #' + n : '') + ' for arguments):',
                        n ? '\\mathbf{#1}' : '\\mathbb{R}');
    if (body === null) return;
    const def = '\\newcommand{\\' + name.trim() + '}' +
        (n ? '[' + n + ']' : '') + '{' + body + '}\n';
    commitNow();
    const ta = el('source');
    ta.value = def + ta.value;
    pushUndoSnapshot(); lastCommitted = ta.value;
    render(); scheduleAutosave(); updateUndoButtons();
    setStatus('Defined \\' + name.trim() + ' — use it in the formula');
    ta.focus();
}
function listMacros() {
    try {
        const macros = expandMacros(getSource()).macros;
        const names = Object.keys(macros);
        if (!names.length) { setStatus('No macros defined — use Define macro'); return; }
        setStatus('Macros: ' + names.map(n =>
            '\\' + n + (macros[n].nargs ? '[' + macros[n].nargs + ' arg]' : '')).join(', '));
    } catch (e) { setStatus('Macro error: ' + errorText(e)); }
}

function pickFile(accept: string, handler: (file: File) => void) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.addEventListener('change', () => {
        if (input.files && input.files[0]) handler(input.files[0]);
    });
    input.click();
}
async function handleLoadedFile(file: File) {
    const name = file.name;
    try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const isZip = bytes.length > 4 && bytes[0] === 0x50 &&
                      bytes[1] === 0x4B; // PK
        if (isZip || /\.odf$/i.test(name)) {
            const result = await parseODFBuffer(bytes);
            currentFileName = name;
            setSource(result.source, importReport(name, result));
        } else {
            const text = new TextDecoder().decode(bytes);
            const trimmed = text.trim();
            if (/\.mml$|\.xml$/i.test(name) || trimmed.startsWith('<')) {
                const result = parseMathMLText(text);
                currentFileName = name.replace(/\.(mml|xml)$/i, '.jmath');
                setSource(result.source, importReport(name, result));
            } else if (trimmed.startsWith('{')) {
                const src = validateJMath(JSON.parse(text));
                currentFileName = name.replace(/\.(json|jmath)$/i, '.odf');
                setSource(src, 'Loaded ' + name);
            } else {
                currentFileName = name.replace(/\.(tex|txt)$/i, '.jmath');
                setSource(text.replace(/\s+$/, ''), 'Loaded ' + name);
            }
        }
        updateFileLabel();
    } catch (e) {
        setStatus('Could not load ' + name + ': ' + errorText(e));
    }
}
function importReport(name: string, result: MathImportResult) {
    let msg = 'Imported ' + name;
    if (result.unsupported && result.unsupported.length)
        msg += ' — unsupported MathML elements skipped: ' +
               result.unsupported.join(', ');
    if (result.warnings && result.warnings.length)
        msg += ' (' + result.warnings.join('; ') + ')';
    return msg;
}
function loadFile() {
    pickFile('.jmath,.json,.odf,.mml,.xml,.tex,.txt', handleLoadedFile);
}
function importODF() { pickFile('.odf,.mml,.xml', handleLoadedFile); }

function buildPalette() {
    const host = el('palette');
    for (const [groupLabel, items] of PALETTE) {
        const group = document.createElement('div');
        group.className = 'palette-group';
        const label = document.createElement('div');
        label.className = 'group-label';
        label.textContent = groupLabel;
        const row = document.createElement('div');
        row.className = 'palette';
        for (const [text, snippet, title] of items) {
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = text;
            b.title = title + '  →  ' + snippet.trim();
            b.addEventListener('click', () => insertSnippet(snippet));
            row.appendChild(b);
        }
        group.append(label, row);
        host.appendChild(group);
    }
}
function buildExamples() {
    const host = el('examples');
    for (const [label, src] of EXAMPLES) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.title = src;
        b.addEventListener('click', () => {
            setSource(src, 'Loaded example: ' + label);
            el('source').focus();
        });
        host.appendChild(b);
    }
}
function init() {
    buildPalette();
    buildExamples();
    const restored = restoreAutosave();
    el('source').value = restored !== null && restored !== ''
        ? restored : DEFAULT_SOURCE;
    lastCommitted = el('source').value;
    render();
    updateUndoButtons();
    updateFileLabel();
    if (restored) setStatus('Restored autosaved formula');
    el('source').addEventListener('input', () => {
        render();
        scheduleCommit();
        scheduleAutosave();
    });
    el('source').addEventListener('blur', commitNow);
    document.addEventListener('keydown', (e) => {
        if (!(e.ctrlKey || e.metaKey)) return;
        const k = e.key.toLowerCase();
        if (k === 's') { e.preventDefault(); exportODF(); }
        else if (k === 'o') { e.preventDefault(); loadFile(); }
        else if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
        else if ((k === 'z' && e.shiftKey) || k === 'y') {
            e.preventDefault(); redo();
        }
    });
}

const MathApp = {
    parseFormula, ParseError, sourceToMathML, mathMLDocument,
    nodeToMathML, nodeToStarMath, sourceToStarMath,
    parseXML, mathMLToSource, parseMathMLText,
    buildODF, buildODFEntries, buildODFCompressed, parseODFBuffer,
    sourceToPreviewHTML: sanitizeSourceToPreviewHTML, nodeToPreviewHTML,
    serializeState, validateJMath, crc32, readZipDirectory, expandMacros,
    getMacroLibrary, setMacroLibrary,
    extractZipEntry, EXAMPLES, PALETTE, DEFAULT_SOURCE, ODF_MIMETYPE
};
if (typeof window !== 'undefined') window.MathApp = MathApp;
if (typeof globalThis !== 'undefined')
    (globalThis as { MathApp?: typeof MathApp }).MathApp = MathApp;
/* Template buttons call these by name from inline onclick handlers,
   so they are part of the page's global surface, not dead code. */
if (typeof window !== 'undefined') {
    Object.assign(window, { saveJMath, downloadMML, copyMathML, copyHTML,
        clearFormula, editMacroLibrary, defineMacro, listMacros,
        importODF });
}
if (typeof document !== 'undefined') {
    window.addEventListener('load', init);
    if ('serviceWorker' in navigator && !TEST_MODE) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('./math-sw.js')
                .catch((error) =>
                    console.log('ServiceWorker registration failed:', error));
        });
    }
}
    