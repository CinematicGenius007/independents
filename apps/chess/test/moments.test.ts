import { expect, test } from 'vitest'
import { plies } from '../src/game/line.ts'
import { moment, moments } from '../src/game/moments.ts'

const last = (moves: string, coach: boolean, fen?: string) => moment(plies(moves.split(' '), fen).at(-1)!.move, coach)?.name
test('names check, mate and captures for everyone', () => {
  expect(last('e4 e5 Qh5 Nc6 Bc4 Nf6 Qxf7#', false)).toBe('Checkmate')
  expect(last('e4 e5 Qh5 Nc6 Qxf7+', false)).toBe('Check')
  expect(last('e4 e5 Nf3 Nc6 Bb5 a6 Bxc6', false)).toBe('Takes the knight')
  expect(last('e4 e5 Nf3', false)).toBeUndefined()
  expect(last('a8=Q', false, '8/P6k/8/8/8/8/8/K7 w - - 0 1')).toBe('A new queen')
})
test('names a fork only when the coach may speak', () => {
  const fen = 'q3k3/8/8/3N4/8/8/8/4K3 w - - 0 1'
  expect(last('Nc7+', false, fen)).toBe('Check')
  expect(last('Nc7+', true, fen)).toBe('Check and fork')
})
test('tells a double check from a discovered one', () => {
  expect(last('Nf6+', false, '4k3/8/8/8/4N3/8/4R3/4K3 w - - 0 1')).toBe('Double check')
  expect(last('Nc5+', false, '4k3/8/8/8/4N3/8/4R3/4K3 w - - 0 1')).toBe('Discovered check')
})
test('the list marks big moves only', () => {
  const m = plies('e4 e5 Qh5 Nc6 Bc4 Nf6 Qxf7#'.split(' ')).slice(1).map(p => p.move)
  expect(Object.keys(moments(m, false))).toEqual(['6'])
})
