import { format } from 'date-fns';
import { LEGACY_COLORS } from './constants';
import { snapToGrid } from './utils';
import type { TimeBlock } from '@/store/useCalendarStore';

function unescapeIcsText(raw: string): string {
  return raw
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function parseIcsDurationMinutes(dur: string): number | null {
  // Matches ISO 8601 durations like PT1H30M, PT45M, P1D
  const match = dur.trim().match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i);
  if (!match) return null;
  const days = Number(match[1] || 0);
  const hours = Number(match[2] || 0);
  const mins = Number(match[3] || 0);
  const secs = Number(match[4] || 0);
  const total = days * 1440 + hours * 60 + mins + Math.round(secs / 60);
  return total > 0 ? total : null;
}

function parseIcsDateTime(rawVal: string, isAllDayHint: boolean): {
  dateObj: Date;
  isAllDay: boolean;
} | null {
  const val = rawVal.trim();
  // Date-only: YYYYMMDD
  const dateOnly = val.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (dateOnly) {
    const [, y, m, d] = dateOnly;
    return {
      dateObj: new Date(Number(y), Number(m) - 1, Number(d), 9, 0, 0),
      isAllDay: true,
    };
  }

  // DateTime: YYYYMMDDTHHMMSS[Z]
  const dt = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i);
  if (!dt) return null;

  const [, y, m, d, hh, mm, ss = '00', z] = dt;
  if (z) {
    const utcDate = new Date(
      Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss))
    );
    return { dateObj: utcDate, isAllDay: isAllDayHint };
  }

  return {
    dateObj: new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss)),
    isAllDay: isAllDayHint,
  };
}

function pickColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return LEGACY_COLORS[hash % LEGACY_COLORS.length].value;
}

/**
 * Parses an RFC 5545 .ics string offline into TimeBlock drafts (without id).
 */
export function parseIcsToBlocks(icsContent: string): Omit<TimeBlock, 'id'>[] {
  // Unfold RFC 5545 continuation lines
  const unfolded = icsContent.replace(/\r?\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  const results: Omit<TimeBlock, 'id'>[] = [];
  let inEvent = false;
  let props: Record<string, { params: string; value: string }> = {};

  const flushEvent = () => {
    const status = props.STATUS?.value.toUpperCase();
    if (status === 'CANCELLED') return;

    const dtStartProp = props.DTSTART;
    if (!dtStartProp) return;

    const isAllDayHint = dtStartProp.params.toUpperCase().includes('VALUE=DATE');
    const startParsed = parseIcsDateTime(dtStartProp.value, isAllDayHint);
    if (!startParsed) return;

    const title = props.SUMMARY ? unescapeIcsText(props.SUMMARY.value) : 'Imported Event';
    if (!title) return;

    const description = props.DESCRIPTION ? unescapeIcsText(props.DESCRIPTION.value) : '';

    let durationMins = startParsed.isAllDay ? 60 : 30;
    if (props.DTEND) {
      const endParsed = parseIcsDateTime(props.DTEND.value, false);
      if (endParsed) {
        const diff = Math.round(
          (endParsed.dateObj.getTime() - startParsed.dateObj.getTime()) / 60000
        );
        if (startParsed.isAllDay) {
          durationMins = 60;
        } else if (diff > 0) {
          durationMins = diff;
        }
      }
    } else if (props.DURATION) {
      const parsedDur = parseIcsDurationMinutes(props.DURATION.value);
      if (parsedDur) durationMins = parsedDur;
    }

    const startMins = startParsed.dateObj.getHours() * 60 + startParsed.dateObj.getMinutes();
    const maxAllowedDur = Math.max(15, 24 * 60 - startMins);
    const snappedDuration = Math.min(maxAllowedDur, Math.max(15, Math.min(720, snapToGrid(durationMins))));

    const rawCats = props.CATEGORIES?.value
      ? props.CATEGORIES.value
          .split(',')
          .map((c) => unescapeIcsText(c).toLowerCase().replace(/\s+/g, '-'))
          .filter(Boolean)
          .map((c) => (c.startsWith('#') ? c : `#${c}`))
      : [];

    if (startParsed.isAllDay && !rawCats.includes('#all-day')) {
      rawCats.push('#all-day');
    }

    const colorSeed = rawCats[0] || title;

    results.push({
      title,
      description,
      color: pickColor(colorSeed),
      date: format(startParsed.dateObj, 'yyyy-MM-dd'),
      startTime: format(startParsed.dateObj, 'HH:mm'),
      duration: snappedDuration,
      tags: rawCats.length > 0 ? rawCats.slice(0, 4) : undefined,
    });
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.toUpperCase() === 'BEGIN:VEVENT') {
      inEvent = true;
      props = {};
      continue;
    }

    if (line.toUpperCase() === 'END:VEVENT') {
      if (inEvent) flushEvent();
      inEvent = false;
      props = {};
      continue;
    }

    if (!inEvent) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const keyPart = line.slice(0, colonIdx);
    const value = line.slice(colonIdx + 1);
    const semiIdx = keyPart.indexOf(';');
    const name = (semiIdx === -1 ? keyPart : keyPart.slice(0, semiIdx)).toUpperCase();
    const params = semiIdx === -1 ? '' : keyPart.slice(semiIdx + 1);

    props[name] = { params, value };
  }

  return results;
}
