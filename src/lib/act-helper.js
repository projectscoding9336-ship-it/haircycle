// Tiny helper so components can call actions by name:
//   act(store, 'addWash', wash)  ->  store.act(actions.addWash, wash)
import * as actions from './actions.js'

export function act(store, name, ...args) {
  const fn = actions[name]
  if (!fn) throw new Error(`Unknown action: ${name}`)
  return store.act(fn, ...args)
}
