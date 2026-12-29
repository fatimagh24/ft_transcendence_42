import Select from './Select';
import { getTimeFormat, formatHoursMinutes, pad } from '../../utils/formatTime';

// The value stays 24-hour ("18:05") whatever the display preference is —
// only the label changes, so nothing downstream has to parse "6 PM".
//
// `duration` mode never applies the 12h preference: 11:00 as a LENGTH means
// eleven hours, and rendering it as "11 PM" would be plainly wrong.
const hourOptions = (mode) =>
  Array.from({ length: 24 }, (_, h) => ({
    value: pad(h),
    label: mode === 'duration' || getTimeFormat() === '24h'
      ? pad(h)
      : formatHoursMinutes(h, 0, { omitZeroMinutes: true })
  }));

/**
 * TimeField
 *
 * Two app dropdowns for an "HH:MM" value — used for quiet hours and for a
 * custom pause duration. `<input type="time">` opens the browser's own picker,
 * which looks nothing like the rest of the app and differs on every platform.
 *
 * The range is 00:00–23:59 by construction: hours stop at 23, minutes at 59,
 * so a custom duration can never exceed 23:59.
 *
 * Props:
 * - value       - "HH:MM" (anything unparseable falls back to 00:00)
 * - onChange("HH:MM")
 * - minuteStep  - 1 | 5 | 15 … (default 5)
 * - mode        - 'clock' (a time of day, follows the 12h/24h preference)
 *                 'duration' (a length, always 00–23 : 00–59)
 * - ariaLabel
 */
export default function TimeField({
  value = '00:00',
  onChange,
  minuteStep = 5,
  mode = 'clock',
  ariaLabel = 'Time'
}) {
  const [rawHour, rawMinute] = String(value).split(':');
  const hour = pad(Math.min(23, Math.max(0, Number(rawHour) || 0)));
  const minuteNum = Math.min(59, Math.max(0, Number(rawMinute) || 0));

  const minutes = Array.from({ length: Math.ceil(60 / minuteStep) }, (_, i) => {
    const m = Math.min(59, i * minuteStep);
    return { value: pad(m), label: pad(m) };
  });

  // Keep a value that is not on the step grid selectable rather than silently
  // snapping it to something the user did not choose.
  const minute = pad(minuteNum);
  if (!minutes.some((m) => m.value === minute)) {
    minutes.push({ value: minute, label: minute });
    minutes.sort((a, b) => Number(a.value) - Number(b.value));
  }

  return (
    <div className="inline-flex items-center gap-1.5" role="group" aria-label={ariaLabel}>
      <Select
        value={hour}
        onChange={(h) => onChange?.(`${h}:${minute}`)}
        options={hourOptions(mode)}
        size="sm"
        align="left"
        ariaLabel={`${ariaLabel} — hours`}
        className="w-[86px]"
      />
      <span className="text-[var(--text-muted)] font-semibold">:</span>
      <Select
        value={minute}
        onChange={(m) => onChange?.(`${hour}:${m}`)}
        options={minutes}
        size="sm"
        align="left"
        ariaLabel={`${ariaLabel} — minutes`}
        className="w-[68px]"
      />
    </div>
  );
}
