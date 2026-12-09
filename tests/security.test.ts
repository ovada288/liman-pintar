import { test } from "node:test";
import assert from "node:assert/strict";
import {
  safeRedirectPath, escapeHtml, generateTemporaryPassword, isStrongPassword, isOwnStoragePath,
} from "../src/lib/security.ts";

test("safeRedirectPath menolak open redirect", () => {
  for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "javascript:alert(1)", ""]) {
    assert.equal(safeRedirectPath(bad), null, bad);
  }
  assert.equal(safeRedirectPath("/kas"), "/kas");
});

test("escapeHtml", () => {
  assert.equal(escapeHtml(`<img src=x onerror="a">&'`), "&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;");
});

test("password sementara kuat dan acak", () => {
  const a = generateTemporaryPassword();
  assert.ok(isStrongPassword(a));
  assert.notEqual(a, generateTemporaryPassword());
  assert.equal(isStrongPassword("abc12345"), false);
});

test("isOwnStoragePath hanya folder milik sendiri", () => {
  assert.equal(isOwnStoragePath("u1/file.png", "u1"), true);
  assert.equal(isOwnStoragePath("u2/file.png", "u1"), false);
  assert.equal(isOwnStoragePath("u1/../u2/f.png", "u1"), false);
});
