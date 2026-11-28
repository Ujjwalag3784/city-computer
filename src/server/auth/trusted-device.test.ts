import { beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
const store = new Map<string, string>();
let account: { passwordHash: string | null; twoFactorSecret: string | null } | null;

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: (name: string, value: string) => jar.set(name, value),
  }),
}));
vi.mock("@/env", () => ({ env: { NODE_ENV: "test" } }));
vi.mock("@/server/db", () => ({
  db: { user: { findUnique: vi.fn(async () => account) } },
}));
vi.mock("@/server/kv-store", () => ({
  kvSet: vi.fn(async (key: string, value: string) => void store.set(key, value)),
  kvGet: vi.fn(async (key: string) => store.get(key) ?? null),
}));

const { trustThisDevice, isTrustedDevice } = await import("./trusted-device");

beforeEach(() => {
  jar.clear();
  store.clear();
  account = { passwordHash: "hash-1", twoFactorSecret: "secret-1" };
});

describe("trusted device", () => {
  it("is not trusted without the cookie", async () => {
    expect(await isTrustedDevice("u1")).toBe(false);
  });

  it("trusts the browser for the same account after a verified code", async () => {
    await trustThisDevice("u1");
    expect(jar.size).toBe(1);
    expect(await isTrustedDevice("u1")).toBe(true);
  });

  it("stores only a hash of the token, never the token itself", async () => {
    await trustThisDevice("u1");
    const token = [...jar.values()][0]!;
    expect([...store.keys()].some((key) => key.includes(token))).toBe(false);
  });

  it("does not carry over to another account", async () => {
    await trustThisDevice("u1");
    expect(await isTrustedDevice("u2")).toBe(false);
  });

  it("is revoked when the password changes", async () => {
    await trustThisDevice("u1");
    account = { passwordHash: "hash-2", twoFactorSecret: "secret-1" };
    expect(await isTrustedDevice("u1")).toBe(false);
  });

  it("is revoked when two-factor is reset", async () => {
    await trustThisDevice("u1");
    account = { passwordHash: "hash-1", twoFactorSecret: "secret-2" };
    expect(await isTrustedDevice("u1")).toBe(false);
  });

  it("is not trusted once the stored entry has expired", async () => {
    await trustThisDevice("u1");
    store.clear();
    expect(await isTrustedDevice("u1")).toBe(false);
  });
});
