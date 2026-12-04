import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        serif: ["var(--font-fraunces)", "Georgia", "serif"],
        sans: ["var(--font-inter)", "ui-sans-serif", "system-ui"],
        mono: ["var(--font-jetbrains)", "ui-monospace", "monospace"],
      },
      colors: {
        paper: {
          DEFAULT: "#EFE8DC",
          soft: "#F3EEE4",
          deep: "#E6DFCE",
        },
        ink: {
          DEFAULT: "#171A1C",
          soft: "#262A2D",
          60: "#595955",
          45: "#8A8880",
        },
        prairie: {
          moss: "#4D5940",
          field: "#6B7A52",
        },
      },
      letterSpacing: {
        tightish: "-0.02em",
        tighter2: "-0.028em",
      },
    },
  },
  plugins: [],
} satisfies Config;
