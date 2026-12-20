/** Point on a circle formatted as `"x y"` for SVG path commands (clockwise degrees from 3 o'clock). */
export const pointOnCircle = (cx: number, cy: number, r: number, degrees: number): string => {
  const radians = (degrees * Math.PI) / 180;
  return `${cx + Math.cos(radians) * r} ${cy + Math.sin(radians) * r}`;
};

/**
 * A tapered crescent hugging a circle between two angles, closed by a flatter return arc
 * (screen angles, clockwise from 3 o'clock).
 */
export const crescentPath = (
  cx: number,
  cy: number,
  r: number,
  returnRadius: number,
  startDegrees: number,
  endDegrees: number,
): string => {
  const start = pointOnCircle(cx, cy, r, startDegrees);
  const end = pointOnCircle(cx, cy, r, endDegrees);
  return `M ${start} A ${r} ${r} 0 0 1 ${end} A ${returnRadius} ${returnRadius} 0 0 0 ${start} Z`;
};
