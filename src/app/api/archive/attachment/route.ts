import { archiveAttachment } from '../../../../server/archive-attachment';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export const GET = archiveAttachment;
export const POST = archiveAttachment;
export const DELETE = archiveAttachment;
