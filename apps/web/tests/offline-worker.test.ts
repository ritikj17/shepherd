import {readFileSync} from "node:fs";
import {expect,test} from "vitest";
test("service worker limits cache cleanup to SHEPHERD caches", () => {
  expect(readFileSync("public/sw.js","utf8")).toContain('key.startsWith("shepherd-")');
});
