import { createHmac, timingSafeEqual } from "node:crypto";

export const demoCookie = "shepherd_demo_session";
export const demoLifetime = 86400;

export function issueDemoCookie(secret: string, expires: number) {
  const mac = createHmac("sha256", secret).update(String(expires)).digest("hex");
  return `${expires}.${mac}`;
}

export function validDemoCookie(value = "", secret = "", now = Date.now()) {
  if (secret.length < 32 || !/^\d{10}\.[0-9a-f]{64}$/.test(value)) return false;
  const expires = Number(value.split(".")[0]);
  return expires > now / 1000 && timingSafeEqual(Buffer.from(value), Buffer.from(issueDemoCookie(secret, expires)));
}
