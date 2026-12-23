<script setup lang="ts">
defineProps<{ items: { label: string; value: string }[] }>()
</script>

<template>
  <dl class="vote-summary">
    <div v-for="item in items" :key="item.label">
      <dt>{{ item.label }}</dt>
      <dd>{{ item.value }}</dd>
    </div>
  </dl>
</template>

<style scoped>
.vote-summary {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  margin: 0 var(--gutter, 0);
  padding: 6px 0;
  text-align: center;
}
.vote-summary div + div { border-left: 1px solid #dce7f1; }
dt { color: #536c84; font-size: 12px; font-weight: 600; word-break: keep-all; }
dd { margin: 4px 0 0; color: #16395d; font-size: 19px; font-weight: 800; font-variant-numeric: tabular-nums; }
</style>
