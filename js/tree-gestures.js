const position = (event) => ({ x: event.clientX, y: event.clientY });
const threshold = 6;

export function enableTreeGestures(viewport, currentZoom, setZoom, minZoom, maxZoom) {
    const pointers = new Map();
    let pinch;
    let dragging = false;
    let suppressClick = false;

    function gesture() {
        const [a, b] = pointers.values();
        return { distance: Math.hypot(a.x - b.x, a.y - b.y),
            center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
    }

    function startPan() {
        suppressClick = dragging = true;
        viewport.dataset.panning = '';
        for (const id of pointers.keys()) viewport.setPointerCapture(id);
    }

    let wheelZoom;
    let lastWheelTime = -Infinity;
    viewport.addEventListener('wheel', (event) => {
        if (!event.deltaY || (!event.ctrlKey && Math.abs(event.deltaX) > Math.abs(event.deltaY))) return;
        event.preventDefault();
        const now = performance.now();
        const zoom = currentZoom();
        if (now - lastWheelTime > 150 || Math.abs(zoom - wheelZoom) > 1) wheelZoom = zoom;
        const delta = event.deltaY * (event.deltaMode === 1 ? .05 : event.deltaMode === 2 ? 1 : .002);
        wheelZoom = Math.max(minZoom, Math.min(maxZoom, wheelZoom * 2 ** (-delta * (event.ctrlKey ? 10 : 1))));
        lastWheelTime = now;
        setZoom(wheelZoom, position(event));
    }, { passive: false });

    viewport.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || pointers.size >= 2 ||
            (pointers.size && event.pointerType !== 'touch')) return;
        if (!pointers.size) suppressClick = false;
        pointers.set(event.pointerId, position(event));
        if (pointers.size === 2) {
            const { distance, center } = gesture();
            pinch = { distance: Math.max(1, distance), center, zoom: currentZoom() };
            startPan();
        }
    });

    viewport.addEventListener('pointermove', (event) => {
        const before = pointers.get(event.pointerId);
        if (!before) return;
        const after = position(event);
        if (pinch) {
            pointers.set(event.pointerId, after);
            const { distance, center } = gesture();
            setZoom(pinch.zoom * distance / pinch.distance, pinch.center, center);
            pinch.center = center;
            return;
        }
        const dx = before.x - after.x;
        const dy = before.y - after.y;
        if (!dragging && Math.hypot(dx, dy) < threshold) return;
        if (!dragging) startPan();
        viewport.scrollBy(dx, dy);
        pointers.set(event.pointerId, after);
    });

    function finish(event) {
        if (!pointers.delete(event.pointerId)) return;
        pinch = undefined;
        if (!pointers.size) {
            dragging = false;
            delete viewport.dataset.panning;
        }
    }

    viewport.addEventListener('pointerup', finish);
    viewport.addEventListener('pointercancel', finish);
    viewport.addEventListener('lostpointercapture', (event) => {
        if (event.target === viewport) finish(event);
    });
    viewport.addEventListener('pointerleave', (event) => {
        if (!dragging && event.pointerType === 'mouse') finish(event);
    });
    viewport.addEventListener('dragstart', (event) => event.preventDefault());
    viewport.addEventListener('click', (event) => {
        if (!suppressClick || !event.detail) return;
        event.preventDefault();
        event.stopPropagation();
    }, true);
}
