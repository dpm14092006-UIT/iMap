import { afterEach, describe, expect, it } from 'vitest';
import { once } from 'node:events';
import type { Server } from 'node:http';
import {
  alongRoutePoiRequestSchema,
  clearanceSchema,
  explorePlacesRequestSchema,
  optimizeRouteRequestSchema,
  pathfindingRequestSchema,
  rerouteRequestSchema,
  routeRequestSchema,
  routeStopRequestSchema,
  trafficReportInputSchema,
  trafficSignsAlongRouteSchema,
} from '@routetwin/shared';
import type { z } from 'zod';
import { createApp } from '../createApp.js';
import { buildOpenApiSpec } from './openApiSpec.js';

type Operation = {
  security?: unknown[];
  requestBody?: { content: Record<string, { example?: unknown }> };
};
const spec = buildOpenApiSpec() as { paths: Record<string, Record<string, Operation>> };
const operation = (path: string, method = 'post') => spec.paths[path]?.[method];

let server: Server | undefined;
afterEach(async () => {
  if (server) await new Promise<void>((resolve) => server!.close(() => resolve()));
  server = undefined;
});

describe('API docs', () => {
  it('serves Swagger UI and the OpenAPI document', async () => {
    server = createApp().listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw Error('port');
    const base = `http://127.0.0.1:${address.port}/api/docs`;

    const page = await fetch(base);
    expect(page.status).toBe(200);
    expect(page.headers.get('content-type')).toContain('text/html');
    const html = await page.text();
    expect(html).toContain('/api/docs/openapi.json');
    expect(html).toMatch(/integrity="sha384-/); // tài nguyên CDN phải có SRI

    const json = await fetch(`${base}/openapi.json`);
    expect(json.status).toBe(200);
    expect(await json.json()).toMatchObject({ openapi: '3.1.0', paths: { '/api/routes/algorithm': {} } });
  });

  // Ví dụ trong Swagger phải qua được đúng schema mà controller dùng, nếu không "Try it out" trả 400.
  const examples: [string, z.ZodType][] = [
    ['/api/routes/calculate', routeRequestSchema],
    ['/api/routes/reroute', rerouteRequestSchema],
    ['/api/routes/algorithm', pathfindingRequestSchema],
    ['/api/routes/optimize', optimizeRouteRequestSchema],
    ['/api/places/along-route', alongRoutePoiRequestSchema],
    ['/api/route-stops/search', routeStopRequestSchema],
    ['/api/route-stops/explore', explorePlacesRequestSchema],
    ['/api/traffic-reports', trafficReportInputSchema],
    ['/api/traffic-reports/{id}/clearance', clearanceSchema],
    ['/api/traffic-signs/along-route', trafficSignsAlongRouteSchema],
  ];
  it.each(examples)('example body of %s passes validation', (path, schema) => {
    const example = operation(path)?.requestBody?.content['application/json']?.example;
    expect(example, path).toBeDefined();
    expect(schema.safeParse(example).success, path).toBe(true);
  });

  it('marks every member-only endpoint with bearer auth', () => {
    const memberOnly = [
      ['/api/route-stops/config', 'get'],
      ['/api/route-stops/search', 'post'],
      ['/api/route-stops/explore', 'post'],
      ['/api/traffic-reports', 'post'],
      ['/api/traffic-reports/analyze-image', 'post'],
      ['/api/traffic-reports/{id}/clearance', 'post'],
      ['/api/traffic-signs/along-route', 'post'],
      ['/api/traffic-signs', 'post'],
      ['/api/traffic-signs/{id}/delete', 'post'],
      ['/api/traffic-signs/{id}/report', 'post'],
    ];
    for (const [path, method] of memberOnly) {
      expect(operation(path!, method)?.security, path).toEqual([{ bearerAuth: [] }]);
    }
  });
});
