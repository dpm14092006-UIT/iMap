import { Router } from 'express';
import { buildOpenApiSpec } from './openApiSpec.js';

/**
 * Swagger UI tải từ CDN, ghim phiên bản và kiểm tra SRI: không thêm dependency vào bundle
 * serverless, và trình duyệt từ chối file nếu CDN trả nội dung khác.
 */
const SWAGGER_UI = 'https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.36.0';
const CSS_SRI = 'sha384-z/AtSaOHGn5MJ5auAHXUypohywlIWLBZo1jeGmhdpVIbCnFhxAH92cwdV41oyINc';
const JS_SRI = 'sha384-fUpRgC19yPykTqzdrUbdAg8NTiu16NEKf9U12J+IJWCg8/1mEI8f2+PEIz60Wyd+';

const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>iMap API docs</title>
  <link rel="stylesheet" href="${SWAGGER_UI}/swagger-ui.css" integrity="${CSS_SRI}" crossorigin="anonymous" />
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="${SWAGGER_UI}/swagger-ui-bundle.js" integrity="${JS_SRI}" crossorigin="anonymous"></script>
  <script>
    window.ui = SwaggerUIBundle({
      url: '/api/docs/openapi.json',
      dom_id: '#swagger-ui',
      deepLinking: true,
      docExpansion: 'list',
      tryItOutEnabled: true,
      persistAuthorization: false,
    });
  </script>
</body>
</html>`;

/** GET /api/docs (giao diện) và GET /api/docs/openapi.json (tài liệu máy đọc). */
export function createDocsRouter(): Router {
  const router = Router();
  const spec = buildOpenApiSpec(); // dựng một lần khi khởi động
  router.get('/openapi.json', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json(spec);
  });
  router.get('/', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.type('html').send(html);
  });
  return router;
}
