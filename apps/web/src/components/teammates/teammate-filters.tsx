"use client";
import { levels } from "../../lib/api";
import { CAN_THO_DISTRICTS } from "../../lib/match-time";
import { Icon } from "../icons";

export type TeammateFilterState = {
  pitchSize: string;
  district: string;
  date: string;
  level: string;
  available: boolean;
  q: string;
};

export function TeammateFilters({
  filters,
  districtDraft,
  searchDraft,
  onDistrictDraftChange,
  onSearchDraftChange,
  onChange,
  onReset,
}: {
  filters: TeammateFilterState;
  districtDraft: string;
  searchDraft: string;
  onDistrictDraftChange: (value: string) => void;
  onSearchDraftChange: (value: string) => void;
  onChange: (patch: Partial<TeammateFilterState>) => void;
  onReset: () => void;
}) {
  const hasActiveFilters = Boolean(
    filters.pitchSize ||
      filters.district ||
      filters.date ||
      filters.level ||
      filters.available ||
      filters.q ||
      districtDraft ||
      searchDraft,
  );

  return (
    <section className="teammate-filters" aria-label="Bộ lọc kèo tìm đồng đội">
      <div className="search-bar">
        <Icon name="search" size={22} />
        <input
          aria-label="Tìm tên kèo, tên sân hoặc địa chỉ"
          value={searchDraft}
          onChange={(e) => onSearchDraftChange(e.target.value)}
          placeholder="Tìm theo tên kèo, tên sân hoặc địa chỉ tại Cần Thơ…"
        />
        {searchDraft && (
          <button
            type="button"
            className="icon-button"
            aria-label="Xóa từ khóa tìm kiếm"
            onClick={() => onSearchDraftChange("")}
          >
            <Icon name="close" size={17} />
          </button>
        )}
        <span className="search-hint">BÓNG ĐÁ CẦN THƠ</span>
      </div>

      <div className="filter-bar teammate-filter-grid">
        <div className="filter-control">
          <Icon name="grid" size={16} />
          <select
            aria-label="Loại sân"
            value={filters.pitchSize}
            onChange={(e) => onChange({ pitchSize: e.target.value })}
          >
            <option value="">Tất cả loại sân</option>
            <option value="5">Sân 5 người</option>
            <option value="7">Sân 7 người</option>
          </select>
        </div>

        <div className="filter-control filter-district">
          <Icon name="pin" size={16} />
          <input
            type="text"
            aria-label="Khu vực tại Cần Thơ"
            list="can-tho-districts-filter"
            value={districtDraft}
            onChange={(e) => onDistrictDraftChange(e.target.value)}
            placeholder="Tất cả khu vực…"
          />
          <datalist id="can-tho-districts-filter">
            {CAN_THO_DISTRICTS.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
        </div>

        <div className="filter-control">
          <Icon name="calendar" size={16} />
          <input
            type="date"
            aria-label="Ngày chơi (giờ Việt Nam)"
            value={filters.date}
            onChange={(e) => onChange({ date: e.target.value })}
          />
        </div>

        <div className="filter-control">
          <Icon name="filter" size={16} />
          <select
            aria-label="Trình độ"
            value={filters.level}
            onChange={(e) => onChange({ level: e.target.value })}
          >
            <option value="">Tất cả trình độ</option>
            {Object.entries(levels).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <label className="check-label availability">
          <input
            type="checkbox"
            checked={filters.available}
            onChange={(e) => onChange({ available: e.target.checked })}
          />
          Chỉ kèo còn chỗ
        </label>

        {hasActiveFilters && (
          <button
            type="button"
            className="text-button reset"
            onClick={onReset}
          >
            Xóa bộ lọc
          </button>
        )}
      </div>
    </section>
  );
}
