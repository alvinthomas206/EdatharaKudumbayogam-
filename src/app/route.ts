import { legacyPage } from '../legacy/response';

export const dynamic = 'force-static';

export function GET(): Response {
    return legacyPage('index.html');
}
