// 署名交付件：结构化公开模型 -> 考生预览片段 / 完整下载 HTML。
// 只读取 IssuedItem 快照中的正文与 { bookTitle, sourceYear }，
// 内部名称、版次、评审注记在类型层面就不存在于交付快照中。

import { citationText, escapeHtmlText, sanitizeProofHtml } from './sanitize'
import { publicDeliveryItems } from './model'
import type { IssuanceRecord } from './types'

export interface PreviewSection {
  key: string
  segment: string
  number: string
  bodyHtml: string
  citation: string
  bookTitle: string
  sourceYear: string
}

/** 考生预览：白名单清洗后的正文 + 仅含书名/年份的署名引用。 */
export function buildPreviewSections(record: IssuanceRecord): PreviewSection[] {
  return publicDeliveryItems(record).map((item) => ({
    key: item.key,
    segment: item.segment,
    number: item.number,
    bodyHtml: sanitizeProofHtml(item.body),
    citation: citationText(item.attribution),
    bookTitle: item.attribution.bookTitle,
    sourceYear: item.attribution.sourceYear,
  }))
}

/** 署名单（签发凭据附带的可签发来源署名清单），只含公开字段。 */
export function buildAttributionList(record: IssuanceRecord): { segment: string; number: string; bookTitle: string; sourceYear: string }[] {
  return publicDeliveryItems(record).map((item) => ({
    segment: item.segment,
    number: item.number,
    bookTitle: item.attribution.bookTitle,
    sourceYear: item.attribution.sourceYear,
  }))
}

/**
 * 生成完整署名交付 HTML（与学校下载到的文件同一份字符串）。
 * 包含签发凭据号、署名单与按段正文+引用；不包含任何内部字段。
 */
export function buildDeliveryHTML(record: IssuanceRecord): string {
  const sections = buildPreviewSections(record)
  const attributionRows = buildAttributionList(record)
    .map(
      (entry) =>
        `<li class="attribution-item" data-segment="${escapeHtmlText(entry.segment)}">` +
        `<span class="attribution-segment">${escapeHtmlText(entry.segment)}·第 ${escapeHtmlText(entry.number)} 题</span>` +
        `<cite class="source-attribution" data-testid="citation">来源署名：《${escapeHtmlText(entry.bookTitle)}》（${escapeHtmlText(entry.sourceYear)}年）</cite>` +
        `</li>`,
    )
    .join('\n      ')

  const bodySections = sections
    .map(
      (section) =>
        `  <section class="proof-section" data-segment="${escapeHtmlText(section.segment)}">
    <h2 class="proof-number">第 ${escapeHtmlText(section.number)} 题（${escapeHtmlText(section.segment)}）</h2>
    <div class="proof-body">${section.bodyHtml}</div>
    <p class="citation-line" data-testid="citation-line">${escapeHtmlText(section.citation)}</p>
  </section>`,
    )
    .join('\n')

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>署名交付件 ${escapeHtmlText(record.receiptNo)}</title>
<style>
  body { font-family: "PingFang SC", "Microsoft YaHei", sans-serif; color: #1f2937; max-width: 820px; margin: 0 auto; padding: 28px 20px; line-height: 1.7; }
  h1 { font-size: 24px; margin: 0 0 4px; }
  .receipt-meta { color: #50665e; font-size: 13px; border-bottom: 2px solid #cfdbd5; padding-bottom: 12px; margin-bottom: 16px; }
  .receipt-no { font-family: ui-monospace, monospace; font-weight: 700; }
  .attribution-list { background: #f2f5f0; border: 1px solid #cfdbd5; border-radius: 10px; padding: 12px 16px; margin: 16px 0 24px; }
  .attribution-list h2 { font-size: 15px; margin: 0 0 8px; }
  .attribution-list ul { margin: 0; padding-left: 0; list-style: none; display: flex; flex-direction: column; gap: 6px; }
  .attribution-item { display: flex; flex-wrap: wrap; gap: 8px; align-items: baseline; font-size: 14px; }
  .attribution-segment { color: #50665e; font-size: 12px; }
  .source-attribution { font-style: normal; font-weight: 600; }
  .proof-section { border-top: 1px solid #d8dee6; padding: 18px 0; }
  .proof-number { font-size: 18px; margin: 0 0 10px; }
  .proof-body p { margin: 8px 0; }
  .citation-line { margin-top: 10px; padding: 8px 12px; background: #e6ede7; border-radius: 6px; font-size: 14px; }
  footer { margin-top: 24px; color: #64748b; font-size: 12px; border-top: 1px solid #d8dee6; padding-top: 12px; }
</style>
</head>
<body>
  <header class="delivery-head">
    <h1>考生署名交付件</h1>
    <div class="receipt-meta">
      <span>签发凭据：<span class="receipt-no" data-testid="receipt-no">${escapeHtmlText(record.receiptNo)}</span></span><br />
      <span>学校：${escapeHtmlText(record.school)}</span>　<span>题号：${escapeHtmlText(record.questionCode)}</span>　<span>签发员：${escapeHtmlText(record.issuer)}</span><br />
      <span>签发时间：${escapeHtmlText(record.updatedAt)}</span>
    </div>
  </header>
  <aside class="attribution-list" data-testid="attribution-list">
    <h2>本次交付可签发来源署名单</h2>
    <ul>
      ${attributionRows}
    </ul>
  </aside>
  <main class="delivery-body" data-testid="delivery-body">
${bodySections}
  </main>
  <footer>本交付件仅呈现已批准的获准书名与来源年；内部旧稿名称与评审注记不进入考生件。凭据与署名记录由题源署名校对视图统一登记。</footer>
</body>
</html>
`
}

/** 浏览器端触发下载；返回文件名。 */
export function downloadDeliveryHTML(record: IssuanceRecord): string {
  const html = buildDeliveryHTML(record)
  const filename = `署名交付件-${record.receiptNo}.html`
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.dataset.testid = 'delivery-download-link'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 0)
  return filename
}
