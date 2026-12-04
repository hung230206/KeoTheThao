"use client";
import { useEffect, useState, type FormEvent } from "react";
import { api, type User } from "../lib/api";

const describeError = (error: unknown) =>
  error instanceof Error ? error.message : "Không thực hiện được thao tác.";

export function Reputation({ user }: { user: User }) {
  return (
    <small>
      {user.reputation
        ? `Uy tín ${user.reputation.average.toLocaleString("vi-VN")}/5 · ${user.reputation.count} lượt`
        : "Chưa có đánh giá uy tín"}
    </small>
  );
}

export function HostContact({ matchId }: { matchId: string }) {
  const [phone, setPhone] = useState<string | null>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function reveal() {
    setBusy(true);
    setError("");
    try {
      const result = await api<{ phoneNumber: string | null }>(
        `/matches/${matchId}/contact`,
      );
      setPhone(result.phoneNumber);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      {phone === undefined ? (
        <button
          type="button"
          className="text-button"
          disabled={busy}
          onClick={reveal}
        >
          Xem số điện thoại chủ kèo
        </button>
      ) : phone ? (
        <a href={`tel:${phone}`} aria-label={`Gọi chủ kèo ${phone}`}>
          {phone}
        </a>
      ) : (
        <small>Chưa có số điện thoại chủ kèo.</small>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

type Rating = { targetId: string; score: number };

export function MatchRating({
  matchId,
  teammates,
  onRated,
}: {
  matchId: string;
  teammates: User[];
  onRated: () => void;
}) {
  const [ratings, setRatings] = useState<Rating[]>();
  const [targetId, setTargetId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const path = `/matches/${matchId}/ratings`;
  useEffect(() => {
    const controller = new AbortController();
    api<Rating[]>(path, { signal: controller.signal })
      .then(setRatings)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(describeError(err));
      });
    return () => controller.abort();
  }, [path]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const score = Number(new FormData(event.currentTarget).get("score"));
    setBusy(true);
    setError("");
    try {
      const rating = await api<Rating>(path, {
        method: "POST",
        body: JSON.stringify({ targetId, score }),
      });
      setRatings((current) => [...(current ?? []), rating]);
      setTargetId("");
      onRated();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }
  const remaining = teammates.filter(
    (player) => !ratings?.some((rating) => rating.targetId === player.id),
  );
  return (
    <section className="detail-section form-stack">
      <h3>Đánh giá uy tín</h3>
      {ratings?.map((rating) => {
        const teammate = teammates.find(
          (player) => player.id === rating.targetId,
        );
        return (
          teammate && (
            <small key={teammate.id}>
              Đã đánh giá {teammate.name} · {rating.score}/5 sao
            </small>
          )
        );
      })}
      {ratings && remaining.length > 0 && (
        <form className="form-stack" onSubmit={submit}>
          <label>
            Người được đánh giá
            <select
              value={targetId}
              onChange={(event) => setTargetId(event.target.value)}
              required
            >
              <option value="" disabled>
                Chọn đồng đội
              </option>
              {remaining.map((player) => (
                <option value={player.id} key={player.id}>
                  {player.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Điểm uy tín
            <select name="score" defaultValue="" required>
              <option value="" disabled>
                Chọn điểm từ 1 đến 5
              </option>
              {[5, 4, 3, 2, 1].map((score) => (
                <option value={score} key={score}>
                  {score} sao
                </option>
              ))}
            </select>
          </label>
          <button className="button" disabled={busy}>
            Gửi đánh giá
          </button>
        </form>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
