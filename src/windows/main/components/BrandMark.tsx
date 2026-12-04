import React from 'react';
import yusrLogo from '../../../assets/yusr.png';

interface Props {
  size?: number;
  inverted?: boolean;
  className?: string;
}

/**
 * High-contrast monochrome Yusr (يُسْر) calligraphy emblem.
 * Preserves crisp black-on-white legibility across both dark (#000/#0B0B0B) and light surfaces.
 */
export const BrandMark: React.FC<Props> = ({ size = 36, inverted = false, className = '' }) => {
  const radius = Math.max(8, Math.round(size * 0.24));

  return (
    <div
      style={{ width: size, height: size, borderRadius: radius }}
      className={`shrink-0 overflow-hidden bg-white flex items-center justify-center select-none ${
        inverted
          ? 'border border-black/15 shadow-sm'
          : 'border border-white/25 shadow-[0_2px_10px_rgba(0,0,0,0.45)]'
      } ${className}`}
      aria-label="Yusr Emblem"
    >
      <img
        src={yusrLogo}
        alt="Yusr (يُسْر)"
        draggable={false}
        className="w-full h-full object-contain"
      />
    </div>
  );
};
