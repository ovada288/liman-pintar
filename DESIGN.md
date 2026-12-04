---
name: "LIMAN PINTAR — Bright White Civic Design System"
description: "Predominantly pure-white, bright, high-legibility 3-color design system for LIMAN PINTAR neighborhood platform, engineered by Ovada Dharma Yudha."
version: "1.1.0"
author: "Ovada Dharma Yudha"
colors:
  dominant-white: "#FFFFFF"
  canvas-snow: "#F8FAFC"
  surface: "#FFFFFF"
  primary: "#0369A1"
  primary-bright: "#0EA5E9"
  primary-hover: "#075985"
  primary-subtle: "#F0F9FF"
  on-primary: "#FFFFFF"
  secondary: "#059669"
  secondary-subtle: "#ECFDF5"
  on-secondary: "#FFFFFF"
  warning: "#D97706"
  warning-subtle: "#FEF3C7"
  error: "#DC2626"
  text-primary: "#1E293B"
  text-secondary: "#475569"
  border: "#E2E8F0"
typography:
  h1:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 1.75rem
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: -0.02em
  h2:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 1.25rem
    fontWeight: 600
    lineHeight: 1.3
  h3:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 1.0625rem
    fontWeight: 600
    lineHeight: 1.35
  body-md:
    fontFamily: "Inter"
    fontSize: 0.9375rem
    fontWeight: 400
    lineHeight: 1.6
  label-sm:
    fontFamily: "Inter"
    fontSize: 0.8125rem
    fontWeight: 500
    lineHeight: 1.45
rounded:
  sm: 6px
  md: 10px
  lg: 12px
  xl: 16px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  2xl: 48px
  3xl: 64px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.md}"
    padding: "12px 20px"
    minHeight: "44px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  card:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.border}"
    rounded: "{rounded.xl}"
    padding: "{spacing.lg}"
  input:
    backgroundColor: "{colors.dominant-white}"
    textColor: "{colors.text-primary}"
    borderColor: "{colors.border}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
    minHeight: "44px"
---

## Overview

**LIMAN PINTAR** adalah sistem informasi dan pelayanan masyarakat tingkat RT/RW yang dirancang dan dibangun oleh programmer **Ovada Dharma Yudha**. Antarmuka dirancang **dominan putih bersih (`#FFFFFF`)** dengan nuansa siang hari yang cerah, terbuka, dan menenangkan—nyaman dilihat oleh generasi milenial sekaligus sangat jelas dibaca oleh orang tua dan warga senior tanpa kesan gelap atau berat.

## Colors

Sistem warna dibatasi pada komposisi **Dominan Putih + 3 Aksen Cerah Harmonis**:

- **Dominant White (`#FFFFFF` & `#F8FAFC`):** Menguasai lebih dari 75% area tampilan (kanvas, _header_, _sidebar_, kartu, dan _footer_) agar antarmuka terasa bersih, luas, dan terang.
- **Primary — Bright Sky Blue (`#0369A1` / `#0EA5E9` / `#F0F9FF`):** Warna biru langit cerah untuk tombol utama (CTA), menu navigasi aktif, dan penanda interaksi (rasio kontras `5.93:1` dengan teks putih — WCAG AA).
- **Secondary & Status — Fresh Mint Green (`#059669` / `#ECFDF5`) & Warm Sunshine (`#D97706` / `#FEF3C7`):** Warna pastel cerah untuk lencana status surat, indikator kas transparan, dan sorotan agenda warga. Seluruh teks utama menggunakan `#1E293B` (kontras lebih dari `13.5:1` di atas putih — WCAG AAA).

## Typography

- **Heading (`Plus Jakarta Sans`):** Tipografi modern humanis yang ramah dan mudah dipindai.
- **Body & Angka (`Inter`):** Ukuran dasar `15px`–`16px` dengan _line-height_ `1.6` untuk keterbacaan optimal lintas usia, dilengkapi `font-variant-numeric: tabular-nums` pada angka kas RT/RW dan statistik warga.

## Spacing & Layout

- Menggunakan **8px base grid system** (`8, 16, 24, 32, 48px`) dengan lebar kontainer maksimal `1280px`.
- Grid responsif mengikuti standar **12 kolom (Desktop)**, **8 kolom (Tablet)**, dan **4 kolom bertumpuk (Mobile)** dengan jarak antar-kartu konsisten `24px`.

## Shapes

- Menggunakan _nested corner radius_: kartu induk memakai `16px` (`rounded.xl`), sementara tombol dan kolom input di dalamnya memakai `10px` (`rounded.md`) agar sudut terlihat konsentris dan rapi. Lencana status memakai bentuk pil penuh (`9999px`).

## Elevation & Depth

- Mengutamakan pemisahan bidang yang bersih di atas latar putih melalui garis tepi tipis `1px solid #E2E8F0` dan bayangan ultra-halus (`0 1px 2px rgba(15, 23, 42, 0.03)`).

## Components

- **Role-Based Navigation & Access Switcher:** Menyesuaikan menu berdasarkan hak akses pengguna (Ketua RT/RW, Sekretaris, Bendahara, Warga).
- **Accessible Controls:** Seluruh tombol, tab, dan tautan navigasi memiliki tinggi minimal `44px`–`48px` dengan indikator fokus `2px`.
- **Iconography & Media:** Menggunakan ikon garis **Lucide Icons** (`stroke-width: 1.75px`) dan foto aktivitas warga bernuansa terang dari **Unsplash**.

## Rules to Never Break

- Selalu cantumkan kredit pembuat sistem **Programmer: Ovada Dharma Yudha** pada bagian _footer_ aplikasi dan dokumentasi.
- Pertahankan tampilan dominan putih bersih dan warna-warna cerah; dilarang menggunakan _sidebar_ gelap, latar belakang gelap, maupun gradasi neon.
- Dilarang menurunkan ukuran teks isi utama di bawah `15px` atau menggunakan teks placeholder _Lorem Ipsum_.
