/** The rooms and everything taught in them. test/lessons.test.ts plays every line, and test/lessons.check.mts asks the engine. */
import type { Stroke } from '../ui/Board.tsx'
import type { Tone } from '../ui/bits.tsx'
import type { Id } from './names.ts'

interface Base { h: string; text: string }
interface Pic { fen: string; strokes?: Stroke[]; rings?: string[] }
export type Step = Base & (
  | ({ t: 'read' } & Pic)
  /** Play a line. The other side answers by itself. `after` holds the moves that lead to it. */
  | ({ t: 'move'; task: string; line: string; or?: string[]; hint: string; done: string; after?: string; book?: true } & Omit<Pic, 'fen'> & { fen?: string })
  | ({ t: 'pick'; task: string; squares: string[]; hint: string; done: string } & Pic)
  /** One piece collects every mark. `quiet` means it may not step where it can be taken. */
  | { t: 'walk'; task: string; fen: string; from: string; goals: string[]; done: string; quiet?: true }
  | ({ t: 'ask'; q: string; options: string[]; ok: number; done: string } & Pic)
  | { t: 'play'; task: string; fen: string; goal: 'mate' | 'promote' | 'draw'; done: string }
  | { t: 'drill'; themes: string[]; min: number; max: number; n: number }
  /** Real positions. Find the pattern by tapping one of its squares. */
  | { t: 'spot'; id: Id; n: number }
  /** Real positions. Choose the right name. */
  | { t: 'name'; ids: string[]; n: number }
  /** Play the moves of a famous game. */
  | { t: 'guess'; game: string; from: number; to: number; done: string }
)
export interface Lesson { id: string; name: string; line: string; steps: Step[] }
export interface Room { id: string; name: string; line: string; tone: Tone; themes: string[]; lessons: Lesson[] }

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const w = (s: string) => `${s} w - - 0 1`
const b = (s: string) => `${s} b - - 0 1`
const EMPTY = w('8/8/8/8/8/8/8/8')

export const ROOMS: Room[] = [
  { id: 'board', name: 'The board', line: 'Squares, pawns, and what things are worth', tone: 'mist', themes: ['hangingPiece', 'promotion', 'advancedPawn', 'enPassant'], lessons: [
    { id: 'squares', name: 'Sixty-four squares', line: 'Find your way around', steps: [
      { t: 'read', h: 'This is the whole world', text: 'Eight files go up, a to h. Eight rows go across, 1 to 8. A square takes its name from both, so e4 is file e, row 4.', fen: EMPTY, rings: ['e4'] },
      { t: 'pick', h: 'Say it, then find it', text: 'File first, then row.', task: 'Tap f7, then c2.', fen: START, squares: ['f7', 'c2'], hint: 'The letter is along the bottom. The number is on the left.', done: 'You can read any square on the board now.' },
      { t: 'pick', h: 'A light corner on the right', text: 'Boards get set up the wrong way round all the time, even in films. The corner by your right hand has to be light.', task: 'Tap the light corner nearest to you.', fen: EMPTY, squares: ['h1'], hint: 'It is on file h, row 1.', done: 'Light on the right, every time.' },
      { t: 'ask', h: 'Where the queens stand', text: 'At the start each queen stands on a square of her own colour. The white queen is on d1.', q: 'What colour is d1?', fen: START, rings: ['d1', 'd8'], options: ['Light', 'Dark'], ok: 0, done: 'White queen on light, black queen on dark. The kings take the squares next to them.' },
    ] },
    { id: 'pawn', name: 'The pawn', line: 'Small steps, big dreams', steps: [
      { t: 'move', h: 'It only goes forward', text: 'A pawn walks one square straight ahead. On its very first move it may take two.', task: 'Take the big first step with the pawn on e2.', fen: START, line: 'e4', hint: 'From e2 to e4.', done: 'It can never go back, so every pawn move is for ever.' },
      { t: 'move', h: 'It takes sideways', text: 'A pawn captures one square ahead on the diagonal. That is the only time it leaves its file.', task: 'Take one of the pawns.', fen: w('4k3/8/8/3p1p2/4P3/8/8/4K3'), line: 'exd5', or: ['exf5'], hint: 'Look one step ahead, to the left and to the right.', done: 'Straight to walk, slanted to take.' },
      { t: 'ask', h: 'Face to face', text: 'Two pawns meet head on.', q: 'How many moves does the white pawn have?', fen: w('4k3/8/8/4p3/4P3/8/8/4K3'), options: ['None', 'One', 'Two'], ok: 0, done: 'It cannot take straight ahead and it cannot go round. Locked pawns shape the whole game.' },
      { t: 'move', h: 'Taking in passing', text: 'Black has just jumped two squares and landed beside your pawn. For one move only you may take it as if it had moved one.', task: 'Take the d-pawn in passing.', fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', line: 'exd6', hint: 'Your pawn goes to d6.', done: 'The rule is called en passant. Next move it would have been too late.' },
      { t: 'move', h: 'The last row', text: 'A pawn that reaches the far side turns into any piece you like except a king.', task: 'Go to the end and choose a queen.', fen: w('7k/P7/8/8/8/8/8/K7'), line: 'a8=Q', hint: 'One step, then pick the queen.', done: 'That is why a small pawn near the end is worth so much.' },
      { t: 'move', h: 'Not always a queen', text: 'Black\u2019s queen and king stand a knight\u2019s jump away from e8.', task: 'Promote to the piece that attacks both.', fen: w('8/2q1P1k1/8/8/8/8/8/K7'), line: 'e8=N', hint: 'Choose the knight.', done: 'Rare, and very satisfying.' },
      { t: 'drill', h: 'Pawns that run', text: 'From real games. The other side moves first, then you.', themes: ['promotion', 'advancedPawn'], min: 400, max: 1000, n: 4 },
    ] },
    { id: 'worth', name: 'What pieces are worth', line: 'A price list for trades', steps: [
      { t: 'read', h: 'Count in pawns', text: 'A knight or a bishop is worth about three pawns, a rook five, the queen nine. The king has no price, because losing him ends the game.', fen: w('4k3/8/8/8/8/8/8/RNBQK3') },
      { t: 'ask', h: 'Is this a good trade?', text: 'Someone offers you a rook for your bishop and your knight.', q: 'Do you give up both?', fen: w('4k3/8/8/8/8/8/8/1NB1K2r'), options: ['No, that is six for five', 'Yes, a rook is bigger'], ok: 0, done: 'Right. In the middle of a game two small pieces also do more work than one rook.' },
      { t: 'move', h: 'Free things first', text: 'Before every move, look for a piece that nothing protects.', task: 'Take the piece that costs you nothing.', fen: w('r3k3/ppp2p2/8/3n4/8/8/PP3P2/3RK2B'), line: 'Bxd5', or: ['Rxd5'], hint: 'Follow the long diagonal from your bishop.', done: 'A whole knight for free. Then ask the same question about your own pieces.' },
      { t: 'drill', h: 'Take what is loose', text: 'Something here is not protected well enough.', themes: ['hangingPiece'], min: 400, max: 900, n: 6 },
    ] },
  ] },
  { id: 'lines', name: 'Rook and bishop', line: 'Straight lines and slanted ones', tone: 'blue', themes: ['skewer', 'xRayAttack', 'rookEndgame', 'bishopEndgame', 'doubleBishopMate'], lessons: [
    { id: 'rook', name: 'The rook', line: 'As far as it likes', steps: [
      { t: 'walk', h: 'Straight as a wall', text: 'The rook goes any distance along a file or a row.', task: 'Collect all three marks.', fen: w('8/8/8/8/8/8/8/R7'), from: 'a1', goals: ['a6', 'g6', 'g2'], done: 'Three moves, three long lines.' },
      { t: 'walk', h: 'It cannot jump', text: 'Your own pawns are in the way, so you have to go round.', task: 'Reach both marks.', fen: w('8/8/2P2P2/8/P1P5/8/3P4/R7'), from: 'a1', goals: ['b5', 'h7'], done: 'Rooks hate clutter. They want empty lines.' },
      { t: 'ask', h: 'Reach', text: 'Put a rook on any square of an empty board.', q: 'How many squares can it reach?', fen: w('8/8/8/3R4/8/8/8/8'), strokes: [{ t: 'r', from: 'd5', to: 'd8' }, { t: 'r', from: 'd5', to: 'd1' }, { t: 'r', from: 'd5', to: 'a5' }, { t: 'r', from: 'd5', to: 'h5' }], options: ['Always 14', 'More in the middle', 'More at the edge'], ok: 0, done: 'Fourteen from everywhere. No other piece is so even.' },
      { t: 'spot', h: 'Open files', text: 'A file with no pawns is a road into the other side. Real games from here on.', id: 'open-file', n: 3 },
      { t: 'spot', h: 'The seventh row', text: 'A rook on the seventh eats pawns from the side and shuts the king in.', id: 'seventh', n: 3 },
    ] },
    { id: 'bishop', name: 'The bishop', line: 'One colour for life', steps: [
      { t: 'walk', h: 'Always on the slant', text: 'The bishop goes any distance on a diagonal.', task: 'Collect all three marks.', fen: w('8/8/8/8/8/8/8/2B5'), from: 'c1', goals: ['h6', 'f8', 'a3'], done: 'You never left the dark squares.' },
      { t: 'ask', h: 'Half a world', text: 'This bishop stands on a dark square.', q: 'Can it ever attack a pawn on a light square?', fen: w('4k3/8/8/3p4/8/8/8/2B1K3'), options: ['No, never', 'Yes, in two moves'], ok: 0, done: 'That is why two bishops are worth more than one and one. Together they see everything.' },
      { t: 'spot', h: 'The longest road', text: 'From corner to corner. Find the bishop that uses it.', id: 'long-diagonal', n: 3 },
      { t: 'spot', h: 'A bishop with no view', text: 'Its own pawns stand on its colour. Find the bad bishop.', id: 'bad-bishop', n: 3 },
    ] },
  ] },
  { id: 'knight', name: 'Knight', line: 'The only one that jumps', tone: 'pink', themes: ['fork', 'smotheredMate', 'knightEndgame'], lessons: [
    { id: 'jump', name: 'The jump', line: 'Two and one', steps: [
      { t: 'walk', h: 'Two and one', text: 'Two squares straight, then one to the side. The turn is part of the move.', task: 'Collect the marks in any order.', fen: w('8/8/8/8/8/8/8/1N6'), from: 'b1', goals: ['c3', 'd5', 'f6'], done: 'Did you see it? It lands on the other colour every time.' },
      { t: 'walk', h: 'Over the wall', text: 'Everything else has to go round. A knight does not care.', task: 'Get out and reach the marks.', fen: w('8/8/8/8/8/PPP5/PPP5/RNB5'), from: 'b1', goals: ['d2', 'e4', 'g5'], done: 'That is why knights often come out first.' },
      { t: 'walk', h: 'Mind the bishops', text: 'Two bishops watch the diagonals. Never step on a square they cover.', task: 'Reach both marks safely.', fen: w('b6b/8/8/8/8/8/8/6N1'), from: 'g1', goals: ['c5', 'f7'], quiet: true, done: 'Planning three jumps ahead is most of knight play.' },
      { t: 'ask', h: 'In the middle or at the edge', text: 'A knight in the middle reaches eight squares.', q: 'How many from the corner?', fen: w('8/8/8/8/8/8/8/N7'), options: ['Two', 'Four', 'Eight'], ok: 0, done: 'A knight on the rim is dim, as the old saying goes.' },
    ] },
    { id: 'homes', name: 'A home for the knight', line: 'Outposts and rims', steps: [
      { t: 'spot', h: 'Outposts', text: 'Deep in enemy ground, on a square no pawn can attack. Find the piece that sits there.', id: 'outpost', n: 4 },
      { t: 'spot', h: 'The octopus', text: 'On the sixth row a protected knight has eight arms. Find it.', id: 'octopus', n: 3 },
      { t: 'spot', h: 'On the rim', text: 'Now the opposite. Find the knight with too little to do.', id: 'rim', n: 3 },
    ] },
  ] },
  { id: 'royals', name: 'Queen and king', line: 'The strongest and the most precious', tone: 'yellow', themes: ['castling', 'exposedKing', 'defensiveMove'], lessons: [
    { id: 'queen', name: 'The queen', line: 'Rook and bishop in one', steps: [
      { t: 'walk', h: 'Every straight line', text: 'The queen moves like a rook or like a bishop, whichever suits her.', task: 'Collect the marks.', fen: w('8/8/8/8/8/8/8/3Q4'), from: 'd1', goals: ['h5', 'e8', 'a4'], done: 'Up to 27 squares from one spot.' },
      { t: 'walk', h: 'She can still be taken', text: 'A pawn is happy to swap itself for a queen. Stay off the squares Black covers.', task: 'Reach both marks safely.', fen: w('8/2p3p1/8/4p3/8/2n5/8/Q7'), from: 'a1', goals: ['a7', 'h8'], quiet: true, done: 'The more a piece is worth, the more careful it has to be.' },
      { t: 'spot', h: 'Out too early', text: 'A queen that comes out first gets chased. Find her.', id: 'early-queen', n: 3 },
    ] },
    { id: 'check', name: 'Check', line: 'Three ways out', steps: [
      { t: 'move', h: 'Run', text: 'The king is under attack. That is check, and you must deal with it at once.', task: 'Move the king to safety.', fen: w('6k1/8/8/8/8/8/5PP1/r5K1'), line: 'Kh2', hint: 'The rook covers the whole first row.', done: 'Running is the first way out.' },
      { t: 'move', h: 'Block', text: 'The king has nowhere to run. Put something in between.', task: 'Close the line.', fen: w('4r1k1/8/8/8/8/8/3P1P2/3QKB2'), line: 'Be2', or: ['Qe2'], hint: 'The check comes down the e-file.', done: 'Use the cheap piece when you can.' },
      { t: 'move', h: 'Take', text: 'The best answer is often to remove the attacker.', task: 'Take the knight.', fen: w('4k3/8/8/8/8/2n5/1P6/1R1K4'), line: 'bxc3', hint: 'The pawn takes on the slant.', done: 'You cannot block a knight, so it is run or take.' },
    ] },
    { id: 'castle', name: 'Castling', line: 'Two pieces, one move', steps: [
      { t: 'move', h: 'Into the corner', text: 'Once in a game the king goes two squares towards a rook, and the rook hops over him.', task: 'Castle on the short side.', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', line: 'O-O', hint: 'Move the king from e1 to g1.', done: 'The king is safe and the rook has joined the game.' },
      { t: 'ask', h: 'When it is not allowed', text: 'Neither piece may have moved before, and nothing may stand between them. The king may not be in check, cross an attacked square, or land on one.', q: 'Can White castle here?', fen: '4k3/8/b7/8/8/8/5PPP/4K2R w K - 0 1', strokes: [{ t: 'b', from: 'a6', to: 'f1' }], options: ['No, the bishop covers f1', 'Yes'], ok: 0, done: 'The rook may be attacked. The king\u2019s road may not.' },
      { t: 'spot', h: 'Still in the middle', text: 'The centre is opening and one king has not moved to safety. Find him.', id: 'uncastled', n: 3 },
      { t: 'drill', h: 'Punish it', text: 'Kings without cover, from real games.', themes: ['exposedKing', 'attackingF2F7'], min: 500, max: 1100, n: 5 },
    ] },
    { id: 'stalemate', name: 'Stalemate', line: 'The draw that hurts', steps: [
      { t: 'ask', h: 'Nobody won', text: 'Black is to move, is not in check, and has no legal move.', q: 'What is this?', fen: b('7k/5Q2/6K1/8/8/8/8/8'), options: ['Stalemate, a draw', 'Checkmate', 'Black loses a turn'], ok: 0, done: 'With a whole queen more, White only gets a draw.' },
      { t: 'move', h: 'Finish it properly', text: 'Same corner, better move.', task: 'Give checkmate.', fen: w('7k/8/5K2/8/8/8/8/6Q1'), line: 'Qg7#', hint: 'The king protects the queen right next to Black.', done: 'When you are far ahead, always leave a move or give check.' },
      { t: 'spot', h: 'Feel the danger', text: 'One side is nearly out of moves. Tap that king.', id: 'stalemate', n: 2 },
    ] },
  ] },
  { id: 'mate', name: 'Checkmate', line: 'How games end', tone: 'red', themes: ['mateIn1', 'mateIn2', 'mateIn3', 'backRankMate', 'smotheredMate', 'hookMate', 'arabianMate', 'anastasiaMate', 'operaMate', 'bodenMate', 'dovetailMate', 'epauletteMate'], lessons: [
    { id: 'first-mates', name: 'First mates', line: 'Three shapes to know by heart', steps: [
      { t: 'move', h: 'The ladder', text: 'One rook holds the seventh row. The king has only the last one left.', task: 'Give mate with the other rook.', fen: w('6k1/R7/1R6/8/8/8/8/6K1'), line: 'Rb8#', hint: 'Go to the row the king stands on.', done: 'Two heavy pieces take turns, like climbing a ladder.' },
      { t: 'move', h: 'The back row', text: 'The black pawns look like a shelter. They are also a wall.', task: 'Give mate in one.', fen: w('6k1/5ppp/8/8/8/8/8/R5K1'), line: 'Ra8#', hint: 'All the way up.', done: 'More beginner games end like this than any other way. Give your own king a window.' },
      { t: 'move', h: 'Face to face', text: 'The white king takes away three squares. The queen does the rest.', task: 'Give mate in one.', fen: w('4k3/8/4K3/8/8/8/8/6Q1'), line: 'Qg8#', hint: 'Check along the last row.', done: 'King and queen always work as a team.' },
      { t: 'drill', h: 'Mate in one', text: 'Real games. One move ends it.', themes: ['mateIn1'], min: 400, max: 900, n: 8 },
    ] },
    { id: 'basic-mates', name: 'Finish the game', line: 'Against the engine', steps: [
      { t: 'play', h: 'Two rooks', text: 'Take one row with each rook and walk the king to the edge. If he comes close, slide the rook to the far side.', task: 'Give mate.', fen: w('8/8/8/4k3/8/8/8/R3K2R'), goal: 'mate', done: 'You never needed your king.' },
      { t: 'play', h: 'King and queen', text: 'Keep the queen a knight\u2019s jump away from the king and he gets pushed to the edge. Then bring your own king.', task: 'Give mate. Watch out for stalemate.', fen: w('8/8/8/4k3/8/8/8/3QK3'), goal: 'mate', done: 'Now every extra pawn is a win waiting to happen.' },
      { t: 'play', h: 'King and rook', text: 'Cut off a row with the rook. Walk your king up until the two kings face each other, then check from the side.', task: 'Give mate. It can take fifteen moves or more.', fen: w('8/8/8/4k3/8/8/8/R3K3'), goal: 'mate', done: 'This one separates players who know from players who hope.' },
    ] },
    { id: 'mate-names', name: 'Mates with names', line: 'Shapes that come back', steps: [
      { t: 'move', h: 'Smothered', text: 'The king has built his own prison.', task: 'Give mate with the knight.', fen: w('6rk/6pp/8/6N1/8/8/8/6K1'), line: 'Nf7#', hint: 'Where does the knight give check?', done: 'No other piece could do this.' },
      { t: 'move', h: 'The full smother', text: 'Double check, a queen thrown in, and the knight. Players have loved this since 1497.', task: 'Find all three moves.', fen: w('r4rk1/5Npp/8/8/2Q5/8/8/6K1'), line: 'Nh6+ Kh8 Qg8+ Rxg8 Nf7#', hint: 'Open the diagonal with check, then give the queen.', done: 'If you see this once in your own game, you will never forget the day.' },
      { t: 'name', h: 'Name the mate', text: 'These are final positions.', ids: ['smotheredMate', 'backRankMate', 'anastasiaMate', 'arabianMate', 'bodenMate', 'operaMate', 'dovetailMate', 'hookMate', 'epauletteMate', 'swallowstailMate'], n: 8 },
      { t: 'drill', h: 'Now find them', text: 'Each one ends in a mate with a name.', themes: ['smotheredMate', 'anastasiaMate', 'arabianMate', 'hookMate', 'operaMate', 'bodenMate'], min: 900, max: 1500, n: 6 },
    ] },
    { id: 'mate-longer', name: 'Two and three moves', line: 'See it before you play it', steps: [
      { t: 'drill', h: 'Mate in two', text: 'Start with checks. Every answer has to be covered.', themes: ['mateIn2'], min: 800, max: 1500, n: 6 },
      { t: 'drill', h: 'Mate in three', text: 'Do not move until you have seen the last picture.', themes: ['mateIn3'], min: 1300, max: 2000, n: 5 },
    ] },
  ] },
  { id: 'forks', name: 'Forks', line: 'One piece, two threats', tone: 'pink', themes: ['fork', 'hangingPiece', 'trappedPiece'], lessons: [
    { id: 'fork', name: 'The double attack', line: 'Every piece can do it', steps: [
      { t: 'move', h: 'The family fork', text: 'The knight attacks two pieces that cannot attack it back.', task: 'Attack king and rook, then take.', fen: w('r3k3/8/8/3N4/8/8/8/4K3'), line: 'Nc7+ Kd7 Nxa8', hint: 'Find a square that touches e8 and a8.', done: 'Check comes first, so the rook has to wait.' },
      { t: 'move', h: 'Even a pawn', text: 'A pawn is the cheapest forking piece there is.', task: 'Attack two pieces at once.', fen: w('4k3/8/2n1r3/8/3P4/8/8/6K1'), line: 'd5', hint: 'One step.', done: 'One of them is lost.' },
      { t: 'move', h: 'The queen looks both ways', text: 'The rook in the corner is not protected.', task: 'Give check and attack the rook, then collect it.', fen: w('r5k1/6pp/8/8/8/8/5PPP/3Q2K1'), line: 'Qd5+ Kh8 Qxa8#', hint: 'One square in the middle sees both a8 and g8.', done: 'Loose pieces are what forks are made of.' },
      { t: 'drill', h: 'Find the fork', text: 'From real games.', themes: ['fork'], min: 600, max: 1100, n: 7 },
    ] },
    { id: 'loose', name: 'Loose pieces', line: 'See the target first', steps: [
      { t: 'spot', h: 'What is not protected?', text: 'Scan the board for pieces nobody looks after.', id: 'loose', n: 4 },
      { t: 'spot', h: 'No way out', text: 'It is attacked, and every square it can go to is covered. Find the trapped piece.', id: 'trapped', n: 3 },
      { t: 'drill', h: 'Set the trap', text: 'Win a piece that has run out of squares.', themes: ['trappedPiece', 'fork'], min: 1200, max: 1800, n: 6 },
    ] },
  ] },
  { id: 'pins', name: 'Pins and skewers', line: 'Two pieces on one line', tone: 'green', themes: ['pin', 'skewer', 'discoveredAttack', 'discoveredCheck', 'doubleCheck', 'xRayAttack'], lessons: [
    { id: 'pin', name: 'The pin', line: 'It dare not move', steps: [
      { t: 'move', h: 'Nailed down', text: 'The black queen stands in front of her king on a diagonal.', task: 'Pin her.', fen: w('4k3/3q4/8/8/8/8/2P1B3/1R2K3'), line: 'Bb5', hint: 'Get on the line from a4 to e8.', done: 'She may take the bishop, but the rook takes back.' },
      { t: 'move', h: 'Hit it again', text: 'The knight is pinned by the rook. It cannot leave the file.', task: 'Attack it with something small.', fen: w('4k3/8/4n3/8/3P4/8/8/4R1K1'), line: 'd5', hint: 'The pawn does it.', done: 'A pinned piece is a target, not a defender.' },
      { t: 'spot', h: 'Pinned to the king', text: 'Find the piece that is not allowed to move.', id: 'pin-king', n: 4 },
      { t: 'drill', h: 'Use the pin', text: 'From real games.', themes: ['pin'], min: 700, max: 1300, n: 6 },
    ] },
    { id: 'skewer', name: 'The skewer', line: 'A pin turned round', steps: [
      { t: 'move', h: 'Straight through', text: 'The king is in front this time, and he has to step aside.', task: 'Check, then take what was behind.', fen: w('8/1q6/8/3k4/8/8/4B3/6K1'), line: 'Bf3+ Kd4 Bxb7', hint: 'Get on the long diagonal.', done: 'The bigger piece is in front. That is the whole difference.' },
      { t: 'spot', h: 'See the line', text: 'Tap the piece in front or the one behind it.', id: 'skewer', n: 3 },
      { t: 'drill', h: 'Skewers', text: 'From real games.', themes: ['skewer'], min: 800, max: 1500, n: 6 },
    ] },
    { id: 'discover', name: 'Discoveries', line: 'Step aside and fire', steps: [
      { t: 'move', h: 'Two checks at once', text: 'The knight stands between your rook and the king.', task: 'Move it so that everything happens together.', fen: w('2q1k3/8/8/8/4N3/8/8/4R1K1'), line: 'Nd6+ Kd7 Nxc8', hint: 'Which knight move also hits the queen?', done: 'In a double check the king has to move. Nothing else helps.' },
      { t: 'spot', h: 'Loaded lines', text: 'A piece hides its own long-range friend. Find it.', id: 'discovery', n: 3 },
      { t: 'drill', h: 'Fire', text: 'Discovered attacks and double checks.', themes: ['discoveredAttack', 'discoveredCheck', 'doubleCheck'], min: 900, max: 1600, n: 7 },
    ] },
  ] },
  { id: 'openings', name: 'Opening well', line: 'The first ten moves', tone: 'sky', themes: ['attackingF2F7', 'castling', 'operaMate', 'intermezzo'], lessons: [
    { id: 'three-jobs', name: 'Three jobs', line: 'Centre, pieces, king', steps: [
      { t: 'ask', h: 'What is an opening for?', text: 'A pawn in the centre, knights and bishops out, king in the corner. After that the rooks can see each other.', q: 'Which of these does the most?', fen: START, options: ['e4, Nf3, Bc4 and castle', 'h4, Rh3 and a3', 'e4, Qh5 and Qxe5'], ok: 0, done: 'Each of those moves does a job, and none of them is done twice.' },
      { t: 'move', h: 'The Italian Game', text: 'Five hundred years old and still played at the top.', task: 'Play White. The moves you need are the natural ones.', line: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O', book: true, hint: 'Pawn to e4, knight to f3, bishop to c4, small pawn moves, castle.', done: 'Everything has a purpose, and the king is safe on move six.' },
      { t: 'move', h: 'Stop the four-move mate', text: 'White has queen and bishop aimed at f7. You are Black.', task: 'Close the road and come out with a gain.', after: 'e4 e5 Bc4 Nc6 Qh5', line: 'g6 Qf3 Nf6', book: true, hint: 'Push the queen away with a pawn, then block the file with a knight.', done: 'The queen has wasted two moves and you have two pieces ready.' },
      { t: 'spot', h: 'Who is behind?', text: 'One side still has three or more small pieces at home. Tap one.', id: 'undeveloped', n: 3 },
    ] },
    { id: 'white-lines', name: 'First moves for White', line: 'Three openings you can trust', steps: [
      { t: 'move', h: 'The Spanish Game', text: 'The bishop looks at the knight that protects e5.', task: 'Play White.', line: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1', book: true, hint: 'The bishop goes to b5, steps back to a4, and then you castle.', done: 'More world title games began like this than any other way.' },
      { t: 'move', h: 'The Queen\u2019s Gambit', text: 'Offer a side pawn to pull a centre pawn away.', task: 'Play White.', line: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3', book: true, hint: 'Pawns to d4 and c4, then knight c3 and bishop g5.', done: 'It is hardly a gambit, because Black cannot keep the pawn.' },
      { t: 'move', h: 'The London System', text: 'Nearly the same set-up against everything.', task: 'Play White.', line: 'd4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2', book: true, hint: 'Bishop out before the e-pawn closes the door.', done: 'Solid, quick to learn, and harder to beat than it looks.' },
    ] },
    { id: 'black-lines', name: 'Answers for Black', line: 'Against e4 and d4', steps: [
      { t: 'move', h: 'The Sicilian', text: 'Fight for d4 from the side. The game gets sharp.', task: 'Play Black up to the Najdorf.', after: 'e4', line: 'c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', book: true, hint: 'c5, d6, take on d4, knight f6, then a small pawn move at the edge.', done: 'This was the weapon of Fischer and Kasparov.' },
      { t: 'move', h: 'The Caro-Kann', text: 'Support d5 first, and get the bishop out before closing the door.', task: 'Play Black.', after: 'e4', line: 'c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6', book: true, hint: 'c6, d5, take on e4, bishop to f5.', done: 'A quiet, tough answer.' },
      { t: 'move', h: 'The French', text: 'Let White have the centre, then hit it from below.', task: 'Play Black.', after: 'e4', line: 'e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6', book: true, hint: 'e6, d5, c5, and everything points at d4.', done: 'Everything Black does is about the pawn on d4.' },
      { t: 'move', h: 'The King\u2019s Indian', text: 'Give White the centre, castle, and then break it.', task: 'Play Black.', after: 'd4', line: 'Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5', book: true, hint: 'Knight f6, bishop g7, castle, then e5.', done: 'White wins on one side of the board and Black mates on the other. In theory.' },
      { t: 'move', h: 'Queen\u2019s Gambit declined', text: 'Hold the centre and build from there.', task: 'Play Black.', after: 'd4 d5 c4', line: 'e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6', book: true, hint: 'e6, knight f6, bishop e7, castle.', done: 'Every world champion has played this.' },
    ] },
    { id: 'traps', name: 'Famous traps', line: 'Know them from both sides', steps: [
      { t: 'move', h: 'L\u00e9gal\u2019s mate', text: 'Black pins your knight to the queen and feels safe. Paris, around 1750.', task: 'Break the pin in the rudest way.', after: 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6', line: 'Nxe5 Bxd1 Bxf7+ Ke7 Nd5#', hint: 'What if the queen does not matter?', done: 'If Black does not take the queen, you are simply a pawn up.' },
      { t: 'move', h: 'The Fried Liver', text: 'Black has just taken on d5 with the knight.', task: 'Drag the king into the open.', after: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5', line: 'Nxf7 Kxf7 Qf3+ Ke6 Nc3', book: true, hint: 'The knight jumps onto f7.', done: 'The king has to stay in the middle to hold d5. Black should play Na5 instead of taking.' },
      { t: 'move', h: 'Smothered on move six', text: 'White played b3 and a few quiet moves too many. You are Black.', task: 'Give mate.', after: 'd4 Nf6 c4 e5 dxe5 Ng4 Bf4 Nc6 Nf3 Bb4+ Nbd2 Qe7 a3 Ngxe5 axb4', line: 'Nd3#', hint: 'The pawn on e2 is pinned to the king.', done: 'This is the Budapest trap. The queen holds the pawn and the knight does the rest.' },
      { t: 'drill', h: 'Hit f7', text: 'The weakest square at the start of the game.', themes: ['attackingF2F7'], min: 800, max: 1500, n: 6 },
    ] },
  ] },
  { id: 'structures', name: 'Pawn structures', line: 'The bones of a position', tone: 'sky', themes: ['advancedPawn', 'quietMove', 'pawnEndgame'], lessons: [
    { id: 'weak-pawns', name: 'Weak pawns', line: 'Targets that stand still', steps: [
      { t: 'spot', h: 'Alone', text: 'No pawn on the files beside it. Find the isolated pawn.', id: 'isolated', n: 4 },
      { t: 'spot', h: 'Left behind', text: 'Its neighbours have walked on. Find the backward pawn.', id: 'backward', n: 3 },
      { t: 'spot', h: 'In a queue', text: 'Two on one file. Find the doubled pawns.', id: 'doubled', n: 3 },
    ] },
    { id: 'strong-pawns', name: 'Strong pawns', line: 'The ones that want to run', steps: [
      { t: 'spot', h: 'Nothing in the way', text: 'No enemy pawn can stop it. Find the passed pawn.', id: 'passed', n: 4 },
      { t: 'spot', h: 'With a bodyguard', text: 'A passed pawn held up by another pawn.', id: 'protected-passed', n: 3 },
      { t: 'spot', h: 'Holding hands', text: 'Two passed pawns side by side.', id: 'connected-passed', n: 3 },
      { t: 'drill', h: 'Let them run', text: 'Positions where a far pawn decides.', themes: ['advancedPawn'], min: 1200, max: 1900, n: 6 },
    ] },
    { id: 'squares-weak', name: 'Holes', line: 'Squares, not pieces', steps: [
      { t: 'spot', h: 'A square for ever', text: 'No pawn can cover it again. Find the hole.', id: 'hole', n: 4 },
      { t: 'spot', h: 'Around the king', text: 'The pawns have moved and the bishop is gone. Tap a weak square.', id: 'dark-holes', n: 3 },
    ] },
    { id: 'families', name: 'Families of positions', line: 'The structure tells you the plan', steps: [
      { t: 'ask', h: 'Read the plan from the pawns', text: 'In the French chain White\u2019s pawns point at the king\u2019s side. Black\u2019s point at the queen\u2019s side.', q: 'Where should Black attack?', fen: 'rnbqkbnr/pp3ppp/4p3/2ppP3/3P4/8/PPP2PPP/RNBQKBNR w KQkq - 0 4', strokes: [{ t: 'p', from: 'd4', to: 'e5', k: 2 }, { t: 'p', from: 'e6', to: 'd5', k: 2 }], options: ['At the base, d4', 'At the head, e5', 'On the h-file'], ok: 0, done: 'Attack a chain at its base. Play where your own pawns point.' },
      { t: 'name', h: 'Which family?', text: 'Look at the pawns only.', ids: ['carlsbad', 'iqp', 'maroczy', 'hedgehog', 'stonewall', 'french-chain', 'kings-indian', 'benoni', 'scheveningen', 'dragon', 'boleslavsky', 'slav', 'caro-centre', 'berlin'], n: 10 },
      { t: 'spot', h: 'Fewer against more', text: 'Two pawns march at three to leave a weakness. Tap a pawn of the minority.', id: 'minority-attack', n: 2 },
    ] },
  ] },
  { id: 'endings', name: 'Endings', line: 'Where kings come out to play', tone: 'yellow', themes: ['pawnEndgame', 'rookEndgame', 'queenEndgame', 'bishopEndgame', 'knightEndgame', 'queenRookEndgame', 'zugzwang'], lessons: [
    { id: 'pawn-endings', name: 'King and pawn', line: 'Everything else rests on this', steps: [
      { t: 'ask', h: 'The square', text: 'Draw a square from the pawn to the last row. If the king can step into it, he catches the pawn.', q: 'Black is to move. Does the king get there?', fen: b('8/8/8/P4k2/8/8/8/7K'), options: ['Yes, just in time', 'No'], ok: 1, done: 'The square is a5 to d8. From f5 he can only reach the e-file.' },
      { t: 'move', h: 'The opposition', text: 'When the kings face each other, the one who has to move gives way.', task: 'Take the opposition.', fen: w('8/8/4k3/8/8/4K3/4P3/8'), line: 'Ke4', hint: 'Leave one square between the kings.', done: 'Now Black has to step aside and your king goes in.' },
      { t: 'play', h: 'Lead the pawn home', text: 'Your king stands in front of the pawn on the sixth row. That wins, whoever moves.', task: 'Make a queen.', fen: w('4k3/8/4K3/4P3/8/8/8/8'), goal: 'promote', done: 'King first, pawn second.' },
      { t: 'play', h: 'Now hold it', text: 'You are Black and a pawn down. Stay in front, and when White comes up, step straight back.', task: 'Reach a draw.', fen: b('8/8/4k3/8/4PK2/8/8/8'), goal: 'draw', done: 'Straight back, every time. That saves half a point for life.' },
      { t: 'spot', h: 'Who has it?', text: 'Tap one of the kings in opposition.', id: 'opposition', n: 2 },
      { t: 'drill', h: 'Pawn endings', text: 'Count, then move.', themes: ['pawnEndgame'], min: 800, max: 1500, n: 6 },
    ] },
    { id: 'rook-endings', name: 'Rook endings', line: 'Two positions to know cold', steps: [
      { t: 'play', h: 'Build a bridge', text: 'The Lucena position. Chase the black king one file further, put your rook on the fourth row, then walk out and block the checks.', task: 'Make a queen that stays on the board.', fen: w('1K1k4/1P6/8/8/8/8/r7/2R5'), goal: 'promote', done: 'If you can reach this, you win. So now you know what to aim for.' },
      { t: 'play', h: 'Hold the sixth', text: 'The Philidor position. You are Black. Keep your rook on the sixth row until the pawn steps there, then go far behind and give checks.', task: 'Reach a draw.', fen: b('4k3/R7/8/3KP3/8/8/1r6/8'), goal: 'draw', done: 'And if you can reach this one, you do not lose.' },
      { t: 'spot', h: 'Rooks belong behind', text: 'Find the rook that stands behind a passed pawn.', id: 'behind', n: 3 },
      { t: 'drill', h: 'Rook endings', text: 'From real games.', themes: ['rookEndgame'], min: 1000, max: 1700, n: 6 },
    ] },
    { id: 'draws', name: 'Draws worth knowing', line: 'When more is not enough', steps: [
      { t: 'ask', h: 'The wrong bishop', text: 'White has a bishop and a pawn more. The pawn promotes on a dark square, and the bishop walks on light ones.', q: 'Can White win?', fen: w('7k/8/6K1/7P/8/3B4/8/8'), options: ['No, the king never leaves the corner', 'Yes, easily'], ok: 0, done: 'The bishop cannot drive him out of h8. It is a draw or stalemate.' },
      { t: 'ask', h: 'Two knights', text: 'Six points of material against nothing.', q: 'Can White force mate?', fen: w('8/8/8/4k3/8/8/8/1N2K1N1'), options: ['No', 'Yes, in about thirty moves'], ok: 0, done: 'Mate is possible only if Black helps.' },
      { t: 'spot', h: 'Different colours', text: 'Bishops that never meet. Often a draw even two pawns down. Tap one.', id: 'opposite-ending', n: 2 },
      { t: 'drill', h: 'No good move left', text: 'Zugzwang: the other side would love to pass.', themes: ['zugzwang'], min: 1300, max: 2200, n: 5 },
    ] },
  ] },
  { id: 'calculation', name: 'Calculation', line: 'Seeing further than one move', tone: 'red', themes: ['sacrifice', 'attraction', 'deflection', 'capturingDefender', 'clearance', 'interference', 'intermezzo', 'quietMove', 'mateIn4', 'mateIn5', 'underPromotion'], lessons: [
    { id: 'forcing', name: 'Checks, captures, threats', line: 'The order to look in', steps: [
      { t: 'read', h: 'Forcing moves first', text: 'A check leaves few answers. A capture leaves a few more. A threat leaves some. Everything else leaves too many to count, so look at it last.', fen: '3r2k1/pp3ppp/8/8/8/8/PP3PPP/3R2K1 w - - 0 1', strokes: [{ t: 'r', from: 'd1', to: 'd8' }] },
      { t: 'spot', h: 'One guard, two jobs', text: 'It protects two attacked pieces. Find the overworked defender.', id: 'overloaded', n: 3 },
      { t: 'drill', h: 'Remove the defender', text: 'Take it, drag it away, or give it too much to do.', themes: ['deflection', 'capturingDefender'], min: 1200, max: 1700, n: 6 },
      { t: 'drill', h: 'Come here', text: 'Give something up so that a piece lands on the wrong square.', themes: ['attraction', 'sacrifice'], min: 1300, max: 1900, n: 6 },
    ] },
    { id: 'hidden', name: 'Moves people miss', line: 'Quiet, in between, and backwards', steps: [
      { t: 'drill', h: 'The in-between move', text: 'You do not have to take back at once.', themes: ['intermezzo'], min: 1400, max: 2000, n: 5 },
      { t: 'drill', h: 'The quiet move', text: 'No check, no capture, and no answer.', themes: ['quietMove'], min: 1500, max: 2200, n: 5 },
      { t: 'drill', h: 'Clear the way, cut the line', text: 'Your own piece can be the problem. So can a line of theirs.', themes: ['clearance', 'interference'], min: 1500, max: 2200, n: 5 },
    ] },
    { id: 'deep', name: 'Long and hard', line: 'For the evening', steps: [
      { t: 'drill', h: 'Mate in four and five', text: 'Take as long as you like.', themes: ['mateIn4', 'mateIn5'], min: 1800, max: 2600, n: 5 },
      { t: 'drill', h: 'Find the defence', text: 'You are the one in trouble. There is one way to hold.', themes: ['defensiveMove'], min: 1600, max: 2400, n: 5 },
      { t: 'drill', h: 'Master level', text: 'Anything can happen in these.', themes: ['sacrifice', 'quietMove', 'deflection', 'attraction', 'interference'], min: 2200, max: 2900, n: 6 },
    ] },
  ] },
  { id: 'attack', name: 'The masters', line: 'Play their moves yourself', tone: 'mist', themes: ['kingsideAttack', 'queensideAttack', 'sacrifice', 'pillsburysMate', 'morphysMate', 'blindSwineMate'], lessons: [
    { id: 'opera', name: 'The Opera Game', line: 'Morphy, Paris, 1858', steps: [
      { t: 'guess', h: 'You are Morphy', text: 'You are at the opera and two noblemen want a game. Bring out a piece with every move.', game: 'The Opera Game', from: 12, to: 33, done: 'Seventeen moves. Every piece came out, and in the end the last two gave mate.' },
      { t: 'ask', h: 'Why did it work?', text: 'Black made three moves with the queen and kept the king in the middle.', q: 'What gave Morphy his attack?', fen: '1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b k - 1 17', options: ['He was ahead in development', 'He had more pieces', 'He played faster'], ok: 0, done: 'He finished with fewer pieces than Black. All of his were working.' },
    ] },
    { id: 'romantics', name: 'The Romantics', line: 'Anderssen, 1851 and 1852', steps: [
      { t: 'guess', h: 'The Immortal Game', text: 'Both rooks are already on offer. Finish it.', game: 'The Immortal Game', from: 36, to: 45, done: 'Three small pieces gave mate. Black still had nearly everything.' },
      { t: 'guess', h: 'The Evergreen Game', text: 'You are Anderssen again. The last five moves.', game: 'The Evergreen Game', from: 38, to: 47, done: 'Queen, double check, and two bishops.' },
    ] },
    { id: 'attackers', name: 'Attacking the castled king', line: 'Patterns that repeat', steps: [
      { t: 'spot', h: 'Gathering', text: 'Three or more pieces are aimed at one king. Tap that king or an attacker.', id: 'king-attack', n: 3 },
      { t: 'spot', h: 'Ready for the gift', text: 'Bishop, knight and queen are in place. Tap one of them.', id: 'greek', n: 3 },
      { t: 'guess', h: 'The two bishops', text: 'Lasker, 1889. Give up one bishop, then the other.', game: 'The two bishops', from: 26, to: 43, done: 'Players have copied this combination ever since.' },
      { t: 'drill', h: 'Your turn', text: 'Attacks from real games.', themes: ['kingsideAttack'], min: 1400, max: 2100, n: 6 },
    ] },
    { id: 'moderns', name: 'Fischer and Kasparov', line: 'New York 1956, Wijk aan Zee 1999', steps: [
      { t: 'guess', h: 'The Game of the Century', text: 'You are thirteen, and you have Black.', game: 'The Game of the Century', from: 33, to: 48, done: 'He gave the queen and got the whole board for it.' },
      { t: 'guess', h: 'Kasparov\u2019s Immortal', text: 'Pull the king across the board.', game: 'Kasparov\u2019s Immortal', from: 46, to: 63, done: 'Kasparov saw most of this when he took on d4.' },
    ] },
  ] },
]
export const LESSONS = ROOMS.flatMap(r => r.lessons.map(l => ({ ...l, room: r })))
export const lessonAt = (id: string) => LESSONS.findIndex(l => l.id === id)
export const toneOf = (id: string) => LESSONS[lessonAt(id)].room.tone
