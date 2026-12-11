// 零依赖的校样 HTML 白名单清洗：只保留段落/强调/列表标签，
// 所有属性与其余标签一律剥离，文本节点转义，避免内部字段或注入进入公开件。

const ALLOWED_TAGS = new Set(['P', 'BR', 'EM', 'STRONG', 'OL', 'UL', 'LI'])
const VOID_TAGS = new Set(['BR'])

function escapeText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/**
 * 清洗校样 HTML。输入是编辑台登记的片段（允许少量排版标签），
 * 输出可安全用于 v-html 与下载文档的字符串。
 */
export function sanitizeProofHtml(input: string): string {
  const source = String(input ?? '')
  const tagPattern = /<\/?[a-zA-Z][^>]*>/g
  let output = ''
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = tagPattern.exec(source)) !== null) {
    output += escapeText(source.slice(lastIndex, match.index))
    const token = match[0]
    const closing = token[1] === '/'
    const nameMatch = token.match(/^<\/?\s*([a-zA-Z0-9]+)/)
    const tagName = (nameMatch?.[1] ?? '').toUpperCase()
    lastIndex = tagPattern.lastIndex

    if (ALLOWED_TAGS.has(tagName)) {
      const lower = tagName.toLowerCase()
      if (closing) {
        // 列表项等闭合标签原样保留；BR 不应有闭合
        output += `</${lower}>`
      } else if (VOID_TAGS.has(tagName)) {
        output += '<br>'
      } else {
        output += `<${lower}>`
      }
    }
    // 非白名单标签（含带 onerror 的标签、span/style 等）整体丢弃，
    // 但其内部文本已经按文本节点转义保留。
  }
  output += escapeText(source.slice(lastIndex))
  return output
}

/** 生成考生可见的署名引用行（只含获准书名与来源年）。 */
export function citationText(attribution: { bookTitle: string; sourceYear: string }): string {
  return `来源署名：《${attribution.bookTitle}》（${attribution.sourceYear}年）`
}

/** 转义后用于拼进完整 HTML 文档的纯文本。 */
export function escapeHtmlText(text: string): string {
  return escapeText(String(text ?? ''))
}
