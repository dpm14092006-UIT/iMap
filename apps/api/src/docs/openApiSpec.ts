import {
  alongRoutePoiRequestSchema,
  clearanceSchema,
  compareRoutesRequestSchema,
  explorePlacesRequestSchema,
  optimizeRouteRequestSchema,
  pathfindingRequestSchema,
  rerouteRequestSchema,
  routeRequestSchema,
  routeStopRequestSchema,
  trafficReportInputSchema,
  trafficSignInputSchema,
  trafficSignsAlongRouteSchema,
} from '@routetwin/shared';
import { z } from 'zod';

/**
 * Tài liệu OpenAPI 3.1 cho trang /api/docs (Swagger UI).
 *
 * Body của các request POST được sinh thẳng từ Zod schema trong `@routetwin/shared`,
 * tức đúng schema mà controller dùng để validate. Nhờ vậy tài liệu không lệch khỏi code.
 * Query string và mô tả response viết tay vì chúng ngắn và không có schema dùng chung.
 */

type JsonObject = Record<string, unknown>;

/** Zod → JSON Schema (phía input: trường có default thì không bắt buộc). */
function jsonSchema(schema: z.ZodType): JsonObject {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' });
  return rest;
}

/** Request body JSON kèm ví dụ để nút "Try it out" chạy được ngay. */
function jsonBody(schema: z.ZodType, example: unknown): JsonObject {
  return { required: true, content: { 'application/json': { schema: jsonSchema(schema), example } } };
}

function query(name: string, schema: JsonObject, description: string, required = false): JsonObject {
  return { name, in: 'query', required, schema, description };
}

function pathId(description: string): JsonObject {
  return { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' }, description };
}

/** Response 200 dạng `{ data: ... }` (mọi endpoint thành công đều bọc trong `data`). */
function ok(description: string, status = '200'): JsonObject {
  return {
    [status]: {
      description,
      content: { 'application/json': { schema: { $ref: '#/components/schemas/DataEnvelope' } } },
    },
  };
}

const error = (description: string) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
});
const badRequest = { '400': error('Dữ liệu không hợp lệ (VALIDATION_ERROR), kèm chi tiết từng trường') };
const unauthorized = { '401': error('Thiếu hoặc sai access token Supabase') };
const rateLimited = { '429': error('Vượt giới hạn tốc độ (RATE_LIMITED); xem header Retry-After') };
const auth = [{ bearerAuth: [] }];

// Tọa độ mẫu ở Quận 1, TP.HCM: nằm trong vùng đồ thị OSM nên dùng được cho cả Dijkstra/A*.
const benThanh = { lat: 10.7725, lng: 106.698 };
const ducBa = { lat: 10.7798, lng: 106.699 };
const dinhDocLap = { lat: 10.777, lng: 106.6953 };
const nguyenHue = { lat: 10.774, lng: 106.7035 };

const latQuery = { type: 'number', minimum: -90, maximum: 90 };
const lngQuery = { type: 'number', minimum: -180, maximum: 180 };

const tags = [
  { name: 'Hệ thống', description: 'Tình trạng API và cấu hình công khai' },
  { name: 'Chỉ đường', description: 'Tìm đường (VietMap), tính lại tuyến, so sánh tuyến' },
  { name: 'Thuật toán', description: 'Dijkstra / A* tự cài đặt trên đồ thị OpenStreetMap Quận 1' },
  {
    name: 'Tối ưu hành trình',
    description: 'Sắp xếp thứ tự nhiều điểm dừng (Held–Karp, Nearest Neighbor + 2-opt)',
  },
  { name: 'Địa điểm', description: 'Tìm kiếm, gợi ý, đổi tọa độ ↔ địa chỉ, địa điểm quanh/dọc tuyến' },
  { name: 'Điểm dừng dọc tuyến', description: 'Gợi ý điểm ghé bằng ngôn ngữ tự nhiên (cần đăng nhập)' },
  { name: 'Giao thông', description: 'Báo cáo sự cố cộng đồng' },
  { name: 'Biển báo', description: 'Biển báo giao thông dọc tuyến' },
];

const paths: JsonObject = {
  '/api/health': {
    get: {
      tags: ['Hệ thống'],
      summary: 'Kiểm tra API và các dịch vụ đã cấu hình',
      responses: ok('API đang chạy; `configured` cho biết dịch vụ nào đã bật'),
    },
  },
  '/api/push/config': {
    get: {
      tags: ['Hệ thống'],
      summary: 'Khóa VAPID công khai để trình duyệt đăng ký Web Push',
      responses: ok('`{ enabled, publicKey }`'),
    },
  },

  '/api/routes/calculate': {
    post: {
      tags: ['Chỉ đường'],
      summary: 'Tìm đường qua 2–25 điểm theo thứ tự (VietMap Route v4)',
      description:
        '`alternatives: true` (chỉ với 2 điểm) trả thêm tuyến thay thế: tuyến mặc định, tránh trạm thu phí, tránh phà.',
      requestBody: jsonBody(routeRequestSchema, {
        points: [benThanh, ducBa],
        vehicle: 'motorcycle',
        objective: 'duration',
        alternatives: true,
      }),
      responses: {
        ...ok('Tuyến đường: khoảng cách, thời gian, tọa độ GeoJSON [lng, lat], hướng dẫn rẽ'),
        ...badRequest,
        ...rateLimited,
      },
    },
  },
  '/api/routes/reroute': {
    post: {
      tags: ['Chỉ đường'],
      summary: 'Tính lại tuyến từ vị trí hiện tại, tránh các sự cố chặn đường',
      requestBody: jsonBody(rerouteRequestSchema, {
        from: benThanh,
        stops: [ducBa],
        vehicle: 'motorcycle',
        avoid: [{ ...dinhDocLap, radiusMeters: 80 }],
      }),
      responses: {
        ...ok(
          '`{ route, strategy: direct|alternative|detour|unavoidable, blockedCount, candidatesChecked }`',
        ),
        ...badRequest,
        ...rateLimited,
      },
    },
  },
  '/api/routes/compare': {
    post: {
      tags: ['Chỉ đường'],
      summary: 'So sánh và giải thích các phương án tuyến theo ưu tiên người dùng',
      description:
        'Cần `snapshot` có chữ ký lấy từ trường `comparison` của `/api/routes/calculate` ' +
        '(gửi kèm `comparisonSessionId`). Token hết hạn sau 10 phút → HTTP 410.',
      requestBody: {
        required: true,
        content: { 'application/json': { schema: jsonSchema(compareRoutesRequestSchema) } },
      },
      responses: {
        ...ok('Phương án được chọn và lý do'),
        ...badRequest,
        '410': error('Snapshot hết hạn hoặc sai phiên'),
        ...rateLimited,
      },
    },
  },

  '/api/routes/algorithm': {
    post: {
      tags: ['Thuật toán'],
      summary: 'Chạy Dijkstra và/hoặc A* trên đồ thị OSM, trả số node đã duyệt và thời gian chạy',
      description:
        'Điểm đầu/cuối được "snap" vào node gần nhất; phải nằm trong vùng phủ (xem `/api/routes/algorithm/graph`).',
      requestBody: jsonBody(pathfindingRequestSchema, {
        from: benThanh,
        to: ducBa,
        vehicle: 'motorcycle',
        objective: 'distance',
        algorithms: ['dijkstra', 'astar'],
      }),
      responses: {
        ...ok(
          '`{ snappedFrom, snappedTo, runs: [{ algorithm, distanceMeters, visitedNodes, runtimeMs, coordinates }] }`',
        ),
        ...badRequest,
      },
    },
  },
  '/api/routes/algorithm/graph': {
    get: {
      tags: ['Thuật toán'],
      summary: 'Vùng phủ và kích thước đồ thị đường (số node, số cạnh)',
      responses: ok('`{ coverage: { south, west, north, east }, nodeCount, edgeCount, attribution }`'),
    },
  },

  '/api/routes/optimize': {
    post: {
      tags: ['Tối ưu hành trình'],
      summary: 'Sắp xếp thứ tự điểm dừng ngắn nhất (điểm đầu cố định)',
      description:
        '`algorithm`: `exact` = Held–Karp (lời giải tối ưu), `heuristic` = Nearest Neighbor + 2-opt, ' +
        '`auto` = exact khi đủ ít điểm. Trả cả chi phí theo thứ tự ban đầu để so sánh.',
      requestBody: jsonBody(optimizeRouteRequestSchema, {
        points: [benThanh, ducBa, nguyenHue, dinhDocLap],
        vehicle: 'motorcycle',
        objective: 'duration',
        returnToStart: false,
        algorithm: 'auto',
      }),
      responses: {
        ...ok('`{ order, route, originalCost, optimizedCost, objective, algorithm }`'),
        ...badRequest,
        ...rateLimited,
      },
    },
  },

  '/api/places/suggest': {
    get: {
      tags: ['Địa điểm'],
      summary: 'Gợi ý địa điểm theo từ khóa',
      parameters: [
        query('q', { type: 'string', minLength: 2, maxLength: 120, example: 'Ben Thanh' }, 'Từ khóa', true),
        query(
          'kind',
          { type: 'string', enum: ['all', 'street'], default: 'all' },
          'Chỉ tìm tên đường khi là `street`',
        ),
        query('lat', latQuery, 'Vĩ độ vị trí ưu tiên (gửi kèm `lng`)'),
        query('lng', lngQuery, 'Kinh độ vị trí ưu tiên (gửi kèm `lat`)'),
      ],
      responses: { ...ok('Danh sách gợi ý'), ...badRequest, ...rateLimited },
    },
  },
  '/api/places/details': {
    get: {
      tags: ['Địa điểm'],
      summary: 'Lấy tọa độ chi tiết của một gợi ý',
      parameters: [
        query('id', { type: 'string', maxLength: 512 }, 'Mã tham chiếu lấy từ `/api/places/suggest`', true),
      ],
      responses: { ...ok('Địa điểm kèm tọa độ'), ...badRequest, ...rateLimited },
    },
  },
  '/api/places/reverse': {
    get: {
      tags: ['Địa điểm'],
      summary: 'Đổi tọa độ thành địa chỉ (khi bấm lên bản đồ)',
      parameters: [
        query('lat', { ...latQuery, example: benThanh.lat }, 'Vĩ độ', true),
        query('lng', { ...lngQuery, example: benThanh.lng }, 'Kinh độ', true),
      ],
      responses: { ...ok('Địa chỉ gần nhất'), ...badRequest, ...rateLimited },
    },
  },
  '/api/places/nearby': {
    get: {
      tags: ['Địa điểm'],
      summary: 'Địa điểm thật quanh một tâm (cần `query` hoặc `category`)',
      parameters: [
        query('lat', { ...latQuery, example: benThanh.lat }, 'Vĩ độ tâm', true),
        query('lng', { ...lngQuery, example: benThanh.lng }, 'Kinh độ tâm', true),
        query('query', { type: 'string', maxLength: 80 }, 'Từ khóa'),
        query(
          'category',
          {
            type: 'string',
            enum: [
              'restaurant',
              'cafe',
              'hotel',
              'attraction',
              'museum',
              'bus',
              'pharmacy',
              'atm',
              'fuel',
              'ev',
            ],
            example: 'cafe',
          },
          'Danh mục',
        ),
        query('radiusM', { type: 'integer', minimum: 250, maximum: 5000, default: 1500 }, 'Bán kính (mét)'),
        query('limit', { type: 'integer', minimum: 1, maximum: 20, default: 15 }, 'Số kết quả tối đa'),
      ],
      responses: { ...ok('Địa điểm xếp theo khoảng cách tới tâm'), ...badRequest, ...rateLimited },
    },
  },
  '/api/places/along-route': {
    post: {
      tags: ['Địa điểm'],
      summary: 'Địa điểm thật dọc một tuyến (`path` là [vĩ độ, kinh độ][])',
      requestBody: jsonBody(alongRoutePoiRequestSchema, {
        path: [
          [benThanh.lat, benThanh.lng],
          [ducBa.lat, ducBa.lng],
        ],
        category: 'cafe',
        radiusM: 500,
        limit: 10,
      }),
      responses: { ...ok('Địa điểm xếp theo vị trí dọc tuyến'), ...badRequest, ...rateLimited },
    },
  },

  '/api/route-stops/config': {
    get: {
      tags: ['Điểm dừng dọc tuyến'],
      summary: 'Cấu hình tính năng gợi ý điểm dừng',
      security: auth,
      responses: { ...ok('Cấu hình (AI có bật hay không...)'), ...unauthorized },
    },
  },
  '/api/route-stops/search': {
    post: {
      tags: ['Điểm dừng dọc tuyến'],
      summary: 'Tìm điểm ghé dọc tuyến theo câu tự nhiên ("quán cà phê, đi vòng không quá 1 km")',
      security: auth,
      requestBody: jsonBody(routeStopRequestSchema, {
        points: [benThanh, ducBa],
        vehicle: 'motorcycle',
        query: 'quán cà phê, đi vòng không quá 1 km',
      }),
      responses: {
        ...ok('Các ứng viên kèm quãng đường/thời gian đi thêm'),
        ...badRequest,
        ...unauthorized,
        ...rateLimited,
      },
    },
  },
  '/api/route-stops/explore': {
    post: {
      tags: ['Điểm dừng dọc tuyến'],
      summary: 'Khám phá địa điểm quanh một tâm hoặc dọc tuyến',
      security: auth,
      requestBody: jsonBody(explorePlacesRequestSchema, {
        query: 'quán phở',
        mode: 'nearby',
        center: benThanh,
        vehicle: 'motorcycle',
      }),
      responses: { ...ok('Danh sách địa điểm'), ...badRequest, ...unauthorized, ...rateLimited },
    },
  },

  '/api/traffic-reports': {
    get: {
      tags: ['Giao thông'],
      summary: 'Báo cáo sự cố còn hiệu lực trong khung bản đồ (tối đa 200)',
      parameters: boundsQuery(),
      responses: { ...ok('Danh sách báo cáo'), ...badRequest },
    },
    post: {
      tags: ['Giao thông'],
      summary: 'Gửi báo cáo sự cố',
      security: auth,
      requestBody: jsonBody(trafficReportInputSchema, {
        incidentType: 'traffic_jam',
        severity: 'medium',
        vehicleScope: 'both',
        ...benThanh,
        note: 'Kẹt xe trước chợ',
      }),
      responses: { ...ok('Báo cáo vừa tạo', '201'), ...badRequest, ...unauthorized },
    },
  },
  '/api/traffic-reports/geojson': {
    get: {
      tags: ['Giao thông'],
      summary: 'Như trên nhưng trả GeoJSON FeatureCollection',
      parameters: boundsQuery(),
      responses: { ...ok('GeoJSON (tọa độ [lng, lat])'), ...badRequest },
    },
  },
  '/api/traffic-reports/analyze-image': {
    post: {
      tags: ['Giao thông'],
      summary: 'AI (Gemini) đọc ảnh sự cố hoặc biển báo và gợi ý nội dung báo cáo',
      description: 'Ảnh JPG/PNG/WebP tối đa 5 MB; giới hạn 10 lượt/tài khoản/giờ.',
      security: auth,
      parameters: [
        query('task', { type: 'string', enum: ['incident', 'traffic_sign'] }, 'Loại phân tích', true),
      ],
      requestBody: {
        required: true,
        content: {
          'image/jpeg': { schema: { type: 'string', format: 'binary' } },
          'image/png': { schema: { type: 'string', format: 'binary' } },
          'image/webp': { schema: { type: 'string', format: 'binary' } },
        },
      },
      responses: {
        ...ok('Gợi ý từ AI để người dùng xem lại'),
        ...badRequest,
        ...unauthorized,
        ...rateLimited,
      },
    },
  },
  '/api/traffic-reports/{id}/clearance': {
    post: {
      tags: ['Giao thông'],
      summary: 'Xác nhận sự cố đã thông hay vẫn còn',
      security: auth,
      parameters: [pathId('Mã báo cáo')],
      requestBody: jsonBody(clearanceSchema, { state: 'clear' }),
      responses: { ...ok('Trạng thái mới của báo cáo'), ...badRequest, ...unauthorized },
    },
  },

  '/api/traffic-signs/along-route': {
    post: {
      tags: ['Biển báo'],
      summary: 'Biển báo dọc tuyến',
      security: auth,
      requestBody: jsonBody(trafficSignsAlongRouteSchema, {
        path: [
          [benThanh.lat, benThanh.lng],
          [ducBa.lat, ducBa.lng],
        ],
      }),
      responses: { ...ok('Danh sách biển báo'), ...badRequest, ...unauthorized, ...rateLimited },
    },
  },
  '/api/traffic-signs': {
    post: {
      tags: ['Biển báo'],
      summary: 'Thêm biển báo',
      security: auth,
      requestBody: {
        required: true,
        content: { 'application/json': { schema: jsonSchema(trafficSignInputSchema) } },
      },
      responses: { ...ok('Biển báo vừa tạo', '201'), ...badRequest, ...unauthorized },
    },
  },
  '/api/traffic-signs/{id}/delete': {
    post: {
      tags: ['Biển báo'],
      summary: 'Xóa biển báo của chính mình',
      security: auth,
      parameters: [pathId('Mã biển báo')],
      responses: { ...ok('`{ id }`'), ...badRequest, ...unauthorized },
    },
  },
  '/api/traffic-signs/{id}/report': {
    post: {
      tags: ['Biển báo'],
      summary: 'Báo biển báo sai',
      security: auth,
      parameters: [pathId('Mã biển báo')],
      responses: { ...ok('`{ id }`'), ...badRequest, ...unauthorized },
    },
  },
};

/** Khung bản đồ (mỗi chiều tối đa vài độ); mặc định là trung tâm TP.HCM. */
function boundsQuery(): JsonObject[] {
  return [
    query('minLat', { ...latQuery, example: 10.7 }, 'Vĩ độ nhỏ nhất', true),
    query('minLng', { ...lngQuery, example: 106.6 }, 'Kinh độ nhỏ nhất', true),
    query('maxLat', { ...latQuery, example: 10.85 }, 'Vĩ độ lớn nhất', true),
    query('maxLng', { ...lngQuery, example: 106.75 }, 'Kinh độ lớn nhất', true),
  ];
}

/** Tạo tài liệu OpenAPI. Server để "/" nên "Try it out" gọi đúng domain đang mở trang docs. */
export function buildOpenApiSpec(): JsonObject {
  return {
    openapi: '3.1.0',
    info: {
      title: 'iMap API',
      version: '1.0.0',
      description:
        'REST API của iMap: chỉ đường, thuật toán tìm đường, tối ưu hành trình, tìm địa điểm và báo cáo giao thông.\n\n' +
        'Mọi phản hồi thành công có dạng `{ "data": ... }`; lỗi có dạng `{ "error": { code, message, requestId } }`. ' +
        'Endpoint có ổ khóa cần access token Supabase: bấm **Authorize** và dán token.',
    },
    servers: [{ url: '/' }],
    tags,
    paths,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Access token Supabase của người dùng',
        },
      },
      schemas: {
        DataEnvelope: {
          type: 'object',
          properties: { data: { description: 'Kết quả (xem mô tả của từng endpoint)', example: {} } },
          required: ['data'],
        },
        Error: {
          type: 'object',
          properties: {
            error: {
              type: 'object',
              properties: {
                code: { type: 'string', example: 'VALIDATION_ERROR' },
                message: { type: 'string' },
                details: {},
                requestId: { type: 'string', format: 'uuid' },
              },
              required: ['code', 'message'],
            },
          },
          required: ['error'],
        },
      },
    },
  };
}
