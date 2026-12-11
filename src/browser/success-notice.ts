import { translate } from './family-language.js';

const signupKey = 'edathara-signup-success';
let container: HTMLElement | undefined;
let hideNotice: (() => void) | undefined;

export function showSuccess(title: string, detail = '') {
    showNotice(title, detail, false);
}

export function showWarning(title: string, detail = '') {
    showNotice(title, detail, true);
}

function showNotice(title: string, detail: string, warning: boolean) {
    hideNotice?.();
    if (!container) {
        container = document.createElement('aside');
        container.className = 'success-notices';
        document.body.append(container);
    }

    const notice = document.createElement('div');
    notice.className = 'success-notice';
    notice.dataset.tone = warning ? 'warning' : 'success';
    const mark = document.createElement('span');
    mark.className = 'success-notice-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = warning ? '!' : '✓';
    const copy = document.createElement('div');
    copy.setAttribute('role', warning ? 'alert' : 'status');
    const heading = document.createElement('strong');
    const description = document.createElement('p');
    if (detail) copy.append(heading, description);
    else copy.append(heading);
    const close = document.createElement('button');
    close.type = 'button';
    close.setAttribute('aria-label', translate('dismissNotice'));
    close.textContent = '×';

    const dismiss = () => {
        window.clearTimeout(timer);
        notice.remove();
        hideNotice = undefined;
    };
    let timer = 0;
    function startTimer() {
        window.clearTimeout(timer);
        if (!notice.matches(':hover, :focus-within')) timer = window.setTimeout(dismiss, 8000);
    }
    hideNotice = dismiss;
    close.addEventListener('click', dismiss);
    notice.addEventListener('mouseenter', () => window.clearTimeout(timer));
    notice.addEventListener('focusin', () => window.clearTimeout(timer));
    notice.addEventListener('mouseleave', startTimer);
    notice.addEventListener('focusout', () => requestAnimationFrame(startTimer));
    notice.append(mark, copy, close);
    container.replaceChildren(notice);
    requestAnimationFrame(() => {
        if (!notice.isConnected) return;
        heading.textContent = title;
        description.textContent = detail;
        startTimer();
    });
}

export function queueSignupSuccess(uid: string): boolean {
    try {
        sessionStorage.setItem(signupKey, uid);
        return true;
    } catch {
        return false;
    }
}

export function showSignupSuccess() {
    showSuccess(translate('signupSucceeded'), translate('signupPending'));
}

export function consumeSignupSuccess(uid: string) {
    try {
        const queued = sessionStorage.getItem(signupKey);
        sessionStorage.removeItem(signupKey);
        if (queued === uid) showSignupSuccess();
    } catch {
        // Signing in still works when the browser blocks session storage.
    }
}
