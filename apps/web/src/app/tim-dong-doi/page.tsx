import type { Metadata } from "next";
import { Suspense } from "react";
import { TeammatePage } from "../../components/teammates/teammate-page";

export const metadata: Metadata = {
  title: "Tìm đồng đội bóng đá Cần Thơ | KèoThểThao",
  description:
    "Tìm đồng đội đá bóng sân 5 và sân 7 tại Cần Thơ theo khu vực, thời gian và trình độ.",
};

function TeammatePageFallback() {
  return (
    <main className="main-content" id="main-content">
      <p className="notice">Đang tải trang Tìm đồng đội…</p>
    </main>
  );
}

export default function TimDongDoiPage() {
  return (
    <Suspense fallback={<TeammatePageFallback />}>
      <TeammatePage />
    </Suspense>
  );
}
