"use client";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "../lib/api";

const eventLabels = {
  accepted: "Bạn đã có suất",
  rejected: "Yêu cầu tham gia bị từ chối",
  cancelled: "Kèo đã hủy",
  rescheduled: "Kèo đã đổi giờ",
  moderated: "Kèo đã bị quản trị viên ẩn",
};

type Notice = {
  id: string;
  event: keyof typeof eventLabels;
  title: string;
  matchId: string;
  readAt: string | null;
};
type Report = { id: string; title: string; reason: string };

export function CommunityPanel({ moderator }: { moderator: boolean }) {
  const [notices, setNotices] = useState<Notice[]>();
  const [reports, setReports] = useState<Report[]>();
  const [error, setError] = useState("");
  const [reviewing, setReviewing] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const showError = () => {
      if (!controller.signal.aborted)
        setError("Không tải được dữ liệu. Vui lòng mở lại hồ sơ.");
    };
    api<Notice[]>("/notifications", { signal: controller.signal })
      .then(setNotices)
      .catch(showError);
    if (moderator)
      api<Report[]>("/moderation/reports", { signal: controller.signal })
        .then(setReports)
        .catch(showError);
    return () => controller.abort();
  }, [moderator]);

  async function markRead(id: string) {
    try {
      await api(`/notifications/${id}/read`, { method: "PATCH" });
      setNotices((current) =>
        current?.map((notice) =>
          notice.id === id
            ? { ...notice, readAt: new Date().toISOString() }
            : notice,
        ),
      );
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function review(id: string, status: "dismissed" | "hidden") {
    setReviewing(id);
    setError("");
    try {
      await api(`/moderation/reports/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setReports((current) => current?.filter((report) => report.id !== id));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setReviewing("");
    }
  }

  return (
    <section
      className="profile-form form-stack"
      aria-label="Hoạt động cộng đồng"
    >
      <h2>Thông báo</h2>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {notices?.length === 0 && <p>Chưa có thông báo.</p>}
      {notices?.map((notice) => (
        <div className="confirm-panel" key={notice.id}>
          <strong>{eventLabels[notice.event]}</strong>
          {notice.event === "moderated" ? (
            <p>{notice.title}</p>
          ) : (
            <p>
              <a href={`/?match=${notice.matchId}`}>{notice.title}</a>
            </p>
          )}
          {!notice.readAt && (
            <button
              type="button"
              className="text-button"
              onClick={() => markRead(notice.id)}
            >
              Đánh dấu đã đọc
            </button>
          )}
        </div>
      ))}
      {moderator && (
        <>
          <h2>Báo cáo cần xử lý</h2>
          {reports?.length === 0 && <p>Chưa có báo cáo cần xử lý.</p>}
          {reports?.map((report) => (
            <div className="confirm-panel" key={report.id}>
              <strong>{report.title}</strong>
              <p>{report.reason}</p>
              <div>
                <button
                  type="button"
                  className="button"
                  disabled={!!reviewing}
                  onClick={() => review(report.id, "dismissed")}
                >
                  Bỏ qua
                </button>
                <button
                  type="button"
                  className="button"
                  disabled={!!reviewing}
                  onClick={() => review(report.id, "hidden")}
                >
                  Ẩn kèo
                </button>
              </div>
            </div>
          ))}
        </>
      )}
    </section>
  );
}

export function ReportMatch({ matchId }: { matchId: string }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = JSON.stringify(
      Object.fromEntries(new FormData(event.currentTarget)),
    );
    setBusy(true);
    setError("");
    try {
      await api(`/matches/${matchId}/report`, { method: "POST", body });
      setStatus("Đã gửi báo cáo cho quản trị viên.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details>
      <summary>Báo cáo kèo</summary>
      {status ? (
        <p role="status">{status}</p>
      ) : (
        <form className="form-stack" onSubmit={submit}>
          <label>
            Lý do báo cáo
            <textarea name="reason" required minLength={5} maxLength={500} />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="button" disabled={busy}>
            Gửi báo cáo
          </button>
        </form>
      )}
    </details>
  );
}
