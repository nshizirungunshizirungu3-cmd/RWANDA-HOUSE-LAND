import assert from "node:assert/strict";
import { test } from "node:test";
import {
  defaultSupportContactOptions,
  parseSupportContactOptions,
} from "../lib/support-contact-types";

const allRoles = ["ADMIN", "AGENT", "SELLER", "CUSTOMER"] as const;

function validOptions() {
  return JSON.stringify([
    {
      id: "NPS0000",
      label: "System Support",
      whatsappPhone: "+250788123456",
      roles: allRoles,
    },
    {
      id: "NPS00001",
      label: "Payments",
      whatsappPhone: "+250788123457",
      helperPublicId: "NPS00001",
      helperName: "Payment Agent",
      helperRole: "AGENT",
      roles: ["CUSTOMER", "SELLER"],
    },
  ]);
}

test("missing Support configuration defaults to NPS0000 for every role", () => {
  const [fallback] = parseSupportContactOptions(null);
  assert.equal(fallback.id, "NPS0000");
  assert.deepEqual(fallback.roles, defaultSupportContactOptions[0].roles);
});

test("System Support stays fixed and configured topics retain verified helper details", () => {
  const contacts = parseSupportContactOptions(validOptions());
  assert.equal(contacts.length, 2);
  assert.equal(contacts[0].label, "System Support");
  assert.equal(contacts[0].whatsappPhone, "");
  assert.equal(contacts[1].helperPublicId, "NPS00001");
  assert.equal(contacts[1].helperName, "Payment Agent");
  assert.equal(contacts[1].helperRole, "AGENT");
  assert.deepEqual(contacts[1].roles, ["CUSTOMER", "SELLER"]);
});

test("Support contact configuration rejects duplicate fallback, missing fallback, and invalid numbers", () => {
  const duplicateIds = JSON.parse(validOptions()) as Array<Record<string, unknown>>;
  duplicateIds[1].id = "NPS0000";
  assert.throws(() => parseSupportContactOptions(JSON.stringify(duplicateIds)));

  const missingDefault = JSON.parse(validOptions()) as Array<Record<string, unknown>>;
  missingDefault.shift();
  assert.throws(() => parseSupportContactOptions(JSON.stringify(missingDefault)));

  const invalidNumber = JSON.parse(validOptions()) as Array<Record<string, unknown>>;
  invalidNumber[0].whatsappPhone = "0788123456";
  assert.throws(() => parseSupportContactOptions(JSON.stringify(invalidNumber)));
});

test("a helper can own different topics but not duplicate the same topic", () => {
  const options = JSON.parse(validOptions()) as Array<Record<string, unknown>>;
  options.push({
    ...options[1],
    label: "Account access",
  });
  assert.equal(parseSupportContactOptions(JSON.stringify(options)).length, 3);

  options[2]!.label = "Payments";
  assert.throws(() => parseSupportContactOptions(JSON.stringify(options)));
});

test("support topics can be used without an external WhatsApp phone number", () => {
  const options = JSON.parse(validOptions()) as Array<Record<string, unknown>>;
  options[1]!.whatsappPhone = "";
  assert.equal(
    parseSupportContactOptions(JSON.stringify(options))[1]!.whatsappPhone,
    "",
  );
});
