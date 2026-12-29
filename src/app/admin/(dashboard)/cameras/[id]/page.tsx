import { AdminPageHeader } from "@/components/operator/AdminPageHeader";
import { CameraForm } from "@/features/operator/CameraForm";

export default function EditCameraPage({ params }: { params: { id: string } }) {
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Edit Kamera"
        description="Perbarui informasi kamera, pemetaan channel NVR, dan pengaturan publikasi."
        breadcrumb={[
          { label: "Dashboard", href: "/admin" },
          { label: "Kamera", href: "/admin/cameras" },
          { label: "Edit Kamera" },
        ]}
      />
      <CameraForm mode="edit" cameraId={params.id} />
    </div>
  );
}
