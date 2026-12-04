export default function PaginationControls({
  pagination,
  isLoading,
  onPageChange,
  itemLabel = "data",
  ariaLabel = "Navigasi halaman",
}) {
  if (!pagination) return null;

  const currentPage = Number(pagination.current_page);
  const lastPage = Number(pagination.last_page);
  const total = Number(pagination.total);
  const from = pagination.from ?? 0;
  const to = pagination.to ?? 0;

  return (
    <nav
      aria-label={ariaLabel}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "12px",
        flexWrap: "wrap",
        padding: "12px 4px",
      }}
    >
      <span style={{ color: "#475569", fontSize: "12px" }} aria-live="polite">
        Menampilkan {from}–{to} dari {total} {itemLabel}
      </span>
      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={isLoading || currentPage <= 1}
          aria-label="Halaman sebelumnya"
          style={{ minHeight: "40px", padding: "6px 12px" }}
        >
          Sebelumnya
        </button>
        <span style={{ minWidth: "100px", textAlign: "center" }}>
          Halaman {currentPage} dari {lastPage}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={isLoading || currentPage >= lastPage}
          aria-label="Halaman berikutnya"
          style={{ minHeight: "40px", padding: "6px 12px" }}
        >
          Berikutnya
        </button>
      </div>
    </nav>
  );
}
