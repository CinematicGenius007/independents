/** Keeps the progress in step with the account of those who have one. */
import { Sync } from './account/account.ts'
import { KEY, PARTS, blend, get, join, reset, watch } from './store.ts'

export const sync = new Sync({
  key: `${KEY}:sync`, format: 1, items: Object.keys(PARTS),
  read: item => PARTS[item as keyof typeof PARTS](get()),
  blend: (_, theirs) => blend(theirs),
  epoch: () => get().epoch,
  reset, join, watch,
})
