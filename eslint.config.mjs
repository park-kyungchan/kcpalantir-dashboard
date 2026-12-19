export default [
  {
    files: ["src/**/*.js", "dist/web/app.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "script",
      globals: {
        window: "readonly",
        document: "readonly",
        navigator: "readonly",
        location: "readonly",
        localStorage: "readonly",
        performance: "readonly",
        requestAnimationFrame: "readonly",
        cancelAnimationFrame: "readonly",
        setTimeout: "readonly",
        clearTimeout: "readonly",
        setInterval: "readonly",
        clearInterval: "readonly",
        fetch: "readonly",
        EventSource: "readonly",
        CSS: "readonly",
        devicePixelRatio: "readonly",
        console: "readonly",
        URL: "readonly",
        URLSearchParams: "readonly",
        HTMLElement: "readonly",
        ResizeObserver: "readonly",
        CustomEvent: "readonly"
      }
    },
    rules: {
      "no-undef": "error"
    }
  }
];
