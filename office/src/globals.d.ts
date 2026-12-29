// LenaOffice shared globals (roadmap step 3, 29 Dec 2026; strong-typing
// pass same day). Editors run as classic scripts in single-file HTML;
// cross-script and LenaOS-host globals are declared here so TypeScript
// can check the rest. Type-only: nothing here is emitted.
interface Window {
  lenaos?: any;
  __lenaosLanguage?: string;
  __lenaosI18n?: any;
  lenaosI18n?: any;
  LenaOfficeDownload?: any;
  LenaAndroid?: LenaAndroidBridge;
  [key: string]: any;
}
// Android WebView bridge injected by the LenaOffice APK shell; absent in
// browsers, hence every use is guarded (window.LenaAndroid / typeof).
interface LenaAndroidBridge {
  saveFile(filename: string, mimeType: string, base64: string): void;
  copyText?(text: string): void;
  getClipboardText?(): string;
}
declare const module: any;
declare const LenaOfficeDownload: any;
declare const LenaAndroid: LenaAndroidBridge;
// i18n script marks the canvas prototype once it has wrapped the text
// methods, so a second editor script does not wrap them again.
interface CanvasRenderingContext2D {
  __lenaosI18n?: boolean;
}
// The editors address form controls by id ($/el helpers, getElementById)
// and use the union of input/select/textarea/button properties on the
// result. LenaControl is that union, declared once here instead of
// scattering `any`: property names and value types are still checked,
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
// (deriveFmt / odfTextPropsToFmt); unknown keys pass through.
interface LenaFmt {
  bg?: string; bold?: boolean; color?: string; font?: string;
  italic?: boolean; sizePt?: number; strike?: boolean; sub?: boolean;
  sup?: boolean; underline?: boolean; preserve?: boolean;
  [key: string]: any;
}
