# LenaOffice OOXML heavy testing — Phase 4: fuzz / security

29 Dec 2026. Suite: `mobile-apps/scripts/check-ooxml-fuzz.mjs`
Parsers under test: `docxToHtml` (office/richtext-editor.html),
`parseXLSX` (office/sheet.html), `parsePPTX` (office/slides.html),
loaded headless in a Node `vm` with the same extraction pattern as
the existing `check-*.mjs` suites.

## How to run

```
node mobile-apps/scripts/check-ooxml-fuzz.mjs           # full, ~9s unloaded
node mobile-apps/scripts/check-ooxml-fuzz.mjs --quick   # 1,476 cases
FUZZ_SEED=42 node mobile-apps/scripts/check-ooxml-fuzz.mjs
FUZZ_DUMP=/tmp/dump node mobile-apps/scripts/check-ooxml-fuzz.mjs  # save failing inputs
```

## Case count basis

4,170 cases at the default seed (mulberry32, seed `0x1eaf2026`):
docx 1,377 / xlsx 1,402 / pptx 1,391, across 359 app/family groups.
Structure-aware generation from minimal valid base packages:
zip truncations, seeded byte flips, part truncations/corruption,
missing parts, duplicate parts, zip header lies (sizes, CRC,
offsets, flags, methods, names, disk fields, comments, extra
fields), zip64 markers, EOCD lies, prepended/appended junk, zip
bombs (declared-huge, lie-small/actual-large, nested zip,
many-entry, many-duplicate), XML attacks in main/rels parts
(XXE file/http/parameter, entity expansion, DOCTYPE
SYSTEM/PUBLIC/plain/lowercase, CDATA/comment/PI abuse, numeric
entities, null/invalid-UTF-8/UTF-16/encoding lies, huge/many
attributes, deep/mismatched nesting, script tags, `__proto__`
attrs), external/traversal relationship targets (17 target
shapes), macro/OLE/ActiveX/external-link parts, traversal and
`__proto__` part names, random XML token soup, random zip
packages, random bytes, cross-format feeding, plus named
regression cases for every bug below.

Each case runs in a worker thread with a hard per-case timeout
(4s generic, 10s heavy; worker terminated and respawned on
timeout, since a synchronous regex hang cannot be interrupted by
`Promise.race`). Assertions: completes in time; throws/rejects
with a bounded non-empty `Error` **or** returns the documented
shape with bounded output (specific security cases must error,
or succeed only with a note/skip/truncation record); zero network
touches (`fetch`/XHR/WebSocket/`sendBeacon` instrumented in the
vm); no unhandled rejections; no prototype pollution; no
`javascript:`/`data:`/`file:` hrefs or non-`data:` image sources
in generated HTML; output bounds (html ≤16M chars, sheets ≤64,
cell text ≤32,767, slides ≤500, elements/slide ≤1,000); error
messages ≤1,000 chars; office/apps/mobile copies byte-identical.

## Results

- Pre-fix (quick, 1,476 cases): **70 failures**, of which 4 were
  harness worker-startup timeouts (fixed in the harness with a
  ready handshake); 66 were real parser failures below.
- Post-fix: **ALL 4,170 PASS** at the default seed, and all pass
  at four further seeds (1, 42, 20261229, 987654321) —
  20,850 case executions total, ~8–9s per full run unloaded.
- Existing suites unchanged: check-office-ooxml 21 +
  check-word-docx2 45 + check-sheet-xlsx2 51 + check-slides-pptx
  74 = **191/191 PASS**; launcher/android checks also pass.
- Note on timings: the VM has ~1.5 shared CPUs and other agents
  were running LibreOffice/simulation work concurrently, so
  wall-clock figures below are order-of-magnitude; budgets in
  the suite are set to catch quadratic blow-ups, not to benchmark.

## Bugs found and fixed

All fixes applied identically to `office/`, `apps/` and
`mobile-apps/lena-office/www/content/` copies (verified
byte-identical after each patch). A second agent was editing the
same files concurrently for corpus/matrix work; patches were
applied as exact-string replacements on the current file content
and kept to the zip/XML import paths.

1. **Zip bombs that lie about uncompressed size inflated fully
   before the size check** (all three apps). A 64MB payload
   declared as 1,000 bytes expanded completely into memory
   (~9s, RSS +100MB) before being rejected. Fix: streaming
   capped inflate in all three zip readers — abort as soon as
   output passes the declared size. Declared-size caps already
   existed (docx 100MB/entry, 200MB total; xlsx 16MB/part, 64MB
   total, 32MB input; pptx 32MB/part, 128MB total) and are now
   enforced on actual output, not just headers.
2. **Quadratic regex scans on unclosed tags** (docx, xlsx).
   `<w:p><w:r><w:t>x` ×16,000 took 4.2s (×64,000 would be ~1min);
   unclosed `<w:tbl>` and `<c>` similar (16,000 → 3.4–5.6s).
   Fix: linear tag-balance guard (`docxUnclosedTag` /
   `xlsxUnclosedTag`) rejecting a part with >128 unclosed excess
   of any element before the regex scanners run. Valid OOXML is
   balanced; slack absorbs minor malformation. Numbering.xml
   (new corpus code) is skipped rather than rejected if
   pathological.
3. **Quadratic mismatched-close scan in slides `parseXML`**.
   `<a>`×50,000 + `</b>`×50,000 took 57s (stack scan per close).
   Fix: open-tag count map makes mismatched closes O(1); plus
   depth cap 512 and node cap 1,000,000, null-prototype attrs,
   hoisted attribute regex. (Also bounds ODP import, which
   shares `parseXML`.)
4. **Word rels regex catastrophic backtracking**. Corrupted
   quotes leaving the last attribute unterminated hung
   `docxToHtml` >4s on a 283-byte rels part; huge attribute
   values were also slow. Fix: linear quote-aware manual tag
   scanner, 10,000-rel cap, tags >8,192 chars skipped.
5. **Word parallel zip extraction leaked unhandled rejections**
   and made duplicate-part handling a race. `Promise.all` over
   per-entry jobs: a synchronous throw in a later job orphaned
   earlier inflate promises (crashes Node, console noise in
   browser). Fix: sequential extraction; also entry-count cap
   4,096 (20,001 entries / 195MB declared previously ran >90s),
   null-prototype `files`/`rels` maps.
6. **Duplicate zip parts silently accepted** (all three; last
   copy won, in Word's case nondeterministically) — a
   parser-differential risk. Fix: duplicate part names and
   part names >1,024 chars rejected in all three zip readers
   (also covers ODS/ODP/ODT native import, same readers).
7. **XXE/DOCTYPE handling inconsistent**. Entities were never
   expanded anywhere (regex/hand parsers, only the five named +
   numeric entities decoded), and nothing was fetched, but
   docx/pptx silently accepted DOCTYPE ENTITY/SYSTEM/PUBLIC
   payloads and xlsx accepted DOCTYPE SYSTEM/PUBLIC. Fix:
   docx rejects DOCTYPE ENTITY/SYSTEM/PUBLIC in document.xml
   and rels; pptx/ODP `parseXML` rejects them in any part;
   xlsx rejects any DOCTYPE (valid OOXML never carries one).
   Plain DOCTYPE in docx/pptx remains accepted and inert.
8. **Absurd-count scans materialised everything before caps**
   (xlsx): 500,000 shared strings took 12.5s before the 100,000
   cap fired; same pattern in styles, conditional formats,
   chart series/points, merges, sheet tags, relationship parts,
   and the cell loop (100,000 cells, 3.2s). Fix: `xlsxEls`
   gained a limit parameter used at every capped call site,
   shared-string cap checked before text mapping, sheet-tag and
   rel scans stop at cap, cell scan capped at 250,000 with
   truncation flagged. `xlsxAttr`/`xlsxEls` regexes are now
   cached instead of reconstructed per cell (same for Word's
   `docxAttr`/run-format regexes: 50,000 paragraphs 5.4s → well
   under budget).
9. **Word `decodeUTF8` per-character concatenation** took
   ~16s on a 10MB part (crafted or legitimate). Fix:
   `TextDecoder` where available, chunked-join fallback.
   (Invalid-sequence replacement grouping now follows WHATWG.)
10. **Slides converted every shape before the per-slide cap**:
    20,000 shapes took 5.6s despite the 1,000-element cap. Fix:
    stop at the cap with a skip note.

Behaviour changes to be aware of (all fail-closed, error
message names the cause): duplicate part names rejected;
docx/odt packages over 4,096 entries rejected; parts with
>128 unclosed excess of one element rejected (docx/xlsx);
XML nested over 512 deep or over 1M elements rejected
(pptx/odp); DOCTYPE declarations rejected as above; xlsx cell
scan truncates at 250,000 cells (flagged in `truncated`);
relationship tags over 8,192 chars ignored (docx).

## Not proved / out of scope

- **Browser surface**: the harness runs in Node `vm` without
  `DOMParser`, so Word's `sanitizeHTML` pass over generated
  HTML is not fuzzed; generated HTML is asserted escaped and
  free of unsafe URLs, but a real-browser run is still owed.
- **Real-world files**: base packages are hand-built minimal
  OOXML; foreign-file fidelity is the corpus agent's phase.
  Native MS Office verification remains open per the roadmap.
- **Memory peak** is not measured directly; capped-inflate
  abort plus time budgets are the proxy. The no-`getReader`
  inflate fallback (very old browsers) checks size only after
  full expansion and is not exercised in Node.
- **Export-side** Word HTML tokenizer still uses a quote-aware
  regex (`office/richtext-editor.html` ~line 5798) that can
  backtrack on crafted HTML with unterminated quotes; input
  there is the user's own document/paste, not an imported file,
  so it was left alone and is recorded here.
- Macro/OLE/ActiveX parts are asserted inert (ignored, content
  never in output, nothing executed or fetched); there is no
  macro engine to test. Legitimate zip64 files remain rejected
  by design in all three readers.
- ODF native paths (odt/ods/odp) share the patched zip/XML
  readers and pass existing suites, but were not fuzzed
  directly — this phase was OOXML only.
