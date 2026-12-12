/* eslint-disable react-refresh/only-export-components */
import React, { useState, useEffect } from 'react';

export const SHOP_BRAND_PALETTE = [
  '#0f766e', // Teal
  '#0369a1', // Ocean Blue
  '#4338ca', // Indigo
  '#7c3aed', // Violet
  '#be123c', // Rose
  '#b45309', // Amber
  '#15803d', // Emerald
  '#1e293b'  // Slate
];

/**
 * Deterministically compute 1-2 character initials and a brand color from a shop name.
 */
export function getShopVisuals(name = 'My Shop', accentColor = '') {
  const cleanName = String(name || 'My Shop').trim();
  const words = cleanName.split(/\s+/).filter(Boolean);
  let initials = 'MS';
  if (words.length >= 2) {
    initials = (words[0][0] + words[1][0]).toUpperCase();
  } else if (words.length === 1) {
    initials = words[0].slice(0, 2).toUpperCase();
  }

  let hash = 0;
  for (let i = 0; i < cleanName.length; i += 1) {
    hash = cleanName.charCodeAt(i) + ((hash << 5) - hash);
  }
  const fallbackColor = SHOP_BRAND_PALETTE[Math.abs(hash) % SHOP_BRAND_PALETTE.length];
  const validHex = /^#[0-9a-fA-F]{6}$/.test(String(accentColor || '').trim());

  return {
    initials,
    color: validHex ? String(accentColor).trim() : fallbackColor
  };
}

/**
 * Resize & compress an uploaded shop logo image to a lightweight data URL (max 256x256).
 */
export function compressShopLogo(file, maxSize = 256) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('No file selected'));

    if (file.type === 'image/svg+xml' && file.size <= 64 * 1024) {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read SVG file'));
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        resolve(canvas.toDataURL(outputType, 0.85));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

const SIZE_CLASSES = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-16 h-16 text-xl'
};

/**
 * Reusable ShopAvatar: renders custom uploaded logo if available,
 * otherwise renders a deterministic dynamic monogram icon based on the shop name.
 */
export default function ShopAvatar({
  name = 'My Shop',
  logoUrl = '',
  accentColor = '',
  size = 'md',
  rounded = 'rounded-xl',
  className = ''
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [logoUrl]);

  const { initials, color } = getShopVisuals(name, accentColor);
  const sizeCls = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const showImage = Boolean(logoUrl && !imgError);

  if (showImage) {
    return (
      <div
        className={`${sizeCls} ${rounded} overflow-hidden shrink-0 border border-slate-200 bg-white flex items-center justify-center shadow-2xs ${className}`}
        title={name}
      >
        <img
          src={logoUrl}
          alt={name}
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeCls} ${rounded} shrink-0 font-extrabold text-white flex items-center justify-center select-none shadow-2xs ring-1 ring-inset ring-white/20 ${className}`}
      style={{ backgroundColor: color }}
      title={`${name} (Dynamic Shop Icon)`}
      aria-label={name}
    >
      {initials}
    </div>
  );
}
