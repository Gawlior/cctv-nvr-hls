import { describe, expect, it } from "vitest";
import {
  normalizeEmail,
  normalizeRole,
  stripEmptyPassword,
  toUserAdmin,
} from "@/server/users/service";

describe("user service", () => {
  it("maps user to admin DTO without password", () => {
    const dto = toUserAdmin({
      id: "u1",
      email: "admin@example.com",
      name: "Administrator",
      role: "admin",
      createdAt: new Date("2026-01-02T03:04:05.000Z"),
      updatedAt: new Date("2026-01-03T03:04:05.000Z"),
      _count: { accessLogs: 4 },
    });
    expect(dto.role).toBe("admin");
    expect(dto._count).toEqual({ accessLogs: 4 });
    expect(dto.createdAt).toBe("2026-01-02T03:04:05.000Z");
    expect("password" in dto).toBe(false);
  });

  it("normalizes email and role", () => {
    expect(normalizeEmail("  Admin@Example.COM ")).toBe("admin@example.com");
    expect(normalizeRole("admin")).toBe("admin");
    expect(normalizeRole("superadmin")).toBe("operator");
  });

  it("strips empty password on update", () => {
    expect(stripEmptyPassword({ name: "A", password: "" })).toEqual({ name: "A" });
    expect(stripEmptyPassword({ name: "A", password: "rahasia123" })).toEqual({
      name: "A",
      password: "rahasia123",
    });
  });
});
