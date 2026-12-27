import assert from "node:assert/strict";
import { test } from "node:test";
import { createSession, isPassword, isValidSession, LoginLimiter, secrets, SESSION_SECONDS } from "./session.ts";

const S = { password: "correct horse battery", apiKey: "k".repeat(64) };
const NOW = 1_800_000_000_000;

test("only the exact password is accepted", () => {
  assert.equal(isPassword(S.password, S), true);
  for (const wrong of ["", "correct horse", S.password + " ", S.password.toUpperCase()])
    assert.equal(isPassword(wrong, S), false);
});

test("a fresh session is valid and an expired one is not", () => {
  const cookie = createSession(S, NOW);
  assert.equal(isValidSession(cookie, S, NOW), true);
  assert.equal(isValidSession(cookie, S, NOW + SESSION_SECONDS * 1000), false);
});

test("a forged or damaged cookie is refused", () => {
  const [expires, signature] = createSession(S, NOW).split(".");
  const later = String(Number(expires) + 1);
  for (const bad of [undefined, "", "x", ".", expires, `${expires}.`, `${later}.${signature}`,
    `${expires}.${"0".repeat(64)}`, `${expires}.${signature}.x`])
    assert.equal(isValidSession(bad, S, NOW), false, String(bad));
});

test("changing the password or the key ends old sessions", () => {
  const cookie = createSession(S, NOW);
  assert.equal(isValidSession(cookie, { ...S, password: "another long password" }, NOW), false);
  assert.equal(isValidSession(cookie, { ...S, apiKey: "z".repeat(64) }, NOW), false);
});

test("missing or weak secrets are an error, not an open door", () => {
  assert.throws(() => secrets({}), /DASHBOARD_PASSWORD/);
  assert.throws(() => secrets({ DASHBOARD_PASSWORD: "short", KEEP_API_KEY: S.apiKey }), /DASHBOARD_PASSWORD/);
  assert.throws(() => secrets({ DASHBOARD_PASSWORD: S.password }), /KEEP_API_KEY/);
});

test("five wrong passwords block tries for a minute", () => {
  const limiter = new LoginLimiter();
  for (let i = 0; i < 5; i++) {
    assert.equal(limiter.isBlocked(NOW), false);
    limiter.recordFailure(NOW);
  }
  assert.equal(limiter.isBlocked(NOW + 59_999), true);
  assert.equal(limiter.isBlocked(NOW + 60_000), false);
});
