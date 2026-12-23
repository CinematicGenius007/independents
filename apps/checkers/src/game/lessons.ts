/**
 * The twelve patches. Every position here is checked by test/lessons.test.ts:
 * lines must be legal, and moves called best must be best by the engine or the solved endings.
 */
import { emptyBoard, startBoard } from './rules.ts'
import type { Board, Side } from './rules.ts'
import type { Tone } from '../art/cloth.ts'

interface Base { h: string; text: string; b: Board; side?: Side; rings?: number[]; threads?: { path: number[]; tone: Tone }[] }
export type Step =
  | (Base & { t: 'read' })
  /** Play the line. You make the 1st, 3rd, 5th move. `or` lists other first moves that also count. */
  | (Base & { t: 'move'; task: string; line: string; or?: string[]; hint: string; done: string; best?: boolean })
  /** Any legal move that leaves the other side without a jump. */
  | (Base & { t: 'safe'; task: string; hint: string; done: string })
  | (Base & { t: 'pick'; task: string; squares: number[]; hint: string; done: string })
  /** Move on your own until a button stands on the square. */
  | (Base & { t: 'walk'; task: string; to: number; done: string })
  | (Base & { t: 'play'; task: string; goal: 'win' | 'crown'; level: string; done: string })
  | (Base & { t: 'drill'; task: string; want: Want; n: number })
export interface Want { gives?: number; takes?: number; min?: number; max?: number; trap?: boolean; crowns?: boolean }
export interface Lesson { id: string; name: string; line: string; steps: Step[] }

/** Reads "R 6 K10 W 19 K27". K marks a king. */
export function pos(t: string): Board {
  const b = emptyBoard()
  let s: Side = 1
  for (const w of t.split(' ')) {
    if (w === 'R') s = 1
    else if (w === 'W') s = -1
    else if (w[0] === 'K') b[+w.slice(1)] = 2 * s
    else b[+w] = s
  }
  return b
}
const S = startBoard()

export const LESSONS: Lesson[] = [
  {
    id: 'board', name: 'The board', line: 'Green squares, numbers and corners.',
    steps: [
      { t: 'read', h: 'Everything happens on green', b: S, text: 'The board has 64 squares, but only the 32 green ones are used. Each side starts with 12 buttons. Yours are red and sit at the bottom.' },
      { t: 'pick', h: 'Every green square has a number', b: S, text: 'Books, coaches and this app all use the same numbers, from 1 at your side to 32 at the far side. It takes a day to get used to them.', task: 'Tap square 15.', squares: [15], hint: 'The number is in the top corner of each green square.', done: 'That is 15. It is one of the four centre squares.' },
      { t: 'pick', h: 'One corner is double', b: S, text: 'In one of your corners, two green squares share the edge. That is the double corner. A lone king can hide there for a long time.', task: 'Tap both squares of your double corner.', squares: [1, 5], hint: 'Look at the bottom right.', done: '1 and 5 are your double corner. White has one too, on 28 and 32.' },
      { t: 'pick', h: 'The other corner is single', b: S, text: 'The opposite corner has one green square. A king caught there has only one way out.', task: 'Tap your single corner.', squares: [4], hint: 'Look at the bottom left.', done: 'Square 4. White has one on 29.' },
      { t: 'pick', h: 'The centre is where the choices are', b: pos('R 14 15 W 18 19'), text: 'A button in the middle can go two ways. A button on the side can go only one.', task: 'Tap the red button that attacks more squares: not on the edge.', squares: [14, 15], hint: 'Both red buttons are in the centre.', done: 'Both of them. 14, 15, 18 and 19 are the four squares worth fighting for.' },
      { t: 'read', h: 'How to win', b: pos('R 14 17 W 21'), text: 'Take every white button, or leave White with no legal move. Here it is White to move. The button on 21 is blocked by 17, and it cannot jump because 14 is filled. Red has won.', side: -1 },
    ],
  },
  {
    id: 'moving', name: 'Moving', line: 'One step, forward, on the diagonal.',
    steps: [
      { t: 'move', h: 'One step at a time', b: pos('R 10'), text: 'A button moves one square forward on the diagonal. It has two ways to go, unless the edge or another button is in the way.', task: 'Move the button. Tap it, then tap a dot. You can also drag it.', line: '10-15', or: ['10-14'], hint: 'Tap the red button first.', done: 'That is a whole turn.' },
      { t: 'walk', h: 'Buttons never go back', b: pos('R 6'), text: 'A plain button only goes forward, so think about where it will end up before you start.', task: 'Walk the button to square 24. Red moves alone here.', to: 24, done: 'Four steps along one diagonal. One wrong turn and that square was gone for good.' },
      { t: 'pick', h: 'Most of your buttons are stuck', b: S, text: 'At the start, eight of your buttons are behind others.', task: 'Tap the four buttons that can move now.', squares: [9, 10, 11, 12], hint: 'Only the front row has empty squares ahead.', done: 'Those four give you seven first moves. Each has a name, and you will meet them in Openings.' },
      { t: 'move', h: 'Take the centre', b: S, text: 'Red always starts. The classic first move goes straight to the middle.', task: 'Move 11 to 15.', line: '11-15 23-19 8-11', hint: 'Tap 11, then 15. After White answers, fill the gap from 8 to 11.', done: 'You moved in, White came to meet you, and you closed the gap behind. That is called keeping your rows together.' },
      { t: 'pick', h: 'Edges are safe and slow', b: pos('R 12 14 20 W 26 32'), text: 'A button on the edge cannot be jumped, because nobody can land beyond it. It also has only one way to go.', task: 'Tap the two red buttons that nobody can jump right now or later where they stand.', squares: [12, 20], hint: 'Look at the left side.', done: 'Safe, but slow. Two on the edge is fine. Six is a problem.' },
    ],
  },
  {
    id: 'jumping', name: 'Jumping', line: 'Over a button and onto the square behind it.',
    steps: [
      { t: 'move', h: 'Jump to take', b: pos('R 11 W 15 28'), text: 'When a white button is next to yours and the square behind it is empty, jump over it. It comes off the board.', task: 'Take the button on 15.', line: '11x18', hint: 'Tap 11, then 18.', done: 'One button up.' },
      { t: 'move', h: 'Keep jumping', b: pos('R 6 W 10 19 27'), text: 'If your button lands where it can jump again, it must go on in the same turn.', task: 'Take all three.', line: '6x15x24x31', hint: 'Tap 6, then each landing square: 15, 24, 31.', done: 'Three in one turn. Games are won by turns like this.' },
      { t: 'move', h: 'Jumping is not optional', b: pos('R 1 2 14 W 18 26 30'), text: 'If you can jump, you must. This is the rule that makes checkers deep: it lets you decide where the other side goes.', task: 'You would like to stay home. Find the one move you are allowed.', line: '14x23', hint: 'The button on 14 touches the one on 18.', done: 'You had no say in it. And look where you landed: White takes you back.' },
      { t: 'move', h: 'You choose which jump', b: pos('R 3 7 8 18 W 11 19 23 32'), text: 'With more than one jump, you may take any of them. The longest is often best, but the rules do not ask for it.', task: 'Take as many as you can.', line: '8x15x24', hint: 'Look for a landing square with another jump behind it.', done: 'Two are better than one here.', best: true },
      { t: 'safe', h: 'Look before you step', b: pos('R 7 16 18 W 15 26 30'), text: 'Before each move ask one question: can this be jumped?', task: 'Make a move that loses nothing.', hint: 'If you step next to a white button, the square behind you must be filled or off the board.', done: 'Safe. Asking that question every move is worth more than any opening.' },
    ],
  },
  {
    id: 'kings', name: 'Kings', line: 'Reach the far side and earn a second button.',
    steps: [
      { t: 'move', h: 'Reach the last row', b: pos('R 25 W 12'), text: 'When a button gets to the far row, a second one is sewn on top. Now it is a king.', task: 'Make a king.', line: '25-30', or: ['25-29'], hint: 'One step is enough.', done: 'The gold star means king.' },
      { t: 'move', h: 'Kings go both ways', b: pos('R K23 W 18 10 28'), text: 'A king still moves one square at a time, but forward or back.', task: 'Jump backward and take two.', line: '23x14x7', hint: 'Over 18 first.', done: 'Kings attack from behind, where buttons cannot look.' },
      { t: 'move', h: 'Getting crowned ends your turn', b: pos('R 22 1 3 W 26 27 12'), text: 'If a jump lands on the last row, the turn is over, even when another jump looks possible.', task: 'Take the button on 26 and see where it stops.', line: '22x31', hint: 'Tap 22, then 31.', done: '27 is next to your new king, but it has to wait. White gets a move first.' },
      { t: 'play', h: 'A king hunts a button', b: pos('R K14 K19 W 12'), text: 'Two kings against one button that is still far from home.', task: 'Win it.', goal: 'win', level: 'loom', done: 'You cut it off instead of chasing it.' },
      { t: 'play', h: 'Race for the crown', b: pos('R 9 10 11 14 W 22 23 24 27'), text: 'Four against four, with nobody home. The first king usually decides it.', task: 'Get a king.', goal: 'crown', level: 'bobbin', done: 'Now your king can come back and collect.' },
    ],
  },
  {
    id: 'back-row', name: 'Guard your back row', line: 'Who stays home, and who goes to work.',
    steps: [
      { t: 'read', h: 'Buttons at home stop kings', b: pos('R 1 2 3 4 10 11 W 21 22 23 24 28 32'), text: 'While your first row is filled, White cannot get a king. But those four buttons are not helping in front, so you play with fewer.', rings: [1, 2, 3, 4] },
      { t: 'pick', h: 'Two can do the work of four', b: pos('R 1 3 10 11 15 W 18 22 24 27 32'), text: 'One on 1 and one on 3 leave no safe way in: every door is next to a guard. Players call it the bridge.', task: 'Tap the two buttons of the bridge.', squares: [1, 3], hint: 'They are on the first row.', done: 'With the bridge in place, 2 and 4 are free to go and fight.' },
      { t: 'move', h: 'See the bridge work', b: pos('R 1 3 19 W 6 27 32'), text: 'A white button has reached 6 and wants a king on 2.', task: 'Take it from home.', line: '1x10', hint: 'Which guard touches 6?', done: 'It came to the door and the guard was home.' },
      { t: 'move', h: 'An open row is an invitation', b: pos('R 1 3 22 W 13 20 24'), text: 'White left the back row empty. Two steps and you are in.', task: 'Go for the crown.', line: '22-26', or: ['22-25'], hint: 'Move the button closest to the far side.', done: 'Nothing can stop it. A button with a clear road is called a runaway.' },
      { t: 'play', h: 'Hold the row', b: pos('R 1 3 10 11 14 15 W 21 22 24 27 28 31'), text: 'Six each, and you have the bridge.', task: 'Get a king without breaking your own door.', goal: 'crown', level: 'bobbin', done: 'Home stayed safe while the others worked.' },
    ],
  },
  {
    id: 'two-for-one', name: 'Two for one', line: 'Give one button and take two back.',
    steps: [
      { t: 'read', h: 'Give to get', b: pos('R 4 10 12 13 W 16 19 23'), threads: [{ path: [10, 15], tone: 'gift' }, { path: [19, 10], tone: 'reply' }, { path: [12, 19, 26], tone: 'answer' }], text: 'Jumping is forced, so a gift has to be taken. Pink is the gift, white is the answer White has to give, and yellow is what you get for it.' },
      { t: 'move', h: 'Your first shot', b: pos('R 4 9 10 16 W 18 20 26 28'), text: 'Red gives one button. White must take it, and that opens a double jump.', task: 'Find the gift.', line: '10-14 20x11 14x23x30', hint: 'White can already jump the button on 16. What could you do with that turn?', done: 'One given, two taken, and a king on top.', best: true },
      { t: 'drill', h: 'Gifts of one', b: S, text: 'These come from thousands of games the engine played against itself. In each one you give one button and win two.', task: 'Solve five.', want: { gives: 1, takes: 2, max: 900 }, n: 5 },
      { t: 'drill', h: 'A longer thread', b: S, text: 'Same idea, with more buttons in the way.', task: 'Solve five more.', want: { gives: 1, takes: 2, min: 900, max: 1500 }, n: 5 },
      { t: 'drill', h: 'One for three', b: S, text: 'Sometimes the gift opens a whole row.', task: 'Give one and take three. Solve five.', want: { gives: 1, takes: 3, max: 1300 }, n: 5 },
    ],
  },
  {
    id: 'shots', name: 'Shots', line: 'Two gifts, three gifts, and a clean sweep.',
    steps: [
      { t: 'read', h: 'Read it as one line', b: S, text: 'A shot is a line where every white move is forced. Say it to yourself: I give, White must take, I give again, White must take, I sweep. If any answer is not forced, it is not a shot yet.' },
      { t: 'drill', h: 'Two gifts', b: S, text: 'The first gift moves a guard away. The second opens the road.', task: 'Give two and take three. Solve five.', want: { gives: 2, takes: 3, max: 1900 }, n: 5 },
      { t: 'drill', h: 'Land on the last row', b: S, text: 'Some shots end with a crown, so you win a button and a king.', task: 'Solve five that end in a king.', want: { crowns: true, max: 1500 }, n: 5 },
      { t: 'drill', h: 'Two for four', b: S, text: 'Rare and beautiful.', task: 'Solve three.', want: { gives: 2, takes: 4 }, n: 3 },
      { t: 'drill', h: 'Three gifts', b: S, text: 'You have to trust the last jump before you give the first button.', task: 'Give three. Solve three.', want: { gives: 3 }, n: 3 },
    ],
  },
  {
    id: 'traps', name: 'Traps', line: 'Natural moves that lose in the first ten.',
    steps: [
      { t: 'read', h: 'A trap is a shot that waits', b: S, text: 'In the opening the board is full, so one natural looking step can lose two buttons. The games here all began from the start position and went wrong within eight moves each.' },
      { t: 'drill', h: 'Punish the slip', b: S, text: 'White has just played a natural move that loses.', task: 'Find what is wrong with it. Solve five.', want: { trap: true, max: 1000 }, n: 5 },
      { t: 'drill', h: 'Deeper traps', b: S, text: 'More buttons, more to see.', task: 'Solve five.', want: { trap: true, min: 1000, max: 1600 }, n: 5 },
      { t: 'drill', h: 'The hard ones', b: S, text: 'Strong players fall into these.', task: 'Solve three.', want: { trap: true, min: 1600 }, n: 3 },
    ],
  },
  {
    id: 'openings', name: 'Openings', line: 'Seven first moves and the names that follow.',
    steps: [
      { t: 'move', h: 'Single Corner', b: S, text: 'Old Faithful, 11 to 15, is the classic start. When White answers 22 to 18 you must take, and the first swap is on.', task: 'Play 11 to 15, then take, then take the centre back.', line: '11-15 22-18 15x22 25x18 8-11', hint: 'After the swap, bring 8 up to 11.', done: 'An even swap. Both sides have opened up, and the centre is still being decided.' },
      { t: 'move', h: 'The Cross', b: S, text: 'White can answer straight across your path instead.', task: 'Play 11 to 15, meet the cross with a jump from the side, and build behind it.', line: '11-15 23-18 8-11 27-23 4-8', hint: 'Bring your back buttons forward: 8 to 11, then 4 to 8.', done: 'You kept the row together and let White come to you.' },
      { t: 'move', h: 'Will o\u2019 the Wisp', b: S, text: 'After 11 to 15 and 23 to 19, Red can slip to the side.', task: 'Play 11 to 15, then 9 to 13.', line: '11-15 23-19 9-13', hint: '9 to 13 goes to the edge.', done: 'A small light in the marsh: it looks harmless and leads people astray.' },
      { t: 'move', h: 'The Fife', b: S, text: 'James Wyllie of Fifeshire made this famous in 1847.', task: 'Play 11 to 15, 9 to 14, then 5 to 9.', line: '11-15 23-19 9-14 22-17 5-9', hint: 'After White comes to 17, support from 5.', done: 'Red invites the exchange and gets a strong centre for it.' },
      { t: 'move', h: 'The Bristol', b: S, text: 'Not every opening goes to the middle first.', task: 'Play 11 to 16, then swap with 16 to 19.', line: '11-16 24-20 16-19 23x16 12x19', hint: 'Step in front of the white row and take back.', done: 'Your button on 19 is a thorn. White has to play around it.' },
      { t: 'read', h: 'There are 302 more', b: S, text: 'Serious events draw the first three moves by lot, so nobody can hide in one opening. The Openings page has 302 of these starts, each with the engine\u2019s verdict and a full game.' },
    ],
  },
  {
    id: 'the-move', name: 'Who has the move', line: 'The oldest secret in checkers.',
    steps: [
      { t: 'read', h: 'Two buttons meet', b: pos('R 14 W 22'), side: -1, text: 'One row between them, and White has to step. Both ways it lands next to the red button and gets taken. Whoever does not have to step has the move.' },
      { t: 'pick', h: 'You can count it', b: pos('R 7 10 W 23 27 18'), text: 'You do not have to guess. On your turn, look only at rows that start from your side: the first, third, fifth and seventh. Count every button in them, both colours. If the number is odd, you have the move.', task: 'Tap every button standing in rows 1, 3, 5 and 7.', squares: [10, 18, 27], hint: 'Those are squares 1 to 4, 9 to 12, 17 to 20 and 25 to 28.', done: 'Three is odd, so Red has the move.' },
      { t: 'move', h: 'Use it', b: pos('R 10 W 23'), text: 'Red has the move here. Keep facing the other button and it runs out of safe steps.', task: 'Step forward and stay in front.', line: '10-15', hint: 'Do not run past. Meet it.', done: 'Now White has two moves, and both step into a jump.', best: true },
      { t: 'move', h: 'A swap changes it', b: pos('R 12 15 W 23 27'), text: 'White has the move here. An even swap usually hands it to the other side, so when you do not have it, look for a swap.', task: 'Offer the swap that wins.', line: '15-19 23x16 12x19', hint: 'Step in front of 23 and take back from 12.', done: 'One each, and now the last white button has nowhere safe to go.', best: true },
      { t: 'play', h: 'Prove it', b: pos('R 18 22 W 30 31'), text: 'Two against two. Only one first move wins, and the solved endings are playing White.', task: 'Win.', goal: 'win', level: 'loom', done: 'You won with nothing but counting.' },
    ],
  },
  {
    id: 'endgames', name: 'Endgames', line: 'Small numbers, solved to the last move.',
    steps: [
      { t: 'read', h: 'These positions are solved', b: pos('R K14 K15 W K1'), text: 'Every position with four pieces or fewer was worked out in full, about 6.4 million of them. The app knows who wins and in how many moves. No guessing.' },
      { t: 'play', h: 'Two kings against one', b: pos('R K11 K22 W K5'), text: 'The lone king wants its double corner. Get there first, give one square, take the other.', task: 'Catch it. Perfect play takes 12 moves.', goal: 'win', level: 'loom', done: 'That is the first ending every player learns, and now you have it.' },
      { t: 'play', h: 'Out of the double corner', b: pos('R K14 K15 W K1'), text: 'This is the hardest start for the same ending. White steps between 1 and 5 until you break in.', task: 'Win.', goal: 'win', level: 'loom', done: 'Patience, then one offer at the right moment.' },
      { t: 'play', h: 'First Position', b: pos('R K22 K27 W K8 30'), text: 'A king and a button hold out against two kings. It is one of the oldest studied endings in the game.', task: 'Win for Red.', goal: 'win', level: 'loom', done: 'The button in the corner was a prisoner the whole time.' },
      { t: 'read', h: 'See all of them', b: pos('R K14 K15 W K1'), text: 'On the Endings page you can put up to four pieces anywhere, see the result for every square, and play it out against perfect defence.' },
    ],
  },
  {
    id: 'model-games', name: 'Model games', line: 'Guess the next move in a full game.',
    steps: [
      { t: 'read', h: 'Read a whole game', b: S, text: 'The engine has played one model game for every one of the 302 starts. Guessing the next move, then seeing the answer, is the quickest way to learn a new position.' },
      { t: 'drill', h: 'A mix from everywhere', b: S, text: 'By now you know gifts, sweeps, traps and crowns. These could be any of them.', task: 'Solve five.', want: { min: 1200, max: 1900 }, n: 5 },
      { t: 'play', h: 'Finish the quilt', b: S, text: 'A full game from the first move against the Tailor, who looks four moves ahead.', task: 'Win, and the last patch is sewn.', goal: 'win', level: 'tailor', done: 'The quilt is whole. It is yours.' },
    ],
  },
]
export const lessonIndex = (id: string) => LESSONS.findIndex(l => l.id === id)
