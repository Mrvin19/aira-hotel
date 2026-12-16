export function BrandLogo({
  light = false,
  className,
}: {
  light?: boolean;
  className?: string;
}) {
  const foreground = light ? "#ffffff" : "#0f5c45";

  return (
    <svg
      aria-label="AIRA HOTEL — Stay in Balance."
      className={className}
      height="100"
      role="img"
      viewBox="0 0 340 100"
      width="340"
      xmlns="http://www.w3.org/2000/svg"
    >
      <g
        fill="none"
        stroke={foreground}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      >
        <path d="M12 88 42.8 22.4c1.8-4 5.7-4 7.5 0L81 88" />
      </g>
      <path
        d="M25 59c9.1-1.6 15.1-6.3 21.5-16.8 6.7 9.4 14.1 13.6 26.4 11.6"
        fill="none"
        stroke="#f28c28"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
      <text
        fill={foreground}
        fontFamily="var(--font-cormorant-garamond), Georgia, 'Times New Roman', serif"
        fontSize="50"
        fontWeight="500"
        letterSpacing="0.5"
        x="105"
        y="57"
      >
        AIRA
      </text>
      <path d="M172 70h24m45 0h32" stroke={foreground} strokeWidth="0.8" />
      <text
        fill={foreground}
        fontFamily="var(--font-manrope), Arial, sans-serif"
        fontSize="8"
        fontWeight="700"
        letterSpacing="2.6"
        textAnchor="middle"
        x="219"
        y="73"
      >
        HOTEL
      </text>
      <text
        fill={foreground}
        fontFamily="var(--font-manrope), Arial, sans-serif"
        fontSize="8.5"
        fontWeight="500"
        letterSpacing="1.25"
        x="107"
        y="91"
      >
        Stay in Balance.
      </text>
    </svg>
  );
}
