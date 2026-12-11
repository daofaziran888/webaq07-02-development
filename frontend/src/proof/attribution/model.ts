// 题源署名校对的核心业务规则：全部为「状态 -> 新状态」的纯流转，
// 不依赖 localStorage / DOM，便于用合成申请、许可与凭据做核对。

import { timelinessOf } from './timeliness'
import type {
  ActionResult,
  AttributionState,
  CollectOutcome,
  EarlyReceipt,
  IssuanceRecord,
  IssuedItem,
  PickupRecord,
  ProofSegment,
  ReprintApplication,
  SourceAttribution,
  StartCredential,
  StartRecord,
  WorkflowEvent,
} from './types'

export const ATTRIBUTION_STORAGE_KEY = 'exam-proof-desk:source-attribution-v1'

export const SEGMENT_ORDER: Record<ProofSegment['segment'], number> = {
  原题: 0,
  扩展段: 1,
}

export function createEmptyState(): AttributionState {
  return {
    version: 1,
    sources: [],
    segments: [],
    applications: [],
    credentials: [],
    starts: [],
    receipts: [],
    issuances: [],
    pickups: [],
    reviewReceipts: [],
    events: [],
  }
}

export function uid(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10)
  return `${prefix}-${Date.now().toString(36)}-${random}`
}

function nowIso(at?: string): string {
  return at ?? new Date().toISOString()
}

function cloneState(state: AttributionState): AttributionState {
  // 状态全部是 JSON 数据（字符串/数组/普通对象）；
  // 用 JSON 克隆同时会剥掉 Vue 的 reactive Proxy（structuredClone 不能克隆 Proxy）。
  return JSON.parse(JSON.stringify(state)) as AttributionState
}

function addEvent(
  state: AttributionState,
  action: string,
  detail: string,
  applicationId?: string,
  at?: string,
): WorkflowEvent {
  const event: WorkflowEvent = {
    id: uid('EV'),
    at: nowIso(at),
    action,
    detail,
    applicationId,
  }
  state.events.unshift(event)
  return event
}

/** 在副本上执行流转，返回新状态；所有动作都不可变地落盘。 */
function transition(state: AttributionState, mutate: (draft: AttributionState) => void): AttributionState {
  const next = cloneState(state)
  mutate(next)
  return next
}

function findApplication(state: AttributionState, applicationId: string): ReprintApplication {
  const app = state.applications.find((item) => item.id === applicationId)
  if (!app) throw new Error(`找不到学校补印申请：${applicationId}`)
  return app
}

function findSource(state: AttributionState, sourceId: string): SourceAttribution {
  const source = state.sources.find((item) => item.id === sourceId)
  if (!source) throw new Error(`找不到来源许可记录：${sourceId}`)
  return source
}

function findSegment(state: AttributionState, segmentId: string): ProofSegment {
  const segment = state.segments.find((item) => item.id === segmentId)
  if (!segment) throw new Error(`找不到校样段：${segmentId}`)
  return segment
}

export function startCountForApplication(state: AttributionState, applicationId: string): number {
  return state.starts.filter((item) => item.applicationId === applicationId).length
}

/** 把题号（如 GA-Q01）压成可用于凭据/凭据号的字母数字段（GAQ01）。 */
export function codeSlug(questionCode: string): string {
  return questionCode.replace(/[^a-zA-Z0-9]/g, '') || 'Q'
}

// ---------------------------------------------------------------------------
// 1. 学校补印申请
// ---------------------------------------------------------------------------

export interface RegisterApplicationInput {
  id?: string
  school: string
  questionCode: string
  title?: string
  note?: string
  at?: string
}

/** 登记（或按题号幂等取回）学校补印申请；同一题号只保留同一笔原申请。 */
export function registerApplication(
  state: AttributionState,
  input: RegisterApplicationInput,
): { state: AttributionState; application: ReprintApplication; created: boolean } {
  const school = input.school.trim()
  const questionCode = input.questionCode.trim()
  if (!school || !questionCode) throw new Error('请填写学校名称与题号（如 GA-Q01）')

  const existing = state.applications.find((app) => app.questionCode === questionCode)
  if (existing) {
    return { state, application: existing, created: false }
  }

  const application: ReprintApplication = {
    id: input.id?.trim() || `APP-${questionCode}`,
    school,
    questionCode,
    title: input.title?.trim() || `${questionCode} 校园题学校补印申请`,
    status: '已登记',
    createdAt: nowIso(input.at),
    note: input.note?.trim() || undefined,
  }
  if (state.applications.some((app) => app.id === application.id)) {
    application.id = uid('APP')
  }

  const next = transition(state, (draft) => {
    draft.applications.push(application)
    addEvent(draft, '登记学校补印申请', `${school} 提交 ${questionCode} 补印申请（${application.id}）`, application.id, input.at)
  })
  return { state: next, application, created: true }
}

// ---------------------------------------------------------------------------
// 2. 题源许可（逐条来源署名；时效性仅作展示）
// ---------------------------------------------------------------------------

export interface RegisterSourceInput {
  id?: string
  questionCode: string
  segment: SourceAttribution['segment']
  bookTitle: string
  sourceYear: string
  edition?: string
  publisher?: string
  /** 新登记来源默认待批；合成场景可直接给「已批准」 */
  status?: SourceAttribution['status']
  internalName?: string
  reviewNote?: string
  approvedAt?: string
  at?: string
}

/**
 * 登记一条题源许可。自然键（题号+段+书名）幂等：
 * 重复录入同一条来源只会更新内容，不会造出第二份许可。
 */
export function registerSource(
  state: AttributionState,
  input: RegisterSourceInput,
): { state: AttributionState; source: SourceAttribution; created: boolean } {
  const questionCode = input.questionCode.trim()
  const bookTitle = input.bookTitle.trim()
  const sourceYear = input.sourceYear.trim()
  if (!questionCode || !bookTitle || !sourceYear) {
    throw new Error('来源登记缺少题号、获准书名或来源年份')
  }
  if (!/^\d{4}$/.test(sourceYear)) throw new Error('来源年份需为四位年份，例如 2025')

  const naturalKey = (source: SourceAttribution) =>
    `${source.questionCode}||${source.segment}||${source.bookTitle}`
  const key = `${questionCode}||${input.segment}||${bookTitle}`
  const existing = state.sources.find((source) => naturalKey(source) === key)

  if (existing) {
    const next = transition(state, (draft) => {
      const target = draft.sources.find((source) => source.id === existing.id)!
      target.sourceYear = sourceYear
      target.edition = input.edition?.trim() || target.edition
      target.publisher = input.publisher?.trim() || target.publisher
      target.internalName = input.internalName?.trim() || target.internalName
      target.reviewNote = input.reviewNote?.trim() || target.reviewNote
      if (input.status) target.status = input.status
      if (input.status === '已批准' && !target.approvedAt) target.approvedAt = nowIso(input.approvedAt ?? input.at)
      addEvent(draft, '补录题源', `更新 ${questionCode}《${bookTitle}》（${sourceYear}）许可记录`, undefined, input.at)
    })
    return { state: next, source: next.sources.find((s) => s.id === existing.id)!, created: false }
  }

  const source: SourceAttribution = {
    id: input.id?.trim() || uid('SRC'),
    questionCode,
    segment: input.segment,
    bookTitle,
    sourceYear,
    edition: input.edition?.trim() || undefined,
    publisher: input.publisher?.trim() || undefined,
    status: input.status ?? '待批',
    internalName: input.internalName?.trim() || undefined,
    reviewNote: input.reviewNote?.trim() || undefined,
    approvedAt: input.status === '已批准' ? nowIso(input.approvedAt ?? input.at) : undefined,
    createdAt: nowIso(input.at),
  }
  if (state.sources.some((item) => item.id === source.id)) source.id = uid('SRC')

  const next = transition(state, (draft) => {
    draft.sources.push(source)
    const timeliness = timelinessOf(source)
    addEvent(
      draft,
      '录入题源',
      `${questionCode} / ${source.segment}：《${bookTitle}》${sourceYear} 年，时效 ${timeliness.status}，许可状态「${source.status}」`,
      undefined,
      input.at,
    )
  })
  return { state: next, source: next.sources.find((s) => s.id === source.id)!, created: true }
}

/** 批准某条来源许可（扩展段必须取得自己的批准）。 */
export function approveSource(
  state: AttributionState,
  sourceId: string,
  at?: string,
): { state: AttributionState; source: SourceAttribution } {
  const source = findSource(state, sourceId)
  if (source.status === '已撤回') {
    throw new Error('该来源许可已撤回，不能直接批准；需重新取得出版方许可后另登记')
  }
  const next = transition(state, (draft) => {
    const target = findSource(draft, sourceId)
    target.status = '已批准'
    target.approvedAt = nowIso(at)
    target.withdrawScope = ''
    addEvent(draft, '批准来源许可', `${target.questionCode} / ${target.segment}《${target.bookTitle}》（${target.sourceYear}）获准`, undefined, at)
  })
  return { state: next, source: findSource(next, sourceId) }
}

/**
 * 撤回来源对「新印次」的许可。
 * 已签发记录中的署名快照不受影响：同次签发的原题校样仍可补领；
 * 但任何新签发/新印次都不能再使用该来源。
 */
export function withdrawSource(
  state: AttributionState,
  sourceId: string,
  scope: '新印次' | '全部' = '新印次',
  at?: string,
): { state: AttributionState; source: SourceAttribution } {
  findSource(state, sourceId)
  const next = transition(state, (draft) => {
    const target = findSource(draft, sourceId)
    target.status = '已撤回'
    target.withdrawScope = scope
    target.withdrawnAt = nowIso(at)
    addEvent(
      draft,
      '撤回来源许可',
      `《${target.bookTitle}》（${target.sourceYear}）撤回对${scope}的许可；同次已签发快照保留`,
      undefined,
      at,
    )
  })
  return { state: next, source: findSource(next, sourceId) }
}

// ---------------------------------------------------------------------------
// 3. 校样段（原题 / 独立排版扩展段）
// ---------------------------------------------------------------------------

export interface RegisterSegmentInput {
  id?: string
  applicationId: string
  segment: ProofSegment['segment']
  number?: string
  body: string
  audience?: ProofSegment['audience']
  sourceId: string
  layoutNote?: string
  status?: ProofSegment['status']
  at?: string
}

export function registerSegment(
  state: AttributionState,
  input: RegisterSegmentInput,
): { state: AttributionState; segment: ProofSegment; created: boolean } {
  const app = findApplication(state, input.applicationId)
  const source = findSource(state, input.sourceId)
  if (!input.body.trim()) throw new Error('请填写校样正文')
  if (source.questionCode !== app.questionCode) {
    throw new Error(`来源 ${source.bookTitle} 不属于题号 ${app.questionCode}，不能挂到该申请`)
  }
  if (source.segment !== input.segment) {
    throw new Error(`来源《${source.bookTitle}》对应「${source.segment}」，不能用于「${input.segment}」；扩展段须使用自身来源`)
  }

  const existing = state.segments.find(
    (segment) => segment.applicationId === app.id && segment.segment === input.segment,
  )
  if (existing) {
    const next = transition(state, (draft) => {
      const target = findSegment(draft, existing.id)
      target.number = input.number?.trim() || target.number
      target.body = input.body
      target.audience = input.audience ?? target.audience
      target.sourceId = input.sourceId
      target.layoutNote = input.layoutNote?.trim() || target.layoutNote
      if (input.status) target.status = input.status
      addEvent(draft, '登记校样段', `${app.questionCode} / ${input.segment} 更新校样正文与对应来源`, app.id, input.at)
    })
    return { state: next, segment: findSegment(next, existing.id), created: false }
  }

  const segment: ProofSegment = {
    id: input.id?.trim() || `SEG-${app.questionCode}-${input.segment}`,
    applicationId: app.id,
    questionCode: app.questionCode,
    segment: input.segment,
    number: input.number?.trim() || `${app.questionCode}-${input.segment}`,
    body: input.body,
    audience: input.audience ?? '考生',
    status: input.status ?? '待校',
    sourceId: input.sourceId,
    layoutNote: input.layoutNote?.trim() || undefined,
    createdAt: nowIso(input.at),
    approvedAt: input.status === '准印' ? nowIso(input.at) : undefined,
  }
  if (state.segments.some((item) => item.id === segment.id)) segment.id = uid('SEG')

  const next = transition(state, (draft) => {
    draft.segments.push(segment)
    addEvent(draft, '登记校样段', `${app.school} ${app.questionCode} / ${segment.segment}（题号 ${segment.number}）已登记`, app.id, input.at)
  })
  return { state: next, segment: findSegment(next, segment.id), created: true }
}

export function decideSegment(
  state: AttributionState,
  segmentId: string,
  status: Extract<ProofSegment['status'], '准印' | '退回'>,
  at?: string,
): { state: AttributionState; segment: ProofSegment } {
  findSegment(state, segmentId)
  const next = transition(state, (draft) => {
    const target = findSegment(draft, segmentId)
    target.status = status
    if (status === '准印') target.approvedAt = nowIso(at)
    addEvent(draft, status === '准印' ? '校样准印' : '校样退回', `${target.number}（${target.segment}）状态 → ${status}`, target.applicationId, at)
    if (status === '准印') {
      const app = draft.applications.find((app) => app.id === target.applicationId)
      if (app && app.status === '已登记') app.status = '原题已签发'
    }
  })
  return { state: next, segment: findSegment(next, segmentId) }
}

/** 该段当前是否满足签发条件：考生用途 + 已准印 + 自身来源已批准。 */
export function segmentSignable(state: AttributionState, segment: ProofSegment): boolean {
  if (segment.audience !== '考生' || segment.status !== '准印') return false
  const source = state.sources.find((item) => item.id === segment.sourceId)
  return Boolean(source && source.status === '已批准')
}

// ---------------------------------------------------------------------------
// 4. 首次开工凭据与开工台账（新开工次数归零的关键）
// ---------------------------------------------------------------------------

export interface RegisterStartInput {
  applicationId: string
  credentialCode?: string
  firstStartAt?: string
  confirmStatus?: StartCredential['confirmStatus']
  note?: string
  at?: string
}

/**
 * 凭首次开工凭据登记开工：同一申请只允许一条 seq=1 的开工台账。
 * 学校事后补领/取件都不会再调用本函数，因此新开工次数恒为 0。
 */
export function registerFirstStart(
  state: AttributionState,
  input: RegisterStartInput,
): { state: AttributionState; credential: StartCredential; start: StartRecord } {
  const app = findApplication(state, input.applicationId)
  const existingStart = state.starts.find((item) => item.applicationId === app.id)
  if (existingStart) {
    const credential = state.credentials.find((item) => item.id === existingStart.credentialId)
    if (credential) {
      return { state, credential, start: existingStart }
    }
    throw new Error('该申请已有开工登记，但找不到对应开工凭据')
  }

  const at = input.at ?? input.firstStartAt ?? new Date().toISOString()
  const slug = codeSlug(app.questionCode)
  const credential: StartCredential = {
    id: `CRED-${slug}-START1`,
    applicationId: app.id,
    questionCode: app.questionCode,
    credentialCode: input.credentialCode?.trim() || `KG-${app.questionCode}-首次开工`,
    firstStartAt: input.firstStartAt ?? at,
    confirmStatus: input.confirmStatus ?? '确认迟到',
    note: input.note?.trim() || '开工确认迟到，学校尚未收到确认',
    createdAt: at,
  }
  const start: StartRecord = {
    id: `START-${app.id}-1`,
    applicationId: app.id,
    credentialId: credential.id,
    seq: 1,
    startedAt: at,
    channel: '首次开工凭据',
  }

  const next = transition(state, (draft) => {
    draft.credentials.push(credential)
    draft.starts.push(start)
    const appTarget = draft.applications.find((item) => item.id === app.id)!
    if (appTarget.status === '已登记' || appTarget.status === '原题已签发') {
      appTarget.status = '开工待复核'
    }
    addEvent(draft, '登记首次开工', `收到首次开工凭据 ${credential.credentialCode}，旧印次已开印（台账 seq=1）`, app.id, at)
  })
  return {
    state: next,
    credential: next.credentials.find((item) => item.id === credential.id)!,
    start: next.starts.find((item) => item.id === start.id)!,
  }
}

// ---------------------------------------------------------------------------
// 5. 早期校样回执：只记题号，补认获批书名年份并复核
// ---------------------------------------------------------------------------

export interface RegisterReceiptInput {
  id?: string
  questionNumbers: string[]
  receiptText?: string
  createdAt?: string
  at?: string
}

export function registerEarlyReceipt(
  state: AttributionState,
  input: RegisterReceiptInput,
): { state: AttributionState; receipt: EarlyReceipt } {
  const numbers = input.questionNumbers.map((value) => value.trim()).filter(Boolean)
  if (!numbers.length) throw new Error('早期回执至少要记录一个题号')
  const receipt: EarlyReceipt = {
    id: input.id?.trim() || uid('RCP'),
    questionNumbers: numbers,
    sourceEdition: '',
    receiptText: input.receiptText?.trim() || `早期校样回执：仅登记题号 ${numbers.join('、')}（无来源版次）`,
    reviewStatus: '待补认',
    createdAt: input.createdAt ?? nowIso(input.at),
  }
  if (state.receipts.some((item) => item.id === receipt.id)) receipt.id = uid('RCP')
  const next = transition(state, (draft) => {
    draft.receipts.push(receipt)
    addEvent(draft, '登记早期校样回执', `${receipt.receiptText}；来源版次缺失，需补认`, undefined, input.at)
  })
  return { state: next, receipt: next.receipts.find((item) => item.id === receipt.id)! }
}

/** 补认：把只有题号的回执关联到一条「已批准」的书名与年份。 */
export function recognizeReceiptSource(
  state: AttributionState,
  receiptId: string,
  sourceId: string,
  at?: string,
): { state: AttributionState; receipt: EarlyReceipt } {
  const receipt = state.receipts.find((item) => item.id === receiptId)
  if (!receipt) throw new Error('找不到早期校样回执')
  if (receipt.reviewStatus === '已复核') throw new Error('该回执已复核完成，无需重复补认')
  const source = findSource(state, sourceId)
  if (!receipt.questionNumbers.includes(source.questionCode)) {
    throw new Error(`回执只记了题号 ${receipt.questionNumbers.join('、')}，不能补认 ${source.questionCode} 的来源`)
  }
  if (source.status !== '已批准') {
    throw new Error('来源有歧义时，只能补认已批准的书名和年份；待批/已撤回来源不能作为补认结果')
  }

  const next = transition(state, (draft) => {
    const target = draft.receipts.find((item) => item.id === receiptId)!
    const sourceTarget = findSource(draft, sourceId)
    target.recognizedSourceId = sourceId
    target.recognizedBookTitle = sourceTarget.bookTitle
    target.recognizedSourceYear = sourceTarget.sourceYear
    target.reviewStatus = '已补认待复核'
    const linkedApp = draft.applications.find((app) => app.questionCode === sourceTarget.questionCode)
    if (linkedApp) target.applicationId = linkedApp.id
    addEvent(
      draft,
      '补认回执来源',
      `早期回执 ${target.id} 补认为《${sourceTarget.bookTitle}》（${sourceTarget.sourceYear}，已批准），待复核`,
      target.applicationId,
      at,
    )
  })
  return { state: next, receipt: next.receipts.find((item) => item.id === receiptId)! }
}

/** 复核通过：继续办理「原回执上的补印」，不另开申请、不另开印制。 */
export function reviewReceipt(
  state: AttributionState,
  receiptId: string,
  at?: string,
): { state: AttributionState; receipt: EarlyReceipt } {
  const receipt = state.receipts.find((item) => item.id === receiptId)
  if (!receipt) throw new Error('找不到早期校样回执')
  if (receipt.reviewStatus !== '已补认待复核') {
    throw new Error('请先补认获批书名和年份，再提交复核')
  }
  const source = findSource(state, receipt.recognizedSourceId!)
  if (source.status !== '已批准') throw new Error('补认来源当前未获准，复核不能通过')

  const next = transition(state, (draft) => {
    const target = draft.receipts.find((item) => item.id === receiptId)!
    target.reviewStatus = '已复核'
    target.reviewedAt = nowIso(at)
    if (target.applicationId) {
      const app = draft.applications.find((item) => item.id === target.applicationId)
      if (app && app.status === '已登记') app.status = '原题已签发'
    }
    addEvent(
      draft,
      '回执复核通过',
      `早期回执 ${target.id} 复核通过：按补认署名《${source.bookTitle}》（${source.sourceYear}）继续原申请 ${target.applicationId ?? ''} 的补印`,
      target.applicationId,
      at,
    )
  })
  return { state: next, receipt: next.receipts.find((item) => item.id === receiptId)! }
}

// ---------------------------------------------------------------------------
// 6. 签发：同一份署名记录（每个申请一条 IssuanceRecord）
// ---------------------------------------------------------------------------

export interface IssueInput {
  applicationId: string
  issuer?: string
  /** 只签发指定段；默认签发所有当前可签发段 */
  segmentIds?: string[]
  at?: string
}

export interface IssueResult {
  issuance: IssuanceRecord
  addedItems: IssuedItem[]
  reused: boolean
}

function receiptNumberFor(state: AttributionState, app: ReprintApplication, at: string): string {
  const year = new Date(at).getFullYear()
  const slug = codeSlug(app.questionCode)
  const sameYear = state.issuances.filter((item) => item.receiptNo.includes(`-${year}-`)).length + 1
  const seq = String(sameYear).padStart(3, '0')
  return `QSG-${year}-${slug}-${seq}`
}

/**
 * 生成或追加署名交付件。
 * - 只收录「考生用途 + 校样准印 + 本段自身来源已批准」的段；
 * - 已在同一条记录里的段（含原题）幂等跳过，同一原题不会再开一份；
 * - 不登记任何开工次数。
 */
export function issueDelivery(state: AttributionState, input: IssueInput): { state: AttributionState; result: IssueResult } {
  const app = findApplication(state, input.applicationId)
  const at = nowIso(input.at)
  const wanted = input.segmentIds?.length ? new Set(input.segmentIds) : null

  const candidates = state.segments
    .filter((segment) => segment.applicationId === app.id)
    .filter((segment) => (wanted ? wanted.has(segment.id) : true))
    .filter((segment) => segmentSignable(state, segment))
    .sort((a, b) => SEGMENT_ORDER[a.segment] - SEGMENT_ORDER[b.segment] || a.number.localeCompare(b.number))

  const existing = state.issuances.find((record) => record.applicationId === app.id)
  const alreadyIssued = new Set(existing?.items.map((item) => item.segmentId) ?? [])
  const newSegments = candidates.filter((segment) => !alreadyIssued.has(segment.id))
  const addedItems: IssuedItem[] = []

  if (newSegments.length === 0) {
    if (existing && existing.items.length > 0) {
      // 可签发段都已在同一条记录里（即使其来源事后被撤回）：
      // 幂等返回原记录，绝不另开一份。
      const next = transition(state, (draft) => {
        const record = draft.issuances.find((item) => item.applicationId === app.id)!
        addEvent(draft, '重复签发拦截', `凭据 ${record.receiptNo} 已包含所选项，沿用同一份署名记录，不另开印制`, app.id, at)
      })
      const issuance = next.issuances.find((record) => record.applicationId === app.id)!
      return { state: next, result: { issuance, addedItems, reused: true } }
    }
    // 还没有任何签发记录，却没有可签发段：给出逐条原因并拒绝。
    const all = state.segments.filter((segment) => segment.applicationId === app.id)
    const reasons = all.length
      ? all.map((segment) => {
          const source = state.sources.find((item) => item.id === segment.sourceId)
          const problems: string[] = []
          if (segment.audience !== '考生') problems.push('非考生用途')
          if (segment.status !== '准印') problems.push(`校样${segment.status}`)
          if (!source) problems.push('未挂来源')
          else if (source.status !== '已批准') problems.push(`来源「${source.bookTitle}」${source.status}`)
          return `${segment.segment}(${segment.number})：${problems.join('、') || '可签发'}`
        })
      : ['该申请还没有登记校样段']
    throw new Error(`暂无可签发的署名段：${reasons.join('；')}。时效性 PASS 不能替代逐条来源批准。`)
  }

  const next = transition(state, (draft) => {
    let record = draft.issuances.find((item) => item.applicationId === app.id)
    if (!record) {
      record = {
        id: `ISS-${app.id}`,
        applicationId: app.id,
        school: app.school,
        questionCode: app.questionCode,
        receiptNo: receiptNumberFor(draft, app, at),
        issuer: input.issuer?.trim() || '签发员',
        createdAt: at,
        updatedAt: at,
        revision: 0,
        items: [],
      }
      draft.issuances.push(record)
    }

    // 本批次号：首次签发为 1，追加扩展段为 2；原题条目保留首次批次与快照。
    const batch = record.revision + 1
    const draftAlready = new Set(record.items.map((item) => item.segmentId))
    for (const segment of newSegments) {
      if (draftAlready.has(segment.id)) continue
      const source = findSource(draft, segment.sourceId)
      const item: IssuedItem = {
        segmentId: segment.id,
        segment: segment.segment,
        number: segment.number,
        body: segment.body,
        sourceId: source.id,
        attribution: { bookTitle: source.bookTitle, sourceYear: source.sourceYear },
        issuedAt: at,
        revision: batch,
      }
      record.items.push(item)
      addedItems.push(item)
    }

    record.items.sort((a, b) => SEGMENT_ORDER[a.segment] - SEGMENT_ORDER[b.segment] || a.number.localeCompare(b.number))
    record.revision = batch
    record.updatedAt = at
    const kinds = addedItems.map((item) => item.segment).join('、')
    addEvent(
      draft,
      existing ? '追加签发署名段' : '生成署名交付件',
      `凭据 ${record.receiptNo} 第 ${batch} 批：${kinds} 入件，署名 ${addedItems.map((item) => `《${item.attribution.bookTitle}》(${item.attribution.sourceYear})`).join('；')}`,
      app.id,
      at,
    )
    const appTarget = draft.applications.find((item) => item.id === app.id)!
    if (record.items.some((item) => item.segment === '扩展段')) appTarget.status = '扩展段已签发'
    else appTarget.status = '原题已签发'
  })

  const issuance = next.issuances.find((record) => record.applicationId === app.id)!
  return {
    state: next,
    result: { issuance, addedItems, reused: addedItems.length === 0 && Boolean(existing) },
  }
}

// ---------------------------------------------------------------------------
// 7. 学校凭首次开工凭据取件（与签发视图核对同一份记录）
// ---------------------------------------------------------------------------

export interface CollectInput {
  credentialId: string
  mode: 'reissue' | 'review-receipt'
  at?: string
  message?: string
}

/**
 * 学校取件入口的统一办理：
 * - reissue：核对凭据 -> 找到同一申请的同一条 IssuanceRecord -> 补领同次交付，
 *   只给签发当时已准印的原题与署名快照；不新增开工；
 * - review-receipt：把开工凭据留存为「旧印次已开工、校样待复核」回执，
 *   印制台账照旧，现场不提供补发件。
 */
export function collectWithCredential(state: AttributionState, input: CollectInput): {
  state: AttributionState
  outcome: CollectOutcome
} {
  const credential = state.credentials.find((item) => item.id === input.credentialId)
  if (!credential) throw new Error('找不到该首次开工凭据，请先登记或核对凭据编号')
  const app = findApplication(state, credential.applicationId)
  const beforeStarts = startCountForApplication(state, app.id)
  const at = nowIso(input.at)

  if (input.mode === 'reissue') {
    const issuance = state.issuances.find((record) => record.applicationId === app.id)
    if (!issuance || issuance.items.length === 0) {
      throw new Error('原申请还没有已签发的署名交付记录，无法补领；请先由签发员生成交付件')
    }
    const next = transition(state, (draft) => {
      const pickup: PickupRecord = {
        id: uid('PKP'),
        applicationId: app.id,
        issuanceId: issuance.id,
        credentialId: credential.id,
        kind: '同次补领',
        at,
        message: input.message?.trim() || '核对同一份署名记录，补领同次签发的原题校样及署名；未新开印制',
      }
      draft.pickups.push(pickup)
      addEvent(draft, '学校同次补领', `凭 ${credential.credentialCode} 领取凭据 ${issuance.receiptNo} 的同次校样与署名`, app.id, at)
      return pickup
    })
    const pickup = next.pickups[0] ? next.pickups.find((item) => item.credentialId === credential.id && item.kind === '同次补领')! : undefined
    const afterStarts = startCountForApplication(next, app.id)
    if (afterStarts !== beforeStarts) throw new Error('补领不得新增开工登记')
    return {
      state: next,
      outcome: {
        kind: '同次补领',
        message: '已核对签发视图与取件入口共用的同一份署名记录，取得同次签发的原题校样及署名；新开工次数为 0。',
        pickup: pickup!,
        issuance: next.issuances.find((record) => record.id === issuance.id),
        newStartCount: afterStarts,
      },
    }
  }

  // review-receipt：留存凭据，出具待复核回执，不给补发件
  const next = transition(state, (draft) => {
    const receiptRecord = {
      id: uid('RR'),
      applicationId: app.id,
      credentialId: credential.id,
      headline: '旧印次已开工、校样待复核',
      at,
    }
    draft.reviewReceipts.push(receiptRecord)
    const pickup: PickupRecord = {
      id: uid('PKP'),
      applicationId: app.id,
      issuanceId: draft.issuances.find((record) => record.applicationId === app.id)?.id ?? '',
      credentialId: credential.id,
      kind: '复核回执',
      at,
      message: input.message?.trim() || '开工凭据留存为复核回执：旧印次已开工、校样待复核；印制照旧登记，现场不提供补发件',
    }
    draft.pickups.push(pickup)
    const appTarget = draft.applications.find((item) => item.id === app.id)!
    appTarget.status = '开工待复核'
    addEvent(draft, '出具校样待复核回执', `凭据 ${credential.credentialCode}：旧印次已开工、校样待复核；印制登记照旧，现场不发补发件`, app.id, at)
  })
  const reviewReceipt = next.reviewReceipts.find((item) => item.credentialId === credential.id)
  const pickup = [...next.pickups].reverse().find((item) => item.credentialId === credential.id && item.kind === '复核回执')!
  const afterStarts = startCountForApplication(next, app.id)
  if (afterStarts !== beforeStarts) throw new Error('出具复核回执不得新增开工登记')
  return {
    state: next,
    outcome: {
      kind: '复核回执',
      message: '已留存首次开工凭据并出具回执：旧印次已开工、校样待复核；印制照旧登记，现场拿不到补发件；新开工次数为 0。',
      pickup,
      receipt: reviewReceipt,
      issuance: next.issuances.find((record) => record.applicationId === app.id),
      newStartCount: afterStarts,
    },
  }
}

// ---------------------------------------------------------------------------
// 8. 查询辅助
// ---------------------------------------------------------------------------

export function findIssuanceForApplication(state: AttributionState, applicationId: string): IssuanceRecord | undefined {
  return state.issuances.find((record) => record.applicationId === applicationId)
}

/** 交付件公开视图模型：只有获准书名、来源年与已签发正文。 */
export function publicDeliveryItems(record: IssuanceRecord) {
  return [...record.items]
    .sort((a, b) => SEGMENT_ORDER[a.segment] - SEGMENT_ORDER[b.segment] || a.number.localeCompare(b.number))
    .map((item) => ({
      key: `${record.id}-${item.segmentId}`,
      segment: item.segment,
      number: item.number,
      body: item.body,
      attribution: { ...item.attribution },
    }))
}

/** 隐私自检：公开投影中绝不允许出现的内部词。 */
export function forbiddenLeaksInDelivery(record: IssuanceRecord, forbiddenTexts: string[]): string[] {
  const publicBlob = JSON.stringify({
    receiptNo: record.receiptNo,
    school: record.school,
    items: publicDeliveryItems(record).map((item) => ({
      number: item.number,
      body: item.body,
      attribution: item.attribution,
    })),
  })
  return forbiddenTexts.filter((text) => text && publicBlob.includes(text))
}

export function actionOk(message: string): ActionResult {
  return { ok: true, message }
}
