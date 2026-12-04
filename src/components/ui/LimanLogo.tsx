import React from "react";
import Image from "next/image";

interface LimanLogoProps {
  size?: number;
  className?: string;
  useImage?: boolean;
}

export function LimanLogo({ size = 38, className = "", useImage = false }: LimanLogoProps) {
  if (useImage) {
    return (
      <Image
        src="/icons/logo-liman-pintar.png"
        alt="LIMAN PINTAR"
        width={size}
        height={size}
        className={`object-contain ${className}`}
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path
        d="M4 17.5L20 5.5L36 17.5"
        stroke="#0284C7"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="27.5" y="7.5" width="3.5" height="5.5" rx="1" fill="#0284C7" />
      <rect x="9" y="21" width="3.2" height="11" rx="1.6" fill="#0284C7" />
      <rect x="13.8" y="18.5" width="3.2" height="13.5" rx="1.6" fill="#10B981" />
      <rect x="18.6" y="16" width="3.2" height="16" rx="1.6" fill="#0284C7" />
      <rect x="23.4" y="18.5" width="3.2" height="13.5" rx="1.6" fill="#10B981" />
      <rect x="28.2" y="21" width="3.2" height="11" rx="1.6" fill="#0284C7" />
      <path
        d="M7 34.5C14 36.5 26 36.5 33 34.5"
        stroke="#10B981"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
