import { label } from './labels'
import type { Report } from './index'

export type Section = { heading: string; fields: [string, string][] }
export function sections(report: Report): Section[] {
  const groups: Section[] = []
  if (Object.keys(report.details).length)
    groups.push({ heading: label(report.lang, 'summary'), fields: Object.entries(report.details) })
  if (!report.rows.length) groups.push({ heading: label(report.lang, 'empty'), fields: [] })
  for (const row of report.rows) {
    const heading = [row.id, row.requirementId, 'v' + row.version, row.status].filter(Boolean).join('   ·   ')
    const fields: [string, string][] = []
    for (const [key, title] of Object.entries(report.columns)) {
      if (!row[key] || ['id', 'requirementId', 'version', 'status'].includes(key)) continue
      fields.push([title, row[key]])
    }
    groups.push({ heading, fields })
  }
  return groups
}

export function xmlText(value: string) {
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/gu, ' ')
}
