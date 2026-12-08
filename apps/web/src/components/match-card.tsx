import Link from "next/link";
import {
  dateLabel,
  initials,
  levels,
  money,
  timeLabel,
  type Match,
} from "../lib/api";
import { Icon, FootballIcon } from "./icons";
import { useNow } from "../lib/use-now";

export function MatchCard({
  match,
  onSelect,
  label,
}: {
  match: Match;
  onSelect: (match: Match) => void;
  label?: string;
}) {
  const teammate = match.matchType === "teammate";
  const now = useNow();
  const closed =
    match.status !== "open" || new Date(match.startsAt).getTime() <= now;
  return (
    <article className="match-card">
      <button
        type="button"
        className="card-art green"
        onClick={() => onSelect(match)}
        aria-label={`Xem kèo ${match.title}`}
      >
        <span className="sport-label">
          <FootballIcon size={17} />
          Bóng đá
        </span>
        <span className="court-lines" aria-hidden="true">
          <span />
        </span>
        <span className="art-ball">
          <FootballIcon size={76} />
        </span>
        <span
          className={`badge ${!closed && (!teammate || match.spotsLeft > 0) ? "light" : "neutral"}`}
        >
          {match.status === "cancelled"
            ? "Đã hủy"
            : match.status === "completed"
              ? "Hoàn thành"
              : closed
                ? "Đã bắt đầu"
                : !teammate
                  ? "Chưa bắt đầu"
                  : match.spotsLeft > 0
                    ? `Còn ${match.spotsLeft} chỗ`
                    : "Đã đủ người"}
        </span>
      </button>
      <div className="card-content">
        <div className="card-date">
          <span>{dateLabel(match.startsAt)}</span>
          <span>{timeLabel(match.startsAt)}</span>
        </div>
        <h3>
          <button onClick={() => onSelect(match)}>{match.title}</button>
        </h3>
        <p className="card-place">
          <Icon name="pin" size={16} />
          <span>
            {match.venue}
            <small>
              {match.district} · {match.city}
            </small>
          </span>
        </p>
        <div className="card-level">
          {match.pitchSize && <span>Sân {match.pitchSize} người</span>}
          <span>{levels[match.level]}</span>
          <span>{match.durationMinutes} phút</span>
        </div>
        <Link className="profile-link" href={`/users/${match.host.id}`}>
          {match.host.name}
        </Link>
        {teammate && (
          <div className="card-bottom">
            <div className="player-preview">
              <div className="avatar-stack">
                {match.participants.slice(0, 3).map((p, i) => (
                  <span
                    key={p.id}
                    className={`avatar tiny tint-${i}`}
                    title={p.name}
                  >
                    {initials(p.name)}
                  </span>
                ))}
              </div>
              <span>
                <strong>{match.playerCount}</strong>/{match.capacity}
              </span>
            </div>
            <div className="card-price">
              <strong>{money(match.fee)}</strong>
              {match.fee > 0 && <small>/ người</small>}
            </div>
          </div>
        )}
        {label && <div className="card-state">{label}</div>}
      </div>
    </article>
  );
}
