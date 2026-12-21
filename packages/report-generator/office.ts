import { sections, xmlText } from './sections'
import { label } from './labels'
import type { Report } from './index'
import { readFileSync } from 'node:fs'

const ink = '242047',
  violet = '5940BA'
export async function docx(reports: Report[]) {
  const {
    Document,
    Packer,
    Paragraph,
    TextRun,
    Header,
    Footer,
    PageNumber,
    AlignmentType,
    HeadingLevel,
    BorderStyle,
  } = await import('docx')
  const font = 'Calibri',
    ethiopic = 'Noto Sans Ethiopic'
  const runs = (text: string, size = 22, color = ink, bold = false) =>
    xmlText(text)
      .split(/\r?\n/)
      .flatMap((line, i) =>
        (line.match(/\p{Script=Ethiopic}+|\P{Script=Ethiopic}+/gu) ?? ['']).map(
          (part, j) =>
            new TextRun({
              text: part,
              break: i && !j ? 1 : 0,
              size,
              color,
              font: /\p{Script=Ethiopic}/u.test(part) ? ethiopic : font,
              bold,
            }),
        ),
      )
  const body: InstanceType<typeof Paragraph>[] = []
  for (const report of reports) {
    const subtitle =
      reports.length === 1 ? report.project : report.project + '    /    ' + label(report.lang, 'language')
    body.push(
      new Paragraph({
        heading: HeadingLevel.TITLE,
        pageBreakBefore: body.length > 0,
        children: runs(report.title, 43, ink, true),
        spacing: { after: 80 },
        keepNext: true,
      }),
      new Paragraph({ children: runs(subtitle, 26, violet), spacing: { after: 260 }, keepNext: true }),
    )
    for (const section of sections(report)) {
      body.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          children: runs(section.heading, 23, violet, true),
          keepNext: section.fields.length > 0,
          spacing: { before: 250, after: 130 },
          border: { top: { style: BorderStyle.SINGLE, color: 'CFC8F4', size: 8, space: 7 } },
        }),
      )
      for (const [title, value] of section.fields) {
        body.push(
          new Paragraph({
            children: runs(title, 19, '59567B', true),
            keepNext: true,
            spacing: { after: 32 },
          }),
          new Paragraph({ children: runs(value), widowControl: true, spacing: { after: 125 } }),
        )
      }
    }
  }
  const doc = new Document({
    title: reports[0].title,
    creator: 'Tegebaban',
    fonts: [
      {
        name: ethiopic,
        data: readFileSync(new URL('./fonts/NotoSansEthiopic-Regular.ttf', import.meta.url)),
        bold: readFileSync(new URL('./fonts/NotoSansEthiopic-Bold.ttf', import.meta.url)),
      },
    ],
    sections: [
      {
        properties: { page: { margin: { top: 1250, right: 1100, bottom: 1100, left: 1100 } } },
        headers: {
          default: new Header({
            children: [new Paragraph({ children: runs('Tegebaban     /     ተግባባን?', 22, violet, true) })],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  ...runs(
                    reports[0].generatedAt.slice(0, 10) +
                      '     /     ' +
                      reports.map((r) => r.lang.toUpperCase()).join(' · ') +
                      '     /     ',
                    18,
                    '625D7E',
                  ),
                  new TextRun({ children: [PageNumber.CURRENT], font, size: 18, color: violet }),
                ],
              }),
            ],
          }),
        },
        children: body,
      },
    ],
  })
  return Packer.toBuffer(doc)
}

export async function xlsx(report: Report) {
  const { default: Excel } = await import('exceljs')
  const book = new Excel.Workbook()
  book.creator = 'Tegebaban'
  book.title = report.title
  const sheet = book.addWorksheet(report.kind, { views: [{ state: 'frozen', xSplit: 1, ySplit: 2 }] })
  const keys = Object.keys(report.columns)
  const widths = keys.map((key) =>
    [
      'id',
      'requirementId',
      'version',
      'status',
      'decisionId',
      'category',
      'priority',
      'responses',
      'conflict',
    ].includes(key)
      ? 20
      : 46,
  )
  const addRow = (values: string[], type: 'title' | 'heading' | 'row') => {
    const row = sheet.addRow(values.map(xmlText))
    row.eachCell({ includeEmpty: true }, (cell) => {
      const heading = type !== 'row'
      cell.font = {
        name: /\p{Script=Ethiopic}/u.test(cell.text) ? 'Noto Sans Ethiopic' : 'Calibri',
        bold: heading,
        size: type === 'title' ? 15 : 12,
        color: { argb: 'FF' + (heading ? 'FFFFFF' : ink) },
      }
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: {
          argb: 'FF' + (heading ? (type === 'title' ? ink : violet) : row.number % 2 ? 'F5F4FC' : 'FFFFFF'),
        },
      }
      cell.alignment = { vertical: 'middle', wrapText: true, indent: 1 }
    })
    const lines = values.map((text, i) =>
      text.split('\n').reduce((n, line) => n + 1 + Math.floor(line.length / (widths[i] - 5)), 0),
    )
    row.height = type === 'title' ? 36 : Math.min(405, 12 + 19 * Math.max(...lines))
  }
  addRow(
    [report.title + '     /     ' + report.project + '     /     ' + report.generatedAt.slice(0, 10)],
    'title',
  )
  sheet.mergeCells(1, 1, 1, keys.length)
  addRow(Object.values(report.columns), 'heading')
  for (const row of report.rows)
    addRow(
      keys.map((k) => row[k]),
      'row',
    )
  widths.forEach((width, i) => (sheet.getColumn(i + 1).width = width))
  sheet.autoFilter = { from: { row: 2, column: 1 }, to: { row: sheet.rowCount, column: keys.length } }
  if (Object.keys(report.details).length) {
    const info = book.addWorksheet('Tegebaban')
    info.getColumn(1).width = 30
    info.getColumn(2).width = 90
    for (const entry of Object.entries(report.details)) {
      const row = info.addRow(entry.map(xmlText))
      row.alignment = { wrapText: true, vertical: 'middle' }
      row.font = {
        name: /\p{Script=Ethiopic}/u.test(entry[1]) ? 'Noto Sans Ethiopic' : 'Calibri',
        size: 13,
        color: { argb: 'FF' + ink },
      }
      row.getCell(1).font = {
        ...row.font,
        name: /\p{Script=Ethiopic}/u.test(entry[0]) ? 'Noto Sans Ethiopic' : 'Calibri',
        bold: true,
        color: { argb: 'FF' + violet },
      }
      row.height = Math.min(405, 24 + 20 * Math.ceil(entry[1].length / 80))
    }
  }
  return Buffer.from(await book.xlsx.writeBuffer())
}
