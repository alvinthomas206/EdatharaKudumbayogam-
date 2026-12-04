import { legacyPages, pageSecurityPolicies } from '../generated/pages';
import type { PageFile } from './routes';

export function legacyPage(file: PageFile): Response {
    return new Response(legacyPages[file], {
        headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Content-Security-Policy': pageSecurityPolicies[file]
        }
    });
}
