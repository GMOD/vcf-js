export type MetaField = Record<
  string,
  string | string[] | number | null | undefined
>

export type MetaMap = Record<string, MetaField>

function decodeURIComponentNoThrow(uri: string) {
  try {
    return decodeURIComponent(uri)
  } catch {
    return uri
  }
}

// htslib writes non-finite floats with printf's %g, as inf and -inf, and the
// spec allows INF and INFINITY in any case
const INFINITIES = new Map([
  ['inf', Infinity],
  ['+inf', Infinity],
  ['-inf', -Infinity],
  ['infinity', Infinity],
  ['+infinity', Infinity],
  ['-infinity', -Infinity],
])

export function parseNumber(str: string) {
  const n = +str
  return Number.isNaN(n) ? (INFINITIES.get(str.toLowerCase()) ?? n) : n
}

export function parseValue(
  val: string,
  isNumber: boolean | undefined,
  decode: boolean,
) {
  // decode is decided once per line; the per-value check keeps one encoded
  // value from sending every other value through decodeURIComponent
  return isNumber
    ? parseNumber(val)
    : decode && val.includes('%')
      ? decodeURIComponentNoThrow(val)
      : val
}

export type InfoValue = true | (string | number | undefined)[]

export function parseInfo(
  infoStr: string,
  infoMeta: MetaMap,
): Record<string, InfoValue> {
  const result: Record<string, InfoValue> = {}
  const hasDecode = infoStr.includes('%')
  const infoPairs = infoStr.split(';')
  const pairsLen = infoPairs.length

  for (let i = 0; i < pairsLen; i++) {
    const pair = infoPairs[i] ?? ''
    if (pair === '') {
      continue
    }
    const eqIdx = pair.indexOf('=')
    const key = eqIdx === -1 ? pair : pair.slice(0, eqIdx)
    const val = eqIdx === -1 ? undefined : pair.slice(eqIdx + 1)
    const itemType = infoMeta[key]?.Type

    if (itemType === 'Flag' || !val) {
      result[key] = true
    } else {
      const isNumber = itemType === 'Integer' || itemType === 'Float'
      if (val.includes(',')) {
        const rawItems = val.split(',')
        const itemsLen = rawItems.length

        const items: (string | number | undefined)[] = []
        for (let j = 0; j < itemsLen; j++) {
          const v = rawItems[j] ?? ''
          if (v === '.' || v === '') {
            items.push(undefined)
          } else {
            items.push(parseValue(v, isNumber, hasDecode))
          }
        }
        result[key] = items
      } else {
        // most fields hold one value, and the split was a third of the parse
        result[key] = [
          val === '.' ? undefined : parseValue(val, isNumber, hasDecode),
        ]
      }
    }
  }
  return result
}
