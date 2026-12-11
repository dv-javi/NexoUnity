import { vi } from "vitest";

// Mock Tauri IPC in test environment
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
}));
