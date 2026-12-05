import assert from "node:assert/strict";
import test from "node:test";
import { parseAgentProfileChanges } from "../lib/agent-profile-changes";

test("normalizes requestable profile fields and retains precise coordinates", () => {
  const result = parseAgentProfileChanges({
    email: "  Agent@Example.com ",
    district: "  Gasabo ",
    latitude: -1.9441,
    longitude: 30.0619,
  });

  assert.deepEqual(result, {
    ok: true,
    changes: {
      email: "agent@example.com",
      district: "Gasabo",
      latitude: -1.9441,
      longitude: 30.0619,
    },
  });
});

test("rejects fields outside the protected profile-change request allowlist", () => {
  for (const field of ["name", "phone", "profilePhotoUrl", "status"]) {
    const result = parseAgentProfileChanges({ [field]: "changed" });
    assert.equal(result.ok, false);
  }
});

test("rejects invalid email addresses and incomplete or out-of-range coordinates", () => {
  assert.equal(parseAgentProfileChanges({ email: "not-an-email" }).ok, false);
  assert.equal(parseAgentProfileChanges({ latitude: -1 }).ok, false);
  assert.equal(
    parseAgentProfileChanges({ latitude: 91, longitude: 30 }).ok,
    false,
  );
  assert.equal(
    parseAgentProfileChanges({ latitude: -1, longitude: "30" }).ok,
    false,
  );
});

test("allows clearing a saved location only with both coordinates", () => {
  assert.deepEqual(parseAgentProfileChanges({ latitude: null, longitude: null }), {
    ok: true,
    changes: { latitude: null, longitude: null },
  });
  assert.equal(parseAgentProfileChanges({ latitude: null }).ok, false);
});
