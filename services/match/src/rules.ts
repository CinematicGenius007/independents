/** What a game must answer for the match server. Side 0 moves first. */
export interface Result {
  winner: 0 | 1 | null
  why: string
}
export interface Game {
  readonly moves: string[]
  turn(): 0 | 1
  /** Plays a legal move and returns its stored notation, or null if it is not legal. */
  play(move: string): string | null
  result(): Result | null
  /** True when `side` could still win. Decides what running out of time means. */
  canWin(side: 0 | 1): boolean
}
export interface Rules {
  id: string
  /** Longest notation a client may send. */
  maxMove: number
  load(moves: string[]): Game
}
