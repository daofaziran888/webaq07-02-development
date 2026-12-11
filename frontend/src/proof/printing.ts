import { proofHTML } from './content'
import { buildPreviewSections } from './attribution/delivery'
import type { IssuanceRecord } from './attribution/types'
import type { Proof } from './records'

export function printableProofs(proofs: Proof[], paper: string): Proof[] {
  return proofs.filter((proof) => proof.paper === paper && proof.audience === '考生' && proof.status === '准印')
}

export function buildPrintDocument(proofs: Proof[], paper: string, attribution?: IssuanceRecord): string {
  const document = window.document.implementation.createHTMLDocument(`考生校样 ${paper}`)
  const heading = document.createElement('h1')
  heading.textContent = `考生校样 ${paper}`
  document.body.append(heading)
  for (const proof of printableProofs(proofs, paper)) {
    const section = document.createElement('section')
    const number = document.createElement('h2')
    number.textContent = `第 ${proof.number} 题`
    const body = document.createElement('div')
    body.innerHTML = proofHTML(proof.body)
    section.append(number, body)
    document.body.append(section)
  }
  // 现有下载入口附带题源署名校对的同一份署名记录（只读投影，不另开签发/印制）。
  if (attribution && attribution.questionCode === paper) {
    const bridge = document.createElement('section')
    bridge.className = 'attribution-bridge-section'
    const bridgeHeading = document.createElement('h2')
    bridgeHeading.textContent = `题源署名交付 · 签发凭据 ${attribution.receiptNo}`
    bridge.append(bridgeHeading)
    for (const item of buildPreviewSections(attribution)) {
      const section = document.createElement('section')
      const number = document.createElement('h3')
      number.textContent = `第 ${item.number} 题（${item.segment}）`
      const body = document.createElement('div')
      body.innerHTML = item.bodyHtml
      const citation = document.createElement('p')
      citation.className = 'citation-line'
      citation.textContent = item.citation
      section.append(number, body, citation)
      bridge.append(section)
    }
    document.body.append(bridge)
  }
  document.documentElement.lang = 'zh-CN'
  return '<!doctype html>\n' + document.documentElement.outerHTML
}

export function downloadPrintDocument(proofs: Proof[], paper: string, attribution?: IssuanceRecord): void {
  const url = URL.createObjectURL(new Blob([buildPrintDocument(proofs, paper, attribution)], { type:'text/html;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `proof-${paper}.html`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
