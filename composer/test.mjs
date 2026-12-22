// Node tests for composer pure logic. Run: node test.mjs (after tsc build)
import assert from "node:assert";
import { chordName, chordPitchClasses, chordFormula, melodyPalette, suggestNext,
         demoSong, genreDemo, GENRES, CHORD_CATALOGUE, normalizeQuality,
         voiceLeadingScore, tutorSteps, songToMidi, midiToBars, encodeWav, songToPdf } from "./composer.js";

let n = 0; const ok = (cond, msg) => { assert(cond, msg); n++; console.log("ok -", msg); };

// aug13 correction: not standard; standard is C13#5, legacy id migrates
ok(normalizeQuality("aug13") === "13#5", "legacy aug13 migrates to 13#5");
ok(chordName({root:0,quality:"13#5"}) === "C13#5", "C13#5 standard name");
ok(chordName({root:0,quality:"aug13"}) === "C13#5", "old aug13 displays as C13#5");
ok(JSON.stringify(chordPitchClasses({root:0,quality:"13#5"})) === "[0,2,4,8,9,10]",
   "C13#5 = C D E G# A Bb (1 3 #5 b7 9 13)");
ok(/1 3 #5 b7 9 13/.test(chordFormula({root:0,quality:"13#5"})), "C13#5 formula shown");
ok(JSON.stringify(chordPitchClasses({root:0,quality:"aug"})) === "[0,4,8]", "C aug = C E G#");
ok(JSON.stringify(chordPitchClasses({root:0,quality:"dim"})) === "[0,3,6]", "C dim = C Eb Gb");
ok(chordName({root:2,quality:"dim7"}) === "Ddim7", "D dim7 name");
ok(chordName({root:0,quality:"maj",bass:4}) === "C/E", "slash chord C/E");
ok(chordPitchClasses({root:0,quality:"maj",bass:2}).includes(2), "slash bass in pitch classes");

// Catalogue comprehensiveness
ok(CHORD_CATALOGUE.length >= 60, `catalogue has ${CHORD_CATALOGUE.length} chord types`);
for (const id of ["maj","min","dim","aug","sus2","sus4","5","6","m6","add9","6/9","add11","add13",
  "maj7","7","min7","mMaj7","m7b5","dim7","aug7","augMaj7","7sus4","maj9","maj13","maj7#11",
  "9","11","13","9sus4","m9","m11","m13","7b9","7#9","7b13","13#5","7alt","quartal"])
  ok(CHORD_CATALOGUE.some(c => c.id === id), `catalogue includes ${id}`);
ok(new Set(CHORD_CATALOGUE.map(c=>c.id)).size === CHORD_CATALOGUE.length, "catalogue ids unique");
ok(CHORD_CATALOGUE.every(c => c.formula && c.family && c.intervals.length >= 2),
   "every chord type has family, formula, intervals");
ok(melodyPalette({root:0,quality:"maj"}).every(m => [0,4,7].includes(m%12)),
   "melody palette only chord notes");

// Voice leading: C13#5 -> E keeps E,G# common, Bb->B semitone
const vl = voiceLeadingScore({root:0,quality:"13#5"}, {root:4,quality:"maj"});
ok(vl.common === 2 && vl.semitone >= 1, `C13#5->E voice leading common=${vl.common} semitone=${vl.semitone}`);

// Suggestions: corrected bridge + expanded moves
const sug = suggestNext({root:0,quality:"maj"}, 0, false);
ok(sug.some(s => chordName(s.chord) === "C13#5" && /waiting to fall/.test(s.reason)),
   "Cmaj -> C13#5 suggestion with waiting-to-fall reason");
ok(!sug.some(s => /aug13/.test(chordName(s.chord))), "no aug13 symbol suggested");
ok(sug.some(s => chordName(s.chord) === "E"), "Cmaj -> E chromatic mediant");
ok(sug.some(s => /Neapolitan/.test(s.reason)), "Neapolitan suggested from I");
ok(sug.some(s => /Borrowed iv/.test(s.reason)), "borrowed iv suggested from I");
ok(sug.every(s => /voice leading/.test(s.reason)), "suggestions carry voice-leading score");
const sug2 = suggestNext({root:0,quality:"13#5"}, 0, false);
ok(chordName(sug2[0].chord) === "E", "C13#5 resolves to E major first");
ok(suggestNext({root:7,quality:"7"}, 0, false).some(s => chordName(s.chord) === "C"),
   "G7 resolves home to C");
ok(suggestNext({root:7,quality:"7"}, 0, false).some(s => /Deceptive/.test(s.reason)),
   "deceptive cadence suggested from V");
ok(suggestNext({root:11,quality:"m7b5"}, 0, true).some(s => /ii-V/.test(s.reason)),
   "m7b5 -> ii-V in minor");

// Genres
ok(GENRES.length === 8, "8 genre choices incl any");
const blues = genreDemo("blues", 4);
ok(blues.bars.length === 12, "blues demo is 12 bars");
ok(chordName(blues.bars[0].chord) === "E7" && chordName(blues.bars[1].chord) === "A7",
   "blues 12-bar I7-IV7 quick change in E");
ok(blues.bars.some(b => b.chord.quality === "7#9"), "blues demo has #9 chord");
ok(suggestNext({root:4,quality:"maj"}, 4, false, "blues")
     .some(s => /Blues/.test(s.reason) && s.chord.quality === "7"), "blues suggestions lead with dom7");
ok(suggestNext({root:0,quality:"maj"}, 0, false, "jazz")
     .some(s => /Altered V|ii9|Tritone/.test(s.reason)), "jazz suggestions ii/altered/tritone");
ok(genreDemo("jazz",0).bars.some(b => b.chord.quality === "7alt"), "jazz demo altered V");
ok(genreDemo("modal",9).keyMinor === true, "modal demo minor key");
ok(genreDemo("gospel",0).bars.length === 8, "gospel demo 8 bars");
for (const g of GENRES) {
  const d = genreDemo(g.id, 0);
  ok(d.bars.length >= 4 && d.bars.every(b => CHORD_CATALOGUE.some(c=>c.id===b.chord.quality)),
     `${g.id} demo uses catalogue chords`);
}

// MIDI round trip
const song = demoSong();
ok(chordName(song.bars[1].chord) === "C13#5", "demo bar 2 is C13#5");
const mid = songToMidi(song);
ok(String.fromCharCode(...mid.slice(0,4)) === "MThd", "MIDI header");
ok(mid.length > 200, `MIDI size ${mid.length} bytes`);
const bars = midiToBars(mid);
ok(bars.length === song.bars.length, `MIDI round-trip bars ${bars.length}`);
ok(bars[0].melody.includes(72) && bars[0].melody.includes(79), "MIDI round-trip melody notes");
ok(bars[2].chord.root === 4, "MIDI round-trip bar 3 root E");

// WAV / PDF
const wav = encodeWav(new Float32Array([0, 0.5, -0.5, 1, -1]), 44100);
ok(String.fromCharCode(...wav.slice(0,4)) === "RIFF", "WAV header");
const pdf = songToPdf(song);
ok(String.fromCharCode(...pdf.slice(0,5)) === "%PDF-", "PDF header");
ok(new TextDecoder().decode(pdf).includes("C13#5"), "PDF contains C13#5");
ok(!new TextDecoder().decode(pdf).includes("Caug13"), "PDF has no Caug13");

// Tutor
const steps = tutorSteps(genreDemo("blues", 4), 0);
ok(steps.length === 6, "tutor has 6 steps");
ok(/Blues/.test(steps[0].text) && /E major/.test(steps[0].text), "tutor step 1 contextual genre+key");
ok(/E7/.test(steps[1].text), "tutor step 2 names current chord");
ok(steps.every(st => st.title && st.text && st.target), "tutor steps have title/text/highlight target");
ok(tutorSteps(demoSong(), 1)[3].text.includes("E"), "tutor transition step uses suggestion");

console.log(`\n${n} checks passed`);
