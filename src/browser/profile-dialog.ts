import { googleMapsHomeLink } from './home-map.js';
import { safeProfilePhoto } from './profile-photo.js';
import { translate } from './family-language.js';

type ProfileValue = string | number | null | undefined;

interface ProfileCardPerson {
    name: string;
    nameMl?: string;
    isSelf?: boolean;
    branch?: string;
    generation?: ProfileValue;
    photo?: unknown;
    phone?: unknown;
    email?: unknown;
    dob?: ProfileValue;
    maritalStatus?: ProfileValue;
    bloodGroup?: ProfileValue;
    occupation?: ProfileValue;
    address?: ProfileValue;
    homeMapUrl?: unknown;
    hometown?: ProfileValue;
    country?: unknown;
    about?: ProfileValue;
}

interface ProfileCardOptions {
    opener?: HTMLElement | (() => HTMLElement | null | undefined);
    generation?: ProfileValue;
    relations?: (HTMLElement | null | undefined)[];
    back?: boolean;
    returnTo?: HTMLElement;
}

function node<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, className: string, text: ProfileValue = ''): HTMLElementTagNameMap[Tag] {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = String(text ?? '');
    return element;
}

function icon(name: string) {
    const glyph = node('i', 'fa-solid fa-' + name);
    glyph.setAttribute('aria-hidden', 'true');
    return glyph;
}

function titled(tag: keyof HTMLElementTagNameMap, title: string, glyph: string) {
    const heading = node(tag, '');
    heading.append(icon(glyph), document.createTextNode(title));
    return heading;
}

function detailPanel(title: string, glyph: string, items: [string, ProfileValue | HTMLElement, string, string][]) {
    const visible = items.filter(([, value]) => value);
    if (!visible.length) return null;
    const panel = node('section', 'member-card-panel');
    panel.append(titled('h3', title, glyph));
    const details = node('dl', '');
    for (const [label, value, symbol, tone] of visible) {
        const row = node('div', 'member-card-detail');
        const term = node('dt', '');
        const badge = node('span', 'member-card-symbol ' + tone);
        badge.append(icon(symbol));
        term.append(badge, document.createTextNode(label));
        const description = node('dd', '');
        if (value instanceof HTMLElement) description.append(value);
        else description.textContent = String(value ?? '');
        row.append(term, description);
        details.append(row);
    }
    panel.append(details);
    return panel;
}

function contactLink(label: string, style: string, glyph: string, href: string) {
    const link = node('a', 'member-card-contact ' + style);
    link.href = href;
    link.title = label;
    link.setAttribute('aria-label', label);
    link.append(icon(glyph));
    return link;
}

let dialog: HTMLDialogElement | undefined;
let returnFocus: (() => HTMLElement | null | undefined) | null = null;
const history: { card: Element; trigger?: HTMLElement; scroll: number }[] = [];

export function activeProfileCard() {
    return dialog?.open ? dialog.firstElementChild : null;
}

export function resetProfileCard() {
    if (dialog?.open) dialog.close();
    dialog?.replaceChildren();
    returnFocus = null;
    history.length = 0;
}

function goBack() {
    const previous = history.pop();
    if (!previous || !dialog) return;
    dialog.replaceChildren(previous.card);
    const focus = previous.trigger || previous.card.querySelector<HTMLElement>('.member-card-close');
    focus?.focus({ preventScroll: true });
    dialog.scrollTop = previous.scroll;
}

export function showProfileCard(person: ProfileCardPerson, { opener, generation, relations = [], back = false, returnTo }: ProfileCardOptions = {}) {
    if (!dialog) {
        dialog = node('dialog', 'member-card-dialog');
        dialog.setAttribute('aria-labelledby', 'member-card-name');
        dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog?.close(); });
        dialog.addEventListener('close', () => {
            if (!dialog || dialog.open) return;
            const opener = returnFocus?.();
            returnFocus = null;
            history.length = 0;
            dialog.replaceChildren();
            opener?.focus({ preventScroll: true });
        });
        document.body.append(dialog);
    }
    if (!dialog.open) returnFocus = typeof opener === 'function' ? opener : () => opener;
    const previous = activeProfileCard();
    if (back && previous) history.push({ card: previous, trigger: returnTo, scroll: dialog.scrollTop });
    else history.length = 0;

    const shell = node('article', 'member-card');
    const banner = node('div', 'member-card-banner');
    if (history.length) {
        const previousProfile = node('button', 'member-card-back', '← Back');
        previousProfile.type = 'button';
        previousProfile.setAttribute('aria-label', 'Back to previous profile');
        previousProfile.addEventListener('click', goBack);
        banner.append(previousProfile);
    }
    const close = node('button', 'member-card-close', '×');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close profile');
    close.addEventListener('click', () => dialog?.close());
    banner.append(close);

    const body = node('div', 'member-card-body');
    const intro = node('header', 'member-card-intro');
    const avatar = node('div', 'member-card-avatar');
    const source = safeProfilePhoto(person.photo);
    if (source) {
        const image = node('img', '');
        image.alt = '';
        image.referrerPolicy = 'no-referrer';
        image.src = source;
        avatar.append(image);
    } else {
        avatar.textContent = person.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('');
        avatar.setAttribute('aria-hidden', 'true');
    }
    const identity = node('div', 'member-card-identity');
    const heading = node('h2', '', person.name);
    heading.id = 'member-card-name';
    if (person.isSelf) heading.append(' ', node('span', 'self-badge', translate('treeYou')));
    identity.append(heading);
    if (person.nameMl && person.nameMl !== person.name) identity.append(node('p', '', person.nameMl));
    const tags = node('div', 'member-card-tags');
    if (generation || person.generation) tags.append(node('span', '', generation || person.generation));
    if (person.branch) {
        const branch = node('span', 'member-card-branch');
        branch.append(icon('sitemap'), document.createTextNode(person.branch));
        tags.append(branch);
    }
    identity.append(tags);
    intro.append(avatar, identity);
    const contacts = node('div', 'member-card-contacts');
    const phone = String(person.phone ?? '').replace(/[^0-9+]/g, '');
    if (/^\+?\d{6,16}$/.test(phone)) {
        contacts.append(contactLink('Call ' + person.name, 'member-card-call', 'phone', 'tel:' + phone));
    }
    const email = String(person.email ?? '').trim();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        contacts.append(contactLink('Email ' + person.name, 'member-card-email', 'envelope', 'mailto:' + encodeURIComponent(email).replace('%40', '@')));
    }
    if (contacts.childElementCount) intro.append(contacts);
    body.append(intro);

    const mapUrl = googleMapsHomeLink(person.homeMapUrl);
    const mapLink = mapUrl ? node('a', 'member-card-map', translate('openHomeMap')) : null;
    if (mapLink) {
        mapLink.href = mapUrl;
        mapLink.target = '_blank';
        mapLink.rel = 'noopener noreferrer';
    }
    const panels = node('div', 'member-card-panels');
    for (const panel of [
        detailPanel('Personal details', 'id-card', [
            ['Date of birth', person.dob, 'cake-candles', 'gold'],
            ['Marital status', person.maritalStatus, 'heart', 'rose'],
            ['Blood group', person.bloodGroup, 'droplet', 'blue']
        ]),
        detailPanel(person.occupation || person.address || person.hometown ? 'Professional' : 'Location', 'briefcase', [
            ['Occupation', person.occupation, 'laptop-code', 'maroon'],
            ['Location', person.address || person.hometown, 'building', 'slate'],
            [translate('homeMapLabel'), mapLink, 'location-dot', 'maroon'],
            ['Country', typeof person.country === 'string' ? person.country.trim() : '', 'globe', 'slate']
        ])
    ]) if (panel) panels.append(panel);
    if (panels.childElementCount) body.append(panels);

    if (person.about) {
        const about = node('section', 'member-card-about');
        about.append(titled('h3', 'About', 'quote-left'), node('p', '', person.about));
        body.append(about);
    }
    for (const section of relations) if (section) body.append(section);
    shell.append(banner, body);
    dialog.replaceChildren(shell);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    close.focus({ preventScroll: true });
}
