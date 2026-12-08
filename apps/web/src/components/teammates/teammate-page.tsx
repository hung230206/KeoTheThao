"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  api,
  initials,
  type Match,
  type Mine,
  type User,
} from "../../lib/api";
import { vietnamDayRange } from "../../lib/match-time";
import { Icon, SportIcon } from "../icons";
import { MatchCard } from "../match-card";
import { Modal } from "../modal";
import { AuthForm } from "../forms";
import { MatchDetail } from "../match-detail";
import { TeammateFilters, type TeammateFilterState } from "./teammate-filters";
import { TeammateMatchForm } from "./teammate-form";

type Page = { items: Match[]; total: number; page: number; limit: number };
const emptyMine: Mine = { hosted: [], requests: [] };

export function TeammatePage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const filters = useMemo<TeammateFilterState>(
    () => ({
      pitchSize:
        searchParams.get("pitchSize") === "5" ||
        searchParams.get("pitchSize") === "7"
          ? (searchParams.get("pitchSize") ?? "")
          : "",
      district: searchParams.get("district") ?? "",
      date: searchParams.get("date") ?? "",
      level: searchParams.get("level") ?? "",
      available: searchParams.get("available") === "true",
      q: searchParams.get("q") ?? "",
    }),
    [searchParams],
  );
  const sort = searchParams.get("sort") || "soonest";
  const page = Math.max(1, Number(searchParams.get("page") || "1") || 1);
  const matchIdParam = searchParams.get("match");

  const [districtInput, setDistrictInput] = useState({
    base: filters.district,
    value: filters.district,
  });
  const [searchInput, setSearchInput] = useState({
    base: filters.q,
    value: filters.q,
  });
  const districtDraft =
    districtInput.base === filters.district
      ? districtInput.value
      : filters.district;
  const searchDraft =
    searchInput.base === filters.q ? searchInput.value : filters.q;

  const setDistrictDraft = useCallback(
    (value: string) => setDistrictInput({ base: filters.district, value }),
    [filters.district],
  );
  const setSearchDraft = useCallback(
    (value: string) => setSearchInput({ base: filters.q, value }),
    [filters.q],
  );

  const [user, setUser] = useState<User | null>(null);
  const [mine, setMine] = useState<Mine>(emptyMine);
  const [modal, setModal] = useState<
    "login" | "register" | "create" | "edit" | null
  >(null);
  const [selected, setSelected] = useState<Match | null>(null);
  const [editMatch, setEditMatch] = useState<Match | undefined>();
  const [result, setResult] = useState<Page | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [revision, setRevision] = useState(0);
  const detailSequence = useRef(0);
  const listSequence = useRef(0);
  const effectiveMine = user ? mine : emptyMine;
  const activeSelected =
    matchIdParam && selected?.id === matchIdParam ? selected : null;

  const updateUrl = useCallback(
    (
      updates: Record<string, string | null | undefined>,
      { replace = false }: { replace?: boolean } = {},
    ) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (!value) params.delete(key);
        else params.set(key, value);
      }
      const query = params.toString();
      const target = query ? `${pathname}?${query}` : pathname;
      if (replace) router.replace(target, { scroll: false });
      else router.push(target, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  // Sync debounced text inputs (district and keyword search) to URL params.
  useEffect(() => {
    const trimmed = districtDraft.trim();
    if (trimmed === filters.district) return;
    const timer = setTimeout(() => {
      updateUrl({ district: trimmed || null, page: null }, { replace: true });
    }, 300);
    return () => clearTimeout(timer);
  }, [districtDraft, filters.district, updateUrl]);

  useEffect(() => {
    const trimmed = searchDraft.trim();
    if (trimmed === filters.q) return;
    const timer = setTimeout(() => {
      updateUrl({ q: trimmed || null, page: null }, { replace: true });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchDraft, filters.q, updateUrl]);

  useEffect(() => {
    api<User>("/auth/me")
      .then(setUser)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    api<Mine>("/matches/mine")
      .then((data) => {
        if (active) setMine(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, revision]);

  // Load deep-linked match when `?match=<id>` is present in the URL.
  useEffect(() => {
    if (!matchIdParam) return;
    const current = ++detailSequence.current;
    let active = true;
    api<Match>(`/matches/${encodeURIComponent(matchIdParam)}`)
      .then((data) => {
        if (active && current === detailSequence.current) setSelected(data);
      })
      .catch((err) => {
        if (active && current === detailSequence.current) {
          setToast(
            err instanceof Error ? err.message : "Không tìm thấy kèo này.",
          );
          updateUrl({ match: null }, { replace: true });
        }
      });
    return () => {
      active = false;
    };
  }, [matchIdParam, updateUrl]);

  // Fetch filtered teammate football matches with race-condition protection.
  useEffect(() => {
    const controller = new AbortController();
    const current = ++listSequence.current;
    async function load() {
      setLoading(true);
      setError("");
      const params = new URLSearchParams({
        matchType: "teammate",
        sport: "football",
        page: String(page),
        sort,
      });
      if (filters.pitchSize) params.set("pitchSize", filters.pitchSize);
      if (filters.district) params.set("district", filters.district);
      if (filters.level) params.set("level", filters.level);
      if (filters.q) params.set("q", filters.q);
      if (filters.available) params.set("available", "true");
      if (filters.date) {
        const range = vietnamDayRange(filters.date);
        if (range) {
          params.set("from", range.from);
          params.set("to", range.to);
        }
      }
      try {
        const data = await api<Page>(`/matches?${params.toString()}`, {
          signal: controller.signal,
        });
        if (current === listSequence.current && !controller.signal.aborted) {
          setResult(data);
        }
      } catch (err) {
        if (current === listSequence.current && !controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Không tải được danh sách kèo tìm đồng đội.",
          );
        }
      } finally {
        if (current === listSequence.current && !controller.signal.aborted) {
          setLoading(false);
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [filters, sort, page, revision]);

  function refresh() {
    setRevision((r) => r + 1);
  }

  function handleFilterChange(patch: Partial<TeammateFilterState>) {
    updateUrl({
      ...(patch.pitchSize !== undefined
        ? { pitchSize: patch.pitchSize || null }
        : {}),
      ...(patch.district !== undefined
        ? { district: patch.district.trim() || null }
        : {}),
      ...(patch.date !== undefined ? { date: patch.date || null } : {}),
      ...(patch.level !== undefined ? { level: patch.level || null } : {}),
      ...(patch.available !== undefined
        ? { available: patch.available ? "true" : null }
        : {}),
      ...(patch.q !== undefined ? { q: patch.q.trim() || null } : {}),
      page: null,
    });
  }

  function resetFilters() {
    setDistrictDraft("");
    setSearchDraft("");
    updateUrl({
      pitchSize: null,
      district: null,
      date: null,
      level: null,
      available: null,
      q: null,
      page: null,
    });
  }

  async function openMatch(match: Match) {
    setSelected(match);
    updateUrl({ match: match.id });
    if (user) {
      api<Mine>("/matches/mine")
        .then(setMine)
        .catch(() => {});
    }
  }

  function closeMatch() {
    ++detailSequence.current;
    setSelected(null);
    updateUrl({ match: null });
  }

  function openCreate() {
    if (!user) {
      setModal("login");
      return;
    }
    setModal("create");
  }

  async function logout() {
    try {
      await api("/auth/logout", { method: "POST" });
      setUser(null);
      setMine(emptyMine);
      setToast("Đã đăng xuất. Hẹn gặp lại trên sân!");
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Không đăng xuất được.");
    }
  }

  const totalPages = result ? Math.ceil(result.total / result.limit) : 0;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link href="/" className="brand" aria-label="KèoThểThao trang chủ">
          <span className="brand-mark">
            k<span>.</span>
          </span>
          <span>
            Kèo<span>Thể Thao</span>
          </span>
        </Link>
        <p className="sidebar-caption">BÓNG ĐÁ CẦN THƠ</p>
        <nav aria-label="Điều hướng chính">
          <Link href="/" className="nav-item">
            <Icon name="grid" />
            <span>Trang chủ & Kèo của tôi</span>
          </Link>
          <Link
            href="/tim-dong-doi"
            className="nav-item active"
            aria-current="page"
          >
            <Icon name="users" />
            <span>Tìm đồng đội</span>
          </Link>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <span className="mini-court" aria-hidden="true">
              <SportIcon sport="football" size={30} />
            </span>
            <strong>
              Thiếu người ra sân?
              <br />
              Tuyển đồng đội ngay.
            </strong>
            <p>Bóng đá sân 5 & sân 7 tại Cần Thơ. Duyệt nhanh, rút gọn.</p>
          </div>
          {user ? (
            <div className="sidebar-account">
              <Link
                href="/"
                className="account-button"
                aria-label={`Tài khoản ${user.name}`}
              >
                <span className="avatar">{initials(user.name)}</span>
                <span>
                  <strong>{user.name}</strong>
                  <small>Quản lý tài khoản</small>
                </span>
              </Link>
              <button
                type="button"
                className="icon-button"
                aria-label="Đăng xuất"
                onClick={logout}
              >
                <Icon name="logout" size={18} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="button sidebar-login"
              onClick={() => setModal("login")}
            >
              Đăng nhập
              <Icon name="arrow" size={18} />
            </button>
          )}
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb">
            Sân chơi Cần Thơ
            <Icon name="chevron" size={14} />
            <strong>Tìm đồng đội bóng đá</strong>
          </div>
          <div className="header-actions">
            <span className="timezone">Giờ Việt Nam · UTC+7</span>
            {!user && (
              <button
                type="button"
                className="text-button"
                onClick={() => setModal("login")}
              >
                Đăng nhập
              </button>
            )}
            <button
              type="button"
              className="button primary"
              onClick={openCreate}
            >
              <Icon name="plus" size={18} />
              Đăng kèo tuyển người
            </button>
          </div>
        </header>

        <nav className="mobile-nav" aria-label="Điều hướng di động">
          <Link href="/" className="mobile-nav-link">
            <Icon name="grid" size={18} />
            Trang chủ
          </Link>
          <Link
            href="/tim-dong-doi"
            className="mobile-nav-link active"
            aria-current="page"
          >
            <Icon name="users" size={18} />
            Tìm đồng đội
          </Link>
        </nav>

        <main className="main-content" id="main-content">
          <div className="page-heading">
            <div>
              <p className="eyebrow">
                <span />
                BÓNG ĐÁ SÂN 5 & SÂN 7 · CẦN THƠ
              </p>
              <h1>
                Tìm đồng đội ra sân<span>.</span>
              </h1>
              <p>
                Lọc kèo tuyển người theo loại sân, khu vực, ngày đá và trình độ.
                Xin tham gia và kết nối nhanh với chủ kèo.
              </p>
            </div>
            <div className="heading-stamp" aria-hidden="true">
              <SportIcon sport="football" size={32} />
              <span>
                5v5
                <br />
                7v7
              </span>
            </div>
          </div>

          <TeammateFilters
            filters={filters}
            districtDraft={districtDraft}
            searchDraft={searchDraft}
            onDistrictDraftChange={setDistrictDraft}
            onSearchDraftChange={setSearchDraft}
            onChange={handleFilterChange}
            onReset={resetFilters}
          />

          <div className="results-heading">
            <h2>
              Kèo đang tuyển đồng đội{" "}
              <span className="count">
                {loading ? "…" : (result?.total ?? 0)}
              </span>
            </h2>
            <label>
              Sắp xếp:
              <select
                aria-label="Sắp xếp kèo"
                value={sort}
                onChange={(e) =>
                  updateUrl({
                    sort: e.target.value === "soonest" ? null : e.target.value,
                    page: null,
                  })
                }
              >
                <option value="soonest">Sắp diễn ra</option>
                <option value="newest">Mới đăng</option>
              </select>
            </label>
          </div>

          {error ? (
            <div className="empty-state">
              <Icon name="bolt" size={35} />
              <h3>Chưa tải được danh sách kèo</h3>
              <p>{error}</p>
              <button type="button" className="button" onClick={refresh}>
                Thử lại
              </button>
            </div>
          ) : loading ? (
            <div
              className="matches-grid"
              aria-label="Đang tải kèo tìm đồng đội"
              aria-busy="true"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div className="skeleton-card" key={n}>
                  <div />
                  <span />
                  <span />
                  <span />
                </div>
              ))}
            </div>
          ) : result?.items.length ? (
            <>
              <div className="matches-grid">
                {result.items.map((m) => (
                  <MatchCard key={m.id} match={m} onSelect={openMatch} />
                ))}
              </div>
              {totalPages > 1 && (
                <div className="pagination">
                  <button
                    type="button"
                    className="button"
                    disabled={page <= 1}
                    onClick={() =>
                      updateUrl({ page: page - 1 <= 1 ? null : String(page - 1) })
                    }
                  >
                    Trang trước
                  </button>
                  <span>
                    Trang {page} / {totalPages}
                  </span>
                  <button
                    type="button"
                    className="button"
                    disabled={page >= totalPages}
                    onClick={() => updateUrl({ page: String(page + 1) })}
                  >
                    Trang sau
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="empty-state">
              <Icon name="search" size={36} />
              <h3>Chưa có kèo tìm đồng đội phù hợp</h3>
              <p>
                Thử bỏ bớt bộ lọc hoặc tự đăng kèo tuyển thêm đồng đội tại Cần
                Thơ nhé.
              </p>
              <div>
                <button
                  type="button"
                  className="button"
                  onClick={resetFilters}
                >
                  Xóa bộ lọc
                </button>
                <button
                  type="button"
                  className="button primary"
                  onClick={openCreate}
                >
                  Đăng kèo tuyển người
                </button>
              </div>
            </div>
          )}

          <p className="listing-note">
            <Icon name="users" size={16} />
            Chơi đẹp, đến đúng giờ. Bạn có thể gửi tối đa 3 yêu cầu chờ duyệt và
            rút ngay khi chưa được xử lý.
          </p>
        </main>

        <footer className="page-footer">
          <span>© {new Date().getFullYear()} KèoThểThao Cần Thơ</span>
          <span>Bóng đá sân 5 & sân 7.</span>
        </footer>
      </div>

      {toast && (
        <div className="toast" role="status">
          <Icon name="bolt" size={18} />
          {toast}
          <button
            type="button"
            className="icon-button"
            aria-label="Đóng thông báo"
            onClick={() => setToast("")}
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      {(modal === "login" || modal === "register") && (
        <Modal
          title={modal === "login" ? "Chào mừng trở lại!" : "Gia nhập đội hình"}
          subtitle="Đăng nhập để tạo kèo và xin tham gia cùng đồng đội."
          onClose={() => setModal(null)}
        >
          <AuthForm
            key={modal}
            register={modal === "register"}
            onSwitch={() => setModal(modal === "login" ? "register" : "login")}
            onSuccess={(account) => {
              setUser(account);
              setModal(null);
              setToast(`Chào ${account.name}, cùng ra sân nhé!`);
            }}
          />
        </Modal>
      )}

      {(modal === "create" || modal === "edit") && (
        <Modal
          wide
          title={
            modal === "edit" ? "Chỉnh sửa kèo tìm đồng đội" : "Đăng kèo tuyển đồng đội"
          }
          subtitle="Bóng đá sân 5 / sân 7 tại Cần Thơ."
          onClose={() => setModal(null)}
        >
          <TeammateMatchForm
            key={modal === "edit" ? (editMatch?.id ?? "edit") : "create"}
            initial={modal === "edit" ? editMatch : undefined}
            defaultContactPhone={user?.phoneNumber}
            onSuccess={(saved) => {
              setModal(null);
              setEditMatch(undefined);
              setSelected(saved);
              updateUrl({ match: saved.id });
              refresh();
              setToast(
                modal === "edit"
                  ? "Đã lưu thay đổi kèo."
                  : "Kèo tìm đồng đội mới đã được đăng!",
              );
            }}
          />
        </Modal>
      )}

      {activeSelected && !modal && (
        <Modal wide title={activeSelected.title} onClose={closeMatch}>
          <MatchDetail
            key={activeSelected.id}
            initial={activeSelected}
            user={user}
            ownRequest={effectiveMine.requests.find(
              (r) => r.match.id === activeSelected.id,
            )}
            shareBasePath="/tim-dong-doi"
            onLogin={() => {
              closeMatch();
              setModal("login");
            }}
            onChanged={refresh}
            onEdit={(match) => {
              setEditMatch(match);
              setModal("edit");
            }}
          />
        </Modal>
      )}
    </div>
  );
}
