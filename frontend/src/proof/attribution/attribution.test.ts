// @ts-nocheck
// 题源署名校对：用合成的学校补印申请、来源许可和开工凭据核对签发结果。
import { describe, expect, it } from 'vitest'

import {
  APP_ID,
  APPROVED_BOOK_TITLE,
  APPROVED_SOURCE_ID,
  APPROVED_YEAR,
  EARLY_RECEIPT_ID,
  EXT_BODY,
  EXT_BOOK_TITLE,
  EXT_SEGMENT_ID,
  EXT_SOURCE_ID,
  EXT_YEAR,
  FORBIDDEN_IN_PUBLIC,
  ISSUANCE_ID,
  OLD_DRAFT_TITLE,
  OLD_REVIEW_NOTE,
  OLD_SOURCE_ID,
  ORIG_SEGMENT_ID,
  QUESTION_CODE,
  RECEIPT_NO,
  START_CREDENTIAL_ID,
  buildScenario,
} from './fixtures'
import {
  approveSource,
  collectWithCredential,
  decideSegment,
  forbiddenLeaksInDelivery,
  issueDelivery,
  recognizeReceiptSource,
  registerSegment,
  registerSource,
  reviewReceipt,
  segmentSignable,
  startCountForApplication,
  withdrawSource,
} from './model'
import {
  buildAttributionList,
  buildDeliveryHTML,
  buildPreviewSections,
} from './delivery'
import { sanitizeProofHtml } from './sanitize'
import { questionTimeliness, timelinessOf } from './timeliness'

describe('题源署名校对 · 合成核对', () => {
  describe('核对①：仅有获准原书时签发一次', () => {
    it('从校样与署名单读出获准书名与 2025 年，且重复签发不另开一份', () => {
      const state0 = buildScenario('only-original')

      // 场景基线：只有一条已批准来源和一段准印原题
      expect(state0.sources).toHaveLength(1)
      expect(state0.sources[0].bookTitle).toBe(APPROVED_BOOK_TITLE)
      expect(state0.sources[0].sourceYear).toBe(APPROVED_YEAR)
      expect(state0.issuances).toHaveLength(0)
      expect(startCountForApplication(state0, APP_ID)).toBe(0)

      // 时效性口径：2025 相对 2026 为 PASS
      expect(timelinessOf(state0.sources[0], 2026).status).toBe('PASS')
      expect(questionTimeliness(state0.sources, QUESTION_CODE, 2026).aggregate).toBe('PASS')

      const issued = issueDelivery(state0, { applicationId: APP_ID, at: '2026-12-05T10:00:00+08:00' })
      const record = issued.result.issuance
      expect(record.id).toBe(ISSUANCE_ID)
      expect(record.receiptNo).toBe(RECEIPT_NO)
      expect(issued.result.addedItems).toHaveLength(1)
      expect(record.items).toHaveLength(1)

      const original = record.items[0]
      expect(original.segment).toBe('原题')
      expect(original.segmentId).toBe(ORIG_SEGMENT_ID)
      // 从署名记录读出获准书名及年份
      expect(original.attribution.bookTitle).toBe(APPROVED_BOOK_TITLE)
      expect(original.attribution.sourceYear).toBe('2025')

      // 从署名单读出同样的获准书名及 2025
      const list = buildAttributionList(record)
      expect(list).toEqual([
        expect.objectContaining({ segment: '原题', bookTitle: APPROVED_BOOK_TITLE, sourceYear: '2025' }),
      ])

      // 考生预览与下载 HTML 的引用段可读
      const sections = buildPreviewSections(record)
      expect(sections[0].citation).toContain(APPROVED_BOOK_TITLE)
      expect(sections[0].citation).toContain('2025')
      const html = buildDeliveryHTML(record)
      expect(html).toContain(RECEIPT_NO)
      expect(html).toContain(APPROVED_BOOK_TITLE)
      expect(html).toContain('（2025年）')
      expect(html).toContain('data-testid="citation"')

      // 同一入口/另一入口再次签发：幂等沿用同一份记录，同一原题不得再开一份
      const again = issueDelivery(issued.state, { applicationId: APP_ID })
      expect(again.result.reused).toBe(true)
      expect(again.state.issuances).toHaveLength(1)
      expect(again.result.issuance.items).toHaveLength(1)
      expect(startCountForApplication(again.state, APP_ID)).toBe(0)
    })
  })

  describe('核对②：原题已开印、撤回新印次许可后持首次开工凭据领件', () => {
    it('补领同次签发原题校样及署名，新开工次数为 0（撤回不影响已签发快照）', () => {
      let state = buildScenario('started')
      expect(startCountForApplication(state, APP_ID)).toBe(1)
      const before = state.issuances[0]
      expect(before.items[0].attribution).toEqual({ bookTitle: APPROVED_BOOK_TITLE, sourceYear: '2025' })

      // 学校回来下载前，出版社撤回来源对新印次的许可
      state = withdrawSource(state, APPROVED_SOURCE_ID, '新印次', '2026-12-10T09:00:00+08:00').state
      expect(state.sources.find((s) => s.id === APPROVED_SOURCE_ID)?.status).toBe('已撤回')
      // 已签发记录里的署名快照保持当时获准内容
      expect(state.issuances[0].items[0].attribution).toEqual({
        bookTitle: APPROVED_BOOK_TITLE,
        sourceYear: '2025',
      })

      // 持首次开工凭据从原申请实际领件（取件入口）
      const collected = collectWithCredential(state, {
        credentialId: START_CREDENTIAL_ID,
        mode: 'reissue',
        at: '2026-12-10T15:00:00+08:00',
      })
      state = collected.state
      expect(collected.outcome.kind).toBe('同次补领')
      expect(collected.outcome.newStartCount).toBe(1)
      expect(collected.outcome.issuance?.id).toBe(ISSUANCE_ID)
      expect(collected.outcome.issuance?.receiptNo).toBe(RECEIPT_NO)
      expect(collected.outcome.issuance?.items[0].attribution.bookTitle).toBe(APPROVED_BOOK_TITLE)
      expect(collected.outcome.issuance?.items[0].attribution.sourceYear).toBe('2025')

      // 台账仍只有首次开工那一条 seq=1，没有新开工
      expect(state.starts).toHaveLength(1)
      expect(state.starts[0].seq).toBe(1)
      expect(startCountForApplication(state, APP_ID)).toBe(1)
      expect(state.pickups).toHaveLength(1)
      expect(state.pickups[0].kind).toBe('同次补领')

      // 领到的交付 HTML 可查到签发凭据与已批准对应来源
      const html = buildDeliveryHTML(collected.outcome.issuance!)
      expect(html).toContain(RECEIPT_NO)
      expect(html).toContain(APPROVED_BOOK_TITLE)
      expect(html).toContain('2025')

      // 签发视图侧再次办理签发也只是核对同一份记录
      const reissueIssue = issueDelivery(state, { applicationId: APP_ID })
      expect(reissueIssue.result.reused).toBe(true)
      expect(reissueIssue.state.issuances).toHaveLength(1)
    })

    it('另一种合法结果：凭据留存为「旧印次已开工、校样待复核」回执，现场无补发件且新开工为 0', () => {
      let state = buildScenario('started')
      state = withdrawSource(state, APPROVED_SOURCE_ID, '新印次').state
      const beforeCount = startCountForApplication(state, APP_ID)
      expect(beforeCount).toBe(1)

      const collected = collectWithCredential(state, {
        credentialId: START_CREDENTIAL_ID,
        mode: 'review-receipt',
        at: '2026-12-10T15:20:00+08:00',
      })
      state = collected.state

      expect(collected.outcome.kind).toBe('复核回执')
      expect(collected.outcome.receipt?.headline).toBe('旧印次已开工、校样待复核')
      expect(collected.outcome.newStartCount).toBe(1)
      // 印制照旧登记：开工台账不变
      expect(state.starts).toHaveLength(1)
      expect(state.starts[0].seq).toBe(1)
      expect(startCountForApplication(state, APP_ID)).toBe(1)
      // 回执与取件流水各一条
      expect(state.reviewReceipts).toHaveLength(1)
      expect(state.pickups[0].kind).toBe('复核回执')
    })
  })

  describe('核对③：早期回执补认复核后，批准扩展段并查看交付', () => {
    it('歧义来源只能补认已批准的 2025 书名年份；扩展段使用自身获批正文与引用；原题工序只登记一次', () => {
      let state = buildScenario('early')

      const receipt0 = state.receipts.find((r) => r.id === EARLY_RECEIPT_ID)!
      expect(receipt0.reviewStatus).toBe('待补认')
      expect(receipt0.sourceEdition).toBe('')
      expect(receipt0.questionNumbers).toEqual([QUESTION_CODE])

      // 2015 旧稿时效 FAIL 且未获准：不能作为补认结果
      expect(timelinessOf(state.sources.find((s) => s.id === OLD_SOURCE_ID)!, 2026).status).toBe('FAIL')
      expect(state.sources.find((s) => s.id === OLD_SOURCE_ID)!.status).toBe('待批')
      expect(() => recognizeReceiptSource(state, EARLY_RECEIPT_ID, OLD_SOURCE_ID)).toThrow(/已批准/)

      // 补认获批书名和年份（2025 观察册）
      let recognized = recognizeReceiptSource(state, EARLY_RECEIPT_ID, APPROVED_SOURCE_ID, '2026-12-11T09:00:00+08:00')
      state = recognized.state
      expect(recognized.receipt.reviewStatus).toBe('已补认待复核')
      expect(recognized.receipt.recognizedBookTitle).toBe(APPROVED_BOOK_TITLE)
      expect(recognized.receipt.recognizedSourceYear).toBe(APPROVED_YEAR)
      expect(recognized.receipt.applicationId).toBe(APP_ID)

      // 复核通过，继续原回执上的补印（不另开申请）
      const reviewed = reviewReceipt(state, EARLY_RECEIPT_ID, '2026-12-11T09:10:00+08:00')
      state = reviewed.state
      expect(reviewed.receipt.reviewStatus).toBe('已复核')
      expect(state.applications).toHaveLength(1)

      // 扩展段初始不可签发：校样待校 + 自身新来源待批
      const extSegment0 = state.segments.find((s) => s.id === EXT_SEGMENT_ID)!
      expect(segmentSignable(state, extSegment0)).toBe(false)

      // 批准同次申请的扩展段自身来源，并准印扩展校样
      state = approveSource(state, EXT_SOURCE_ID, '2026-12-11T09:30:00+08:00').state
      state = decideSegment(state, EXT_SEGMENT_ID, '准印', '2026-12-11T09:35:00+08:00').state
      const extSegment = state.segments.find((s) => s.id === EXT_SEGMENT_ID)!
      expect(segmentSignable(state, extSegment)).toBe(true)

      // 追加签发到同一份署名记录
      const appended = issueDelivery(state, { applicationId: APP_ID, at: '2026-12-11T09:40:00+08:00' })
      state = appended.state
      expect(appended.result.addedItems).toHaveLength(1)
      expect(appended.result.addedItems[0].segment).toBe('扩展段')

      const record = state.issuances.find((r) => r.id === ISSUANCE_ID)!
      expect(record.items).toHaveLength(2)
      expect(record.revision).toBe(2)
      const [origItem, extItem] = record.items
      expect(origItem.segment).toBe('原题')
      expect(extItem.segment).toBe('扩展段')

      // 扩展段使用自身获准的正文和引用（2026 扩展手册，而非 2015 旧稿/2025 原书）
      expect(extItem.attribution).toEqual({ bookTitle: EXT_BOOK_TITLE, sourceYear: EXT_YEAR })
      expect(extItem.body).toContain('叶脉物候独立记录表')
      const extSection = buildPreviewSections(record).find((s) => s.segment === '扩展段')!
      expect(extSection.bodyHtml).toContain('叶脉物候独立记录表')
      expect(extSection.citation).toContain(EXT_BOOK_TITLE)
      expect(extSection.citation).toContain('2026')

      // 原题条目保持首次批次快照：书名 2025、签发时间仍是首次
      expect(origItem.attribution).toEqual({ bookTitle: APPROVED_BOOK_TITLE, sourceYear: '2025' })
      expect(origItem.revision).toBe(1)
      expect(origItem.issuedAt).toBe('2026-12-05T10:00:00+08:00')

      // 原题的历史工序仍只登记一次：开工台账 1 条、签发记录 1 条、首次签发事件 1 条
      expect(state.starts).toHaveLength(1)
      expect(startCountForApplication(state, APP_ID)).toBe(1)
      expect(state.issuances).toHaveLength(1)
      expect(state.events.filter((e) => e.action === '生成署名交付件')).toHaveLength(1)
      expect(state.events.filter((e) => e.action === '登记首次开工')).toHaveLength(1)
      expect(state.receipts).toHaveLength(1)

      // 再点一次签发仍然幂等
      const repeat = issueDelivery(state, { applicationId: APP_ID })
      expect(repeat.result.reused).toBe(true)
      expect(repeat.state.issuances[0].items).toHaveLength(2)
    })
  })

  describe('核对④：考生预览 DOM 与下载 HTML 不泄露内部旧稿名称与评审注记', () => {
    it('完整走一遍早期场景并签发扩展段后，公开投影只含获准书名和年份', () => {
      let state = buildScenario('early')
      state = recognizeReceiptSource(state, EARLY_RECEIPT_ID, APPROVED_SOURCE_ID).state
      state = reviewReceipt(state, EARLY_RECEIPT_ID).state
      state = approveSource(state, EXT_SOURCE_ID).state
      state = decideSegment(state, EXT_SEGMENT_ID, '准印').state
      state = issueDelivery(state, { applicationId: APP_ID }).state

      const record = state.issuances[0]
      const sections = buildPreviewSections(record)
      const previewBlob = sections.map((s) => `${s.bodyHtml}${s.citation}`).join('\n')
      const html = buildDeliveryHTML(record)

      // 获准署名可读
      expect(previewBlob).toContain(APPROVED_BOOK_TITLE)
      expect(previewBlob).toContain('2025')
      expect(previewBlob).toContain(EXT_BOOK_TITLE)
      expect(previewBlob).toContain('2026')
      expect(html).toContain(APPROVED_BOOK_TITLE)
      expect(html).toContain(EXT_BOOK_TITLE)

      // 待审旧稿名称与评审注记均不进入预览或下载 HTML
      for (const forbidden of FORBIDDEN_IN_PUBLIC) {
        expect(previewBlob).not.toContain(forbidden)
        expect(html).not.toContain(forbidden)
      }
      expect(forbiddenLeaksInDelivery(record, FORBIDDEN_IN_PUBLIC)).toEqual([])
      expect(forbiddenLeaksInDelivery(record, [OLD_DRAFT_TITLE, OLD_REVIEW_NOTE])).toEqual([])

      // 内部数据仍保留在签发台状态里（只是不进公开件）
      expect(state.sources.find((s) => s.id === OLD_SOURCE_ID)?.bookTitle).toBe(OLD_DRAFT_TITLE)
      expect(state.sources.find((s) => s.id === OLD_SOURCE_ID)?.reviewNote).toBe(OLD_REVIEW_NOTE)
    })

    it('白名单清洗剥离脚本与事件属性，保留排版标签与文本', () => {
      const cleaned = sanitizeProofHtml(
        '<p>正常段落</p><script>alert(1)</script><p onclick="x()">带事件</p><ul><li>项一</li></ul><br><img src="x" onerror="alert(2)">',
      )
      expect(cleaned).toContain('<p>正常段落</p>')
      expect(cleaned).toContain('<ul><li>项一</li></ul>')
      expect(cleaned).toContain('<br>')
      expect(cleaned).not.toContain('<script')
      expect(cleaned).not.toContain('onerror')
      expect(cleaned).not.toContain('onclick')
      expect(cleaned).not.toContain('<img')
      expect(cleaned).toContain('alert(1)') // 脚本文本作为文本保留但不可执行
    })

    it('仅有时效 PASS 但来源待批时，签发必须被拒绝并点名未获准来源', () => {
      const state = buildScenario('only-original')
      // 追加一条 2015 旧稿来源 + 挂到一个新的扩展段（待批）
      let next = registerSource(state, {
        id: OLD_SOURCE_ID,
        questionCode: QUESTION_CODE,
        segment: '扩展段',
        bookTitle: OLD_DRAFT_TITLE,
        sourceYear: '2015',
        status: '待批',
        reviewNote: OLD_REVIEW_NOTE,
      }).state
      next = registerSegment(next, {
        id: EXT_SEGMENT_ID,
        applicationId: APP_ID,
        segment: '扩展段',
        number: `${QUESTION_CODE}-扩展`,
        body: EXT_BODY,
        sourceId: OLD_SOURCE_ID,
        status: '准印',
      }).state
      // 原题仍可单独签发；扩展段因来源未批准被排除
      const issued = issueDelivery(next, { applicationId: APP_ID })
      expect(issued.result.issuance.items).toHaveLength(1)
      expect(issued.result.issuance.items[0].segment).toBe('原题')
      // 若尝试只签扩展段，则直接报错且说明原因
      expect(() => issueDelivery(next, { applicationId: APP_ID, segmentIds: [EXT_SEGMENT_ID] })).toThrow(/未获准|待批|不能替代逐条来源批准/)
    })
  })
})
