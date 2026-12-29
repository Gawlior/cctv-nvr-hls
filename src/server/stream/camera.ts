import { prisma } from "@/lib/prisma";

export interface PublicCameraRef {
  id: string;
  name: string;
  slug: string | null;
  isPublic: boolean;
  isActive: boolean;
}

/**
 * Resolve a camera for public routes by id or custom slug.
 * Returns null when the camera does not exist, is private, or is inactive.
 */
export async function findPublicCameraByIdOrSlug(
  identifier: string,
): Promise<PublicCameraRef | null> {
  if (typeof identifier !== "string" || identifier.trim().length === 0) return null;
  return prisma.camera.findFirst({
    where: {
      OR: [{ id: identifier }, { slug: identifier }],
      isPublic: true,
      isActive: true,
    },
    select: { id: true, name: true, slug: true, isPublic: true, isActive: true },
  });
}

/** Backward-compatible alias used by stream/thumbnail routes. */
export async function findPublicActiveCamera(id: string): Promise<PublicCameraRef | null> {
  return findPublicCameraByIdOrSlug(id);
}
