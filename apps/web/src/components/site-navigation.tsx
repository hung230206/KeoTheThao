import Link from "next/link";
import { Icon, type IconName } from "./icons";

export const navigation = [
  {
    id: "discover",
    href: "/tim-dong-doi",
    title: "Tìm đồng đội",
    icon: "users",
  },
  { id: "opponent", href: "/tim-doi-thu", title: "Tìm đối thủ", icon: "grid" },
  { id: "mine", href: "/keo-cua-toi", title: "Kèo của tôi", icon: "calendar" },
  { id: "history", href: "/lich-su", title: "Lịch sử", icon: "clock" },
  { id: "profile", href: "/ho-so", title: "Hồ sơ", icon: "user" },
] as const satisfies readonly {
  id: string;
  href: string;
  title: string;
  icon: IconName;
}[];

export type SiteView = (typeof navigation)[number]["id"] | "publicProfile";

export function SiteNavigation({
  view,
  mobile = false,
  pendingCount = 0,
}: {
  view: SiteView;
  mobile?: boolean;
  pendingCount?: number;
}) {
  return (
    <nav
      className={mobile ? "mobile-nav" : undefined}
      aria-label={mobile ? "Điều hướng di động" : "Điều hướng chính"}
    >
      {navigation.map((item) => (
        <Link
          key={item.id}
          href={item.href}
          className={`${mobile ? "mobile-nav-link" : "nav-item"}${view === item.id ? " active" : ""}`}
          aria-label={item.title}
          aria-current={view === item.id ? "page" : undefined}
        >
          <Icon name={item.icon} size={mobile ? 18 : 20} />
          <span>{item.title}</span>
          {!mobile && item.id === "mine" && pendingCount > 0 && (
            <span className="nav-count">{pendingCount}</span>
          )}
        </Link>
      ))}
    </nav>
  );
}
