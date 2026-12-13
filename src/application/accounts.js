export function createAccountUseCases(accountRepository) {
  if (!accountRepository) throw new Error("ACCOUNT_REPOSITORY_REQUIRED");

  return {
    async listActiveAccounts() {
      return accountRepository.list();
    },

    async createAccount(input) {
      const name = String(input?.name ?? "").trim();
      if (!name) throw new Error("ACCOUNT_NAME_REQUIRED");
      return accountRepository.create({
        name,
        type: input.type,
        currency: input.currency,
        status: "active",
      });
    },
  };
}
