<template>
  <section class="page">
    <header class="page-head">
      <div><h2>印制校样</h2><p class="page-desc">登记校样、核对印制范围并签发考生版。</p></div>
    </header>
    <form class="filter-bar" @submit.prevent="register">
      <label class="filter-item">试卷号<input v-model.trim="draft.paper" required></label>
      <label class="filter-item">题号<input v-model.trim="draft.number" required></label>
      <label class="filter-item">用途
        <select v-model="draft.audience"><option>考生</option><option>内部</option></select>
      </label>
      <label class="filter-item">校样正文<textarea v-model="draft.body" required /></label>
      <label class="filter-item">内部备注<input v-model="draft.note"></label>
      <button class="btn primary" type="submit">登记校样</button>
    </form>
    <p v-if="message" role="status">{{ message }}</p>
    <div class="table-scroll"><table class="data-table">
      <thead><tr><th>试卷号</th><th>题号</th><th>用途</th><th>校样预览</th><th>内部备注</th><th>状态</th><th>办理</th></tr></thead>
      <tbody>
        <tr v-for="proof in proofs" :key="proof.id">
          <td>{{ proof.paper }}</td><td>{{ proof.number }}</td><td>{{ proof.audience }}</td>
          <td><div aria-label="校样预览" v-html="proofHTML(proof.body)" /></td>
          <td>{{ proof.note }}</td><td>{{ proof.status }}</td>
          <td><button type="button" class="btn" @click="decide(proof.id, '准印')">准印</button>
            <button type="button" class="btn" @click="decide(proof.id, '退回')">退回</button></td>
        </tr>
        <tr v-if="!proofs.length"><td colspan="7">暂无校样</td></tr>
      </tbody>
    </table></div>
    <form class="filter-bar" @submit.prevent="issue">
      <label class="filter-item">签发试卷号
        <select v-model="issuePaper" required><option disabled value="">选择试卷</option><option v-for="paper in papers" :key="paper">{{ paper }}</option></select>
      </label>
      <button class="btn" type="submit" :disabled="!canIssue">下载考生校样</button>
      <p aria-live="polite">{{ available.length }} 题可签发<template v-if="attributionRecord">；题源署名记录 {{ attributionRecord.receiptNo }} 可一并领取</template></p>
    </form>

    <section v-if="attributionRecords.length" class="attribution-bridge" data-testid="print-attribution-bridge">
      <header class="bridge-head">
        <h3>题源署名交付（与「题源署名校对」共用同一份署名记录）</h3>
        <RouterLink class="link" to="/source-attribution" data-testid="bridge-to-board">打开题源署名校对视图</RouterLink>
      </header>
      <p class="page-desc">学校从本下载入口即可领取已签发的署名交付件；签发视图与学校取件入口核对同一记录，下载不会另开一次印制。</p>
      <ul class="bridge-list">
        <li v-for="record in attributionRecords" :key="record.id" class="bridge-item" data-testid="print-bridge-record">
          <div>
            <strong>{{ record.questionCode }}</strong>
            <span class="hint">　签发凭据 {{ record.receiptNo }} · {{ record.school }} · {{ record.items.length }} 段获准署名</span>
            <span class="bridge-attributions">
              <template v-for="(item, index) in record.items" :key="item.segmentId">
                <span v-if="index">；</span>《{{ item.attribution.bookTitle }}》（{{ item.attribution.sourceYear }}年）
              </template>
            </span>
          </div>
          <div class="row-actions">
            <RouterLink class="btn" to="/school-pickup" data-testid="bridge-to-pickup">学校取件入口</RouterLink>
            <button type="button" class="btn primary" data-testid="print-bridge-download" @click="downloadRecord(record)">下载署名交付件</button>
          </div>
        </li>
      </ul>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { proofHTML } from '@/proof/content'
import { listProofs, markProof, registerProof } from '@/proof/records'
import type { ProofInput, ProofStatus } from '@/proof/records'
import { downloadPrintDocument, printableProofs } from '@/proof/printing'
import { downloadDeliveryHTML } from '@/proof/attribution/delivery'
import { loadAttributionState } from '@/proof/attribution/persistence'
import type { IssuanceRecord } from '@/proof/attribution/types'

const draft = reactive<ProofInput>({ paper: '', number: '', body: '', audience: '考生', note: '' })
const proofs = ref(listProofs())
const attributionState = ref(loadAttributionState())
const message = ref('')
const issuePaper = ref('')
const papers = computed(() => {
  const fromProofs = proofs.value.map(proof => proof.paper)
  const fromAttribution = attributionState.value.issuances.map(record => record.questionCode)
  return Array.from(new Set([...fromProofs, ...fromAttribution]))
})
const available = computed(() => printableProofs(proofs.value, issuePaper.value))
const attributionRecords = computed(() => attributionState.value.issuances)
const attributionRecord = computed<IssuanceRecord | undefined>(() =>
  attributionState.value.issuances.find(record => record.questionCode === issuePaper.value),
)
const canIssue = computed(() => available.value.length > 0 || Boolean(attributionRecord.value))

function register(): void {
  try {
    const proof = registerProof(draft)
    proofs.value = listProofs()
    issuePaper.value = proof.paper
    draft.number = ''
    draft.body = ''
    draft.note = ''
    message.value = '校样已登记'
  } catch (error) {
    message.value = error instanceof Error ? error.message : String(error)
  }
}

function decide(id: string, status: Exclude<ProofStatus, '待校'>): void {
  markProof(id, status)
  proofs.value = listProofs()
  message.value = `校样已${status}`
}

function downloadRecord(record: IssuanceRecord): void {
  downloadDeliveryHTML(record)
  message.value = `已下载署名交付件 ${record.receiptNo}（与题源署名校对同一份署名记录）`
}

function issue(): void {
  const latest = listProofs()
  const oldAvailable = printableProofs(latest, issuePaper.value)
  const record = attributionState.value.issuances.find(item => item.questionCode === issuePaper.value)
  if (!oldAvailable.length && !record) {
    proofs.value = latest
    message.value = '当前试卷没有可签发考生校样或题源署名记录'
    return
  }
  if (!oldAvailable.length && record) {
    // 学校从既有下载入口领取的是签发视图/取件入口核对的同一份署名交付件。
    downloadDeliveryHTML(record)
    message.value = `已按署名记录 ${record.receiptNo} 下载署名交付件`
    return
  }
  downloadPrintDocument(latest, issuePaper.value, record)
  message.value = '已下载考生校样'
}
</script>

<style scoped>
.attribution-bridge {
  margin-top: 18px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: #fff;
  padding: 16px 18px;
}
.bridge-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.bridge-head h3 {
  margin: 0;
  font-size: 16px;
  color: #344e40;
}
.bridge-list {
  list-style: none;
  margin: 10px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.bridge-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 10px 12px;
  background: #f8faf9;
  font-size: 13px;
}
.bridge-attributions {
  display: block;
  margin-top: 4px;
  color: #163e32;
  font-weight: 600;
}
</style>
