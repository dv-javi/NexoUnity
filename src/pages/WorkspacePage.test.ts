import { describe, expect, it } from "vitest";
import { segments } from "@/pages/WorkspacePage";

describe("segments", () => {
  it("groups consecutive tool lines between Markdown", () => {
    const s = segments("Miro primero.\n\n› Bash · ls\n\n› Bash · wc -l\n\nHecho: **2** archivos.");
    expect(s).toEqual([{ md: "Miro primero.\n" }, { tools: ["Bash · ls", "Bash · wc -l"] }, { md: "Hecho: **2** archivos." }]);
  });
});
