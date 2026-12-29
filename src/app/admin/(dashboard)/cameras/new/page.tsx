import { AdminPageHeader } from "@/components/operator/AdminPageHeader";
import { CameraForm } from "@/features/operator/CameraForm";

export default function NewCameraPage() {
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Tambah Kamera"
        description="Daftarkan kamera baru, petakan ke channel NVR, dan atur visibilitasnya di portal publik."
        breadcrumb={[
          { label: "Dashboard", href: "/admin" },
          { label: "Kamera", href: "/admin/cameras" },
          { label: "Tambah Kamera" },
        ]}
      />
      <CameraForm mode="create" />
    </div>
  );
}
