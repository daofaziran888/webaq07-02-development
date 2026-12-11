// 合成核对场景：学校补印申请、来源许可、校样段、开工凭据与早期回执。
// 每个 checkpoint 对应任务给出的一组核对步骤，全部经由 model 的正式流转构造。

import {
  createEmptyState,
  issueDelivery,
  registerApplication,
  registerEarlyReceipt,
  registerFirstStart,
  registerSegment,
  registerSource,
} from './model'
import type { AttributionState } from './types'

export const SCHOOL_NAME = '澄明中学（合成）'
export const QUESTION_CODE = 'GA-Q01'

export const APPROVED_BOOK_TITLE = '2025年校园植物观察册'
export const APPROVED_YEAR = '2025'
export const APPROVED_SOURCE_ID = 'SRC-GAQ01-2025'
export const ORIG_SEGMENT_ID = 'SEG-GAQ01-ORIG'
export const APP_ID = 'APP-GAQ01'
export const ISSUANCE_ID = 'ISS-APP-GAQ01'
export const RECEIPT_NO = 'QSG-2026-GAQ01-001'
export const START_CREDENTIAL_ID = 'CRED-GAQ01-START1'

export const OLD_DRAFT_TITLE = '2015年教研组校内旧稿'
export const OLD_DRAFT_YEAR = '2015'
export const OLD_SOURCE_ID = 'SRC-GAQ01-2015-OLD'
export const OLD_REVIEW_NOTE =
  '评审注记：2015年教研组校内旧稿为校内资料，含未公开植物名录，未获出版许可，禁止写入考生件。'

export const EXT_BOOK_TITLE = '校园植物扩展观察手册'
export const EXT_YEAR = '2026'
export const EXT_SOURCE_ID = 'SRC-GAQ01-EXT-2026'
export const EXT_SEGMENT_ID = 'SEG-GAQ01-EXT'

export const EARLY_RECEIPT_ID = 'RCP-GAQ01-EARLY'

export const ORIG_BODY =
  '<p>原题：观察校园常见植物的叶序、花期与生境，完成观察记录。</p>' +
  '<p>本题按获准来源《2025年校园植物观察册》（2025年）的观察方法命制。</p>'

export const EXT_BODY =
  '<p>扩展段（独立排版）：扩展段专属正文标记——叶脉物候独立记录表。</p>' +
  '<ul><li>记录三种校园植物的叶脉形态</li><li>连续一周比对叶花物候变化</li></ul>'

/** 任何考生可见产物中都不得出现的内部文本。 */
export const FORBIDDEN_IN_PUBLIC = [OLD_DRAFT_TITLE, OLD_REVIEW_NOTE]

export type ScenarioCheckpoint = 'blank' | 'only-original' | 'started' | 'early'

export function buildScenario(checkpoint: ScenarioCheckpoint): AttributionState {
  let state = createEmptyState()

  if (checkpoint === 'blank') return state

  const appResult = registerApplication(state, {
    id: APP_ID,
    school: SCHOOL_NAME,
    questionCode: QUESTION_CODE,
    title: 'GA-Q01 校园植物观察题学校补印申请（原题＋独立排版扩展段）',
    note: '同一笔学校补印，含原题与独立排版扩展段',
    at: '2026-12-01T08:00:00+08:00',
  })
  state = appResult.state

  const approved = registerSource(state, {
    id: APPROVED_SOURCE_ID,
    questionCode: QUESTION_CODE,
    segment: '原题',
    bookTitle: APPROVED_BOOK_TITLE,
    sourceYear: APPROVED_YEAR,
    edition: '2025年第1版',
    publisher: '校园观察出版方（合成许可）',
    status: '已批准',
    approvedAt: '2026-12-01T09:00:00+08:00',
    at: '2026-12-01T09:00:00+08:00',
  })
  state = approved.state

  const orig = registerSegment(state, {
    id: ORIG_SEGMENT_ID,
    applicationId: APP_ID,
    segment: '原题',
    number: QUESTION_CODE,
    body: ORIG_BODY,
    audience: '考生',
    sourceId: APPROVED_SOURCE_ID,
    layoutNote: '原题版面',
    status: '准印',
    at: '2026-12-02T14:00:00+08:00',
  })
  state = orig.state

  if (checkpoint === 'only-original') return state

  // 原题已签发一次（同一份署名记录 ISS-APP-GAQ01）
  const issued = issueDelivery(state, {
    applicationId: APP_ID,
    issuer: '签发员',
    at: '2026-12-05T10:00:00+08:00',
  })
  state = issued.state

  // 首次开工凭据到达并登记台账（seq=1）；开工确认迟到，学校尚未收到确认
  const started = registerFirstStart(state, {
    applicationId: APP_ID,
    credentialCode: 'KG-GAQ01-20261209-01',
    firstStartAt: '2026-12-09T09:30:00+08:00',
    confirmStatus: '确认迟到',
    note: '开工确认迟到，学校回来下载前尚未收到确认',
    at: '2026-12-09T09:30:00+08:00',
  })
  state = started.state

  if (checkpoint === 'started') return state

  // ---- early：完整叙事基线 ----
  // 2015 教研组校内旧稿：已录入但未获准（危险的时效 PASS 陷阱来源）
  const old = registerSource(state, {
    id: OLD_SOURCE_ID,
    questionCode: QUESTION_CODE,
    segment: '扩展段',
    bookTitle: OLD_DRAFT_TITLE,
    sourceYear: OLD_DRAFT_YEAR,
    internalName: OLD_DRAFT_TITLE,
    reviewNote: OLD_REVIEW_NOTE,
    status: '待批',
    at: '2026-12-10T11:00:00+08:00',
  })
  state = old.state

  // 扩展段自身的新来源：尚未获批（与 2015 旧稿是两条不同许可）
  const extSource = registerSource(state, {
    id: EXT_SOURCE_ID,
    questionCode: QUESTION_CODE,
    segment: '扩展段',
    bookTitle: EXT_BOOK_TITLE,
    sourceYear: EXT_YEAR,
    edition: '2026年扩展版',
    publisher: '校园观察出版方（合成扩展许可）',
    status: '待批',
    reviewNote: '扩展段新来源许可尚未获批，须使用自身获批正文与引用，不能沿用原题旧件许可。',
    at: '2026-12-10T11:20:00+08:00',
  })
  state = extSource.state

  const ext = registerSegment(state, {
    id: EXT_SEGMENT_ID,
    applicationId: APP_ID,
    segment: '扩展段',
    number: `${QUESTION_CODE}-扩展`,
    body: EXT_BODY,
    audience: '考生',
    sourceId: EXT_SOURCE_ID,
    layoutNote: '独立排版',
    status: '待校',
    at: '2026-12-10T11:40:00+08:00',
  })
  state = ext.state

  // 早期校样回执：只记题号，没有来源版次
  const receipt = registerEarlyReceipt(state, {
    id: EARLY_RECEIPT_ID,
    questionNumbers: [QUESTION_CODE],
    receiptText: '早期校样回执：仅登记题号 GA-Q01（无来源版次）',
    createdAt: '2026-11-20T16:00:00+08:00',
    at: '2026-11-20T16:00:00+08:00',
  })
  state = receipt.state

  return state
}

export const CHECKPOINT_LABELS: Record<ScenarioCheckpoint, string> = {
  blank: '空白工作台',
  'only-original': '核对场景①：仅有获准原书',
  started: '核对场景②：原题已开印·待撤回许可',
  early: '核对场景③④：早期回执·扩展段·隐私',
}
