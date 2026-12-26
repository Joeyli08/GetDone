---
layout: false
sidebar: false
aside: false
title: Tutorial
description: "The official GetDone tutorial: from data modes, Today, tasks and lists, time and reminders to dependencies, AI organize, shared lists, plugins, connecting an agent and data settings. Screenshots use the Glass theme (light and dark)."
---

<iframe class="gd-guide-frame" src="/GetDone/guide/app-en.html" title="GetDone tutorial"></iframe>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'

let frame: HTMLIFrameElement | null = null

function frameSrc(hash: string) {
  return '/GetDone/guide/app-en.html' + (hash || '')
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
  background: #edf4ff;
  overflow: hidden;
}
html.dark:has(.gd-guide-frame),
html.dark body:has(.gd-guide-frame) {
  background: #070d1a;
}
.gd-guide-frame {
  position: fixed;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
  background: #edf4ff;
}
</style>
