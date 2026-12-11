<template>
  <article class="delivery-card" :data-testid="testId" :data-receipt-no="record.receiptNo">
    <header class="delivery-card-head">
      <div>
        <h4 class="delivery-receipt-no" data-testid="receipt-no">签发凭据 {{ record.receiptNo }}</h4>
        <p class="delivery-meta">
          {{ record.school }} · 题号 {{ record.questionCode }} · 签发员 {{ record.issuer }} ·
          签发时间 {{ record.updatedAt }} · 第 {{ record.revision }} 版记录
        </p>
      </div>
      <button v-if="showDownload" class="btn primary" type="button" :data-testid="downloadTestId" @click="onDownload">
        下载署名交付件 HTML
      </button>
    </header>

    <ul class="attribution-list" data-testid="attribution-list" aria-label="本次交付可签发来源署名单">
      <li
        v-for="(entry, index) in attributions"
        :key="`${entry.segment}-${entry.number}`"
        class="attribution-item"
        data-testid="attribution-item"
        :data-index="index"
      >
        <span class="attribution-segment">{{ entry.segment }} · 第 {{ entry.number }} 题</span>
        <cite class="source-attribution" data-testid="citation">
          来源署名：《{{ entry.bookTitle }}》（{{ entry.sourceYear }}年）
        </cite>
      </li>
    </ul>

    <div class="candidate-preview" data-testid="candidate-preview" aria-label="考生预览">
      <h5 class="preview-title">考生预览（仅含获准书名与来源年）</h5>
      <section
        v-for="section in sections"
        :key="section.key"
        class="preview-section"
        :data-segment="section.segment"
        :data-number="section.number"
      >
        <h6 class="preview-number">第 {{ section.number }} 题（{{ section.segment }}）</h6>
        <div class="proof-body" v-html="section.bodyHtml" />
        <p class="citation-line" data-testid="citation-line">{{ section.citation }}</p>
      </section>
    </div>

    <div v-if="showPrivacy" class="privacy-check" data-testid="privacy-check">
      <h5>公开件隐私自检</h5>
      <ul>
        <li v-for="(probe, index) in probes" :key="index" :class="leaks.includes(probe.text) ? 'privacy-leak' : 'privacy-ok'">
          <span class="privacy-icon">{{ leaks.includes(probe.text) ? '泄露' : '已隔离' }}</span>
          <span>{{ probe.label }}</span>
        </li>
      </ul>
      <p class="refresh-hint">自检范围：上方考生预览 DOM 与下载 HTML 字符串；内部旧稿名称、评审注记只保留在签发台。</p>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { buildAttributionList, buildDeliveryHTML, buildPreviewSections, downloadDeliveryHTML } from '@/proof/attribution/delivery'
import { forbiddenLeaksInDelivery } from '@/proof/attribution/model'
import type { IssuanceRecord } from '@/proof/attribution/types'

const props = withDefaults(
  defineProps<{
    record: IssuanceRecord
    testId?: string
    downloadTestId?: string
    /** 需要在公开件中排查的内部文本（如旧稿名称、评审注记） */
    forbidden?: string[]
    showPrivacy?: boolean
    /** 取件入口在「待复核回执」办理结果下应隐藏补发下载 */
    showDownload?: boolean
  }>(),
  {
    testId: 'delivery-card',
    downloadTestId: 'download-delivery',
    forbidden: () => [],
    showPrivacy: false,
    showDownload: true,
  },
)

const emit = defineEmits<{ downloaded: [filename: string] }>()

const sections = computed(() => buildPreviewSections(props.record))
const attributions = computed(() => buildAttributionList(props.record))
const deliveryHtml = computed(() => buildDeliveryHTML(props.record))
const previewBlob = computed(() =>
  sections.value.map((section) => `${section.bodyHtml}${section.citation}`).join('\n'),
)

const probes = computed(() =>
  props.forbidden.map((text, index) => ({
    text,
    label: `内部敏感文本 ${index + 1}（${text.length > 18 ? `${text.slice(0, 18)}…` : text.length > 0 ? text : '空'}）`,
  })),
)

const leaks = computed(() => {
  const inRecord = forbiddenLeaksInDelivery(props.record, props.forbidden)
  const inPreview = props.forbidden.filter((text) => text && previewBlob.value.includes(text))
  const inHtml = props.forbidden.filter((text) => text && deliveryHtml.value.includes(text))
  return Array.from(new Set([...inRecord, ...inPreview, ...inHtml]))
})

function onDownload(): void {
  const filename = downloadDeliveryHTML(props.record)
  emit('downloaded', filename)
}

// 暴露给父组件做即时核对（如需要）
defineExpose({ deliveryHtml })
</script>

<style scoped>
.delivery-card {
  border: 1px solid var(--border);
  border-radius: 12px;
  background: #fff;
  padding: 16px 18px;
  margin: 14px 0;
}
.delivery-card-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
}
.delivery-receipt-no {
  margin: 0;
  font-size: 16px;
  color: #163e32;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.delivery-meta {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--muted);
}
.attribution-list {
  list-style: none;
  margin: 12px 0;
  padding: 12px 14px;
  background: #f2f5f0;
  border: 1px solid var(--border);
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.attribution-item {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: baseline;
  font-size: 14px;
}
.attribution-segment {
  color: var(--muted);
  font-size: 12px;
}
.source-attribution {
  font-style: normal;
  font-weight: 700;
  color: #163e32;
}
.candidate-preview {
  border: 1px dashed #9eafa4;
  border-radius: 10px;
  padding: 12px 16px;
  background: #fcfdfb;
}
.preview-title {
  margin: 0 0 8px;
  font-size: 13px;
  color: var(--muted);
}
.preview-section + .preview-section {
  border-top: 1px solid var(--border);
  margin-top: 12px;
  padding-top: 12px;
}
.preview-number {
  margin: 0 0 6px;
  font-size: 15px;
}
.proof-body p {
  margin: 6px 0;
}
.citation-line {
  margin: 8px 0 0;
  padding: 6px 10px;
  background: #e6ede7;
  border-radius: 6px;
  font-size: 13px;
}
.privacy-check {
  margin-top: 12px;
  border-top: 1px solid var(--border);
  padding-top: 10px;
}
.privacy-check h5 {
  margin: 0 0 6px;
  font-size: 13px;
  color: var(--muted);
}
.privacy-check ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.privacy-check li {
  font-size: 12px;
  display: flex;
  gap: 8px;
  align-items: center;
}
.privacy-ok {
  color: #166534;
}
.privacy-leak {
  color: #b42318;
  font-weight: 700;
}
.privacy-icon {
  display: inline-block;
  min-width: 44px;
  border-radius: 4px;
  padding: 1px 6px;
  font-size: 11px;
  text-align: center;
}
.privacy-ok .privacy-icon {
  background: #dce9cc;
}
.privacy-leak .privacy-icon {
  background: #fde2e0;
}
</style>
