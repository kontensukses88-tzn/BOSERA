import React from 'react';

interface KabupatenLogoProps {
  customLogoUrl?: string;
  sizePx?: number;
  className?: string;
}

/**
 * Vector SVG emblem styled after Lambang Kabupaten Bandung Barat
 * ("Wibawa Mukti Kerta Raharja"), or renders a user-uploaded custom logo image.
 */
export const KabupatenLogo: React.FC<KabupatenLogoProps> = ({
  customLogoUrl,
  sizePx = 64,
  className = '',
}) => {
  if (customLogoUrl) {
    return (
      <img
        src={customLogoUrl}
        alt="Logo Daerah"
        style={{ width: sizePx, height: sizePx }}
        className={`object-contain shrink-0 ${className}`}
      />
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 132"
      width={sizePx}
      height={Math.round(sizePx * 1.1)}
      className={`shrink-0 ${className}`}
      role="img"
      aria-label="Lambang Kabupaten Bandung Barat"
    >
      {/* Shield outline */}
      <path
        d="M16 10 H104 V68 C104 92 84 106 60 116 C36 106 16 92 16 68 Z"
        fill="#facc15"
        stroke="#0f172a"
        strokeWidth="2.2"
      />
      {/* Inner shield clip */}
      <clipPath id="kbb-shield-clip">
        <path d="M20 14 H100 V67 C100 89 81 102 60 111 C39 102 20 89 20 67 Z" />
      </clipPath>
      <g clipPath="url(#kbb-shield-clip)">
        {/* Top dark banner */}
        <rect x="20" y="14" width="80" height="12" fill="#0f172a" />
        <text
          x="60"
          y="22.5"
          textAnchor="middle"
          fontSize="5.4"
          fontWeight="800"
          fill="#facc15"
          fontFamily="Arial, sans-serif"
          letterSpacing="0.2"
        >
          KAB. BANDUNG BARAT
        </text>
        {/* Red left & right flanks */}
        <rect x="20" y="26" width="80" height="40" fill="#dc2626" />
        {/* Blue sky V triangle */}
        <polygon points="20,26 100,26 60,66" fill="#0284c7" />
        {/* Golden Bosscha star */}
        <polygon
          points="60,30 61.6,34.4 66.2,34.4 62.5,37 63.9,41.4 60,38.8 56.1,41.4 57.5,37 53.8,34.4 58.4,34.4"
          fill="#facc15"
          stroke="#78350f"
          strokeWidth="0.6"
        />
        {/* Green hill */}
        <ellipse cx="60" cy="64" rx="28" ry="12" fill="#16a34a" />
        {/* Bosscha golden observatory dome */}
        <path d="M47 56 C47 45 73 45 73 56 Z" fill="#facc15" stroke="#0f172a" strokeWidth="1" />
        <rect x="46" y="55" width="28" height="8" fill="#fde047" stroke="#0f172a" strokeWidth="1" />
        <line x1="60" y1="47" x2="60" y2="55" stroke="#0f172a" strokeWidth="1.2" />
        {/* Small left flower/leaf emblem */}
        <circle cx="31" cy="48" r="3" fill="#ffffff" />
        <path d="M31 51 L26 59 M31 51 L36 59" stroke="#16a34a" strokeWidth="1.6" />
        {/* Small right building emblem */}
        <rect x="82" y="50" width="13" height="10" fill="#16a34a" stroke="#0f172a" strokeWidth="0.7" />
        <line x1="86" y1="50" x2="86" y2="60" stroke="#facc15" strokeWidth="1" />
        <line x1="91" y1="50" x2="91" y2="60" stroke="#facc15" strokeWidth="1" />
        {/* Dam wall (black blocks) */}
        <rect x="20" y="63" width="80" height="5" fill="#0f172a" />
        {/* River / reservoir basin */}
        <rect x="20" y="68" width="80" height="24" fill="#0369a1" />
        <path d="M18 73 Q30 69 42 73 T66 73 T90 73 T114 73" fill="none" stroke="#ffffff" strokeWidth="3.2" />
        <path d="M18 81 Q30 77 42 81 T66 81 T90 81 T114 81" fill="none" stroke="#ffffff" strokeWidth="3.2" />
        <path d="M18 89 Q30 85 42 89 T66 89 T90 89 T114 89" fill="none" stroke="#ffffff" strokeWidth="3.2" />
        {/* Dark lower basin */}
        <rect x="20" y="92" width="80" height="22" fill="#0f172a" />
      </g>
      {/* Bottom ribbon banner */}
      <path
        d="M6 94 L16 88 L20 100 C40 116 80 116 100 100 L104 88 L114 94 L108 106 C84 128 36 128 12 106 Z"
        fill="#fde047"
        stroke="#0f172a"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <text
        x="60"
        y="115.5"
        textAnchor="middle"
        fontSize="6.1"
        fontWeight="800"
        fill="#0f172a"
        fontFamily="Arial, sans-serif"
        letterSpacing="0.15"
      >
        WIBAWA MUKTI KERTA RAHARJA
      </text>
    </svg>
  );
};
