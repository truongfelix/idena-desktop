/* eslint-disable react/prop-types */
import * as React from 'react'
import {Checkbox, Flex, Stack, Text, Wrap} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {
  FormControlWithLabel,
  Input,
  Select,
} from '../../shared/components/components'
import {nextRuns, runTime} from './calendar'

// The fields of an agent "On a calendar" (B-328), set as one sets a meeting: its first day (the time is the
// schedule's "At" beside it), how it repeats, when it ends, what a missed run does, and its next three runs.

/** A new calendar: from today, every week on today's weekday, catching up a run missed by less than a day. */
export function newCalendar(now = Date.now()) {
  const date = new Date(now)
  return {
    date: dateText(date),
    unit: 'week',
    every: 1,
    days: [date.getDay()],
    monthBy: 'date',
    end: 'never',
    endDate: '',
    count: 10,
    missed: 'catchUp',
    catchUpHours: 24,
    since: now,
  }
}

/** The weekday (0 = Sunday) of a date as the date field writes it. */
const weekdayOf = (date) => {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(year, month - 1, day).getDay()
}

/**
 * The agent `a` with its calendar changed (stamped by the schedule's section: calendar.js stamped). `change` is the
 * fields, or a function of the calendar as saved then (a change still queued is not undone).
 */
export function withCalendar(a, change, now) {
  const calendar = a.schedule.calendar || newCalendar(now)
  return {
    ...a,
    schedule: {
      ...a.schedule,
      calendar: {
        ...calendar,
        ...(typeof change === 'function' ? change(calendar) : change),
      },
    },
  }
}

/** A date the date field gives once it is whole: a year of four digits from 1000 (while a year is typed, the field
 * gives 0002-…, 0020-…). */
export const wholeDate = (date) => /^[1-9]\d{3}-\d{2}-\d{2}$/u.test(date || '')

/**
 * A calendar after the first day moved to `date`: a week's days follow it (the old first day's weekday is replaced
 * by the new one's, the other days stay), and an end date before it moves to it.
 */
export function movedTo(calendar, date) {
  const day = weekdayOf(date)
  const old = wholeDate(calendar.date) ? weekdayOf(calendar.date) : null
  const days = [
    ...new Set([...calendar.days.filter((one) => one !== old), day]),
  ].sort((a, b) => a - b)
  return {
    date,
    days,
    ...(calendar.endDate && calendar.endDate < date ? {endDate: date} : {}),
  }
}

/** A local date as the date field writes it (YYYY-MM-DD). */
export function dateText(date) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}`
}

/** A whole number from `min` to `max` in a field, or null. */
const wholeIn = (text, min, max) => {
  const n = Number(text)
  return String(text).trim() && Number.isInteger(n) && n >= min && n <= max
    ? n
    : null
}

/** A number field saved when it loses the focus or on Enter; a value out of its range is put back. */
function NumberField({value, min, max, label, onSave, w = '80px'}) {
  const [draft, setDraft] = React.useState(String(value))
  React.useEffect(() => setDraft(String(value)), [value])
  const save = () => {
    const next = wholeIn(draft, min, max)
    if (next === null) setDraft(String(value))
    else if (next !== value) onSave(next)
  }
  return (
    <Input
      type="number"
      w={w}
      min={min}
      max={max}
      step={1}
      aria-label={label}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={save}
      // Enter leaves the field, whose blur saves: one save, not two.
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  )
}

/**
 * A date field saved when it loses the focus (Enter leaves it), as a number field: the dates it gives while a part
 * is typed (0002-…, a month on its first digit) are never saved. Only a whole date is; `onSave` returns false to
 * refuse it, and the field then shows the saved date again. A date picked in its calendar is saved when the person
 * goes on (a click elsewhere leaves the field).
 */
function DateField({value, label, onSave, min}) {
  const [draft, setDraft] = React.useState(value)
  React.useEffect(() => setDraft(value), [value])
  const save = () => {
    if (draft === value) return
    if (!wholeDate(draft) || onSave(draft) === false) setDraft(value)
  }
  // The page left while the field holds a picked date (no blur comes then): saved as it goes.
  const latest = React.useRef(null)
  React.useEffect(() => {
    latest.current = {draft, value, onSave}
  })
  React.useEffect(
    () => () => {
      const last = latest.current
      if (last && last.draft !== last.value && wholeDate(last.draft))
        last.onSave(last.draft)
    },
    []
  )
  return (
    <Input
      type="date"
      w="180px"
      aria-label={label}
      min={min}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={save}
      // Enter leaves the field, whose blur saves: one save, not two.
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  )
}

/** The days of the week from Monday, each with its short name in the app's language. */
function weekDays(language) {
  // 2026-11-30 is a Monday.
  return [1, 2, 3, 4, 5, 6, 0].map((day) => ({
    day,
    name: new Date(2026, 10, 29 + (day || 7)).toLocaleDateString(
      language || [],
      {weekday: 'short'}
    ),
  }))
}

/** "the first Monday" … "the last Friday" of the first day's month, as a month's run on its weekday falls. */
function weekdayOfMonth(date, language, t) {
  const [year, month, day] = date.split('-').map(Number)
  const weekday = new Date(year, month - 1, day).toLocaleDateString(
    language || [],
    {weekday: 'long'}
  )
  const nth = Math.ceil(day / 7)
  return [
    t('On the first {{weekday}}', {weekday}),
    t('On the second {{weekday}}', {weekday}),
    t('On the third {{weekday}}', {weekday}),
    t('On the fourth {{weekday}}', {weekday}),
    t('On the last {{weekday}}', {weekday}),
  ][nth - 1]
}

export function CalendarFields({schedule, onChange}) {
  const {t, i18n} = useTranslation()
  const calendar = schedule.calendar || newCalendar()
  const set = (change) => onChange((a) => withCalendar(a, change, Date.now()))
  const units = {
    hour: t('hours'),
    day: t('days'),
    week: t('weeks'),
    month: t('months'),
  }
  const [, , dayOfMonth] = calendar.date.split('-').map(Number)
  const next = nextRuns(schedule, Date.now(), 3)
  // Shown in days when it is whole days, until the person picks hours.
  const [catchUpUnit, setCatchUpUnit] = React.useState(
    calendar.catchUpHours % 24 === 0 ? 'day' : 'hour'
  )
  const catchUpInDays = catchUpUnit === 'day'
  return (
    <Stack spacing={4}>
      <Flex gap={4} wrap="wrap" align="flex-end">
        <FormControlWithLabel label={t('First run on')}>
          <DateField
            value={calendar.date}
            label={t('First run on')}
            onSave={(date) => set((saved) => movedTo(saved, date))}
          />
        </FormControlWithLabel>
        <FormControlWithLabel label={t('Repeats')} flex="1 1 200px">
          <Select
            value={calendar.unit}
            onChange={(e) => set({unit: e.target.value})}
          >
            <option value="once">
              {t('Never: one run', {nsSeparator: '!!'})}
            </option>
            <option value="hour">{t('Every N hours')}</option>
            <option value="day">{t('Every day')}</option>
            <option value="week">{t('Every week')}</option>
            <option value="month">{t('Every month')}</option>
          </Select>
        </FormControlWithLabel>
      </Flex>

      {calendar.unit !== 'once' && (
        <Flex align="center" gap={2}>
          <Text>{t('Every')}</Text>
          <NumberField
            value={calendar.every}
            min={1}
            max={999}
            label={t('Every')}
            onSave={(every) => set({every})}
          />
          <Text>{units[calendar.unit]}</Text>
        </Flex>
      )}

      {calendar.unit === 'week' && (
        <Wrap spacing={4}>
          {weekDays(i18n.language).map(({day, name}) => (
            <Checkbox
              key={day}
              isChecked={calendar.days.includes(day)}
              // Its last day stays: a week with no day would run on none.
              isDisabled={
                calendar.days.length === 1 && calendar.days[0] === day
              }
              onChange={(e) => {
                const on = e.target.checked
                // From the days as saved then: a click still queued is not undone.
                set((saved) => {
                  const days = on
                    ? [...saved.days.filter((one) => one !== day), day]
                    : saved.days.filter((one) => one !== day)
                  // Never no day: the last one stays (two quick unticks).
                  return {
                    days: (days.length ? days : saved.days).sort(
                      (a, b) => a - b
                    ),
                  }
                })
              }}
            >
              {name}
            </Checkbox>
          ))}
        </Wrap>
      )}

      {calendar.unit === 'month' && calendar.date && (
        <FormControlWithLabel label={t('Which day')} maxW="sm">
          <Select
            value={calendar.monthBy}
            onChange={(e) => set({monthBy: e.target.value})}
          >
            <option value="date">
              {t('On day {{day}} (the last day of a shorter month)', {
                day: dayOfMonth,
              })}
            </option>
            <option value="weekday">
              {weekdayOfMonth(calendar.date, i18n.language, t)}
            </option>
          </Select>
        </FormControlWithLabel>
      )}

      {calendar.unit !== 'once' && (
        <Flex gap={4} wrap="wrap" align="flex-end">
          <FormControlWithLabel label={t('Ends')} flex="0 1 220px">
            <Select
              value={calendar.end}
              onChange={(e) => {
                const end = e.target.value
                set(
                  end === 'date' &&
                    (!calendar.endDate || calendar.endDate < calendar.date)
                    ? {end, endDate: calendar.date}
                    : {end}
                )
              }}
            >
              <option value="never">{t('Never')}</option>
              <option value="date">{t('On a date')}</option>
              <option value="count">{t('After a number of runs')}</option>
            </Select>
          </FormControlWithLabel>
          {calendar.end === 'date' && (
            <DateField
              value={calendar.endDate}
              label={t('Last day')}
              min={calendar.date}
              onSave={(endDate) => endDate >= calendar.date && set({endDate})}
            />
          )}
          {calendar.end === 'count' && (
            <Flex align="center" gap={2}>
              <NumberField
                value={calendar.count}
                min={1}
                max={9999}
                label={t('Runs')}
                onSave={(count) => set({count})}
              />
              <Text>{t('runs')}</Text>
            </Flex>
          )}
        </Flex>
      )}

      <Flex gap={4} wrap="wrap" align="flex-end">
        <FormControlWithLabel
          label={t('A run missed while the app was closed')}
          flex="0 1 300px"
        >
          <Select
            value={calendar.missed}
            onChange={(e) => set({missed: e.target.value})}
          >
            <option value="catchUp">{t('Run it when the app opens')}</option>
            <option value="skip">{t('Skip it')}</option>
          </Select>
        </FormControlWithLabel>
        {calendar.missed === 'catchUp' && (
          <Flex align="center" gap={2}>
            <Text>{t('if late by less than')}</Text>
            <NumberField
              value={
                catchUpInDays
                  ? calendar.catchUpHours / 24
                  : calendar.catchUpHours
              }
              min={1}
              max={catchUpInDays ? 366 : 24 * 366}
              label={t('if late by less than')}
              onSave={(n) => set({catchUpHours: catchUpInDays ? n * 24 : n})}
            />
            <Select
              w="120px"
              aria-label={t('hours')}
              value={catchUpUnit}
              onChange={(e) => {
                const unit = e.target.value
                setCatchUpUnit(unit)
                // In days, a whole number of days: the hours are rounded (never to none).
                if (unit === 'day' && calendar.catchUpHours % 24)
                  set({
                    catchUpHours:
                      Math.max(1, Math.round(calendar.catchUpHours / 24)) * 24,
                  })
              }}
            >
              <option value="hour">{t('hours')}</option>
              <option value="day">{t('days')}</option>
            </Select>
          </Flex>
        )}
      </Flex>

      <Stack spacing={1}>
        <Text fontWeight={500}>{t('Next runs')}</Text>
        {/* eslint-disable-next-line no-nested-ternary */}
        {!calendar.date ? (
          <Text color="muted">
            {t('None: pick its first day', {nsSeparator: '!!'})}
          </Text>
        ) : next.length ? (
          next.map((at) => (
            <Text key={at} color="muted">
              {runTime(at, i18n.language)}
            </Text>
          ))
        ) : (
          <Text color="muted">
            {t('None: its calendar has no run left', {nsSeparator: '!!'})}
          </Text>
        )}
      </Stack>
    </Stack>
  )
}
