import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * Penggabung kelas untuk komponen UI. tailwind-merge perlu diberi tahu nama
 * skala tipografi dan radius kustom; tanpa ini `text-caption-sm` dianggap
 * kelas warna dan terbuang ketika digabung dengan `text-ink`.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "display",
            "page-title",
            "page-title-mobile",
            "title-lg",
            "section",
            "body-strong",
            "body",
            "body-sm",
            "label",
            "caption",
            "caption-sm",
            "headline-lg",
            "headline-md",
            "title-md",
            "body-lg",
            "body-md",
            "label-lg",
            "label-md",
          ],
        },
      ],
      rounded: [{ rounded: ["badge", "control", "card", "app"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
