import type { CustomModel, Domain, Lang, Preset } from '../simulation-engine/index'
import type { analyze } from '../ai-service/index'

export const roles = [
  'admin',
  'manager',
  'client',
  'developer',
  'analyst',
  'qa',
  'security',
  'ai',
] as const
export type Role = (typeof roles)[number]
export type Member = { id: number; name: string; role: Role }
export type User = { id: number; name: string; email: string; lang: Lang; demo: boolean }
export type Answer = {
  id: number
  userId: number | null
  name: string
  role: Role
  text: string
  lang: Lang
  ruleId: string
  source: 'human' | 'demo' | 'openai'
  uncertain: boolean
  at: string
}
export type Comment = { name: string; text: string; at: string }
export type Vote = {
  name: string
  userId: number
  action: 'approve' | 'reject' | 'changes'
  reason: string
  at: string
}
export type Decision = {
  id: number
  ruleId: string
  text: string
  name: string
  at: string
  votes: Vote[]
  status: 'pending' | 'approved' | 'rejected' | 'changes' | 'review'
  version: number
}
export type TestCase = {
  id: number
  requirementId: number
  version: number
  decisionId: number
  title: string
  category: string
  preconditions: string
  events: string[]
  steps: string
  data: string
  expected: string
  priority: string
  allowed: boolean
  status: 'draft' | 'reviewed' | 'review'
  edited: boolean
}
export type Translation = {
  lang: Lang
  text: string
  source: 'demo' | 'openai' | 'reviewed'
  answerId: number | null
}
export type Analysis = Awaited<ReturnType<typeof analyze>>
export type Version = {
  version: number
  text: string
  lang: Lang
  name: string
  at: string
  domain: Domain
}
export type Requirement = {
  id: number
  authorId: number
  projectId: number
  domain: Domain
  text: string
  lang: Lang
  version: number
  at: string
  structured: Record<string, string>
  mode: 'team' | 'phone'
  status: 'collecting' | 'revealed' | 'pending' | 'approved'
  responded: number
  required: number
  mine: boolean
  answers: Answer[]
  versions: Version[]
  comments: Comment[]
  decisions: Decision[]
  tests: TestCase[]
  translations: Translation[]
  conflict: boolean
  shortest: string[] | null
  analysis: Analysis | null
  analysisLang: Lang | null
  lastRun: { events: string[]; rules: string[] } | null
}
export type Project = {
  id: number
  name: string
  description: string
  objectives: string
  appType: string
  languages: Lang[]
  ownerId: number
  demo: boolean
  role: Role
  members: Member[]
  requirements: Requirement[]
}
export type Activity = {
  id: number
  projectId: number
  requirementId: number | null
  name: string
  action: string
  at: string
}
export type Notification = Activity & { read: boolean }
export type State = {
  user: User | null
  projects: Project[]
  notifications: Notification[]
  audit: Activity[]
  aiEnabled: boolean
}

// GET /api/state -> State. POST /api/{key}, JSON -> {ok:true,id?:number,token?:string}, then refetch.
// Errors {error:string}. Project creation returns id. Invitations return token for /?invite=.
// Requirement edits/submit/decisions are scoped to the current version. Include version to prevent stale writes.
type Target = { requirementId: number; version?: number }
type Submission = {
  text: string
  lang: Lang
  mode: 'team' | 'phone'
  structured?: Record<string, string>
}
type ModelInput =
  { domain: Preset; confirmedModel?: boolean } | { domain: CustomModel; confirmedModel: true }
export type Inputs = {
  demo: { lang: Lang }
  signup: { name: string; email: string; password: string; lang: Lang }
  signin: { email: string; password: string }
  logout: {}
  profile: { name?: string; lang?: Lang }
  projects: {
    name: string
    description?: string
    objectives?: string
    appType?: string
    languages: Lang[]
  }
  invite: { projectId: number; role: Exclude<Role, 'ai'> }
  join: { token: string }
  requirements: Submission & { projectId: number } & ModelInput
  revise: Submission & Target & (ModelInput | { domain?: undefined })
  interpret: Target & { text: string; lang: Lang; ruleId: string; name?: string; role?: Role }
  reveal: Target
  comment: Target & { text: string }
  propose: Target & { text: string; ruleId: string }
  vote: Target & { decisionId: number; action: Vote['action']; reason: string }
  test: { id: number } & Partial<
    Pick<TestCase, 'title' | 'preconditions' | 'steps' | 'data' | 'expected' | 'priority' | 'status'>
  >
  simulate: Target & { events: string[]; rules: string[] }
  confirm: Target & { answerId: number; ruleId: string }
  translate: Target & { lang: Lang; answerId?: number; text?: string }
  analyze: Target & { lang: Lang }
  notify: { id?: number }
  report: {
    projectId: number
    requirementId?: number
    lang: Lang
    extraLangs?: Lang[]
    format: string
    kind: string
  }
}
