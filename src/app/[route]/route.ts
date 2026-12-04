import { legacyPage } from '../../legacy/response';
import { pageForRoute, routeNames } from '../../legacy/routes';

export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
    return routeNames.map((route) => ({ route }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ route: string }> }): Promise<Response> {
    const { route } = await params;
    const file = pageForRoute(route);
    return file ? legacyPage(file) : new Response(null, { status: 404 });
}
