"use client";
import { useEffect, useState, type FormEvent } from "react";
import { api, levels, type Match } from "../../lib/api";
import {
  CAN_THO_DISTRICTS,
  getRecruitmentCount,
  validateVietnamPhone,
} from "../../lib/match-time";
import { Icon } from "../icons";

const describeError = (error: unknown) =>
  error instanceof Error ? error.message : "Có lỗi xảy ra. Vui lòng thử lại.";

function localDateTimeValue(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

export function TeammateMatchForm({
  initial,
  defaultContactPhone,
  onSuccess,
}: {
  initial?: Match;
  defaultContactPhone?: string;
  onSuccess: (match: Match) => void;
}) {
  const [recruitmentCount, setRecruitmentCount] = useState<number>(
    initial ? getRecruitmentCount(initial) : 3,
  );
  const [contactPhone, setContactPhone] = useState(defaultContactPhone ?? "");
  const [loadingContact, setLoadingContact] = useState(!!initial);
  const [positions, setPositions] = useState<
    { name: string; quantity: number }[]
  >([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tomorrow] = useState(() => {
    const date = new Date(Date.now() + 86400000);
    date.setHours(19, 0, 0, 0);
    return date;
  });

  useEffect(() => {
    if (!initial) return;
    let active = true;
    api<{ phoneNumber: string | null }>(`/matches/${initial.id}/contact`)
      .then((res) => {
        if (active && res.phoneNumber) setContactPhone(res.phoneNumber);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingContact(false);
      });
    return () => {
      active = false;
    };
  }, [initial]);

  const allocatedPositions = positions.reduce(
    (sum, item) => sum + (Number.isFinite(item.quantity) ? item.quantity : 0),
    0,
  );
  const freeSlots = recruitmentCount - allocatedPositions;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const normalizedPhone = validateVietnamPhone(contactPhone);
    if (!normalizedPhone) {
      setError(
        "Số điện thoại liên hệ Việt Nam không hợp lệ (VD: 09xxxxxxxx hoặc +849xxxxxxxx).",
      );
      return;
    }

    if (!initial) {
      if (
        !Number.isInteger(recruitmentCount) ||
        recruitmentCount < 1 ||
        recruitmentCount > 99
      ) {
        setError("Số người cần tuyển thêm phải là số nguyên từ 1 đến 99.");
        return;
      }
      if (allocatedPositions > recruitmentCount) {
        setError(
          "Tổng số lượng các vị trí không được vượt quá số người cần tuyển thêm.",
        );
        return;
      }
      const normalizedNames = positions.map((p) =>
        p.name.trim().toLocaleLowerCase("vi"),
      );
      if (new Set(normalizedNames).size !== normalizedNames.length) {
        setError("Tên vị trí không được trùng nhau.");
        return;
      }
    }

    const formData = new FormData(event.currentTarget);
    const startsAtRaw = String(formData.get("startsAt") ?? "");
    const startsAtDate = new Date(startsAtRaw);
    if (Number.isNaN(startsAtDate.getTime())) {
      setError("Thời gian bắt đầu không hợp lệ.");
      return;
    }

    const payload = initial
      ? {
          title: String(formData.get("title") ?? ""),
          pitchSize: Number(formData.get("pitchSize")),
          level: String(formData.get("level") ?? "all"),
          district: String(formData.get("district") ?? ""),
          venue: String(formData.get("venue") ?? ""),
          address: String(formData.get("address") ?? ""),
          startsAt: startsAtDate.toISOString(),
          durationMinutes: Number(formData.get("durationMinutes")),
          description: String(formData.get("description") ?? ""),
          contactPhone: normalizedPhone,
        }
      : {
          matchType: "teammate" as const,
          sport: "football" as const,
          title: String(formData.get("title") ?? ""),
          pitchSize: Number(formData.get("pitchSize")),
          level: String(formData.get("level") ?? "all"),
          district: String(formData.get("district") ?? ""),
          venue: String(formData.get("venue") ?? ""),
          address: String(formData.get("address") ?? ""),
          startsAt: startsAtDate.toISOString(),
          durationMinutes: Number(formData.get("durationMinutes")),
          recruitmentCount,
          description: String(formData.get("description") ?? ""),
          contactPhone: normalizedPhone,
          positions: positions.map((p) => ({
            name: p.name.trim(),
            quantity: p.quantity,
          })),
        };

    setBusy(true);
    try {
      const saved = await api<Match>(
        initial ? `/matches/${initial.id}` : "/matches",
        {
          method: initial ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        },
      );
      onSuccess(saved);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form-stack" onSubmit={submit}>
      <div className="teammate-scope-banner">
        <span>Bóng đá · Tìm đồng đội</span>
        <span>Khu vực cố định: Cần Thơ</span>
      </div>
      <label>
        Tên kèo
        <input
          name="title"
          placeholder="VD: Tuyển 3 bạn đá sân 7 tối thứ sáu tại Ninh Kiều"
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
            defaultValue={initial?.pitchSize ? String(initial.pitchSize) : "5"}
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
          Giờ bắt đầu
          <input
            name="startsAt"
            type="datetime-local"
            defaultValue={localDateTimeValue(
              initial ? new Date(initial.startsAt) : tomorrow,
            )}
            min={localDateTimeValue(new Date())}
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
          Khu vực (quận / huyện / phường tại Cần Thơ)
          <input
            name="district"
            list="can-tho-districts-form"
            defaultValue={initial?.district}
            placeholder="VD: Ninh Kiều"
            minLength={2}
            maxLength={80}
            required
          />
          <datalist id="can-tho-districts-form">
            {CAN_THO_DISTRICTS.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
        </label>
        <label>
          Số điện thoại liên hệ của kèo
          <input
            name="contactPhone"
            type="tel"
            autoComplete="tel"
            placeholder="09xxxxxxxx"
            value={contactPhone}
            onChange={(event) => setContactPhone(event.target.value)}
            disabled={loadingContact}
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
          placeholder="VD: Sân bóng cỏ nhân tạo Ninh Kiều"
          minLength={2}
          maxLength={160}
          required
        />
      </label>
      <label>
        Địa chỉ cụ thể
        <input
          name="address"
          defaultValue={initial?.address}
          placeholder="Số nhà, tên đường, phường"
          minLength={5}
          maxLength={240}
          required
        />
      </label>
      {!initial && (
        <label>
          Số người cần tuyển thêm
          <input
            name="recruitmentCount"
            type="number"
            min={1}
            max={99}
            step={1}
            value={recruitmentCount}
            onChange={(event) =>
              setRecruitmentCount(Number(event.target.value))
            }
            required
          />
          <span className="field-help">
            Chỉ nhập số đồng đội muốn tuyển thêm (không tính chủ kèo). Loại sân
            5/7 không giới hạn cứng số tuyển thêm.
          </span>
        </label>
      )}
      {!initial && (
        <fieldset className="positions-fieldset">
          <legend>
            Vị trí cần tuyển <span className="muted">(tùy chọn)</span>
          </legend>
          <p className="field-help">
            Tổng vị trí đã chia: {allocatedPositions}/{recruitmentCount} người.{" "}
            {freeSlots >= 0
              ? `Còn ${freeSlots} suất vị trí tự do.`
              : "Vượt quá số người cần tuyển thêm!"}
          </p>
          {positions.map((p, index) => (
            <div className="position-input" key={index}>
              <input
                aria-label={`Tên vị trí ${index + 1}`}
                placeholder="VD: Thủ môn, Hậu vệ, Tiền đạo"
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
        Ghi chú cho đồng đội
        <textarea
          name="description"
          defaultValue={initial?.description}
          placeholder="Không khí trận, màu áo, giày phù hợp, lưu ý sân bãi…"
          maxLength={3000}
          rows={4}
        />
      </label>
      <p className="field-help">
        Thành viên đã đăng nhập có thể xem số điện thoại liên hệ của kèo này.
        {initial &&
          " Số người cần tuyển thêm và danh sách vị trí được giữ cố định sau khi tạo kèo."}
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button
        className="button primary full"
        disabled={busy || loadingContact}
      >
        {busy
          ? "Đang lưu…"
          : initial
            ? "Lưu thay đổi kèo"
            : "Đăng kèo tìm đồng đội"}
        <Icon name="arrow" size={18} />
      </button>
    </form>
  );
}
