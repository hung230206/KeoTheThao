"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useNow } from "../lib/use-now";
import {
  api,
  CAN_THO_DISTRICTS,
  dateLabel,
  historyRoleLabels,
  initials,
  levels,
  opponentStatusLabels,
  requestLabelFor,
  sports,
  timeLabel,
  type HistoryPage,
  type Match,
  type Mine,
  type User,
} from "../lib/api";
import { Icon, SportIcon, type IconName } from "./icons";
import { MatchCard } from "./match-card";
import { Modal } from "./modal";
import {
  AuthForm,
  MatchForm,
  OpponentMatchForm,
  ProfileForm,
} from "./forms";
import { CommunityPanel } from "./community";
import { MatchDetail } from "./match-detail";

export type View = "discover" | "opponents" | "mine" | "history" | "profile";
type Page = { items: Match[]; total: number; page: number; limit: number };
type TimeSlot = "" | "morning" | "afternoon" | "evening";
const emptyMine: Mine = { hosted: [], requests: [], opponents: [] };

const TIME_SLOTS: Record<
  Exclude<TimeSlot, "">,
  { label: string; from: string; to: string }
> = {
  morning: { label: "Buổi sáng (05:00 – 11:59)", from: "05:00:00", to: "11:59:59.999" },
  afternoon: { label: "Buổi chiều (12:00 – 17:59)", from: "12:00:00", to: "17:59:59.999" },
  evening: { label: "Buổi tối (18:00 – 23:59)", from: "18:00:00", to: "23:59:59.999" },
};

function todayVietnamDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export default function Dashboard({
  initialView = "discover",
}: {
  initialView?: View;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const now = useNow();
  const [view, setView] = useState<View>(initialView);
  const [user, setUser] = useState<User | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [mine, setMine] = useState<Mine>(emptyMine);
  const [mineLoading, setMineLoading] = useState(false);
  const [mineError, setMineError] = useState("");
  const [tab, setTab] = useState<"hosted" | "requests" | "opponents">("hosted");
  const [history, setHistory] = useState<HistoryPage | null>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [modal, setModal] = useState<
    | "login"
    | "register"
    | "create"
    | "edit"
    | "create-opponent"
    | "edit-opponent"
    | null
  >(null);
  const [selected, setSelected] = useState<Match | null>(null);
  const [editMatch, setEditMatch] = useState<Match | undefined>();

  // Discover filters
  const [sport, setSport] = useState("");
  const [level, setLevel] = useState("");
  const [date, setDate] = useState("");
  const [available, setAvailable] = useState(false);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("soonest");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Page | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Opponent filters (/tim-doi-thu)
  const [oppPitchSize, setOppPitchSize] = useState<"" | "5" | "7">("");
  const [oppDistrictInput, setOppDistrictInput] = useState("");
  const [oppDistrict, setOppDistrict] = useState("");
  const [oppDate, setOppDate] = useState("");
  const [oppTimeSlot, setOppTimeSlot] = useState<TimeSlot>("");
  const [oppLevel, setOppLevel] = useState("");
  const [oppSearchInput, setOppSearchInput] = useState("");
  const [oppQuery, setOppQuery] = useState("");
  const [oppOnlyLooking, setOppOnlyLooking] = useState(false);
  const [oppSort, setOppSort] = useState("soonest");
  const [oppPage, setOppPage] = useState(1);
  const [oppResult, setOppResult] = useState<Page | null>(null);
  const [oppLoading, setOppLoading] = useState(true);
  const [oppError, setOppError] = useState("");

  const [toast, setToast] = useState("");
  const [revision, setRevision] = useState(0);
  const sequence = useRef(0);

  useEffect(() => {
    api<User>("/auth/me")
      .then(setUser)
      .catch(() => {})
      .finally(() => setSessionReady(true));
  }, []);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("match");
    if (!id) return;
    let active = true;
    api<Match>(`/matches/${encodeURIComponent(id)}`)
      .then((data) => {
        if (active) setSelected(data);
      })
      .catch((err) => {
        if (active) setToast(err.message);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setOppDistrict(oppDistrictInput.trim());
      setOppPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [oppDistrictInput]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setOppQuery(oppSearchInput.trim());
      setOppPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [oppSearchInput]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    let active = true;
    async function loadMine() {
      if (!user) return;
      setMineLoading(true);
      setMineError("");
      try {
        const data = await api<Mine>("/matches/mine");
        if (active) setMine(data);
      } catch (err) {
        if (active)
          setMineError(
            err instanceof Error ? err.message : "Không tải được kèo của bạn.",
          );
      } finally {
        if (active) setMineLoading(false);
      }
    }
    void loadMine();
    return () => {
      active = false;
    };
  }, [user, revision]);

  useEffect(() => {
    let active = true;
    async function loadHistory() {
      if (!user || view !== "history") return;
      setHistoryLoading(true);
      setHistoryError("");
      try {
        const params = new URLSearchParams({
          page: String(historyPage),
          limit: "12",
        });
        const data = await api<HistoryPage>(`/matches/history?${params}`);
        if (active) setHistory(data);
      } catch (err) {
        if (active)
          setHistoryError(
            err instanceof Error
              ? err.message
              : "Không tải được lịch sử kèo.",
          );
      } finally {
        if (active) setHistoryLoading(false);
      }
    }
    void loadHistory();
    return () => {
      active = false;
    };
  }, [user, view, historyPage, revision]);

  useEffect(() => {
    if (view !== "discover") return;
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      const params = new URLSearchParams({
        page: String(page),
        sort,
        matchType: "teammate",
      });
      if (sport) params.set("sport", sport);
      if (level) params.set("level", level);
      if (query) params.set("q", query);
      if (available) params.set("available", "true");
      if (date) {
        params.set("from", `${date}T00:00:00+07:00`);
        params.set("to", `${date}T23:59:59.999+07:00`);
      }
      try {
        const data = await api<Page>(`/matches?${params}`);
        if (active) setResult(data);
      } catch (err) {
        if (active)
          setError(
            err instanceof Error
              ? err.message
              : "Không tải được danh sách kèo.",
          );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [view, sport, level, date, query, available, page, sort, revision]);

  useEffect(() => {
    if (view !== "opponents") return;
    let active = true;
    async function loadOpponents() {
      setOppLoading(true);
      setOppError("");
      const params = new URLSearchParams({
        page: String(oppPage),
        sort: oppSort,
        matchType: "opponent",
      });
      if (oppPitchSize) params.set("pitchSize", oppPitchSize);
      if (oppDistrict) params.set("district", oppDistrict);
      if (oppLevel) params.set("level", oppLevel);
      if (oppQuery) params.set("q", oppQuery);
      if (oppOnlyLooking) params.set("opponentStatus", "looking");
      if (oppDate) {
        const slot = oppTimeSlot ? TIME_SLOTS[oppTimeSlot] : null;
        params.set("from", `${oppDate}T${slot ? slot.from : "00:00:00"}+07:00`);
        params.set("to", `${oppDate}T${slot ? slot.to : "23:59:59.999"}+07:00`);
      }
      try {
        const data = await api<Page>(`/matches?${params}`);
        if (active) setOppResult(data);
      } catch (err) {
        if (active)
          setOppError(
            err instanceof Error
              ? err.message
              : "Không tải được danh sách kèo tìm đối thủ.",
          );
      } finally {
        if (active) setOppLoading(false);
      }
    }
    void loadOpponents();
    return () => {
      active = false;
    };
  }, [
    view,
    oppPitchSize,
    oppDistrict,
    oppDate,
    oppTimeSlot,
    oppLevel,
    oppQuery,
    oppOnlyLooking,
    oppSort,
    oppPage,
    revision,
  ]);

  function refresh() {
    setRevision((r) => r + 1);
  }
  function notify(text: string) {
    setToast(text);
  }
  function navigate(target: View) {
    if (target === "opponents") {
      if (pathname !== "/tim-doi-thu") router.push("/tim-doi-thu");
      setView("opponents");
      return;
    }
    if (target === "discover" && pathname !== "/") {
      router.push("/");
    }
    setView(target);
  }
  async function openMatch(match: Match) {
    const current = ++sequence.current;
    try {
      const [fresh, myMatches] = await Promise.all([
        api<Match>(`/matches/${match.id}`),
        user ? api<Mine>("/matches/mine") : Promise.resolve(null),
      ]);
      if (current === sequence.current) {
        if (myMatches) setMine(myMatches);
        setSelected(fresh);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không mở được kèo.");
    }
  }
  async function logout() {
    try {
      await api("/auth/logout", { method: "POST" });
      setUser(null);
      setMine(emptyMine);
      setHistory(null);
      setSelected(null);
      navigate(pathname === "/tim-doi-thu" ? "opponents" : "discover");
      notify("Đã đăng xuất. Hẹn gặp lại trên sân!");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không đăng xuất được.");
    }
  }
  function create() {
    if (!user) {
      setModal("login");
      return;
    }
    setModal(view === "opponents" ? "create-opponent" : "create");
  }
  function createOpponent() {
    if (!user) {
      setModal("login");
      return;
    }
    setModal("create-opponent");
  }
  function resetDiscover() {
    setSport("");
    setLevel("");
    setDate("");
    setSearch("");
    setQuery("");
    setAvailable(false);
    setPage(1);
  }
  function resetOpponents() {
    setOppPitchSize("");
    setOppDistrictInput("");
    setOppDistrict("");
    setOppDate("");
    setOppTimeSlot("");
    setOppLevel("");
    setOppSearchInput("");
    setOppQuery("");
    setOppOnlyLooking(false);
    setOppPage(1);
  }

  const nextMatch = [
    ...mine.hosted,
    ...mine.requests.filter((r) => r.status === "accepted").map((r) => r.match),
  ]
    .filter((m) => m.status === "open" && new Date(m.startsAt).getTime() > now)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
  const pendingCount = mine.hosted.reduce(
    (sum, m) => sum + (m.pendingCount ?? 0),
    0,
  );
  const filtersActive = !!(level || date || search || available || sport);
  const oppFiltersActive = !!(
    oppPitchSize ||
    oppDistrictInput ||
    oppDate ||
    oppTimeSlot ||
    oppLevel ||
    oppSearchInput ||
    oppOnlyLooking
  );
  const navigation: { id: View; title: string; icon: IconName }[] = [
    { id: "discover", title: "Khám phá kèo", icon: "grid" },
    { id: "opponents", title: "Tìm đối thủ", icon: "users" },
    { id: "mine", title: "Kèo của tôi", icon: "calendar" },
    { id: "history", title: "Lịch sử", icon: "clock" },
    { id: "profile", title: "Hồ sơ cá nhân", icon: "user" },
  ];

  const activeMineCount =
    tab === "hosted"
      ? mine.hosted.length
      : tab === "requests"
        ? mine.requests.length
        : mine.opponents.length;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button
          className="brand"
          aria-label="KeoTheThao trang chủ"
          onClick={() => navigate("discover")}
        >
          <span className="brand-mark">
            k<span>.</span>
          </span>
          <span>
            Kèo<span>Thể Thao</span>
          </span>
        </button>
        <p className="sidebar-caption">CHƠI CÙNG NHAU</p>
        <nav aria-label="Điều hướng chính">
          {navigation.map((n) => (
            <button
              key={n.id}
              className={`nav-item ${view === n.id ? "active" : ""}`}
              aria-label={n.title}
              onClick={() => navigate(n.id)}
              aria-current={view === n.id ? "page" : undefined}
            >
              <Icon name={n.icon} />
              <span>{n.title}</span>
              {n.id === "mine" && pendingCount > 0 && (
                <span className="nav-count">{pendingCount}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          {nextMatch ? (
            <button className="up-next" onClick={() => openMatch(nextMatch)}>
              <span className="sidebar-caption">KÈO TIẾP THEO CỦA BẠN</span>
              <strong>{nextMatch.title}</strong>
              <span>
                <Icon name="clock" size={14} />
                {dateLabel(nextMatch.startsAt)} ·{" "}
                {timeLabel(nextMatch.startsAt)}
              </span>
              <span className="next-link">
                Xem kèo
                <Icon name="arrow" size={16} />
              </span>
            </button>
          ) : (
            <div className="sidebar-note">
              <span className="mini-court" aria-hidden="true">
                <SportIcon sport="football" size={30} />
              </span>
              <strong>
                Một kèo hay,
                <br />
                thêm một trận cầu.
              </strong>
              <p>Tìm đồng đội hoặc chọn đội đối thủ ngay tại Cần Thơ.</p>
            </div>
          )}
          {user ? (
            <div className="sidebar-account">
              <button
                className="account-button"
                aria-label={`Hồ sơ của ${user.name}`}
                onClick={() => navigate("profile")}
              >
                <span className="avatar">{initials(user.name)}</span>
                <span>
                  <strong>{user.name}</strong>
                  <small>Hồ sơ của bạn</small>
                </span>
              </button>
              <button
                className="icon-button"
                aria-label="Đăng xuất"
                onClick={logout}
              >
                <Icon name="logout" size={18} />
              </button>
            </div>
          ) : (
            <button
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
            <strong>{navigation.find((n) => n.id === view)?.title}</strong>
          </div>
          <div className="header-actions">
            <span className="timezone">Giờ Việt Nam · UTC+7</span>
            {!user && (
              <button className="text-button" onClick={() => setModal("login")}>
                Đăng nhập
              </button>
            )}
            <button className="button primary" onClick={create}>
              <Icon name="plus" size={18} />
              {view === "opponents" ? "Đăng kèo đối thủ" : "Tạo kèo mới"}
            </button>
          </div>
        </header>
        <nav className="mobile-nav" aria-label="Điều hướng di động">
          {navigation.map((n) => (
            <button
              key={n.id}
              className={view === n.id ? "active" : ""}
              onClick={() => navigate(n.id)}
            >
              <Icon name={n.icon} size={18} />
              {n.title}
            </button>
          ))}
        </nav>
        <main className="main-content" id="main-content">
          {view === "discover" && (
            <>
              <div className="page-heading">
                <div>
                  <p className="eyebrow">
                    <span />
                    KẾT NỐI ĐAM MÊ, CHƠI HẾT MÌNH
                  </p>
                  <h1>
                    Ra sân, gặp đồng đội<span>.</span>
                  </h1>
                  <p>
                    Một mình vẫn có đội. Tìm kèo phù hợp và bắt đầu cuộc chơi.
                  </p>
                </div>
                <div className="heading-stamp" aria-hidden="true">
                  <SportIcon sport="football" size={32} />
                  <span>
                    LET’S
                    <br />
                    PLAY!
                  </span>
                </div>
              </div>
              <div className="search-bar">
                <Icon name="search" size={22} />
                <input
                  aria-label="Tìm kèo, sân hoặc khu vực"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Bạn muốn chơi ở đâu? Tìm tên kèo, sân, khu vực…"
                />
                {search && (
                  <button
                    className="icon-button"
                    aria-label="Xóa tìm kiếm"
                    onClick={() => setSearch("")}
                  >
                    <Icon name="close" size={17} />
                  </button>
                )}
                <span className="search-hint">TÌM KÈO CỦA BẠN</span>
              </div>
              <div
                className="sport-tabs"
                role="group"
                aria-label="Môn thể thao"
              >
                <button
                  className={!sport ? "selected" : ""}
                  aria-pressed={!sport}
                  onClick={() => {
                    setSport("");
                    setPage(1);
                  }}
                >
                  <Icon name="grid" size={20} />
                  Tất cả
                </button>
                {sports.map((s) => (
                  <button
                    key={s.id}
                    className={sport === s.id ? "selected" : ""}
                    aria-pressed={sport === s.id}
                    onClick={() => {
                      setSport(s.id);
                      setPage(1);
                    }}
                  >
                    <SportIcon sport={s.id} size={23} />
                    {s.name}
                  </button>
                ))}
              </div>
              <div className="filter-bar">
                <div className="filter-control">
                  <Icon name="calendar" size={17} />
                  <input
                    type="date"
                    aria-label="Ngày chơi (giờ Việt Nam)"
                    value={date}
                    onChange={(e) => {
                      setDate(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>
                <div className="filter-control">
                  <Icon name="filter" size={17} />
                  <select
                    aria-label="Trình độ"
                    value={level}
                    onChange={(e) => {
                      setLevel(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">Mọi trình độ</option>
                    {Object.entries(levels)
                      .filter(([id]) => id !== "all")
                      .map(([id, label]) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                  </select>
                </div>
                <label className="check-label availability">
                  <input
                    type="checkbox"
                    checked={available}
                    onChange={(e) => {
                      setAvailable(e.target.checked);
                      setPage(1);
                    }}
                  />
                  Chỉ kèo còn chỗ
                </label>
                {filtersActive && (
                  <button className="text-button reset" onClick={resetDiscover}>
                    Xóa bộ lọc
                  </button>
                )}
              </div>
              <div className="results-heading">
                <h2>
                  Kèo đang chờ bạn{" "}
                  <span className="count">
                    {loading ? "…" : (result?.total ?? 0)}
                  </span>
                </h2>
                <label>
                  Sắp xếp:
                  <select
                    aria-label="Sắp xếp kèo"
                    value={sort}
                    onChange={(e) => {
                      setSort(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="soonest">Sắp diễn ra</option>
                    <option value="newest">Mới đăng</option>
                    <option value="fee">Chi phí thấp</option>
                  </select>
                </label>
              </div>
              {error ? (
                <div className="empty-state">
                  <Icon name="bolt" size={35} />
                  <h3>Chưa kết nối được sân chơi</h3>
                  <p>{error}</p>
                  <button className="button" onClick={refresh}>
                    Thử lại
                  </button>
                </div>
              ) : loading ? (
                <div
                  className="matches-grid"
                  aria-label="Đang tải kèo"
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
                  {result.total > result.limit && (
                    <div className="pagination">
                      <button
                        className="button"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => p - 1)}
                      >
                        Trang trước
                      </button>
                      <span>
                        Trang {page} / {Math.ceil(result.total / result.limit)}
                      </span>
                      <button
                        className="button"
                        disabled={page * result.limit >= result.total}
                        onClick={() => setPage((p) => p + 1)}
                      >
                        Trang sau
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="empty-state">
                  <Icon name="search" size={36} />
                  <h3>Chưa tìm thấy kèo phù hợp</h3>
                  <p>Thử đổi bộ lọc, hoặc tự tạo kèo và rủ đồng đội nhé.</p>
                  <div>
                    <button className="button" onClick={resetDiscover}>
                      Xóa bộ lọc
                    </button>
                    <button className="button primary" onClick={create}>
                      Tạo kèo mới
                    </button>
                  </div>
                </div>
              )}
              <p className="listing-note">
                <Icon name="users" size={16} />
                Cùng xây dựng sân chơi thân thiện. Đến đúng giờ, tôn trọng đồng
                đội.
              </p>
            </>
          )}

          {view === "opponents" && (
            <>
              <div className="page-heading">
                <div>
                  <p className="eyebrow">
                    <span />
                    ĐỘI ĐẤU ĐỘI · BÓNG ĐÁ CẦN THƠ
                  </p>
                  <h1>
                    Tìm đối thủ<span>.</span>
                  </h1>
                  <p>
                    Đăng kèo bóng đá sân 5 hoặc sân 7, nhận yêu cầu từ các đội
                    và chọn đối thủ ngay.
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
              <div className="search-bar">
                <Icon name="search" size={22} />
                <input
                  aria-label="Tìm kèo đối thủ theo tên kèo hoặc tên sân"
                  value={oppSearchInput}
                  onChange={(e) => setOppSearchInput(e.target.value)}
                  placeholder="Tìm tên đội, tên kèo, sân bóng tại Cần Thơ…"
                />
                {oppSearchInput && (
                  <button
                    className="icon-button"
                    aria-label="Xóa tìm kiếm đối thủ"
                    onClick={() => setOppSearchInput("")}
                  >
                    <Icon name="close" size={17} />
                  </button>
                )}
                <span className="search-hint">TÌM ĐỐI THỦ</span>
              </div>
              <div className="filter-bar opponent-filters">
                <div className="filter-control">
                  <SportIcon sport="football" size={17} />
                  <select
                    aria-label="Loại sân"
                    value={oppPitchSize}
                    onChange={(e) => {
                      setOppPitchSize(e.target.value as "" | "5" | "7");
                      setOppPage(1);
                    }}
                  >
                    <option value="">Tất cả loại sân</option>
                    <option value="5">Sân 5 người</option>
                    <option value="7">Sân 7 người</option>
                  </select>
                </div>
                <div className="filter-control">
                  <Icon name="pin" size={17} />
                  <input
                    aria-label="Khu vực"
                    list="can-tho-districts-filter"
                    value={oppDistrictInput}
                    onChange={(e) => setOppDistrictInput(e.target.value)}
                    placeholder="Tất cả khu vực"
                  />
                  <datalist id="can-tho-districts-filter">
                    {CAN_THO_DISTRICTS.map((d) => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                </div>
                <div className="filter-control">
                  <Icon name="calendar" size={17} />
                  <input
                    type="date"
                    aria-label="Ngày thi đấu (giờ Việt Nam)"
                    value={oppDate}
                    onChange={(e) => {
                      setOppDate(e.target.value);
                      if (!e.target.value) setOppTimeSlot("");
                      setOppPage(1);
                    }}
                  />
                </div>
                <div className="filter-control">
                  <Icon name="clock" size={17} />
                  <select
                    aria-label="Khung giờ thi đấu"
                    value={oppTimeSlot}
                    onChange={(e) => {
                      const next = e.target.value as TimeSlot;
                      setOppTimeSlot(next);
                      if (next && !oppDate) setOppDate(todayVietnamDate());
                      setOppPage(1);
                    }}
                  >
                    <option value="">Cả ngày</option>
                    {Object.entries(TIME_SLOTS).map(([id, slot]) => (
                      <option key={id} value={id}>
                        {slot.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="filter-control">
                  <Icon name="filter" size={17} />
                  <select
                    aria-label="Trình độ đối thủ"
                    value={oppLevel}
                    onChange={(e) => {
                      setOppLevel(e.target.value);
                      setOppPage(1);
                    }}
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
                    checked={oppOnlyLooking}
                    onChange={(e) => {
                      setOppOnlyLooking(e.target.checked);
                      setOppPage(1);
                    }}
                  />
                  Chỉ kèo đang tìm đối thủ
                </label>
                {oppFiltersActive && (
                  <button
                    className="text-button reset"
                    onClick={resetOpponents}
                  >
                    Xóa bộ lọc
                  </button>
                )}
              </div>
              <div className="results-heading">
                <h2>
                  Kèo tìm đối thủ{" "}
                  <span className="count">
                    {oppLoading ? "…" : (oppResult?.total ?? 0)}
                  </span>
                </h2>
                <label>
                  Sắp xếp:
                  <select
                    aria-label="Sắp xếp kèo đối thủ"
                    value={oppSort}
                    onChange={(e) => {
                      setOppSort(e.target.value);
                      setOppPage(1);
                    }}
                  >
                    <option value="soonest">Sắp diễn ra</option>
                    <option value="newest">Mới đăng</option>
                  </select>
                </label>
              </div>
              {oppError ? (
                <div className="empty-state">
                  <Icon name="bolt" size={35} />
                  <h3>Chưa tải được kèo tìm đối thủ</h3>
                  <p>{oppError}</p>
                  <button className="button" onClick={refresh}>
                    Thử lại
                  </button>
                </div>
              ) : oppLoading ? (
                <div
                  className="matches-grid"
                  aria-label="Đang tải kèo tìm đối thủ"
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
              ) : oppResult?.items.length ? (
                <>
                  <div className="matches-grid">
                    {oppResult.items.map((m) => (
                      <MatchCard key={m.id} match={m} onSelect={openMatch} />
                    ))}
                  </div>
                  {oppResult.total > oppResult.limit && (
                    <div className="pagination">
                      <button
                        className="button"
                        disabled={oppPage <= 1}
                        onClick={() => setOppPage((p) => p - 1)}
                      >
                        Trang trước
                      </button>
                      <span>
                        Trang {oppPage} /{" "}
                        {Math.ceil(oppResult.total / oppResult.limit)}
                      </span>
                      <button
                        className="button"
                        disabled={oppPage * oppResult.limit >= oppResult.total}
                        onClick={() => setOppPage((p) => p + 1)}
                      >
                        Trang sau
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="empty-state">
                  <Icon name="users" size={36} />
                  <h3>Chưa có kèo tìm đối thủ phù hợp</h3>
                  <p>
                    Thử đổi bộ lọc loại sân, khu vực, thời gian hoặc đăng kèo
                    để các đội khác gửi lời thách đấu.
                  </p>
                  <div>
                    {oppFiltersActive && (
                      <button className="button" onClick={resetOpponents}>
                        Xóa bộ lọc
                      </button>
                    )}
                    <button className="button primary" onClick={createOpponent}>
                      Đăng kèo tìm đối thủ
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {view === "mine" && (
            <>
              <div className="page-heading">
                <div>
                  <p className="eyebrow">LỊCH HẸN TRÊN SÂN</p>
                  <h1>
                    Kèo của tôi<span>.</span>
                  </h1>
                  <p>
                    Theo dõi kèo bạn tổ chức, yêu cầu đã gửi và các trận đã chọn
                    đối thủ.
                  </p>
                </div>
              </div>
              {!sessionReady ? (
                <p className="notice">Đang kiểm tra phiên đăng nhập…</p>
              ) : !user ? (
                <SignIn onClick={() => setModal("login")} />
              ) : (
                <>
                  <div className="my-summary four">
                    <div>
                      <span>Tôi tổ chức</span>
                      <strong>
                        {mine.hosted.length.toString().padStart(2, "0")}
                      </strong>
                    </div>
                    <div>
                      <span>Tôi xin tham gia</span>
                      <strong>
                        {mine.requests.length.toString().padStart(2, "0")}
                      </strong>
                    </div>
                    <div>
                      <span>Kèo tôi đối đầu</span>
                      <strong>
                        {mine.opponents.length.toString().padStart(2, "0")}
                      </strong>
                    </div>
                    <div>
                      <span>Yêu cầu chờ bạn duyệt</span>
                      <strong>
                        {pendingCount.toString().padStart(2, "0")}
                      </strong>
                    </div>
                  </div>
                  <div className="my-tabs">
                    <button
                      className={tab === "hosted" ? "selected" : ""}
                      onClick={() => setTab("hosted")}
                    >
                      Tôi tổ chức ({mine.hosted.length})
                    </button>
                    <button
                      className={tab === "requests" ? "selected" : ""}
                      onClick={() => setTab("requests")}
                    >
                      Tôi xin tham gia ({mine.requests.length})
                    </button>
                    <button
                      className={tab === "opponents" ? "selected" : ""}
                      onClick={() => setTab("opponents")}
                    >
                      Kèo tôi đối đầu ({mine.opponents.length})
                    </button>
                    <button
                      className="text-button"
                      onClick={refresh}
                      disabled={mineLoading}
                    >
                      Làm mới
                    </button>
                  </div>
                  {mineError ? (
                    <div className="error" role="alert">
                      {mineError}
                      <button className="text-button" onClick={refresh}>
                        Thử lại
                      </button>
                    </div>
                  ) : mineLoading ? (
                    <p className="notice">Đang tải kèo của bạn…</p>
                  ) : (
                    <div className="matches-grid">
                      {tab === "hosted"
                        ? mine.hosted.map((m) => (
                            <MatchCard
                              key={m.id}
                              match={m}
                              onSelect={openMatch}
                              label={
                                m.matchType === "opponent" && m.opponentStatus
                                  ? m.pendingCount &&
                                    m.opponentStatus === "looking"
                                    ? `${m.pendingCount} đội gửi yêu cầu đấu`
                                    : opponentStatusLabels[m.opponentStatus]
                                  : m.pendingCount
                                    ? `${m.pendingCount} yêu cầu đang chờ duyệt`
                                    : "Bạn là chủ kèo"
                              }
                            />
                          ))
                        : tab === "requests"
                          ? mine.requests.map((r) => (
                              <MatchCard
                                key={r.id}
                                match={r.match}
                                onSelect={openMatch}
                                label={requestLabelFor(r)}
                              />
                            ))
                          : mine.opponents.map((m) => (
                              <MatchCard
                                key={m.id}
                                match={m}
                                onSelect={openMatch}
                                label={
                                  m.selectedOpponent
                                    ? `Đối thủ đã chọn: ${m.selectedOpponent.teamName}`
                                    : "Đã chọn đối thủ"
                                }
                              />
                            ))}
                    </div>
                  )}
                  {!mineLoading && !mineError && !activeMineCount && (
                    <div className="empty-state">
                      <Icon name="calendar" size={36} />
                      <h3>
                        {tab === "hosted"
                          ? "Kèo đầu tiên bắt đầu từ bạn"
                          : tab === "requests"
                            ? "Chưa có yêu cầu nào"
                            : "Chưa có kèo đối đầu đã chốt"}
                      </h3>
                      <p>
                        {tab === "hosted"
                          ? "Chọn sân, chọn giờ và đăng kèo tìm đồng đội hoặc tìm đối thủ."
                          : tab === "requests"
                            ? "Các yêu cầu xin tham gia hoặc thách đấu (kể cả chờ duyệt, bị từ chối hoặc đã rút) sẽ hiện ở đây."
                            : "Các kèo tìm đối thủ do bạn tổ chức và đã chọn đối thủ sẽ xuất hiện tại đây."}
                      </p>
                      <button
                        className="button primary"
                        onClick={
                          tab === "hosted"
                            ? create
                            : tab === "opponents"
                              ? createOpponent
                              : () => navigate("discover")
                        }
                      >
                        {tab === "hosted"
                          ? "Tạo kèo mới"
                          : tab === "opponents"
                            ? "Đăng kèo tìm đối thủ"
                            : "Khám phá kèo"}
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {view === "history" && (
            <>
              <div className="page-heading">
                <div>
                  <p className="eyebrow">CÁC TRẬN ĐÃ QUA</p>
                  <h1>
                    Lịch sử<span>.</span>
                  </h1>
                  <p>
                    Gồm các kèo đã kết thúc hoặc bị hủy mà bạn tổ chức, đã có
                    suất tham gia hoặc đã được chọn làm đối thủ.
                  </p>
                </div>
              </div>
              {!sessionReady ? (
                <p className="notice">Đang kiểm tra phiên đăng nhập…</p>
              ) : !user ? (
                <SignIn onClick={() => setModal("login")} />
              ) : (
                <>
                  <div className="results-heading">
                    <h2>
                      Kèo trong lịch sử{" "}
                      <span className="count">
                        {historyLoading ? "…" : (history?.total ?? 0)}
                      </span>
                    </h2>
                    <div className="history-actions">
                      <button
                        className="text-button"
                        onClick={() => {
                          setTab("requests");
                          navigate("mine");
                        }}
                      >
                        Tra cứu yêu cầu bị từ chối / đã rút
                      </button>
                      <button
                        className="text-button"
                        onClick={refresh}
                        disabled={historyLoading}
                      >
                        Làm mới
                      </button>
                    </div>
                  </div>
                  {historyError ? (
                    <div className="error" role="alert">
                      {historyError}
                      <button className="text-button" onClick={refresh}>
                        Thử lại
                      </button>
                    </div>
                  ) : historyLoading ? (
                    <div
                      className="matches-grid"
                      aria-label="Đang tải lịch sử kèo"
                      aria-busy="true"
                    >
                      {[1, 2, 3].map((n) => (
                        <div className="skeleton-card" key={n}>
                          <div />
                          <span />
                          <span />
                          <span />
                        </div>
                      ))}
                    </div>
                  ) : history?.items.length ? (
                    <>
                      <div className="matches-grid">
                        {history.items.map((m) => (
                          <MatchCard
                            key={m.id}
                            match={m}
                            onSelect={openMatch}
                            label={
                              m.myRole
                                ? `Vai trò: ${historyRoleLabels[m.myRole]}`
                                : undefined
                            }
                          />
                        ))}
                      </div>
                      {history.total > history.limit && (
                        <div className="pagination">
                          <button
                            className="button"
                            disabled={historyPage <= 1}
                            onClick={() => setHistoryPage((p) => p - 1)}
                          >
                            Trang trước
                          </button>
                          <span>
                            Trang {historyPage} /{" "}
                            {Math.ceil(history.total / history.limit)}
                          </span>
                          <button
                            className="button"
                            disabled={
                              historyPage * history.limit >= history.total
                            }
                            onClick={() => setHistoryPage((p) => p + 1)}
                          >
                            Trang sau
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="empty-state">
                      <Icon name="clock" size={36} />
                      <h3>Chưa có kèo nào trong lịch sử</h3>
                      <p>
                        Kèo đã kết thúc hoặc bị hủy có bạn tham gia sẽ xuất hiện
                        dạng card tại đây. Bạn có thể xem các yêu cầu bị từ
                        chối, tự rút hoặc còn chờ ở tab Tôi xin tham gia.
                      </p>
                      <div>
                        <button
                          className="button"
                          onClick={() => {
                            setTab("requests");
                            navigate("mine");
                          }}
                        >
                          Xem Tôi xin tham gia
                        </button>
                        <button
                          className="button primary"
                          onClick={() => navigate("opponents")}
                        >
                          Tìm đối thủ
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {view === "profile" && (
            <>
              <div className="page-heading">
                <div>
                  <p className="eyebrow">ĐỒNG ĐỘI ƠI, CHÀO BẠN</p>
                  <h1>
                    Hồ sơ cá nhân<span>.</span>
                  </h1>
                  <p>Để mọi người hiểu hơn về bạn trước khi cùng ra sân.</p>
                </div>
              </div>
              {!sessionReady ? (
                <p className="notice">Đang tải hồ sơ…</p>
              ) : !user ? (
                <SignIn onClick={() => setModal("login")} />
              ) : (
                <div className="profile-layout">
                  <div className="profile-identity">
                    <span className="avatar huge">{initials(user.name)}</span>
                    <h2>{user.name}</h2>
                    <p>{user.phoneNumber}</p>
                    <span>
                      <Icon name="pin" size={16} />
                      {user.city}
                    </span>
                    <button className="text-button danger" onClick={logout}>
                      <Icon name="logout" size={16} />
                      Đăng xuất
                    </button>
                  </div>
                  <div className="profile-form">
                    <h2>Thông tin của bạn</h2>
                    <ProfileForm
                      user={user}
                      onSuccess={(updated) => {
                        setUser(updated);
                        refresh();
                        notify("Đã cập nhật hồ sơ của bạn.");
                      }}
                    />
                  </div>
                  <CommunityPanel key={user.id} moderator={!!user.moderator} />
                </div>
              )}
            </>
          )}
        </main>
        <footer className="page-footer">
          <span>© {new Date().getFullYear()} KèoThểThao</span>
          <span>Gặp nhau trên sân.</span>
        </footer>
      </div>
      {toast && (
        <div className="toast" role="status">
          <Icon name="bolt" size={18} />
          {toast}
          <button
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
          subtitle="Một tài khoản, nhiều cuộc hẹn trên sân."
          onClose={() => setModal(null)}
        >
          <AuthForm
            key={modal}
            register={modal === "register"}
            onSwitch={() => setModal(modal === "login" ? "register" : "login")}
            onSuccess={(account) => {
              setUser(account);
              setModal(null);
              notify(`Chào ${account.name}, cùng lên kèo nhé!`);
            }}
          />
        </Modal>
      )}
      {(modal === "create" || modal === "edit") && (
        <Modal
          wide
          title={modal === "edit" ? "Chỉnh sửa kèo" : "Lên kèo, tìm đồng đội"}
          subtitle="Chủ động một cuộc hẹn, kết nối thêm đam mê."
          onClose={() => setModal(null)}
        >
          <MatchForm
            initial={modal === "edit" ? editMatch : undefined}
            onSuccess={(match) => {
              setModal(null);
              setSelected(match);
              refresh();
              notify(
                modal === "edit"
                  ? "Đã lưu thay đổi kèo."
                  : "Kèo mới đã sẵn sàng đón đồng đội!",
              );
            }}
          />
        </Modal>
      )}
      {(modal === "create-opponent" || modal === "edit-opponent") && (
        <Modal
          wide
          title={
            modal === "edit-opponent"
              ? "Chỉnh sửa kèo tìm đối thủ"
              : "Đăng kèo đội đấu đội"
          }
          subtitle="Điền thông tin sân 5 hoặc sân 7 và số liên hệ để các đội khác gửi yêu cầu đấu."
          onClose={() => setModal(null)}
        >
          <OpponentMatchForm
            initial={modal === "edit-opponent" ? editMatch : undefined}
            defaultPhone={user?.phoneNumber}
            onSuccess={(match) => {
              setModal(null);
              setSelected(match);
              refresh();
              notify(
                modal === "edit-opponent"
                  ? "Đã lưu thay đổi kèo đối thủ."
                  : "Đã đăng kèo tìm đối thủ!",
              );
            }}
          />
        </Modal>
      )}
      {selected && !modal && (
        <Modal
          wide
          title={selected.title}
          onClose={() => {
            ++sequence.current;
            setSelected(null);
          }}
        >
          <MatchDetail
            key={selected.id}
            initial={selected}
            user={user}
            ownRequest={mine.requests.find((r) => r.match.id === selected.id)}
            onLogin={() => {
              setSelected(null);
              setModal("login");
            }}
            onChanged={refresh}
            onEdit={(match) => {
              setEditMatch(match);
              setSelected(null);
              setModal(
                match.matchType === "opponent" ? "edit-opponent" : "edit",
              );
            }}
          />
        </Modal>
      )}
    </div>
  );
}

function SignIn({ onClick }: { onClick: () => void }) {
  return (
    <div className="empty-state">
      <Icon name="user" size={40} />
      <h3>Đăng nhập để vào đội hình</h3>
      <p>Kèo đã tạo, yêu cầu đã gửi và lịch sử của bạn sẽ xuất hiện ở đây.</p>
      <button className="button primary" onClick={onClick}>
        Đăng nhập
        <Icon name="arrow" size={18} />
      </button>
    </div>
  );
}
