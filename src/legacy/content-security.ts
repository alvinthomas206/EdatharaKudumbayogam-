import { createHash } from 'node:crypto';
import { firebaseProject } from '../browser/firebase-project.ts';

const scriptTag = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;

function scriptHash(source: string): string {
    const digest = createHash('sha256').update(source).digest('base64');
    return "'sha256-" + digest + "'";
}

export function contentSecurityPolicy(html: string): string {
    // HTML input normalizes CRLF and CR to LF before script evaluation.
    const document = html.replace(/\r\n?/g, '\n');
    const scripts = [...document.matchAll(scriptTag)]
        .filter(([, attributes, source]) => source.trim() && !/\bsrc\s*=/i.test(attributes))
        .map(([, , source]) => scriptHash(source));
    const handlers = [...document.replace(scriptTag, '').matchAll(/\s+on[a-z]+=(?:"([^"]*)"|'([^']*)')/gi)]
        .map(([, doubleQuoted, singleQuoted]) => scriptHash(doubleQuoted ?? singleQuoted));
    const eventPolicy = handlers.length ? "'unsafe-hashes' " + [...new Set(handlers)].join(' ') : "'none'";

    return [
        "default-src 'none'",
        "base-uri 'none'",
        "object-src 'none'",
        "frame-ancestors 'none'",
        "form-action 'self'",
        ["script-src 'self' https://www.gstatic.com/recaptcha/ https://www.googletagmanager.com/gtag/js", ...new Set(scripts)].join(' '),
        'script-src-attr ' + eventPolicy,
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com",
        "font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com",
        "img-src 'self' https: data: blob:",
        "connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://firebasestorage.googleapis.com https://firebaseinstallations.googleapis.com https://firebase.googleapis.com https://www.google-analytics.com https://region1.google-analytics.com https://analytics.google.com https://stats.g.doubleclick.net",
        'frame-src https://' + firebaseProject.authDomain + ' https://www.google.com https://maps.google.com',
        "worker-src 'self'",
        "manifest-src 'self'"
    ].join('; ');
}
