import type { SourceAttribution, TimelinessStatus } from './types'

/**
 * 来源时效性沿用工作台既有口径：来源年份距当前不超过 5 年记 PASS。
 * 注意：这只是「年份新旧」粗筛，绝不构成来源许可；
 * 签发授权只认 SourceAttribution.status === '已批准' 的逐条署名。
 */
export interface TimelinessResult {
  status: TimelinessStatus
  sourceYear: string
  ageGap: number
}

export function timelinessOf(source: Pick<SourceAttribution, 'sourceYear'>, nowYear: number = new Date().getFullYear()): TimelinessResult {
  const sourceYear = String(source.sourceYear ?? '').trim()
  const yearNumber = Number.parseInt(sourceYear, 10)
  if (!Number.isSafeInteger(yearNumber)) {
    return { status: '未知', sourceYear, ageGap: 0 }
  }
  const ageGap = nowYear - yearNumber
  return { status: ageGap <= 5 ? 'PASS' : 'FAIL', sourceYear, ageGap }
}

/**
 * 题目级时效性汇总：只要该题存在一个近 5 年来源就显示 PASS
 * （与任务场景中「录入 2025 获准书后再录入 2015 旧稿，时效仍 PASS」一致）。
 * 同时返回逐条结果，让签发员看清 PASS 之下仍有未获准旧稿。
 */
export function questionTimeliness(
  sources: SourceAttribution[],
  questionCode: string,
  nowYear: number = new Date().getFullYear(),
): { aggregate: TimelinessStatus; rows: TimelinessResult[] } {
  const rows = sources
    .filter((source) => source.questionCode === questionCode)
    .map((source) => timelinessOf(source, nowYear))
  const aggregate: TimelinessStatus = rows.some((row) => row.status === 'PASS')
    ? 'PASS'
    : rows.length === 0
      ? '未知'
      : 'FAIL'
  return { aggregate, rows }
}
