import { describe, it, expect } from "vitest";
import { cn, formatBytes, formatTokens, truncate } from "@/lib/utils";

describe("cn", () => {
  it("merges class names", () => {
    expect(cn("a", "b")).toBe("a b");
  });

  it("resolves tailwind conflicts", () => {
    expect(cn("px-2", "px-4")).toBe("px-4");
  });
});

describe("formatBytes", () => {
  it("formats bytes", () => expect(formatBytes(500)).toBe("500 B"));
  it("formats KB", () => expect(formatBytes(2048)).toBe("2.0 KB"));
  it("formats MB", () => expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB"));
});

describe("formatTokens", () => {
  it("formats small numbers", () => expect(formatTokens(500)).toBe("500"));
  it("formats thousands", () => expect(formatTokens(1500)).toBe("1.5k"));
  it("formats millions", () => expect(formatTokens(2_500_000)).toBe("2.50M"));
});

describe("truncate", () => {
  it("leaves short strings alone", () => expect(truncate("hi", 10)).toBe("hi"));
  it("truncates long strings", () => expect(truncate("hello world", 7)).toBe("hello …"));
});
