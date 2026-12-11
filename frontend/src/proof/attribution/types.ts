// 题源署名校对域：来源许可、校样段、学校补印申请、开工凭据、
// 早期回执与同一份署名交付记录。所有签发/取件动作都围绕这里的状态流转。

export type SegmentKind = '原题' | '扩展段'

/** 来源许可状态：时效性 PASS 不是许可；只有「已批准」才能进入考生交付。 */
export type SourceStatus = '待批' | '已批准' | '已撤回'

export type TimelinessStatus = 'PASS' | 'FAIL' | '未知'

export interface SourceAttribution {
  id: string
  /** 题号/题源编码，例如 GA-Q01 */
  questionCode: string
  /** 该来源对应的排版段：原题 / 扩展段 */
  segment: SegmentKind
  /** 获准书名（唯一允许进入考生件的名称字段） */
  bookTitle: string
  /** 获准来源年（四位年份，唯一允许进入考生件的年份字段） */
  sourceYear: string
  /** 版次：仅签发台内部核对，不写入考生预览/下载件 */
  edition?: string
  /** 出版方：仅内部 */
  publisher?: string
  status: SourceStatus
  /** 撤回范围：撤回对「新印次」的许可不影响同次已签发快照 */
  withdrawScope?: '新印次' | '全部' | ''
  /** 校内旧稿等内部名称：禁止进入公开 DOM/HTML */
  internalName?: string
  /** 评审注记：内部留痕，禁止进入公开 DOM/HTML */
  reviewNote?: string
  approvedAt?: string
  withdrawnAt?: string
  createdAt: string
}

export type ProofStatus = '待校' | '准印' | '退回'

export interface ProofSegment {
  id: string
  applicationId: string
  questionCode: string
  segment: SegmentKind
  /** 校样上展示的题号，例如 GA-Q01 / GA-Q01-扩展 */
  number: string
  /** 校样正文（受信编辑 HTML，渲染时再过白名单清洗） */
  body: string
  audience: '考生' | '内部'
  status: ProofStatus
  /** 必须指向本段「自身」的来源许可，不能借用旧件或许可 */
  sourceId: string
  /** 排版说明，例如「独立排版」 */
  layoutNote?: string
  createdAt: string
  approvedAt?: string
}

export type ApplicationStatus =
  | '已登记'
  | '原题已签发'
  | '开工待复核'
  | '扩展段已签发'
  | '已完成交付'

export interface ReprintApplication {
  id: string
  school: string
  questionCode: string
  title: string
  status: ApplicationStatus
  createdAt: string
  note?: string
}

export type ConfirmStatus = '待确认' | '已确认' | '确认迟到'

export interface StartCredential {
  id: string
  applicationId: string
  questionCode: string
  /** 凭据上的凭据编号 */
  credentialCode: string
  firstStartAt: string
  /** 开工确认是否迟到：学校尚未收到确认 */
  confirmStatus: ConfirmStatus
  note?: string
  createdAt: string
}

/** 开工/印制登记台账：同一申请的首次开工只登记一次，补领不新增。 */
export interface StartRecord {
  id: string
  applicationId: string
  credentialId: string
  /** 同一申请内的开工序号，首次为 1 */
  seq: number
  startedAt: string
  channel: '首次开工凭据'
}

export type ReceiptReviewStatus = '待补认' | '已补认待复核' | '已复核'

/** 早期校样回执：只记题号，没有来源版次，存在来源歧义。 */
export interface EarlyReceipt {
  id: string
  /** 补认复核后关联回的原申请；办理始终落在原回执/原申请上 */
  applicationId?: string
  questionNumbers: string[]
  /** 故意为空：回执没有来源版次 */
  sourceEdition: string
  receiptText: string
  reviewStatus: ReceiptReviewStatus
  recognizedSourceId?: string
  /** 补认结果快照：必须是已批准的书名与年份 */
  recognizedBookTitle?: string
  recognizedSourceYear?: string
  reviewedAt?: string
  createdAt: string
}

/** 对外公开的署名投影：只有获准书名与来源年。 */
export interface PublicAttribution {
  bookTitle: string
  sourceYear: string
}

export interface IssuedItem {
  segmentId: string
  segment: SegmentKind
  number: string
  /** 签发当时的正文快照 */
  body: string
  sourceId: string
  /** 签发当时锁定的署名快照；之后来源撤回也不改写同次交付 */
  attribution: PublicAttribution
  issuedAt: string
  /** 该段进入同一份记录的批次号 */
  revision: number
}

/**
 * 同一份署名交付记录：签发视图与学校取件入口都核对它。
 * 一个学校补印申请对应且仅对应一条 IssuanceRecord；
 * 原题与独立排版的扩展段以 items 追加方式进入同一条记录。
 */
export interface IssuanceRecord {
  id: string
  applicationId: string
  school: string
  questionCode: string
  /** 签发凭据号，学校下载件上可查 */
  receiptNo: string
  issuer: string
  createdAt: string
  updatedAt: string
  revision: number
  items: IssuedItem[]
}

export type PickupKind = '同次补领' | '复核回执'

export interface PickupRecord {
  id: string
  applicationId: string
  issuanceId: string
  credentialId?: string
  kind: PickupKind
  at: string
  message: string
}

/** 凭开工凭据留存后出具的复核回执：旧印次已开工、校样待复核。 */
export interface ReviewReceiptRecord {
  id: string
  applicationId: string
  credentialId: string
  headline: string
  at: string
}

export interface WorkflowEvent {
  id: string
  at: string
  action: string
  detail: string
  applicationId?: string
}

export interface AttributionState {
  version: 1
  sources: SourceAttribution[]
  segments: ProofSegment[]
  applications: ReprintApplication[]
  credentials: StartCredential[]
  starts: StartRecord[]
  receipts: EarlyReceipt[]
  issuances: IssuanceRecord[]
  pickups: PickupRecord[]
  reviewReceipts: ReviewReceiptRecord[]
  events: WorkflowEvent[]
}

export interface ActionResult<T = undefined> {
  ok: boolean
  message: string
  data?: T
}

export interface CollectOutcome {
  kind: PickupKind
  message: string
  pickup: PickupRecord
  receipt?: ReviewReceiptRecord
  issuance?: IssuanceRecord
  /** 本次办理后的新开工次数（必须与办理前一致） */
  newStartCount: number
}
