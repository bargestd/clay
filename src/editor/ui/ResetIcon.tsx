// The reset glyph (Kobina's drawing, 20 Nov 2026): two arrows round a bar, in lucide's shape (24 grid, currentColor),
// so Clay's Icon sizes and colours it like any other. Five of its strokes are drawn at 7/8 of the stroke width, as
// in the drawing (1.75 of 2).
export interface ResetIconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
  className?: string;
}

export function ResetIcon({ size = 16, color = 'currentColor', strokeWidth = 2, className }: ResetIconProps) {
  const thin = strokeWidth * 0.875;
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 10.5v-2a2 2 0 00-2-2h-6" strokeWidth={thin} />
      <path d="M4 13.5v2a2 2-2.813 002 2h12" strokeWidth={thin} />
      <path d="M15 3.5l-3 3 3 3" strokeWidth={thin} />
      <path d="M17 20.5l3-3-3-3" strokeWidth={thin} />
      <path d="M4 8.5a2 2 0 012-2h2" />
      <path d="M7 12.5h8" strokeWidth={thin} />
    </svg>
  );
}
