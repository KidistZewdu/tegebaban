/**
 * A tiny, independent acceptance-test target. Its gate has a guest list and a
 * ledger of successful admissions. Each invocation starts with a fresh gate.
 * This module intentionally imports neither the simulation engine nor its data.
 */
export function checkTicket(ruleId: string, events: string[]): boolean {
  if (!['owner', 'single', 'holder'].includes(ruleId)) throw new RangeError('Unknown admission policy')
  if (!events.length) throw new RangeError('A gate action is required')

  const inside = new Set<string>()
  const owner = 'Kidist'
  let admissions = 0
  function scan(person: string): boolean {
    if (inside.size) return false
    if (ruleId === 'owner' && person !== owner) return false
    if (ruleId === 'single' && admissions > 0) return false
    inside.add(person)
    admissions++
    return true
  }

  let accepted = false
  for (const action of events) {
    switch (action) {
      case 'enter':
        accepted = scan(owner)
        break
      case 'friend':
        accepted = scan('Friend')
        break
      case 'leave':
        accepted = inside.delete(owner)
        break
      case 'friendLeave':
        accepted = inside.delete('Friend')
        break
      case 'details':
        accepted = false
        break // No personal data is exposed at the gate.
      default:
        throw new RangeError('Unknown gate action')
    }
  }
  return accepted
}
