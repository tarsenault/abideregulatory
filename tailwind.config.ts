import type { Config } from "tailwindcss";

// Palette and type mirror the marketing site (abideregulatory.com):
// Geist + Geist Mono, cool paper surfaces, ink text, moss accent.
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-geist)", "ui-sans-serif", "system-ui", "sans-serif"],
        // Headings previously used a display serif; the site sets them in light Geist.
        serif: ["var(--font-geist)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "monospace"],
      },
      colors: {
        paper: {
          DEFAULT: "#F3F3F0",
          soft: "#FFFFFF",
          deep: "#E7E8E3",
        },
        ink: {
          DEFAULT: "#0F1112",
          soft: "#2A2E31",
          60: "#5D6874",
          45: "#66717C",
        },
        prairie: {
          moss: "#3F5A2A",
          field: "#3F5A2A",
        },
        moss: {
          DEFAULT: "#3F5A2A",
          tint: "#E3EADB",
        },
        sage: "#A8BB86",
        // Under-estimate flag: where the operator's figure is below the AER-derived one.
        flag: {
          DEFAULT: "#9A3B1E",
          tint: "#F6E7DF",
        },
      },
      letterSpacing: {
        tightish: "-0.015em",
        tighter2: "-0.035em",
      },
      borderRadius: {
        sm: "0.375rem",
      },
    },
  },
  plugins: [],
} satisfies Config;
