// Node tests for composer pure logic. Run: node test.mjs (after tsc build)
import assert from "node:assert";
import { chordName, chordPitchClasses, chordFormula, melodyPalette, suggestNext,
         demoSong, genreDemo, GENRES, CHORD_CATALOGUE, normalizeQuality,
         voiceLeadingScore, tutorSteps, songToMidi, midiToBars, encodeWav, songToPdf,
         stepAtTime, STEPS, emptyBar, placeNote, setNoteLength,
         noteLengthAt, coveringNote, noteValueName, decomposeDuration, slugifyTitle, filenameForTitle, titleFromFilename } from "./composer.js";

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

// Playhead: 120bpm -> step = 0.25s, 4 bars = 32 steps = 8s total.
// Boundary values limit-1 / limit / limit+1 at start, step, bar, end.
ok(stepAtTime(-0.001, 120, 4) === null, "playhead null just before start");
ok(JSON.stringify(stepAtTime(0, 120, 4)) === '{"bar":0,"step":0}', "playhead bar0 step0 at t=0");
ok(stepAtTime(0.249, 120, 4).step === 0, "playhead still step0 just before 0.25s");
ok(stepAtTime(0.25, 120, 4).step === 1, "playhead step1 at exactly one step");
ok(stepAtTime(0.251, 120, 4).step === 1, "playhead step1 just after boundary");
ok(JSON.stringify(stepAtTime(1.999, 120, 4)) === '{"bar":0,"step":7}', "playhead last quaver of bar 0");
ok(JSON.stringify(stepAtTime(2, 120, 4)) === '{"bar":1,"step":0}', "playhead bar1 step0 at bar boundary");
ok(JSON.stringify(stepAtTime(7.999, 120, 4)) === '{"bar":3,"step":7}', "playhead final quaver");
ok(stepAtTime(8, 120, 4) === null, "playhead clears exactly at end");
ok(stepAtTime(8.001, 120, 4) === null, "playhead null after end");
ok(stepAtTime(0, 120, 0) === null && stepAtTime(NaN, 120, 4) === null, "playhead null for no bars / NaN");
ok(STEPS === 8, "8 quaver steps per bar");

// Note lengths: place / clip at next note & bar end / cover / resize
{
  const b = emptyBar({root:0, quality:"maj"});
  ok(placeNote(b, 0, 72, 4) === 4 && noteLengthAt(b,0) === 4, "minim placed, length 4");
  ok(coveringNote(b,3).note === 72 && coveringNote(b,3).start === 0, "step 3 covered by tied note");
  ok(coveringNote(b,4) === null, "step 4 not covered (limit)");
  ok(placeNote(b, 6, 76, 8) === 2, "length clipped at bar end");
  ok(setNoteLength(b, 0, 8) === 6, "resize clipped at next note start");
  ok(setNoteLength(b, 0, 1) === 1 && coveringNote(b,1) === null, "shorten back to quaver");
  ok(setNoteLength(b, 0, 0) === 1, "length floor is 1");
  ok(setNoteLength(b, 2, 4) === 0, "no note at step: resize is no-op");
  const legacy = { chord:{root:0,quality:"maj"}, melody:[72,null,null,null,null,null,null,null] };
  ok(noteLengthAt(legacy,0) === 1, "legacy bar without lengths defaults to quaver");
  // MIDI duration round-trip: minim survives save/load
  const song2 = demoSong(); song2.bars = [emptyBar({root:0,quality:"maj"})];
  placeNote(song2.bars[0], 0, 72, 4); placeNote(song2.bars[0], 4, 76, 2);
  const back = midiToBars(songToMidi(song2));
  ok(back[0].melody[0] === 72 && noteLengthAt(back[0],0) === 4, "MIDI round-trip minim length");
  ok(back[0].melody[4] === 76 && noteLengthAt(back[0],4) === 2, "MIDI round-trip crotchet length");
  ok(new TextDecoder().decode(songToPdf(song2)).includes("x4"), "PDF labels note length x4");
  ok(/drag the right-hand end/.test(tutorSteps(demoSong(),0)[2].text), "tutor explains drag-end resize");
}

// Conventional note values / decomposition (score view + rests)
ok(noteValueName(1)==="quaver" && noteValueName(2)==="crotchet" &&
   noteValueName(4)==="minim" && noteValueName(8)==="semibreve" &&
   noteValueName(16)==="breve", "note value names quaver..breve");
ok(JSON.stringify(decomposeDuration(3))==='[{"steps":3,"dotted":true}]', "3 = dotted crotchet");
ok(JSON.stringify(decomposeDuration(5).map(d=>d.steps))==="[4,1]", "5 = minim tied to quaver");
ok(JSON.stringify(decomposeDuration(7).map(d=>d.steps))==="[6,1]", "7 = dotted minim tied to quaver");
ok(JSON.stringify(decomposeDuration(8).map(d=>d.steps))==="[8]", "8 = semibreve");
for (let l=1;l<=16;l++)
  ok(decomposeDuration(l).reduce((a,d)=>a+d.steps,0)===l, `decompose ${l} sums to ${l}`);

// Save naming: slug / filename / title remembered from filename
ok(slugifyTitle("Raised-fifth bridge (demo)") === "raised-fifth-bridge-demo", "slug from title");
ok(slugifyTitle("") === "song" && slugifyTitle("!!!") === "song", "empty title falls back to song");
ok(slugifyTitle("Café del Mar!") === "cafe-del-mar", "slug strips accents/punctuation");
ok(filenameForTitle("My Tune", "mid") === "my-tune.mid", "MIDI filename from title");
ok(filenameForTitle("My Tune", "composer.json") === "my-tune.composer.json", "project filename");
ok(titleFromFilename("my-tune.mid") === "my tune", "title from filename");
ok(titleFromFilename("/tmp/My_Tune.wav") === "My Tune", "title from path filename");

console.log(`\n${n} checks passed`);
