import test from "node:test";
import assert from "node:assert/strict";
import { createAccountUseCases } from "../../src/application/accounts.js";

test("account use cases delegate active account listing to repository", async () => {
  const expected = [{ id: "a1", name: "Cash", status: "active" }];
  const service = createAccountUseCases({
    list: async () => expected,
    create: async (input) => input,
  });
  assert.equal(await service.listActiveAccounts(), expected);
});

test("create account trims name and forces active status", async () => {
  let received;
  const service = createAccountUseCases({
    list: async () => [],
    create: async (input) => { received = input; return input; },
  });
  await service.createAccount({ name: "  Main Bank  ", type: "bank", currency: "IDR", status: "archived" });
  assert.deepEqual(received, { name: "Main Bank", type: "bank", currency: "IDR", status: "active" });
});

test("create account rejects blank name before repository call", async () => {
  let called = false;
  const service = createAccountUseCases({
    list: async () => [],
    create: async () => { called = true; },
  });
  await assert.rejects(service.createAccount({ name: "  ", type: "cash", currency: "IDR" }), /ACCOUNT_NAME_REQUIRED/);
  assert.equal(called, false);
});

test("account use cases require a repository", () => {
  assert.throws(() => createAccountUseCases(null), /ACCOUNT_REPOSITORY_REQUIRED/);
});
