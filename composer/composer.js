// LENAOS-LINK: a2c3e394-e129-402f-98a8-ee46fd076428 component=composer area=chord-first-composer
// Chord-first composer. TypeScript source; compile to composer.js with
// `tsc composer.ts --target es2020 --module es2020` (see README.md).
// No libraries: WebAudio, hand-written MIDI / WAV / PDF writers.
export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export const STEPS = 8; // eighth-steps in a 4-beat bar
/** Chord lengths offered in the bar editor, in crotchet beats. */
export const BAR_BEAT_OPTIONS = [1, 2, 3, 4, 6, 8];
/** Chord length of a bar in beats (default 4, clamped to the options). */
export function barBeats(bar) {
    const b = Math.round(bar.beats || 4);
    return BAR_BEAT_OPTIONS.includes(b) ? b : 4;
}
/** Eighth-steps a bar lasts: 2 beats = 4 steps, 4 beats = 8, 8 = 16. */
export function barSteps(bar) { return barBeats(bar) * 2; }
/** Human label: "2 beats · half a bar", "4 beats · 1 bar", "8 beats · 2 bars". */
export function barLengthLabel(bar) {
    const b = barBeats(bar);
    const bars = b === 2 ? "half a bar" : b === 4 ? "1 bar" : b === 8 ? "2 bars"
        : b === 6 ? "1½ bars" : b === 3 ? "¾ bar" : "¼ bar";
    return `${b} beat${b === 1 ? "" : "s"} · ${bars}`;
}
/** Resize a bar's melody to its beat length: pad with rests, drop notes
 * past the new end, clip note lengths at the end. */
export function resizeBar(bar) {
    const steps = barSteps(bar);
    const melody = Array.from({ length: steps }, (_, i) => i < bar.melody.length ? bar.melody[i] : null);
    const lengths = Array.from({ length: steps }, (_, i) => Math.max(1, Math.min(steps - i, (bar.lengths && bar.lengths[i]) || 1)));
    bar.melody = melody;
    bar.lengths = lengths;
    return bar;
}
/** Set a bar's chord length in beats and resize its melody to match. */
export function setBarBeats(bar, beats) {
    bar.beats = BAR_BEAT_OPTIONS.includes(Math.round(beats)) ? Math.round(beats) : 4;
    resizeBar(bar);
    return bar.beats;
}
/** Total eighth-steps of a run of bars (for playback timing). */
export function totalSteps(bars) {
    return bars.reduce((a, b) => a + barSteps(b), 0);
}
/** Playhead position for a playback elapsed time: which bar and which
 * eighth-note step (quaver) is sounding. Null before the start and at
 * or after the end, so the highlight clears when playback finishes. */
export function stepAtTime(elapsedSec, tempo, barCount) {
    if (!(elapsedSec >= 0) || !(tempo > 0) || barCount <= 0)
        return null;
    const stepDur = 60 / tempo / 2;
    const idx = Math.floor(elapsedSec / stepDur);
    if (idx >= barCount * STEPS)
        return null;
    return { bar: Math.floor(idx / STEPS), step: idx % STEPS };
}
/** Length in steps of the note starting at step s (1 if unset/invalid). */
export function noteLengthAt(bar, s) {
    const l = bar.lengths && bar.lengths[s];
    return typeof l === "number" && l >= 1 ? Math.min(bar.melody.length - s, Math.floor(l)) : 1;
}
/** The note covering step s, if any: its start, pitch and length. */
export function coveringNote(bar, s) {
    for (let i = Math.min(s, bar.melody.length - 1); i >= 0; i--) {
        const n = bar.melody[i];
        if (n !== null && n !== undefined) {
            const length = noteLengthAt(bar, i);
            return s < i + length ? { start: i, note: n, length } : null;
        }
    }
    return null;
}
/** Set the length of the note starting at `start`, clipped at the bar
 * end and at the next note start. Returns the length actually set. */
export function setNoteLength(bar, start, len) {
    if (bar.melody[start] === null || bar.melody[start] === undefined)
        return 0;
    let max = bar.melody.length - start;
    for (let i = start + 1; i < bar.melody.length; i++)
        if (bar.melody[i] !== null && bar.melody[i] !== undefined) {
            max = i - start;
            break;
        }
    const actual = Math.max(1, Math.min(max, Math.round(len) || 1));
    if (!bar.lengths)
        bar.lengths = Array(bar.melody.length).fill(1);
    bar.lengths[start] = actual;
    return actual;
}
/** Place a note of `len` steps at step s (clipped as above). */
export function placeNote(bar, s, note, len = 1) {
    bar.melody[s] = note;
    return setNoteLength(bar, s, len);
}
/** Toggle a melody note at step s. Pressing the same pitch anywhere
 * it sounds — its head OR a tied/second column — clears the whole
 * note (Jeff: second column would not clear). Pressing an empty step
 * next to the same pitch extends it; otherwise places a new note.
 * Returns "cleared" | "placed" | "extended" | "blocked" (a different
 * pitch covers the step). */
export function toggleNote(bar, s, note, len = 1) {
    const cov = coveringNote(bar, s);
    if (cov && cov.note === note) {
        bar.melody[cov.start] = null;
        if (bar.lengths)
            bar.lengths[cov.start] = 1;
        return "cleared";
    }
    if (cov)
        return "blocked";
    const prev = coveringNote(bar, s - 1);
    if (s > 0 && prev && prev.note === note && prev.start + prev.length === s) {
        setNoteLength(bar, prev.start, prev.length + 1);
        return "extended";
    }
    placeNote(bar, s, note, len);
    return "placed";
}
/** Conventional note value for a duration in quaver steps. */
export function noteValueName(steps) {
    return { 1: "quaver", 2: "crotchet", 3: "dotted crotchet", 4: "minim",
        6: "dotted minim", 8: "semibreve", 16: "breve" }[steps]
        || steps + " quavers";
}
/** Split a duration into conventional tied values, e.g. 5 = minim
 * tied to quaver, 7 = dotted minim tied to quaver, 3 = dotted crotchet. */
export function decomposeDuration(steps) {
    const out = [];
    let left = Math.max(0, Math.floor(steps));
    for (const v of [16, 8, 6, 4, 3, 2, 1])
        while (left >= v) {
            out.push({ steps: v, dotted: v === 6 || v === 3 });
            left -= v;
        }
    return out;
}
/** File-name slug from a song title: "Raised-fifth bridge (demo)"
 * -> "raised-fifth-bridge-demo". Empty titles fall back to "song". */
export function slugifyTitle(title) {
    const slug = (title || "").toLowerCase().normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/g, "");
    return slug || "song";
}
export function filenameForTitle(title, ext) {
    return slugifyTitle(title) + "." + ext.replace(/^\./, "");
}
/** Title remembered from a chosen file name, e.g. "my-tune.mid" -> "my tune". */
export function titleFromFilename(name) {
    const base = (name || "").split(/[\\/]/).pop() || "";
    return base.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").trim();
}
export const LENGTH_NAMES = {
    1: "quaver", 2: "crotchet", 3: "dotted crotchet", 4: "minim",
    5: "minim + quaver", 6: "dotted minim", 7: "dotted minim + quaver", 8: "semibreve"
};
const ct = (id, suffix, label, family, formula, intervals) => ({ id, suffix, label, family, formula, intervals });
export const CHORD_CATALOGUE = [
    // Triads
    ct("maj", "", "major", "Triads", "1 3 5", [0, 4, 7]),
    ct("min", "m", "minor", "Triads", "1 b3 5", [0, 3, 7]),
    ct("dim", "dim", "diminished", "Triads", "1 b3 b5", [0, 3, 6]),
    ct("aug", "aug", "augmented", "Triads", "1 3 #5", [0, 4, 8]),
    ct("sus2", "sus2", "suspended 2nd", "Triads", "1 2 5", [0, 2, 7]),
    ct("sus4", "sus4", "suspended 4th", "Triads", "1 4 5", [0, 5, 7]),
    ct("5", "5", "power chord", "Triads", "1 5", [0, 7]),
    ct("majb5", "(b5)", "major flat 5", "Triads", "1 3 b5", [0, 4, 6]),
    ct("quartal", "quartal", "quartal (stacked 4ths)", "Triads", "1 4 b7 b3", [0, 5, 10, 15]),
    // Sixths and added notes (no seventh)
    ct("6", "6", "major 6th", "Sixths & added notes", "1 3 5 6", [0, 4, 7, 9]),
    ct("m6", "m6", "minor 6th", "Sixths & added notes", "1 b3 5 6", [0, 3, 7, 9]),
    ct("add9", "add9", "added 9th", "Sixths & added notes", "1 3 5 9", [0, 4, 7, 14]),
    ct("madd9", "madd9", "minor added 9th", "Sixths & added notes", "1 b3 5 9", [0, 3, 7, 14]),
    ct("6/9", "6/9", "6/9", "Sixths & added notes", "1 3 5 6 9", [0, 4, 7, 9, 14]),
    ct("m6/9", "m6/9", "minor 6/9", "Sixths & added notes", "1 b3 5 6 9", [0, 3, 7, 9, 14]),
    ct("add11", "add11", "added 11th", "Sixths & added notes", "1 3 5 11", [0, 4, 7, 17]),
    ct("madd11", "madd11", "minor added 11th", "Sixths & added notes", "1 b3 5 11", [0, 3, 7, 17]),
    ct("add13", "add13", "added 13th (no 7th)", "Sixths & added notes", "1 3 5 13", [0, 4, 7, 21]),
    // Seventh chords
    ct("maj7", "maj7", "major 7th", "Sevenths", "1 3 5 7", [0, 4, 7, 11]),
    ct("7", "7", "dominant 7th", "Sevenths", "1 3 5 b7", [0, 4, 7, 10]),
    ct("min7", "m7", "minor 7th", "Sevenths", "1 b3 5 b7", [0, 3, 7, 10]),
    ct("mMaj7", "mMaj7", "minor-major 7th", "Sevenths", "1 b3 5 7", [0, 3, 7, 11]),
    ct("m7b5", "m7b5", "half-diminished", "Sevenths", "1 b3 b5 b7", [0, 3, 6, 10]),
    ct("dim7", "dim7", "diminished 7th", "Sevenths", "1 b3 b5 bb7", [0, 3, 6, 9]),
    ct("aug7", "7#5", "augmented 7th (7#5)", "Sevenths", "1 3 #5 b7", [0, 4, 8, 10]),
    ct("augMaj7", "maj7#5", "augmented major 7th", "Sevenths", "1 3 #5 7", [0, 4, 8, 11]),
    ct("7b5", "7b5", "dominant 7 flat 5", "Sevenths", "1 3 b5 b7", [0, 4, 6, 10]),
    ct("maj7b5", "maj7b5", "major 7 flat 5", "Sevenths", "1 3 b5 7", [0, 4, 6, 11]),
    ct("7sus4", "7sus4", "dominant 7 suspended", "Sevenths", "1 4 5 b7", [0, 5, 7, 10]),
    ct("m7#5", "m7#5", "minor 7 sharp 5", "Sevenths", "1 b3 #5 b7", [0, 3, 8, 10]),
    // Major extensions
    ct("maj9", "maj9", "major 9th", "Major extensions", "1 3 5 7 9", [0, 4, 7, 11, 14]),
    ct("maj11", "maj11", "major 11th", "Major extensions", "1 3 5 7 9 11", [0, 4, 7, 11, 14, 17]),
    ct("maj13", "maj13", "major 13th", "Major extensions", "1 3 5 7 9 13", [0, 4, 7, 11, 14, 21]),
    ct("maj7#11", "maj7#11", "major 7 sharp 11 (Lydian)", "Major extensions", "1 3 5 7 #11", [0, 4, 7, 11, 18]),
    ct("maj9#11", "maj9#11", "major 9 sharp 11", "Major extensions", "1 3 5 7 9 #11", [0, 4, 7, 11, 14, 18]),
    ct("maj13#11", "maj13#11", "major 13 sharp 11", "Major extensions", "1 3 5 7 9 #11 13", [0, 4, 7, 11, 14, 18, 21]),
    // Dominant extensions
    ct("9", "9", "dominant 9th", "Dominant extensions", "1 3 5 b7 9", [0, 4, 7, 10, 14]),
    ct("11", "11", "dominant 11th", "Dominant extensions", "1 3 5 b7 9 11", [0, 4, 7, 10, 14, 17]),
    ct("13", "13", "dominant 13th", "Dominant extensions", "1 3 5 b7 9 13", [0, 4, 7, 10, 14, 21]),
    ct("9sus4", "9sus4", "9 suspended", "Dominant extensions", "1 4 5 b7 9", [0, 5, 7, 10, 14]),
    ct("13sus4", "13sus4", "13 suspended", "Dominant extensions", "1 4 5 b7 9 13", [0, 5, 7, 10, 14, 21]),
    ct("7#11", "7#11", "dominant 7 sharp 11", "Dominant extensions", "1 3 5 b7 #11", [0, 4, 7, 10, 18]),
    ct("9#11", "9#11", "dominant 9 sharp 11", "Dominant extensions", "1 3 5 b7 9 #11", [0, 4, 7, 10, 14, 18]),
    ct("13#11", "13#11", "dominant 13 sharp 11", "Dominant extensions", "1 3 5 b7 9 #11 13", [0, 4, 7, 10, 14, 18, 21]),
    // Minor extensions
    ct("m9", "m9", "minor 9th", "Minor extensions", "1 b3 5 b7 9", [0, 3, 7, 10, 14]),
    ct("m11", "m11", "minor 11th", "Minor extensions", "1 b3 5 b7 9 11", [0, 3, 7, 10, 14, 17]),
    ct("m13", "m13", "minor 13th", "Minor extensions", "1 b3 5 b7 9 13", [0, 3, 7, 10, 14, 21]),
    ct("mMaj9", "mMaj9", "minor-major 9th", "Minor extensions", "1 b3 5 7 9", [0, 3, 7, 11, 14]),
    ct("mMaj11", "mMaj11", "minor-major 11th", "Minor extensions", "1 b3 5 7 9 11", [0, 3, 7, 11, 14, 17]),
    ct("m9b5", "m9b5", "half-dim 9th", "Minor extensions", "1 b3 b5 b7 9", [0, 3, 6, 10, 14]),
    // Altered dominants
    ct("7b9", "7b9", "dominant 7 flat 9", "Altered dominants", "1 3 5 b7 b9", [0, 4, 7, 10, 13]),
    ct("7#9", "7#9", "dominant 7 sharp 9", "Altered dominants", "1 3 5 b7 #9", [0, 4, 7, 10, 15]),
    ct("7b13", "7b13", "dominant 7 flat 13", "Altered dominants", "1 3 5 b7 b13", [0, 4, 7, 10, 20]),
    ct("13#5", "13#5", "dominant 13 sharp 5", "Altered dominants", "1 3 #5 b7 9 13", [0, 4, 8, 10, 14, 21]),
    ct("13b5", "13b5", "dominant 13 flat 5", "Altered dominants", "1 3 b5 b7 9 13", [0, 4, 6, 10, 14, 21]),
    ct("13b9", "13b9", "dominant 13 flat 9", "Altered dominants", "1 3 5 b7 b9 13", [0, 4, 7, 10, 13, 21]),
    ct("9b13", "9b13", "dominant 9 flat 13", "Altered dominants", "1 3 5 b7 9 b13", [0, 4, 7, 10, 14, 20]),
    ct("7b9b13", "7b9b13", "7 flat 9 flat 13", "Altered dominants", "1 3 5 b7 b9 b13", [0, 4, 7, 10, 13, 20]),
    ct("7b9#11", "7b9#11", "7 flat 9 sharp 11", "Altered dominants", "1 3 5 b7 b9 #11", [0, 4, 7, 10, 13, 18]),
    ct("7#9b13", "7#9b13", "7 sharp 9 flat 13", "Altered dominants", "1 3 5 b7 #9 b13", [0, 4, 7, 10, 15, 20]),
    ct("7#9#11", "7#9#11", "7 sharp 9 sharp 11", "Altered dominants", "1 3 5 b7 #9 #11", [0, 4, 7, 10, 15, 18]),
    ct("7b9#5", "7b9#5", "7 flat 9 sharp 5", "Altered dominants", "1 3 #5 b7 b9", [0, 4, 8, 10, 13]),
    ct("7#9#5", "7#9#5", "7 sharp 9 sharp 5", "Altered dominants", "1 3 #5 b7 #9", [0, 4, 8, 10, 15]),
    ct("7alt", "7alt", "altered dominant", "Altered dominants", "1 3 b7 b9 #9 #5/b13", [0, 4, 10, 13, 15, 20]),
];
export const CHORD_TYPE = Object.fromEntries(CHORD_CATALOGUE.map(c => [c.id, c]));
export const QUALITY_INTERVALS = Object.fromEntries(CHORD_CATALOGUE.map(c => [c.id, c.intervals]));
export const QUALITY_LABEL = Object.fromEntries(CHORD_CATALOGUE.map(c => [c.id, `${c.label} (${c.formula})`]));
/** Old slice-1 ids -> standard symbols (aug13 was not standard). */
export const LEGACY_QUALITY = { aug13: "13#5" };
export function normalizeQuality(q) {
    return LEGACY_QUALITY[q] || (CHORD_TYPE[q] ? q : "maj");
}
export function chordName(c) {
    const t = CHORD_TYPE[normalizeQuality(c.quality)];
    let name = NOTE_NAMES[((c.root % 12) + 12) % 12] + (t ? t.suffix : "");
    if (c.bass !== undefined && ((c.bass % 12) + 12) % 12 !== ((c.root % 12) + 12) % 12)
        name += "/" + NOTE_NAMES[((c.bass % 12) + 12) % 12];
    return name;
}
export function chordFormula(c) {
    const t = CHORD_TYPE[normalizeQuality(c.quality)];
    return t ? `${t.label}: ${t.formula}` : "";
}
/** Pitch classes in the chord (13th folds to the 6th pitch class). */
export function chordPitchClasses(c) {
    const pcs = QUALITY_INTERVALS[normalizeQuality(c.quality)].map(i => (c.root + i) % 12);
    if (c.bass !== undefined)
        pcs.push(((c.bass % 12) + 12) % 12);
    return [...new Set(pcs)].sort((a, b) => a - b);
}
/** Voice-leading smoothness: common tones kept + semitone moves. Higher = smoother. */
export function voiceLeadingScore(a, b) {
    const A = chordPitchClasses(a), B = chordPitchClasses(b);
    const common = A.filter(pc => B.includes(pc)).length;
    let semitone = 0;
    for (const pc of A)
        if (!B.includes(pc) &&
            (B.includes((pc + 1) % 12) || B.includes((pc + 11) % 12)))
            semitone++;
    return { common, semitone, score: common * 2 + semitone };
}
/** Melody palette: chord notes as MIDI numbers around middle C, two octaves. */
export function melodyPalette(c) {
    const out = [];
    for (const pc of chordPitchClasses(c))
        for (const oct of [60, 72]) {
            const n = oct + ((pc - 0 + 12) % 12);
            if (n >= 60 && n <= 84)
                out.push(n);
        }
    return [...new Set(out)].sort((a, b) => b - a);
}
/** Melody palette from the KEY (Jeff's redesign): every scale note
 * over two octaves, so the melody is written in the key while the
 * chord underneath changes. Chord tones are highlighted in the UI. */
export function keyPalette(keyRoot, keyMinor) {
    const scale = keyMinor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
    const out = [];
    for (const oct of [60, 72])
        for (const iv of scale) {
            const m = oct + ((keyRoot + iv) % 12);
            if (m >= 60 && m <= 84)
                out.push(m);
        }
    return [...new Set(out)].sort((a, b) => b - a);
}
export function noteName(midi) {
    return NOTE_NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
}
/** Colour by scale degree (Hookpad-style, but always with a label —
 * never colour alone). Degrees 1..7; chromatic notes get a neutral
 * "tension" colour and an altered-degree label such as ♭II. */
export const DEGREE_COLORS = ["#ffb43a", "#4cc9f0", "#b388ff", "#7ee081",
    "#ff7a9e", "#ffd166", "#9e9e9e"];
const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11], MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10];
const MAJOR_ROMAN = ["I", "ii", "iii", "IV", "V", "vi", "vii°"];
const MINOR_ROMAN = ["i", "ii°", "III", "iv", "v", "VI", "VII"];
export function scaleDegreeInfo(pc, keyRoot, keyMinor) {
    const rel = ((pc - keyRoot) % 12 + 12) % 12;
    const scale = keyMinor ? MINOR_SCALE : MAJOR_SCALE;
    const romans = keyMinor ? MINOR_ROMAN : MAJOR_ROMAN;
    const idx = scale.indexOf(rel);
    if (idx >= 0)
        return { degree: idx + 1, roman: romans[idx],
            color: DEGREE_COLORS[idx], chromatic: false,
            label: `${romans[idx]} (degree ${idx + 1})` };
    // Chromatic: name it as an alteration of the nearest degree above
    // (♭II for rel 1 in major — the Neapolitan root — ♭VI, ♭VII, …).
    const above = scale.findIndex(v => v > rel);
    const deg = above >= 0 ? above : 0;
    const roman = "♭" + romans[deg].replace(/[°]/g, "").toUpperCase();
    return { degree: deg + 1, roman, color: "#e34ba9", chromatic: true,
        label: `${roman} (chromatic tension)` };
}
/** Roman-numeral label for a chord in the key, e.g. "V", "ii", "♭II".
 * Quality is already in the chord name; this says where it sits. */
export function chordRoman(c, keyRoot, keyMinor) {
    const base = scaleDegreeInfo(c.root, keyRoot, keyMinor).roman;
    const q = normalizeQuality(c.quality);
    const core = base.replace("°", "");
    if (q === "dim" || q === "dim7" || q === "m7b5")
        return core.toLowerCase() + "°";
    if (q.startsWith("min") || q.startsWith("m") && !q.startsWith("maj"))
        return core.toLowerCase();
    return core.toUpperCase(); // major/dominant/augmented: E major in C is III
}
/** Transition note for a chord card (Jeff 31 Dec 2026): where this
 * chord helps you go next — pull home, ii-V, a secondary dominant's
 * target, borrowed colour, or a pivot into another key where the
 * same chord is diatonic ("Am: pivot i in Am, ii in G" in C major).
 * Empty when there is nothing useful to say, rather than noise. */
export function transitionNote(c, keyRoot, keyMinor) {
    const q = normalizeQuality(c.quality);
    const rel = ((c.root - keyRoot) % 12 + 12) % 12;
    const scale = keyMinor ? MINOR_SCALE : MAJOR_SCALE;
    const pcs = chordPitchClasses(c);
    const inScale = (root, minor) => {
        const sc = minor ? MINOR_SCALE : MAJOR_SCALE;
        const set = new Set(sc.map(iv => (root + iv) % 12));
        // harmonic minor: raised 7th, so V / V7 / vii dim7 count as in-key
        if (minor)
            set.add((root + 11) % 12);
        return pcs.every(pc => set.has(pc));
    };
    const diatonic = inScale(keyRoot, keyMinor);
    const tonicName = NOTE_NAMES[keyRoot] + (keyMinor ? "m" : "");
    const domName = NOTE_NAMES[(keyRoot + 7) % 12] + "7";
    const intervals = QUALITY_INTERVALS[q] || [];
    const isDominant = intervals.includes(4) && intervals.includes(10) &&
        !q.includes("sus");
    // Neapolitan: borrowed bII leaning into V.
    if (!keyMinor && rel === 1 && (q === "maj" || q === "maj7"))
        return `Neapolitan → ${NOTE_NAMES[(keyRoot + 7) % 12]} (V)`;
    // Dominants point a fourth up (fifth down) at their target chord.
    if (isDominant) {
        const targetRoot = (c.root + 5) % 12;
        if (targetRoot === keyRoot && rel === 7)
            return `→ home to ${tonicName}`;
        const tRel = ((targetRoot - keyRoot) % 12 + 12) % 12;
        const degIdx = scale.indexOf(tRel);
        if (degIdx >= 0) {
            const romans = keyMinor ? MINOR_ROMAN : MAJOR_ROMAN;
            const targetQuality = romans[degIdx] === romans[degIdx].toLowerCase()
                ? "min" : "maj";
            return `→ leads to ${chordName({ root: targetRoot, quality: targetQuality })} (${romans[degIdx]})`;
        }
        return `→ leads to ${NOTE_NAMES[targetRoot]} — new key?`;
    }
    if (q === "dim7" || (q === "dim" && !diatonic)) {
        const targetRoot = (c.root + 1) % 12;
        const tRel = ((targetRoot - keyRoot) % 12 + 12) % 12;
        if (scale.includes(tRel)) {
            const romans = keyMinor ? MINOR_ROMAN : MAJOR_ROMAN;
            const roman = romans[scale.indexOf(tRel)];
            const tq = roman === roman.toLowerCase() ? "min" : "maj";
            return `passing → ${chordName({ root: targetRoot, quality: tq })} (${roman})`;
        }
        return `→ resolves up to ${NOTE_NAMES[targetRoot]}`;
    }
    if (q === "aug")
        return `→ lifts into ${NOTE_NAMES[(c.root + 5) % 12]}`;
    if (q.includes("sus")) {
        const sameRoot = chordName({ root: c.root,
            quality: scaleDegreeInfo(c.root, keyRoot, keyMinor).roman ===
                scaleDegreeInfo(c.root, keyRoot, keyMinor).roman.toLowerCase()
                ? "min" : "maj" });
        return `→ resolves to ${sameRoot}`;
    }
    // Borrowed from the parallel mode (Fm / bVII in C major, etc.).
    if (!diatonic && inScale(keyRoot, !keyMinor))
        return `borrowed · ${NOTE_NAMES[keyRoot]} ${keyMinor ? "major" : "minor"}`;
    if (diatonic) {
        const degree = scale.indexOf(rel) + 1;
        if (degree === 5 && (q === "maj" || q === "maj7" || q === "6"))
            return `→ home to ${tonicName}`;
        if (degree === 7 && !keyMinor && (q === "dim" || q === "m7b5"))
            return `→ home to ${tonicName}`;
        if (degree === 2 && (q === "min" || q === "min7" || q === "m9" || q === "m11"))
            return `→ ii–V ${domName} → ${tonicName}`;
        if (keyMinor && degree === 2 && (q === "dim" || q === "m7b5"))
            return `→ ii–V ${domName} → ${tonicName}`;
    }
    // Pivot: other keys where this exact chord is diatonic, nearest
    // keys first (circle of fifths), strong degrees preferred.
    const FIFTHS = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5];
    const fifthsOf = (root, minor) => FIFTHS[minor ? (root + 3) % 12 : root];
    const degreePref = [0, 0.5, 1, 2, 0.5, 0.5, 1, 3]; // by degree 1..7
    const candidates = [];
    for (let root = 0; root < 12; root++)
        for (const minor of [false, true]) {
            if (root === keyRoot && minor === keyMinor)
                continue;
            if (!inScale(root, minor))
                continue;
            const sc = minor ? MINOR_SCALE : MAJOR_SCALE;
            const degIdx = sc.indexOf(((c.root - root) % 12 + 12) % 12);
            if (degIdx < 0)
                continue;
            // a dominant-quality chord is only diatonic as V, a maj7 as I/IV
            // (III/VI in minor): pcs-in-scale alone would claim e.g. C7 in F
            if (isDominant && degIdx !== 4)
                continue;
            const dist = Math.abs(fifthsOf(root, minor) - fifthsOf(keyRoot, keyMinor));
            // minor v (no leading note) is a weak pivot — prefer ii / iv / i
            const weakMinorV = minor && degIdx === 4 && q.startsWith("m") ? 1.5 : 0;
            const score = dist + degreePref[degIdx + 1] - (degIdx === 0 ? 0.5 : 0) + weakMinorV;
            candidates.push({ score,
                text: `${chordRoman(c, root, minor)} in ${NOTE_NAMES[root]}${minor ? "m" : ""}` });
        }
    candidates.sort((a, b) => a.score - b.score);
    if (candidates.length)
        return "pivot " + candidates.slice(0, 2).map(x => x.text).join(" · ");
    return "";
}
/** Suggestion strength 0..100 from the voice-leading score, for the
 * strength bar. Smooth (common tones + semitone slides) reads high;
 * bold jumps read low — low is not bad, it is a bigger leap. */
export function suggestionStrength(score) {
    return Math.max(8, Math.min(100, Math.round(score / 12 * 100)));
}
export function strengthLabel(score) {
    const s = suggestionStrength(score);
    return s >= 65 ? "smooth" : s >= 40 ? "easy" : "bold leap";
}
/** Drag readout: "crotchet — 2 quavers". */
export function durationReadout(steps) {
    const name = LENGTH_NAMES[steps] || noteValueName(steps);
    return `${name} — ${steps} quaver${steps === 1 ? "" : "s"}`;
}
/** Playback position with a start bar and optional one-bar loop.
 * Returns the sounding bar/step, or null when finished (non-loop). */
export function playbackPosition(elapsedSec, tempo, startBar, barCount, loop = false) {
    // barCount is either a count of 4-beat bars or the eighth-step
    // length of each bar in the run (chords can be 1..8 beats long).
    const counts = Array.isArray(barCount) ? barCount
        : Array(Math.max(0, barCount)).fill(STEPS);
    const total = counts.reduce((a, c) => a + c, 0);
    if (!(elapsedSec >= 0) || !(tempo > 0) || total <= 0)
        return null;
    const stepDur = 60 / tempo / 2;
    let idx = Math.floor(elapsedSec / stepDur);
    if (loop)
        idx = idx % total;
    else if (idx >= total)
        return null;
    for (let i = 0; i < counts.length; i++) {
        if (idx < counts[i])
            return { bar: startBar + i, step: idx };
        idx -= counts[i];
    }
    return null;
}
/** Front-row "staple" chords for the key/genre (two-tier palette):
 * big tappable strips up front, all 64 types behind "More chords". */
export function stapleChords(song) {
    const K = song.keyRoot, genre = song.genre || "any";
    const mk = (r, q) => ({ root: (K + r) % 12, quality: q });
    if (genre === "blues")
        return [mk(0, "7"), mk(5, "7"), mk(7, "7"), mk(0, "7#9"), mk(7, "9"), mk(9, "min7")];
    if (genre === "jazz")
        return [mk(2, "m9"), mk(7, "7alt"), mk(0, "maj9"), mk(9, "7b9"), mk(5, "maj7#11"), mk(1, "7#11")];
    if (genre === "gospel")
        return [mk(0, "maj9"), mk(4, "min7"), mk(5, "maj9"), mk(5, "m9"), mk(9, "7"), mk(7, "13sus4")];
    if (song.keyMinor || genre === "modal")
        return [mk(0, "min7"), mk(3, "maj"), mk(5, "min"), mk(7, "7"), mk(8, "maj"), mk(10, "maj"), mk(2, "m7b5")];
    const pop = genre === "pop" || genre === "folk";
    return [mk(0, pop ? "maj" : "maj7"), mk(2, "min7"), mk(4, "min7"), mk(5, pop ? "add9" : "maj7"),
        mk(7, "7"), mk(9, "min"), mk(11, "m7b5")];
}
/** Typical chords in the key — the front row of chord search.
 * Diatonic triads and sevenths first, then the usual borrowed and
 * secondary-dominant colours. Replaces the old staple/suggestion
 * panels: one search surface, everything draggable into a bar. */
export function typicalChords(keyRoot, keyMinor) {
    const mk = (r, q) => ({ root: (keyRoot + r) % 12, quality: q });
    const list = keyMinor
        ? [[0, "min"], [2, "dim"], [3, "maj"], [5, "min"], [7, "maj"], [8, "maj"], [10, "maj"],
            [0, "min7"], [5, "min7"], [7, "7"], [2, "m7b5"], [3, "maj7"], [8, "maj7"], [1, "maj"]]
        : [[0, "maj"], [2, "min"], [4, "min"], [5, "maj"], [7, "maj"], [9, "min"], [11, "dim"],
            [0, "maj7"], [2, "min7"], [5, "maj7"], [7, "7"], [9, "min7"], [10, "maj"], [5, "min"],
            [9, "7"], [1, "maj"]];
    const seen = new Set();
    const out = [];
    for (const [r, q] of list) {
        const c = mk(r, q), k = c.root + ":" + q;
        if (!seen.has(k)) {
            seen.add(k);
            out.push(c);
        }
    }
    return out;
}
/** Quality groups for the search filter chips. */
export const CHORD_GROUPS = ["All", "Major", "Minor", "Dominant", "Diminished",
    "Augmented", "Suspended", "Extensions"];
export function chordGroup(quality) {
    const q = normalizeQuality(quality);
    if (["dim", "dim7", "m7b5", "m9b5"].includes(q))
        return "Diminished";
    if (q === "aug" || q.includes("#5") || q === "aug7" || q === "augMaj7")
        return "Augmented";
    if (q.includes("sus") || q === "quartal")
        return "Suspended";
    if (/(9|11|13)/.test(q))
        return "Extensions";
    if (q.startsWith("maj") || ["maj", "6", "add9", "6/9", "add11", "add13", "5", "majb5"].includes(q))
        return "Major";
    if (q.startsWith("m") && !q.startsWith("maj"))
        return "Minor";
    if (["7", "9", "11", "13", "7b5", "7#11", "9#11", "13#11", "7b9", "7#9", "7b13",
        "13b5", "13b9", "9b13", "7alt"].includes(q) || q.startsWith("7") || q.startsWith("13"))
        return "Dominant";
    return "Extensions";
}
const FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
/** Search every root x quality. Empty query = typical chords in key.
 * Matches chord name (sharps or flats), quality label, family and
 * formula, so "dim", "Eb", "augmented", "#11", "minor 7" all work.
 * Key-typical chords sort first. */
export function searchChords(query, group, keyRoot, keyMinor) {
    const q = (query || "").trim().toLowerCase();
    const typical = typicalChords(keyRoot, keyMinor);
    const typicalKeys = new Set(typical.map(c => c.root + ":" + c.quality));
    if (!q && (group === "All" || !group))
        return typical;
    const out = [];
    for (let root = 0; root < 12; root++)
        for (const t of CHORD_CATALOGUE) {
            if (group && group !== "All" && chordGroup(t.id) !== group)
                continue;
            const c = { root, quality: t.id };
            if (q) {
                const hay = (chordName(c) + " " + FLAT_NAMES[root] + t.suffix + " " +
                    t.label + " " + t.family + " " + t.formula + " " + chordGroup(t.id))
                    .toLowerCase();
                if (!q.split(/\s+/).every(w => hay.includes(w)))
                    continue;
            }
            out.push(c);
        }
    return out.sort((a, b) => (typicalKeys.has(b.root + ":" + b.quality) ? 1 : 0) -
        (typicalKeys.has(a.root + ":" + a.quality) ? 1 : 0));
}
export const GENRES = [
    { id: "any", label: "Any style", blurb: "Everything, no emphasis.", emphasis: [] },
    { id: "blues", label: "Blues", blurb: "Dominant 7ths everywhere, #9, 12-bar form, turnarounds.", emphasis: ["7", "9", "7#9", "13", "7sus4", "9sus4", "dim7"] },
    { id: "jazz", label: "Jazz", blurb: "ii-V-I, tritone subs, altered dominants, extensions.", emphasis: ["min7", "m9", "m11", "7", "9", "13", "maj7", "maj9", "maj7#11", "m7b5", "dim7", "7alt", "7b9", "7#9", "7b13", "13#5", "7#11"] },
    { id: "pop", label: "Pop / rock", blurb: "I-V-vi-IV, add9 and sus colour, borrowed bVII.", emphasis: ["maj", "min", "add9", "sus2", "sus4", "6", "maj7", "min7", "5"] },
    { id: "folk", label: "Folk / country", blurb: "I-IV-V, sus and add9, walking bass slash chords.", emphasis: ["maj", "min", "sus4", "sus2", "add9", "6", "7", "min7"] },
    { id: "classical", label: "Classical", blurb: "Functional harmony, Neapolitan, augmented sixth, deceptive cadences.", emphasis: ["maj", "min", "7", "dim", "dim7", "aug", "m7b5", "maj7"] },
    { id: "modal", label: "Minor / modal", blurb: "Aeolian and Dorian loops, bVI-bVII, Andalusian cadence.", emphasis: ["min", "min7", "m9", "m11", "m13", "maj", "sus4", "quartal", "mMaj7"] },
    { id: "gospel", label: "Gospel / soul", blurb: "Plagal amens, 9sus, secondary dominants, rich 13ths.", emphasis: ["maj", "maj7", "maj9", "min7", "m9", "7", "9", "13", "9sus4", "13sus4", "dim7"] },
];
export function genreEmphasis(g) {
    const f = GENRES.find(x => x.id === g);
    return f ? f.emphasis : [];
}
/** Demo progression per genre, in the given key, chord-note melody. */
export function genreDemo(genre, keyRoot = 0) {
    const K = keyRoot;
    const prog = {
        blues: [[0, "7"], [5, "7"], [0, "7"], [0, "7#9"], [5, "7"], [5, "7"], [0, "7"], [0, "7"], [7, "7"], [5, "7"], [0, "7"], [7, "9"]],
        jazz: [[2, "m9"], [7, "7alt"], [0, "maj9"], [9, "7b9"], [2, "m9"], [1, "7#11"], [0, "maj7#11"], [9, "13#5"]],
        pop: [[0, "maj"], [7, "maj"], [9, "min"], [5, "add9"], [0, "maj"], [7, "sus4"], [9, "min7"], [5, "maj"]],
        folk: [[0, "maj"], [5, "maj"], [0, "maj"], [7, "7"], [0, "maj"], [9, "min"], [5, "sus4"], [7, "7"]],
        classical: [[0, "maj"], [9, "min"], [2, "min"], [7, "7"], [0, "maj"], [1, "maj"], [7, "7"], [0, "maj"]],
        modal: [[0, "min7"], [10, "maj"], [8, "maj"], [7, "7"], [0, "min7"], [10, "maj"], [8, "maj"], [7, "7b9"]],
        gospel: [[0, "maj9"], [4, "min7"], [5, "maj9"], [5, "m9"], [0, "maj9"], [9, "7"], [2, "m9"], [7, "13sus4"]],
        any: [[0, "maj"], [0, "13#5"], [4, "maj"], [5, "maj"]],
    };
    const list = prog[genre] || prog.any;
    const bars = list.map(([r, q]) => emptyBar({ root: (K + r) % 12, quality: q }));
    bars.forEach((bar, i) => {
        const pal = melodyPalette(bar.chord).filter(n => n >= 64 && n <= 79);
        if (pal.length)
            bar.melody = [pal[i % pal.length], null, pal[(i + 2) % pal.length], null,
                pal[(i + 1) % pal.length], null, null, null];
    });
    const label = (GENRES.find(g => g.id === genre) || GENRES[0]).label;
    return { title: `${label} demo`, keyRoot: K, keyMinor: genre === "modal",
        tempo: genre === "blues" ? 84 : genre === "jazz" ? 120 : 96, bars, genre };
}
/** Plain-words chord transition suggestions, scored by voice leading
 *  (common tones kept + semitone moves). Research basis: functional
 *  harmony (descending fifths, ii-V-I), secondary dominants, modal
 *  interchange, Neapolitan / augmented-sixth, tritone substitution,
 *  diminished passing chords, chromatic mediants, deceptive cadence. */
export function suggestNext(curIn, keyRoot, keyMinor, genre = "any") {
    const cur = { ...curIn, quality: normalizeQuality(curIn.quality) };
    const out = [];
    const rel = ((cur.root - keyRoot) % 12 + 12) % 12;
    const nm = (r) => NOTE_NAMES[((r % 12) + 12) % 12];
    const add = (root, quality, reason, bass) => {
        const chord = { root: ((root % 12) + 12) % 12, quality };
        if (bass !== undefined)
            chord.bass = ((bass % 12) + 12) % 12;
        const vl = voiceLeadingScore(cur, chord);
        out.push({ chord, score: vl.score,
            reason: reason + ` [voice leading: ${vl.common} common tone${vl.common === 1 ? "" : "s"}, ${vl.semitone} semitone move${vl.semitone === 1 ? "" : "s"}]` });
    };
    const q = cur.quality;
    const isDom = ["7", "9", "11", "13", "7b9", "7#9", "7b13", "7alt", "7b5", "aug7", "13#5", "9sus4", "7sus4"].includes(q)
        || q.startsWith("7b") || q.startsWith("7#") || q.startsWith("13") && q !== "13sus4";
    // Genre first: the moves that define the style.
    if (genre === "blues") {
        add(cur.root, "7", `Blues: make it a dominant 7th — in blues even I and IV are 7ths, the flat 7th is the grit.`);
        add(keyRoot + 5, "7", `Blues IV7 — the 12-bar lift (quick change if it comes in bar 2).`);
        add(keyRoot + 7, "7", `Blues V7 — top of the turnaround, falls back to I.`);
        add(cur.root, "7#9", `The #9 "Hendrix chord" — major and minor third at once, pure blues-rock tension.`);
        add(keyRoot, "9", `Back to I9 to start the 12 bars again.`);
    }
    else if (genre === "jazz") {
        add(keyRoot + 2, "m9", `Jazz ii9 — start of ii-V-I, extensions are the colour.`);
        add(keyRoot + 7, "7alt", `Altered V — every tension bent, maximum pull home.`);
        add(keyRoot + 1, "7#11", `Tritone-substitute V with #11 — bass slides a semitone into I.`);
        add(keyRoot, "maj7#11", `Lydian Imaj7#11 — home, but floating.`);
        add(keyRoot + 9, "7b9", `V/vi — secondary dominant, turnaround starts (I-vi-ii-V).`);
    }
    else if (genre === "pop") {
        add(keyRoot + 7, "maj", `Pop V — I-V-vi-IV is the four-chord loop under half of pop.`);
        add(keyRoot + 9, "min", `Pop vi — the sad turn in the loop.`);
        add(keyRoot + 5, "add9", `Pop IVadd9 — open, ringing colour, no seventh needed.`);
        add(keyRoot + 10, "maj", `Borrowed bVII — rock lift, Mixolydian.`);
    }
    else if (genre === "folk") {
        add(keyRoot + 5, "maj", `Folk IV — I-IV-V is the whole map, sing over it.`);
        add(keyRoot + 7, "7", `Folk V7 — the one dominant, pulls home.`);
        add(cur.root, "sus4", `Suspend it — folk/country sus4 resolving to the major chord is the sound of open strings.`);
        add(keyRoot + 9, "min", `vi — the relative minor verse chord.`);
    }
    else if (genre === "classical") {
        add(keyRoot + 1, "maj", `Neapolitan bII, first inversion — classical drama leaning into V.`, keyRoot + 5);
        add(keyRoot + 8, "7", `Augmented-sixth colour — resolves outward to V.`);
        add(keyRoot + 1, "dim7", `Diminished passing chord — bass climbs by semitone.`);
        add(keyRoot + 9, "min", `Deceptive cadence to vi — avoid the full stop.`);
    }
    else if (genre === "modal") {
        add(keyRoot + 10, "maj", `bVII — Aeolian loop, never quite lands, that is the point.`);
        add(keyRoot + 8, "maj", `bVI — Andalusian cadence step: i-bVII-bVI-V.`);
        add(keyRoot + 7, "7b9", `Andalusian V — the flamenco/minor dominant at the end of the fall.`);
        add(keyRoot, "m11", `Dorian im11 — minor with a raised 6th glow (the 13th in the chord).`);
    }
    else if (genre === "gospel") {
        add(keyRoot + 5, "maj9", `Gospel IVmaj9 — the plagal "amen" side, rich and warm.`);
        add(keyRoot + 5, "m9", `Borrowed iv9 — the gospel sigh before coming home.`);
        add(keyRoot + 7, "13sus4", `Soul V13sus — suspended dominant, resolves when it is ready.`);
        add(keyRoot + 4, "min7", `iii7 — gospel walk-up: I-iii-IV.`);
        add(keyRoot + 9, "7", `V/vi secondary dominant — gospel turnaround engine.`);
    }
    // Jeff's example, corrected: "augmented 13th" is not the standard
    // symbol; C13#5 (1 3 #5 b7 9 13) is. C -> C13#5 -> E works because
    // E and G# are common tones into E major and Bb slides up to B.
    if (q === "maj") {
        add(cur.root, "13#5", `${chordName(cur)}13#5 between ${chordName(cur)} and ${nm(cur.root + 4)} major: the raised 5th (${nm(cur.root + 8)}) ` +
            `becomes the 3rd of ${nm(cur.root + 4)} major and the flat 7th slides up a semitone — ` +
            `it sounds like it is waiting to fall into the next chord. (Standard symbol for what gets called an "augmented 13th".)`);
        add(cur.root + 4, "maj", `${nm(cur.root + 4)} major is a chromatic mediant — same shape, a major third up. ` +
            `Bright and filmic; bridge it with ${chordName(cur)}13#5 if the jump feels bare.`);
        add(cur.root + 8, "maj", `${nm(cur.root + 8)} major, the other chromatic mediant (major third down) — darker, borrowed-feeling.`);
        add(cur.root, "aug", `Same root, raise the 5th: ${chordName(cur)}aug leans upward and wants to resolve a semitone up.`);
        add(cur.root, "7", `Turn it into a dominant (${chordName(cur)}7) and it becomes V of ${nm(cur.root + 5)} — a secondary dominant pulling a fourth up.`);
    }
    if (q === "aug" || q === "aug7" || q === "13#5") {
        add(cur.root + 4, "maj", `The raised 5th (${nm(cur.root + 8)}) is already the 3rd of ${nm(cur.root + 4)} major — keep it, let the rest fall around it. The fall the augmented chord was waiting for.`);
        add(cur.root + 5, "maj", `Or fall the other way to ${nm(cur.root + 5)} major, the subdominant side.`);
        add(cur.root + 9, "min", `Or ${nm(cur.root + 9)} minor — the raised 5th becomes its root.`);
    }
    if (isDom && q !== "7sus4" && q !== "9sus4") {
        add(cur.root + 5, "maj", `A dominant wants to come home a fourth up (descending fifth): its tritone resolves inward to ${nm(cur.root + 5)} major.`);
        add(cur.root + 5, "min", `Same homecoming, sadder: ${nm(cur.root + 5)} minor.`);
        add(cur.root + 9, "min", `Deceptive cadence: dodge home to ${nm(cur.root + 9)} minor (vi instead of I) and keep the story going.`);
        add(cur.root + 6, "7", `Tritone substitution: swap in the dominant a tritone away — same tritone inside, bass walks down by semitone.`);
        add(cur.root + 1, "maj7", `Slide up a semitone to ${nm(cur.root + 1)}maj7 — the backdoor / semitone approach, smooth and jazzy.`);
    }
    if (q === "7sus4" || q === "9sus4" || q === "sus4" || q === "sus2") {
        add(cur.root, "7", `Resolve the suspension: the 4th falls to the 3rd, ${chordName(cur)}sus becomes a plain dominant.`);
        add(cur.root + 5, "maj", `Or skip the resolution and land home on ${nm(cur.root + 5)} major — the Mixolydian/soul move.`);
    }
    if (q === "dim" || q === "dim7") {
        add(cur.root + 1, "maj", `A diminished chord is a dominant with the root missing — it pulls up a semitone to ${nm(cur.root + 1)} major.`);
        add(cur.root + 1, "min", `Or up a semitone to ${nm(cur.root + 1)} minor, the classic passing-chord move.`);
        add(cur.root + 4, "dim7", `Diminished 7ths repeat every minor third — ${nm(cur.root + 4)}dim7 is the same notes, a new doorway.`);
    }
    if (q === "m7b5") {
        add(cur.root + 5, "7b9", `Half-diminished to dominant: ii-V in minor, tension rising.`);
        add(cur.root + 5, "7", `Or plain V — ii-V, then home to minor.`);
    }
    if (q === "min" || q === "min7" || q === "m9" || q === "m11") {
        add(cur.root + 5, "7", `Minor ii to V: ${nm(cur.root + 5)}7 sets up the pull home (descending fifth).`);
        add(cur.root + 3, "maj7", `Up a minor third to ${nm(cur.root + 3)}maj7 — the relative major, a window of light.`);
        add(cur.root + 10, "maj", `${nm(cur.root + 10)} major (bVII in minor) — the Mixolydian/Aeolian loop chord, rock and folk.`);
        add(cur.root + 8, "maj", `${nm(cur.root + 8)} major (VI in minor) — broad and cinematic.`);
    }
    // Functional moves in the key.
    if (!keyMinor) {
        if (rel === 0) {
            add(keyRoot + 7, "7", "V of the key — sets up the pull back home.");
            add(keyRoot + 9, "min", "vi — the relative minor, same notes, darker mood.");
            add(keyRoot + 5, "maj", "IV — lifts without leaving home.");
            add(keyRoot + 5, "min", "Borrowed iv from the parallel minor (modal interchange) — instant wistfulness, minor plagal colour.");
            add(keyRoot + 1, "maj", "Neapolitan bII (usually first inversion) — borrowed, dramatic, leans into V.", keyRoot + 5);
            add(keyRoot + 10, "maj", "Borrowed bVII — Mixolydian loop: I-bVII-IV, folk/rock, never quite lands.");
            add(keyRoot + 2, "7", "V/V — secondary dominant: borrow a dominant to tonicise ii, descending-fifths chain starts.");
            add(keyRoot + 1, "dim7", "#Idim7 — diminished passing chord between I and ii, bass climbs by semitone.");
            add(keyRoot + 8, "maj", "Borrowed bVI — modal interchange, big cinematic lift.");
            add(keyRoot + 8, "7", "Augmented-sixth colour (bVI7 here) — leans hard into V, classical drama.");
            add(keyRoot + 4, "7", "V/vi — secondary dominant aiming at the relative minor.");
        }
        if (rel === 9)
            add(keyRoot + 2, "min7", "vi to ii — the iii-vi-ii-V-I descending-fifths walk home, next stop ii.");
        if (rel === 4)
            add(keyRoot + 9, "min", "iii to vi — descending fifths, keep walking home.");
        if (rel === 2) {
            add(keyRoot + 7, "7", "ii to V — tension rising, home next.");
            add(keyRoot + 1, "7", "Tritone-substitute V: bass slides down a semitone into I.");
        }
        if (rel === 5) {
            add(keyRoot, "maj", "IV back to I — a gentle plagal landing, the 'amen' cadence.");
            add(keyRoot + 7, "7", "IV to V — build to the dominant, home after.");
        }
        if (rel === 7) {
            add(keyRoot, "maj", "V to I — home.");
            add(keyRoot + 9, "min", "V to vi — deceptive cadence, dodge home.");
        }
        if (rel === 8 && isDom)
            add(keyRoot + 7, "7", "Augmented sixth resolves outward to V.");
        if (rel === 1 && q === "maj")
            add(keyRoot + 7, "7", "Neapolitan falls to V — the classical dramatic route home.");
    }
    else {
        if (rel === 0) {
            add(keyRoot + 7, "7b9", "Major V with flat 9 in a minor key — the harmonic-minor pull home.");
            add(keyRoot + 3, "maj", "III — the relative major, a window of light.");
            add(keyRoot + 8, "maj", "VI — broad and cinematic in minor.");
            add(keyRoot + 10, "maj", "bVII — Aeolian loop chord.");
            add(keyRoot + 1, "maj", "Neapolitan bII in minor — dramatic, leans into V.", keyRoot + 5);
            add(keyRoot + 5, "min", "iv — the minor subdominant, stay in the shadows.");
        }
        if (rel === 2)
            add(keyRoot + 7, "7", "ii° to V — the minor-key walk home.");
        if (rel === 5)
            add(keyRoot, "min", "iv back to i — minor plagal landing.");
        if (rel === 7)
            add(keyRoot, "min", "V to i — home, minor.");
    }
    // De-duplicate by name, keep first (most specific) reason, best first
    // within the order written: stable sort by score would bury the
    // named moves, so keep written order and cap at 8.
    const seen = new Set();
    return out.filter(s => {
        const k = chordName(s.chord);
        if (seen.has(k))
            return false;
        seen.add(k);
        return true;
    }).slice(0, 12);
}
export function emptyBar(chord, beats = 4) {
    const bar = { chord, beats: 4, melody: [], lengths: [] };
    setBarBeats(bar, beats);
    return bar;
}
/** Delete bar i; returns the new selected index. Deleting the last
 * remaining bar replaces it with a fresh empty tonic bar, so the song
 * always has one editable bar (previously the final bar could not be
 * deleted at all). */
export function deleteBar(song, i) {
    const idx = Math.max(0, Math.min(i, song.bars.length - 1));
    if (song.bars.length > 1) {
        song.bars.splice(idx, 1);
        return Math.max(0, Math.min(idx, song.bars.length - 1));
    }
    song.bars[0] = emptyBar({ root: song.keyRoot, quality: song.keyMinor ? "min" : "maj" });
    return 0;
}
/** Clear the entire song to one fresh empty tonic bar, keeping key,
 * tempo and genre. Title resets so autosave/share do not keep the
 * old song's name. */
export function clearSong(song) {
    song.title = "Untitled";
    song.bars = [emptyBar({ root: song.keyRoot, quality: song.keyMinor ? "min" : "maj" })];
    return song;
}
export function demoSong() {
    // C major -> C13#5 -> E major, Jeff's example with the standard
    // symbol (not "aug13"), with a chord-note melody.
    const bars = [emptyBar({ root: 0, quality: "maj" }), emptyBar({ root: 0, quality: "13#5" }),
        emptyBar({ root: 4, quality: "maj" }), emptyBar({ root: 5, quality: "maj" })];
    bars[0].melody = [72, null, 76, null, 79, null, 76, null];
    bars[1].melody = [76, null, 80, null, 82, null, 81, null]; // E G# Bb A(13th)
    bars[2].melody = [76, null, null, 71, null, 68, null, null];
    bars[3].melody = [72, null, 69, null, 65, null, null, null];
    setNoteLength(bars[2], 0, 3); // dotted crotchet, drag its end to resize
    setNoteLength(bars[3], 4, 4); // minim to the end of the bar
    return { title: "Raised-fifth bridge (demo)", keyRoot: 0, keyMinor: false, tempo: 92, bars, genre: "pop" };
}
// ---- MIDI (Standard MIDI File, format 1) ----------------------------------
function vlq(n) {
    const out = [n & 0x7f];
    n >>= 7;
    while (n > 0) {
        out.unshift((n & 0x7f) | 0x80);
        n >>= 7;
    }
    return out;
}
export function songToMidi(song) {
    const TPQ = 480, step = TPQ / 2; // eighth note
    const track = (events) => {
        events.sort((a, b) => a[0] - b[0]);
        const bytes = [];
        let last = 0;
        for (const [tick, ev] of events) {
            bytes.push(...vlq(tick - last), ...ev);
            last = tick;
        }
        bytes.push(0x00, 0xff, 0x2f, 0x00);
        return [0x4d, 0x54, 0x72, 0x6b, (bytes.length >>> 24) & 255, (bytes.length >>> 16) & 255,
            (bytes.length >>> 8) & 255, bytes.length & 255, ...bytes];
    };
    const usPerBeat = Math.round(60000000 / song.tempo);
    const meta = [[0, [0xff, 0x51, 0x03, (usPerBeat >> 16) & 255, (usPerBeat >> 8) & 255, usPerBeat & 255]]];
    const chords = [], melody = [];
    let barTick = 0;
    song.bars.forEach((bar) => {
        const t0 = barTick;
        barTick += barSteps(bar) * step;
        for (const pc of chordPitchClasses(bar.chord)) {
            const n = 48 + pc;
            chords.push([t0, [0x90, n, 64]], [t0 + barSteps(bar) * step - 10, [0x80, n, 0]]);
        }
        bar.melody.forEach((n, si) => {
            if (n !== null)
                melody.push([t0 + si * step, [0x91, n, 96]], [t0 + (si + noteLengthAt(bar, si)) * step - 10, [0x81, n, 0]]);
        });
    });
    const head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, 3, (TPQ >> 8) & 255, TPQ & 255];
    return new Uint8Array([...head, ...track(meta), ...track(chords), ...track(melody)]);
}
/** Minimal MIDI reader: note on/off -> quantised eighth-step bars.
 *  Lowest note of each bar becomes a major chord root (honest heuristic). */
export function midiToBars(data, tempoHint = 120) {
    let p = 0;
    const u32 = () => (data[p++] << 24) | (data[p++] << 16) | (data[p++] << 8) | data[p++];
    const u16 = () => (data[p++] << 8) | data[p++];
    if (String.fromCharCode(...data.slice(0, 4)) !== "MThd")
        throw new Error("not a MIDI file");
    p = 4;
    const hlen = u32();
    u16();
    const ntracks = u16();
    const tpq = u16() || 480;
    p = 8 + hlen;
    const notes = [];
    const open = new Map();
    for (let t = 0; t < ntracks && p < data.length; t++) {
        if (String.fromCharCode(...data.slice(p, p + 4)) !== "MTrk")
            break;
        p += 4;
        const len = u32();
        const end = p + len;
        let tick = 0, status = 0;
        while (p < end) {
            let delta = 0;
            while (data[p] & 0x80)
                delta = (delta << 7) | (data[p++] & 0x7f);
            delta = (delta << 7) | data[p++];
            tick += delta;
            if (data[p] & 0x80)
                status = data[p++];
            const hi = status & 0xf0;
            if (status === 0xff) {
                p++;
                let l = 0;
                while (data[p] & 0x80)
                    l = (l << 7) | (data[p++] & 0x7f);
                l = (l << 7) | data[p++];
                p += l;
            }
            else if (status === 0xf0 || status === 0xf7) {
                let l = 0;
                while (data[p] & 0x80)
                    l = (l << 7) | (data[p++] & 0x7f);
                l = (l << 7) | data[p++];
                p += l;
            }
            else if (hi === 0x90 || hi === 0x80) {
                const n = data[p++], v = data[p++];
                if (hi === 0x90 && v > 0) {
                    const rec = { tick, end: tick, note: n };
                    notes.push(rec);
                    open.set((status & 0x0f) + ":" + n, rec);
                }
                else {
                    const rec = open.get((status & 0x0f) + ":" + n);
                    if (rec) {
                        rec.end = tick;
                        open.delete((status & 0x0f) + ":" + n);
                    }
                }
            }
            else if (hi === 0xc0 || hi === 0xd0)
                p += 1;
            else
                p += 2;
        }
        p = end;
    }
    if (!notes.length)
        throw new Error("no notes in MIDI file");
    const stepTicks = tpq / 2;
    const maxStep = Math.max(...notes.map(n => Math.round(n.tick / stepTicks)));
    const bars = [];
    for (let b = 0; b <= Math.floor(maxStep / STEPS); b++)
        bars.push(emptyBar({ root: 0, quality: "maj" }));
    const lowest = new Map();
    for (const { tick, end, note } of notes) {
        const s = Math.round(tick / stepTicks), b = Math.floor(s / STEPS);
        if (note >= 60) {
            if (bars[b].melody[s % STEPS] === null && !coveringNote(bars[b], s % STEPS))
                placeNote(bars[b], s % STEPS, note, Math.max(1, Math.round((end - tick) / stepTicks)));
        }
        else if (!lowest.has(b) || note < lowest.get(b))
            lowest.set(b, note);
    }
    lowest.forEach((n, b) => bars[b].chord = { root: n % 12, quality: "maj" });
    void tempoHint;
    return bars;
}
// ---- WAV -------------------------------------------------------------------
export function encodeWav(samples, sampleRate) {
    const buf = new ArrayBuffer(44 + samples.length * 2), v = new DataView(buf);
    const wstr = (o, s) => { for (let i = 0; i < s.length; i++)
        v.setUint8(o + i, s.charCodeAt(i)); };
    wstr(0, "RIFF");
    v.setUint32(4, 36 + samples.length * 2, true);
    wstr(8, "WAVEfmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, sampleRate, true);
    v.setUint32(28, sampleRate * 2, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    wstr(36, "data");
    v.setUint32(40, samples.length * 2, true);
    samples.forEach((s, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
    return new Uint8Array(buf);
}
// ---- PDF lead sheet (hand-written, no library) ------------------------------
export function songToPdf(song) {
    const esc = (s) => s.replace(/([()\\])/g, "\\$1");
    let c = `BT /F1 20 Tf 56 770 Td (${esc(song.title)}) Tj ET\n`;
    c += `BT /F1 11 Tf 56 748 Td (Key ${NOTE_NAMES[song.keyRoot]} ${song.keyMinor ? "minor" : "major"}   Tempo ${song.tempo}) Tj ET\n`;
    const perRow = 4, x0 = 56, w = 118;
    song.bars.forEach((bar, bi) => {
        const row = Math.floor(bi / perRow), col = bi % perRow;
        const x = x0 + col * w, yTop = 700 - row * 110;
        c += `BT /F1 13 Tf ${x} ${yTop + 18} Td (${esc(chordName(bar.chord))} ${barBeats(bar)} beats) Tj ET\n`;
        for (let l = 0; l < 5; l++)
            c += `${x} ${yTop - l * 8} m ${x + w - 8} ${yTop - l * 8} l S\n`;
        c += `${x} ${yTop} m ${x} ${yTop - 32} l S ${x + w - 8} ${yTop} m ${x + w - 8} ${yTop - 32} l S\n`;
        bar.melody.forEach((n, si) => {
            if (n === null)
                return;
            const nx = x + 10 + si * ((w - 24) / barSteps(bar));
            const ny = yTop - 16 - (n - 72) * 2.2; // rough pitch height
            c += `1 0 0 0.7 ${nx.toFixed(1)} ${ny.toFixed(1)} cm 4 0 m 4 2.2 2.2 3.4 0 3.4 c -2.2 3.4 -4 2.2 -4 0 c -4 -2.2 -2.2 -3.4 0 -3.4 c 2.2 -3.4 4 -2.2 4 0 c f Q\n`.replace("1 0 0 0.7", "q 1 0 0 0.7");
            const len = noteLengthAt(bar, si);
            if (len > 1) {
                const x2 = nx + (len - 1) * ((w - 24) / barSteps(bar));
                c += `2 w ${nx.toFixed(1)} ${ny.toFixed(1)} m ${x2.toFixed(1)} ${ny.toFixed(1)} l S 1 w\n`;
            }
            c += `BT /F1 6 Tf ${(nx - 6).toFixed(1)} ${(yTop - 46).toFixed(1)} Td (${esc(noteName(n))}${len > 1 ? " x" + len : ""}) Tj ET\n`;
        });
    });
    const objs = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        `<< /Length ${c.length} >>\nstream\n${c}endstream`,
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    ];
    let pdf = "%PDF-1.4\n";
    const offsets = [];
    objs.forEach((o, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = pdf.length;
    pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    offsets.forEach(o => pdf += String(o).padStart(10, "0") + " 00000 n \n");
    pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return new TextEncoder().encode(pdf);
}
// ---- Slice 5: share links, genre Sparks, sections -----------------------
export const SECTION_NAMES = ["Intro", "Verse", "Chorus", "Bridge", "12-bar", "Turnaround", "Outro"];
/** Section label in force at bar i (last label at or before i). */
export function sectionAt(song, i) {
    let cur = "";
    for (let j = 0; j <= Math.min(i, song.bars.length - 1); j++)
        if (song.bars[j].section)
            cur = song.bars[j].section;
    return cur;
}
/** Bars belonging to the section containing bar i: [start, end). */
export function sectionRange(song, i) {
    let start = 0;
    for (let j = 0; j <= i && j < song.bars.length; j++)
        if (song.bars[j].section)
            start = j;
    let end = song.bars.length;
    for (let j = start + 1; j < song.bars.length; j++)
        if (song.bars[j].section) {
            end = j;
            break;
        }
    return { start, end, name: song.bars[start]?.section || "Section" };
}
const SPARKS = {
    blues: [
        { name: "12-bar turnaround", blurb: "V7-IV7-I7-V9, the way home", prog: [[7, "7"], [5, "7"], [0, "7"], [7, "9"]] },
        { name: "Quick change", blurb: "I7-IV7-I7-I7#9", prog: [[0, "7"], [5, "7"], [0, "7"], [0, "7#9"]] },
        { name: "Slow blues lift", blurb: "I9-IV9-I9-V7", prog: [[0, "9"], [5, "9"], [0, "9"], [7, "7"]] }
    ],
    jazz: [
        { name: "ii-V-I", blurb: "ii9-Valt-Imaj9-vi7b9 turnaround start", prog: [[2, "m9"], [7, "7alt"], [0, "maj9"], [9, "7b9"]] },
        { name: "Tritone slide", blurb: "ii9-bII7#11-Imaj7#11", prog: [[2, "m9"], [1, "7#11"], [0, "maj7#11"], [9, "13#5"]] },
        { name: "Rhythm changes", blurb: "I-vi-ii-V", prog: [[0, "maj7"], [9, "7"], [2, "m9"], [7, "13"]] }
    ],
    pop: [
        { name: "Four-chord loop", blurb: "I-V-vi-IV", prog: [[0, "maj"], [7, "maj"], [9, "min"], [5, "add9"]] },
        { name: "vi-IV-I-V", blurb: "the sad-start loop", prog: [[9, "min"], [5, "maj"], [0, "maj"], [7, "maj"]] },
        { name: "Borrowed lift", blurb: "I-bVII-IV-I", prog: [[0, "maj"], [10, "maj"], [5, "maj"], [0, "maj"]] }
    ],
    folk: [
        { name: "I-IV-V", blurb: "the whole folk map", prog: [[0, "maj"], [5, "maj"], [0, "maj"], [7, "7"]] },
        { name: "Sus open strings", blurb: "Isus4-I-IV-V", prog: [[0, "sus4"], [0, "maj"], [5, "maj"], [7, "7"]] },
        { name: "vi verse", blurb: "vi-IV-I-V", prog: [[9, "min"], [5, "maj"], [0, "maj"], [7, "7"]] }
    ],
    classical: [
        { name: "Neapolitan drama", blurb: "I-bII-V-I", prog: [[0, "maj"], [1, "maj"], [7, "7"], [0, "maj"]] },
        { name: "Deceptive", blurb: "I-vi-ii-V, avoid the full stop", prog: [[0, "maj"], [9, "min"], [2, "min"], [7, "7"]] },
        { name: "Augmented sixth", blurb: "I-bVI7-V-I", prog: [[0, "maj"], [8, "7"], [7, "7"], [0, "maj"]] }
    ],
    modal: [
        { name: "Andalusian fall", blurb: "i-bVII-bVI-V", prog: [[0, "min7"], [10, "maj"], [8, "maj"], [7, "7b9"]] },
        { name: "Dorian loop", blurb: "im11-IV7-im11-bVII", prog: [[0, "m11"], [5, "7"], [0, "m11"], [10, "maj"]] },
        { name: "Aeolian drift", blurb: "i-bVI-bIII-bVII", prog: [[0, "min7"], [8, "maj"], [3, "maj"], [10, "maj"]] }
    ],
    gospel: [
        { name: "Amen walk", blurb: "Imaj9-IVmaj9-iv9-Imaj9", prog: [[0, "maj9"], [5, "maj9"], [5, "m9"], [0, "maj9"]] },
        { name: "Walk-up", blurb: "I-iii-IV-V13sus", prog: [[0, "maj9"], [4, "min7"], [5, "maj9"], [7, "13sus4"]] },
        { name: "Turnaround engine", blurb: "I-V/vi-ii-V13sus", prog: [[0, "maj9"], [9, "7"], [2, "m9"], [7, "13sus4"]] }
    ],
    any: [
        { name: "Borrowed minor", blurb: "I-iv-I-V, bittersweet lift", prog: [[0, "maj9"], [5, "m9"], [0, "maj9"], [7, "7"]] },
        { name: "Four-chord loop", blurb: "I-V-vi-IV", prog: [[0, "maj"], [7, "maj"], [9, "min"], [5, "add9"]] },
        { name: "ii-V-I", blurb: "ii9-Valt-Imaj9", prog: [[2, "m9"], [7, "7alt"], [0, "maj9"], [9, "7b9"]] }
    ],
};
export function sparksFor(genre) { return SPARKS[genre] || SPARKS.any; }
/** Append a Spark as a new labelled section; returns first new bar index. */
export function appendSpark(song, spark, sectionName) {
    const start = song.bars.length;
    spark.prog.forEach(([r, q], i) => {
        const bar = emptyBar({ root: (song.keyRoot + r) % 12, quality: q });
        if (i === 0)
            bar.section = sectionName || spark.name;
        const pal = melodyPalette(bar.chord).filter(n => n >= 64 && n <= 79);
        if (pal.length)
            bar.melody = [pal[i % pal.length], null, pal[(i + 2) % pal.length], null,
                pal[(i + 1) % pal.length], null, null, null];
        song.bars.push(bar);
    });
    return start;
}
/** Duplicate the section containing bar i, inserted after it. Returns start. */
export function duplicateSection(song, i) {
    const { start, end } = sectionRange(song, i);
    const copy = JSON.parse(JSON.stringify(song.bars.slice(start, end)));
    song.bars.splice(end, 0, ...copy);
    return end;
}
/** Compact share-link encoding: whole song in the URL hash, no account. */
export function encodeSongShare(song) {
    const compact = { v: 1, t: song.title, k: song.keyRoot, m: song.keyMinor ? 1 : 0,
        bpm: song.tempo, g: song.genre || "any",
        b: song.bars.map(bar => [bar.chord.root, normalizeQuality(bar.chord.quality),
            bar.chord.bass === undefined ? -1 : bar.chord.bass, bar.section || "",
            bar.melody.map(n => n === null ? 0 : n),
            (bar.lengths || Array(bar.melody.length).fill(1)).slice(0, barSteps(bar)),
            barBeats(bar)]) };
    const bytes = new TextEncoder().encode(JSON.stringify(compact));
    let bin = "";
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function decodeSongShare(code) {
    try {
        const b64 = (code || "").replace(/-/g, "+").replace(/_/g, "/");
        const bin = atob(b64 + "=".repeat((4 - b64.length % 4) % 4));
        const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
        const c = JSON.parse(new TextDecoder().decode(bytes));
        if (!c || c.v !== 1 || !Array.isArray(c.b) || !c.b.length || c.b.length > 256)
            return null;
        const clampPc = (x) => ((Math.round(+x) || 0) % 12 + 12) % 12;
        const bars = c.b.map((raw) => {
            const [root, quality, bass, section, melody, lengths, beats] = raw;
            const bar = emptyBar({ root: clampPc(root), quality: normalizeQuality(String(quality || "maj")) }, BAR_BEAT_OPTIONS.includes(+beats) ? +beats : 4);
            if (+bass >= 0)
                bar.chord.bass = clampPc(bass);
            if (typeof section === "string" && section)
                bar.section = section.slice(0, 40);
            bar.melody = Array.from({ length: barSteps(bar) }, (_, i) => {
                const n = Array.isArray(melody) ? +melody[i] : 0;
                return n >= 21 && n <= 108 ? Math.round(n) : null;
            });
            bar.lengths = Array.from({ length: barSteps(bar) }, (_, i) => {
                const l = Array.isArray(lengths) ? +lengths[i] : 1;
                return l >= 1 && l <= barSteps(bar) ? Math.round(l) : 1;
            });
            return bar;
        });
        const genre = GENRES.some(g => g.id === c.g) ? c.g : "any";
        return { title: String(c.t || "Shared song").slice(0, 120), keyRoot: clampPc(c.k),
            keyMinor: !!c.m, tempo: Math.max(40, Math.min(240, +c.bpm || 96)), bars, genre };
    }
    catch {
        return null;
    }
}
if (typeof document !== "undefined") {
    let song = demoSong();
    try {
        const m = window.location.hash.match(/#s=([A-Za-z0-9_-]+)/);
        const shared = m ? decodeSongShare(m[1]) : null;
        if (shared)
            song = shared;
        else {
            const saved = localStorage.getItem("composer-song");
            if (saved) {
                song = JSON.parse(saved);
                song.bars.forEach(b => {
                    b.chord.quality = normalizeQuality(b.chord.quality);
                    resizeBar(b);
                });
            }
        }
    }
    catch { /* fresh */ }
    let selBar = 0, audioCtx = null, masterIn = null, mediaEl = null, playing = [], recorder = null, recChunks = [];
    let playToken = 0, searchQuery = "", searchGroup = "All", armedChord = null;
    let playhead = null, playRaf = null;
    let chordGlideToken = 0; // cancels chord-list momentum on new touch
    let suppressClick = false;
    let viewMode = "grid";
    try {
        viewMode = localStorage.getItem("composer-view") || "grid";
        const qv = new URLSearchParams(window.location.search).get("view");
        if (qv === "grid" || qv === "score" || qv === "both")
            viewMode = qv;
    }
    catch { }
    let fitMode = "song", loopBarOn = false;
    try {
        fitMode = localStorage.getItem("composer-fit") || "song";
        const qf = new URLSearchParams(window.location.search).get("fit");
        if (qf === "bar" || qf === "song")
            fitMode = qf;
    }
    catch { }
    const $ = (id) => document.getElementById(id);
    const trStr = (t) => { try { return window.lenaosI18n ? window.lenaosI18n.translate(t) : t; } catch { return t; } };
    const dockLang = () => { try { return (window.lenaosI18n && window.lenaosI18n.language) || "en"; } catch { return "en"; } };
    const save = () => {
        try {
            localStorage.setItem("composer-song", JSON.stringify(song));
            const el = $("autosave");
            if (el) {
                el.textContent = "✓ " + new Intl.DateTimeFormat(dockLang(), { hour: "2-digit", minute: "2-digit" }).format(new Date());
                el.title = "Autosaved in this browser";
            }
        }
        catch { }
    };
    const download = (bytes, name, type) => {
        const blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    };
    /** Every save/export asks for a name first: prompt for the title
     * (default = current song title, remembered in the project and
     * autosave), then a native Save-As picker where the browser has
     * one (suggested file name from the title), else a download with
     * that file name. Cancelling either step saves nothing. */
    async function saveExport(kind, ext, type, produce, suffix = "") {
        const asked = window.prompt(`Save ${kind} — title (file name will be ${filenameForTitle(song.title, ext)}):`, song.title);
        if (asked === null)
            return; // cancelled
        const title = asked.trim();
        if (title) {
            song.title = title;
            save();
            render();
        }
        const name = slugifyTitle(song.title) + suffix + "." + ext;
        const bytes = await produce();
        const blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type });
        const picker = window.showSaveFilePicker;
        if (picker) {
            try {
                const handle = await picker({ suggestedName: name,
                    types: [{ description: kind, accept: { [type]: ["." + ext.split(".").pop()] } }] });
                const writable = await handle.createWritable();
                await writable.write(blob);
                await writable.close();
                const fromName = titleFromFilename(handle.name.replace(suffix + "." + ext, ""));
                if (fromName && slugifyTitle(fromName) !== slugifyTitle(song.title)) {
                    song.title = fromName;
                    save();
                    render();
                }
                return;
            }
            catch (err) {
                if (err && err.name === "AbortError")
                    return; // cancelled picker
                // fall through to plain download
            }
        }
        download(blob, name, type);
    }
    /** Put a chord into bar bi (melody kept — it is written in the key),
     * or append it as a new bar when bi is past the end. */
    function placeChord(c, bi) {
        if (bi >= song.bars.length) {
            song.bars.push(emptyBar({ ...c }, barBeats(song.bars[selBar])));
            selBar = song.bars.length - 1;
        }
        else {
            song.bars[bi].chord = { ...c };
            selBar = bi;
        }
        armedChord = null;
        previewChord(c);
        render();
    }
    /** Chord search: typical chords in the key first, filter chips for
     * major/minor/augmented/diminished/etc, text search over every
     * root x quality. Press = hear + pick up; drag into a bar; tap a
     * bar to drop; + puts it in the selected bar. */
    function renderChordSearch() {
        const chips = $("chordGroupChips");
        chips.innerHTML = "";
        for (const g of CHORD_GROUPS) {
            const b = document.createElement("button");
            b.className = "chip" + (searchGroup === g ? " on" : "");
            b.textContent = trStr(g);
            b.setAttribute("aria-pressed", String(searchGroup === g));
            b.onclick = () => { searchGroup = g; render(); };
            chips.appendChild(b);
        }
        const results = searchChords(searchQuery, searchGroup, song.keyRoot, song.keyMinor);
        const keyName = trStr(song.keyMinor ? "{n} minor" : "{n} major").replace("{n}", NOTE_NAMES[song.keyRoot]);
        const info = $("chordSearchInfo");
        info.textContent = (!searchQuery && searchGroup === "All")
            ? trStr("Typical chords in {n} — press to hear, drag into a bar below.").replace("{n}", keyName)
            : trStr("{n} chord(s) in {n} — scroll for all").replace("{n}", new Intl.NumberFormat(dockLang()).format(results.length)).replace("{n}", keyName) +
                (searchGroup !== "All" ? " · " + trStr(searchGroup) : "") +
                (armedChord ? " · " + trStr("picked up {n} — tap a bar to drop it").replace("{n}", chordName(armedChord)) : "");
        const el = $("chordResults");
        const keepScroll = el.scrollTop; // re-render must not jump to top
        el.innerHTML = "";
        for (const c of results) {
            const deg = scaleDegreeInfo(c.root, song.keyRoot, song.keyMinor);
            const card = document.createElement("div");
            card.className = "chord-card" + (armedChord && armedChord.root === c.root &&
                armedChord.quality === c.quality ? " armed" : "");
            card.style.setProperty("--deg", deg.color);
            card.dataset.root = String(c.root);
            card.dataset.quality = c.quality;
            card.setAttribute("role", "button");
            card.tabIndex = 0;
            const note = transitionNote(c, song.keyRoot, song.keyMinor);
            card.title = `${chordName(c)} — ${chordFormula(c)}.` +
                (note ? ` ${note}.` : "") + " " + trStr("Press to hear, drag into a bar.");
            card.setAttribute("aria-label", chordName(c) + ". " + trStr("Press to hear, drag into a bar."));
            card.innerHTML =
                `<b${chordName(c).length > 6 ? ' style="font-size:11px"' : ""}>${chordName(c)}</b>` +
                    `<small><span class="roman">${chordRoman(c, song.keyRoot, song.keyMinor)}</span> · ` +
                    `${chordPitchClasses(c).map(pc => NOTE_NAMES[pc]).join(" ")}</small>` +
                    (note ? `<span class="pivot">${note}</span>` : "") +
                    `<button class="put" title="${trStr("Put {n} in selected bar {n}").replace("{n}", chordName(c)).replace("{n}", selBar + 1)}" aria-label="${trStr("Put {n} in selected bar {n}").replace("{n}", chordName(c)).replace("{n}", selBar + 1)}">+</button>`;
            card.querySelector(".put").onclick = (e) => {
                e.stopPropagation();
                placeChord(c, selBar);
            };
            card.onkeydown = (e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    armedChord = { ...c };
                    previewChord(c);
                    render();
                }
            };
            card.onpointerdown = (e) => {
                chordGlideToken++; // new touch stops momentum scroll
                if (e.target.closest && e.target.closest(".put"))
                    return;
                // Press = hear it. On touch, wait until we know it is a tap
                // or drag, not the start of a scroll swipe.
                let previewed = false;
                const hear = () => { if (!previewed) {
                    previewed = true;
                    previewChord(c);
                } };
                if (e.pointerType !== "touch")
                    hear();
                const startX = e.clientX, startY = e.clientY, startT = Date.now();
                let ghost = null, hot = null, scrolling = false, lastY = e.clientY;
                let scrollVel = 0, lastT = startT;
                const dropTarget = (x, y) => {
                    const t = document.elementFromPoint(x, y);
                    return t && t.closest ? t.closest(".bar[data-bar], #newBarDrop") : null;
                };
                const onMove = (ev) => {
                    // A quick vertical swipe on touch scrolls the chord list
                    // (Jeff: scroll around and see all chords); a held press or
                    // a sideways move drags the chord into a bar instead.
                    if (!ghost && ev.pointerType === "touch" &&
                        (scrolling || (Date.now() - startT < 280 &&
                            Math.abs(ev.clientY - startY) > 12 &&
                            Math.abs(ev.clientY - startY) > Math.abs(ev.clientX - startX) * 1.4))) {
                        scrolling = true;
                        const now = Date.now();
                        if (now > lastT)
                            scrollVel = (ev.clientY - lastY) / (now - lastT);
                        lastT = now;
                        el.scrollTop -= (ev.clientY - lastY);
                        lastY = ev.clientY;
                        return;
                    }
                    lastY = ev.clientY;
                    if (!ghost && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 9)
                        return;
                    if (!ghost) {
                        hear();
                        ghost = document.createElement("div");
                        ghost.className = "drag-ghost";
                        ghost.textContent = chordName(c);
                        document.body.appendChild(ghost);
                    }
                    ghost.style.left = ev.clientX + "px";
                    ghost.style.top = ev.clientY + "px";
                    if (ev.clientY > window.innerHeight - 70)
                        window.scrollBy(0, 14);
                    else if (ev.clientY < 120)
                        window.scrollBy(0, -14);
                    const t = dropTarget(ev.clientX, ev.clientY);
                    if (hot && hot !== t)
                        hot.classList.remove("drop-hot");
                    hot = t;
                    if (hot)
                        hot.classList.add("drop-hot");
                };
                const onUp = (ev) => {
                    window.removeEventListener("pointermove", onMove);
                    window.removeEventListener("pointerup", onUp);
                    window.removeEventListener("pointercancel", onUp);
                    if (ghost)
                        ghost.remove();
                    if (hot)
                        hot.classList.remove("drop-hot");
                    if (scrolling) { // it was a scroll, not a pickup
                        let v = scrollVel; // flick momentum, decaying
                        const token = ++chordGlideToken;
                        const glide = () => {
                            if (token !== chordGlideToken || Math.abs(v) < 0.02)
                                return;
                            el.scrollTop -= v * 16;
                            v *= 0.94;
                            requestAnimationFrame(glide);
                        };
                        if (Math.abs(v) > 0.05)
                            requestAnimationFrame(glide);
                        return;
                    }
                    hear();
                    if (ghost) { // it was a drag
                        const t = dropTarget(ev.clientX, ev.clientY);
                        if (t) {
                            placeChord(c, t.id === "newBarDrop"
                                ? song.bars.length : +t.dataset.bar);
                            return;
                        }
                        armedChord = { ...c };
                        render();
                        return;
                    }
                    // plain press: pick up / put down
                    armedChord = (armedChord && armedChord.root === c.root &&
                        armedChord.quality === c.quality) ? null : { ...c };
                    render();
                };
                window.addEventListener("pointermove", onMove);
                window.addEventListener("pointerup", onUp);
                window.addEventListener("pointercancel", onUp);
            };
            el.appendChild(card);
        }
        if (!results.length)
            el.innerHTML = `<p class="note">${trStr('No chords match — try "dim", "aug", "Eb" or clear the filter.')}</p>`;
        el.scrollTop = keepScroll;
    }
    function render() {
        save();
        $("title").value = song.title;
        $("keyRoot").value = String(song.keyRoot);
        $("keyMinor").checked = song.keyMinor;
        $("tempo").value = String(song.tempo);
        document.body.dataset.fit = fitMode;
        $("fitBar").className = fitMode === "bar" ? "view-on" : "";
        $("fitSong").className = fitMode === "song" ? "view-on" : "";
        $("loopBar").className = loopBarOn ? "view-on" : "";
        $("loopBar").setAttribute("aria-pressed", String(loopBarOn));
        renderChordSearch();
        const barsEl = $("bars");
        barsEl.innerHTML = "";
        song.bars.forEach((bar, bi) => {
            resizeBar(bar);
            const deg = scaleDegreeInfo(bar.chord.root, song.keyRoot, song.keyMinor);
            const d = document.createElement("div");
            d.className = "bar" + (bi === selBar ? " sel" : "") +
                (playhead && bi === playhead.bar ? " playing" : "");
            d.dataset.bar = String(bi);
            d.style.setProperty("--deg", deg.color);
            d.style.flexGrow = String(barBeats(bar));
            d.title = `Bar ${bi + 1}: ${chordName(bar.chord)}, ${barLengthLabel(bar)} — ${deg.label}. ` +
                `Click to edit${armedChord ? ", drop " + chordName(armedChord) + " here" : ""}, double-click to play from here.`;
            d.tabIndex = 0;
            d.setAttribute("role", "button");
            d.setAttribute("aria-pressed", String(bi === selBar));
            d.setAttribute("aria-label", trStr("Bar {n}: {n}, {n}. Activate to edit.").replace("{n}", bi + 1).replace("{n}", chordName(bar.chord)).replace("{n}", barLengthLabel(bar)));
            d.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); d.click(); } };
            d.innerHTML = (bar.section ? `<span class="section-chip">${bar.section.replace(/</g, "&lt;")}</span>` : "") +
                `<span class="roman">${chordRoman(bar.chord, song.keyRoot, song.keyMinor)}</span><b>${chordName(bar.chord)}</b>` +
                `<span>${trStr("{n} · {n} beats · {n} notes").replace("{n}", bi + 1).replace("{n}", barBeats(bar)).replace("{n}", bar.melody.filter(n => n !== null).length)}</span>`;
            d.onclick = () => {
                if (armedChord)
                    placeChord(armedChord, bi);
                else {
                    selBar = bi;
                    render();
                }
            };
            d.ondblclick = () => { selBar = bi; playFromBar(); };
            barsEl.appendChild(d);
        });
        const drop = document.createElement("div");
        drop.id = "newBarDrop";
        drop.textContent = trStr("+ new bar");
        drop.tabIndex = 0;
        drop.setAttribute("role", "button");
        drop.setAttribute("aria-label", trStr("New bar. Activate to append the picked-up chord."));
        drop.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); drop.click(); } };
        drop.title = trStr("Drop a chord here to append a new bar");
        drop.onclick = () => { if (armedChord)
            placeChord(armedChord, song.bars.length); };
        barsEl.appendChild(drop);
        const secSel = $("sectionName");
        if (secSel)
            secSel.value = song.bars[selBar].section || "";
        const secInfo = $("sectionInfo");
        if (secInfo) {
            const r = sectionRange(song, selBar);
            secInfo.textContent = r.name === "Section" ? trStr("Bars {n}–{n} (no section label)").replace("{n}", r.start + 1).replace("{n}", r.end) : trStr("Section: {n} (bars {n}–{n})").replace("{n}", trStr(r.name)).replace("{n}", r.start + 1).replace("{n}", r.end);
        }
        const legend = $("degreeLegend");
        if (legend)
            legend.innerHTML = [0, 1, 2, 3, 4, 5, 6].map(i => {
                const pc = (song.keyRoot + (song.keyMinor ? MINOR_SCALE : MAJOR_SCALE)[i]) % 12;
                const d = scaleDegreeInfo(pc, song.keyRoot, song.keyMinor);
                return `<span style="--deg:${d.color}">${d.roman} ${NOTE_NAMES[pc]}</span>`;
            }).join("") + `<span style="--deg:#ffb43a">${trStr("◆ chord tone")}</span>`;
        const bar = song.bars[selBar];
        $("genre").value = song.genre || "any";
        const g = GENRES.find(x => x.id === (song.genre || "any"));
        $("genreBlurb").textContent = g ? trStr(g.blurb) : "";
        $("selBarInfo").textContent =
            trStr("Bar {n}: {n} — length:").replace("{n}", selBar + 1).replace("{n}", chordName(bar.chord));
        const pb = $("prevBar"), nb = $("nextBar");
        if (pb)
            pb.disabled = selBar <= 0;
        if (nb)
            nb.disabled = selBar >= song.bars.length - 1;
        const bl = $("barPosLabel");
        if (bl)
            bl.textContent = trStr("Bar {n} of {n}").replace("{n}", selBar + 1).replace("{n}", song.bars.length);
        const lenEl = $("barLengthBtns");
        lenEl.innerHTML = "";
        for (const beats of BAR_BEAT_OPTIONS) {
            const b = document.createElement("button");
            b.className = barBeats(bar) === beats ? "on" : "";
            b.textContent = trStr(beats === 1 ? "{n} beat" : "{n} beats").replace("{n}", beats);
            b.title = `Chord lasts ${beats} beats (${barLengthLabel({ ...bar, beats })})`;
            b.setAttribute("aria-pressed", String(barBeats(bar) === beats));
            b.onclick = () => { setBarBeats(bar, beats); previewChord(bar.chord); render(); };
            lenEl.appendChild(b);
        }
        $("chordFormula").textContent =
            `${chordName(bar.chord)} — ${chordFormula(bar.chord)} — notes ${chordPitchClasses(bar.chord).map(pc => NOTE_NAMES[pc]).join(" ")} · ${barLengthLabel(bar)}`;
        // Melody grid: rows = notes of the KEY, columns = eighth steps
        // across the chord's length. Chord-tone rows are marked ◆.
        const grid = $("grid");
        grid.innerHTML = "";
        const steps = barSteps(bar);
        const chordPcs = chordPitchClasses(bar.chord);
        const paletteSet = new Set(keyPalette(song.keyRoot, song.keyMinor));
        bar.melody.forEach(n => { if (n !== null)
            paletteSet.add(n); });
        const palette = [...paletteSet].sort((a, b) => b - a);
        const cols = `46px repeat(${steps},minmax(46px,1fr))`;
        grid.style.minWidth = (46 + steps * 51) + "px";
        const head = document.createElement("div");
        head.className = "grow head";
        head.style.gridTemplateColumns = cols;
        head.innerHTML = "<span class='rlabel'></span>" +
            Array.from({ length: steps }, (_, i) => `<span class='cell${playhead && selBar === playhead.bar && i === playhead.step ? " playing" : ""}' data-step='${i}'>${i % 2 ? "·" : (i / 2 + 1)}</span>`).join("");
        grid.appendChild(head);
        for (const n of palette) {
            const row = document.createElement("div");
            row.className = "grow";
            row.style.gridTemplateColumns = cols;
            const ndeg = scaleDegreeInfo(n % 12, song.keyRoot, song.keyMinor);
            const isChordTone = chordPcs.includes(n % 12);
            row.innerHTML = `<span class='rlabel${isChordTone ? " chord-tone" : ""}' style='--deg:${ndeg.color}' title='${ndeg.label}${isChordTone ? " · chord tone" : ""}'>${isChordTone ? "◆" : ""}${noteName(n)}</span>`;
            for (let s = 0; s < steps; s++) {
                const cell = document.createElement("button");
                const cov = coveringNote(bar, s);
                const isStart = bar.melody[s] === n;
                const isTied = !!cov && cov.note === n && cov.start < s;
                const isEnd = !!cov && cov.note === n && s === cov.start + cov.length - 1;
                cell.className = "cell" + (isChordTone ? " chord-tone" : "") +
                    (isStart ? " on" : isTied ? " tied" : "") +
                    (isEnd ? " note-end" : "") +
                    (playhead && selBar === playhead.bar && s === playhead.step ? " playing" : "");
                cell.dataset.step = String(s);
                cell.dataset.note = String(n);
                cell.style.setProperty("--deg", ndeg.color);
                cell.title = cov && cov.note === n
                    ? `${noteName(n)} — ${LENGTH_NAMES[cov.length] || cov.length + " steps"}; drag the right end to resize`
                    : `${noteName(n)} step ${s + 1}${isChordTone ? " (chord tone)" : " (key note)"}`;
                cell.setAttribute("aria-label",
                    trStr(isStart || isTied ? "{n} step {n}, note playing" : "{n} step {n}")
                        .replace("{n}", noteName(n)).replace("{n}", s + 1) +
                    " (" + trStr(isChordTone ? "chord tone" : "key note") + ")");
                cell.setAttribute("aria-pressed", String(isStart || isTied));
                cell.textContent = isStart ? "●" : "";
                cell.onclick = () => {
                    if (suppressClick)
                        return;
                    const r = toggleNote(bar, s, n, +$("noteLength").value || 1);
                    if (r === "blocked")
                        return;
                    if (r !== "cleared")
                        preview(n);
                    render();
                };
                row.appendChild(cell);
            }
            grid.appendChild(row);
        }
        renderScore();
        $("gridWrap").style.display = viewMode === "score" ? "none" : "";
        $("score").style.display = viewMode === "grid" ? "none" : "";
        $("viewGrid").className = viewMode === "grid" ? "view-on" : "";
        $("viewScore").className = viewMode === "score" ? "view-on" : "";
        $("viewBoth").className = viewMode === "both" ? "view-on" : "";
    }
    /** Conventional staff-notation view (treble clef): chord names,
     * note values from durations (quaver/crotchet/minim/semibreve,
     * dotted and tied where needed), rests for gaps, playhead highlight.
     * Click staff to place/remove a chord note; drag a note sideways
     * to resize it, same as dragging its end in the grid. */
    const SCORE_W = 960, SCORE_SYS_H = 150, SCORE_CAP = 32; // steps per system
    let scorePlaces = [];
    /** Pack bars into systems by their beat length: width is
     * proportional to duration, wrapping at 32 eighth-steps. */
    function scoreGeom() {
        const unit = (SCORE_W - 70) / SCORE_CAP;
        const places = [];
        let sys = 0, used = 0;
        for (const bar of song.bars) {
            const steps = barSteps(bar);
            if (used > 0 && used + steps > SCORE_CAP) {
                sys++;
                used = 0;
            }
            const w = steps * unit;
            places.push({ x: 60 + used * unit, sys, w, stepW: (w - 20) / steps });
            used += steps;
        }
        scorePlaces = places;
        return { height: (sys + 1) * SCORE_SYS_H + 16, places };
    }
    function renderScore() {
        const el = $("score");
        if (!el)
            return;
        const { height, places } = scoreGeom();
        const gap = 10; // staff line spacing
        const pcLetter = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6]; // C C# D D# E F F# G G# A A# B
        const pcSharp = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
        const diatonic = (midi) => (Math.floor(midi / 12) - 1) * 7 + pcLetter[midi % 12];
        let svg = `<svg viewBox="0 0 ${SCORE_W} ${height}" role="img" ` +
            `aria-label="Score notation" xmlns="http://www.w3.org/2000/svg">`;
        song.bars.forEach((bar, bi) => {
            const place = places[bi], barW = place.w, sys = place.sys;
            const bx = place.x, top = 46 + sys * SCORE_SYS_H; // top staff line (F5)
            const stepW = place.stepW, steps = barSteps(bar);
            const xAt = (s) => bx + 10 + s * stepW + stepW / 2;
            const yAt = (midi) => top + (38 - diatonic(midi)) * (gap / 2);
            if (bx === 60)
                svg += `<text x="14" y="${top + 34}" class="clef">𝄞</text>`;
            if (bi === selBar)
                svg += `<rect x="${bx}" y="${top - 30}" width="${barW}" height="104" class="score-sel"/>`;
            if (playhead && bi === playhead.bar)
                svg += `<rect x="${bx + 10 + playhead.step * stepW}" y="${top - 26}" width="${stepW}" ` +
                    `height="96" class="score-playcol"/>`;
            svg += `<text x="${bx + 8}" y="${top - 34}" class="score-chord">${chordName(bar.chord)}${barBeats(bar) !== 4 ? " · " + barBeats(bar) + " beats" : ""}</text>`;
            svg += `<text x="${bx + barW - 16}" y="${top - 34}" class="score-barnum">${bi + 1}</text>`;
            for (let l = 0; l < 5; l++)
                svg += `<line x1="${bx}" y1="${top + l * gap}" x2="${bx + barW}" y2="${top + l * gap}" class="staff"/>`;
            svg += `<line x1="${bx + barW}" y1="${top}" x2="${bx + barW}" y2="${top + 4 * gap}" class="staff"/>`;
            // rests for gaps, notes with values from durations
            let s = 0;
            while (s < steps) {
                const cov = coveringNote(bar, s);
                if (!cov || cov.start !== s) {
                    if (cov) {
                        s = cov.start + cov.length;
                        continue;
                    }
                    let gapLen = 0;
                    while (s + gapLen < steps && !coveringNote(bar, s + gapLen))
                        gapLen++;
                    let at = s;
                    for (const part of decomposeDuration(gapLen)) {
                        const x = xAt(at) + (part.steps - 1) * stepW / 2, mid = top + 2 * gap;
                        const cls = "rest" + (playhead && bi === playhead.bar &&
                            playhead.step >= at && playhead.step < at + part.steps ? " playing" : "");
                        if (part.steps >= 8)
                            svg += `<rect x="${x - 7}" y="${top + gap}" width="14" height="5" class="${cls}"/>`;
                        else if (part.steps >= 4)
                            svg += `<rect x="${x - 7}" y="${mid - 5}" width="14" height="5" class="${cls}"/>`;
                        else if (part.steps >= 2)
                            svg += `<path d="M ${x + 4} ${mid - 14} l -8 10 l 9 4 l -9 12" class="${cls} rest-stroke"/>`;
                        else
                            svg += `<path d="M ${x + 5} ${mid - 14} l -8 26" class="${cls} rest-stroke"/>` +
                                `<circle cx="${x - 1}" cy="${mid - 8}" r="4" class="${cls}"/>`;
                        if (part.dotted)
                            svg += `<circle cx="${x + 14}" cy="${mid - gap / 2}" r="2.2" class="${cls}"/>`;
                        at += part.steps;
                    }
                    s += gapLen;
                    continue;
                }
                const n = cov.note, y = yAt(n);
                const playing = playhead && bi === playhead.bar &&
                    playhead.step >= s && playhead.step < s + cov.length;
                svg += `<g class="score-note${playing ? " playing" : ""}" data-bar="${bi}" ` +
                    `data-step="${s}" data-note="${n}">` +
                    `<title>${noteName(n)} ${noteValueName(cov.length)} — drag sideways to resize, click head to remove</title>`;
                let at = s, prevX = 0;
                for (const part of decomposeDuration(cov.length)) {
                    const x = xAt(at) + (part.steps - 1) * stepW / 2;
                    const open = part.steps >= 4; // minim and longer: open head
                    const stemDown = n >= 71;
                    const sx = stemDown ? x - 6.5 : x + 6.5, sy = stemDown ? y + 34 : y - 34;
                    for (let d = 28; d >= diatonic(n); d -= 2)
                        if (d < 30)
                            svg += `<line x1="${x - 11}" y1="${top + (38 - d) * gap / 2}" x2="${x + 11}" y2="${top + (38 - d) * gap / 2}" class="staff"/>`;
                    for (let d = 40; d <= diatonic(n); d += 2)
                        svg += `<line x1="${x - 11}" y1="${top + (38 - d) * gap / 2}" x2="${x + 11}" y2="${top + (38 - d) * gap / 2}" class="staff"/>`;
                    if (pcSharp[n % 12])
                        svg += `<text x="${x - 19}" y="${y + 5}" class="accidental">♯</text>`;
                    if (prevX)
                        svg += `<path d="M ${prevX + 7} ${y + 9} Q ${(prevX + x) / 2} ${y + 17} ${x - 7} ${y + 9}" class="tie"/>`;
                    svg += `<ellipse cx="${x}" cy="${y}" rx="7" ry="5" ` +
                        `transform="rotate(-15 ${x} ${y})" class="notehead${open ? " open" : ""}"/>`;
                    if (part.steps < 8) {
                        svg += `<line x1="${sx}" y1="${y}" x2="${sx}" y2="${sy}" class="stem"/>`;
                        if (part.steps === 1)
                            svg += `<path d="M ${sx} ${sy} q 10 ${stemDown ? -4 : 4} 8 ${stemDown ? -16 : 16}" class="flag"/>`;
                    }
                    if (part.dotted)
                        svg += `<circle cx="${x + 13}" cy="${y - (diatonic(n) % 2 ? 0 : gap / 2)}" r="2.2" class="dot"/>`;
                    prevX = x;
                    at += part.steps;
                }
                svg += `</g>`;
                s += cov.length;
            }
        });
        el.innerHTML = svg + "</svg>";
    }
    /** Score editing: click staff places/removes the nearest key note;
     * drag a note sideways resizes it (snaps to quaver steps). */
    function initScoreEdit() {
        const el = $("score");
        if (!el)
            return;
        el.addEventListener("pointerdown", (e) => {
            const svgEl = el.querySelector("svg");
            if (!svgEl)
                return;
            const rect = svgEl.getBoundingClientRect();
            const { height, places } = scoreGeom();
            const vx = (e.clientX - rect.left) / rect.width * SCORE_W;
            const vy = (e.clientY - rect.top) / rect.height * height;
            const sys = Math.floor((vy - 16) / SCORE_SYS_H);
            const bi = places.findIndex(pl => pl.sys === sys && vx >= pl.x && vx < pl.x + pl.w);
            if (bi < 0)
                return;
            const bar = song.bars[bi], bx = places[bi].x;
            const stepW = places[bi].stepW;
            const step = Math.max(0, Math.min(barSteps(bar) - 1, Math.floor((vx - bx - 10) / stepW)));
            const noteEl = e.target.closest ? e.target.closest(".score-note") : null;
            let moved = false, applied = 0;
            const startX = e.clientX;
            const onMove = (ev) => {
                if (!noteEl)
                    return;
                const dxSteps = Math.round((ev.clientX - startX) / rect.width * SCORE_W / stepW);
                if (dxSteps !== 0) {
                    moved = true;
                    suppressClick = true;
                    const st = +noteEl.dataset.step;
                    const nl = setNoteLength(bar, st, noteLengthAt(bar, st) + dxSteps - applied);
                    applied = dxSteps;
                    const ro = $("dragReadout");
                    if (ro)
                        ro.textContent = durationReadout(nl);
                    selBar = bi;
                    render();
                }
            };
            const onUp = (ev) => {
                window.removeEventListener("pointermove", onMove);
                window.removeEventListener("pointerup", onUp);
                if (moved) {
                    setTimeout(() => { suppressClick = false; }, 50);
                    return;
                }
                if (suppressClick)
                    return;
                selBar = bi;
                if (noteEl && +noteEl.dataset.bar === bi) {
                    const st = +noteEl.dataset.step;
                    bar.melody[st] = null;
                    if (bar.lengths)
                        bar.lengths[st] = 1;
                }
                else {
                    const top = 46 + sys * SCORE_SYS_H;
                    const dia = 38 - Math.round((vy - top) / 5);
                    const approx = (Math.floor(dia / 7) + 1) * 12 + [0, 2, 4, 5, 7, 9, 11][((dia % 7) + 7) % 7];
                    const pal = keyPalette(song.keyRoot, song.keyMinor);
                    const n = pal.reduce((a, b) => Math.abs(b - approx) < Math.abs(a - approx) ? b : a, pal[0]);
                    const cov = coveringNote(bar, step);
                    if (!cov) {
                        placeNote(bar, step, n, +$("noteLength").value || 1);
                        preview(n);
                    }
                    else if (cov.note === n) {
                        bar.melody[cov.start] = null;
                        if (bar.lengths)
                            bar.lengths[cov.start] = 1;
                    }
                    else
                        return;
                }
                render();
                void ev;
            };
            window.addEventListener("pointermove", onMove);
            window.addEventListener("pointerup", onUp);
        });
    }
    /** iOS: pure WebAudio runs in the ambient session, muted by the
     * ring/silent switch while state reads "running". Setting the
     * audio session to "playback" (Safari 16.4+) exempts it, like an
     * <audio> element. Record switches to "play-and-record" first. */
    function setAudioSession(type) {
        try {
            if (navigator.audioSession)
                navigator.audioSession.type = type;
        }
        catch { }
    }
    function updateSoundState() {
        const el = $("soundState");
        if (!el)
            return;
        const on = !!audioCtx && audioCtx.state === "running" &&
            (!mediaEl || !mediaEl.paused);
        el.textContent = trStr(on ? "🔊 Sound on" : "🔇 Tap for sound");
        el.setAttribute("aria-pressed", String(on));
        el.title = trStr(on ? "Audio is running" : "Tap to enable sound (needed on iPhone: silent switch + interrupted audio)");
    }
    /** Master chain: gain -> compressor -> out, with a generated-impulse
     * reverb send, so raw oscillators sound like an instrument. */
    function masterChain(ac, dest) {
        const input = ac.createGain();
        input.gain.value = 0.9;
        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -18;
        comp.ratio.value = 4;
        input.connect(comp);
        comp.connect(dest);
        try {
            const conv = ac.createConvolver(), wet = ac.createGain();
            const len = Math.floor(ac.sampleRate * 1.6);
            const ir = ac.createBuffer(2, len, ac.sampleRate);
            for (let ch = 0; ch < 2; ch++) {
                const d = ir.getChannelData(ch);
                for (let i = 0; i < len; i++)
                    d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
            }
            conv.buffer = ir;
            wet.gain.value = 0.16;
            input.connect(conv);
            conv.connect(wet);
            wet.connect(comp);
        }
        catch { /* reverb is a nicety, never a blocker */ }
        return input;
    }
    const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    /** Create/resume audio inside the user gesture and AWAIT it, so
     * notes are never scheduled into a suspended/interrupted context
     * (iOS reports "interrupted" after lock/tab-switch/call).
     * Stronger iPhone route (Jeff: still silent 30 Dec, WAV fine in
     * VLC): on iOS do NOT send WebAudio to ctx.destination (ambient
     * session, muted by silent switch, and audioSession.type is not
     * honoured everywhere). Route master -> MediaStreamDestination
     * -> a real <audio playsinline> element, which iOS treats as
     * media playback like the MP3 player. Also play a silent buffer
     * synchronously in the gesture to unlock the context. */
    async function ensureAudio() {
        setAudioSession("playback");
        if (!audioCtx) {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            let dest = audioCtx.destination;
            if (isIOS && audioCtx.createMediaStreamDestination) {
                try {
                    const msd = audioCtx.createMediaStreamDestination();
                    mediaEl = document.createElement("audio");
                    mediaEl.setAttribute("playsinline", "");
                    mediaEl.setAttribute("webkit-playsinline", "");
                    mediaEl.autoplay = true;
                    mediaEl.srcObject = msd.stream;
                    mediaEl.style.display = "none";
                    document.body.appendChild(mediaEl);
                    dest = msd;
                }
                catch {
                    mediaEl = null;
                    dest = audioCtx.destination;
                }
            }
            masterIn = masterChain(audioCtx, dest);
            audioCtx.addEventListener?.("statechange", updateSoundState);
        }
        // Synchronous silent-buffer unlock inside the tap gesture.
        try {
            const b = audioCtx.createBuffer(1, 1, audioCtx.sampleRate);
            const src = audioCtx.createBufferSource();
            src.buffer = b;
            src.connect(audioCtx.destination);
            src.start(0);
        }
        catch { }
        if (audioCtx.state !== "running") {
            try {
                await audioCtx.resume();
            }
            catch { }
        }
        if (mediaEl && mediaEl.paused) {
            try {
                await mediaEl.play();
            }
            catch { }
        }
        updateSoundState();
        return audioCtx;
    }
    function voice(ac, dest, midi, t, dur, kind, gainV) {
        const f = 440 * Math.pow(2, (midi - 69) / 12);
        const o = ac.createOscillator(), g = ac.createGain(), flt = ac.createBiquadFilter();
        o.frequency.value = f;
        o.type = kind === "strings" ? "sawtooth" : "triangle";
        flt.type = "lowpass";
        flt.frequency.value = kind === "strings" ? 1400 : kind === "organ" ? 1800 : 3200;
        const attack = kind === "strings" ? 0.25 : kind === "organ" ? 0.04 : 0.01;
        // gentle deterministic velocity variation, organ softened
        const vel = 0.92 + ((midi * 7 + Math.round(t * 10)) % 5) * 0.02;
        const peak = gainV * vel * (kind === "organ" ? 0.55 : 1);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(peak, t + attack);
        if (kind === "pluck" || kind === "piano")
            g.gain.exponentialRampToValueAtTime(0.001, t + Math.min(dur, Math.max(kind === "pluck" ? 0.5 : 1.4, dur * 0.95)));
        else {
            g.gain.setValueAtTime(peak, t + Math.max(attack, dur - 0.08));
            g.gain.linearRampToValueAtTime(0, t + dur);
        }
        o.connect(flt);
        flt.connect(g);
        g.connect(dest);
        o.start(t);
        o.stop(t + dur + 0.05);
        playing.push(o);
        if (kind === "organ") { // soft octave harmonic, not square buzz
            const o2 = ac.createOscillator(), g2 = ac.createGain();
            o2.type = "sine";
            o2.frequency.value = f * 2;
            g2.gain.setValueAtTime(0, t);
            g2.gain.linearRampToValueAtTime(peak * 0.3, t + attack);
            g2.gain.setValueAtTime(peak * 0.3, t + Math.max(attack, dur - 0.08));
            g2.gain.linearRampToValueAtTime(0, t + dur);
            o2.connect(g2);
            g2.connect(dest);
            o2.start(t);
            o2.stop(t + dur + 0.05);
            playing.push(o2);
        }
    }
    async function preview(midi) {
        const ac = await ensureAudio();
        voice(ac, masterIn, midi, ac.currentTime + 0.02, 0.6, $("melodyInst").value, 0.25);
    }
    async function previewChord(c) {
        const ac = await ensureAudio(), t = ac.currentTime + 0.02;
        for (const pc of chordPitchClasses(c))
            voice(ac, masterIn, 48 + pc, t, 1.1, $("chordInst").value, 0.10);
        voice(ac, masterIn, 36 + (c.bass ?? c.root), t, 1.1, $("chordInst").value, 0.14);
        voice(ac, masterIn, 48 + (c.bass ?? c.root), t, 1.1, $("chordInst").value, 0.05); // phone-speaker bass
    }
    function schedule(ac, destIn, t0, startBar = 0, barCount = song.bars.length) {
        const dest = (ac === audioCtx && masterIn) ? masterIn : masterChain(ac, destIn);
        const stepDur = 60 / song.tempo / 2;
        let offset = 0;
        song.bars.slice(startBar, startBar + barCount).forEach((bar) => {
            const bt = t0 + offset * stepDur, dur = barSteps(bar) * stepDur;
            for (const pc of chordPitchClasses(bar.chord))
                voice(ac, dest, 48 + pc, bt, dur, $("chordInst").value, 0.10);
            voice(ac, dest, 36 + (bar.chord.bass ?? bar.chord.root), bt, dur, $("chordInst").value, 0.14); // bass / slash note
            voice(ac, dest, 48 + (bar.chord.bass ?? bar.chord.root), bt, dur, $("chordInst").value, 0.05); // octave-up for phone speaker
            bar.melody.forEach((n, si) => {
                if (n !== null)
                    voice(ac, dest, n, bt + si * stepDur, stepDur * noteLengthAt(bar, si) * 1.05, $("melodyInst").value, 0.28);
            });
            offset += barSteps(bar);
        });
        return offset * stepDur;
    }
    function clearPlayhead() {
        if (playRaf !== null) {
            cancelAnimationFrame(playRaf);
            playRaf = null;
        }
        if (playhead) {
            playhead = null;
            render();
        }
    }
    function stop() {
        playToken++;
        playing.forEach(o => { try {
            o.stop();
        }
        catch { } });
        playing = [];
        clearPlayhead();
    }
    /** Light the quaver column that is sounding, in time with the audio
     * clock the notes were scheduled on; follow the playing bar in the
     * grid; clear the highlight at the end (no loop mode). */
    function startPlayhead(ac, t0, startBar = 0, barCount = song.bars.length, loop = false) {
        const tempo = song.tempo;
        const tick = () => {
            const counts = song.bars.slice(startBar, startBar + barCount).map(barSteps);
            const pos = playbackPosition(ac.currentTime - t0, tempo, startBar, counts, loop);
            if (!pos) {
                if (ac.currentTime < t0) {
                    playRaf = requestAnimationFrame(tick);
                    return;
                }
                playRaf = null;
                playhead = null;
                render();
                return; // finished: clear
            }
            if (!playhead || pos.bar !== playhead.bar || pos.step !== playhead.step) {
                playhead = pos;
                if (pos.bar !== selBar) {
                    selBar = pos.bar;
                    render();
                }
                else
                    document.querySelectorAll("#grid .cell").forEach((c) => c.classList.toggle("playing", +c.dataset.step === pos.step));
                document.querySelectorAll("#bars .bar").forEach((c, i) => c.classList.toggle("playing", i === pos.bar));
                document.querySelectorAll("#overview .ov").forEach((c, i) => c.classList.toggle("playing", i === pos.bar));
                if (viewMode !== "grid")
                    renderScore();
            }
            playRaf = requestAnimationFrame(tick);
        };
        playRaf = requestAnimationFrame(tick);
    }
    async function playRange(startBar, barCount, loop = false) {
        stop();
        const token = ++playToken;
        const ac = await ensureAudio();
        if (token !== playToken)
            return; // stopped/superseded while unlocking
        const t0 = ac.currentTime + 0.08;
        if (loop) {
            // Schedule several passes ahead; Stop cuts them. Playhead wraps.
            const passDur = totalSteps(song.bars.slice(startBar, startBar + barCount)) * 60 / song.tempo / 2;
            for (let pass = 0; pass < 32; pass++)
                schedule(ac, ac.destination, t0 + pass * passDur, startBar, barCount);
        }
        else
            schedule(ac, ac.destination, t0, startBar, barCount);
        startPlayhead(ac, t0, startBar, barCount, loop);
    }
    function playFromBar() {
        if (loopBarOn)
            playRange(selBar, 1, true);
        else
            playRange(selBar, song.bars.length - selBar);
    }
    /** Drag the right-hand end of a note to lengthen/shorten it.
     * Mouse and touch (pointer events), snaps to quaver steps. */
    function initNoteDrag() {
        const grid = $("grid");
        grid.addEventListener("pointerdown", (e) => {
            const cell = e.target.closest ? e.target.closest(".cell[data-note]") : null;
            if (!cell)
                return;
            const bar = song.bars[selBar], s = +cell.dataset.step, n = +cell.dataset.note;
            const cov = coveringNote(bar, s);
            if (!cov || cov.note !== n)
                return;
            const rect = cell.getBoundingClientRect();
            const handleZone = Math.max(14, rect.width * 0.35);
            const isEnd = s === cov.start + cov.length - 1;
            if (!isEnd || e.clientX < rect.right - handleZone)
                return; // only the end handle
            e.preventDefault();
            const start = cov.start;
            const rowCells = cell.parentElement.querySelectorAll(".cell[data-note]");
            const first = rowCells[0].getBoundingClientRect();
            const pitch = rowCells.length > 1
                ? rowCells[1].getBoundingClientRect().left - first.left : rect.width;
            let moved = false;
            const onMove = (ev) => {
                const len = Math.round((ev.clientX - first.left - start * pitch) / pitch);
                const actual = setNoteLength(bar, start, len);
                const ro = $("dragReadout");
                if (ro)
                    ro.textContent = `${noteName(n)}: ${durationReadout(actual)}`;
                if (actual !== cov.length || moved) {
                    moved = true;
                    suppressClick = true;
                    render();
                    const ro2 = $("dragReadout");
                    if (ro2)
                        ro2.textContent = `${noteName(n)}: ${durationReadout(actual)}`;
                }
            };
            const onUp = () => {
                window.removeEventListener("pointermove", onMove);
                window.removeEventListener("pointerup", onUp);
                window.removeEventListener("pointercancel", onUp);
                if (moved) {
                    preview(n);
                    setTimeout(() => { suppressClick = false; }, 50);
                }
            };
            window.addEventListener("pointermove", onMove);
            window.addEventListener("pointerup", onUp);
            window.addEventListener("pointercancel", onUp);
        });
    }
    document.addEventListener("DOMContentLoaded", () => {
        const rootOpts = NOTE_NAMES.map((n, i) => `<option value="${i}">${n}</option>`).join("");
        $("keyRoot").innerHTML = rootOpts;
        $("genre").innerHTML = GENRES.map(g => `<option value="${g.id}">${g.label}</option>`).join("");
        initNoteDrag();
        initScoreEdit();
        const setView = (v) => {
            viewMode = v;
            try {
                localStorage.setItem("composer-view", v);
            }
            catch { }
            render();
        };
        $("viewGrid").onclick = () => setView("grid");
        $("viewScore").onclick = () => setView("score");
        $("viewBoth").onclick = () => setView("both");
        const setFit = (f) => {
            fitMode = f;
            try {
                localStorage.setItem("composer-fit", f);
            }
            catch { }
            render();
        };
        $("fitBar").onclick = () => setFit("bar");
        $("fitSong").onclick = () => setFit("song");
        $("noteLength").onchange = (e) => {
            const ro = $("dragReadout");
            if (ro)
                ro.textContent = "New notes: " + durationReadout(+e.target.value || 1);
        };
        $("title").oninput = (e) => { song.title = e.target.value; save(); };
        $("keyRoot").onchange = (e) => { song.keyRoot = +e.target.value; armedChord = null; render(); };
        $("keyMinor").onchange = (e) => { song.keyMinor = e.target.checked; armedChord = null; render(); };
        $("tempo").oninput = (e) => { song.tempo = Math.max(40, Math.min(240, +e.target.value || 92)); save(); };
        $("chordSearchText").oninput = (e) => { searchQuery = e.target.value; render(); };
        $("genre").onchange = (e) => { song.genre = e.target.value; render(); };
        $("genreDemo").onclick = () => {
            song = genreDemo(song.genre || "any", song.keyRoot);
            selBar = 0;
            render();
        };
        $("addBar").onclick = () => { song.bars.splice(selBar + 1, 0, emptyBar({ ...song.bars[selBar].chord }, barBeats(song.bars[selBar]))); selBar++; render(); };
        $("delBar").onclick = () => {
            const wasLast = song.bars.length === 1;
            selBar = deleteBar(song, selBar);
            render();
            const ro = $("dragReadout");
            if (ro)
                                ro.textContent = trStr(wasLast ? "Last bar deleted — fresh empty bar" : "Bar deleted");
        };
        const cs = $("clearSong");
        if (cs)
            cs.onclick = () => {
                if (!window.confirm("Clear the entire song? All bars and melody will be removed. This cannot be undone."))
                    return;
                stop();
                clearSong(song);
                selBar = 0;
                armedChord = null;
                render();
                const ro = $("dragReadout");
                if (ro)
                                        ro.textContent = trStr("Song cleared");
            };
        const pb = $("prevBar");
        if (pb)
            pb.onclick = () => { selBar = Math.max(0, selBar - 1); render(); };
        const nb = $("nextBar");
        if (nb)
            nb.onclick = () => { selBar = Math.min(song.bars.length - 1, selBar + 1); render(); };
        $("clearBar").onclick = () => {
            const b = song.bars[selBar];
            b.melody = Array(barSteps(b)).fill(null);
            b.lengths = Array(barSteps(b)).fill(1);
            render();
        };
        $("play").onclick = () => {
            if (loopBarOn)
                playRange(selBar, 1, true);
            else
                playRange(0, song.bars.length);
        };
        $("playFrom").onclick = playFromBar;
        $("loopBar").onclick = () => {
            loopBarOn = !loopBarOn;
            render();
            if (loopBarOn)
                playRange(selBar, 1, true);
            else
                stop();
        };
        $("stop").onclick = stop;
        $("expMidi").onclick = () => saveExport("MIDI", "mid", "audio/midi", () => songToMidi(song));
        $("expPdf").onclick = () => saveExport("PDF score", "pdf", "application/pdf", () => songToPdf(song));
        $("expJson").onclick = () => saveExport("project", "composer.json", "application/json", () => new TextEncoder().encode(JSON.stringify(song, null, 2)));
        $("expWav").onclick = () => saveExport("WAV", "wav", "audio/wav", async () => {
            const sr = 44100, stepDur = 60 / song.tempo / 2;
            const dur = totalSteps(song.bars) * stepDur + 1;
            const off = new (window.OfflineAudioContext)(1, Math.ceil(sr * dur), sr);
            schedule(off, off.destination, 0.05);
            const buf = await off.startRendering();
            return encodeWav(buf.getChannelData(0), sr);
        });
        const fileIn = $("fileIn");
        let joinMode = false;
        $("impMidi").onclick = () => { joinMode = false; fileIn.click(); };
        $("joinMidi").onclick = () => { joinMode = true; fileIn.click(); };
        fileIn.onchange = async (e) => {
            const f = e.target.files[0];
            if (!f)
                return;
            const data = new Uint8Array(await f.arrayBuffer());
            try {
                if (f.name.endsWith(".json")) {
                    song = JSON.parse(new TextDecoder().decode(data));
                    song.bars.forEach((b) => b.chord.quality = normalizeQuality(b.chord.quality));
                }
                else {
                    const bars = midiToBars(data);
                    if (joinMode)
                        song.bars.push(...bars);
                    else
                        song.bars = bars;
                }
                selBar = 0;
                render();
            }
            catch (err) {
                alert("Could not read that file: " + err.message);
            }
            e.target.value = "";
        };
        $("record").onclick = async () => {
            if (recorder && recorder.state === "recording") {
                recorder.stop();
                return;
            }
            try {
                setAudioSession("play-and-record"); // playback session breaks capture on iOS
                const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                recChunks = [];
                recorder = new (window.MediaRecorder)(stream);
                recorder.ondataavailable = (e) => recChunks.push(e.data);
                recorder.onstop = () => {
                    setAudioSession("playback");
                    stream.getTracks().forEach((t) => t.stop());
                    const blob = new Blob(recChunks, { type: recorder.mimeType });
                    $("recAudio").src = URL.createObjectURL(blob);
                    $("recDl").onclick = () => saveExport("recording", "webm", blob.type || "audio/webm", () => blob, "-recording");
                            $("record").textContent = trStr("● Record audio");
                };
                recorder.start();
                                $("record").textContent = trStr("■ Stop recording");
            }
            catch {
                setAudioSession("playback");
                alert("Microphone not available / permission refused.");
            }
        };
        const doShare = async () => {
            const url = window.location.href.split("#")[0] + "#s=" + encodeSongShare(song);
            try {
                window.history.replaceState(null, "", url);
            }
            catch { }
            try {
                await navigator.clipboard.writeText(url);
                const el = $("autosave");
                if (el)
                                        el.textContent = trStr("Share link copied ✓");
            }
            catch {
                window.prompt("Copy your share link:", url);
            }
        };
        $("shareLink").onclick = doShare;
        const share2 = $("shareLink2");
        if (share2)
            share2.onclick = doShare;
        $("sectionName").onchange = (e) => {
            const v = e.target.value;
            if (v)
                song.bars[selBar].section = v;
            else
                delete song.bars[selBar].section;
            render();
        };
        $("dupSection").onclick = () => { selBar = duplicateSection(song, selBar); render(); };
        const ca = $("collapseAll");
        if (ca)
            ca.onclick = () => { document.querySelectorAll("details.panel, details.help").forEach((d) => d.open = false); window.scrollTo({ top: 0, behavior: "smooth" }); };
        // conventional top menus: one open at a time, close on item/outside tap
        const topMenus = Array.from(document.querySelectorAll("details.topmenu"));
        const closeMenus = () => topMenus.forEach((d) => d.open = false);
        topMenus.forEach((d) => d.addEventListener("toggle", () => {
            if (d.open)
                topMenus.forEach((o) => { if (o !== d)
                    o.open = false; });
        }));
        document.addEventListener("click", (e) => {
            if (!e.target.closest || !e.target.closest("details.topmenu"))
                closeMenus();
        });
        document.querySelectorAll("[data-proxy]").forEach((b) => {
            b.onclick = () => { closeMenus(); const target = $(b.dataset.proxy); if (target)
                target.click(); };
        });
        document.querySelectorAll("[data-help]").forEach((b) => {
            b.onclick = () => {
                closeMenus();
                const h = $(b.dataset.help);
                if (!h)
                    return;
                let n = h;
                while (n) {
                    if (n.tagName === "DETAILS")
                        n.open = true;
                    n = n.parentElement;
                }
                h.scrollIntoView({ behavior: "smooth", block: "start" });
            };
        });
        document.querySelectorAll("details.topmenu .menu button").forEach((b) => {
            if (!b.dataset.proxy && !b.dataset.help)
                b.addEventListener("click", () => setTimeout(closeMenus, 0));
        });
        const sound = $("soundState");
        if (sound)
            sound.onclick = async () => {
                const ac = await ensureAudio();
                voice(ac, masterIn, 72, ac.currentTime + 0.02, 0.35, "piano", 0.2);
            };
        document.addEventListener("visibilitychange", () => { if (!document.hidden)
            updateSoundState(); });
        updateSoundState();
        if ("serviceWorker" in navigator)
            navigator.serviceWorker.register("./composer-sw.js?v=202612313", { updateViaCache: "none" }).catch(() => { });
        render();
    });
}
