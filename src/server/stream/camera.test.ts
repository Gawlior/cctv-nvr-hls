import { beforeEach, describe, expect, it, vi } from "vitest";

const { findFirst } = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { camera: { findFirst } } }));

import {
  findPublicActiveCamera,
  findPublicCameraByIdOrSlug,
} from "@/server/stream/camera";

describe("findPublicCameraByIdOrSlug", () => {
  beforeEach(() => findFirst.mockReset());

  it("resolves public active camera by id or slug", async () => {
    const cam = { id: "c1", name: "S4 Pasar Sayur", slug: "s4-pasar-sayur", isPublic: true, isActive: true };
    findFirst.mockResolvedValue(cam);

    await expect(findPublicCameraByIdOrSlug("s4-pasar-sayur")).resolves.toEqual(cam);
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        OR: [{ id: "s4-pasar-sayur" }, { slug: "s4-pasar-sayur" }],
        isPublic: true,
        isActive: true,
      },
      select: { id: true, name: true, slug: true, isPublic: true, isActive: true },
    });
  });

  it("returns null for empty identifier without querying", async () => {
    await expect(findPublicCameraByIdOrSlug("  ")).resolves.toBeNull();
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("keeps findPublicActiveCamera alias compatible", async () => {
    findFirst.mockResolvedValue(null);
    await expect(findPublicActiveCamera("missing")).resolves.toBeNull();
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { OR: [{ id: "missing" }, { slug: "missing" }], isPublic: true, isActive: true },
      }),
    );
  });
});
