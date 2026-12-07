'use client';

import React from 'react';

export function BapsLogo({
  className = 'h-full w-full object-contain',
  alt = 'BAPS Swaminarayan',
}: {
  className?: string;
  alt?: string;
}) {
  return (
    <>
      <img
        src="/baps-logo-color.png"
        alt={alt}
        className={`${className} dark:hidden`}
      />
      <img
        src="/baps-logo-white.png"
        alt={alt}
        className={`hidden ${className} dark:block`}
      />
    </>
  );
}
