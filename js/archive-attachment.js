const types = {
    pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    png: 'image/png', webp: 'image/webp', txt: 'text/plain'
};

export async function requestArchiveAttachment(auth, method, entry, file, { unused = false } = {}) {
    if (file?.size > 4 * 1024 * 1024) throw new Error('Choose an attachment no larger than 4 MB.');
    const user = auth.currentUser;
    if (!user) throw new Error('Sign in again to access archive attachments.');
    const headers = { Authorization: 'Bearer ' + await user.getIdToken() };
    if (user.uid !== auth.currentUser?.uid) throw new Error('Sign in again to access archive attachments.');
    if (file) {
        const extension = file.name.split('.').at(-1)?.toLowerCase();
        headers['Content-Type'] = file.type || (Object.hasOwn(types, extension) ? types[extension] : 'application/octet-stream');
        try { headers['X-Archive-Filename'] = encodeURIComponent(file.name); }
        catch { headers['X-Archive-Filename'] = ''; }
    }
    const options = new URLSearchParams({ entry });
    if (unused) options.set('unused', '1');
    const response = await fetch('/api/archive/attachment?' + options, { method, headers, body: file, cache: 'no-store' });
    if (response.ok && method === 'GET') return response.blob();
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'The archive attachment service is unavailable.');
    return data;
}
