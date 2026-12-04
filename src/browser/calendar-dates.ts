const indiaDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
});

export function familyCalendarDate(value: Date): string {
    const date = indiaDate.formatToParts(value);
    return ['year', 'month', 'day'].map((type) => date.find((part) => part.type === type)?.value).join('-');
}

export function validDate(value: unknown): value is string {
    if (typeof value !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) || value.startsWith('0000')) return false;
    const parsed = new Date(value + 'T00:00:00Z');
    return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

export function nextOccurrence(savedDate: string, yearly: boolean, today: string): string {
    if (!yearly) return validDate(savedDate) && savedDate >= today ? savedDate : '';
    const monthDay = savedDate.slice(-5);
    if (!validDate('2000-' + monthDay)) return '';
    const year = Number(today.slice(0, 4));
    for (let offset = 0; offset <= 8; offset++) {
        const candidate = String(year + offset).padStart(4, '0') + '-' + monthDay;
        if (validDate(candidate) && candidate >= today) return candidate;
    }
    return '';
}
