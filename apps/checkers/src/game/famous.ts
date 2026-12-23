import { pos } from './lessons.ts'
import type { Board, Side } from './rules.ts'
export const SETS: { name: string; b: Board; hand: number; side: Side; note: string }[] = [
  { name: 'Two kings against one', b: pos('R K14 K15 W K1'), hand: 1, side: 1, note: 'The lone king lives longest in the double corner. Two kings always get it out.' },
  { name: 'First Position', b: pos('R K22 K27 W K8 30'), hand: 8, side: 1, note: 'White has a king and a button against two kings. Red wins from here, but only just.' },
  { name: 'One against one', b: pos('R K15 W K32'), hand: 32, side: 1, note: 'Almost always a draw. The few wins are where the lone king is caught beside you.' },
  { name: 'Button against king', b: pos('R K18 W 12'), hand: 12, side: 1, note: 'Can the king stop the button from getting home?' },
  { name: 'Three against one', b: pos('R K14 K15 K18 W K1'), hand: 1, side: 1, note: 'With three it goes quickly.' },
  { name: 'Two each', b: pos('R 10 11 W 22 23'), hand: 23, side: 1, note: 'Who has the move? The map shows it square by square.' },
]
