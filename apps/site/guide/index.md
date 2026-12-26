---
layout: false
sidebar: false
aside: false
title: 使用教程
description: GetDone 官方使用教程：从数据模式、今日待办、事项与列表、时间和提醒，到任务关系串联、AI 整理、共享列表、插件、agent 接入与数据设置。截图来自玻璃主题（浅色与深色）。
---

<iframe class="gd-guide-frame" src="/GetDone/guide/app.html" title="GetDone 使用教程"></iframe>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'

let frame: HTMLIFrameElement | null = null

function frameSrc(hash: string) {
  return '/GetDone/guide/app.html' + (hash || '')
}

function onHashChange() {
  if (!frame || !location.hash) return
  const target = frameSrc(location.hash)
  try {
    const doc = frame.contentDocument
    const id = decodeURIComponent(location.hash.slice(1))
    const el = doc?.getElementById(id)
    if (el) el.scrollIntoView()
    else frame.src = target
  } catch {
    frame.src = target
  }
}

onMounted(() => {
  frame = document.querySelector<HTMLIFrameElement>('.gd-guide-frame')
  if (frame && location.hash) frame.src = frameSrc(location.hash)
  window.addEventListener('hashchange', onHashChange)
})

onUnmounted(() => {
  window.removeEventListener('hashchange', onHashChange)
})
</script>

<style>
html:has(.gd-guide-frame),
body:has(.gd-guide-frame) {
  background: #ecf2ed;
  overflow: hidden;
}
html.dark:has(.gd-guide-frame),
html.dark body:has(.gd-guide-frame) {
  background: #0a0f0d;
}
.gd-guide-frame {
  position: fixed;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
  background: #ecf2ed;
}
</style>
