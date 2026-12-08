"use client";
import { useState, type FormEvent } from "react";
import {
  api,
  CAN_THO_DISTRICTS,
  levels,
  sports,
  type Match,
  type SportId,
  type User,
} from "../lib/api";
import { Icon } from "./icons";

const message = (error: unknown) =>
  error instanceof Error ? error.message : "Có lỗi xảy ra. Vui lòng thử lại.";

export function AuthForm({
  register,
  onSuccess,
  onSwitch,
}: {
  register: boolean;
  onSuccess: (user: User) => void;
  onSwitch: () => void;
}) {
  const [reset, setReset] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const needsCode = register || reset;
  async function sendCode() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api<{ message: string }>("/auth/code", {
        method: "POST",
        body: JSON.stringify({ phoneNumber }),
      });
      setNotice(result.message);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = JSON.stringify(
      Object.fromEntries(new FormData(event.currentTarget)),
    );
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (reset) {
        const result = await api<{ message: string }>("/auth/reset", {
          method: "POST",
          body,
        });
        setReset(false);
        setNotice(result.message);
      } else {
        onSuccess(
          await api<User>(register ? "/auth/register" : "/auth/login", {
            method: "POST",
            body,
          }),
        );
      }
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="form-stack">
      {register && (
        <label>
          Họ và tên
          <input
            name="name"
            autoComplete="name"
            minLength={2}
            maxLength={80}
            required
          />
        </label>
      )}
      <label>
        Số điện thoại
        <input
          name="phoneNumber"
          type="tel"
          autoComplete="tel"
          placeholder="09xxxxxxxx"
          value={phoneNumber}
          onChange={(event) => setPhoneNumber(event.target.value)}
          maxLength={20}
          required
        />
      </label>
      {needsCode && (
        <>
          <button
            type="button"
            className="button ghost"
            disabled={busy || !phoneNumber.trim()}
            onClick={sendCode}
          >
            Gửi mã SMS
          </button>
          <label>
            Mã xác thực
            <input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
            />
          </label>
        </>
      )}
      <label>
        {reset ? "Mật khẩu mới" : "Mật khẩu"}
        <input
          key={String(reset)}
          name="password"
          type="password"
          autoComplete={needsCode ? "new-password" : "current-password"}
          minLength={8}
          maxLength={128}
          required
        />
      </label>
      {notice && <p role="status">{notice}</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="button primary full" disabled={busy}>
        {busy
          ? "Đang xử lý…"
          : reset
            ? "Đặt lại mật khẩu"
            : register
              ? "Tạo tài khoản"
              : "Đăng nhập"}
        <Icon name="arrow" size={18} />
      </button>
      {!register && (
        <button
          type="button"
          className="text-button"
          onClick={() => {
            setReset(!reset);
            setError("");
            setNotice("");
          }}
        >
          {reset ? "Quay lại đăng nhập" : "Quên mật khẩu?"}
        </button>
      )}
      <p className="form-foot">
        <button type="button" className="text-button" onClick={onSwitch}>
          {register ? "Đăng nhập" : "Đăng ký ngay"}
        </button>
      </p>
    </form>
  );
}

function localDate(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

export function MatchForm({
  initial,
  onSuccess,
}: {
  initial?: Match;
  onSuccess: (match: Match) => void;
}) {
  const [positions, setPositions] = useState<
    { name: string; quantity: number }[]
  >([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sport, setSport] = useState<SportId>(initial?.sport ?? "football");
  const [tomorrow] = useState(() => {
    const date = new Date(Date.now() + 86400000);
    date.setHours(19, 0, 0, 0);
    return date;
  });
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const payload = {
      ...data,
      ...(data.pitchSize ? { pitchSize: Number(data.pitchSize) } : {}),
      startsAt: new Date(data.startsAt as string).toISOString(),
      durationMinutes: Number(data.durationMinutes),
      fee: Number(data.fee),
      ...(!initial ? { capacity: Number(data.capacity), positions } : {}),
    };
    try {
      onSuccess(
        await api<Match>(initial ? `/matches/${initial.id}` : "/matches", {
          method: initial ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        }),
      );
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="form-stack" onSubmit={submit}>
      <label>
        Tên kèo
        <input
          name="title"
          placeholder="VD: Cầu lông sau giờ làm, đón bạn mới"
          defaultValue={initial?.title}
          minLength={5}
          maxLength={120}
          required
        />
      </label>
      <div className="form-grid">
        {!initial && (
          <label>
            Môn thể thao
            <select
              name="sport"
              value={sport}
              onChange={(event) => setSport(event.target.value as SportId)}
            >
              {sports.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {sport === "football" && (
          <label>
            Loại sân bóng đá
            <select
              name="pitchSize"
              defaultValue={initial?.pitchSize ?? ""}
              required
            >
              <option value="" disabled>
                Chọn loại sân
              </option>
              <option value="5">Sân 5 người</option>
              <option value="7">Sân 7 người</option>
            </select>
          </label>
        )}
        <label>
          Trình độ
          <select name="level" defaultValue={initial?.level ?? "all"}>
            {Object.entries(levels).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Bắt đầu (giờ trên thiết bị)
          <input
            name="startsAt"
            type="datetime-local"
            defaultValue={localDate(
              initial ? new Date(initial.startsAt) : tomorrow,
            )}
            min={localDate(new Date())}
            required
          />
        </label>
        <label>
          Thời lượng (phút)
          <input
            name="durationMinutes"
            type="number"
            min={30}
            max={360}
            defaultValue={initial?.durationMinutes ?? 90}
            required
          />
        </label>
        <label>
          Phường / xã
          <input
            name="district"
            defaultValue={initial?.district}
            placeholder="VD: Ninh Kiều"
            required
            minLength={2}
            maxLength={80}
          />
        </label>
      </div>
      <label>
        Tên sân
        <input
          name="venue"
          defaultValue={initial?.venue}
          placeholder="VD: Sân thể thao Cần Thơ"
          required
          minLength={2}
          maxLength={160}
        />
      </label>
      <label>
        Địa chỉ cụ thể
        <input
          name="address"
          defaultValue={initial?.address}
          placeholder="Số nhà, đường, phường"
          required
          minLength={5}
          maxLength={240}
        />
      </label>
      <div className="form-grid">
        {!initial && (
          <label>
            Tổng số người (gồm bạn)
            <input
              name="capacity"
              type="number"
              min={2}
              max={100}
              defaultValue={10}
              required
            />
          </label>
        )}
        <label>
          Chi phí dự kiến / người (VNĐ)
          <input
            name="fee"
            type="number"
            min={0}
            max={10000000}
            defaultValue={initial?.fee ?? 0}
            required
          />
        </label>
      </div>
      {!initial && (
        <fieldset className="positions-fieldset">
          <legend>
            Tuyển theo vị trí <span className="muted">(tùy chọn)</span>
          </legend>
          <p className="field-help">
            Chủ kèo đã chiếm 1 suất. Suất chưa phân vị trí dành cho người chơi
            tự do.
          </p>
          {positions.map((p, index) => (
            <div className="position-input" key={index}>
              <input
                aria-label={`Tên vị trí ${index + 1}`}
                placeholder="VD: Thủ môn"
                value={p.name}
                onChange={(e) =>
                  setPositions((items) =>
                    items.map((item, i) =>
                      i === index ? { ...item, name: e.target.value } : item,
                    ),
                  )
                }
                minLength={2}
                maxLength={60}
                required
              />
              <input
                aria-label={`Số lượng vị trí ${index + 1}`}
                type="number"
                min={1}
                max={99}
                value={p.quantity}
                onChange={(e) =>
                  setPositions((items) =>
                    items.map((item, i) =>
                      i === index
                        ? { ...item, quantity: Number(e.target.value) }
                        : item,
                    ),
                  )
                }
                required
              />
              <button
                type="button"
                className="icon-button"
                aria-label={`Xóa vị trí ${index + 1}`}
                onClick={() =>
                  setPositions((items) => items.filter((_, i) => i !== index))
                }
              >
                <Icon name="close" size={16} />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="text-button inline"
            disabled={positions.length >= 10}
            onClick={() =>
              setPositions((items) => [...items, { name: "", quantity: 1 }])
            }
          >
            <Icon name="plus" size={16} /> Thêm vị trí
          </button>
        </fieldset>
      )}
      <label>
        Lời nhắn cho đồng đội
        <textarea
          name="description"
          defaultValue={initial?.description}
          placeholder="Không khí trận, dụng cụ cần mang, cách chia tiền sân…"
          maxLength={3000}
          rows={4}
        />
      </label>
      <p className="field-help">
        Thành viên đã đăng nhập có thể xem số điện thoại chủ kèo để liên hệ.
      </p>
      <p className="field-help">
        Chi phí chỉ để tham khảo và được thanh toán trực tiếp. Ứng dụng chưa thu
        tiền hoặc đặt sân thay bạn.
        {initial &&
          " Môn thể thao, tổng số người và vị trí được giữ cố định sau khi tạo kèo."}
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="button primary full" disabled={busy}>
        {busy
          ? "Đang lưu…"
          : initial
            ? "Lưu thay đổi"
            : "Đăng kèo, tìm đồng đội"}
        <Icon name="arrow" size={18} />
      </button>
    </form>
  );
}

export function OpponentMatchForm({
  initial,
  defaultPhone,
  onSuccess,
}: {
  initial?: Match;
  defaultPhone?: string;
  onSuccess: (match: Match) => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tomorrow] = useState(() => {
    const date = new Date(Date.now() + 86400000);
    date.setHours(19, 0, 0, 0);
    return date;
  });
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const payload = {
      ...(!initial ? { matchType: "opponent" as const, sport: "football" as const } : {}),
      title: String(data.title ?? ""),
      pitchSize: Number(data.pitchSize),
      level: String(data.level ?? "all"),
      startsAt: new Date(data.startsAt as string).toISOString(),
      durationMinutes: Number(data.durationMinutes),
      district: String(data.district ?? ""),
      venue: String(data.venue ?? ""),
      address: String(data.address ?? ""),
      contactPhone: String(data.contactPhone ?? ""),
      description: String(data.description ?? ""),
    };
    try {
      onSuccess(
        await api<Match>(initial ? `/matches/${initial.id}` : "/matches", {
          method: initial ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        }),
      );
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="form-stack" onSubmit={submit}>
      <label>
        Tên kèo
        <input
          name="title"
          placeholder="VD: FC Ninh Kiều tìm đối giao hữu sân 5"
          defaultValue={initial?.title}
          minLength={5}
          maxLength={120}
          required
        />
      </label>
      <div className="form-grid">
        <label>
          Loại sân bóng đá
          <select
            name="pitchSize"
            defaultValue={initial?.pitchSize ?? "5"}
            required
          >
            <option value="5">Sân 5 người</option>
            <option value="7">Sân 7 người</option>
          </select>
        </label>
        <label>
          Trình độ
          <select name="level" defaultValue={initial?.level ?? "all"}>
            {Object.entries(levels).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Giờ bắt đầu (giờ trên thiết bị)
          <input
            name="startsAt"
            type="datetime-local"
            defaultValue={localDate(
              initial ? new Date(initial.startsAt) : tomorrow,
            )}
            min={localDate(new Date())}
            required
          />
        </label>
        <label>
          Thời lượng (phút)
          <input
            name="durationMinutes"
            type="number"
            min={30}
            max={360}
            defaultValue={initial?.durationMinutes ?? 90}
            required
          />
        </label>
        <label>
          Khu vực (Cần Thơ)
          <input
            name="district"
            list="can-tho-districts-form"
            defaultValue={initial?.district ?? ""}
            placeholder="VD: Ninh Kiều"
            required
            minLength={2}
            maxLength={80}
          />
          <datalist id="can-tho-districts-form">
            {CAN_THO_DISTRICTS.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </label>
        <label>
          Số điện thoại liên hệ
          <input
            name="contactPhone"
            type="tel"
            autoComplete="tel"
            placeholder="09xxxxxxxx"
            defaultValue={initial?.contactPhone ?? defaultPhone ?? ""}
            maxLength={20}
            required
          />
        </label>
      </div>
      <label>
        Tên sân
        <input
          name="venue"
          defaultValue={initial?.venue}
          placeholder="VD: Sân bóng đá Đại học Cần Thơ"
          required
          minLength={2}
          maxLength={160}
        />
      </label>
      <label>
        Địa chỉ cụ thể
        <input
          name="address"
          defaultValue={initial?.address}
          placeholder="Số nhà, đường, phường"
          required
          minLength={5}
          maxLength={240}
        />
      </label>
      <label>
        Ghi chú
        <textarea
          name="description"
          defaultValue={initial?.description}
          placeholder="Áo đấu, cách chia tiền sân, lưu ý cho đội đối thủ…"
          maxLength={3000}
          rows={4}
        />
      </label>
      <p className="field-help">
        Thành viên đã đăng nhập có thể xem số điện thoại liên hệ để trao đổi
        trước trận. Khi bạn chọn một đội đối thủ, kèo sẽ chuyển ngay sang trạng
        thái Đã chọn đối thủ.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="button primary full" disabled={busy}>
        {busy
          ? "Đang lưu…"
          : initial
            ? "Lưu thay đổi kèo đối thủ"
            : "Đăng kèo tìm đối thủ"}
        <Icon name="arrow" size={18} />
      </button>
    </form>
  );
}

export function ProfileForm({
  user,
  onSuccess,
}: {
  user: User;
  onSuccess: (user: User) => void;
}) {
  const [selected, setSelected] = useState(user.sports);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const values = Object.fromEntries(new FormData(e.currentTarget));
    try {
      onSuccess(
        await api<User>("/auth/me", {
          method: "PATCH",
          body: JSON.stringify({ ...values, sports: selected }),
        }),
      );
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="form-stack">
      <label>
        Họ và tên
        <input
          name="name"
          defaultValue={user.name}
          required
          minLength={2}
          maxLength={80}
        />
      </label>
      <label>
        Giới thiệu
        <textarea
          name="bio"
          defaultValue={user.bio}
          rows={3}
          maxLength={500}
          placeholder="Một chút về bạn và phong cách chơi…"
        />
      </label>
      <fieldset className="positions-fieldset">
        <legend>Môn yêu thích</legend>
        <div className="sport-choices">
          {sports.map((s) => (
            <label key={s.id} className="check-label">
              <input
                type="checkbox"
                checked={selected.includes(s.id)}
                onChange={(e) =>
                  setSelected((items) =>
                    e.target.checked
                      ? [...items, s.id]
                      : items.filter((id) => id !== s.id),
                  )
                }
              />
              {s.name}
            </label>
          ))}
        </div>
      </fieldset>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="button primary" disabled={busy}>
        {busy ? "Đang lưu…" : "Lưu hồ sơ"}
        <Icon name="check" size={18} />
      </button>
    </form>
  );
}
