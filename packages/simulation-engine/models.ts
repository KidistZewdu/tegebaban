export type Lang = 'en' | 'am' | 'om' | 'ti'
export type Domain = 'ticket' | 'appointment' | 'seat' | 'order' | 'course' | 'file'
export type Category =
  'functional' | 'positive' | 'negative' | 'boundary' | 'business' | 'permission' | 'privacy'
type Scenario = [name: string, category: Category, ...events: string[]]
type Rule = [id: string, label: string, description: string, ...constraints: string[]]
type Action = [actor: string, action: string, label: string]
export type Transition = { allowed: boolean; next: string; reason: string; effect: string }
export type Machine = {
  name: string
  requirement: string
  question: string
  consequence: string
  fixture: string
  initial: string
  rules: Rule[]
  actions: Record<string, Action>
  states: Record<string, string>
  scenarios: Scenario[]
  step(rule: string, state: string, event: string): Transition
}

const yes = (next: string, reason: string, effect = next): Transition => ({
  allowed: true,
  next,
  reason,
  effect,
})
const no = (next: string, reason: string): Transition => ({
  allowed: false,
  next,
  reason,
  effect: 'denied',
})

const ticket: Machine = {
  name: 'Festival tickets',
  requirement: 'One ticket is valid for one person.',
  question: 'Can Kidist return or give the ticket to someone else after leaving?',
  consequence: 'A valid guest may be refused entry, or someone else may use a stolen ticket.',
  fixture: 'T-001 · Kidist',
  initial: 'unused',
  rules: [
    [
      'owner',
      'Owner only',
      'Only the registered owner can enter. They may leave and return with the same ticket.',
      'owner_required',
      'reentry',
      'capacity_1',
    ],
    [
      'single',
      'Single use',
      'The first admission permanently invalidates the ticket, whoever uses it.',
      'one_admission',
      'transferable_before_use',
    ],
    [
      'holder',
      'One at a time',
      'Anyone with the ticket can enter as long as no one else is inside on that ticket.',
      'transferable',
      'reentry',
      'capacity_1',
    ],
  ],
  actions: {
    enter: ['kidist', 'enter', 'Kidist enters'],
    leave: ['kidist', 'leave', 'Kidist leaves'],
    friend: ['friend', 'enter', 'Friend enters'],
    friendLeave: ['friend', 'leave', 'Friend leaves'],
  },
  states: {
    unused: 'Unused ticket',
    kidist: 'Kidist inside',
    friend: 'Friend inside',
    outside: 'Outside · reusable',
    spent: 'Outside · ticket spent',
  },
  scenarios: [
    ['First admission', 'positive', 'enter'],
    ['Kidist returns', 'functional', 'enter', 'leave', 'enter'],
    ['Transfer after exit', 'business', 'enter', 'leave', 'friend'],
    ['Two people at once', 'boundary', 'enter', 'friend'],
    ['Friend goes first', 'permission', 'friend'],
    ['Exit before entry', 'negative', 'leave'],
  ],
  step(rule, state, event) {
    const actor = event === 'enter' || event === 'leave' ? 'kidist' : 'friend'
    if (event === 'leave' || event === 'friendLeave') {
      if (state !== actor) return no(state, 'This person is not inside.')
      return rule === 'single'
        ? yes('spent', 'Exit recorded. The admission is spent.', 'exit')
        : yes('outside', 'Exit recorded. The ticket can be used again.', 'exit')
    }
    if (state === 'kidist' || state === 'friend')
      return no(state, 'Someone is already inside on this ticket.')
    if (state === 'spent') return no(state, 'The only admission was already used.')
    if (rule === 'owner' && actor !== 'kidist')
      return no(state, 'Only Kidist is registered for this ticket.')
    if (rule === 'owner') return yes(actor, 'Kidist matches the registered owner.')
    if (rule === 'single') return yes(actor, 'First use. The ticket is now spent.')
    return yes(actor, 'No one else is inside on this ticket.')
  },
}

const appointment: Machine = {
  name: 'Online appointments',
  requirement: 'The customer can attend a booked appointment.',
  question: 'Does a booking require a deposit or staff confirmation?',
  consequence: 'A customer may arrive for a slot that staff have not confirmed.',
  fixture: 'A-123 · 09:00',
  initial: 'open',
  rules: [
    ['instant', 'Instant', 'Requesting a slot confirms it immediately.', 'instant_confirmation'],
    ['confirm', 'Staff approval', 'Staff must confirm the request before the visit.', 'staff_required'],
    ['deposit', 'Deposit', 'A deposit secures the slot without staff approval.', 'deposit_required'],
  ],
  actions: {
    book: ['customer', 'request', 'Request a slot'],
    confirm: ['staff', 'confirm', 'Staff confirm'],
    pay: ['customer', 'pay', 'Pay deposit'],
    visit: ['customer', 'attend', 'Attend visit'],
    cancel: ['customer', 'cancel', 'Cancel visit'],
  },
  states: {
    open: 'Slot open',
    pending: 'Awaiting approval',
    unpaid: 'Deposit due',
    booked: 'Confirmed',
    done: 'Visit completed',
  },
  scenarios: [
    ['Request an open slot', 'positive', 'book'],
    ['Visit after booking', 'functional', 'book', 'visit'],
    ['Visit after approval', 'permission', 'book', 'confirm', 'visit'],
    ['Visit after payment', 'business', 'book', 'pay', 'visit'],
    ['Double booking', 'boundary', 'book', 'book'],
    ['Visit after cancellation', 'negative', 'book', 'cancel', 'visit'],
  ],
  step(rule, state, event) {
    switch (event) {
      case 'book':
        if (state !== 'open') return no(state, 'The slot is no longer available.')
        if (rule === 'instant') return yes('booked', 'A request is sufficient.')
        return rule === 'confirm'
          ? yes('pending', 'Staff confirmation is required.')
          : yes('unpaid', 'The deposit is still due.')
      case 'confirm':
        return state === 'pending'
          ? yes('booked', 'Staff approved the request.')
          : no(state, 'No request awaits approval.')
      case 'pay':
        return state === 'unpaid' ? yes('booked', 'Deposit received.') : no(state, 'No deposit is due.')
      case 'cancel':
        return state === 'open' || state === 'done'
          ? no(state, 'There is no active appointment.')
          : yes('open', 'The slot is available again.')
      default:
        return state === 'booked'
          ? yes('done', 'The booking was confirmed.')
          : no(state, 'A confirmed booking is required.')
    }
  },
}

// Only unpaid checkouts are concurrent. The finite clock on a hold is an
// integer from 10 to 1. At zero the seat is open, never held for zero minutes.
const seat: Machine = {
  name: 'Last seat',
  requirement: 'Reserve the last seat for the first customer.',
  question: 'When does the seat become unavailable to the other customer?',
  consequence: 'Two customers may try to pay for one seat, or an unpaid seat may be blocked.',
  fixture: 'S-1 · A / B',
  initial: 'open',
  rules: [
    [
      'click',
      'On click',
      'Clicking reserve blocks the seat immediately until payment.',
      'exclusive_checkout',
      'no_timeout',
    ],
    [
      'payment',
      'On payment',
      'Both customers can start checkout. The first payment wins.',
      'parallel_checkout',
      'first_payment',
    ],
    [
      'hold',
      '10-minute hold',
      'A reservation expires after ten minutes unless paid.',
      'exclusive_checkout',
      'timeout_10',
    ],
  ],
  actions: {
    bookA: ['A', 'reserve', 'A reserves'],
    bookB: ['B', 'reserve', 'B reserves'],
    payA: ['A', 'pay', 'A pays'],
    payB: ['B', 'pay', 'B pays'],
    wait9: ['clock', 'tick9', 'Wait 9 minutes'],
    wait1: ['clock', 'tick1', 'Wait 1 minute'],
  },
  states: {
    open: 'Seat available',
    pending: 'Checkout · {0}',
    reserved: 'Reserved · {0}',
    sold: 'Sold · {0}',
    held: 'Held · {0} · {1} min',
  },
  scenarios: [
    ['First reservation', 'positive', 'bookA'],
    ['Competing reservations', 'functional', 'bookA', 'bookB'],
    ['Second customer pays first', 'business', 'bookA', 'bookB', 'payB'],
    ['At ten minutes', 'boundary', 'bookA', 'wait9', 'wait1', 'bookB'],
    ['Pay without a booking', 'permission', 'bookA', 'payB'],
    ['Seat already sold', 'negative', 'bookA', 'payA', 'bookB'],
    ['Just before expiry', 'boundary', 'bookA', 'wait9', 'payA'],
  ],
  step(rule, state, event) {
    const [status, owner, minutes] = state.split(':')
    if (event.startsWith('wait')) {
      if (status !== 'held') return yes(state, 'Time passed without changing the seat.', 'tick')
      const left = Number(minutes) - (event === 'wait1' ? 1 : 9)
      return left <= 0
        ? yes('open', 'The ten-minute hold expired.', 'expire')
        : yes('held:' + owner + ':' + left, 'The hold is still active.', 'tick')
    }
    if (status === 'sold') return no(state, 'The seat has been sold.')
    const person = event.slice(-1)
    if (event.startsWith('pay')) {
      if (!owner?.includes(person)) return no(state, 'This customer has no active reservation.')
      return yes('sold:' + person, 'Payment completed. The seat is sold.')
    }
    if (owner?.includes(person)) return no(state, 'This customer has already started checkout.')
    if (status !== 'open' && status !== 'pending')
      return no(state, 'The other customer controls the seat.')
    if (rule === 'click') return yes('reserved:' + person, 'The first click secured the seat.')
    if (rule === 'hold') return yes('held:' + person + ':10', 'Payment is due within ten minutes.')
    return yes('pending:' + (owner ? 'AB' : person), 'Checkout started. Payment will decide.')
  },
}

const order: Machine = {
  name: 'Order refunds',
  requirement: 'Customers can cancel an order for a refund.',
  question: 'When does cancellation close, and how is the refund paid?',
  consequence: 'A customer expecting cash may receive store credit or lose the refund.',
  fixture: 'O-345 · ETB 250',
  initial: 'paid',
  rules: [
    [
      'dispatch',
      'Before dispatch',
      'Cancel until dispatch and refund the original payment.',
      'before_dispatch',
      'original_payment',
    ],
    [
      'packing',
      'Before packing',
      'Cancel only before packing and refund the original payment.',
      'before_packing',
      'original_payment',
    ],
    [
      'credit',
      'Store credit',
      'Cancel until dispatch and issue store credit only.',
      'before_dispatch',
      'store_credit',
    ],
  ],
  actions: {
    pack: ['staff', 'pack', 'Pack order'],
    ship: ['staff', 'ship', 'Dispatch order'],
    cancel: ['customer', 'cancel', 'Cancel order'],
    refund: ['staff', 'refund', 'Issue refund'],
  },
  states: {
    paid: 'Paid',
    packed: 'Packed',
    shipped: 'Dispatched',
    cancelled: 'Cancelled',
    cash: 'Payment refunded',
    credit: 'Store credit issued',
  },
  scenarios: [
    ['Cancel a paid order', 'positive', 'cancel'],
    ['Refund after cancellation', 'functional', 'cancel', 'refund'],
    ['Cancel after packing', 'boundary', 'pack', 'cancel'],
    ['Cancel after dispatch', 'permission', 'pack', 'ship', 'cancel'],
    ['Refund an active order', 'negative', 'refund'],
    ['Second refund', 'business', 'cancel', 'refund', 'refund'],
  ],
  step(rule, state, event) {
    switch (event) {
      case 'pack':
        return state === 'paid'
          ? yes('packed', 'The order is ready for dispatch.')
          : no(state, 'Only a new paid order can be packed.')
      case 'ship':
        return state === 'packed'
          ? yes('shipped', 'The order left the warehouse.')
          : no(state, 'Only a packed order can be sent.')
      case 'refund':
        if (state !== 'cancelled') return no(state, 'A cancelled, unrefunded order is required.')
        return rule === 'credit'
          ? yes('credit', 'The amount went to store credit.')
          : yes('cash', 'The original payment was refunded.')
      default:
        if (state === 'packed' && rule === 'packing')
          return no(state, 'Packing closed the cancellation window.')
        if (state === 'paid' || state === 'packed')
          return yes('cancelled', 'The cancellation window is open.')
        return no(state, 'This order can no longer be cancelled.')
    }
  },
}

const course: Machine = {
  name: 'Course registration',
  requirement: 'Eligible students may register for a course.',
  question: 'Can a waiver replace the prerequisite? What if the course is full?',
  consequence: 'Students may miss a place or enroll without preparation.',
  fixture: 'SE-401 · ST-17',
  initial: 'new:open',
  rules: [
    ['strict', 'Prerequisite', 'Require a passing grade and an open seat.', 'pass_required', 'open_seat'],
    [
      'waiver',
      'Waiver accepted',
      'An authorized waiver can replace the grade if a seat is open.',
      'pass_or_waiver',
      'open_seat',
    ],
    [
      'waitlist',
      'Waiting list',
      'Qualified students join a waiting list when all seats are taken.',
      'pass_required',
      'queue_when_full',
    ],
  ],
  actions: {
    pass: ['registrar', 'recordGrade', 'Record passing grade'],
    waive: ['registrar', 'approveWaiver', 'Grant waiver'],
    fill: ['peer', 'reserve', 'Fill last seat'],
    enroll: ['student', 'register', 'Register'],
    drop: ['student', 'withdraw', 'Withdraw'],
  },
  states: {
    new: 'No qualification',
    pass: 'Passed',
    waive: 'Waiver',
    open: 'Open',
    full: 'Full',
    enrolled: 'Registered',
    waiting: 'On waiting list',
  },
  scenarios: [
    ['Record a passing grade', 'positive', 'pass'],
    ['Eligible registration', 'functional', 'pass', 'enroll'],
    ['Register with waiver', 'permission', 'waive', 'enroll'],
    ['Course full', 'boundary', 'pass', 'fill', 'enroll'],
    ['Missing prerequisite', 'negative', 'enroll'],
    ['Register again after withdrawal', 'business', 'pass', 'enroll', 'drop', 'enroll'],
  ],
  step(rule, state, event) {
    const [qualification, status] = state.split(':')
    if (event === 'drop') {
      if (status !== 'enrolled' && status !== 'waiting')
        return no(state, 'There is no registration to withdraw.')
      return yes(qualification + (status === 'waiting' ? ':full' : ':open'), 'Withdrawal recorded.')
    }
    if (status === 'enrolled' || status === 'waiting')
      return no(state, 'The student has already registered or joined the list.')
    if (event === 'fill')
      return status === 'open'
        ? yes(qualification + ':full', 'Another student took the seat.')
        : no(state, 'The course is already full.')
    if (event === 'pass' || event === 'waive') {
      if (qualification === 'pass' || qualification === event)
        return no(state, 'The qualification is already recorded.')
      return yes(event + ':' + status, 'The registrar updated the student record.')
    }
    if (qualification !== 'pass' && !(qualification === 'waive' && rule === 'waiver'))
      return no(state, 'The prerequisite has not been satisfied.')
    if (status === 'full')
      return rule === 'waitlist'
        ? yes('pass:waiting', 'No seat remains. Added to the waiting list.')
        : no(state, 'The course is full.')
    return yes(qualification + ':enrolled', 'The student qualifies and a seat is available.')
  },
}

const file: Machine = {
  name: 'File sharing',
  requirement: 'Only authorized people can access a shared file.',
  question: 'Does a link grant access? Who can download the file?',
  consequence: 'A forwarded link may reveal private content to outsiders.',
  fixture: 'F-7 · guest@example.test',
  initial: 'closed',
  rules: [
    ['private', 'Owner only', 'Only the owner can open or download the file.', 'owner_only'],
    [
      'invited',
      'Invited guests',
      'Invited guests may read and download the file. A link alone grants nothing.',
      'named_guest',
      'download_invited',
    ],
    [
      'link',
      'Anyone with link',
      'Anyone with a live link can view. Downloads still require an invitation.',
      'public_link',
      'download_invited',
    ],
  ],
  actions: {
    invite: ['owner', 'invite', 'Invite guest'],
    share: ['owner', 'share', 'Share link'],
    openGuest: ['guest', 'read', 'Guest opens file'],
    openOther: ['outsider', 'read', 'Outsider opens file'],
    revoke: ['owner', 'revoke', 'Revoke access'],
    download: ['guest', 'download', 'Guest downloads'],
    ownerRead: ['owner', 'read', 'Owner opens file'],
  },
  states: { closed: 'Private', invite: 'Guest invited', share: 'Link shared', both: 'Guest and link' },
  scenarios: [
    ['Owner access', 'positive', 'ownerRead'],
    ['Invited guest', 'functional', 'invite', 'openGuest'],
    ['Forwarded link', 'permission', 'share', 'openOther'],
    ['Link after revocation', 'boundary', 'share', 'revoke', 'openOther'],
    ['Download without invitation', 'negative', 'share', 'download'],
    ['Invited download', 'business', 'invite', 'download'],
    ['Revoked guest', 'permission', 'invite', 'revoke', 'openGuest'],
  ],
  step(rule, state, event) {
    const invited = state === 'invite' || state === 'both'
    const linked = state === 'share' || state === 'both'
    if (event === 'ownerRead') return yes(state, 'The owner always has access.', 'view')
    if (event === 'revoke')
      return state === 'closed'
        ? no(state, 'No access to revoke.')
        : yes('closed', 'All invitations and links were revoked.')
    if (rule === 'private') return no(state, 'Only the file owner has access.')
    if (event === 'invite')
      return invited
        ? no(state, 'The guest is already invited.')
        : yes(linked ? 'both' : 'invite', 'Invitation issued to the named guest.')
    if (event === 'share')
      return linked
        ? no(state, 'The link is already shared.')
        : yes(invited ? 'both' : 'share', 'The file link was shared.')
    if (event === 'download')
      return invited
        ? yes(state, 'An active invitation allows downloads.', 'download')
        : no(state, 'A download requires an invitation.')
    if (event === 'openGuest' && invited) return yes(state, 'The guest has a valid invitation.', 'view')
    return rule === 'link' && linked
      ? yes(state, 'The live link grants read access.', 'view')
      : no(state, 'This viewer has no active permission.')
  },
}

// Privacy is modeled independently from access to the resource itself.
export const machines: Record<Domain, Machine> = { ticket, appointment, seat, order, course, file }
for (const machine of Object.values(machines)) {
  machine.actions.details = ['outsider', 'readPersonalData', 'Outsider requests personal data']
  machine.scenarios.push(['Private contact details', 'privacy', 'details'])
  const transition = machine.step
  machine.step = (rule, state, event) =>
    event === 'details' ? no(state, 'Contact details are private.') : transition(rule, state, event)
}
