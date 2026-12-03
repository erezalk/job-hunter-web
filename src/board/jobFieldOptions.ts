import { useQuery } from '@tanstack/react-query'
import { fetchBoard } from '../api/board'

// Suggestions only — both fields stay free text and are never restricted.
export const CURRENCY_OPTIONS = ['€', '$']
export const WORK_MODEL_OPTIONS = ['Remote', 'Hybrid', 'Onsite']

// Distinct, trimmed, case-insensitively de-duplicated, alphabetical.
export function distinctValues(values: (string | null | undefined)[]): string[] {
  const seen = new Map<string, string>()
  for (const raw of values) {
    const value = raw?.trim()
    if (value && !seen.has(value.toLowerCase())) seen.set(value.toLowerCase(), value)
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
}

// One display label for a ticket's place: "City, Country", either part alone,
// or null when both are empty.
export function placeLabel(country: string | null | undefined, city: string | null | undefined): string | null {
  const parts = [city?.trim(), country?.trim()].filter((part): part is string => Boolean(part))
  return parts.length > 0 ? parts.join(', ') : null
}

export interface PlaceSuggestions {
  countries: string[]
  cities: string[]
}

// Suggestions only (both fields stay free text): the countries and cities
// already used on the user's tickets. /api/board already returns every ticket
// of the current user (hidden columns, Low Match and Archived included), so no
// dedicated endpoint is needed. Shares the Board's query cache, which is
// invalidated after job create/edit/delete.
export function usePlaceSuggestions(): PlaceSuggestions {
  const { data } = useQuery({ queryKey: ['board'], queryFn: fetchBoard })
  const cards = data ?? []
  return { countries: distinctValues(cards.map((card) => card.country)), cities: distinctValues(cards.map((card) => card.city)) }
}
