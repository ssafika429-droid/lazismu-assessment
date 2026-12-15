import { useEffect, useRef, useState } from "react";
import "../styles/alert.css";

/**
 * Pemberitahuan standar aplikasi. Satu komponen untuk semua halaman:
 *   error   (merah)   gagal menyimpan/mengirim, validasi gagal, akses ditolak
 *   warning (oranye)  data wajib belum lengkap, syarat belum terpenuhi
 *   success (hijau)   berhasil menyimpan/mengirim/menerbitkan
 *   info    (biru)    status proses, petunjuk
 *
 * - error/warning memakai role="alert", success/info memakai role="status" (dibaca pembaca layar).
 * - `items` menampilkan daftar bagian yang perlu diperbaiki; item boleh string atau
 *   { label, onClick } agar pengguna bisa langsung diarahkan ke bagian bermasalah.
 * - `focusOnShow` menggulir dan memindahkan fokus ke alert saat muncul (untuk hasil submit).
 * - `onClose` menampilkan tombol Tutup; pesan tidak pernah hilang sendiri.
 */
const ICONS = {
  error: "M12 8v5m0 3h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  warning: "M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  success: "M20 6 9 17l-5-5",
  info: "M12 16v-4m0-4h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z",
};

export default function Alert({
  variant = "info",
  title,
  children,
  items,
  onClose,
  focusOnShow = false,
  className = "",
  style,
  ...rest
}) {
  const ref = useRef(null);
  // Tutup berlaku untuk pesan yang sedang tampil; pesan baru (teks berbeda) muncul lagi.
  const messageKey = `${title ?? ""}|${typeof children === "string" ? children : ""}`;
  const [closedKey, setClosedKey] = useState(null);
  const assertive = variant === "error" || variant === "warning";

  useEffect(() => {
    if (!focusOnShow || !ref.current) return;
    ref.current.scrollIntoView?.({ block: "center", behavior: "smooth" });
    ref.current.focus?.({ preventScroll: true });
  }, [focusOnShow, children, title]);

  if (closedKey !== null && closedKey === messageKey) return null;

  return (
    <div
      ref={ref}
      role={assertive ? "alert" : "status"}
      tabIndex={focusOnShow ? -1 : undefined}
      className={`app-alert app-alert--${variant} ${className}`.trim()}
      style={style}
      {...rest}
    >
      <svg className="app-alert__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={ICONS[variant] ?? ICONS.info} />
      </svg>
      <div className="app-alert__body">
        {title && <strong className="app-alert__title">{title}</strong>}
        {children != null && children !== false && <div className="app-alert__text">{children}</div>}
        {items?.length > 0 && (
          <ol className="app-alert__items">
            {items.map((item, index) => {
              const label = typeof item === "string" ? item : item.label;
              return (
                <li key={`${index}-${label}`}>
                  {typeof item === "object" && item.onClick
                    ? <button type="button" className="app-alert__link" onClick={item.onClick}>{label}</button>
                    : label}
                </li>
              );
            })}
          </ol>
        )}
      </div>
      {onClose !== undefined && (
        <button
          type="button"
          className="app-alert__close"
          aria-label="Tutup pemberitahuan"
          onClick={() => { setClosedKey(messageKey); onClose?.(); }}
        >
          ×
        </button>
      )}
    </div>
  );
}
