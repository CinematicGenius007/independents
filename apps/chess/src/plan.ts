/** The choices someone makes before they practise. */
export type Topic = 'tactics' | 'patterns' | 'openings' | 'endings'
export const TOPICS: { id: Topic; name: string; text: string; colour: string }[] = [
  { id: 'tactics', name: 'Tactics', text: 'Forks, pins and the rest, from real games', colour: '#F5B82E' },
  { id: 'patterns', name: 'Mating patterns', text: 'Mates in a few moves and mates with names', colour: '#F08BB2' },
  { id: 'openings', name: 'Openings', text: 'The lines you choose, move by move', colour: '#6DB6E3' },
  { id: 'endings', name: 'Endings', text: '23 to know by heart, against the engine', colour: '#C3B1E6' },
]
/** `rating` is where puzzles begin. `depth` is how many half moves an opening line may run. */
export interface Level { id: string; name: string; text: string; rating: number; depth: number }
export const LEVELS: Level[] = [
  { id: 'new', name: 'New to chess', text: 'You are learning how the pieces move.', rating: 500, depth: 6 },
  { id: 'casual', name: 'I know the rules', text: 'You play now and then.', rating: 800, depth: 8 },
  { id: 'club', name: 'I play often', text: 'You see most short tactics.', rating: 1300, depth: 12 },
  { id: 'strong', name: 'Strong', text: 'You win more than you lose at a club.', rating: 1800, depth: 16 },
  { id: 'expert', name: 'Expert', text: 'You play in tournaments and want hard ones.', rating: 2300, depth: 20 },
]
