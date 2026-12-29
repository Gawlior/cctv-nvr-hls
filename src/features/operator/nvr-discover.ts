import { postJson } from "@/lib/api-client";

export type DiscoverStreamType = "sub" | "main";

export interface DiscoveredCamera {
  channel: number;
  streamType: DiscoverStreamType;
  suggestedName: string;
  rtspUrlMasked: string;
  tracks: string[];
  alreadyRegistered: boolean;
}

export interface NvrDiscoverResult {
  reachable: boolean;
  authenticated: boolean;
  statusCode: number | null;
  statusText: string;
  message: string;
  checkedChannels: number;
  found: DiscoveredCamera[];
  durationMs: number;
}

export async function discoverNvrCameras(
  nvrId: string,
  maxChannels: number,
  streamType: DiscoverStreamType,
): Promise<NvrDiscoverResult> {
  return postJson<NvrDiscoverResult>("/api/nvrs/discover", {
    nvrId,
    maxChannels,
    streamType,
  });
}
