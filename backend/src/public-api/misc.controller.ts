import { Controller, Get, Header, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';

const FORBIDDEN_HTML = `<!DOCTYPE html>
<html lang="en">

    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Access Restricted</title>
        <meta name="robots" content="noindex, nofollow">
        <meta name="googlebot" content="noindex, nofollow">
        <meta name="bingbot" content="noindex, nofollow">
        <meta name="yandexbot" content="noindex, nofollow">
        <meta name="sitemap" content="noindex, nofollow">
        <link rel="icon" href="/logo.png" type="image/png">
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link
            href="https://fonts.googleapis.com/css2?family=Sofia+Sans+Condensed:ital,wght@0,1..1000;1,1..1000&display=swap"
            rel="stylesheet">
        <style>
            * {
                margin: 0;
                padding: 0;
                box-sizing: border-box;
            }

            body {
                font-family: 'Sofia Sans Condensed', sans-serif;
                background: linear-gradient(135deg, #000000 0%, #000000 100%);
                min-height: 100vh;
                display: flex;
                align-items: center;
                justify-content: center;
                color: #fff;
            }

            .container {
                text-align: center;
                padding: 40px;
                max-width: 600px;
            }

            .lock-icon {
                width: 120px;
                height: 120px;
                margin: 0 auto 30px;
                background: rgba(255, 255, 255, 0.1);
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                backdrop-filter: blur(10px);
                border: 2px solid rgba(255, 255, 255, 0.2);
                animation: pulse 2s ease-in-out infinite;
            }

            @keyframes pulse {

                0%,
                100% {
                    transform: scale(1);
                    box-shadow: 0 0 0 0 rgba(255, 255, 255, 0.4);
                }

                50% {
                    transform: scale(1.05);
                    box-shadow: 0 0 0 20px rgba(255, 255, 255, 0);
                }
            }

            .lock-icon svg {
                width: 60px;
                height: 60px;
                fill: #fff;
            }

            h1 {
                font-size: 3rem;
                font-weight: 700;
                margin-bottom: 20px;
                text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.3);
            }

            .error-code {
                font-size: 8rem;
                font-weight: 900;
                line-height: 1;
                margin-bottom: 20px;
                opacity: 0.3;
                text-shadow: 3px 3px 6px rgba(0, 0, 0, 0.4);
            }

            p {
                font-size: 1.3rem;
                opacity: 0.95;
                line-height: 1.6;
            }

            .description {
                background: rgba(255, 255, 255, 0.1);
                padding: 25px;
                border-radius: 15px;
                backdrop-filter: blur(10px);
                border: 1px solid rgba(255, 255, 255, 0.2);
                margin-top: 30px;
            }

            .admin-link {
                display: inline-block;
                margin-top: 30px;
                padding: 15px 40px;
                background: rgba(255, 255, 255, 0.2);
                color: #fff;
                text-decoration: none;
                border-radius: 50px;
                font-weight: 600;
                transition: all 0.3s ease;
                border: 2px solid rgba(255, 255, 255, 0.3);
                backdrop-filter: blur(10px);
            }

            .admin-link:hover {
                background: rgba(255, 255, 255, 0.3);
                transform: translateY(-2px);
                box-shadow: 0 10px 25px rgba(0, 0, 0, 0.2);
            }

            @media (max-width: 768px) {
                .error-code {
                    font-size: 5rem;
                }

                h1 {
                    font-size: 2rem;
                }

                p {
                    font-size: 1rem;
                }
            }
        </style>
    </head>

    <body>
        <div class="container">
            <div class="lock-icon">
                <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path
                        d="M12 2C9.243 2 7 4.243 7 7v3H6c-1.103 0-2 .897-2 2v8c0 1.103.897 2 2 2h12c1.103 0 2-.897 2-2v-8c0-1.103-.897-2-2-2h-1V7c0-2.757-2.243-5-5-5zM9 7c0-1.654 1.346-3 3-3s3 1.346 3 3v3H9V7zm9 13H6v-8h12v8z" />
                    <circle cx="12" cy="16" r="1.5" />
                </svg>
            </div>

            <div class="error-code">403</div>


            <div class="description">
                <p>The page you're trying to access is restricted to authorized personnel only.</p>
            </div>
        </div>
    </body>

</html>`;

@Controller()
export class MiscController {
  // GET / -> forbidden page (mirrors routes/web.php)
  @Get()
  @Header('Content-Type', 'text/html; charset=UTF-8')
  forbidden(): string {
    return FORBIDDEN_HTML;
  }

  // GET /up -> Laravel-style health check
  @Get('up')
  health(@Res({ passthrough: true }) res: FastifyReply): string {
    res.status(200);
    return 'OK';
  }
}
