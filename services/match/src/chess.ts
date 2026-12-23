import { chessRules } from './chess-rules'
import { tableClass } from './table'
import { worker } from './worker'

export { Lobby } from './lobby'
export class Table extends tableClass(chessRules) {}
export default worker(chessRules)
