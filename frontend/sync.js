const SERVER = "http://localhost:3000";

// ── Estado de conexión ───────────────────────
function updateSyncStatus() {
  const el = document.getElementById("syncStatus");
  if (navigator.onLine) {
    el.textContent = "● online";
    el.className   = "online";
  } else {
    el.textContent = "● offline";
    el.className   = "offline";
  }
}

window.addEventListener("online",  updateSyncStatus);
window.addEventListener("offline", updateSyncStatus);
document.addEventListener("DOMContentLoaded", updateSyncStatus);

// ── Sincronización manual ────────────────────
async function syncData() {
  // Verificar que el servidor está corriendo antes de intentar
  try {
    await fetch(`${SERVER}/articles`, { method: "GET", signal: AbortSignal.timeout(2000) });
  } catch {
    showToast("No se puede conectar al servidor — asegúrate de que está corriendo", "error");
    return;
  }

  let queue;
  try {
    queue = await dbGetAll("syncQueue");
  } catch (err) {
    showToast("Error leyendo la cola de sync", "error");
    return;
  }

  if (queue.length === 0) {
    showToast("Todo sincronizado, no hay pendientes ✓", "success");
    return;
  }

  let synced = 0;
  let failed  = 0;

  for (const item of queue) {
    try {
      const res = await fetch(`${SERVER}/sync`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify(item),
        signal:  AbortSignal.timeout(5000)
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const body = await res.json();

      // Marcar como sincronizado en IDB
      if (item.type === "article") {
        await markArticleSynced(item.data.id);
      }
      if (item.type === "review") {
        await markReviewSynced(item.data.id, item.data.articleId);
      }

      // Solo eliminar de la cola si el servidor lo aceptó
      await removeFromQueue(item.id);
      synced++;

    } catch (err) {
      console.warn("No se pudo sincronizar item", item.id, err.message);
      failed++;
    }
  }

  renderTable();

  if (failed === 0) {
    showToast(`Sincronización completa: ${synced} elemento(s) ✓`, "success");
  } else {
    showToast(`Sincronizados: ${synced} — Fallidos: ${failed} (reintenta después)`, "error");
  }
}

// ── Marcar artículo como synced por ID ────────
async function markArticleSynced(idbId) {
  if (!idbId) return;
  try {
    const article = await dbGet("articles", idbId);
    if (article) {
      article.synced = true;
      await dbPut("articles", article);
    }
  } catch (err) {
    console.warn("markArticleSynced error:", err);
  }
}

// ── Marcar review como synced ─────────────────
async function markReviewSynced(idbReviewId, idbArticleId) {
  if (idbReviewId) {
    try {
      const review = await dbGet("reviews", idbReviewId);
      if (review) {
        review.synced = true;
        await dbPut("reviews", review);
      }
    } catch (err) {
      console.warn("markReviewSynced error:", err);
    }
  }
  if (idbArticleId) {
    await markArticleSynced(idbArticleId);
  }
}