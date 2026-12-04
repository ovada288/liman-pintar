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
        // Stitch Semantic Tokens
        primary: {
          DEFAULT: "#0369A1",
          highlight: "#0EA5E9",
          container: "#F0F9FF",
          hover: "#075985",
        },
        "on-primary": {
          DEFAULT: "#FFFFFF",
          container: "#0369A1",
        },
        "logo-sky": "#0284C7",
        "logo-mint": "#10B981",
        surface: {
          DEFAULT: "#FFFFFF",
          pure: "#FFFFFF",
          snow: "#F8FAFC",
        },
        "on-surface": {
          DEFAULT: "#1E293B",
          secondary: "#475569",
        },
        "mint-container": "#ECFDF5",
        "mint-text": "#047857",
        "sunshine-container": "#FEF3C7",
        "sunshine-text": "#B45309",
        "sunshine-accent": "#D97706",
        "expense-text": "#DC2626",
        "border-hairline": "#E2E8F0",
        "border-input": "#CBD5E1",

        // Palette Scale Aliases
        brand: {
          50: "#F0F9FF",
          100: "#E0F2FE",
          200: "#BAE6FD",
          300: "#7DD3FC",
          400: "#38BDF8",
          500: "#0284C7",
          600: "#0369A1",
          700: "#075985",
          800: "#0C4A6E",
          900: "#082F49",
        },
        mint: {
          50: "#ECFDF5",
          100: "#D1FAE5",
          200: "#A7F3D0",
          500: "#10B981",
          600: "#059669",
          700: "#047857",
        },
        sunshine: {
          50: "#FFFBEB",
          100: "#FEF3C7",
          200: "#FDE68A",
          500: "#F59E0B",
          600: "#D97706",
          700: "#B45309",
        },
        charcoal: {
          DEFAULT: "#1E293B",
          secondary: "#475569",
          muted: "#64748B",
          light: "#94A3B8",
        },
      },
      borderRadius: {
        sm: "8px",
        DEFAULT: "10px",
        md: "12px",
        lg: "16px",
        xl: "16px",
        "2xl": "20px",
        full: "9999px",
      },
      spacing: {
        xs: "4px",
        sm: "8px",
        md: "16px",
        lg: "24px",
        xl: "32px",
        "2xl": "48px",
        "3xl": "64px",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "-apple-system", "sans-serif"],
        headline: ["var(--font-jakarta)", "system-ui", "-apple-system", "sans-serif"],
        title: ["var(--font-jakarta)", "system-ui", "-apple-system", "sans-serif"],
        heading: ["var(--font-jakarta)", "system-ui", "-apple-system", "sans-serif"],
        body: ["var(--font-inter)", "system-ui", "-apple-system", "sans-serif"],
        label: ["var(--font-inter)", "system-ui", "-apple-system", "sans-serif"],
      },
      fontSize: {
        "headline-lg": ["28px", { lineHeight: "35px", letterSpacing: "-0.02em", fontWeight: "700" }],
        "headline-md": ["20px", { lineHeight: "26px", letterSpacing: "-0.01em", fontWeight: "600" }],
        "title-md": ["17px", { lineHeight: "23px", letterSpacing: "0px", fontWeight: "600" }],
        "body-lg": ["16px", { lineHeight: "26px", letterSpacing: "0px", fontWeight: "400" }],
        "body-md": ["15px", { lineHeight: "24px", letterSpacing: "0px", fontWeight: "400" }],
        "label-lg": ["15px", { lineHeight: "20px", letterSpacing: "0px", fontWeight: "600" }],
        "label-md": ["13px", { lineHeight: "19px", letterSpacing: "0px", fontWeight: "500" }],
      },
    },
  },
  plugins: [],
};

export default config;
