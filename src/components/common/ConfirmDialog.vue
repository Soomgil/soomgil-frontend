<script setup lang="ts">
withDefaults(defineProps<{
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'default' | 'danger'
  busy?: boolean
}>(), {
  confirmLabel: '확인',
  cancelLabel: '취소',
  tone: 'default',
  busy: false,
})

defineEmits<{ cancel: []; confirm: [] }>()
</script>

<template>
  <Teleport to="body">
    <div class="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-dialog-title" aria-describedby="confirm-dialog-message">
      <button class="confirm-dialog__backdrop" type="button" aria-label="취소" :disabled="busy" @click="$emit('cancel')"></button>
      <section class="confirm-dialog__card">
        <div class="confirm-dialog__copy">
          <h2 id="confirm-dialog-title" class="dialog-title">{{ title }}</h2>
          <p id="confirm-dialog-message">{{ message }}</p>
        </div>
        <div class="confirm-dialog__actions dialog-actions">
          <button type="button" class="confirm-dialog__cancel dialog-button" :disabled="busy" @click="$emit('cancel')">{{ cancelLabel }}</button>
          <button type="button" class="confirm-dialog__confirm dialog-button" :class="tone === 'danger' ? 'is-danger' : 'is-primary'" :disabled="busy" @click="$emit('confirm')">{{ busy ? '처리 중...' : confirmLabel }}</button>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.confirm-dialog { position:fixed; inset:0; z-index:1600; display:grid; place-items:center; padding:20px; }
.confirm-dialog__backdrop { position:absolute; inset:0; width:100%; height:100%; padding:0; border:0; background:rgb(28 43 56 / 42%); backdrop-filter:blur(3px); }
.confirm-dialog__card { position:relative; width:min(100%,400px); border-radius:var(--dialog-radius); background:#fff; box-shadow:var(--dialog-shadow); }
.confirm-dialog__copy { display:grid; gap:8px; padding:24px var(--dialog-space) 4px; }
.confirm-dialog__copy p { margin:0; color:#506275; font-size:14px; line-height:1.6; word-break:keep-all; }
</style>
