import { Select } from "./ThemedControls";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type DependencyList, type Dispatch, type ReactNode, type SetStateAction } from "react";
import {
  ChevronDown,
  ArrowLeft,
  LogOut,
  Menu,
  Moon,
  Monitor,
  RadioTower,
  Sun,
  Languages,
  X,
} from "lucide-react";
import { Link, NavLink, Outlet, matchPath, useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { IconButton } from "./IconButton";
import { useI18n } from "../lib/i18n";
import { useTheme, type ThemePreference } from "../lib/theme";
import { navigationGroups, navigationLabel } from "../lib/navigation";

const PageActionsContext = createContext<Dispatch<SetStateAction<ReactNode>> | null>(null);

export function usePageActions(actions: ReactNode, dependencies: DependencyList) {
  const setPageActions = useContext(PageActionsContext);

  useEffect(() => {
    if (!setPageActions) return;
    setPageActions(actions);
    return () => setPageActions(null);
  }, [setPageActions, ...dependencies]);
}

export function Layout() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const modelDetail = Boolean(matchPath("/models/:protocol/:modelId/*", location.pathname));
  const modelList = (location.state as { from?: string } | null)?.from ?? "/models";
  const organizationDetail = Boolean(matchPath("/organizations/:id", location.pathname));
  const isGrantKeys = location.pathname === "/grant-keys" || location.pathname.startsWith("/grant-keys/");
  const isJWTGrants = location.pathname === "/grant-keys" && new URLSearchParams(location.search).get("tab") === "jwt-grants";
  const queryClient = useQueryClient();
  const [pageActions, setPageActions] = useState<ReactNode>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const mobileNavToggle = useRef<HTMLButtonElement>(null);
  useEffect(() => setMobileNavOpen(false), [location.pathname]);
  const me = useQuery({ queryKey: ["me"], queryFn: api.me });
  const logout = useMutation({
    mutationFn: api.logout,
    onSuccess: async () => {
      await queryClient.clear();
      navigate("/login", { replace: true });
    },
  });

  return (
    <PageActionsContext.Provider value={setPageActions}>
      <div className="shell">
        <aside className={`sidebar${mobileNavOpen ? " mobile-nav-open" : ""}`} onKeyDown={(event) => {
          if (event.key === "Escape" && mobileNavOpen) {
            setMobileNavOpen(false);
            mobileNavToggle.current?.focus();
          }
        }}>
          <div className="brand">
            <div className="brand-mark">
              <RadioTower size={20} />
            </div>
            <div>
              <strong>{t("Transit Hub")}</strong>
              <span>{t("Admin Console")}</span>
            </div>
            <button ref={mobileNavToggle} className="mobile-nav-toggle" type="button" aria-label={t(mobileNavOpen ? "Close navigation" : "Open navigation")} aria-expanded={mobileNavOpen} aria-controls="main-navigation" onClick={() => setMobileNavOpen((open) => !open)}>
              {mobileNavOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
          <nav id="main-navigation" aria-label={t("Main navigation")}>
            {navigationGroups(me.data?.role ?? "super_admin").map(group => (
              <section className="nav-group" key={group.label} aria-label={t(group.label)}>
                <div className="nav-group-label">{t(group.label)}</div>
                <div className="nav-group-links">{group.items.map(item => (
                  <NavLink key={item.to} to={item.to} end={item.to === "/"} onClick={() => setMobileNavOpen(false)}>
                    <item.icon size={18} /><span>{t(item.shortLabel ?? item.label)}</span>
                  </NavLink>
                ))}</div>
              </section>
            ))}
          </nav>
          <div className="sidebar-footer">
            <UserMenu username={me.data?.user.username ?? t("Admin")} onLogout={() => logout.mutate()} />
          </div>
        </aside>
        <main className="main">
          <header className="topbar">
            <div className="topbar-heading">
            {modelDetail && <Link className="topbar-back-link" to={modelList}><ArrowLeft size={16} /><span>{t("Back to models")}</span></Link>}
            {organizationDetail && <Link className="topbar-back-link" to="/organizations"><ArrowLeft size={16} /><span>{t("Back to virtual organizations")}</span></Link>}
            <span className={`topbar-page${isGrantKeys ? " credential-navigation" : ""}`}>
              {isGrantKeys ? (
                <span role="navigation" aria-label={t("Authorization keys")} className="credential-navigation-links">
                  <Link to="/grant-keys" aria-current={!isJWTGrants ? "page" : undefined}>{t("API Keys")}</Link>
                  <Link to="/grant-keys?tab=jwt-grants" aria-current={isJWTGrants ? "page" : undefined}>{t("JWT Grants")}</Link>
                </span>
              ) : t(navigationLabel(location.pathname, me.data?.role ?? "super_admin"))}
            </span>
            </div>
            <div className="topbar-actions">{pageActions}</div>
          </header>
          <div className="main-content" key={location.pathname}><Outlet /></div>
        </main>
      </div>
    </PageActionsContext.Provider>
  );
}

function UserMenu({ username, onLogout }: { username: string; onLogout: () => void }) {
  const { locale, setLocale, t } = useI18n();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const handleClickOutside = useCallback((event: MouseEvent) => {
    if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
      setOpen(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [open, handleClickOutside]);

  return (
    <div className="sidebar-user-menu" ref={menuRef}>
      <button className="sidebar-user-trigger" onClick={() => setOpen((v) => !v)} type="button">
        <LogOut size={16} />
        <span className="trigger-label">{username}</span>
        <ChevronDown size={14} />
      </button>
      {open ? (
        <div className="sidebar-user-dropdown">
          <label className="sidebar-menu-select">
            <span>
              <Languages size={16} />
              {t("Language")}
            </span>
            <Select aria-label={t("Language")} value={locale} onChange={(event) => setLocale(event.target.value === "zh-CN" ? "zh-CN" : "en-US")}>
              <option value="zh-CN">中文</option>
              <option value="en-US">English</option>
            </Select>
          </label>
          <div className="sidebar-menu-select sidebar-menu-theme">
            <span>
              {themeIcon(theme)}
              {t("Theme")}
            </span>
            <div className="sidebar-theme-options" role="group" aria-label={t("Theme")}>
              {(["system", "light", "dark"] as const).map((preference) => (
                <IconButton
                  key={preference}
                  label={t(preference === "system" ? "System" : preference === "light" ? "Light" : "Dark")}
                  aria-pressed={theme === preference}
                  onClick={() => setTheme(preference)}
                >
                  {themeIcon(preference)}
                </IconButton>
              ))}
            </div>
          </div>
          <IconButton label={t("Logout")} onClick={onLogout} type="button">
            <LogOut size={16} />
          </IconButton>
        </div>
      ) : null}
    </div>
  );
}

function themeIcon(theme: ThemePreference) {
  if (theme === "light") return <Sun size={15} />;
  if (theme === "dark") return <Moon size={15} />;
  return <Monitor size={15} />;
}
