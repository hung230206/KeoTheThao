import Link from "next/link";
import {
  dateLabel,
  getMatchTimeStatus,
  initials,
  levels,
  matchTimeStatusLabels,
  money,
  opponentStatusLabels,
  sportInfo,
  timeLabel,
  type Match,
} from "../lib/api";
import { Icon, SportIcon } from "./icons";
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
  const isOpponent = match.matchType === "opponent";
  const sport = sportInfo(isOpponent ? "football" : match.sport);
  const now = useNow();
  const timeStatus = getMatchTimeStatus(match, now);
  const opponentStatus = isOpponent
    ? (match.opponentStatus ?? "looking")
    : null;
  const closed = timeStatus !== "upcoming";

  return (
    <article className="match-card">
      <button
        type="button"
        className={`card-art ${sport.color}`}
        onClick={() => onSelect(match)}
        aria-label={`Xem kèo ${match.title}`}
      >
        <span className="sport-label">
          <SportIcon sport={isOpponent ? "football" : match.sport} size={17} />
          {isOpponent ? "Đội đấu đội" : sport.name}
        </span>
        <span className="court-lines" aria-hidden="true">
          <span />
        </span>
        <span className="art-ball">
          <SportIcon sport={isOpponent ? "football" : match.sport} size={76} />
        </span>
        <span className="card-badges">
          <span
            className={`badge ${
              timeStatus === "upcoming" || timeStatus === "ongoing"
                ? "light"
                : "neutral"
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
            !closed && (
              <span
                className={`badge ${match.spotsLeft > 0 ? "light" : "neutral"}`}
              >
                {match.spotsLeft > 0
                  ? `Còn ${match.spotsLeft} chỗ`
                  : "Đã đủ người"}
              </span>
            )
          )}
        </span>
      </button>
      <div className="card-content">
        <div className="card-date">
          <span>{dateLabel(match.startsAt)}</span>
          <span>{timeLabel(match.startsAt)}</span>
          <span>{match.durationMinutes} phút</span>
        </div>
        <h3>
          <button type="button" onClick={() => onSelect(match)}>
            {match.title}
          </button>
        </h3>
        <p className="card-place">
          <Icon name="pin" size={16} />
          <span>
            {match.venue}
            <small>
              {match.address} · {match.district}
            </small>
          </span>
        </p>
        <div className="card-level">
          {match.pitchSize && <span>Sân {match.pitchSize} người</span>}
          <span>{levels[match.level]}</span>
        </div>
        <div className="card-bottom">
          <Link
            href={`/users/${match.host.id}`}
            className="host-link"
            aria-label={`Xem hồ sơ của ${match.host.name}`}
          >
            <span className="avatar tiny">{initials(match.host.name)}</span>
            <span>
              <strong>{match.host.name}</strong>
              <small>Chủ kèo</small>
            </span>
          </Link>
          {isOpponent ? (
            <div className="card-opponent-meta">
              {match.selectedOpponent ? (
                <small>Đối thủ: {match.selectedOpponent.teamName}</small>
              ) : (
                <small>Tìm đội giao hữu</small>
              )}
            </div>
          ) : (
            <div className="card-teammate-meta">
              <span className="spots-chip">
                <strong>{match.playerCount}</strong>/{match.capacity}
              </span>
              <div className="card-price">
                <strong>{money(match.fee)}</strong>
                {match.fee > 0 && <small>/ người</small>}
              </div>
            </div>
          )}
        </div>
        {label && <div className="card-state">{label}</div>}
      </div>
    </article>
  );
}
