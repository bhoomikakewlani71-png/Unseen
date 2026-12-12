import React from 'react';

interface FloralProps {
  className?: string;
}

/**
 * Botanical pathway emblem: blossoming stems rising along a curved path,
 * representing visibility, resilience, and everyday safe mobility.
 */
export function FloralPathBackdrop({ className = '' }: FloralProps) {
  return (
    <svg
      viewBox="0 0 380 380"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Subtle orbital pathway rings */}
      <circle
        cx="190"
        cy="190"
        r="152"
        stroke="currentColor"
        strokeWidth="1"
        strokeDasharray="4 6"
        opacity="0.35"
      />
      <circle
        cx="190"
        cy="190"
        r="108"
        stroke="currentColor"
        strokeWidth="1"
        opacity="0.24"
      />
      <path
        d="M36 286 C108 242, 162 184, 212 126 C248 84, 294 64, 344 52"
        stroke="currentColor"
        strokeWidth="1.35"
        opacity="0.45"
      />

      {/* Top-right blooming wildflower branch */}
      <g opacity="0.55" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M292 22 C282 54, 276 82, 260 112" />
        {/* Leaves */}
        <path
          d="M276 68 C258 64, 250 50, 262 42 C274 44, 280 56, 276 68 Z"
          fill="#CBB49D"
          fillOpacity="0.35"
        />
        <path
          d="M270 92 C288 86, 300 94, 292 108 C280 110, 272 102, 270 92 Z"
          fill="#B28D6E"
          fillOpacity="0.28"
        />
        {/* Blossom 1 */}
        <g transform="translate(294 26)">
          <ellipse cx="0" cy="-10" rx="4.5" ry="9" fill="#B28D6E" fillOpacity="0.32" />
          <ellipse cx="9" cy="-3" rx="4.5" ry="9" transform="rotate(68 9 -3)" fill="#B28D6E" fillOpacity="0.28" />
          <ellipse cx="6" cy="8" rx="4.5" ry="9" transform="rotate(140 6 8)" fill="#CBB49D" fillOpacity="0.35" />
          <ellipse cx="-6" cy="8" rx="4.5" ry="9" transform="rotate(-140 -6 8)" fill="#CBB49D" fillOpacity="0.35" />
          <ellipse cx="-9" cy="-3" rx="4.5" ry="9" transform="rotate(-68 -9 -3)" fill="#B28D6E" fillOpacity="0.28" />
          <circle cx="0" cy="0" r="3.2" fill="#493326" fillOpacity="0.55" stroke="none" />
        </g>
        {/* Small bud */}
        <path
          d="M316 58 C324 48, 336 52, 332 64 C324 68, 316 64, 316 58 Z"
          fill="#CBB49D"
          fillOpacity="0.4"
        />
        <path d="M278 66 C296 66, 308 62, 318 59" />
      </g>

      {/* Bottom-left botanical cluster */}
      <g opacity="0.58" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M44 358 C64 322, 82 288, 108 258" />
        <path d="M72 314 C56 292, 46 276, 48 256" />
        <path
          d="M66 322 C86 318, 98 326, 90 340 C78 344, 68 334, 66 322 Z"
          fill="#B28D6E"
          fillOpacity="0.28"
        />
        <path
          d="M84 290 C68 278, 66 262, 78 258 C88 264, 90 278, 84 290 Z"
          fill="#CBB49D"
          fillOpacity="0.38"
        />
        {/* Main bottom-left flower */}
        <g transform="translate(110 254)">
          <ellipse cx="0" cy="-11" rx="5" ry="9.5" fill="#B28D6E" fillOpacity="0.34" />
          <ellipse cx="10" cy="-3" rx="5" ry="9.5" transform="rotate(72 10 -3)" fill="#CBB49D" fillOpacity="0.38" />
          <ellipse cx="6" cy="9" rx="5" ry="9.5" transform="rotate(144 6 9)" fill="#B28D6E" fillOpacity="0.3" />
          <ellipse cx="-6" cy="9" rx="5" ry="9.5" transform="rotate(-144 -6 9)" fill="#CBB49D" fillOpacity="0.38" />
          <ellipse cx="-10" cy="-3" rx="5" ry="9.5" transform="rotate(-72 -10 -3)" fill="#B28D6E" fillOpacity="0.3" />
          <circle cx="0" cy="0" r="3.6" fill="#493326" fillOpacity="0.6" stroke="none" />
        </g>
        {/* Secondary bloom */}
        <g transform="translate(48 252) scale(0.75)">
          <ellipse cx="0" cy="-10" rx="4.5" ry="8.5" fill="#CBB49D" fillOpacity="0.4" />
          <ellipse cx="9" cy="-3" rx="4.5" ry="8.5" transform="rotate(72 9 -3)" fill="#B28D6E" fillOpacity="0.32" />
          <ellipse cx="6" cy="8" rx="4.5" ry="8.5" transform="rotate(144 6 8)" fill="#CBB49D" fillOpacity="0.4" />
          <ellipse cx="-6" cy="8" rx="4.5" ry="8.5" transform="rotate(-144 -6 8)" fill="#B28D6E" fillOpacity="0.32" />
          <ellipse cx="-9" cy="-3" rx="4.5" ry="8.5" transform="rotate(-72 -9 -3)" fill="#CBB49D" fillOpacity="0.4" />
          <circle cx="0" cy="0" r="3" fill="#493326" fillOpacity="0.55" stroke="none" />
        </g>
      </g>
    </svg>
  );
}

/**
 * Delicate horizontal botanical sprig used as an editorial accent
 * near section headings and the footer.
 */
export function FloralSprig({ className = '' }: FloralProps) {
  return (
    <svg
      viewBox="0 0 180 42"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M8 24 C46 24, 68 20, 90 20 C112 20, 134 24, 172 24"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.55"
      />
      {/* Left leaf */}
      <path
        d="M54 22 C44 13, 34 14, 38 22 C44 26, 50 24, 54 22 Z"
        stroke="currentColor"
        strokeWidth="1.1"
        fill="#CBB49D"
        fillOpacity="0.35"
      />
      <path
        d="M68 21 C62 30, 52 32, 54 23 C58 20, 64 20, 68 21 Z"
        stroke="currentColor"
        strokeWidth="1.1"
        fill="#B28D6E"
        fillOpacity="0.28"
      />
      {/* Right leaf */}
      <path
        d="M126 22 C136 13, 146 14, 142 22 C136 26, 130 24, 126 22 Z"
        stroke="currentColor"
        strokeWidth="1.1"
        fill="#CBB49D"
        fillOpacity="0.35"
      />
      <path
        d="M112 21 C118 30, 128 32, 126 23 C122 20, 116 20, 112 21 Z"
        stroke="currentColor"
        strokeWidth="1.1"
        fill="#B28D6E"
        fillOpacity="0.28"
      />
      {/* Center blossom */}
      <g transform="translate(90 20)" stroke="currentColor" strokeWidth="1.1">
        <ellipse cx="0" cy="-8" rx="3.4" ry="6.5" fill="#B28D6E" fillOpacity="0.35" />
        <ellipse cx="7.5" cy="-2.5" rx="3.4" ry="6.5" transform="rotate(72 7.5 -2.5)" fill="#CBB49D" fillOpacity="0.4" />
        <ellipse cx="4.8" cy="6.5" rx="3.4" ry="6.5" transform="rotate(144 4.8 6.5)" fill="#B28D6E" fillOpacity="0.35" />
        <ellipse cx="-4.8" cy="6.5" rx="3.4" ry="6.5" transform="rotate(-144 -4.8 6.5)" fill="#CBB49D" fillOpacity="0.4" />
        <ellipse cx="-7.5" cy="-2.5" rx="3.4" ry="6.5" transform="rotate(-72 -7.5 -2.5)" fill="#B28D6E" fillOpacity="0.35" />
        <circle cx="0" cy="0" r="2.4" fill="currentColor" stroke="none" opacity="0.75" />
      </g>
    </svg>
  );
}

/**
 * Corner botanical stem illustration for framing editorial intro panels.
 */
export function FloralCornerStem({ className = '' }: FloralProps) {
  return (
    <svg
      viewBox="0 0 220 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <g stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
        {/* Flowing stems */}
        <path d="M198 18 C176 58, 152 94, 116 130 C92 154, 62 172, 24 188" opacity="0.6" />
        <path d="M168 72 C170 98, 162 126, 146 150" opacity="0.5" />
        <path d="M130 116 C104 114, 82 104, 64 88" opacity="0.5" />

        {/* Leaves along main curve */}
        <path
          d="M150 96 C130 88, 122 72, 136 64 C148 68, 154 82, 150 96 Z"
          fill="#CBB49D"
          fillOpacity="0.35"
        />
        <path
          d="M138 110 C158 106, 168 118, 158 130 C146 132, 138 122, 138 110 Z"
          fill="#B28D6E"
          fillOpacity="0.28"
        />
        <path
          d="M104 140 C86 134, 78 120, 90 112 C102 116, 108 128, 104 140 Z"
          fill="#CBB49D"
          fillOpacity="0.35"
        />
        <path
          d="M84 156 C100 158, 106 172, 94 180 C84 176, 80 166, 84 156 Z"
          fill="#B28D6E"
          fillOpacity="0.28"
        />

        {/* Primary blossom */}
        <g transform="translate(64 86)">
          <ellipse cx="0" cy="-10" rx="4.4" ry="8.5" fill="#B28D6E" fillOpacity="0.34" />
          <ellipse cx="9" cy="-3" rx="4.4" ry="8.5" transform="rotate(72 9 -3)" fill="#CBB49D" fillOpacity="0.38" />
          <ellipse cx="6" cy="8" rx="4.4" ry="8.5" transform="rotate(144 6 8)" fill="#B28D6E" fillOpacity="0.32" />
          <ellipse cx="-6" cy="8" rx="4.4" ry="8.5" transform="rotate(-144 -6 8)" fill="#CBB49D" fillOpacity="0.38" />
          <ellipse cx="-9" cy="-3" rx="4.4" ry="8.5" transform="rotate(-72 -9 -3)" fill="#B28D6E" fillOpacity="0.32" />
          <circle cx="0" cy="0" r="3" fill="#493326" fillOpacity="0.65" stroke="none" />
        </g>

        {/* Secondary blossom */}
        <g transform="translate(144 152) scale(0.82)">
          <ellipse cx="0" cy="-10" rx="4.4" ry="8.5" fill="#CBB49D" fillOpacity="0.4" />
          <ellipse cx="9" cy="-3" rx="4.4" ry="8.5" transform="rotate(72 9 -3)" fill="#B28D6E" fillOpacity="0.32" />
          <ellipse cx="6" cy="8" rx="4.4" ry="8.5" transform="rotate(144 6 8)" fill="#CBB49D" fillOpacity="0.4" />
          <ellipse cx="-6" cy="8" rx="4.4" ry="8.5" transform="rotate(-144 -6 8)" fill="#B28D6E" fillOpacity="0.32" />
          <ellipse cx="-9" cy="-3" rx="4.4" ry="8.5" transform="rotate(-72 -9 -3)" fill="#CBB49D" fillOpacity="0.4" />
          <circle cx="0" cy="0" r="3" fill="#493326" fillOpacity="0.65" stroke="none" />
        </g>
      </g>
    </svg>
  );
}
