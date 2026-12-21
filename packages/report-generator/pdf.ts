import PDFDocument from 'pdfkit'
import { createRequire } from 'node:module'
import { sections, xmlText } from './sections'
import { label } from './labels'
import type { Report } from './index'

const require = createRequire(import.meta.url)
const ink = '#222040',
  muted = '#666083',
  violet = '#5637B8'
type Piece = { text: string; font: string; width: number }
type Line = Piece[]

export async function pdf(reports: Report[]) {
  const doc = new PDFDocument({
    size: 'A4',
    margin: 0,
    autoFirstPage: false,
    info: { Title: reports[0].title, Author: 'Tegebaban' },
  })
  const chunks: Buffer[] = []
  const completed = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk))
    doc.on('error', reject)
    doc.on('end', () => resolve(Buffer.concat(chunks)))
  })
  for (const script of ['latin', 'ethiopic'])
    for (const weight of [400, 700]) {
      const id = script + '-' + weight
      const file = require.resolve(
        '@fontsource/noto-sans-ethiopic/files/noto-sans-ethiopic-' + id + '-normal.woff',
      )
      doc.registerFont(id, file)
    }

  // Fontsource distributes separate subsets. PDFKit has no automatic fallback.
  // Measure each run using its actual embedded font before wrapping lines.
  function wrap(text: string, width: number, size: number, bold = false) {
    const lines: Line[] = []
    let line: Line = [],
      used = 0
    const finish = () => {
      lines.push(line)
      line = []
      used = 0
    }
    const append = (piece: Piece) => {
      if (used + piece.width > width && line.length) finish()
      if (!line.length && piece.text === ' ') return
      line.push(piece)
      used += piece.width
    }
    const source = xmlText(text)
      .normalize('NFC')
      .replace(/\r\n?/gu, '\n')
      .replace(/[\t ]+/gu, ' ')
      .replaceAll('→', '>')
      .replaceAll('ʼ', '’')
    for (const word of source.split(/(\n| )/u)) {
      if (!word) continue
      if (word === '\n') {
        finish()
        continue
      }
      const parts: Piece[] = []
      for (const run of word.match(/\p{Script=Ethiopic}+|\P{Script=Ethiopic}+/gu) ?? []) {
        const font = (/\p{Script=Ethiopic}/u.test(run) ? 'ethiopic' : 'latin') + (bold ? '-700' : '-400')
        doc.font(font).fontSize(size)
        const w = doc.widthOfString(run)
        if (w <= width) parts.push({ text: run, font, width: w })
        else for (const char of run) parts.push({ text: char, font, width: doc.widthOfString(char) })
      }
      if (used + parts.reduce((w, p) => w + p.width, 0) > width && line.length) finish()
      parts.forEach(append)
    }
    if (line.length) finish()
    return lines
  }
  function draw(line: Line, x: number, y: number, size: number, color: string) {
    doc.fillColor(color)
    for (const piece of line) {
      doc.font(piece.font).fontSize(size).text(piece.text, x, y, { lineBreak: false })
      x += piece.width
    }
  }
  let page = 0
  for (const report of reports) {
    let y = 0
    const left = 44,
      right = 551,
      bottom = 776
    function newPage() {
      doc.addPage()
      page++
      doc
        .roundedRect(left, 30, 22, 15, 6)
        .fill(violet)
        .roundedRect(left + 10, 39, 22, 15, 6)
        .fill('#AB97FF')
      draw(wrap('Tegebaban    /    ተግባባን?', 340, 13, true)[0], 88, 32, 13, ink)
      draw(
        wrap(report.generatedAt.slice(0, 10) + '    /    ' + report.lang.toUpperCase(), 120, 9)[0],
        462,
        36,
        9,
        muted,
      )
      doc.rect(left, 792, right - left, 0.7).fill('#DAD6F2')
      draw(wrap(report.title, 440, 8, true)[0], left, 800, 8, muted)
      draw(wrap(String(page).padStart(2, '0'), 48, 9, true)[0], 526, 800, 9, violet)
      y = 72
    }
    const room = (n: number) => {
      if (y + n > bottom) newPage()
    }
    newPage()
    for (const line of wrap(report.title, right - left, 23, true)) {
      draw(line, left, y, 23, ink)
      y += 33
    }
    const subtitle =
      reports.length === 1 ? report.project : report.project + '    /    ' + label(report.lang, 'language')
    for (const line of wrap(subtitle, right - left, 14)) {
      room(22)
      draw(line, left, y, 14, violet)
      y += 22
    }
    y += 16
    for (const section of sections(report)) {
      const heading = wrap(section.heading, right - left - 24, 11, true)
      const fields = section.fields.map(([name, value]) => {
        const labels = wrap(name, 123, 9.5, true)
        const values = wrap(value, 346, 10)
        const lines = Math.max(labels.length, values.length)
        return { labels, values, lines }
      })
      const headingHeight = 14 + heading.length * 16
      const total = headingHeight + fields.reduce((n, f) => n + f.lines * 15 + 12, 0)
      room(total <= bottom - 72 ? total : headingHeight + 60)
      doc.roundedRect(left, y, right - left, headingHeight, 5).fill('#F0EDFF')
      heading.forEach((line, i) => draw(line, left + 11, y + 7 + 16 * i, 11, violet))
      y += headingHeight
      for (const { labels, values, lines } of fields) {
        room(Math.min(3, lines) * 15 + 12)
        y += 6
        for (let i = 0; i < lines; i++) {
          room(15)
          if (labels[i]) draw(labels[i], left + 10, y, 9.5, muted)
          if (values[i]) draw(values[i], left + 151, y, 10, ink)
          y += 15
        }
        y += 6
        doc.rect(left, y, right - left, 0.5).fill('#E3E1F1')
      }
      y += 14
    }
  }
  doc.end()
  return completed
}
