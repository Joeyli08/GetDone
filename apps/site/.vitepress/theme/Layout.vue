<script setup lang="ts">
import { withBase } from "vitepress";
import DefaultTheme from "vitepress/theme";

const { Layout } = DefaultTheme;
</script>

<template>
  <Layout>
    <template #home-hero-before>
      <div class="gd-backdrop" aria-hidden="true">
        <svg class="gd-art" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <!-- User space: the G's crossbar is a horizontal line, and a gradient on a zero-height box is not
                 painted, which left only the arc (a C). -->
            <linearGradient id="gd-blue" gradientUnits="userSpaceOnUse" x1="910" y1="-50" x2="1470" y2="510">
              <stop offset="0%" stop-color="#23B2FF" />
              <stop offset="42%" stop-color="#0E86FE" />
              <stop offset="78%" stop-color="#0A60F4" />
              <stop offset="100%" stop-color="#0A4EE6" />
            </linearGradient>
            <linearGradient id="gd-check" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#0BC9DA" />
              <stop offset="50%" stop-color="#10D6CD" />
              <stop offset="100%" stop-color="#22E3B5" />
            </linearGradient>
            <pattern id="gd-dots" width="26" height="26" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.5" fill="#0A60F4" fill-opacity="0.16" />
            </pattern>
            <radialGradient id="gd-dot-fade" cx="16%" cy="20%" r="46%">
              <stop offset="0%" stop-color="#fff" />
              <stop offset="100%" stop-color="#000" />
            </radialGradient>
            <mask id="gd-dot-mask">
              <rect width="1440" height="900" fill="url(#gd-dot-fade)" />
            </mask>
          </defs>
          <rect width="1440" height="900" fill="url(#gd-dots)" mask="url(#gd-dot-mask)" />
          <g fill="none" stroke-linecap="round" stroke-linejoin="round">
            <!-- One opacity for the whole G: parts of a group are joined before its opacity applies, so the
                 crossbar and the arc crossing at its end do not add up darker. -->
            <g opacity="0.17">
              <circle cx="1190" cy="230" r="248" stroke="url(#gd-blue)" stroke-width="64" stroke-dasharray="1333 225" transform="rotate(10 1190 230)" />
              <path d="M 1324 273 H 1434" stroke="url(#gd-blue)" stroke-width="64" />
            </g>
            <path d="M 70 760 L 190 880 L 410 640" stroke="url(#gd-check)" stroke-width="68" opacity="0.24" />
          </g>
        </svg>
        <span class="gd-glow gd-glow-g"></span>
        <span class="gd-glow gd-glow-check"></span>
      </div>
    </template>

    <template #home-hero-info-before>
      <div class="gd-hero-icon">
        <img :src="withBase('/icon.svg')" alt="" width="128" height="128" />
      </div>
    </template>
  </Layout>
</template>
