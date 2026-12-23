/** Endings worth knowing by heart, each played out against the engine. test/lessons.check.mts asks Stockfish about every one. */
export interface Ending { id: string; name: string; group: string; fen: string; goal: 'mate' | 'promote' | 'draw'; how: string }
const w = (s: string) => `${s} w - - 0 1`
const b = (s: string) => `${s} b - - 0 1`
export const GROUPS = ['Give mate', 'King and pawn', 'Rook endings', 'Queen endings', 'Small pieces']
export const ENDINGS: Ending[] = [
  { id: 'two-rooks', name: 'Two rooks', group: 'Give mate', fen: w('8/8/8/4k3/8/8/8/R3K2R'), goal: 'mate', how: 'One rook guards a row while the other takes the next one. When the king comes close, slide that rook to the far side.' },
  { id: 'queen', name: 'King and queen', group: 'Give mate', fen: w('8/8/8/4k3/8/8/8/3QK3'), goal: 'mate', how: 'Keep the queen a knight\u2019s jump from the king until he is on the edge. Then stop, and bring your own king.' },
  { id: 'rook', name: 'King and rook', group: 'Give mate', fen: w('8/8/8/4k3/8/8/8/R3K3'), goal: 'mate', how: 'Cut the king off with the rook. Bring your king opposite his, wait one move if you must, then check.' },
  { id: 'two-bishops', name: 'Two bishops', group: 'Give mate', fen: w('8/8/8/4k3/8/8/8/2B1KB2'), goal: 'mate', how: 'Side by side the bishops build a wall. Push the king to an edge, then into a corner. Your king has to help all the way.' },
  { id: 'bishop-knight', name: 'Bishop and knight', group: 'Give mate', fen: w('8/8/8/4k3/8/8/8/2B1K1N1'), goal: 'mate', how: 'The hardest one. Mate is only possible in a corner of your bishop\u2019s colour. Drive him to an edge first, then along it. You have fifty moves.' },
  { id: 'queen-rook', name: 'Queen against rook', group: 'Give mate', fen: w('8/8/8/3k4/3r4/8/8/3QK3'), goal: 'mate', how: 'Win the rook with a fork, or push the king to the edge until the rook has to leave him.' },
  { id: 'key', name: 'King in front', group: 'King and pawn', fen: w('4k3/8/4K3/4P3/8/8/8/8'), goal: 'promote', how: 'A king on the sixth row in front of his pawn wins, whoever is to move.' },
  { id: 'opposition', name: 'Take the opposition', group: 'King and pawn', fen: w('8/4k3/8/8/4K3/8/4P3/8'), goal: 'promote', how: 'You have a spare pawn move. Go in with the king first and spend it when the kings face each other.' },
  { id: 'hold', name: 'Hold a pawn down', group: 'King and pawn', fen: b('8/8/4k3/8/4PK2/8/8/8'), goal: 'draw', how: 'Stay in front of the pawn. When you must go back, go straight back, never to the side.' },
  { id: 'rook-pawn', name: 'The edge pawn', group: 'King and pawn', fen: b('8/8/3k4/8/K7/P7/8/8'), goal: 'draw', how: 'Get to the corner in front of the pawn, or lock the white king in there. An edge pawn wins nothing then.' },
  { id: 'reti', name: 'R\u00e9ti\u2019s idea', group: 'King and pawn', fen: w('7K/8/k1P5/7p/8/8/8/8'), goal: 'draw', how: 'You are too slow for both pawns. Walk down the diagonal, towards both at once.' },
  { id: 'break', name: 'The breakthrough', group: 'King and pawn', fen: w('7k/ppp5/8/PPP5/8/8/8/7K'), goal: 'promote', how: 'Push the middle pawn. Whatever takes it, push on the other side.' },
  { id: 'outside', name: 'The far pawn', group: 'King and pawn', fen: w('8/8/2k2ppp/P7/2K5/5PPP/8/8'), goal: 'promote', how: 'The a-pawn is bait. While Black collects it, your king eats the other side.' },
  { id: 'lucena', name: 'Lucena', group: 'Rook endings', fen: w('1K1k4/1P6/8/8/8/8/r7/2R5'), goal: 'promote', how: 'Drive the king away with a check, put the rook on the fourth row, walk out, and block the last check with the rook.' },
  { id: 'philidor', name: 'Philidor', group: 'Rook endings', fen: b('4k3/R7/8/3KP3/8/8/1r6/8'), goal: 'draw', how: 'Rook on the sixth row until the pawn steps there. Then all the way down, and check from behind.' },
  { id: 'vancura', name: 'Van\u010dura', group: 'Rook endings', fen: b('R7/6k1/P7/8/8/5r2/8/6K1'), goal: 'draw', how: 'Attack the edge pawn from the side, along the sixth row. When the king comes to protect it, check him from the side.' },
  { id: 'short-side', name: 'The short side', group: 'Rook endings', fen: b('6k1/1R6/4K3/4P3/8/8/8/r7'), goal: 'draw', how: 'Your king goes to the short side and your rook to the long side. Then there is room for checks from the side.' },
  { id: 'q-vs-pawn', name: 'Queen against a pawn', group: 'Queen endings', fen: w('8/8/8/8/8/2K5/3pk3/7Q'), goal: 'mate', how: 'Check until the king has to step in front of his pawn. Each time he does, bring your own king one step.' },
  { id: 'q-vs-bishop-pawn', name: 'The bishop\u2019s pawn', group: 'Queen endings', fen: b('8/8/8/3K4/8/8/2pk4/6Q1'), goal: 'draw', how: 'With a pawn on the c or f file, run into the corner. If the queen takes the pawn it is stalemate.' },
  { id: 'wrong-bishop', name: 'The wrong bishop', group: 'Small pieces', fen: b('8/5k2/8/6KP/8/3B4/8/8'), goal: 'draw', how: 'The bishop does not cover the corner where the pawn promotes. Get your king there and never come out.' },
  { id: 'right-bishop', name: 'The right bishop', group: 'Small pieces', fen: w('6k1/8/6K1/7P/8/4B3/8/8'), goal: 'promote', how: 'This time the bishop does cover the corner. Drive him out of it.' },
  { id: 'opposite', name: 'Different colours', group: 'Small pieces', fen: b('8/8/3k4/3P4/2B1P3/3K4/8/6b1'), goal: 'draw', how: 'Two pawns down and still safe. Put the bishop where it stops both pawns and only ever move that.' },
  { id: 'knight-pawn', name: 'Knight against a pawn', group: 'Small pieces', fen: w('8/8/8/3N4/8/3k4/p7/7K'), goal: 'draw', how: 'The pawn is one step from the end, and one check saves you. After that the knight gives itself up for the pawn.' },
]
export const HOLD = 20
