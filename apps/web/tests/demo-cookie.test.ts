import { expect, test } from "vitest";
import { randomBytes } from "node:crypto";
import { issueDemoCookie, validDemoCookie } from "@/lib/auth/demo-cookie";
test("demo cookies require a signature and future expiry", () => {
  const secret=randomBytes(32).toString("hex"), expiry=2000000000;
  const cookie=issueDemoCookie(secret,expiry);
  expect(validDemoCookie(cookie,secret,(expiry-1)*1000)).toBe(true);
  expect(validDemoCookie(cookie,secret,expiry*1000)).toBe(false);
  expect(validDemoCookie("1",secret)).toBe(false);
  expect(validDemoCookie(cookie,randomBytes(32).toString("hex"))).toBe(false);
});
