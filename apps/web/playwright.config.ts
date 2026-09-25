import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
const chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
export default defineConfig({
  testDir:"e2e", workers:1, timeout:60000,
  use:{baseURL:"http://localhost:3000",headless:true, reducedMotion:"reduce",
    launchOptions:{executablePath:existsSync(chrome)?chrome:undefined}},
});
