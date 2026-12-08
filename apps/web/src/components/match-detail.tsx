"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  api,
  dateLabel,
  getMatchTimeStatus,
  initials,
  levels,
  matchTimeStatusLabels,
  money,
  opponentRequestLabels,
  opponentStatusLabels,
  requestLabels,
  sportInfo,
  timeLabel,
  type HostRequest,
  type JoinRequest,
  type Match,
  type User,
} from "../lib/api";
import { Icon, SportIcon } from "./icons";
import { HostContact, MatchRating, Reputation } from "./match-reputation";
import { ReportMatch } from "./community";
import { useNow } from "../lib/use-now";

export function MatchDetail({
  initial,
  user,
  ownRequest,
  onLogin,
  onChanged,
  onEdit,
}: {
  initial: Match;
  user: User | null;
  ownRequest?: JoinRequest;
  onLogin: () => void;
  onChanged: () => void;
  onEdit: (match: Match) => void;
}) {
  const [match, setMatch] = useState(initial);
  const [statusOverride, setStatus] = useState<JoinRequest["status"]>();
  const status = statusOverride ?? ownRequest?.status;
  const [newWithdrawTime, setNewWithdrawTime] = useState<string | null>(null);
  const [requests, setRequests] = useState<HostRequest[]>([]);
  const [hostContactPhone, setHostContactPhone] = useState<string | null>(
    initial.contactPhone ?? null,
  );
  const [positionId, setPositionId] = useState("");
  const [teamName, setTeamName] = useState("");
  const [challengerPhone, setChallengerPhone] = useState(
    user?.phoneNumber ?? "",
  );
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [shared, setShared] = useState(false);
  const [confirm, setConfirm] = useState<
    "cancelled" | "completed" | "withdraw" | null
  >(null);
  const isHost = match.hostId === user?.id;
  const isOpponent = match.matchType === "opponent";
  const opponentStatus = isOpponent
    ? (match.opponentStatus ?? "looking")
    : null;
  const now = useNow();
  const timeStatus = getMatchTimeStatus(match, now);
  const withdrawTime = newWithdrawTime ?? ownRequest?.withdrawAvailableAt;
  const canWithdraw = isOpponent
    ? status === "pending"
    : !!withdrawTime && new Date(withdrawTime).getTime() <= now;
  const isOpen =
    match.status === "open" && new Date(match.startsAt).getTime() > now;
  const generalSlots =
    match.capacity -
    1 -
    match.positions.reduce((sum, p) => sum + p.quantity, 0);
  const allocatedFilled = match.positions.reduce((sum, p) => sum + p.filled, 0);
  const generalLeft = Math.max(
    0,
    generalSlots - (match.playerCount - 1 - allocatedFilled),
  );
  useEffect(() => {
    if (!isHost) return;
    let active = true;
    api<HostRequest[]>(`/matches/${initial.id}/requests`)
      .then((data) => {
        if (active) setRequests(data);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    if (isOpponent && !initial.contactPhone) {
      api<{ phoneNumber: string | null }>(`/matches/${initial.id}/contact`)
        .then((data) => {
          if (active && data.phoneNumber) setHostContactPhone(data.phoneNumber);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [initial.id, initial.contactPhone, isHost, isOpponent]);

  async function action(
    path: string,
    method: string,
    body?: unknown,
    nextStatus?: typeof status,
  ) {
    setBusy(true);
    setError("");
    try {
      const result = await api<{ withdrawAvailableAt?: string }>(path, {
        method,
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      setMatch(await api<Match>(`/matches/${match.id}`));
      if (isHost)
        setRequests(await api<HostRequest[]>(`/matches/${match.id}/requests`));
      if (nextStatus) {
        if (nextStatus === "pending")
          setNewWithdrawTime(result.withdrawAvailableAt ?? null);
        setStatus(nextStatus);
      }
      setConfirm(null);
      onChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thực hiện được thao tác.",
      );
    } finally {
      setBusy(false);
    }
  }
  const info = sportInfo(isOpponent ? "football" : match.sport);
  const sharePath = isOpponent
    ? `/tim-doi-thu?match=${match.id}`
    : `/?match=${match.id}`;
  return (
    <div className="detail">
      <div className="share-line">
        <button
          type="button"
          className="text-button inline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(
                `${window.location.origin}${sharePath}`,
              );
              setError("");
              setShared(true);
            } catch {
              setError(
                "Không sao chép được. Liên kết kèo: " +
                  `${window.location.origin}${sharePath}`,
              );
            }
          }}
        >
          <Icon name="external" size={15} />
          {shared ? "Đã sao chép liên kết" : "Chia sẻ kèo"}
        </button>
      </div>
      <div className={`detail-banner ${info.color}`}>
        <SportIcon sport={isOpponent ? "football" : match.sport} size={58} />
        <div>
          <span className="sport-label">
            {isOpponent ? "Đội đấu đội · Bóng đá" : info.name}
          </span>
          <p>
            {levels[match.level]}
            {match.pitchSize && ` · Sân ${match.pitchSize} người`}
          </p>
        </div>
        <div className="detail-badges">
          <span
            className={`badge ${
              timeStatus === "upcoming" || timeStatus === "ongoing"
                ? "light"
                : ""
            }`}
          >
            {matchTimeStatusLabels[timeStatus]}
          </span>
          {isOpponent && opponentStatus ? (
            <span
              className={`badge ${
                opponentStatus === "looking" ? "light" : "matched"
              }`}
            >
              {opponentStatusLabels[opponentStatus]}
            </span>
          ) : (
            timeStatus === "upcoming" && (
              <span className="badge light">
                {match.spotsLeft ? `Còn ${match.spotsLeft} chỗ` : "Đã đủ người"}
              </span>
            )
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
                {match.playerCount}/{match.capacity} người
                <small>Đã bao gồm chủ kèo</small>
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
            <Link href={`/users/${match.host.id}`} className="profile-inline-link">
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
                  className="profile-inline-link"
                >
                  {match.selectedOpponent.name}
                </Link>
              </small>
            </span>
          </div>
        </section>
      )}
      {!isOpponent && !!match.positions.length && (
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
      {!isOpponent && (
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
                  <Link href={`/users/${p.id}`} className="profile-inline-link">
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
        <p className="error" role="alert">
          {error}
        </p>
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
                onClick={() =>
                  onEdit({
                    ...match,
                    contactPhone: hostContactPhone ?? match.contactPhone,
                  })
                }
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
                <strong>
                  {isOpponent && r.teamName
                    ? `${r.teamName} (${r.user.name})`
                    : r.user.name}
                </strong>
                <Link
                  href={`/users/${r.user.id}`}
                  className="profile-inline-link small-link"
                >
                  Xem hồ sơ
                </Link>
                <Reputation user={r.user} />
                <small>
                  {isOpponent
                    ? opponentRequestLabels[r.status]
                    : `${r.position?.name ?? "Vị trí tự do"} · ${requestLabels[r.status]}`}
                </small>
                {r.contactPhone && (
                  <small>
                    Liên hệ:{" "}
                    <a href={`tel:${r.contactPhone}`}>{r.contactPhone}</a>
                  </small>
                )}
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
                        action(`/matches/${match.id}/requests/${r.id}`, "PATCH", {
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
                        action(`/matches/${match.id}/requests/${r.id}`, "PATCH", {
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
              Đã gửi yêu cầu đấu. Đang chờ chủ kèo chọn đối thủ.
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
              action(
                `/matches/${match.id}/requests`,
                "POST",
                {
                  teamName: teamName.trim() || user.name,
                  ...(challengerPhone.trim()
                    ? { contactPhone: challengerPhone.trim() }
                    : {}),
                  message: note,
                },
                "pending",
              );
            }}
          >
            <h3>
              {status === "rejected"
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
                type="tel"
                value={challengerPhone}
                onChange={(e) => setChallengerPhone(e.target.value)}
                maxLength={20}
                placeholder="09xxxxxxxx"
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
      ) : (status === "accepted" && isOpen) ||
        (status === "pending" && match.status === "open") ? (
        <div className="join-panel">
          <div className="notice success">
            <Icon name="check" />
            {status === "accepted"
              ? "Bạn đã có suất. Hẹn gặp bạn trên sân!"
              : "Đã gửi yêu cầu. Đang chờ chủ kèo duyệt."}
          </div>
          <button
            type="button"
            className="text-button danger"
            disabled={busy || (status === "pending" && !canWithdraw)}
            onClick={() => setConfirm("withdraw")}
          >
            {status === "accepted" ? "Rời kèo" : "Rút yêu cầu"}
          </button>
          {status === "pending" && !canWithdraw && (
            <p className="field-help">
              {withdrawTime
                ? `Có thể rút từ ${timeLabel(withdrawTime)}, ${dateLabel(withdrawTime)} nếu chủ kèo chưa phản hồi.`
                : "Có thể rút yêu cầu sau 60 phút nếu chủ kèo chưa phản hồi."}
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
            action(
              `/matches/${match.id}/requests`,
              "POST",
              { ...(positionId ? { positionId } : {}), message: note },
              "pending",
            );
          }}
        >
          <h3>
            {status === "rejected"
              ? "Gửi lại lời mời tham gia"
              : "Một suất dành cho bạn"}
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
            Chủ kèo sẽ duyệt yêu cầu. Bạn có thể có tối đa 3 yêu cầu đang chờ.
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
                : "Bạn muốn rút khỏi kèo này?"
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
                  ? action(
                      `/matches/${match.id}/requests/me`,
                      "DELETE",
                      undefined,
                      "cancelled",
                    )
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
