import { prisma } from "@/lib/prisma";

export interface PublicCameraRef {
  id: string;
  isPublic: boolean;
  isActive: boolean;
}

/**
 * Resolve a camera for public stream/thumbnail routes.
 * Returns null when the camera does not exist, is private, or is inactive.
 */
export async function findPublicActiveCamera(id: string): Promise<PublicCameraRef | null> {
  if (typeof id !== "string" || id.trim().length === 0) return null;
  const camera = await prisma.camera.findUnique({
    where: { id },
    select: { id: true, isPublic: true, isActive: true },
  });
  if (!camera || !camera.isPublic || !camera.isActive) return null;
  return camera;
}
