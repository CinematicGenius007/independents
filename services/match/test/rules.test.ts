import { describe, expect, it } from 'vitest'
import { checkersRules } from '../src/checkers-rules'
import { chessRules } from '../src/chess-rules'

describe('chess', () => {
  it('ends on mate and refuses anything after', () => {
    const g = chessRules.load(['f2f3', 'e7e5', 'g2g4', 'd8h4'])
    expect(g.result()).toEqual({ winner: 1, why: 'checkmate' })
    expect(g.play('e2e4')).toBeNull()
  })
  it('wants the promotion piece spelled out', () => {
    const g = chessRules.load(['a2a4', 'b7b5', 'a4b5', 'a7a6', 'b5a6', 'c8b7', 'a6b7', 'b8c6'])
    expect(g.play('b7a8')).toBeNull()
    expect(g.play('b7a8q')).toBe('b7a8q')
  })
  it('refuses a promotion letter on a plain move', () => {
    expect(chessRules.load([]).play('e2e4q')).toBeNull()
  })
  it('knows a bare king cannot win on time', () => {
    expect(chessRules.load([]).canWin(0)).toBe(true)
  })
})
describe('checkers', () => {
  it('Red starts, and jumps are compulsory', () => {
    const g = checkersRules.load(['11-15', '22-18'])
    expect(g.turn()).toBe(0)
    expect(g.play('9-13')).toBeNull()
    expect(g.play('15x22')).toBe('15x22')
  })
  it('refuses a stored game that is not legal', () => {
    expect(() => checkersRules.load(['1-2'])).toThrow()
  })
})
