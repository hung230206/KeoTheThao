"use client";
import Link from "next/link";
import {
  dateLabel,
  initials,
  levels,
  money,
  opponentStatusLabels,
  timeLabel,
  type Match,
} from "../lib/api";
import {
  getAcceptedCount,
  getMatchTimeBoundaries,
  getMatchTimeStatus,
  getRecruitmentCount,
  matchTimeStatusLabels,
} from "../lib/match-time";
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
  const isOpponent = match.matchType === "opponent";
  const opponentStatus = isOpponent
    ? (match.opponentStatus ?? "looking")
    : null;
  const now = useNow(getMatchTimeBoundaries(match));
  const timeStatus = getMatchTimeStatus(match, now);
  const recruitmentCount = getRecruitmentCount(match);
  const acceptedCount = getAcceptedCount(match);
  const badgeTone =
    timeStatus === "upcoming"
      ? "light"
      : timeStatus === "ongoing"
        ? "ongoing"
        : timeStatus === "cancelled"
          ? "cancelled"
          : "neutral";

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
          {isOpponent ? "Đội đấu đội" : "Bóng đá"}
          {match.pitchSize ? ` · Sân ${match.pitchSize}` : ""}
        </span>
        <span className="court-lines" aria-hidden="true">
          <span />
        </span>
        <span className="art-ball">
          <FootballIcon size={76} />
        </span>
        <span className="card-badges">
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
        <div className="card-host">
          <span className="avatar tiny" aria-hidden="true">
            {initials(match.host.name)}
          </span>
          <span>
            Chủ kèo:{" "}
            <Link
              href={`/users/${match.host.id}`}
              className="host-profile-link"
            >
              {match.host.name}
            </Link>
          </span>
          {isOpponent && (
            <span className="card-opponent-meta">
              <small>
                {match.selectedOpponent
                  ? `Đối thủ: ${match.selectedOpponent.teamName}`
                  : "Tìm đội giao hữu"}
              </small>
            </span>
          )}
        </div>
        {teammate && (
          <div className="card-bottom">
            <div className="player-preview">
              <span
                className={`spots-pill ${match.spotsLeft > 0 ? "open" : "full"}`}
              >
                {match.spotsLeft > 0
                  ? `Còn tuyển ${match.spotsLeft}/${recruitmentCount} người`
                  : `Đã đủ người (${acceptedCount}/${recruitmentCount})`}
              </span>
            </div>
            {match.fee > 0 && (
              <div className="card-price">
                <strong>{money(match.fee)}</strong>
                <small>/ người</small>
              </div>
            )}
          </div>
        )}
        {label && <div className="card-state">{label}</div>}
      </div>
    </article>
  );
}
