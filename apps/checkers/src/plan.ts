/** The choices someone makes before they practise. */
export type Topic = 'shots' | 'traps' | 'openings' | 'endings'
export const TOPICS: { id: Topic; name: string; text: string; colour: string }[] = [
  { id: 'shots', name: 'Shots', text: 'Give one, take two, and bigger', colour: '#E5A62B' },
  { id: 'traps', name: 'Opening traps', text: 'Shots that come up in the first moves', colour: '#EBA6B8' },
  { id: 'openings', name: 'Openings', text: 'The lines you choose, move by move', colour: '#8FB4D3' },
  { id: 'endings', name: 'Endings', text: 'Won positions, against perfect play', colour: '#8DBFA6' },
]
/** `rating` is where shots begin, `depth` is how many half moves an opening line may run, and `ends` is how many half moves an ending takes. */
export interface Level { id: string; name: string; text: string; rating: number; depth: number; ends: [number, number] }
export const LEVELS: Level[] = [
  { id: 'new', name: 'New to checkers', text: 'You are learning how the buttons move.', rating: 550, depth: 7, ends: [3, 9] },
  { id: 'casual', name: 'I know the rules', text: 'You play now and then.', rating: 750, depth: 9, ends: [5, 15] },
  { id: 'club', name: 'I play often', text: 'You see most two for one shots.', rating: 1100, depth: 12, ends: [9, 21] },
  { id: 'strong', name: 'Strong', text: 'You win most of your games.', rating: 1500, depth: 16, ends: [13, 31] },
  { id: 'expert', name: 'Expert', text: 'You know the books and want hard ones.', rating: 1900, depth: 20, ends: [19, 60] },
]
