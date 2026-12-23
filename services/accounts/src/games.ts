/**
 * Every site that may use accounts, and the game whose data it may touch. To add a game, add its line here
 * and deploy. The address must end in the domain in DOMAIN, because passkeys belong to a domain.
 */
export const DOMAIN = 'cinematicgenius007.com'
export const GAMES: Record<string, string> = {
  'https://chess.cinematicgenius007.com': 'chess',
  'https://checkers.cinematicgenius007.com': 'checkers',
}
/** Used by `pnpm dev` only. */
export const LOCAL: Record<string, string> = {
  'http://localhost:5173': 'chess',
  'http://localhost:4173': 'checkers',
}
/** Limits that keep the database inside the paid plan. */
export const LIMITS = {
  item: 1_000_000,
  game: 2_000_000,
  items: 40,
  passkeys: 20,
  newAccountsADay: 2000,
  /** New accounts stop here. Players who have one can go on saving. */
  database: 4_500_000_000,
}
