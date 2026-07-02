import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// Forbidden page shown at the dev-server root, mirroring the Laravel
// resources/views/forbidden.blade.php (and the NestJS GET / route in prod).
var FORBIDDEN_HTML = "<!DOCTYPE html>\n<html lang=\"en\">\n\n    <head>\n        <meta charset=\"UTF-8\">\n        <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n        <title>Access Restricted</title>\n        <meta name=\"robots\" content=\"noindex, nofollow\">\n        <meta name=\"googlebot\" content=\"noindex, nofollow\">\n        <meta name=\"bingbot\" content=\"noindex, nofollow\">\n        <meta name=\"yandexbot\" content=\"noindex, nofollow\">\n        <meta name=\"sitemap\" content=\"noindex, nofollow\">\n        <link rel=\"icon\" href=\"/logo.png\" type=\"image/png\">\n        <link rel=\"preconnect\" href=\"https://fonts.googleapis.com\">\n        <link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossorigin>\n        <link\n            href=\"https://fonts.googleapis.com/css2?family=Sofia+Sans+Condensed:ital,wght@0,1..1000;1,1..1000&display=swap\"\n            rel=\"stylesheet\">\n        <style>\n            * { margin: 0; padding: 0; box-sizing: border-box; }\n            body {\n                font-family: 'Sofia Sans Condensed', sans-serif;\n                background: linear-gradient(135deg, #000000 0%, #000000 100%);\n                min-height: 100vh; display: flex; align-items: center;\n                justify-content: center; color: #fff;\n            }\n            .container { text-align: center; padding: 40px; max-width: 600px; }\n            .lock-icon {\n                width: 120px; height: 120px; margin: 0 auto 30px;\n                background: rgba(255, 255, 255, 0.1); border-radius: 50%;\n                display: flex; align-items: center; justify-content: center;\n                backdrop-filter: blur(10px); border: 2px solid rgba(255, 255, 255, 0.2);\n                animation: pulse 2s ease-in-out infinite;\n            }\n            @keyframes pulse {\n                0%, 100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(255, 255, 255, 0.4); }\n                50% { transform: scale(1.05); box-shadow: 0 0 0 20px rgba(255, 255, 255, 0); }\n            }\n            .lock-icon svg { width: 60px; height: 60px; fill: #fff; }\n            .error-code {\n                font-size: 8rem; font-weight: 900; line-height: 1; margin-bottom: 20px;\n                opacity: 0.3; text-shadow: 3px 3px 6px rgba(0, 0, 0, 0.4);\n            }\n            p { font-size: 1.3rem; opacity: 0.95; line-height: 1.6; }\n            .description {\n                background: rgba(255, 255, 255, 0.1); padding: 25px; border-radius: 15px;\n                backdrop-filter: blur(10px); border: 1px solid rgba(255, 255, 255, 0.2); margin-top: 30px;\n            }\n            @media (max-width: 768px) { .error-code { font-size: 5rem; } p { font-size: 1rem; } }\n        </style>\n    </head>\n\n    <body>\n        <div class=\"container\">\n            <div class=\"lock-icon\">\n                <svg viewBox=\"0 0 24 24\" xmlns=\"http://www.w3.org/2000/svg\">\n                    <path d=\"M12 2C9.243 2 7 4.243 7 7v3H6c-1.103 0-2 .897-2 2v8c0 1.103.897 2 2 2h12c1.103 0 2-.897 2-2v-8c0-1.103-.897-2-2-2h-1V7c0-2.757-2.243-5-5-5zM9 7c0-1.654 1.346-3 3-3s3 1.346 3 3v3H9V7zm9 13H6v-8h12v8z\" />\n                    <circle cx=\"12\" cy=\"16\" r=\"1.5\" />\n                </svg>\n            </div>\n            <div class=\"error-code\">403</div>\n            <div class=\"description\">\n                <p>The page you're trying to access is restricted to authorized personnel only.</p>\n            </div>\n        </div>\n    </body>\n\n</html>";
// Dev-only: serve the forbidden page at "/" (like Laravel) and redirect
// "/admin" -> "/admin/" so Vite's base-URL guard page never shows and the SPA
// can load + redirect to login. In production the NestJS server handles both.
function devRootPages() {
    return {
        name: 'dev-root-pages',
        configureServer: function (server) {
            server.middlewares.use(function (req, res, next) {
                var url = (req.url || '').split('?')[0];
                if (url === '/') {
                    res.statusCode = 200;
                    res.setHeader('Content-Type', 'text/html; charset=UTF-8');
                    res.end(FORBIDDEN_HTML);
                    return;
                }
                if (url === '/admin') {
                    res.statusCode = 302;
                    res.setHeader('Location', '/admin/');
                    res.end();
                    return;
                }
                next();
            });
        },
    };
}
// The panel is served under /admin (both in dev and in the production build,
// which emits into ../backend/public). API calls are proxied to the NestJS
// backend during development.
export default defineConfig({
    base: '/admin/',
    plugins: [react(), devRootPages()],
    server: {
        port: 5173,
        proxy: {
            '/api': { target: 'http://localhost:3000', changeOrigin: true },
            '/admin-api': { target: 'http://localhost:3000', changeOrigin: true },
        },
    },
    build: {
        outDir: '../backend/public',
        emptyOutDir: true,
    },
});
