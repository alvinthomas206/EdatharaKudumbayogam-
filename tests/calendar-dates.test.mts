import assert from 'node:assert/strict';
import { test } from 'node:test';
import { familyCalendarDate, nextOccurrence, validDate } from '../src/browser/calendar-dates.ts';

test('uses the family calendar day in India and handles today, future dates, and past one-off dates', () => {
    assert.equal(familyCalendarDate(new Date('2026-12-02T18:29:59Z')), '2026-12-02');
    assert.equal(familyCalendarDate(new Date('2026-12-02T18:30:00Z')), '2026-12-03');
    assert.equal(nextOccurrence('2026-12-03', false, '2026-12-03'), '2026-12-03');
    assert.equal(nextOccurrence('2026-12-02', false, '2026-12-03'), '');
    assert.equal(nextOccurrence('2026-12-04', false, '2026-12-03'), '2026-12-04');
});

test('repeats birthdays and shared occasions by month and day without a year', () => {
    assert.equal(nextOccurrence('1980-12-03', true, '2026-12-03'), '2026-12-03');
    assert.equal(nextOccurrence('12-02', true, '2026-12-03'), '2027-12-02');
    assert.equal(nextOccurrence('02-29', true, '2096-03-01'), '2104-02-29');
    assert.equal(nextOccurrence('02-30', true, '2026-12-03'), '');
    assert.equal(validDate('2025-02-29'), false);
});
