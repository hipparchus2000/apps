// Lint policy (14 Dec 2026): correctness only, no formatting.
// Dev-only tooling (npx eslint on extracted inline JS); nothing
// ships in the single-file HTML, runtime stays dependency-free.
// no-empty is off: empty catch {} around localStorage/parse is
// deliberate in these apps (feature-detect and carry on).
const browser = Object.fromEntries("window document navigator location history localStorage sessionStorage console fetch alert confirm prompt setTimeout clearTimeout setInterval clearInterval requestAnimationFrame cancelAnimationFrame getComputedStyle CustomEvent Event KeyboardEvent MouseEvent TouchEvent PointerEvent FileReader Blob URL Image Audio Option Worker ServiceWorker caches self indexedDB crypto performance screen innerWidth innerHeight devicePixelRatio matchMedia addEventListener removeEventListener dispatchEvent postMessage open close print btoa atob TextEncoder TextDecoder Uint8Array Uint16Array Uint32Array Int8Array Int16Array Int32Array Float32Array Float64Array ArrayBuffer DataView Map Set WeakMap WeakSet Promise Symbol Proxy Reflect JSON Math Date RegExp Error TypeError RangeError SyntaxError parseInt parseFloat isNaN isFinite Number String Boolean Array Object Function encodeURIComponent decodeURIComponent encodeURI decodeURI escape unescape HTMLElement HTMLCanvasElement CanvasRenderingContext2D Path2D DOMParser XMLSerializer MutationObserver IntersectionObserver ResizeObserver AbortController FormData Headers Request Response URLSearchParams Notification SpeechSynthesisUtterance speechSynthesis MediaRecorder AudioContext webkitAudioContext structuredClone CSS NodeFilter Highlight CompressionStream DecompressionStream queueMicrotask visualViewport orientation scrollTo scrollBy getSelection frames parent top opener name length closed event module require".split(" ").map(k => [k, "readonly"]));
export default [{
  files: ["**/*.js"],
  languageOptions: { ecmaVersion: "latest", sourceType: "script", globals: browser },
  rules: {
    "no-undef": "error",
    "no-unused-vars": ["warn", { args: "none", vars: "local", caughtErrors: "none" }],
    "no-redeclare": "error", "no-dupe-keys": "error", "no-duplicate-case": "error",
    "no-unreachable": "error", "no-constant-condition": ["warn", { checkLoops: false }],
    "no-eval": "warn", "no-implied-eval": "warn", "no-debugger": "error",
    "no-empty": "off",
    "use-isnan": "error", "valid-typeof": "error", "no-self-assign": "error",
    "no-unsafe-negation": "error", "no-fallthrough": "warn", "getter-return": "error",
    "no-cond-assign": "warn", "no-ex-assign": "error",
    "no-sparse-arrays": "warn", "no-unexpected-multiline": "warn",
    "no-unsafe-finally": "error", "eqeqeq": ["warn", "smart"]
  }
}];
