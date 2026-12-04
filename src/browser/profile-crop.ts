import { translate } from './family-language.js';

const photoTypes = ['image/jpeg', 'image/png', 'image/webp'];

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
    const item = document.createElement(tag);
    item.textContent = text;
    return item;
}

export async function cropProfilePhoto(file: File): Promise<string | null> {
    if (!photoTypes.includes(file.type) || file.size > 10 * 1024 * 1024) {
        throw new Error(translate('signupPhotoError'));
    }
    const bitmap = await createImageBitmap(file);
    const dialog = element('dialog');
    dialog.className = 'profile-crop';
    dialog.setAttribute('aria-labelledby', 'profile-crop-title');
    const title = element('h2', translate('cropTitle'));
    title.id = 'profile-crop-title';
    const help = element('p', translate('cropHelp'));
    help.id = 'profile-crop-help';
    dialog.setAttribute('aria-describedby', help.id);
    const canvas = element('canvas');
    const edge = Math.min(240, bitmap.width, bitmap.height);
    canvas.width = canvas.height = edge;
    canvas.setAttribute('aria-label', translate('cropTitle'));
    const context = canvas.getContext('2d');
    if (!context) {
        bitmap.close();
        throw new Error(translate('signupPhotoError'));
    }

    function slider(key: string, min: number, max: number, value: number) {
        const label = element('label', translate(key));
        const input = element('input');
        input.type = 'range';
        input.min = String(min);
        input.max = String(max);
        input.value = String(value);
        input.addEventListener('input', draw);
        label.append(input);
        dialog.append(label);
        return input;
    }

    dialog.append(title, help, canvas);
    const zoom = slider('cropZoom', 100, 300, 100);
    const horizontal = slider('cropHorizontal', 0, 100, 50);
    const vertical = slider('cropVertical', 0, 100, 50);

    function draw() {
        const size = Math.min(bitmap.width, bitmap.height) * 100 / zoom.valueAsNumber;
        const x = (bitmap.width - size) * horizontal.valueAsNumber / 100;
        const y = (bitmap.height - size) * vertical.valueAsNumber / 100;
        context!.fillStyle = '#fff';
        context!.fillRect(0, 0, edge, edge);
        context!.drawImage(bitmap, x, y, size, size, 0, 0, edge, edge);
    }

    const actions = element('div');
    actions.className = 'profile-crop-actions';
    const cancel = element('button', translate('cropCancel'));
    const accept = element('button', translate('cropUse'));
    actions.append(cancel, accept);
    dialog.append(actions);

    try {
        draw();
        document.body.append(dialog);
        dialog.showModal();
        const confirmed = await new Promise<boolean>(resolve => {
            cancel.addEventListener('click', () => dialog.close('cancel'));
            accept.addEventListener('click', () => dialog.close('crop'));
            dialog.addEventListener('close', () => resolve(dialog.returnValue === 'crop'), { once: true });
        });
        return confirmed ? canvas.toDataURL('image/jpeg', 0.75) : null;
    } finally {
        dialog.remove();
        bitmap.close();
    }
}
