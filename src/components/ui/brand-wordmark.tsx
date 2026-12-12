/**
 * BrandWordmark — NEXO UNITY SVG identity with fractured monochrome treatment.
 *
 * Visual techniques:
 *   - Metallic vertical gradient fill
 *   - Angular corner cuts via SVG mask (not CSS filters)
 *   - Fine diagonal scratch lines
 *   - Subtle feTurbulence displacement for organic edge variation
 */

interface BrandWordmarkProps {
  className?: string;
  width?: number;
  /** "gradient" = metallic fill, "white" = flat white, "muted" = #6B6B6B */
  variant?: "gradient" | "white" | "muted";
}

const FILTER_ID   = "bwm-tex";
const MASK_ID     = "bwm-fracture";
const GRAD_ID     = "bwm-grad";

export function BrandWordmark({
  className,
  width = 320,
  variant = "gradient",
}: BrandWordmarkProps) {
  const height = Math.round(width * (60 / 360));

  const fill =
    variant === "gradient" ? `url(#${GRAD_ID})` :
    variant === "white"    ? "#FFFFFF" :
    "#6B6B6B";

  return (
    <svg
      viewBox="0 0 360 60"
      width={width}
      height={height}
      className={className}
      aria-label="NEXO UNITY"
      role="img"
      style={{ display: "block", overflow: "visible" }}
    >
      <defs>
        {/* Metallic vertical gradient */}
        <linearGradient id={GRAD_ID} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%"   stopColor="#FFFFFF"/>
          <stop offset="30%"  stopColor="#E8E8E8"/>
          <stop offset="62%"  stopColor="#A8A8A8"/>
          <stop offset="100%" stopColor="#606060"/>
        </linearGradient>

        {/* Subtle organic displacement — not a glitch, just edge variation */}
        <filter id={FILTER_ID} x="-3%" y="-8%" width="106%" height="116%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.06 0.09"
            numOctaves={3}
            seed={5}
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale={1.6}
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>

        {/*
          Fractured mask — angular cuts on corners giving the letterforms
          a machined, industrial character. White = show, Black = cut.
        */}
        <mask id={MASK_ID}>
          {/* Full visible area */}
          <rect width="360" height="60" fill="white"/>
          {/* Top-left diagonal cut */}
          <polygon points="0,0 16,0 0,20" fill="black"/>
          {/* Bottom-right diagonal cut */}
          <polygon points="360,60 344,60 360,40" fill="black"/>
          {/* Small top-right notch */}
          <polygon points="336,0 360,0 360,14 346,0" fill="black"/>
          {/* Small bottom-left notch */}
          <polygon points="0,46 0,60 14,60" fill="black"/>
          {/* Thin diagonal slice — industrial cut mark */}
          <polygon points="92,0 97,0 95,60 90,60" fill="black" opacity="0.5"/>
        </mask>
      </defs>

      {/* Fractured letterforms */}
      <g mask={`url(#${MASK_ID})`} filter={`url(#${FILTER_ID})`}>
        <text
          x="180"
          y="46"
          textAnchor="middle"
          fontFamily='"Chakra Petch", "Space Grotesk", sans-serif'
          fontWeight="700"
          fontSize="46"
          letterSpacing="-0.5"
          fill={fill}
        >
          NEXO UNITY
        </text>

        {/* Fine scratch lines inside the visible area */}
        <line x1="40"  y1="-2" x2="52"  y2="62" stroke="white" strokeWidth="0.4" strokeOpacity="0.4" strokeDasharray="3 9"/>
        <line x1="195" y1="-2" x2="207" y2="62" stroke="white" strokeWidth="0.3" strokeOpacity="0.3" strokeDasharray="2 15"/>
        <line x1="16"  y1="20" x2="344" y2="18" stroke="white" strokeWidth="0.3" strokeOpacity="0.18" strokeDasharray="6 22 3 30"/>
      </g>
    </svg>
  );
}

/** Smaller variant — section and panel headings */
export function BrandWordmarkCompact({
  className,
  width = 180,
}: {
  className?: string;
  width?: number;
}) {
  return (
    <BrandWordmark
      className={className}
      width={width}
      variant="white"
    />
  );
}
