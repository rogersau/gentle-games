import React from 'react';
import { Circle, G, Path } from 'react-native-svg';
import type { Point } from './DrawingCanvas';
import { createSparkleStarPath, generateSparkleFlecks } from '../utils/sparkleStroke';

interface SparkleStrokeSvgProps {
  id: string;
  points: readonly Point[];
  color: string;
  width: number;
  pathD: string;
}

/**
 * Renders a sparkling colour texter stroke as layered SVG elements:
 * a soft outer ink halo, the coloured texter ribbon, a glossy inner highlight,
 * and deterministic 4-point sparkle stars and glitter flecks.
 */
export const SparkleStrokeSvg: React.FC<SparkleStrokeSvgProps> = ({
  id,
  points,
  color,
  width,
  pathD,
}) => {
  if (points.length === 0) return null;

  const flecks = generateSparkleFlecks({ id, points, width, color });
  const isDot = points.length === 1;

  return (
    <G>
      {isDot ? (
        <>
          <Circle cx={points[0].x} cy={points[0].y} r={width * 0.72} fill={color} opacity={0.28} />
          <Circle cx={points[0].x} cy={points[0].y} r={width / 2} fill={color} />
          <Circle
            cx={points[0].x}
            cy={points[0].y}
            r={width * 0.22}
            fill='#FFFFFF'
            opacity={0.24}
          />
        </>
      ) : (
        <>
          <Path
            d={pathD}
            stroke={color}
            strokeWidth={width * 1.42}
            strokeLinecap='round'
            strokeLinejoin='round'
            strokeOpacity={0.26}
            fill='none'
          />
          <Path
            d={pathD}
            stroke={color}
            strokeWidth={width}
            strokeLinecap='round'
            strokeLinejoin='round'
            fill='none'
          />
          <Path
            d={pathD}
            stroke='#FFFFFF'
            strokeWidth={width * 0.34}
            strokeLinecap='round'
            strokeLinejoin='round'
            strokeOpacity={0.22}
            fill='none'
          />
        </>
      )}

      {flecks.map((fleck) =>
        fleck.kind === 'star' ? (
          <Path
            key={fleck.key}
            d={createSparkleStarPath(fleck.x, fleck.y, fleck.size)}
            fill={fleck.color}
            opacity={fleck.opacity}
          />
        ) : (
          <Circle
            key={fleck.key}
            cx={fleck.x}
            cy={fleck.y}
            r={fleck.size}
            fill={fleck.color}
            opacity={fleck.opacity}
          />
        ),
      )}
    </G>
  );
};
