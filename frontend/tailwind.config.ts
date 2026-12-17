import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        he: {
          navy: "var(--he-navy-primary)",
          "navy-dark": "var(--he-navy-dark)",
          canvas: "var(--he-canvas-bg)",
          surface: "var(--he-surface)",
          border: "var(--he-border)",
          blue: "var(--he-blue-cta)",
          "blue-hover": "#2248C7",
          green: "var(--he-green-pass)",
          amber: "var(--he-amber-warn)",
          red: "var(--he-red-fail)",
          "text-primary": "var(--he-text-primary)",
          "text-secondary": "var(--he-text-secondary)",
          ide: "var(--he-ide-bg)",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "Open Sans", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "JetBrains Mono", "Source Code Pro", "monospace"],
      },
      boxShadow: {
        "he-card": "0 1px 2px rgba(15, 23, 42, 0.05)",
        "he-modal": "0 10px 30px rgba(15, 23, 42, 0.14)",
      },
    },
  },
  plugins: [],
};

export default config;
