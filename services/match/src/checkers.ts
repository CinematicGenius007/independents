import { checkersRules } from './checkers-rules'
import { tableClass } from './table'
import { worker } from './worker'

export { Lobby } from './lobby'
export class Table extends tableClass(checkersRules) {}
export default worker(checkersRules)
