// LenaOffice shared globals (roadmap step 3, 29 Dec 2026).
// Editors run as classic scripts in single-file HTML; cross-script and
// LenaOS-host globals are declared here so TypeScript can check the rest.
interface Window {
  lenaos?: any;
  __lenaosLanguage?: string;
  __lenaosI18n?: any;
  lenaosI18n?: any;
  LenaOfficeDownload?: any;
  [key: string]: any;
}
declare const module: any;
declare const LenaOfficeDownload: any;
