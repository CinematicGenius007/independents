import { AccountPanel } from '../account/AccountPanel.tsx'
import { sync } from '../sync.ts'

const LOOK = { button: 'btn', quiet: 'btn mist', link: 'link', notice: 'notice', row: 'row', field: 'field', soft: 'soft', list: 'passkeys' }
export const Account = () => <main className="plain account"><h1>Your account</h1><AccountPanel sync={sync} app="Masterstroke" look={LOOK} /></main>
