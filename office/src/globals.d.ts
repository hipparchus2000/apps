// LenaOffice shared globals (roadmap step 3, 29 Dec 2026; strong-typing
// pass same day; warnings-as-errors pass same day removed every untyped
// declaration below). Editors run as classic scripts in single-file
// HTML; cross-script and LenaOS-host globals are declared here so
// TypeScript can check the rest. Type-only: nothing here is emitted.
// LenaOS host bridge: the desktop shell may inject the UI language.
interface LenaOSHost {
  language?: string;
}
// i18n script (each editor's .0.ts) publishes this for the host/other
// scripts; setLanguage(l) is the manual-override entry point.
interface LenaI18n {
  readonly language: string;
  setLanguage(language: string): void;
  translate(original: string): string;
}
// Download hook installed by each editor's footer script: returns true
// when the Android shell took the file, false to fall back to an
// anchor download. Absent until the footer runs, hence the guards.
type LenaOfficeDownloadFn = (filename: string, blob: Blob) => boolean;
// Template onclick handlers registered on window by calc/richtext:
// called from HTML attributes, so argument types are the caller's
// responsibility; never[] keeps assignment of the real (typed)
// functions checked without claiming a call signature here.
type LenaWindowHandler = (...args: never[]) => unknown;
// Public app surfaces (test harness / host integration). Each editor
// assigns its own object; the shared declaration can only state the
// boundary shape, since the members differ per editor.
type LenaAppSurface = Record<string, unknown>;
interface Window {
  lenaos?: LenaOSHost;
  __lenaosLanguage?: string;
  __lenaosI18n?: boolean;
  lenaosI18n?: LenaI18n;
  LenaOfficeDownload?: LenaOfficeDownloadFn;
  LenaAndroid?: LenaAndroidBridge;
  DrawApp?: LenaAppSurface;
  MathApp?: LenaAppSurface;
  RichTextEditor?: LenaAppSurface;
  SheetApp?: LenaAppSurface;
  LenaWriterPdf?: LenaAppSurface;
  // calc template handlers
  setMode?: LenaWindowHandler;
  setAngleMode?: LenaWindowHandler;
  toggleDisplay?: LenaWindowHandler;
  // richtext-editor template handlers
  clearFormatting?: LenaWindowHandler;
  toggleBlockquote?: LenaWindowHandler;
  toggleTracking?: LenaWindowHandler;
  resolveNextTracked?: LenaWindowHandler;
  acceptAllTracked?: LenaWindowHandler;
  rejectAllTracked?: LenaWindowHandler;
  addComment?: LenaWindowHandler;
  listComments?: LenaWindowHandler;
  insertTOC?: LenaWindowHandler;
  selectBibliographyEntry?: LenaWindowHandler;
  newBibliographyEntry?: LenaWindowHandler;
  saveBibliographyEntry?: LenaWindowHandler;
  deleteBibliographyEntry?: LenaWindowHandler;
  bibliographyStyleChanged?: LenaWindowHandler;
  insertCitation?: LenaWindowHandler;
  insertBibliographySection?: LenaWindowHandler;
  importBibTeXFile?: LenaWindowHandler;
  toggleChecklist?: LenaWindowHandler;
  copySelection?: LenaWindowHandler;
  runConfirmAction?: LenaWindowHandler;
  newDocument?: LenaWindowHandler;
  triggerLoad?: LenaWindowHandler;
  loadDocument?: LenaWindowHandler;
  confirmLink?: LenaWindowHandler;
  removeLink?: LenaWindowHandler;
  openTableModal?: LenaWindowHandler;
  confirmTable?: LenaWindowHandler;
  insertImageFile?: LenaWindowHandler;
  replaceOne?: LenaWindowHandler;
  replaceAll?: LenaWindowHandler;
  insertFieldToken?: LenaWindowHandler;
  openPageSetup?: LenaWindowHandler;
  confirmPageSetup?: LenaWindowHandler;
  toggleTheme?: LenaWindowHandler;
}
// Android WebView bridge injected by the LenaOffice APK shell; absent in
// browsers, hence every use is guarded (window.LenaAndroid / typeof).
interface LenaAndroidBridge {
  saveFile(filename: string, mimeType: string, base64: string): void;
  copyText?(text: string): void;
  getClipboardText?(): string;
}
// Node test harness only (base.1.ts exports its pure core when run
// under Node); undefined in the browser, hence the typeof guard.
declare const module: { exports: Record<string, unknown> };
declare const LenaOfficeDownload: LenaOfficeDownloadFn;
declare const LenaAndroid: LenaAndroidBridge;
// i18n script marks the canvas prototype once it has wrapped the text
// methods, so a second editor script does not wrap them again.
interface CanvasRenderingContext2D {
  __lenaosI18n?: boolean;
}
// The editors address form controls by id ($/el helpers, getElementById)
// and use the union of input/select/textarea/button properties on the
// result. LenaControl is that union, declared once here instead of
// scattering untyped casts: property names and value types are still checked,
// so a typo like `.vlaue` or `checked = 'yes'` is a compile error.
// It is NOT a claim that every element has every property; code that
// needs a specific element type should cast to that type instead.
interface LenaControl extends HTMLElement {
  value: string;
  checked: boolean;
  disabled: boolean;
  readOnly: boolean;
  files: FileList | null;
  accept: string;
  type: string;
  name: string;
  placeholder: string;
  selectionStart: number | null;
  selectionEnd: number | null;
  select(): void;
  setSelectionRange(start: number, end: number): void;
  setCustomValidity(message: string): void;
  reportValidity(): boolean;
  checkValidity(): boolean;
  // Expando properties the editors stash on elements.
  _lenaosOrig?: string;
  _lenaosApplied?: string;
  _displayDiv?: HTMLElement;
  options: HTMLOptionsCollection;
}
interface Node {
  _lenaosOrig?: string | null;
  _lenaosApplied?: string | null;
}

// Rich-text format bag built incrementally by the format walkers
// (deriveFmt / odfTextPropsToFmt); unknown keys pass through, but
// every value is a string, boolean or number, so the index signature
// says exactly that instead of leaving the bag untyped.
interface LenaFmt {
  bg?: string; bold?: boolean; color?: string; font?: string;
  italic?: boolean; sizePt?: number; strike?: boolean; sub?: boolean;
  sup?: boolean; underline?: boolean; preserve?: boolean;
  [key: string]: string | boolean | number | undefined;
}
