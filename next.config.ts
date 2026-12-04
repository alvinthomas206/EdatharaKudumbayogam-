import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));

const config: NextConfig = {
    turbopack: { root: projectRoot },
    outputFileTracingRoot: projectRoot,
    poweredByHeader: false,
    async headers() {
        return [
            {
                source: '/:path*',
                headers: [
                    { key: 'X-Content-Type-Options', value: 'nosniff' },
                    { key: 'X-Frame-Options', value: 'DENY' },
                    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
                    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
                    ...(process.env.NODE_ENV === 'production'
                        ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }]
                        : [])
                ]
            },
            { source: '/service-worker.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }
        ];
    }
};

export default config;
