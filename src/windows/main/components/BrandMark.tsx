import React from 'react';

interface Props {
  size?: number;
  inverted?: boolean;
  className?: string;
}

/**
 * Minimalist monochrome crescent & horizon meridian emblem for Adhan DZ.
 */
export const BrandMark: React.FC<Props> = ({ size = 36, inverted = false, className = '' }) => {
  const bg = inverted ? '#FFFFFF' : '#09090B';
  const fg = inverted ? '#09090B' : '#FFFFFF';
  const stroke = inverted ? 'rgba(9,9,11,0.2)' : 'rgba(255,255,255,0.22)';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Adhan DZ Emblem"
    >
      <rect x="1" y="1" width="38" height="38" rx="10" fill={bg} stroke={stroke} strokeWidth="1.25" />
      <rect
        x="4.5"
        y="4.5"
        width="31"
        height="31"
        rx="7.5"
        stroke={inverted ? 'rgba(9,9,11,0.12)' : 'rgba(255,255,255,0.1)'}
        strokeWidth="0.75"
      />
      {/* Crescent moon */}
      <path
        d="M22.8 11.4C17.9 11.4 14 15.3 14 20.2C14 25.1 17.9 29 22.8 29C24.7 29 26.4 28.4 27.8 27.4C25.3 27.7 22.9 26.6 21.4 24.7C19.2 21.8 19.7 17.6 22.6 15.4C24.1 14.3 25.9 13.9 27.6 14.2C26.2 12.5 24.6 11.4 22.8 11.4Z"
        fill={fg}
      />
      {/* Meridian star */}
      <path
        d="M25.6 17.2L26.3 19.1L28.2 19.8L26.3 20.5L25.6 22.4L24.9 20.5L23 19.8L24.9 19.1L25.6 17.2Z"
        fill={fg}
      />
    </svg>
  );
};
