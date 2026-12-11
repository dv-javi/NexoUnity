import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Nexo Harness design tokens
        background: {
          DEFAULT: "#000000",
          secondary: "#080808",
          elevated: "#101010",
          overlay: "#181818",
        },
        border: {
          DEFAULT: "#202020",
          subtle: "#161616",
          strong: "#2a2a2a",
        },
        text: {
          primary: "#F5F5F5",
          secondary: "#A1A1AA",
          tertiary: "#71717A",
          disabled: "#52525B",
          inverse: "#000000",
        },
        accent: {
          white: "#FFFFFF",
          silver: "#D4D4D8",
          "violet-dark": "#1A0A2E",
          "blue-dark": "#0A1628",
          graphite: "#1C1C1E",
        },
        // Semantic status colors
        status: {
          success: "#22C55E",
          "success-muted": "#14532D",
          warning: "#EAB308",
          "warning-muted": "#422006",
          error: "#EF4444",
          "error-muted": "#450A0A",
          info: "#3B82F6",
          "info-muted": "#1E3A5F",
          inactive: "#52525B",
        },
        // Provider brand accents (subtle)
        provider: {
          claude: "#CC785C",
          openai: "#74AA9C",
          google: "#4285F4",
          ollama: "#B5C7E7",
          local: "#A78BFA",
        },
      },
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          '"SF Pro Text"',
          '"Inter"',
          "system-ui",
          "sans-serif",
        ],
        mono: [
          '"SF Mono"',
          '"JetBrains Mono"',
          '"Fira Code"',
          "Menlo",
          "monospace",
        ],
      },
      fontSize: {
        "2xs": ["10px", { lineHeight: "14px" }],
        xs: ["11px", { lineHeight: "16px" }],
        sm: ["12px", { lineHeight: "18px" }],
        base: ["13px", { lineHeight: "20px" }],
        md: ["14px", { lineHeight: "22px" }],
        lg: ["15px", { lineHeight: "24px" }],
        xl: ["17px", { lineHeight: "26px" }],
        "2xl": ["20px", { lineHeight: "30px" }],
        "3xl": ["24px", { lineHeight: "34px" }],
      },
      spacing: {
        "0.5": "2px",
        "1": "4px",
        "1.5": "6px",
        "2": "8px",
        "2.5": "10px",
        "3": "12px",
        "3.5": "14px",
        "4": "16px",
        "5": "20px",
        "6": "24px",
        "7": "28px",
        "8": "32px",
        "10": "40px",
        "12": "48px",
        "14": "56px",
        "16": "64px",
      },
      borderRadius: {
        none: "0",
        sm: "4px",
        DEFAULT: "6px",
        md: "8px",
        lg: "10px",
        xl: "12px",
        "2xl": "16px",
        full: "9999px",
      },
      boxShadow: {
        "inner-sm": "inset 0 1px 0 0 rgba(255,255,255,0.04)",
        "inner-md": "inset 0 1px 0 0 rgba(255,255,255,0.06)",
        elevated: "0 1px 3px rgba(0,0,0,0.5), 0 1px 2px rgba(0,0,0,0.6)",
        "elevated-lg": "0 4px 16px rgba(0,0,0,0.6), 0 2px 4px rgba(0,0,0,0.4)",
        "glow-sm": "0 0 8px rgba(255,255,255,0.08)",
        "glow-violet": "0 0 20px rgba(139,92,246,0.15)",
      },
      keyframes: {
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "slide-in-left": {
          from: { transform: "translateX(-8px)", opacity: "0" },
          to: { transform: "translateX(0)", opacity: "1" },
        },
        "slide-in-up": {
          from: { transform: "translateY(8px)", opacity: "0" },
          to: { transform: "translateY(0)", opacity: "1" },
        },
        pulse: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.4" },
        },
        "spin-slow": {
          from: { transform: "rotate(0deg)" },
          to: { transform: "rotate(360deg)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
      animation: {
        "fade-in": "fade-in 150ms ease-out",
        "slide-in-left": "slide-in-left 150ms ease-out",
        "slide-in-up": "slide-in-up 150ms ease-out",
        pulse: "pulse 2s cubic-bezier(0.4,0,0.6,1) infinite",
        "spin-slow": "spin-slow 3s linear infinite",
        shimmer: "shimmer 2s infinite",
      },
    },
  },
  plugins: [],
} satisfies Config;
