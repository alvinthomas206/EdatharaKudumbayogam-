import { contactConfigured, sendContact } from '../../../server/contact';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET() {
    const available = contactConfigured();
    const legacy = !available && process.env.CONTACT_ALLOW_LEGACY_DIRECT === 'true';
    return Response.json({ mode: available ? 'secure' : legacy ? 'legacy' : 'unavailable' },
        { headers: { 'Cache-Control': 'no-store' } });
}

export const POST = sendContact;
