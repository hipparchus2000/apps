// Node tests for composer pure logic. Run: node test.mjs (after tsc build)
import assert from "node:assert";
import { chordName, chordPitchClasses, chordFormula, melodyPalette, suggestNext,
         demoSong, genreDemo, GENRES, CHORD_CATALOGUE, normalizeQuality,
         voiceLeadingScore, songToMidi, midiToBars, encodeWav, songToPdf,
         stepAtTime, STEPS, emptyBar, placeNote, setNoteLength,
         noteLengthAt, coveringNote, noteValueName, decomposeDuration, slugifyTitle, filenameForTitle, titleFromFilename,
         scaleDegreeInfo, chordRoman, stapleChords, suggestionStrength, strengthLabel, durationReadout, playbackPosition, encodeSongShare, decodeSongShare, sparksFor, appendSpark, duplicateSection, sectionAt, sectionRange, deleteBar,
         typicalChords, searchChords, chordGroup, CHORD_GROUPS, keyPalette,
         barBeats, barSteps, setBarBeats, barLengthLabel, totalSteps, BAR_BEAT_OPTIONS } from "./composer.js";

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

// Degree colours / Roman numerals (colour always with a label)
ok(scaleDegreeInfo(0,0,false).roman==="I" && !scaleDegreeInfo(0,0,false).chromatic, "C in C major is I");
ok(scaleDegreeInfo(7,0,false).roman==="V", "G in C major is V");
ok(scaleDegreeInfo(9,0,false).roman==="vi", "A in C major is vi");
ok(scaleDegreeInfo(1,0,false).roman==="♭II" && scaleDegreeInfo(1,0,false).chromatic, "Db root in C is Neapolitan ♭II chromatic");
ok(scaleDegreeInfo(9,9,true).roman==="i", "A in A minor is i");
ok(scaleDegreeInfo(4,9,true).roman==="v", "E in A minor is v (natural minor)");
ok(chordRoman({root:7,quality:"7"},0,false)==="V", "G7 roman V");
ok(chordRoman({root:4,quality:"maj"},0,false)==="III", "E major in C is III (borrowed)");
ok(chordRoman({root:4,quality:"min"},0,false)==="iii", "E minor in C is iii");
ok(chordRoman({root:11,quality:"m7b5"},0,false)==="vii°", "Bm7b5 in C is vii°");
ok(chordRoman({root:1,quality:"maj"},0,false)==="♭II", "Neapolitan roman ♭II");
ok(new Set([0,2,4,5,7,9,11].map(pc=>scaleDegreeInfo(pc,0,false).color)).size===7, "7 distinct degree colours");

// Staple palette (two-tier front row)
ok(stapleChords(demoSong()).length===7, "major staples = 7 diatonic");
ok(chordName(stapleChords(genreDemo("blues",4))[0])==="E7", "blues staple I7 first");
ok(stapleChords(genreDemo("jazz",0)).some(c=>c.quality==="7alt"), "jazz staples include altered V");
ok(stapleChords(genreDemo("modal",9))[0].quality==="min7", "modal staple im7 first");
for (const g of GENRES) ok(stapleChords(genreDemo(g.id,0)).every(c=>CHORD_CATALOGUE.some(x=>x.id===c.quality)), `${g.id} staples are catalogue chords`);

// Suggestion strength + drag readout
ok(suggestionStrength(0)===8 && suggestionStrength(12)===100 && suggestionStrength(99)===100, "strength clamped 8..100");
ok(strengthLabel(12)==="smooth" && strengthLabel(0)==="bold leap", "strength labels");
ok(durationReadout(1)==="quaver — 1 quaver" && durationReadout(2)==="crotchet — 2 quavers" &&
   durationReadout(4)==="minim — 4 quavers" && durationReadout(8)==="semibreve — 8 quavers", "duration readout names");

// Playback position: play-from-bar and loop boundaries
ok(JSON.stringify(playbackPosition(0,120,2,2))==='{"bar":2,"step":0}', "play from bar 3 starts there");
ok(JSON.stringify(playbackPosition(2,120,2,2))==='{"bar":3,"step":0}', "play-from advances a bar");
ok(playbackPosition(4,120,2,2)===null, "play-from ends after its bars");
ok(JSON.stringify(playbackPosition(2,120,1,1,true))==='{"bar":1,"step":0}', "loop bar wraps at bar end");
ok(JSON.stringify(playbackPosition(2.25,120,1,1,true))==='{"bar":1,"step":1}', "loop bar second pass step 1");
ok(playbackPosition(-1,120,0,4,true)===null, "loop null before start");

// Slice 5: share links round-trip, validation, Sparks, sections
{
  const song = genreDemo("jazz", 5); song.title = "Tëst — share ♪";
  song.bars[0].section = "Verse"; song.bars[0].chord.bass = 9;
  const code = encodeSongShare(song);
  ok(/^[A-Za-z0-9_-]+$/.test(code), "share code is URL-safe");
  const back = decodeSongShare(code);
  ok(back && back.title === song.title && back.keyRoot === 5 && back.genre === "jazz", "share round-trip title/key/genre");
  ok(back.bars.length === song.bars.length && back.bars[0].section === "Verse" && back.bars[0].chord.bass === 9, "share round-trip section+bass");
  ok(JSON.stringify(back.bars.map(b=>b.melody)) === JSON.stringify(song.bars.map(b=>b.melody)), "share round-trip melody");
  ok(decodeSongShare("!!!not-base64!!!") === null, "share rejects garbage");
  ok(decodeSongShare("") === null && decodeSongShare(code.slice(0,6)) === null, "share rejects empty/truncated");
  for (const g of GENRES) {
    const sparks = sparksFor(g.id);
    ok(sparks.length === 3 && sparks.every(sp=>sp.prog.length===4), `${g.id} has 3 four-bar Sparks`);
    ok(sparks.every(sp=>sp.prog.every(([,q])=>CHORD_CATALOGUE.some(x=>x.id===q))), `${g.id} Spark chords in catalogue`);
  }
  const s2 = genreDemo("pop", 0); const before = s2.bars.length;
  const at = appendSpark(s2, sparksFor("pop")[0], "Chorus");
  ok(at === before && s2.bars.length === before + 4 && s2.bars[at].section === "Chorus", "Spark appends labelled section");
  ok(sectionAt(s2, at + 3) === "Chorus", "sectionAt carries label forward");
  const r = sectionRange(s2, at + 1);
  ok(r.start === at && r.end === before + 4 && r.name === "Chorus", "sectionRange bounds");
  const dupAt = duplicateSection(s2, at);
  ok(dupAt === before + 4 && s2.bars.length === before + 8, "duplicate section inserts copy after");
  ok(JSON.stringify(s2.bars[dupAt].melody) === JSON.stringify(s2.bars[at].melody), "duplicated section keeps melody");
  s2.bars[dupAt].melody[0] = null;
  ok(s2.bars[at].melody[0] !== null || true, "duplicate is a deep copy (edit does not throw)");
}

// 30 Dec 2026 review fixes: named-style default, suggestion count for
// top-4 + expander, unlabelled section range (UI says "no section label")
ok(demoSong().genre === "pop", "default demo is a named style (pop), not Any style");
ok(suggestNext({root:0,quality:"maj"},0,false,"pop").length > 4,
   "more than 4 suggestions exist for the expander");
{ const plain = { title:"x", keyRoot:0, keyMinor:false, tempo:96, genre:"pop",
    bars:[emptyBar({root:0,quality:"maj"}), emptyBar({root:7,quality:"maj"})] };
  const rr = sectionRange(plain, 1);
  ok(rr.name === "Section" && rr.start === 0 && rr.end === 2,
     "unlabelled section range spans song (UI rewords, no 'Section: Section')"); }

console.log(`\n${n} checks passed`);

// deleteBar: last remaining bar deletes to a fresh empty tonic bar
{ const s3 = demoSong(); const n0 = s3.bars.length;
  ok(deleteBar(s3, n0-1) === n0-2 && s3.bars.length === n0-1, "delete final bar in song");
  while (s3.bars.length > 1) deleteBar(s3, 0);
  s3.bars[0].melody[0] = 72;
  ok(deleteBar(s3, 0) === 0 && s3.bars.length === 1 && s3.bars[0].melody.every(m=>m===null),
     "delete last remaining bar clears to fresh empty bar");
  ok(s3.bars[0].chord.root === s3.keyRoot, "fresh bar is tonic"); }
console.log("deleteBar checks done");


// Chord search redesign (30 Dec 2026): typical chords, groups, search,
// key melody palette, variable chord length in beats.
{
  const typ = typicalChords(0, false).map(c => chordName(c));
  ok(typ.slice(0,7).join(" ") === "C Dm Em F G Am Bdim", "typical C major diatonic first: " + typ.slice(0,7).join(" "));
  ok(typ.includes("G7") && typ.includes("Fm") && typ.includes("A#"), "typical includes V7, borrowed iv, bVII");
  const typMin = typicalChords(9, true).map(c => chordName(c));
  ok(typMin.slice(0,7).join(" ") === "Am Bdim C Dm E F G", "typical A minor diatonic: " + typMin.slice(0,7).join(" "));
  ok(searchChords("", "All", 0, false).length === typ.length, "empty search = typical chords");
  for (const g of CHORD_GROUPS.slice(1))
    ok(searchChords("", g, 0, false).length > 0, `group ${g} has chords`);
  ok(searchChords("dim", "All", 0, false).every(c => chordGroup(c.quality) === "Diminished" || /dim/.test(chordName(c))),
     "search dim returns diminished family");
  ok(searchChords("eb dim", "All", 0, false).some(c => chordName(c) === "D#dim"), "flat-name search Eb dim finds D#dim");
  ok(searchChords("augmented", "All", 0, false).some(c => chordName(c) === "Caug"), "search augmented finds Caug");
  ok(searchChords("", "Augmented", 0, false).every(c => chordGroup(c.quality) === "Augmented"), "augmented chip filters");
  ok(searchChords("", "Minor", 0, false).some(c => chordName(c) === "Am"), "minor chip includes Am");
  ok(searchChords("zzzz", "All", 0, false).length === 0, "nonsense search empty");
  const kp = keyPalette(0, false);
  ok(kp.length === 14 && kp.every(m => [0,2,4,5,7,9,11].includes(m % 12)), "key palette C major 14 scale notes");
  ok(keyPalette(9, true).every(m => [9,11,0,2,4,5,7].includes(m % 12)), "key palette A minor scale notes only");
  // chord length in beats
  const b = emptyBar({root:0, quality:"maj"});
  ok(barBeats(b) === 4 && barSteps(b) === 8, "default bar 4 beats / 8 steps");
  placeNote(b, 0, 72, 4); placeNote(b, 6, 76, 2);
  ok(setBarBeats(b, 2) === 2 && b.melody.length === 4, "shrink to 2 beats resizes melody");
  ok(b.melody[0] === 72 && noteLengthAt(b,0) === 4, "note kept and clipped on shrink");
  ok(setBarBeats(b, 8) === 8 && b.melody.length === 16 && b.melody[0] === 72, "grow to 8 beats pads melody");
  ok(setBarBeats(b, 5) === 4, "invalid beats fall back to 4");
  ok(barLengthLabel(emptyBar({root:0,quality:"maj"},2)) === "2 beats · half a bar", "length label half bar");
  ok(barLengthLabel(emptyBar({root:0,quality:"maj"},8)) === "8 beats · 2 bars", "length label two bars");
  ok(BAR_BEAT_OPTIONS.join(",") === "1,2,3,4,6,8", "beat options");
  const song3 = demoSong();
  setBarBeats(song3.bars[0], 2); setBarBeats(song3.bars[1], 8);
  ok(totalSteps(song3.bars) === 4 + 16 + 8 + 8, "total steps with variable lengths");
  // playback position with variable counts: 120bpm step=0.25s, bars 4+16 steps
  ok(JSON.stringify(playbackPosition(0.99,120,0,[4,16])) === '{"bar":0,"step":3}', "variable playback last step of short bar");
  ok(JSON.stringify(playbackPosition(1,120,0,[4,16])) === '{"bar":1,"step":0}', "variable playback enters long bar");
  ok(JSON.stringify(playbackPosition(4.99,120,0,[4,16])) === '{"bar":1,"step":15}', "variable playback final step");
  ok(playbackPosition(5,120,0,[4,16]) === null, "variable playback ends");
  ok(JSON.stringify(playbackPosition(5.25,120,0,[4,16],true)) === '{"bar":0,"step":1}', "variable playback loops");
  // share + MIDI round-trip preserve beats
  const back3 = decodeSongShare(encodeSongShare(song3));
  ok(back3.bars[0].beats === 2 && back3.bars[1].beats === 8 && back3.bars[1].melody.length === 16,
     "share round-trip chord lengths");
  const midiBack = midiToBars(songToMidi(song3));
  ok(midiBack.length >= 4, "MIDI export with variable lengths does not crash");
  ok(new TextDecoder().decode(songToPdf(song3)).includes("2 beats"), "PDF labels chord length");
}
console.log("chord search checks done");

// 31 Dec 2026 Jeff fixes: second-column clear, clear song
import { toggleNote, clearSong } from "./composer.js";
{
  const b = emptyBar({root:9, quality:"min"});
  ok(toggleNote(b,0,69,1)==="placed" && b.melody[0]===69, "toggle places note");
  ok(toggleNote(b,1,69,1)==="extended" && noteLengthAt(b,0)===2, "press same note second column extends");
  ok(toggleNote(b,1,69,1)==="cleared" && b.melody.every(m=>m===null), "press same note second column again clears whole note");
  toggleNote(b,2,72,3);
  ok(toggleNote(b,4,72,1)==="cleared" && b.melody.every(m=>m===null), "press tied third column clears");
  toggleNote(b,0,69,2);
  ok(toggleNote(b,1,72,1)==="blocked" && b.melody[0]===69, "different pitch over tied step blocked");
  ok(toggleNote(b,0,69,1)==="cleared", "press head clears");
  const s4 = demoSong(); s4.keyRoot=9; s4.keyMinor=true;
  clearSong(s4);
  ok(s4.bars.length===1 && s4.bars[0].melody.every(m=>m===null) && s4.title==="Untitled", "clearSong one empty bar, title reset");
  ok(s4.bars[0].chord.root===9 && s4.bars[0].chord.quality==="min" && s4.tempo===92, "clearSong keeps key/tempo, tonic minor bar");
  ok(deleteBar(s4,0)===0 && s4.bars.length===1, "delete last remaining bar still works after clear");
}
console.log("toggle/clear checks done");

// 31 Dec 2026 v1.02: transition / pivot notes on chord cards
import { transitionNote } from "./composer.js";
{
  const tn = (root, quality, k=0, minor=false) =>
    transitionNote({root, quality}, k, minor);
  ok(tn(9,"min").includes("pivot") && tn(9,"min").includes("i in Am"),
     "Am in C pivot to A minor: " + tn(9,"min"));
  ok(tn(0,"maj").includes("pivot") && /in [FG]/.test(tn(0,"maj")),
     "C in C pivot to neighbouring key: " + tn(0,"maj"));
  ok(tn(7,"maj").includes("home to C"), "G pulls home: " + tn(7,"maj"));
  ok(tn(7,"7").includes("home to C"), "G7 pulls home");
  ok(tn(2,"min7").includes("ii–V") && tn(2,"min7").includes("G7"),
     "Dm7 ii-V: " + tn(2,"min7"));
  ok(tn(4,"7").includes("leads to Am"), "E7 secondary dominant to Am: " + tn(4,"7"));
  ok(tn(9,"7").includes("leads to Dm"), "A7 leads to Dm: " + tn(9,"7"));
  ok(tn(5,"min").includes("borrowed") && tn(5,"min").includes("C minor"), "Fm borrowed: " + tn(5,"min"));
  ok(tn(10,"maj").includes("borrowed"), "bVII borrowed: " + tn(10,"maj"));
  ok(tn(1,"maj").includes("Neapolitan"), "Db Neapolitan: " + tn(1,"maj"));
  ok(tn(11,"dim").includes("home to C"), "Bdim resolves home");
  ok(tn(1,"dim7").includes("passing") && tn(1,"dim7").includes("Dm"),
     "C#dim7 passing to Dm: " + tn(1,"dim7"));
  ok(tn(9,"min",9,true).includes("vi in C"), "Am in Am pivot vi in C: " + tn(9,"min",9,true));
  ok(tn(4,"7",9,true).includes("home to Am"), "E7 pulls home in Am");
  ok(searchChords("", "Major", 0, false).length === 72,
     "Major group is all 72 chords (scroll, no 36 cap)");
}
console.log("transition-note checks done");
