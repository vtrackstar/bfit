import { defineConfig } from '@playwright/test';
export default defineConfig({testDir:'.',testMatch:'coaching-redesign.spec.mjs',use:{browserName:'chromium'},reporter:'list',workers:1});