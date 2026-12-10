export default [
  {
    files: ["**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: {
        window: "readonly", document: "readonly", localStorage: "readonly", sessionStorage: "readonly",
        navigator: "readonly", location: "readonly", history: "readonly", console: "readonly",
        setTimeout: "readonly", clearTimeout: "readonly", requestAnimationFrame: "readonly",
        cancelAnimationFrame: "readonly", FormData: "readonly", File: "readonly", Blob: "readonly",
        URL: "readonly", Event: "readonly", CustomEvent: "readonly", fetch: "readonly", crypto: "readonly",
        matchMedia: "readonly", getComputedStyle: "readonly", ResizeObserver: "readonly", IntersectionObserver: "readonly",
        HTMLElement: "readonly", process: "readonly", Buffer: "readonly", structuredClone: "readonly",
        setInterval: "readonly", Node: "readonly", URLSearchParams: "readonly", queueMicrotask: "readonly", Intl: "readonly", clearInterval: "readonly", Image: "readonly", self: "readonly", caches: "readonly", Response: "readonly", TextDecoder: "readonly", TextEncoder: "readonly", DecompressionStream: "readonly",
      },
    },
    rules: {
      "no-debugger": "error",
      "no-dupe-keys": "error",
      "no-unreachable": "error",
      "no-undef": "error",
      "no-unused-vars": ["warn", { args: "none", varsIgnorePattern: "^_" }],
    },
  },
  { files: ["supabase/functions/**/*.js"], languageOptions: { globals: { Deno: "readonly" } } },
];
