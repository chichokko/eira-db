import React from 'react';

interface EiraLogoProps {
  size?: number;
  className?: string;
}

export const EiraLogo: React.FC<EiraLogoProps> = ({ size = 28, className = '' }) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 40 40"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {/* Top honeycomb cell */}
      <path
        d="M20 4.6 L27.6 9 L27.6 17.8 L20 22.2 L12.4 17.8 L12.4 9 Z"
        fill="#FEF3C7"
        stroke="#B45309"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Bottom-left honeycomb cell */}
      <path
        d="M12.4 17.8 L20 22.2 L20 31 L12.4 35.4 L4.8 31 L4.8 22.2 Z"
        fill="#F59E0B"
        stroke="#92400E"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Bottom-right honeycomb cell */}
      <path
        d="M27.6 17.8 L35.2 22.2 L35.2 31 L27.6 35.4 L20 31 L20 22.2 Z"
        fill="#D97706"
        stroke="#92400E"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Subtle honey highlights */}
      <path
        d="M15.2 10.7 L20 7.9 L24.8 10.7"
        stroke="#F59E0B"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.7"
      />
      <path
        d="M7.6 23.9 L12.4 21.1 L17.2 23.9"
        stroke="#FEF3C7"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.8"
      />
      <path
        d="M22.8 23.9 L27.6 21.1 L32.4 23.9"
        stroke="#FDE68A"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.7"
      />
      {/* Inner amber center droplet */}
      <circle cx="20" cy="14.2" r="2.2" fill="#D97706" />
    </svg>
  );
};
