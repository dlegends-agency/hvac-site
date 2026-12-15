import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { Link } from "react-router-dom";
import type { NavItem } from "@/config/site";

export function MobileNavigation({ items, signedIn, onLogout }: { items: NavItem[]; signedIn: boolean; onLogout: () => void }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="xl:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="mobile-nav"
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((o) => !o)}
        className="grid size-10 place-items-center rounded-lg border border-slate-300 text-navy"
      >
        {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
      </button>
      {open && (
        <nav id="mobile-nav" aria-label="Mobile" className="absolute inset-x-0 top-16 border-b border-slate-200 bg-white px-4 py-3 shadow-lg">
          <ul>
            {items.map((item) => (
              <li key={item.href}>
                <Link to={item.href} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-3 text-base font-medium text-navy hover:bg-slate-50">
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              {signedIn ? (
                <button type="button" onClick={() => { setOpen(false); onLogout(); }} className="block w-full rounded-lg px-3 py-3 text-left text-base font-medium text-navy hover:bg-slate-50">Logout</button>
              ) : (
                <Link to="/contractor/login" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-3 text-base font-medium text-navy hover:bg-slate-50">Contractor Login</Link>
              )}
            </li>
          </ul>
        </nav>
      )}
    </div>
  );
}
