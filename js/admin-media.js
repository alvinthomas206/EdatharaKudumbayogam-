export async function requestAdminMedia(auth, method, options, file) {
    if (file && file.size > 4 * 1024 * 1024) throw new Error('Choose a file no larger than 4 MB.');
    const user = auth.currentUser;
    if (!user) throw new Error('Sign in again to manage uploads.');
    const headers = { Authorization: 'Bearer ' + await user.getIdToken() };
    if (file) headers['Content-Type'] = file.type || 'application/octet-stream';
    const response = await fetch('/api/admin/media?' + new URLSearchParams(options), {
        method, headers, body: file, cache: 'no-store'
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'The secure upload service is unavailable.');
    return data;
}
