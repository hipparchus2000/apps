# Composer — chord-first

Search chords in your key, drag them into bars, set how long each
chord lasts, and write a melody from the notes of the key (chord
tones marked ◆).

## The "augmented 13th" correction

Jeff remembered an "augmented 13th" between C major and E major.
Checked: **aug13 is not the standard symbol** (a few systems accept
it as an alias). The standard spelling is a dominant 13th with a
raised fifth: **C13#5**, formula `1 3 #5 b7 9 13` = C E G# Bb D A.
C7(b13) is the same G#/Ab pitch heard as a flat 13th instead of a
raised 5th; an augmented triad alone is `1 3 #5` (C E G#).
The move still works, and better than remembered: C → C13#5 → E
keeps E and G# as common tones into E major (G# becomes its 3rd)
while Bb slides up a semitone to B — waiting to fall into the next
chord. Old saved songs with `aug13` migrate to `13#5` on load.

Open `index.html` (PWA: installable, works offline after first load).

## Chord-search redesign (30 Dec 2026, Jeff)

One workspace replaces the separate staple strips, "More chords"
picker, suggestion panel and Sparks:

- **Chord search above the bar view**: key (root + minor) and a
  search box; filter chips All / Major / Minor / Dominant /
  Diminished / Augmented / Suspended / Extensions; text search over
  every root x quality, sharps or flats ("dim", "Eb", "augmented",
  "#11"). With no search, the **typical chords in the key** show
  first (diatonic triads/sevenths, then borrowed iv, bVII,
  Neapolitan, secondary dominants).
- **Press to hear, drag to place**: pressing a chord previews it and
  picks it up; drag it into a bar (ghost + drop highlight, edge
  auto-scroll), tap a bar to drop a picked-up chord, **+** puts it
  in the selected bar, and the dashed slot appends a new bar.
  Melody is kept when a chord changes — it is written in the key.
- **Chord length in beats**: 1, 2, 3, 4, 6 or 8 beats per bar
  (2 = half a bar, 8 = two bars). Bar width, melody grid columns,
  playback, MIDI, WAV, PDF and share links all follow the length.
- **Tutor removed** at Jeff's request (30 Dec 2026).
- **Melody from the key**: grid rows are the key scale over two
  octaves, chord-tone rows marked ◆, instead of chord notes only.

## Design (slice 3, 22 Dec 2026)

Dark-studio redesign: midnight plum background with magenta/violet
glows, glassy panels, amber Play button and melody notes (the things
you act on), violet-magenta suggestion buttons, gradient title,
sticky blurred transport bar, larger chord cards with a glowing
selected bar, beat-shaded melody grid, amber tutor highlight.
High-contrast text, visible focus rings, reduced-motion support,
mobile layout with 42px melody touch targets. No libraries; CSS only.

## Slice 4 (22 Dec 2026) — research recommendations

From a review of Hookpad, FL Studio, Ableton, Flat, Noteflight,
MuseScore, Dorico, GarageBand, BandLab, Soundtrap and Chrome Song
Maker, implemented the top ideas that fit a chord-first tool:

- **Chord lane + overview strip**: bars in one aligned lane sharing
  selection and playhead with grid/score; slim whole-song overview
  above it, click a block to jump; **Fit bar / Fit song** zoom with
  visible scrollbars (fixes "only first 4 quavers" properly)
- **Colour by scale degree, always with a label**: each degree has a
  colour used on chord cards, overview, staple strips, melody rows
  and notes, with Roman numerals (I, ii, V, ♭II Neapolitan, III for
  borrowed E major in C) and a legend; chromatic = magenta tension
- **Grid | Score | Both**: both views stacked, same notes, shared
  playhead (`?view=both&fit=bar` in the URL also works)
- **Loop bar** and **Play from bar** (double-click a bar too);
  playhead follows in lane, overview, grid and score
- **Two-tier chord palette**: big staple strips for the style/key
  up front (tap sets the bar and previews the chord), all 64 types
  behind "More chords" with search and slash bass
- **Suggestion strength bars**: voice-leading smoothness as a bar +
  smooth/easy/bold-leap label with the plain-words reason (a low
  bar is a bigger leap, not a worse chord)
- **Drag readout**: stretching a note reads "crotchet — 2 quavers",
  "minim — 4 quavers" live, in grid and score
- **Title + autosave status** in the header ("Autosaved 01:27:15")
  and an **Export menu** grouped Listen / Play elsewhere / Print;
  every export still asks for a name

## Slice 5 (22 Dec 2026) — Sparks, sections, share link, tutor tasks

- **✨ Genre Sparks**: three one-tap 4-bar progressions per style
  (blues turnaround, jazz ii-V-I / tritone slide, pop four-chord loop,
  Andalusian fall, gospel amen walk, and a borrowed-minor I-iv-I-V in
  Any style; "Jeff's fall" removed 30 Dec 2026 at Jeff's request). Tapping appends it as a new labelled section with a
  chord-note melody ready to edit
- **Sections**: label any bar Intro/Verse/Chorus/Bridge/12-bar/
  Turnaround/Outro (amber chip on the bar card), see the current
  section's bar range, and **Duplicate section** copies the whole
  section after itself — verse 2 in one tap
- **🔗 Share link**: the whole song encoded in the URL hash
  (`#s=…`, base64url, validated and clamped on load). Copy link,
  send it to anyone; opening it loads the song, no account, no file.
  Also in the Files panel
- **Tutor do-it-now tasks**: each lesson now ends with one concrete
  task ("click at least three melody notes") and ticks itself
  ✓ Done when you have actually done it

## Features (slice 2, 22 Dec 2026)

- **Style selector**: any, blues, jazz, pop/rock, folk/country,
  classical, minor/modal, gospel/soul. Style changes which chords
  are starred (★ staples, listed first), which transitions are
  suggested first, and the demo progression ("Load style demo":
  blues 12-bar with #9 and turnaround, jazz ii-V-I with altered V
  and tritone sub, pop I-V-vi-IV, folk I-IV-V, classical with
  Neapolitan, modal Andalusian i-bVII-bVI-V, gospel plagal/borrowed iv)
- **64 chord types** in 8 families (triads, sixths/added notes,
  sevenths, major/dominant/minor extensions, altered dominants),
  grouped picker with search/filter, formula and note names shown
  for the selected chord, slash chords via a bass-note picker (C/E)
- Transition suggestions expanded: secondary dominants, descending
  fifths / iii-vi-ii-V-I, modal interchange and borrowed iv, minor
  plagal, Neapolitan, augmented sixth, tritone substitution,
  diminished passing, chromatic mediants, deceptive cadence,
  Mixolydian loop, dominant/diminished resolution, suspension
  resolution — each with plain-words reason + voice-leading score
- Key (12 roots, major/minor), tempo, one chord per bar, 8 eighth-steps
  (quavers); all 8 steps fit on screen (CSS grid, `minmax(0,1fr)`
  columns, sideways-scroll wrapper as fallback on very narrow screens)
- Melody grid from chord notes, two octaves; click to toggle, previews.
  **Longer notes**: pick a note length (quaver / crotchet / dotted
  crotchet / minim / dotted minim / semibreve) before clicking, click
  the next step on the same row to tie a note longer, or **drag the
  right-hand end of a note** sideways (mouse or touch) to stretch or
  shorten it, snapping to quaver steps, clipped at the next note / bar
  end. Tied steps render as one merged note with a grip handle on its
  end. Lengths are respected by playback, WAV, MIDI save/load and the
  PDF score (duration bar + `xN` label)
- **Playhead**: during playback the sounding quaver column lights up
  in time with the audio clock, the grid follows the playing bar, and
  the highlight clears on stop/end
- **Grid / Score toggle**: conventional staff notation view (treble
  clef, chord names, bar numbers, note values quaver/crotchet/minim/
  semibreve with dots and ties for 3/5/7-step durations, rests for
  gaps, sharps marked; breve is in the value table for 16 steps,
  beyond one bar). Editable: click the staff to place/remove the
  nearest chord note, drag a note sideways to resize it; the playing
  note and step column light up in time with playback. View choice
  is remembered
- Instruments via WebAudio (no samples, no libraries): piano-ish,
  strings, pluck, organ for melody and chords, plus bass/slash note
- **MIDI** load / save / join-onto-end (Standard MIDI File, format 1;
  import quantises to eighth steps, lowest note per bar → major root)
- **WAV** export (offline render), **PDF** lead-sheet score
  (hand-written PDF, chord names + note heads + note names)
- Project save/load as JSON; autosave in the browser. **Every
  save/export asks for a name**: prompt for the title (default =
  current song title, remembered in the project/autosave and used
  for the file name, e.g. `my-tune.mid`), then a native Save-As
  picker where the browser supports it, else a download with that
  name; cancelling saves nothing
- **Tutor**: step-by-step lessons at the top, contextual to your
  style, current chord and first suggested transition; play/pause
  (auto-advances, optional speak-aloud), next/back, dismiss and
  reopen any time; highlights the panel each step is about
- Record audio in (microphone), play back, download the take

## Limits, honestly

- No MP3 export: that needs an encoder library, against the no-bloat
  rule. WAV converts anywhere.
- Recorded audio is not yet mixed into the WAV export.
- MIDI import is a heuristic (melody ≥ middle C, chord = lowest note
  as major); complex files will need tidying.
- PDF score is a lead sheet, not engraved notation (no stems/beams,
  rough pitch heights, note names printed under each note).
- Note names are sharps only (A# not Bb), so Neapolitan shows as
  C# major rather than Db.
- Playback timing uses the WebAudio clock scheduled ahead —
  sample-accurate playback, not hard real-time; no PTP (only needed
  for multi-device sync).

## Build

TypeScript source is `composer.ts`; the page loads compiled
`composer.js`. Rebuild after editing:

```
npm install --no-save typescript
./node_modules/.bin/tsc composer.ts --target es2020 --module es2020 --strict
node test.mjs
```

`composer.js` is committed so the page works from a plain checkout /
raw.githack with no build step. No runtime libraries.
