import { COUNTIES } from '../producer/options.js'

export const AGES = [[16, 24], [25, 34], [35, 44], [45, 54], [55, 64]]

/** Ce trimitem la server. null = inca nu s-a ales tot ce trebuie. */
export function toTarget({ ages, counties, genres, platforms, promotion = 1 }) {
  if (!ages || !counties?.length) return null
  const all = counties === 'all'
  return { age_min: ages === 'all' ? 13 : AGES[ages[0]][0], age_max: ages === 'all' ? 120 : AGES[ages[1]][1], counties: all ? [] : counties, genres, platforms, promotion }
}

export function nameOf({ ages, counties }) {
  const where = counties === 'all' ? 'toată România' : counties.length > 3 ? `${counties.length} județe` : counties.map((c) => COUNTIES[c]).join(', ')
  return ages === 'all' ? where : `${where}, ${AGES[ages[0]][0]}–${AGES[ages[1]][1]} ani`
}
