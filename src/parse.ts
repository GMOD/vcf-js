import { Variant } from './Variant.ts'
import { nullProtoRecord } from './nullProtoRecord.ts'
import { parseStructuredMetaVal } from './parseMetaString.ts'
import vcfReserved from './vcfReserved.ts'

import type { MetaField, MetaMap } from './parseInfo.ts'

type Metadata = Record<string, MetaMap | MetaField | string | undefined>

const VCF_COLUMNS = [
  '#CHROM',
  'POS',
  'ID',
  'REF',
  'ALT',
  'QUAL',
  'FILTER',
  'INFO',
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export default class VCFParser {
  private metadata: Metadata
  private sections: Map<string, MetaMap>
  private infoMeta: MetaMap
  private formatMeta: MetaMap
  public strict: boolean
  public samples: string[]

  constructor({ header, strict = true }: { header: string; strict?: boolean }) {
    if (!header.length) {
      throw new Error('empty header received')
    }
    const headerLines = header.split(/[\r\n]+/).filter(Boolean)
    if (!headerLines.length) {
      throw new Error('no non-empty header lines specified')
    }

    this.strict = strict
    const reserved = vcfReserved()
    this.infoMeta = nullProtoRecord(reserved.InfoFields)
    this.formatMeta = nullProtoRecord(reserved.GenotypeFields)
    this.sections = new Map([
      ['INFO', this.infoMeta],
      ['FORMAT', this.formatMeta],
      ['ALT', nullProtoRecord(reserved.AltTypes)],
      ['FILTER', nullProtoRecord(reserved.FilterTypes)],
    ])
    this.metadata = nullProtoRecord(Object.fromEntries(this.sections))

    let lastLine: string | undefined
    for (const line of headerLines) {
      if (!line.startsWith('#')) {
        throw new Error(`Bad line in header:\n${line}`)
      }
      if (line.startsWith('##')) {
        this.parseMetadata(line)
      } else {
        lastLine = line
      }
    }

    if (!lastLine) {
      throw new Error('No format line found in header')
    }
    const fields = lastLine.trim().split('\t')
    if (fields.length < 8) {
      throw new Error(`VCF header missing columns:\n${lastLine}`)
    }
    if (VCF_COLUMNS.some((column, index) => fields[index] !== column)) {
      throw new Error(`VCF column headers not correct:\n${lastLine}`)
    }
    this.samples = fields.slice(9)
  }

  private parseMetadata(line: string) {
    const match = /^##(.+?)=(.*)/.exec(line.trim())
    if (!match) {
      throw new Error(`Line is not a valid metadata line: ${line}`)
    }
    const r = match[1] ?? ''
    const metaVal = match[2]
    if (metaVal?.startsWith('<')) {
      const [id, keyVals] = parseStructuredMetaVal(metaVal)
      if (typeof id === 'string') {
        // ##INFO=<ID=AF_ESP,...>
        const section = this.sections.get(r) ?? nullProtoRecord<MetaField>()
        section[id] = keyVals
        this.sections.set(r, section)
        this.metadata[r] = section
      } else {
        // ##ID=<Description="ClinVar Variation ID">
        this.metadata[r] = keyVals
      }
    } else {
      this.metadata[r] = metaVal
    }
  }

  getMetadata(): Metadata
  getMetadata(section: string): MetaMap | MetaField | string | undefined
  getMetadata(section: string, ...rest: string[]): unknown
  getMetadata(...args: string[]): unknown {
    let current: unknown = this.metadata
    for (const arg of args) {
      current = isRecord(current) ? current[arg] : undefined
    }
    return current
  }

  // SAMPLES() and GENOTYPES() on the returned Variant are lazily evaluated.
  parseLine(line: string) {
    return new Variant(
      line,
      this.infoMeta,
      this.formatMeta,
      this.samples,
      this.strict,
    )
  }
}
