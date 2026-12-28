import { forwardRef, useId, useImperativeHandle, useRef, type CSSProperties } from 'react'
import { FormControl, FormHelperText, InputLabel, OutlinedInput, type InputBaseComponentProps } from '@mui/material'
import {
  isCompleteDay,
  isCompleteHour,
  isCompleteMonth,
  isEmptyParts,
  withSuggestedYear,
  type DateTimeParts,
} from './dateTimeParts'

const digits = (value: string, max: number) => value.replace(/\D/g, '').slice(0, max)

// The parts sit inside one outlined input, so they look like the plain text of a single field.
const PART: CSSProperties = {
  border: 0,
  outline: 0,
  padding: 0,
  margin: 0,
  background: 'transparent',
  font: 'inherit',
  color: 'inherit',
  textAlign: 'center',
}

type PartsInputProps = InputBaseComponentProps & {
  parts: DateTimeParts
  onPartsChange: (parts: DateTimeParts) => void
  describedBy?: string
}

/**
 * The inside of the field: dd / mm / yyyy hh : mm. Typing a full day moves on to
 * the month; a full month fills in the closest year (unless the user typed one) and
 * moves straight on to the hour; a full hour moves on to the minute.
 */
const PartsInput = forwardRef<{ focus: () => void }, PartsInputProps>(function PartsInput(
  { parts, onPartsChange, describedBy, className, id, onFocus, onBlur, disabled },
  ref,
) {
  const dayRef = useRef<HTMLInputElement>(null)
  const monthRef = useRef<HTMLInputElement>(null)
  const hourRef = useRef<HTMLInputElement>(null)
  const minuteRef = useRef<HTMLInputElement>(null)
  useImperativeHandle(ref, () => ({ focus: () => dayRef.current?.focus() }), [])

  function changeDay(raw: string) {
    const day = digits(raw, 2)
    const next = { ...parts, day }
    onPartsChange(isCompleteMonth(next.month) ? withSuggestedYear(next, new Date()) : next)
    if (day !== parts.day && isCompleteDay(day)) monthRef.current?.focus()
  }

  function changeMonth(raw: string) {
    const month = digits(raw, 2)
    const complete = isCompleteMonth(month)
    onPartsChange(complete ? withSuggestedYear({ ...parts, month }, new Date()) : { ...parts, month })
    if (month !== parts.month && complete) hourRef.current?.focus()
  }

  // A one-digit month the user leaves ("1") is January: fill the year then too.
  // A complete month was handled on change (and its focus move blurs this input
  // before `parts` is updated, so it must not be acted on again here).
  function leaveMonth(month: string) {
    if (month !== '' && !isCompleteMonth(month) && !parts.year) onPartsChange(withSuggestedYear(parts, new Date()))
  }

  function changeYear(raw: string) {
    const year = digits(raw, 4)
    // Clearing the year hands it back to auto-fill.
    onPartsChange({ ...parts, year, yearTyped: year !== '' })
  }

  function changeHour(raw: string) {
    const hour = digits(raw, 2)
    onPartsChange({ ...parts, hour })
    if (hour !== parts.hour && isCompleteHour(hour)) minuteRef.current?.focus()
  }

  const common = {
    type: 'text',
    inputMode: 'numeric' as const,
    disabled,
    onFocus,
    onBlur,
    'aria-describedby': describedBy,
  }
  const width = (chars: number): CSSProperties => ({ ...PART, width: `${chars}ch` })

  return (
    <div className={className} style={{ display: 'flex', alignItems: 'center', gap: '0.2ch' }}>
      <input {...common} id={id} ref={dayRef} aria-label="Day" placeholder="dd" style={width(2.4)} value={parts.day} onChange={(e) => changeDay(e.target.value)} />
      <span aria-hidden>/</span>
      <input
        {...common}
        ref={monthRef}
        aria-label="Month"
        placeholder="mm"
        style={width(2.6)}
        value={parts.month}
        onChange={(e) => changeMonth(e.target.value)}
        onBlur={(e) => {
          leaveMonth(e.target.value)
          onBlur?.(e)
        }}
      />
      <span aria-hidden>/</span>
      <input {...common} aria-label="Year" placeholder="yyyy" style={width(4.4)} value={parts.year} onChange={(e) => changeYear(e.target.value)} />
      <input {...common} ref={hourRef} aria-label="Hour" placeholder="hh" style={{ ...width(2.4), marginLeft: '1.5ch' }} value={parts.hour} onChange={(e) => changeHour(e.target.value)} />
      <span aria-hidden>:</span>
      <input
        {...common}
        ref={minuteRef}
        aria-label="Minute"
        placeholder="mm"
        style={width(2.6)}
        value={parts.minute}
        onChange={(e) => onPartsChange({ ...parts, minute: digits(e.target.value, 2) })}
      />
    </div>
  )
})

/**
 * A date and time typed day-first, looking like one ordinary outlined field.
 * Controlled: the parent keeps the parts and turns them into a value with
 * readParts, and passes back whatever error should show.
 */
export function DateTimeField({
  label,
  value,
  onChange,
  error,
}: {
  label: string
  value: DateTimeParts
  onChange: (parts: DateTimeParts) => void
  error?: string | null
}) {
  const id = useId()
  const labelId = useId()
  const errorId = useId()

  return (
    <FormControl fullWidth variant="outlined" error={!!error} role="group" aria-labelledby={labelId}>
      <InputLabel id={labelId} htmlFor={id} shrink>
        {label}
      </InputLabel>
      <OutlinedInput
        id={id}
        label={label}
        notched
        // Only marks the field as filled; the parts carry the real value.
        value={isEmptyParts(value) ? '' : 'filled'}
        inputComponent={PartsInput}
        inputProps={{ parts: value, onPartsChange: onChange, describedBy: error ? errorId : undefined }}
      />
      {error && <FormHelperText id={errorId}>{error}</FormHelperText>}
    </FormControl>
  )
}
