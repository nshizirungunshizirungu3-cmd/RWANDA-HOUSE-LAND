import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createPasswordResetCode,
  createPasswordResetToken,
  hashPasswordResetCode,
  isValidResetPassword,
  matchesPasswordResetCode,
} from "../lib/password-reset";

test("password reset codes and tokens use the expected opaque formats", () => {
  assert.match(createPasswordResetCode(), /^\d{6}$/);
  assert.match(createPasswordResetToken(), /^[\da-f]{64}$/i);
});

test("a reset code is bound to its challenge token and compared safely", () => {
  const token = createPasswordResetToken();
  const code = createPasswordResetCode();
  const codeHash = hashPasswordResetCode(token, code);

  assert.equal(matchesPasswordResetCode(token, code, codeHash), true);
  assert.equal(
    matchesPasswordResetCode(createPasswordResetToken(), code, codeHash),
    false,
  );
  assert.equal(matchesPasswordResetCode(token, "12", codeHash), false);
  assert.equal(matchesPasswordResetCode(token, code, "invalid"), false);
});

test("reset passwords follow the account recovery policy", () => {
  assert.equal(isValidResetPassword("GoodpassA123"), true);
  assert.equal(isValidResetPassword("GoodpassA12"), false);
  assert.equal(isValidResetPassword("goodpass1234"), false);
  assert.equal(isValidResetPassword("GoodpasswordABC"), false);
  assert.equal(isValidResetPassword(`Aa1${"x".repeat(126)}`), false);
  assert.equal(isValidResetPassword("GoodpassA123", 14), false);
  assert.equal(isValidResetPassword("GoodpassA123456", 14), true);
});
