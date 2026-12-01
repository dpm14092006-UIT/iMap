import { z } from 'zod';
import { isInVietmapCoverage } from '../constants.js';
import { outsideCoverageMessage, publicMessage, searchTextSchema } from './input.js';

/** Cùng nhóm với kết quả AI "Nhận diện biển báo"; `unknown` là biển người dùng chưa xếp được nhóm. */
export const trafficSignCategories = [
  'prohibition',
  'warning',
  'mandatory',
  'information',
  'supplementary',
  'unknown',
] as const;
export const trafficSignCategorySchema = z.enum(trafficSignCategories);

/** Số điểm tối đa của một đoạn tuyến trong một lần hỏi; tuyến dài hơn thì web chia nhiều đoạn. */
export const trafficSignPathMaxPoints = 1000;

export const trafficSignInputSchema = z
  .object({
    label: searchTextSchema(2, 120),
    category: trafficSignCategorySchema,
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    /** Hướng đi mà biển áp dụng (0 = bắc). Bỏ trống: cảnh báo cả hai chiều. */
    headingDeg: z.number().min(0).lt(360).optional(),
  })
  .refine(isInVietmapCoverage, { ...publicMessage(outsideCoverageMessage), path: ['lat'] });

/** POST /api/traffic-signs/along-route. `path` là [vĩ độ, kinh độ][]. */
export const trafficSignsAlongRouteSchema = z.object({
  path: z
    .array(z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)]))
    .min(2)
    .max(trafficSignPathMaxPoints),
});

export const trafficSignDtoSchema = z.object({
  id: z.string().uuid(),
  label: z.string().min(1).max(120),
  category: trafficSignCategorySchema,
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  headingDeg: z.number().min(0).lt(360).optional(),
  createdAt: z.string(),
});

export const trafficSignIdSchema = z.string().uuid();

export type TrafficSignCategory = z.infer<typeof trafficSignCategorySchema>;
export type TrafficSignInput = z.infer<typeof trafficSignInputSchema>;
export type TrafficSignDto = z.infer<typeof trafficSignDtoSchema>;
