import type { Metadata } from "next";
import { AdminLiveView } from "@/features/operator/legacy/live/AdminLiveView";

export const metadata: Metadata = {
  title: "Live CCTV",
};

export default function AdminLivePage() {
  return <AdminLiveView />;
}
