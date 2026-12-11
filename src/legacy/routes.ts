export const pageTemplateDirectory = 'src/templates';

export const pageFiles = [
    'index.html', 'about.html', 'admin-dashboard.html', 'admin-login.html',
    'announcements.html', 'archive.html', 'chat.html', 'contact.html', 'directory.html',
    'donations.html', 'event-details.html', 'events.html', 'family-tree.html', 'family-tree-circular.html', 'gallery.html',
    'important-dates.html', 'launch.html', 'login.html', 'members.html', 'offline.html', 'privacy.html'
] as const;

export type PageFile = typeof pageFiles[number];

const pages = new Map<string, PageFile>();
for (const file of pageFiles) {
    pages.set(file, file);
    if (file !== 'index.html') pages.set(file.slice(0, -5), file);
}

export const routeNames = [...pages.keys()];

export function pageForRoute(route: string): PageFile | undefined {
    return pages.get(route);
}
