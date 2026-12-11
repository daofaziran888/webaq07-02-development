<template>
  <section class="page pickup-page" data-testid="school-pickup">
    <header class="page-head">
      <div>
        <h2>学校取件入口</h2>
        <p class="page-desc">
          学校持首次开工凭据回到原补印申请取件；本入口与「题源署名校对」签发视图核对同一份署名记录，
          补领只取回同次签发的原题校样与署名，不另开一次印制。
        </p>
      </div>
      <div class="page-actions">
        <RouterLink class="btn" to="/source-attribution" data-testid="goto-board">返回签发视图</RouterLink>
      </div>
    </header>

    <p v-if="message" class="notice-box" role="status" data-testid="pickup-message">{{ message }}</p>
    <p v-if="error" class="error-text notice-box" role="alert" data-testid="pickup-error">{{ error }}</p>

    <div class="pickup-grid">
      <section class="pickup-step panel">
        <h3>① 选择原补印申请</h3>
        <label class="field-label" for="pickup-app">学校补印申请</label>
        <select id="pickup-app" v-model="appId" class="full-input" data-testid="pickup-app-select">
          <option v-for="app in state.applications" :key="app.id" :value="app.id">
            {{ app.school }}｜{{ app.questionCode }}｜{{ app.id }}｜{{ app.status }}
          </option>
        </select>
        <div v-if="app" class="app-detail" data-testid="pickup-app-detail">
          <p><strong>申请单号：</strong>{{ app.id }}</p>
          <p><strong>学校：</strong>{{ app.school }}</p>
          <p><strong>题号：</strong>{{ app.questionCode }}</p>
          <p><strong>事由：</strong>{{ app.title }}</p>
          <p v-if="app.note"><strong>备注：</strong>{{ app.note }}</p>
        </div>
        <div class="ledger-box" data-testid="pickup-ledger">
          <span>开工台账登记次数：<strong data-testid="pickup-start-count-before">{{ startCount }}</strong>（首次开工 seq=1 仅登记一次）</span>
        </div>
      </section>

      <section class="pickup-step panel">
        <h3>② 核对首次开工凭据</h3>
        <label class="field-label" for="credential-select">开工凭据</label>
        <select id="credential-select" v-model="credentialId" class="full-input" data-testid="credential-select">
          <option value="">请选择学校持有的首次开工凭据</option>
          <option v-for="credential in credentials" :key="credential.id" :value="credential.id">
            {{ credential.credentialCode }}（{{ credential.firstStartAt }}，确认状态：{{ credential.confirmStatus }}）
          </option>
        </select>
        <div v-if="credential" class="credential-detail" data-testid="credential-detail">
          <p><strong>凭据编号：</strong>{{ credential.credentialCode }}</p>
          <p><strong>首次开工时间：</strong>{{ credential.firstStartAt }}</p>
          <p><strong>开工确认：</strong><span :class="credential.confirmStatus === '确认迟到' ? 'warn-text' : ''">{{ credential.confirmStatus }}</span></p>
          <p v-if="credential.note" class="hint">{{ credential.note }}</p>
        </div>
        <p v-else class="hint">没有凭据可先在签发视图「首次开工凭据与印制台账」中登记。</p>
      </section>

      <section class="pickup-step panel">
        <h3>③ 办理领件</h3>
        <div class="action-stack">
          <button
            type="button"
            class="btn primary"
            data-testid="pickup-reissue"
            :disabled="!credentialId"
            @click="collect('reissue')"
          >
            凭凭据补领同次签发的原题校样及署名
          </button>
          <button
            type="button"
            class="btn"
            data-testid="pickup-review-receipt"
            :disabled="!credentialId"
            @click="collect('review-receipt')"
          >
            凭据留存为「旧印次已开工、校样待复核」回执
          </button>
        </div>
        <p class="hint">
          第一种：核对同一份署名记录后取回同次交付（来源许可即便撤回对新印次的许可，也不改写当时已签发快照）。
          第二种：只出具待复核回执，印制照旧登记，现场不提供补发件。两种办理都不会新增开工次数。
        </p>

        <div v-if="outcome" class="outcome-box" :data-kind="outcome.kind" data-testid="pickup-outcome">
          <p role="status" class="outcome-message">{{ outcome.message }}</p>
          <p>办理后新开工次数：<strong data-testid="pickup-start-count">{{ outcome.newStartCount }}</strong></p>
          <div v-if="outcome.receipt" class="review-receipt-card" data-testid="review-receipt-card">
            <h4 data-testid="review-receipt-headline">{{ outcome.receipt.headline }}</h4>
            <p>回执编号：{{ outcome.receipt.id }}　出具时间：{{ outcome.receipt.at }}</p>
            <p>开工凭据 {{ credential?.credentialCode }} 已留存；印制登记照旧，校样待复核，现场拿不到补发件。</p>
          </div>
        </div>
      </section>
    </div>

    <section v-if="issuance" class="record-section" data-testid="pickup-record-section">
      <h3>同一份署名记录 · 实际交付件</h3>
      <p class="hint" data-testid="shared-record-hint">
        记录编号 {{ issuance.id }}；签发凭据号 {{ issuance.receiptNo }}。
        签发视图生成与本取件入口读取的是同一条记录，另一入口不会另开一次印制。
        <template v-if="outcome?.kind === '复核回执'">
          本次按「旧印次已开工、校样待复核」留存凭据，现场不提供补发件下载；如需补领同次校样，请改走「补领同次签发」办理。
        </template>
      </p>
      <DeliveryCard
        :record="issuance"
        test-id="pickup-delivery-card"
        download-test-id="pickup-download-delivery"
        :forbidden="forbiddenTexts"
        :show-download="outcome?.kind !== '复核回执'"
      />
    </section>
    <section v-else class="panel empty-state" data-testid="pickup-no-record">
      该申请尚无签发署名记录。若学校持有的是早期回执（只记题号、无版次），请先在签发视图补认并复核来源。
    </section>

    <section class="panel ledger-history">
      <h3>本申请取件与回执流水</h3>
      <table class="data-table">
        <thead><tr><th>时间</th><th>类型</th><th>关联凭据/记录</th><th>说明</th></tr></thead>
        <tbody>
          <tr v-for="row in historyRows" :key="row.id" data-testid="pickup-history-row">
            <td>{{ row.at }}</td><td>{{ row.kind }}</td><td>{{ row.ref }}</td><td>{{ row.message }}</td>
          </tr>
          <tr v-if="!historyRows.length"><td colspan="4" class="empty-state">暂无取件办理记录</td></tr>
        </tbody>
      </table>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import DeliveryCard from '@/components/DeliveryCard.vue'
import { collectWithCredential, startCountForApplication } from '@/proof/attribution/model'
import { downloadDeliveryHTML } from '@/proof/attribution/delivery'
import { loadAttributionState, persistAttributionState } from '@/proof/attribution/persistence'
import { FORBIDDEN_IN_PUBLIC } from '@/proof/attribution/fixtures'
import type { AttributionState, CollectOutcome } from '@/proof/attribution/types'

const state = ref<AttributionState>(loadAttributionState())
const appId = ref(state.value.applications[0]?.id ?? '')
// 学校持首次开工凭据回到入口：若该申请只有一份凭据则默认核对它。
const credentialId = ref(
  state.value.credentials.find((item) => item.applicationId === appId.value)?.id ?? '',
)
const outcome = ref<CollectOutcome | null>(null)
const message = ref('')
const error = ref('')

const app = computed(() => state.value.applications.find((item) => item.id === appId.value))
const credentials = computed(() => state.value.credentials.filter((item) => item.applicationId === appId.value))
const credential = computed(() => state.value.credentials.find((item) => item.id === credentialId.value))
const startCount = computed(() => (appId.value ? startCountForApplication(state.value, appId.value) : 0))
const issuance = computed(() => state.value.issuances.find((record) => record.applicationId === appId.value))

const forbiddenTexts = computed(() => {
  const fromRecords = state.value.sources.flatMap((source) => [source.internalName ?? '', source.reviewNote ?? ''])
  return Array.from(new Set([...FORBIDDEN_IN_PUBLIC, ...fromRecords].filter(Boolean)))
})

const historyRows = computed(() => {
  const pickups = state.value.pickups
    .filter((item) => item.applicationId === appId.value)
    .map((item) => ({
      id: item.id,
      at: item.at,
      kind: item.kind,
      ref: item.credentialId ? `凭据 ${item.credentialId}` : item.issuanceId,
      message: item.message,
    }))
  const receipts = state.value.reviewReceipts
    .filter((item) => item.applicationId === appId.value)
    .map((item) => ({
      id: item.id,
      at: item.at,
      kind: '待复核回执',
      ref: item.credentialId,
      message: item.headline,
    }))
  return [...pickups, ...receipts].sort((a, b) => (a.at < b.at ? 1 : -1))
})

function collect(mode: 'reissue' | 'review-receipt'): void {
  message.value = ''
  error.value = ''
  outcome.value = null
  if (!credentialId.value) {
    error.value = '请先选择首次开工凭据'
    return
  }
  try {
    const result = collectWithCredential(state.value, { credentialId: credentialId.value, mode })
    state.value = persistAttributionState(result.state)
    outcome.value = result.outcome
    message.value = result.outcome.message
    if (mode === 'reissue' && result.outcome.issuance) {
      // 学校实际领件：直接下载与签发视图同一份记录生成的交付 HTML。
      downloadDeliveryHTML(result.outcome.issuance)
    }
  } catch (failure) {
    error.value = failure instanceof Error ? failure.message : String(failure)
  }
}
</script>

<style scoped>
.notice-box {
  background: #e6ede7;
  border: 1px solid #b9cdbf;
  border-radius: 8px;
  padding: 10px 14px;
  font-size: 13px;
}
.pickup-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 14px;
  margin: 16px 0;
}
.panel {
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 16px 18px;
}
.pickup-step h3,
.record-section h3,
.ledger-history h3 {
  margin: 0 0 10px;
  font-size: 16px;
  color: #344e40;
}
.field-label {
  display: block;
  font-size: 12px;
  color: var(--muted);
  margin-bottom: 4px;
}
.full-input {
  width: 100%;
  font: inherit;
  padding: 8px 10px;
  border: 1px solid #9eafa4;
  border-radius: 6px;
  background: #fff;
}
.app-detail p,
.credential-detail p {
  margin: 6px 0;
  font-size: 13px;
}
.ledger-box {
  margin-top: 12px;
  padding: 8px 12px;
  background: #f2f5f0;
  border-radius: 6px;
  font-size: 13px;
}
.warn-text {
  color: #b45309;
  font-weight: 700;
}
.action-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.hint {
  font-size: 12px;
  color: var(--muted);
  line-height: 1.6;
}
.outcome-box {
  margin-top: 12px;
  border-radius: 8px;
  padding: 12px 14px;
  font-size: 13px;
  border: 1px solid;
}
.outcome-box[data-kind='同次补领'] {
  background: #ecf6ee;
  border-color: #9cc7a6;
}
.outcome-box[data-kind='复核回执'] {
  background: #fdf6ec;
  border-color: #e3c48d;
}
.outcome-message {
  margin: 0 0 6px;
  font-weight: 600;
}
.review-receipt-card {
  margin-top: 10px;
  background: #fff;
  border: 1px dashed #b45309;
  border-radius: 8px;
  padding: 10px 12px;
}
.review-receipt-card h4 {
  margin: 0 0 6px;
  color: #92400e;
  font-size: 15px;
}
.review-receipt-card p {
  margin: 4px 0;
}
.record-section,
.ledger-history {
  margin: 18px 0;
}
</style>
