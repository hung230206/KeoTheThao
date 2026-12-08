"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  api,
  dateLabel,
  initials,
  levels,
  money,
  opponentRequestLabels,
  opponentStatusLabels,
  requestLabels,
  timeLabel,
  type HostRequest,
  type JoinRequest,
  type Match,
  type OwnJoinRequest,
  type User,
} from "../lib/api";
import {
  getAcceptedCount,
  getMatchTimeBoundaries,
  getMatchTimeStatus,
  getRecruitmentCount,
  matchTimeStatusLabels,
  validateVietnamPhone,
} from "../lib/match-time";
import { Icon, FootballIcon } from "./icons";
import { HostContact, MatchRating, Reputation } from "./match-reputation";
import { ReportMatch } from "./community";
import { useNow } from "../lib/use-now";

export function MatchDetail({
  initial,
  user,
  ownRequest,
  shareBasePath,
  onLogin,
  onChanged,
  onEdit,
}: {
  initial: Match;
  user: User | null;
  ownRequest?: JoinRequest;
  shareBasePath?: string;
  onLogin: () => void;
  onChanged: () => void;
  onEdit: (match: Match) => void;
}) {
  const [match, setMatch] = useState(initial);
  const [ownDetail, setOwnDetail] = useState<OwnJoinRequest | null>(null);
  const [statusOverride, setStatus] = useState<JoinRequest["status"]>();
  const status = statusOverride ?? ownDetail?.status ?? ownRequest?.status;
  const [requests, setRequests] = useState<HostRequest[]>([]);
  const [hostContactPhone, setHostContactPhone] = useState<string | null>(null);
  const [positionId, setPositionId] = useState("");
  const [teamName, setTeamName] = useState("");
  const [note, setNote] = useState("");
  const [contactPhone, setContactPhone] = useState(user?.phoneNumber ?? "");
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [shared, setShared] = useState(false);
  const [confirm, setConfirm] = useState<
    "cancelled" | "completed" | "withdraw" | null
  >(null);
  const isHost = match.hostId === user?.id;
  const teammate = match.matchType === "teammate";
  const isOpponent = match.matchType === "opponent";
  const opponentStatus = isOpponent
    ? (match.opponentStatus ?? "looking")
    : null;
  const requestBase = isOpponent
    ? `/matches/${match.id}/opponent-requests`
    : `/matches/${match.id}/requests`;
  const now = useNow(getMatchTimeBoundaries(match));
  const timeStatus = getMatchTimeStatus(match, now);
  const isOpen =
    match.status === "open" && new Date(match.startsAt).getTime() > now;
  const recruitmentCount = getRecruitmentCount(match);
  const acceptedCount = getAcceptedCount(match);
  const generalSlots =
    recruitmentCount - match.positions.reduce((sum, p) => sum + p.quantity, 0);
  const allocatedFilled = match.positions.reduce((sum, p) => sum + p.filled, 0);
  const generalLeft = Math.max(
    0,
    generalSlots - (acceptedCount - allocatedFilled),
  );
  const baseSharePath =
    shareBasePath ?? (teammate ? "/tim-dong-doi" : "/tim-doi-thu");

  const syncDetail = useCallback(async () => {
    const fresh = await api<Match>(`/matches/${initial.id}`);
    setMatch(fresh);
    const reqPath =
      fresh.matchType === "opponent"
        ? `/matches/${initial.id}/opponent-requests`
        : `/matches/${initial.id}/requests`;
    if (isHost) {
      setRequests(await api<HostRequest[]>(reqPath));
    } else if (user) {
      try {
        const mineReq = await api<OwnJoinRequest>(`${reqPath}/me`);
        setOwnDetail(mineReq);
        setStatus(mineReq.status);
        if (!phoneTouched && mineReq.contactPhone) {
          setContactPhone(mineReq.contactPhone);
        }
      } catch {
        setOwnDetail(null);
      }
    }
  }, [initial.id, isHost, user, phoneTouched]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const reqPath =
      initial.matchType === "opponent"
        ? `/matches/${initial.id}/opponent-requests`
        : `/matches/${initial.id}/requests`;
    async function load() {
      if (isHost) {
        try {
          const data = await api<HostRequest[]>(reqPath);
          if (active) setRequests(data);
        } catch (err) {
          if (active)
            setError(
              err instanceof Error
                ? err.message
                : "Không tải được danh sách yêu cầu.",
            );
        }
        if (initial.matchType === "opponent") {
          try {
            const contact = await api<{ phoneNumber: string | null }>(
              `/matches/${initial.id}/contact`,
            );
            if (active && contact.phoneNumber)
              setHostContactPhone(contact.phoneNumber);
          } catch {
            // Ignore contact fetch failure.
          }
        }
      } else {
        try {
          const data = await api<OwnJoinRequest>(`${reqPath}/me`);
          if (active) {
            setOwnDetail(data);
            setStatus(data.status);
            if (data.contactPhone) setContactPhone(data.contactPhone);
          }
        } catch {
          // 404 when the user has not submitted a request yet.
        }
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [initial.id, initial.matchType, isHost, user]);

  async function action(
    path: string,
    method: string,
    body?: unknown,
    nextStatus?: typeof status,
  ) {
    setBusy(true);
    setError("");
    try {
      const result = await api<Partial<OwnJoinRequest>>(path, {
        method,
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      await syncDetail();
      if (nextStatus) {
        setStatus(nextStatus);
        if (
          result?.contactPhone !== undefined &&
          result.contactPhone !== null
        ) {
          setOwnDetail((current) =>
            current
              ? {
                  ...current,
                  status: nextStatus,
                  contactPhone: result.contactPhone ?? null,
                }
              : (result as OwnJoinRequest),
          );
        }
      }
      setConfirm(null);
      onChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thực hiện được thao tác.",
      );
      try {
        await syncDetail();
      } catch {
        // Ignore follow-up sync failure so original error remains visible.
      }
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  const badgeTone =
    timeStatus === "upcoming"
      ? "light"
      : timeStatus === "ongoing"
        ? "ongoing"
        : timeStatus === "cancelled"
          ? "cancelled"
          : "neutral";

  return (
    <div className="detail">
      <div className="share-line">
        <button
          type="button"
          className="text-button inline"
          onClick={async () => {
            const shareUrl = `${window.location.origin}${baseSharePath}?match=${match.id}`;
            try {
              await navigator.clipboard.writeText(shareUrl);
              setError("");
              setShared(true);
            } catch {
              setError("Không sao chép được. Liên kết kèo: " + shareUrl);
            }
          }}
        >
          <Icon name="external" size={15} />
          {shared ? "Đã sao chép liên kết" : "Chia sẻ kèo"}
        </button>
      </div>
      <div className="detail-banner green">
        <FootballIcon size={58} />
        <div>
          <span className="sport-label">
            {isOpponent ? "Đội đấu đội · Bóng đá" : "Bóng đá"}
          </span>
          <p>
            {levels[match.level]}
            {match.pitchSize && ` · Sân ${match.pitchSize} người`}
          </p>
        </div>
        <div className="detail-badges">
          <span className={`badge ${badgeTone}`}>
            {matchTimeStatusLabels[timeStatus]}
          </span>
          {isOpponent && opponentStatus && (
            <span
              className={`badge ${
                opponentStatus === "looking" ? "light" : "matched"
              }`}
            >
              {opponentStatusLabels[opponentStatus]}
            </span>
          )}
        </div>
      </div>
      <div className="detail-facts">
        <div>
          <Icon name="calendar" />
          <span>
            {dateLabel(match.startsAt)}
            <small>
              {timeLabel(match.startsAt)} · {match.durationMinutes} phút · Giờ
              Việt Nam
            </small>
          </span>
        </div>
        <div>
          <Icon name="pin" />
          <span>
            {match.venue}
            <small>
              {match.address}, {match.district}, {match.city}
            </small>
          </span>
        </div>
        {isOpponent ? (
          <>
            <div>
              <Icon name="users" />
              <span>
                Đội đấu đội · Sân {match.pitchSize ?? 5} người
                <small>{levels[match.level]}</small>
              </span>
            </div>
            <div>
              <Icon name="bolt" />
              <span>
                {opponentStatus ? opponentStatusLabels[opponentStatus] : ""}
                <small>
                  {match.selectedOpponent
                    ? `Đã chốt với ${match.selectedOpponent.teamName}`
                    : "Chủ kèo sẽ chọn 1 đội từ danh sách yêu cầu"}
                </small>
              </span>
            </div>
          </>
        ) : (
          <>
            <div>
              <Icon name="users" />
              <span>
                {match.spotsLeft > 0
                  ? `Còn tuyển ${match.spotsLeft} / ${recruitmentCount} người`
                  : `Đã đủ ${recruitmentCount} người tuyển thêm`}
                <small>
                  Đã duyệt {acceptedCount}/{recruitmentCount} · Tổng{" "}
                  {match.playerCount} người (gồm chủ kèo)
                </small>
              </span>
            </div>
            <div>
              <Icon name="bolt" />
              <span>
                {money(match.fee)}
                <small>Chi phí dự kiến mỗi người, trả tại sân</small>
              </span>
            </div>
          </>
        )}
      </div>
      <section className="detail-section">
        <h3>{isOpponent ? "Ghi chú từ đội chủ kèo" : "Lời nhắn từ chủ kèo"}</h3>
        <p className="description">
          {match.description || "Cùng ra sân và có một buổi chơi thật vui!"}
        </p>
        <div className="host-line">
          <span className="avatar">{initials(match.host.name)}</span>
          <span>
            <Link
              href={`/users/${match.host.id}`}
              className="host-profile-link"
            >
              <strong>{match.host.name}</strong>
            </Link>
            <small>Chủ kèo · {match.host.city}</small>
            <Reputation user={match.host} />
          </span>
          {user && !isHost && (
            <HostContact key={match.id + user.id} matchId={match.id} />
          )}
          {isHost && isOpponent && hostContactPhone && (
            <div className="host-phone-display">
              <small>SĐT liên hệ kèo</small>
              <strong>{hostContactPhone}</strong>
            </div>
          )}
        </div>
      </section>
      {isOpponent && match.selectedOpponent && (
        <section className="detail-section">
          <h3>Đối thủ đã chọn</h3>
          <div className="host-line">
            <span className="avatar small">
              {initials(match.selectedOpponent.teamName)}
            </span>
            <span>
              <strong>{match.selectedOpponent.teamName}</strong>
              <small>
                Đại diện:{" "}
                <Link
                  href={`/users/${match.selectedOpponent.id}`}
                  className="host-profile-link"
                >
                  {match.selectedOpponent.name}
                </Link>
              </small>
            </span>
          </div>
        </section>
      )}
      {teammate && !!match.positions.length && (
        <section className="detail-section">
          <h3>Đội hình đang tìm</h3>
          <div className="position-tags">
            {match.positions.map((p) => (
              <span className="position-tag" key={p.id}>
                {p.name}
                <strong>
                  {p.filled}/{p.quantity}
                </strong>
              </span>
            ))}
          </div>
        </section>
      )}
      {teammate && (
        <section className="detail-section">
          <h3>
            Đồng đội đã có mặt{" "}
            <span className="muted">({match.playerCount})</span>
          </h3>
          <div className="roster">
            {match.participants.map((p) => (
              <div key={p.id}>
                <span className="avatar small">{initials(p.name)}</span>
                <span>
                  <Link href={`/users/${p.id}`} className="host-profile-link">
                    {p.name}
                  </Link>
                  {p.id === match.hostId && <small>Chủ kèo</small>}
                  {p.id !== match.hostId && <Reputation user={p} />}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
      {user &&
        match.status === "completed" &&
        match.participants.some((p) => p.id === user.id) &&
        match.participants.length > 1 && (
          <MatchRating
            key={match.id + user.id}
            matchId={match.id}
            teammates={match.participants.filter((p) => p.id !== user.id)}
            onRated={() => {
              api<Match>(`/matches/${match.id}`)
                .then(setMatch)
                .catch(() => {});
              onChanged();
            }}
          />
        )}
      {error && (
        <div className="error error-row" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="text-button"
            disabled={busy}
            onClick={() => {
              setError("");
              void syncDetail();
            }}
          >
            Làm mới
          </button>
        </div>
      )}
      {isHost ? (
        <section className="detail-section host-management">
          <div className="section-title">
            <h3>
              {isOpponent ? "Đội gửi yêu cầu đấu" : "Yêu cầu tham gia"}{" "}
              <span className="count">
                {requests.filter((r) => r.status === "pending").length}
              </span>
            </h3>
            {isOpen && (
              <button
                type="button"
                className="text-button inline"
                onClick={() => onEdit(match)}
              >
                <Icon name="edit" size={16} />
                Sửa kèo
              </button>
            )}
          </div>
          {!requests.length && (
            <p className="muted">
              {isOpponent
                ? "Chưa có đội nào gửi yêu cầu đấu. Chia sẻ kèo để sớm tìm được đối thủ nhé."
                : "Chưa có yêu cầu tham gia. Chia sẻ kèo để tìm thêm đồng đội nhé."}
            </p>
          )}
          {requests.map((r) => (
            <div className="request-row" key={r.id}>
              <span className="avatar small">
                {initials(r.teamName || r.user.name)}
              </span>
              <div className="request-content">
                <Link
                  href={`/users/${r.user.id}`}
                  className="host-profile-link"
                >
                  <strong>
                    {isOpponent && r.teamName
                      ? `${r.teamName} (${r.user.name})`
                      : r.user.name}
                  </strong>
                </Link>
                <Reputation user={r.user} />
                <small>
                  {isOpponent
                    ? opponentRequestLabels[r.status]
                    : `${r.position?.name ?? "Vị trí tự do"} · ${requestLabels[r.status]}`}
                </small>
                <div className="request-contact">
                  <span>Liên hệ: </span>
                  {r.contactPhone ? (
                    <a
                      href={`tel:${r.contactPhone}`}
                      className="request-phone-link"
                    >
                      {r.contactPhone}
                    </a>
                  ) : (
                    <span className="muted">Chưa có số liên hệ</span>
                  )}
                </div>
                {r.message && <p>{r.message}</p>}
              </div>
              {r.status === "pending" &&
                isOpen &&
                (!isOpponent || opponentStatus === "looking") && (
                  <div className="request-actions">
                    <button
                      type="button"
                      className="button small-button"
                      disabled={busy}
                      onClick={() =>
                        action(`${requestBase}/${r.id}`, "PATCH", {
                          status: "rejected",
                        })
                      }
                    >
                      Từ chối
                    </button>
                    <button
                      type="button"
                      className="button primary small-button"
                      disabled={busy}
                      onClick={() =>
                        action(`${requestBase}/${r.id}`, "PATCH", {
                          status: "accepted",
                        })
                      }
                    >
                      {isOpponent ? "Chọn đối thủ" : "Duyệt"}
                    </button>
                  </div>
                )}
            </div>
          ))}
          {match.status === "open" && (
            <div className="manage-footer">
              <button
                type="button"
                className="text-button danger"
                disabled={busy}
                onClick={() => setConfirm("cancelled")}
              >
                Hủy kèo
              </button>
              {!isOpen && (
                <button
                  type="button"
                  className="button primary"
                  disabled={busy}
                  onClick={() => setConfirm("completed")}
                >
                  Đánh dấu hoàn thành
                </button>
              )}
            </div>
          )}
        </section>
      ) : !user ? (
        <div className="join-panel">
          <p>
            {isOpponent
              ? "Đăng nhập để gửi yêu cầu đấu với đội chủ kèo."
              : "Đăng nhập để gửi lời chào và xin một suất trên sân."}
          </p>
          <button
            type="button"
            className="button primary full"
            onClick={onLogin}
          >
            {isOpponent ? "Đăng nhập để gửi yêu cầu đấu" : "Đăng nhập để tham gia"}
            <Icon name="arrow" size={18} />
          </button>
        </div>
      ) : isOpponent ? (
        status === "accepted" ? (
          <div className="join-panel">
            <div className="notice success">
              <Icon name="check" />
              Đội của bạn đã được chọn làm đối thủ! Hẹn gặp trên sân.
            </div>
          </div>
        ) : status === "pending" &&
          match.status === "open" &&
          opponentStatus === "looking" ? (
          <div className="join-panel">
            <div className="notice success">
              <Icon name="check" />
              <span>
                Đã gửi yêu cầu đấu. Đang chờ chủ kèo chọn đối thủ.
                {ownDetail?.contactPhone && (
                  <small>Số liên hệ đã gửi: {ownDetail.contactPhone}</small>
                )}
              </span>
            </div>
            <button
              type="button"
              className="text-button danger"
              disabled={busy}
              onClick={() => setConfirm("withdraw")}
            >
              Rút yêu cầu đấu
            </button>
          </div>
        ) : !isOpen ? (
          <div className="notice">
            Kèo đã đóng hoặc đã bắt đầu. Hẹn đội bạn ở trận tiếp theo!
          </div>
        ) : opponentStatus === "matched" ? (
          <div className="notice">
            Kèo này đã chọn đối thủ. Bạn có thể tìm kèo khác ở trang Tìm đối thủ.
          </div>
        ) : (
          <form
            className="join-panel form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              const normalized = validateVietnamPhone(contactPhone);
              if (!normalized) {
                setError(
                  "Vui lòng nhập số điện thoại liên hệ Việt Nam hợp lệ (VD: 09xxxxxxxx).",
                );
                return;
              }
              void action(
                requestBase,
                "POST",
                {
                  teamName: teamName.trim() || user.name,
                  contactPhone: normalized,
                  message: note,
                },
                "pending",
              );
            }}
          >
            <h3>
              {status === "rejected" || status === "cancelled"
                ? "Gửi lại yêu cầu đấu"
                : "Gửi yêu cầu đấu"}
            </h3>
            <label>
              Tên đội của bạn
              <input
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                minLength={2}
                maxLength={80}
                placeholder="VD: FC Tây Đô"
                required
              />
            </label>
            <label>
              Số điện thoại liên hệ của đội
              <input
                name="contactPhone"
                type="tel"
                autoComplete="tel"
                placeholder="09xxxxxxxx"
                value={contactPhone}
                onChange={(e) => {
                  setPhoneTouched(true);
                  setContactPhone(e.target.value);
                }}
                maxLength={20}
                required
              />
            </label>
            <label>
              Lời nhắn cho đội chủ kèo (tùy chọn)
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                rows={2}
                placeholder="Trình độ đội, màu áo, lưu ý giờ giấc…"
              />
            </label>
            <button className="button primary full" disabled={busy}>
              {busy ? "Đang gửi…" : "Gửi yêu cầu đấu"}
              <Icon name="arrow" size={18} />
            </button>
            <p className="field-help">
              Khi chủ kèo chọn đội của bạn, kèo sẽ được ghép ngay mà không cần
              xác nhận thêm.
            </p>
          </form>
        )
      ) : (status === "accepted" && isOpen) || status === "pending" ? (
        <div className="join-panel">
          <div className="notice success">
            <Icon name="check" />
            <span>
              {status === "accepted"
                ? "Bạn đã có suất. Hẹn gặp bạn trên sân!"
                : "Đã gửi yêu cầu. Đang chờ chủ kèo duyệt."}
              {ownDetail?.contactPhone && (
                <small>Số liên hệ đã gửi: {ownDetail.contactPhone}</small>
              )}
            </span>
          </div>
          <button
            type="button"
            className="text-button danger"
            disabled={busy}
            onClick={() => setConfirm("withdraw")}
          >
            {status === "accepted" ? "Rời kèo" : "Rút yêu cầu"}
          </button>
          {status === "pending" && (
            <p className="field-help">
              Bạn có thể rút yêu cầu bất kỳ lúc nào khi chủ kèo chưa duyệt.
            </p>
          )}
        </div>
      ) : !isOpen ? (
        <div className="notice">
          Kèo đã đóng hoặc đã bắt đầu. Hẹn bạn ở trận tiếp theo!
        </div>
      ) : match.spotsLeft <= 0 ? (
        <div className="notice">
          Kèo đã đủ người. Bạn có thể quay lại khi có người rời kèo.
        </div>
      ) : (
        <form
          className="join-panel form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            const normalized = validateVietnamPhone(contactPhone);
            if (!normalized) {
              setError(
                "Vui lòng nhập số điện thoại liên hệ Việt Nam hợp lệ (VD: 09xxxxxxxx).",
              );
              return;
            }
            void action(
              requestBase,
              "POST",
              {
                ...(positionId ? { positionId } : {}),
                message: note,
                contactPhone: normalized,
              },
              "pending",
            );
          }}
        >
          <h3>
            {status === "rejected" || status === "cancelled"
              ? "Gửi lại yêu cầu tham gia"
              : "Xin tham gia kèo"}
          </h3>
          {!!match.positions.length && (
            <label>
              Vị trí muốn chơi
              <select
                value={positionId}
                onChange={(e) => setPositionId(e.target.value)}
                required={!generalLeft}
              >
                <option value="" disabled={!generalLeft}>
                  {generalLeft
                    ? `Vị trí tự do (${generalLeft} chỗ)`
                    : "Chọn vị trí đang tuyển"}
                </option>
                {match.positions.map((p) => (
                  <option
                    key={p.id}
                    value={p.id}
                    disabled={p.filled >= p.quantity}
                  >
                    {p.name} · còn {p.quantity - p.filled} chỗ
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Số điện thoại liên hệ
            <input
              name="contactPhone"
              type="tel"
              autoComplete="tel"
              placeholder="09xxxxxxxx"
              value={contactPhone}
              onChange={(e) => {
                setPhoneTouched(true);
                setContactPhone(e.target.value);
              }}
              maxLength={20}
              required
            />
          </label>
          <p className="field-help">
            Chỉ chủ kèo này và bạn xem được số liên hệ trong chi tiết yêu cầu.
          </p>
          <label>
            Lời nhắn (tùy chọn)
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder="Chào đội! Mình thường chơi ở vị trí…"
            />
          </label>
          <button className="button primary full" disabled={busy}>
            {busy ? "Đang gửi…" : "Xin tham gia kèo"}
            <Icon name="arrow" size={18} />
          </button>
          <p className="field-help">
            Chủ kèo sẽ duyệt yêu cầu. Bạn có thể có tối đa 3 yêu cầu đang chờ và
            rút ngay khi cần.
          </p>
        </form>
      )}
      {user && !isHost && <ReportMatch matchId={match.id} />}
      {confirm && (
        <div className="confirm-panel" role="alert">
          <strong>
            {confirm === "withdraw"
              ? isOpponent
                ? "Bạn muốn rút yêu cầu đấu khỏi kèo này?"
                : status === "pending"
                  ? "Bạn muốn rút yêu cầu tham gia này?"
                  : "Bạn muốn rời khỏi kèo này?"
              : confirm === "cancelled"
                ? "Hủy kèo và các yêu cầu đang chờ?"
                : "Xác nhận kèo đã diễn ra?"}
          </strong>
          <div>
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => setConfirm(null)}
            >
              Quay lại
            </button>
            <button
              type="button"
              className="button primary"
              disabled={busy}
              onClick={() =>
                confirm === "withdraw"
                  ? action(`${requestBase}/me`, "DELETE", undefined, "cancelled")
                  : action(`/matches/${match.id}/status`, "PATCH", {
                      status: confirm,
                    })
              }
            >
              {busy ? "Đang xử lý…" : "Xác nhận"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
