import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // ── Nexo Obsidian Surface Scale ──
        black:    "#000000",
        carbon:   "#030303",
        obsidian: "#080808",
        surface:  "#0C0C0C",
        elevated: "#111111",
        graphite: "#1B1B1B",
        chrome:   "#C7C7C7",
        platinum: "#E8E8E8",

        // ── Identity Accents ── (use strategically, not everywhere)
        uv:       "#350B69",   // Deep ultraviolet
        electric: "#7824D8",   // Electric violet
        magenta:  "#83118C",   // Dark magenta

        // ── Text ──
        muted:    "#6B6B6B",
        silver:   "#A8A8A8",
        dim:      "#3A3A3A",

        // ── Semantic ──
        success: "#22C55E",
        warning: "#EAB308",
        error:   "#EF4444",

        // ── Provider organization accents ──
        provider: {
          anthropic: "#CC785C",
          openai:    "#74AA9C",
          google:    "#4285F4",
          local:     "#7824D8",
          gateway:   "#8B8FA8",
          deepseek:  "#5B9BD5",
          groq:      "#F55036",
          mistral:   "#FF7000",
          xai:       "#E0E0E0",
        },

        // ── Backward-compat aliases ──
        obs: {
          0:   "#000000",
          50:  "#030303",
          100: "#080808",
          150: "#0C0C0C",
          200: "#111111",
          bg:  "#000000",
        },
        border: {
          DEFAULT: "#1A1A1A",
          subtle:  "#0F0F0F",
          active:  "#2C2C2C",
          strong:  "#3A3A3A",
          glow:    "rgba(255,255,255,0.08)",
        },
        background:            "#000000",
        "background-secondary":"#0C0C0C",
        "background-elevated": "#111111",
        text: {
          primary:   "#E8E8E8",
          secondary: "#A8A8A8",
          tertiary:  "#6B6B6B",
          disabled:  "#3A3A3A",
        },
        status: {
          success:  "#22C55E",
          warning:  "#EAB308",
          error:    "#EF4444",
          inactive: "#3A3A3A",
        },
      },

      fontFamily: {
        // Space Grotesk — Display headings and industrial branding
        display: ['"Space Grotesk"', '"SF Pro Display"', "system-ui", "sans-serif"],
        // System sans for UI body text
        sans:    ["-apple-system", "BlinkMacSystemFont", '"SF Pro Text"', "system-ui", "sans-serif"],
        // IBM Plex Mono — Technical data, code, identifiers
        mono:    ['"IBM Plex Mono"', '"SF Mono"', '"JetBrains Mono"', "Menlo", "monospace"],
      },

      fontSize: {
        "2xs":    ["10px", { lineHeight: "14px", letterSpacing: "0.04em" }],
        xs:       ["11px", { lineHeight: "16px" }],
        sm:       ["12px", { lineHeight: "18px" }],
        base:     ["13px", { lineHeight: "20px" }],
        md:       ["14px", { lineHeight: "22px" }],
        lg:       ["15px", { lineHeight: "24px" }],
        xl:       ["17px", { lineHeight: "26px" }],
        "2xl":    ["20px", { lineHeight: "30px" }],
        "3xl":    ["24px", { lineHeight: "32px" }],
        "4xl":    ["32px", { lineHeight: "40px", letterSpacing: "-0.02em" }],
        "5xl":    ["48px", { lineHeight: "56px", letterSpacing: "-0.03em" }],
        "display":["72px", { lineHeight: "80px", letterSpacing: "-0.02em" }],
      },

      borderRadius: {
        none:    "0",
        sm:      "2px",
        DEFAULT: "4px",
        md:      "6px",
        lg:      "8px",
        xl:      "12px",
        "2xl":   "16px",
        full:    "9999px",
      },

      boxShadow: {
        // Panel separators and depth
        "panel":      "inset -1px 0 0 rgba(255,255,255,0.04)",
        "panel-h":    "inset 0 -1px 0 rgba(255,255,255,0.04)",
        // Electric violet glows
        "glow-uv":    "0 0 20px rgba(120,36,216,0.25), 0 0 40px rgba(120,36,216,0.1)",
        "glow-uv-sm": "0 0 8px rgba(120,36,216,0.4)",
        "glow-sm":    "0 0 10px rgba(255,255,255,0.05)",
        "glow-md":    "0 0 24px rgba(255,255,255,0.08)",
        "elevated":   "0 1px 3px rgba(0,0,0,0.8), 0 2px 8px rgba(0,0,0,0.6)",
        "inner-top":  "inset 0 1px 0 rgba(255,255,255,0.05)",
      },

      backgroundImage: {
        // Metallic gradient for display text
        "metallic":        "linear-gradient(165deg, #FFFFFF 0%, #E8E8E8 25%, #C7C7C7 50%, #909090 75%, #606060 100%)",
        "metallic-flat":   "linear-gradient(180deg, #E8E8E8 0%, #A8A8A8 100%)",
        // Violet accents
        "uv-glow":         "radial-gradient(ellipse at 50% 0%, rgba(120,36,216,0.15) 0%, transparent 70%)",
        "uv-stripe":       "linear-gradient(90deg, #7824D8 0%, #83118C 100%)",
        // Industrial surface texture
        "surface-texture": "linear-gradient(180deg, rgba(255,255,255,0.025) 0%, rgba(255,255,255,0.01) 100%)",
      },

      keyframes: {
        "fade-in": {
          from: { opacity: "0" },
          to:   { opacity: "1" },
        },
        "slide-up": {
          from: { opacity: "0", transform: "translateY(12px)" },
          to:   { opacity: "1", transform: "translateY(0)" },
        },
        "slide-right": {
          from: { opacity: "0", transform: "translateX(-8px)" },
          to:   { opacity: "1", transform: "translateX(0)" },
        },
        shimmer: {
          "0%":   { backgroundPosition: "200% 0" },
          "100%": { backgroundPosition: "-200% 0" },
        },
        "logo-breathe": {
          "0%, 100%": { filter: "drop-shadow(0 0 8px rgba(120,36,216,0.2))" },
          "50%":       { filter: "drop-shadow(0 0 24px rgba(120,36,216,0.5))" },
        },
        "ambient-pulse": {
          "0%, 100%": { opacity: "0.4" },
          "50%":       { opacity: "0.7" },
        },
        "uv-pulse": {
          "0%, 100%": { boxShadow: "0 0 8px rgba(120,36,216,0.3)" },
          "50%":       { boxShadow: "0 0 20px rgba(120,36,216,0.6)" },
        },
        "scan-line": {
          "0%":   { transform: "translateY(-100%)" },
          "100%": { transform: "translateY(100%)" },
        },
      },

      animation: {
        "fade-in":       "fade-in 150ms ease-out",
        "slide-up":      "slide-up 250ms cubic-bezier(0.16,1,0.3,1)",
        "slide-right":   "slide-right 250ms cubic-bezier(0.16,1,0.3,1)",
        shimmer:         "shimmer 2s linear infinite",
        "logo-breathe":  "logo-breathe 4s ease-in-out infinite",
        "ambient-pulse": "ambient-pulse 6s ease-in-out infinite",
        "uv-pulse":      "uv-pulse 2s ease-in-out infinite",
        "scan-line":     "scan-line 3s linear infinite",
      },

      transitionTimingFunction: {
        "spring":   "cubic-bezier(0.16,1,0.3,1)",
        "smooth":   "cubic-bezier(0.4,0,0.2,1)",
        "in-expo":  "cubic-bezier(0.95,0.05,0.795,0.035)",
        "out-expo": "cubic-bezier(0.19,1,0.22,1)",
        "impact":   "cubic-bezier(0.25,0.46,0.45,0.94)",
      },
    },
  },
  plugins: [],
} satisfies Config;
