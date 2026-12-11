<template>
  <section class="page attribution-board" data-testid="attribution-board">
    <header class="page-head">
      <div>
        <h2>题源署名校对</h2>
        <p class="page-desc">
          向签发员展示本次交付可签发的来源署名：逐条核对来源许可与对应校样段；
          来源时效性 PASS 仅表示年份较新，不能替代「已批准」许可。签发视图与学校取件入口核对同一份署名记录。
        </p>
      </div>
      <div class="page-actions">
        <RouterLink class="btn primary" to="/school-pickup" data-testid="goto-pickup">学校取件入口 →</RouterLink>
      </div>
    </header>

    <div class="scenario-bar" data-testid="scenario-bar">
      <span class="scenario-title">合成核对场景</span>
      <button type="button" class="btn" data-testid="fixture-only-original" @click="loadCheckpoint('only-original')">
        ① 仅有获准原书
      </button>
      <button type="button" class="btn" data-testid="fixture-started" @click="loadCheckpoint('started')">
        ② 原题已开印·撤回许可
      </button>
      <button type="button" class="btn" data-testid="fixture-early" @click="loadCheckpoint('early')">
        ③④ 早期回执·扩展段·隐私
      </button>
      <button type="button" class="btn ghost" data-testid="fixture-blank" @click="loadCheckpoint('blank')">清空记录</button>
      <span class="refresh-hint">载入场景会覆盖本机署名记录，便于按任务步骤核对</span>
    </div>

    <p v-if="message" class="notice-box" role="status" data-testid="board-message">{{ message }}</p>
    <p v-if="error" class="error-text notice-box" role="alert" data-testid="board-error">{{ error }}</p>

    <div class="stat-row" data-testid="board-stats">
      <article class="stat-card"><span class="stat-label">补印申请</span><strong class="stat-value">{{ state.applications.length }}</strong></article>
      <article class="stat-card"><span class="stat-label">来源许可（已批准）</span><strong class="stat-value">{{ approvedSourceCount }}</strong></article>
      <article class="stat-card"><span class="stat-label">待批 / 已撤回</span><strong class="stat-value">{{ pendingSourceCount }} / {{ withdrawnSourceCount }}</strong></article>
      <article class="stat-card"><span class="stat-label">署名签发记录</span><strong class="stat-value">{{ state.issuances.length }}</strong></article>
      <article class="stat-card"><span class="stat-label">开工台账登记</span><strong class="stat-value">{{ state.starts.length }}</strong></article>
    </div>

    <!-- ============ A. 题源许可 ============ -->
    <section class="board-panel" data-testid="source-panel">
      <header class="panel-title"><h3>一、题源许可登记与署名校对</h3><span class="hint">每条来源独立许可；内部名称与评审注记仅签发台可见</span></header>

      <form class="filter-bar source-form" @submit.prevent="addSource">
        <label class="filter-item"><span>题号</span>
          <input v-model.trim="sourceDraft.questionCode" data-testid="source-question-code" placeholder="GA-Q01" required />
        </label>
        <label class="filter-item"><span>对应段</span>
          <select v-model="sourceDraft.segment" data-testid="source-segment">
            <option value="原题">原题</option>
            <option value="扩展段">扩展段</option>
          </select>
        </label>
        <label class="filter-item grow"><span>书名（获准署名）</span>
          <input v-model.trim="sourceDraft.bookTitle" data-testid="source-book-title" placeholder="如：2025年校园植物观察册" required />
        </label>
        <label class="filter-item"><span>来源年</span>
          <input v-model.trim="sourceDraft.sourceYear" data-testid="source-year" maxlength="4" placeholder="2025" required />
        </label>
        <label class="filter-item"><span>许可状态</span>
          <select v-model="sourceDraft.status" data-testid="source-status">
            <option value="待批">待批（未获准）</option>
            <option value="已批准">已批准</option>
          </select>
        </label>
        <label class="filter-item"><span>版次（内部核对）</span>
          <input v-model.trim="sourceDraft.edition" data-testid="source-edition" placeholder="如：2025年第1版" />
        </label>
        <label class="filter-item grow"><span>内部名称（不公开）</span>
          <input v-model.trim="sourceDraft.internalName" data-testid="source-internal-name" placeholder="如：2015年教研组校内旧稿" />
        </label>
        <label class="filter-item grow"><span>评审注记（不公开）</span>
          <input v-model.trim="sourceDraft.reviewNote" data-testid="source-review-note" placeholder="评审意见与许可限制" />
        </label>
        <button class="btn primary" type="submit" data-testid="submit-source">录入题源</button>
      </form>

      <div class="timeliness-banner" data-testid="timeliness-summary">
        <span class="timeliness-badge" :class="questionTimelinessAggregate === 'PASS' ? 'pass' : questionTimelinessAggregate === 'FAIL' ? 'fail' : 'unknown'" data-testid="timeliness-badge">
          题目级来源时效性：{{ questionTimelinessAggregate }}
        </span>
        <span>
          按近 5 年口径汇总 {{ questionCodeForTimeliness }} 的来源年份；
          <strong>时效 PASS 不等于来源获准</strong>，签发只认下方「已批准」的逐条署名。
        </span>
      </div>

      <div class="table-scroll">
        <table class="data-table" data-testid="source-table">
          <thead>
            <tr>
              <th>题号 / 段</th><th>书名</th><th>来源年</th><th>时效性</th><th>许可状态</th>
              <th>版次·出版方（内部）</th><th>内部名称 / 评审注记</th><th>办理</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="source in state.sources" :key="source.id" :data-testid="`source-row-${source.id}`" :data-status="source.status">
              <td>{{ source.questionCode }}<br /><span class="hint">{{ source.segment }}</span></td>
              <td><strong>{{ source.bookTitle }}</strong></td>
              <td>{{ source.sourceYear }}</td>
              <td>
                <span class="time-badge" :class="timelinessOf(source).status === 'PASS' ? 'pass' : timelinessOf(source).status === 'FAIL' ? 'fail' : 'unknown'"
                  :data-testid="`source-timeliness-${source.id}`">
                  {{ timelinessOf(source).status }}<span class="hint">（{{ timelinessOf(source).ageGap }}年）</span>
                </span>
              </td>
              <td>
                <span class="status-pill" :class="`status-${source.status}`" data-testid="source-approval-status">{{ source.status }}</span>
                <div v-if="source.withdrawScope" class="hint">撤回范围：{{ source.withdrawScope }}</div>
              </td>
              <td>{{ source.edition || '—' }}<br /><span class="hint">{{ source.publisher || '' }}</span></td>
              <td class="internal-cell">
                <div v-if="source.internalName">内部名：{{ source.internalName }}</div>
                <div v-if="source.reviewNote">注记：{{ source.reviewNote }}</div>
                <span v-if="!source.internalName && !source.reviewNote">—</span>
              </td>
              <td class="row-actions">
                <button v-if="source.status === '待批'" type="button" class="link" :data-testid="`approve-source-${source.id}`" @click="approveSourceRow(source.id)">
                  批准来源许可
                </button>
                <button v-if="source.status === '已批准'" type="button" class="link danger" :data-testid="`withdraw-source-${source.id}`" @click="withdrawSourceRow(source.id)">
                  撤回新印次许可
                </button>
                <span v-if="source.status === '已撤回'" class="hint">已撤回{{ source.withdrawScope ? `（${source.withdrawScope}）` : '' }}</span>
              </td>
            </tr>
            <tr v-if="!state.sources.length"><td colspan="8" class="empty-state">暂无来源许可，请先录入 GA-Q01 的获准书与旧稿</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- ============ B. 申请与校样段 ============ -->
    <section class="board-panel" data-testid="application-panel">
      <header class="panel-title"><h3>二、学校补印申请与校样段（原题 / 独立排版扩展段）</h3></header>

      <form class="filter-bar" @submit.prevent="addApplication">
        <label class="filter-item"><span>学校</span><input v-model.trim="appDraft.school" data-testid="app-school" placeholder="如：澄明中学" required /></label>
        <label class="filter-item"><span>题号</span><input v-model.trim="appDraft.questionCode" data-testid="app-question-code" value="GA-Q01" required /></label>
        <label class="filter-item grow"><span>补印事由</span><input v-model.trim="appDraft.title" data-testid="app-title" placeholder="同一笔补印：原题＋扩展段" /></label>
        <button class="btn" type="submit" data-testid="submit-application">登记补印申请</button>
      </form>

      <div v-for="app in state.applications" :key="app.id" class="app-card" :data-testid="`app-card-${app.id}`">
        <header class="app-card-head">
          <div>
            <strong>{{ app.school }}</strong>
            <span class="hint">　{{ app.id }} · {{ app.questionCode }} · {{ app.title }}</span>
          </div>
          <div class="row-actions">
            <span class="status-pill" :class="`app-status-${app.status}`">{{ app.status }}</span>
            <button type="button" class="btn" :data-testid="`select-app-${app.id}`" @click="selectedAppId = app.id">选为办理申请</button>
          </div>
        </header>

        <div class="table-scroll">
          <table class="data-table" :data-testid="`segment-table-${app.id}`">
            <thead><tr><th>段</th><th>题号</th><th>校样预览</th><th>自身来源</th><th>状态</th><th>办理</th></tr></thead>
            <tbody>
              <tr v-for="segment in segmentsOf(app.id)" :key="segment.id" :data-testid="`segment-row-${segment.id}`">
                <td>{{ segment.segment }}<br /><span class="hint">{{ segment.layoutNote || '' }}</span></td>
                <td>{{ segment.number }}</td>
                <td>
                  <div class="inline-preview" aria-label="校样预览" v-html="sanitizeProofHtml(segment.body)" />
                </td>
                <td>
                  <template v-if="sourceOf(segment.sourceId)">
                    《{{ sourceOf(segment.sourceId)!.bookTitle }}》（{{ sourceOf(segment.sourceId)!.sourceYear }}）
                    <div class="hint">许可：{{ sourceOf(segment.sourceId)!.status }}</div>
                  </template>
                  <span v-else class="error-text">未挂来源</span>
                </td>
                <td>{{ segment.status }}</td>
                <td class="row-actions">
                  <button v-if="segment.status !== '准印'" type="button" class="link" :data-testid="`approve-segment-${segment.id}`" @click="decideSegmentRow(segment.id, '准印')">准印</button>
                  <button v-if="segment.status !== '退回'" type="button" class="link danger" :data-testid="`reject-segment-${segment.id}`" @click="decideSegmentRow(segment.id, '退回')">退回</button>
                </td>
              </tr>
              <tr v-if="!segmentsOf(app.id).length"><td colspan="6" class="empty-state">该申请尚未登记校样段</td></tr>
            </tbody>
          </table>
        </div>

        <form class="filter-bar segment-form" @submit.prevent="addSegment(app.id)">
          <label class="filter-item"><span>段</span>
            <select v-model="segmentDraft.segment" data-testid="segment-kind">
              <option value="原题">原题</option>
              <option value="扩展段">扩展段（独立排版）</option>
            </select>
          </label>
          <label class="filter-item"><span>题号展示</span><input v-model.trim="segmentDraft.number" data-testid="segment-number" :placeholder="`${app.questionCode}-${segmentDraft.segment}`" /></label>
          <label class="filter-item grow"><span>校样正文（允许 p/em/strong/列表）</span>
            <textarea v-model="segmentDraft.body" rows="2" data-testid="segment-body" required placeholder="<p>校样正文……</p>" />
          </label>
          <label class="filter-item grow"><span>本段自身来源</span>
            <select v-model="segmentDraft.sourceId" data-testid="segment-source">
              <option value="">选择与该段对应的来源许可</option>
              <option v-for="source in segmentSourceOptions(app)" :key="source.id" :value="source.id">
                {{ source.bookTitle }}（{{ source.sourceYear }}）· {{ source.status }}
              </option>
            </select>
          </label>
          <label class="filter-item"><span>排版说明</span><input v-model.trim="segmentDraft.layoutNote" data-testid="segment-layout" placeholder="如：独立排版" /></label>
          <button class="btn primary" type="submit" data-testid="submit-segment">登记校样段</button>
        </form>
      </div>
    </section>

    <!-- ============ C. 早期回执 ============ -->
    <section class="board-panel" data-testid="receipt-panel">
      <header class="panel-title"><h3>三、早期校样回执（只记题号，没有来源版次）</h3></header>
      <form class="filter-bar" @submit.prevent="addReceipt">
        <label class="filter-item"><span>回执题号（多个用逗号）</span>
          <input v-model.trim="receiptDraft.questionNumbers" data-testid="receipt-question-numbers" value="GA-Q01" required />
        </label>
        <label class="filter-item grow"><span>回执说明</span>
          <input v-model.trim="receiptDraft.receiptText" data-testid="receipt-text" placeholder="早期校样回执：仅登记题号（无来源版次）" />
        </label>
        <button class="btn" type="submit" data-testid="submit-receipt">登记早期回执</button>
      </form>

      <div v-for="receipt in state.receipts" :key="receipt.id" class="receipt-card" :data-testid="`receipt-card-${receipt.id}`" :data-status="receipt.reviewStatus">
        <div class="receipt-head">
          <strong>回执 {{ receipt.id }}</strong>
          <span class="status-pill" :class="`receipt-${receipt.reviewStatus}`">{{ receipt.reviewStatus }}</span>
          <span class="hint">题号：{{ receipt.questionNumbers.join('、') }}｜来源版次：{{ receipt.sourceEdition || '（缺失）' }}</span>
        </div>
        <p class="hint">{{ receipt.receiptText }}　登记于 {{ receipt.createdAt }}</p>

        <div v-if="receipt.reviewStatus === '待补认'" class="receipt-actions">
          <label class="filter-item"><span>补认获批书名与年份（来源有歧义时只能选已批准来源）</span>
            <select
              class="full-input"
              :value="recognitionChoice[receipt.id] ?? defaultRecognitionSource(receipt)"
              :data-testid="`recognize-select-${receipt.id}`"
              @change="onRecognitionChange(receipt.id, $event)"
            >
              <option value="">选择已批准的书名 / 年份</option>
              <option v-for="source in recognitionOptions(receipt)" :key="source.id" :value="source.id">
                《{{ source.bookTitle }}》（{{ source.sourceYear }}）· {{ source.status }}
              </option>
            </select>
          </label>
          <button type="button" class="btn primary" :data-testid="`recognize-receipt-${receipt.id}`" @click="recognize(receipt.id)">
            补认获批书名和年份
          </button>
        </div>
        <div v-else-if="receipt.reviewStatus === '已补认待复核'" class="receipt-actions">
          <p data-testid="receipt-recognized">
            补认结果：《{{ receipt.recognizedBookTitle }}》（{{ receipt.recognizedSourceYear }}年）
            <span class="hint">（来源 {{ receipt.recognizedSourceId }}，已批准）</span>
          </p>
          <button type="button" class="btn primary" :data-testid="`review-receipt-${receipt.id}`" @click="review(receipt.id)">
            复核通过，继续原回执上的补印
          </button>
        </div>
        <div v-else class="receipt-actions">
          <p class="pass-text" data-testid="receipt-reviewed">
            已复核：按《{{ receipt.recognizedBookTitle }}》（{{ receipt.recognizedSourceYear }}年）继续原申请
            {{ receipt.applicationId ?? '' }} 的补印，未另开申请。复核时间 {{ receipt.reviewedAt }}
          </p>
        </div>
      </div>
      <p v-if="!state.receipts.length" class="empty-state">暂无早期回执</p>
    </section>

    <!-- ============ D. 开工凭据台账 ============ -->
    <section class="board-panel" data-testid="start-panel">
      <header class="panel-title"><h3>四、首次开工凭据与印制台账</h3><span class="hint">同一申请首次开工只登记一次；补领 / 回执办理的新开工次数恒为 0</span></header>
      <form class="filter-bar" @submit.prevent="addStart">
        <label class="filter-item"><span>原申请</span>
          <select v-model="startDraft.applicationId" data-testid="start-app-select">
            <option v-for="app in state.applications" :key="app.id" :value="app.id">{{ app.id }}｜{{ app.questionCode }}</option>
          </select>
        </label>
        <label class="filter-item"><span>凭据编号</span><input v-model.trim="startDraft.credentialCode" data-testid="start-credential-code" placeholder="KG-GAQ01-首次开工" /></label>
        <label class="filter-item"><span>首次开工时间</span><input v-model="startDraft.firstStartAt" type="datetime-local" data-testid="start-first-at" /></label>
        <label class="filter-item"><span>确认状态</span>
          <select v-model="startDraft.confirmStatus" data-testid="start-confirm-status">
            <option value="确认迟到">确认迟到（学校未收到确认）</option>
            <option value="待确认">待确认</option>
            <option value="已确认">已确认</option>
          </select>
        </label>
        <button class="btn primary" type="submit" data-testid="register-start">登记首次开工凭据</button>
      </form>

      <div class="table-scroll">
        <table class="data-table" data-testid="start-table">
          <thead><tr><th>申请</th><th>开工凭据</th><th>首次开工时间</th><th>确认</th><th>台账序号</th><th>新开工次数</th></tr></thead>
          <tbody>
            <tr v-for="start in state.starts" :key="start.id" data-testid="start-row">
              <td>{{ start.applicationId }}</td>
              <td>{{ credentialOf(start.credentialId)?.credentialCode ?? start.credentialId }}</td>
              <td>{{ start.startedAt }}</td>
              <td>{{ credentialOf(start.credentialId)?.confirmStatus ?? '—' }}</td>
              <td>seq={{ start.seq }}</td>
              <td><strong data-testid="start-count">{{ startCountForApplication(state, start.applicationId) }}</strong></td>
            </tr>
            <tr v-if="!state.starts.length"><td colspan="6" class="empty-state">尚无开工登记</td></tr>
          </tbody>
        </table>
      </div>

      <div class="board-pickup" data-testid="board-pickup-panel">
        <h4>学校持凭据回原申请领件（与取件入口同一套规则）</h4>
        <div class="row-actions">
          <select v-model="boardCredentialId" class="full-input inline-select" data-testid="board-credential-select">
            <option value="">选择首次开工凭据</option>
            <option v-for="credential in boardCredentials" :key="credential.id" :value="credential.id">
              {{ credential.credentialCode }}｜{{ credential.applicationId }}
            </option>
          </select>
          <button type="button" class="btn primary" data-testid="board-pickup-reissue" :disabled="!boardCredentialId" @click="boardCollect('reissue')">
            补领同次签发校样及署名
          </button>
          <button type="button" class="btn" data-testid="board-pickup-review" :disabled="!boardCredentialId" @click="boardCollect('review-receipt')">
            出具待复核回执
          </button>
          <RouterLink class="link" to="/school-pickup">前往完整取件入口 →</RouterLink>
        </div>
        <div v-if="boardOutcome" class="outcome-box" :data-kind="boardOutcome.kind" data-testid="board-pickup-outcome">
          <p>{{ boardOutcome.message }}</p>
          <p>办理后新开工次数：<strong data-testid="board-pickup-count">{{ boardOutcome.newStartCount }}</strong></p>
          <div v-if="boardOutcome.receipt" class="review-receipt-card" data-testid="board-review-receipt-card">
            <h5 data-testid="board-review-headline">{{ boardOutcome.receipt.headline }}</h5>
            <p>回执编号 {{ boardOutcome.receipt.id }}；印制照旧登记，现场不提供补发件。</p>
          </div>
        </div>
      </div>
    </section>

    <!-- ============ E. 签发看板 ============ -->
    <section class="board-panel issuance-panel" data-testid="issuance-panel">
      <header class="panel-title">
        <h3>五、签发看板 · 署名交付件</h3>
        <label class="filter-item inline-select"><span>办理申请</span>
          <select v-model="selectedAppId" data-testid="issue-app-select">
            <option v-for="app in state.applications" :key="app.id" :value="app.id">{{ app.id }}｜{{ app.questionCode }}｜{{ app.school }}</option>
          </select>
        </label>
      </header>

      <div v-if="selectedApp" class="eligibility" data-testid="eligibility-list">
        <p class="hint">可签发条件：考生用途 + 校样已准印 + 本段自身来源「已批准」（时效 PASS 不参与授权）。</p>
        <ul>
          <li v-for="segment in segmentsOf(selectedApp.id)" :key="segment.id" :data-testid="`eligibility-${segment.id}`"
              :class="segmentSignable(state, segment) ? 'elig-ok' : 'elig-no'">
            {{ segment.segment }}（{{ segment.number }}）：
            {{ segmentSignable(state, segment) ? '满足签发条件' : eligibilityReason(segment) }}
          </li>
        </ul>
        <button class="btn primary" type="button" data-testid="issue-delivery" @click="issue">
          {{ selectedIssuance ? '生成 / 追加署名交付件（同一份记录）' : '生成署名交付件并登记签发凭据' }}
        </button>
        <span class="hint" data-testid="issue-available-count">{{ signableSegmentsOf(selectedApp.id).length }} 段当前可签发</span>
      </div>

      <DeliveryCard
        v-if="selectedIssuance"
        :key="selectedIssuance.id + selectedIssuance.revision"
        :record="selectedIssuance"
        test-id="board-delivery-card"
        download-test-id="board-download-delivery"
        :forbidden="forbiddenTexts"
        show-privacy
      />
      <div v-else class="empty-state" data-testid="no-issuance">
        该申请尚未签发；满足条件后点击「生成署名交付件」，签发凭据与署名单将在此展示并可下载。
      </div>
    </section>

    <!-- ============ F. 流水 ============ -->
    <section class="board-panel" data-testid="event-panel">
      <header class="panel-title"><h3>六、工序与核对流水（原题历史工序只登记一次）</h3></header>
      <div class="table-scroll">
        <table class="data-table" data-testid="event-table">
          <thead><tr><th>时间</th><th>动作</th><th>明细</th><th>申请</th></tr></thead>
          <tbody>
            <tr v-for="event in state.events.slice(0, 40)" :key="event.id" data-testid="event-row">
              <td class="nowrap">{{ event.at }}</td><td>{{ event.action }}</td><td>{{ event.detail }}</td><td>{{ event.applicationId || '—' }}</td>
            </tr>
            <tr v-if="!state.events.length"><td colspan="4" class="empty-state">暂无流水</td></tr>
          </tbody>
        </table>
      </div>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import DeliveryCard from '@/components/DeliveryCard.vue'
import { sanitizeProofHtml } from '@/proof/attribution/sanitize'
import { questionTimeliness, timelinessOf } from '@/proof/attribution/timeliness'
import {
  approveSource,
  collectWithCredential,
  decideSegment,
  issueDelivery,
  recognizeReceiptSource,
  registerApplication,
  registerEarlyReceipt,
  registerFirstStart,
  registerSegment,
  registerSource,
  reviewReceipt,
  segmentSignable,
  startCountForApplication,
  withdrawSource,
} from '@/proof/attribution/model'
import { loadAttributionState, loadScenarioCheckpoint, persistAttributionState } from '@/proof/attribution/persistence'
import { FORBIDDEN_IN_PUBLIC, QUESTION_CODE } from '@/proof/attribution/fixtures'
import type {
  AttributionState,
  CollectOutcome,
  ConfirmStatus,
  EarlyReceipt,
  ProofSegment,
  SegmentKind,
  SourceAttribution,
  SourceStatus,
} from '@/proof/attribution/types'

const APP_ID_FALLBACK = 'APP-GAQ01'

const state = ref<AttributionState>(loadAttributionState())
const message = ref('')
const error = ref('')
const selectedAppId = ref(state.value.applications.find((app) => app.questionCode === QUESTION_CODE)?.id ?? state.value.applications[0]?.id ?? '')

function notify(text: string): void {
  message.value = text
  error.value = ''
}
function fail(failure: unknown): void {
  error.value = failure instanceof Error ? failure.message : String(failure)
  message.value = ''
}
function commit(next: AttributionState): void {
  state.value = persistAttributionState(next)
}

// ---- 场景载入 ----
function loadCheckpoint(checkpoint: 'blank' | 'only-original' | 'started' | 'early'): void {
  state.value = loadScenarioCheckpoint(checkpoint)
  selectedAppId.value = state.value.applications.find((app) => app.questionCode === QUESTION_CODE)?.id ?? state.value.applications[0]?.id ?? ''
  boardCredentialId.value = ''
  boardOutcome.value = null
  notify(`已载入合成核对场景：${checkpoint}`)
}

// ---- A. 来源 ----
const sourceDraft = reactive<{
  questionCode: string
  segment: SegmentKind
  bookTitle: string
  sourceYear: string
  edition: string
  status: SourceStatus
  internalName: string
  reviewNote: string
}>({
  questionCode: QUESTION_CODE,
  segment: '原题',
  bookTitle: '',
  sourceYear: '',
  edition: '',
  status: '待批',
  internalName: '',
  reviewNote: '',
})

const questionCodeForTimeliness = computed(() => sourceDraft.questionCode || QUESTION_CODE)
const questionTimelinessResult = computed(() => questionTimeliness(state.value.sources, questionCodeForTimeliness.value))
// 模板里直接使用 questionTimeliness.aggregate 的包装
const questionTimelinessAggregate = computed(() => questionTimelinessResult.value.aggregate)

const approvedSourceCount = computed(() => state.value.sources.filter((s) => s.status === '已批准').length)
const pendingSourceCount = computed(() => state.value.sources.filter((s) => s.status === '待批').length)
const withdrawnSourceCount = computed(() => state.value.sources.filter((s) => s.status === '已撤回').length)

function addSource(): void {
  try {
    const result = registerSource(state.value, { ...sourceDraft })
    commit(result.state)
    const t = timelinessOf(result.source)
    notify(`题源已录入：《${result.source.bookTitle}》（${result.source.sourceYear}），时效性 ${t.status}，许可状态「${result.source.status}」。时效仅作参考，签发以批准为准。`)
    sourceDraft.bookTitle = ''
    sourceDraft.sourceYear = ''
    sourceDraft.edition = ''
    sourceDraft.internalName = ''
    sourceDraft.reviewNote = ''
    sourceDraft.status = '待批'
  } catch (failure) {
    fail(failure)
  }
}

function approveSourceRow(id: string): void {
  try {
    const result = approveSource(state.value, id)
    commit(result.state)
    notify(`来源《${result.source.bookTitle}》（${result.source.sourceYear}）已批准，可用于对应段签发。`)
  } catch (failure) {
    fail(failure)
  }
}

function withdrawSourceRow(id: string): void {
  try {
    const result = withdrawSource(state.value, id, '新印次')
    commit(result.state)
    notify(`已撤回《${result.source.bookTitle}》对新印次的许可；同次已签发署名快照仍可补领。`)
  } catch (failure) {
    fail(failure)
  }
}

// ---- B. 申请与段 ----
const appDraft = reactive({ school: '', questionCode: QUESTION_CODE, title: '' })

function addApplication(): void {
  try {
    const result = registerApplication(state.value, { ...appDraft })
    commit(result.state)
    selectedAppId.value = result.application.id
    notify(result.created ? `补印申请 ${result.application.id} 已登记` : `题号 ${appDraft.questionCode} 已有原申请 ${result.application.id}，沿用同一笔`)
    appDraft.school = ''
    appDraft.title = ''
  } catch (failure) {
    fail(failure)
  }
}

const segmentDraft = reactive({ segment: '原题' as SegmentKind, number: '', body: '', sourceId: '', layoutNote: '' })

watch(
  () => [segmentDraft.segment, selectedAppId.value] as const,
  () => {
    segmentDraft.sourceId = ''
  },
)

function segmentsOf(applicationId: string): ProofSegment[] {
  return state.value.segments
    .filter((segment) => segment.applicationId === applicationId)
    .sort((a, b) => (a.segment === b.segment ? a.number.localeCompare(b.number) : a.segment === '原题' ? -1 : 1))
}

function sourceOf(sourceId: string): SourceAttribution | undefined {
  return state.value.sources.find((source) => source.id === sourceId)
}

function segmentSourceOptions(app: { questionCode: string }): SourceAttribution[] {
  return state.value.sources.filter((source) => source.questionCode === app.questionCode && source.segment === segmentDraft.segment)
}

function signableSegmentsOf(applicationId: string): ProofSegment[] {
  return segmentsOf(applicationId).filter((segment) => segmentSignable(state.value, segment))
}

function eligibilityReason(segment: ProofSegment): string {
  const source = sourceOf(segment.sourceId)
  const problems: string[] = []
  if (segment.audience !== '考生') problems.push('非考生用途')
  if (segment.status !== '准印') problems.push(`校样为「${segment.status}」`)
  if (!source) problems.push('未挂来源')
  else if (source.status !== '已批准') problems.push(`来源许可「${source.status}」`)
  return problems.join('、') || '可签发'
}

function addSegment(applicationId: string): void {
  try {
    const result = registerSegment(state.value, {
      applicationId,
      segment: segmentDraft.segment,
      number: segmentDraft.number,
      body: segmentDraft.body,
      sourceId: segmentDraft.sourceId,
      layoutNote: segmentDraft.layoutNote,
    })
    commit(result.state)
    notify(`校样段 ${result.segment.segment}（${result.segment.number}）已登记并挂接自身来源。`)
    segmentDraft.number = ''
    segmentDraft.body = ''
    segmentDraft.sourceId = ''
    segmentDraft.layoutNote = ''
  } catch (failure) {
    fail(failure)
  }
}

function decideSegmentRow(id: string, status: '准印' | '退回'): void {
  try {
    const result = decideSegment(state.value, id, status)
    commit(result.state)
    notify(`校样 ${result.segment.number} 已${status}。`)
  } catch (failure) {
    fail(failure)
  }
}

// ---- C. 早期回执 ----
const receiptDraft = reactive({ questionNumbers: QUESTION_CODE, receiptText: '' })
const recognitionChoice = reactive<Record<string, string>>({})

function addReceipt(): void {
  try {
    const numbers = receiptDraft.questionNumbers.split(/[,，、\s]+/).filter(Boolean)
    const result = registerEarlyReceipt(state.value, { questionNumbers: numbers, receiptText: receiptDraft.receiptText })
    commit(result.state)
    notify(`早期回执 ${result.receipt.id} 已登记：只记题号 ${numbers.join('、')}，待补认来源版次。`)
    receiptDraft.receiptText = ''
  } catch (failure) {
    fail(failure)
  }
}

function recognitionOptions(receipt: EarlyReceipt): SourceAttribution[] {
  return state.value.sources.filter(
    (source) => receipt.questionNumbers.includes(source.questionCode) && source.status === '已批准',
  )
}

function defaultRecognitionSource(receipt: EarlyReceipt): string {
  return recognitionOptions(receipt)[0]?.id ?? ''
}

function onRecognitionChange(receiptId: string, event: Event): void {
  recognitionChoice[receiptId] = (event.target as HTMLSelectElement).value
}

function recognize(receiptId: string): void {
  try {
    const receipt = state.value.receipts.find((item) => item.id === receiptId)
    const sourceId = recognitionChoice[receiptId] ?? (receipt ? defaultRecognitionSource(receipt) : '')
    if (!sourceId) throw new Error('请选择要补认的已批准书名与年份')
    const result = recognizeReceiptSource(state.value, receiptId, sourceId)
    commit(result.state)
    notify(`回执已补认为《${result.receipt.recognizedBookTitle}》（${result.receipt.recognizedSourceYear}），请复核。`)
  } catch (failure) {
    fail(failure)
  }
}

function review(receiptId: string): void {
  try {
    const result = reviewReceipt(state.value, receiptId)
    commit(result.state)
    notify(`回执 ${result.receipt.id} 复核通过，已继续原申请 ${result.receipt.applicationId ?? ''} 的补印。`)
    if (result.receipt.applicationId) selectedAppId.value = result.receipt.applicationId
  } catch (failure) {
    fail(failure)
  }
}

// ---- D. 开工台账 ----
const startDraft = reactive<{ applicationId: string; credentialCode: string; firstStartAt: string; confirmStatus: ConfirmStatus }>({
  applicationId: state.value.applications[0]?.id ?? APP_ID_FALLBACK,
  credentialCode: '',
  firstStartAt: '',
  confirmStatus: '确认迟到',
})

function toIsoLocal(value: string): string | undefined {
  if (!value) return undefined
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return `${value}:00+08:00`
  return value
}

function addStart(): void {
  try {
    const result = registerFirstStart(state.value, {
      applicationId: startDraft.applicationId,
      credentialCode: startDraft.credentialCode,
      firstStartAt: toIsoLocal(startDraft.firstStartAt),
      confirmStatus: startDraft.confirmStatus,
    })
    commit(result.state)
    notify(`首次开工凭据 ${result.credential.credentialCode} 已登记台账 seq=${result.start.seq}；重复办理不会新增开工。`)
    startDraft.credentialCode = ''
    startDraft.firstStartAt = ''
  } catch (failure) {
    fail(failure)
  }
}

function credentialOf(credentialId: string) {
  return state.value.credentials.find((item) => item.id === credentialId)
}

// 看板内的凭据取件办理（与 /school-pickup 同一函数、同一记录）
const boardCredentialId = ref('')
const boardOutcome = ref<CollectOutcome | null>(null)
const boardCredentials = computed(() =>
  state.value.credentials.filter((credential) => credential.applicationId === selectedAppId.value),
)

function boardCollect(mode: 'reissue' | 'review-receipt'): void {
  try {
    const result = collectWithCredential(state.value, { credentialId: boardCredentialId.value, mode })
    commit(result.state)
    boardOutcome.value = result.outcome
    message.value = result.outcome.message
    error.value = ''
  } catch (failure) {
    fail(failure)
    boardOutcome.value = null
  }
}

// ---- E. 签发 ----
const selectedApp = computed(() => state.value.applications.find((app) => app.id === selectedAppId.value))
const selectedIssuance = computed(() => state.value.issuances.find((record) => record.applicationId === selectedAppId.value))

const forbiddenTexts = computed(() => {
  const fromRecords = state.value.sources.flatMap((source) => [source.internalName ?? '', source.reviewNote ?? ''])
  return Array.from(new Set([...FORBIDDEN_IN_PUBLIC, ...fromRecords].filter(Boolean)))
})

function issue(): void {
  if (!selectedAppId.value) {
    error.value = '请先选择补印申请'
    return
  }
  try {
    const result = issueDelivery(state.value, { applicationId: selectedAppId.value, issuer: '签发员' })
    commit(result.state)
    const added = result.result.addedItems.map((item) => `${item.segment}《${item.attribution.bookTitle}》(${item.attribution.sourceYear})`).join('、')
    notify(
      result.result.reused
        ? `所选项已在同一份签发记录 ${result.result.issuance.receiptNo} 中，幂等沿用，未另开印制。`
        : `已生成署名交付件 ${result.result.issuance.receiptNo}，本次入件：${added}。可在下方预览并下载。`,
    )
  } catch (failure) {
    fail(failure)
  }
}
</script>

<style scoped>
.scenario-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  background: #fff;
  border: 1px dashed #9eafa4;
  border-radius: 10px;
  padding: 10px 14px;
  margin: 12px 0;
}
.scenario-title {
  font-size: 13px;
  font-weight: 700;
  color: #344e40;
  margin-right: 4px;
}
.notice-box {
  background: #e6ede7;
  border: 1px solid #b9cdbf;
  border-radius: 8px;
  padding: 10px 14px;
  font-size: 13px;
}
.board-panel {
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 16px 18px;
  margin: 16px 0;
}
.panel-title {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.panel-title h3 {
  margin: 0;
  font-size: 17px;
  color: #163e32;
}
.grow {
  flex: 1 1 220px;
}
.timeliness-banner {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
  background: #f8faf9;
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 10px 12px;
  font-size: 13px;
  margin: 10px 0;
}
.timeliness-badge {
  border-radius: 999px;
  padding: 2px 12px;
  font-weight: 700;
  font-size: 12px;
}
.timeliness-badge.pass {
  background: #dce9cc;
  color: #163e32;
}
.timeliness-badge.fail {
  background: #fde2e0;
  color: #b42318;
}
.time-badge.pass { color: #166534; font-weight: 700; }
.time-badge.fail { color: #b42318; font-weight: 700; }
.time-badge.unknown { color: var(--muted); }
.status-pill {
  display: inline-block;
  border-radius: 999px;
  padding: 1px 10px;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}
.status-待批, .app-status-已登记, .receipt-待补认 { background: #fef3c7; color: #92400e; }
.status-已批准, .receipt-已复核 { background: #dce9cc; color: #163e32; }
.status-已撤回, .receipt-已补认待复核 { background: #fde2e0; color: #b42318; }
.app-status-原题已签发, .app-status-扩展段已签发, .app-status-已完成交付 { background: #cfe2d8; color: #163e32; }
.app-status-开工待复核 { background: #fde8cf; color: #9a3412; }
.internal-cell {
  font-size: 12px;
  color: #7c2d12;
  max-width: 260px;
}
.link.danger { color: #b42318; }
.inline-preview {
  max-width: 320px;
  font-size: 12px;
  line-height: 1.6;
}
.inline-preview p { margin: 2px 0; }
.app-card {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 12px;
  margin: 12px 0;
  background: #fcfdfb;
}
.app-card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}
.segment-form {
  margin-bottom: 0;
}
.receipt-card {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 12px 14px;
  margin: 10px 0;
  background: #fcfdfb;
}
.receipt-head {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
}
.receipt-actions {
  display: flex;
  gap: 10px;
  align-items: flex-end;
  flex-wrap: wrap;
  margin-top: 8px;
}
.full-input {
  font: inherit;
  padding: 8px 10px;
  border: 1px solid #9eafa4;
  border-radius: 6px;
  background: #fff;
}
.inline-select {
  flex-direction: row;
  align-items: center;
  gap: 8px;
}
.inline-select select {
  min-width: 240px;
}
.pass-text { color: #166534; font-weight: 600; font-size: 13px; }
.board-pickup {
  margin-top: 14px;
  border-top: 1px dashed var(--border);
  padding-top: 12px;
}
.board-pickup h4 {
  margin: 0 0 8px;
  font-size: 14px;
  color: #344e40;
}
.outcome-box {
  margin-top: 10px;
  border-radius: 8px;
  padding: 10px 12px;
  font-size: 13px;
  border: 1px solid;
}
.outcome-box[data-kind='同次补领'] { background: #ecf6ee; border-color: #9cc7a6; }
.outcome-box[data-kind='复核回执'] { background: #fdf6ec; border-color: #e3c48d; }
.review-receipt-card {
  margin-top: 8px;
  background: #fff;
  border: 1px dashed #b45309;
  border-radius: 8px;
  padding: 8px 12px;
}
.review-receipt-card h5 { margin: 0 0 4px; color: #92400e; }
.eligibility ul {
  list-style: none;
  margin: 6px 0 10px;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
}
.elig-ok { color: #166534; }
.elig-no { color: #9a3412; }
.nowrap { white-space: nowrap; }
</style>
