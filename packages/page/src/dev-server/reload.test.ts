import { describe, expect, test, vi } from "vite-plus/test";
import type { HmrContext } from "vite";
import { reloadOnServerChange } from "./reload.js";

function context(file: string, modules: number, browserFiles: string[], cssDeps: string[] = []) {
  const send = vi.fn();
  const server = {
    hot: { send },
    environments: {
      client: { moduleGraph: { getModulesByFile: (f: string) =>
            browserFiles.includes(f)
              ? new Set([{ id: f, type: "js" }])
              : cssDeps.includes(f)
                ? new Set([{ id: null, type: "asset" }])
                : undefined,
        },
      },
    },
  };
  return { send, ctx: { server, file, modules: Array.from({ length: modules }, () => ({})) } as unknown as HmrContext };
}

describe("reloadOnServerChange", () => {
  test("サーバーだけで使うファイルなら、ページを再読み込みする", () => {
    const { send, ctx } = context("/src/screen.tsx", 1, []);
    expect(reloadOnServerChange(ctx)).toEqual([]);
    expect(send).toHaveBeenCalledWith({ type: "full-reload" });
  });

  test("ブラウザが読んでいるファイルは、Vite の HMR に任せる", () => {
    const { send, ctx } = context("/src/a.island.tsx", 1, ["/src/a.island.tsx"]);
    expect(reloadOnServerChange(ctx)).toBeUndefined();
    expect(send).not.toHaveBeenCalled();
  });

  test("Tailwind が CSS の依存として入れただけのファイルなら、ページを再読み込みする", () => {
    const { send, ctx } = context("/src/screen.tsx", 1, [], ["/src/screen.tsx"]);
    expect(reloadOnServerChange(ctx)).toEqual([]);
    expect(send).toHaveBeenCalledWith({ type: "full-reload" });
  });

  test("どこからも読まれていないファイルは何もしない", () => {
    const { send, ctx } = context("/README.md", 0, []);
    expect(reloadOnServerChange(ctx)).toBeUndefined();
    expect(send).not.toHaveBeenCalled();
  });
});
