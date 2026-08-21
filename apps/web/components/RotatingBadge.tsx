const CIRCLE_ID = "rotating-badge-path";

export function RotatingBadge({
  text,
  size = 128,
  className,
}: {
  text: string;
  size?: number;
  className?: string;
}) {
  const radius = size / 2 - 14;

  return (
    <div
      className={className}
      style={{ width: size, height: size, position: "relative" }}
    >
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="animate-spin-slow"
        style={{ width: "100%", height: "100%" }}
      >
        <defs>
          <path
            id={CIRCLE_ID}
            d={`M ${size / 2}, ${size / 2} m -${radius}, 0 a ${radius},${radius} 0 1,1 ${
              radius * 2
            },0 a ${radius},${radius} 0 1,1 -${radius * 2},0`}
          />
        </defs>
        <text fill="currentColor" fontSize="10.5" letterSpacing="2">
          <textPath href={`#${CIRCLE_ID}`} startOffset="0%">
            {text}
          </textPath>
        </text>
      </svg>
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          >
            <path d="M7 17 17 7M9 7h8v8" />
          </svg>
        </span>
      </div>
    </div>
  );
}
