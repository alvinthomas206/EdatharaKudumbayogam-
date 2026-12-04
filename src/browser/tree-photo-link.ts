interface MemberRecord {
    id: string;
    data(): { uid?: string; requestedAt?: unknown; membershipStatus?: string };
}

export function legacyTreeAccountUid(matches: MemberRecord[] = []): string | null {
    if (matches.length !== 1) return null;
    const [record] = matches;
    const member = record.data();
    // Earlier approved accounts predate the verified-email index. New signups must verify.
    return member.membershipStatus === 'approved' && member.uid === record.id && member.requestedAt === undefined
        ? record.id : null;
}
