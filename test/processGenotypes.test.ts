import { expect, test } from 'vitest'

import { processGenotypes } from '../src/processGenotypes.ts'

// what processGenotypes reports, read the slow way
function bySplitting(format: string, samples: string, samplesLen: number) {
  const gtCol = format.split(':').indexOf('GT')
  const columns = samples.split('\t')
  return gtCol === -1
    ? []
    : Array.from({ length: samplesLen }, (_, i) => {
        const sample = columns[i] ?? ''
        return format === 'GT' ? sample : (sample.split(':')[gtCol] ?? '')
      })
}

function byScanning(
  format: string,
  str: string,
  samplesLen: number,
  from?: number,
  to?: number,
) {
  const seen: string[] = []
  processGenotypes(
    format,
    str,
    samplesLen,
    (s, start, end, idx) => {
      seen[idx] = s.slice(start, end)
    },
    from,
    to,
  )
  return seen
}

// deterministic, so a failure reproduces
function makeRandom(seed: number) {
  let state = seed
  return (n: number) => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff
    return (state >>> 8) % n
  }
}

test.each(['GT', 'GT:DP', 'DP:GT', 'GT:DP:AD', 'DP:AD'])(
  'agrees with splitting on random %s columns',
  format => {
    const random = makeRandom(7)
    // every separator and terminator next to every other, so empty samples,
    // empty fields, haploid, polyploid and leading phase markers all turn up
    const alphabet = ['0', '1', '.', '|', '/', ':', '\t', '\t', '0|1', '1/1']
    // collected rather than asserted one by one, which is most of the run time
    const wrong: unknown[] = []
    const check = (line: string, seen: string[], expected: string[]) => {
      if (seen.join('\n') !== expected.join('\n')) {
        wrong.push({ line, seen, expected })
      }
    }
    for (let i = 0; i < 20000; i++) {
      const samples = Array.from(
        { length: random(12) },
        () => alphabet[random(alphabet.length)],
      ).join('')
      const samplesLen = random(6)
      const expected = bySplitting(format, samples, samplesLen)
      check(samples, byScanning(format, samples, samplesLen), expected)

      // the same columns inside a longer line, where the bytes past `to` could
      // complete a genotype that is not there
      const line = `x\t${samples}\t0|1:3\t1|1`
      const to = 2 + samples.length
      check(line, byScanning(format, line, samplesLen, 2, to), expected)
    }
    expect(wrong).toEqual([])
  },
)

test('an empty sample before a leading phase marker stays its own sample', () => {
  expect(byScanning('GT', '\t|0\t0|1', 3)).toEqual(['', '|0', '0|1'])
  expect(byScanning('GT:DP', '\t|0:3\t0|1:4', 3)).toEqual(['', '|0', '0|1'])
})
