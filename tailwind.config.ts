import type { Config } from "tailwindcss";

/**
 * LIMAN PINTAR — token desain Stitch v1.
 *
 * Satu-satunya palet yang sah: biru, hijau, oranye sebagai aksen, merah hanya
 * untuk galat, dan netral berbasis tinta #10243A. Nama kelas lama (primary,
 * brand, mint, sunshine, charcoal, expense-*, on-surface, border-*) dipertahankan
 * dengan nilai baru supaya komponen lama tidak patah. Skala bawaan Tailwind
 * (slate, sky, emerald, amber, rose, red, …) juga dipetakan ke token yang sama,
 * sehingga tidak ada warna di luar palet yang bisa lolos ke tampilan.
 */

const ink = "#10243A";
const textSecondary = "#51657E";
const borderPrimary = "#DCE4EC";
const borderInteractive = "#CBD6E2";
const pageBg = "#F2F5F8";
const skeleton = "#E6EBF2";
const neutralFill = "#EEF2F7";

const blue = {
  DEFAULT: "#0B74C4",
  press: "#075A9B",
  tint: "#E6F1FA",
  border: "#C3DDF2",
};
const green = {
  DEFAULT: "#10B981",
  dark: "#04785A",
  tint: "#E3F7F0",
  border: "#A8E0CB",
};
const amber = {
  DEFAULT: "#F59E0B",
  dark: "#96601B",
  tint: "#FDF1DC",
  border: "#F2D3A0",
};
const danger = {
  DEFAULT: "#C02617",
  tint: "#FCE9E7",
  border: "#F2C3BE",
};

/* Skala yang menggantikan skala bawaan Tailwind. Angka rendah = tint/garis,
 * angka tinggi = warna teks yang lolos kontras 4,5:1 di atas putih dan tint. */
const neutralScale = {
  50: pageBg,
  100: neutralFill,
  200: borderPrimary,
  300: borderInteractive,
  400: textSecondary,
  500: textSecondary,
  600: textSecondary,
  700: ink,
  800: ink,
  900: ink,
  950: ink,
};
const blueScale = {
  50: blue.tint,
  100: blue.tint,
  200: blue.border,
  300: blue.border,
  400: blue.DEFAULT,
  500: blue.DEFAULT,
  600: blue.DEFAULT,
  700: blue.press,
  800: blue.press,
  900: blue.press,
  950: blue.press,
};
const greenScale = {
  50: green.tint,
  100: green.tint,
  200: green.border,
  300: green.border,
  400: green.DEFAULT,
  500: green.DEFAULT,
  600: green.dark,
  700: green.dark,
  800: green.dark,
  900: green.dark,
  950: green.dark,
};
const amberScale = {
  50: amber.tint,
  100: amber.tint,
  200: amber.border,
  300: amber.border,
  400: amber.DEFAULT,
  500: amber.DEFAULT,
  600: amber.dark,
  700: amber.dark,
  800: amber.dark,
  900: amber.dark,
  950: amber.dark,
};
const dangerScale = {
  50: danger.tint,
  100: danger.tint,
  200: danger.border,
  300: danger.border,
  400: danger.DEFAULT,
  500: danger.DEFAULT,
  600: danger.DEFAULT,
  700: danger.DEFAULT,
  800: danger.DEFAULT,
  900: danger.DEFAULT,
  950: danger.DEFAULT,
};

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        /* ── Token resmi ─────────────────────────────────────────── */
        "brand-blue": blue.DEFAULT,
        "brand-blue-press": blue.press,
        "brand-blue-tint": blue.tint,
        "brand-blue-border": blue.border,
        /* teks "PINTAR" pada logo; versi gelap dari tosca logo (kontras 5,2:1) */
        "logo-teal": "#0E7A6E",
        "brand-green": green.DEFAULT,
        "brand-green-dark": green.dark,
        "brand-green-tint": green.tint,
        "brand-green-border": green.border,
        "brand-amber": amber.DEFAULT,
        "brand-amber-dark": amber.dark,
        "brand-amber-tint": amber.tint,
        "brand-amber-border": amber.border,
        danger: { ...danger, ...dangerScale },
        "danger-tint": danger.tint,
        "danger-border": danger.border,
        ink,
        "text-secondary": textSecondary,
        "border-primary": borderPrimary,
        "border-interactive": borderInteractive,
        "page-bg": pageBg,
        skeleton,
        "neutral-fill": neutralFill,

        /* ── Nama lama, nilai baru ───────────────────────────────── */
        primary: {
          DEFAULT: blue.DEFAULT,
          highlight: blue.DEFAULT,
          container: blue.tint,
          hover: blue.press,
          press: blue.press,
          tint: blue.tint,
          border: blue.border,
        },
        "on-primary": {
          DEFAULT: "#FFFFFF",
          container: blue.press,
        },
        "logo-sky": blue.DEFAULT,
        "logo-mint": green.DEFAULT,
        surface: {
          DEFAULT: "#FFFFFF",
          pure: "#FFFFFF",
          snow: pageBg,
        },
        "on-surface": {
          DEFAULT: ink,
          secondary: textSecondary,
        },
        "mint-container": green.tint,
        "mint-text": green.dark,
        "sunshine-container": amber.tint,
        "sunshine-text": amber.dark,
        "sunshine-accent": amber.DEFAULT,
        "expense-text": danger.DEFAULT,
        "border-hairline": borderPrimary,
        "border-input": borderInteractive,
        brand: blueScale,
        mint: greenScale,
        sunshine: amberScale,
        charcoal: {
          DEFAULT: ink,
          secondary: textSecondary,
          muted: textSecondary,
          light: textSecondary,
        },

        /* ── Skala bawaan Tailwind dipetakan ke palet ────────────── */
        slate: neutralScale,
        gray: neutralScale,
        zinc: neutralScale,
        neutral: neutralScale,
        stone: neutralScale,
        sky: blueScale,
        blue: blueScale,
        cyan: blueScale,
        indigo: blueScale,
        violet: blueScale,
        purple: blueScale,
        teal: greenScale,
        emerald: greenScale,
        green: greenScale,
        amber: amberScale,
        yellow: amberScale,
        orange: amberScale,
        rose: dangerScale,
        red: dangerScale,
        pink: dangerScale,
      },
      borderRadius: {
        sm: "6px",
        DEFAULT: "10px",
        md: "10px",
        lg: "12px",
        xl: "10px",
        "2xl": "12px",
        "3xl": "12px",
        badge: "6px",
        control: "10px",
        card: "12px",
        app: "22%",
        full: "9999px",
      },
      boxShadow: {
        sm: "0 1px 2px rgba(16,36,58,0.06)",
        DEFAULT: "0 1px 2px rgba(16,36,58,0.06)",
        md: "0 1px 2px rgba(16,36,58,0.06)",
        lg: "0 1px 2px rgba(16,36,58,0.06)",
        xl: "0 1px 2px rgba(16,36,58,0.06)",
        "2xl": "0 1px 2px rgba(16,36,58,0.06)",
        card: "0 1px 2px rgba(16,36,58,0.06)",
      },
      spacing: {
        xs: "4px",
        sm: "8px",
        md: "16px",
        lg: "24px",
        xl: "32px",
        "2xl": "48px",
        "3xl": "64px",
        control: "52px",
        sidebar: "260px",
      },
      maxWidth: {
        portal: "1100px",
        auth: "420px",
        "modal-sm": "420px",
        modal: "600px",
        lightbox: "720px",
      },
      fontFamily: {
        sans: ["var(--font-jakarta)", "system-ui", "-apple-system", "sans-serif"],
        headline: ["var(--font-jakarta)", "system-ui", "-apple-system", "sans-serif"],
        title: ["var(--font-jakarta)", "system-ui", "-apple-system", "sans-serif"],
        heading: ["var(--font-jakarta)", "system-ui", "-apple-system", "sans-serif"],
        body: ["var(--font-jakarta)", "system-ui", "-apple-system", "sans-serif"],
        label: ["var(--font-jakarta)", "system-ui", "-apple-system", "sans-serif"],
        // Tanpa huruf monospace: angka (NIK, nomor surat) memakai tabular-nums.
        mono: ["var(--font-jakarta)", "system-ui", "-apple-system", "sans-serif"],
      },
      // Font dimuat 400/500/700/800 saja; 600 dan 900 dipetakan ke bobot yang ada.
      fontWeight: { semibold: "700", black: "800" },
      fontSize: {
        /* Skala bawaan disesuaikan: teks terkecil 12,5px. */
        xs: ["12.5px", { lineHeight: "18px" }],
        sm: ["14px", { lineHeight: "20px" }],
        base: ["16px", { lineHeight: "24px" }],
        lg: ["18px", { lineHeight: "26px" }],
        xl: ["22px", { lineHeight: "28px" }],
        "2xl": ["26px", { lineHeight: "34px" }],
        "3xl": ["28px", { lineHeight: "36px" }],
        "4xl": ["32px", { lineHeight: "40px" }],

        /* Peran tipografi resmi */
        display: ["32px", { lineHeight: "40px", fontWeight: "800" }],
        "page-title": ["28px", { lineHeight: "36px", fontWeight: "800" }],
        "page-title-mobile": ["26px", { lineHeight: "34px", fontWeight: "800" }],
        "title-lg": ["22px", { lineHeight: "28px", fontWeight: "800" }],
        section: ["18px", { lineHeight: "26px", fontWeight: "700" }],
        "body-strong": ["16px", { lineHeight: "24px", fontWeight: "700" }],
        body: ["16px", { lineHeight: "24px", fontWeight: "400" }],
        "body-sm": ["14px", { lineHeight: "20px", fontWeight: "400" }],
        label: ["14px", { lineHeight: "20px", fontWeight: "700" }],
        caption: ["13px", { lineHeight: "18px", fontWeight: "400" }],
        "caption-sm": ["12.5px", { lineHeight: "18px", fontWeight: "500" }],

        /* Nama lama, nilai baru */
        "headline-lg": ["28px", { lineHeight: "36px", fontWeight: "800" }],
        "headline-md": ["22px", { lineHeight: "28px", fontWeight: "800" }],
        "title-md": ["18px", { lineHeight: "26px", fontWeight: "700" }],
        "body-lg": ["16px", { lineHeight: "24px", fontWeight: "400" }],
        "body-md": ["16px", { lineHeight: "24px", fontWeight: "400" }],
        "label-lg": ["14px", { lineHeight: "20px", fontWeight: "700" }],
        "label-md": ["13px", { lineHeight: "18px", fontWeight: "500" }],
      },
      /* Glassmorphism dilarang: blur latar dinonaktifkan di seluruh aplikasi. */
      backdropBlur: {
        none: "0",
        sm: "0",
        DEFAULT: "0",
        md: "0",
        lg: "0",
        xl: "0",
      },
      transitionTimingFunction: {
        calm: "cubic-bezier(0.37, 0, 0.63, 1)",
      },
    },
  },
  plugins: [],
};

export default config;
