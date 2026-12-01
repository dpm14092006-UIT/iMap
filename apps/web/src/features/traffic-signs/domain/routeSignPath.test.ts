import { describe, expect, it } from 'vitest';
import type { Coordinate } from '../../../shared/geo/types';
import { chunkPath, simplifyPath } from './routeSignPath';

describe('route sign path', () => {
  it('drops collinear points but keeps corners', () => {
    const points: Coordinate[] = [
      [10, 106],
      [10.001, 106],
      [10.002, 106],
      [10.002, 106.002],
    ];
    expect(simplifyPath(points)).toEqual([points[0], points[2], points[3]]);
  });

  it('splits long routes into connected chunks', () => {
    const points = Array.from({ length: 7 }, (_, index): Coordinate => [10 + index / 100, 106]);
    const chunks = chunkPath(points, 3);
    expect(chunks.map((chunk) => chunk.length)).toEqual([3, 3, 3]);
    expect(chunks[1]![0]).toEqual(chunks[0]![2]);
  });
});
