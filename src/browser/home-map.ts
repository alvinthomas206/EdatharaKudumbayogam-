export function googleMapsHomeLink(value: unknown): string {
    if (typeof value !== 'string') return '';
    const link = value.trim();
    if (!link.startsWith('https://') || link.length > 1500 || /[\s\\]/.test(link)) return '';
    try {
        const url = new URL(link);
        if (!link.startsWith(url.origin + '/') || url.username || url.password || url.port) return '';
        const { hostname, pathname } = url;
        const token = /^[a-zA-Z0-9_-]+$/;
        if (hostname === 'maps.app.goo.gl') return token.test(pathname.slice(1)) ? link : '';
        if (hostname === 'goo.gl') return pathname.startsWith('/maps/') && token.test(pathname.slice(6)) ? link : '';
        if (hostname === 'maps.google.com' && pathname === '/' && (url.searchParams.has('q') || url.searchParams.has('ll'))) return link;
        if (['google.com', 'www.google.com', 'maps.google.com', 'google.co.in', 'www.google.co.in'].includes(hostname)
            && (pathname === '/maps' || pathname.startsWith('/maps/'))) return link;
    } catch {
        // The input is not a URL.
    }
    return '';
}

export function readHomeMapInput(input: HTMLInputElement, invalid: string): string | null {
    const raw = input.value.trim();
    const link = googleMapsHomeLink(raw);
    input.setCustomValidity(raw && !link ? invalid : '');
    return input.reportValidity() ? link : null;
}
