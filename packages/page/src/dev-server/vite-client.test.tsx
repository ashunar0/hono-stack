/** @jsxImportSource hono/jsx */
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { ViteClient } from "./vite-client";

describe("ViteClient", () => {
  afterEach(() => vi.unstubAllEnvs());

  test("開発中は /@vite/client を読む", () => {
    vi.stubEnv("DEV", true);
    expect(String(<ViteClient />)).toBe('<script type="module" src="/@vite/client"></script>');
  });

  test("ビルドしたあとは何も出さない", () => {
    vi.stubEnv("DEV", false);
    expect(String(<ViteClient />)).toBe("");
  });
});
