let selectedArticleId = null;
let seeded = false; 

const SAMPLE_ARTICLES = [
  { title: "Inteligencia Artificial en Educación",     author: "Kitzia García",    status: "enviado",     synced: false },
  { title: "Blockchain y Seguridad en Redes",          author: "Carlos Pérez", status: "en revisión", synced: false },
  { title: "Redes Neuronales Aplicadas", author: "María García", status: "enviado",     synced: false },
  { title: "Ingeniería de Software Asistida con IA", author: "Juan Carlos García", status: "enviado",     synced: false },
];

window.addEventListener("DOMContentLoaded", () => initDB());

async function loadArticles() {
  if (seeded) { renderTable(); return; } 

  const articles = await dbGetAll("articles");
  if (articles.length === 0) {
    seeded = true;
    await seedSampleArticles();
  } else {
    seeded = true;
  }
  renderTable();
}

async function seedSampleArticles() {
  for (const a of SAMPLE_ARTICLES) {
    await new Promise((resolve, reject) => {
      const tx  = db.transaction("articles", "readwrite");
      const req = tx.objectStore("articles").add(a);
      req.onsuccess = resolve;
      req.onerror   = reject;
    });
  }
}

// Tabla
async function renderTable() {
  const articles = await dbGetAll("articles");
  const reviews  = await dbGetAll("reviews");
  const search   = document.getElementById("searchInput").value.toLowerCase();
  const filter   = document.getElementById("filterStatus").value.toLowerCase();

  const filtered = articles.filter(a => {
    const matchTitle  = a.title.toLowerCase().includes(search);
    const matchStatus = filter === "" || a.status.toLowerCase() === filter;
    return matchTitle && matchStatus;
  });

  document.getElementById("resultsCount").textContent =
    filtered.length === articles.length
      ? `${articles.length} artículo${articles.length !== 1 ? "s" : ""}`
      : `${filtered.length} de ${articles.length}`;

  const tbody = document.getElementById("dashboardBody");
  tbody.innerHTML = "";

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty-msg">No hay artículos que coincidan.</td></tr>`;
    return;
  }

  filtered.forEach(article => {
    const artReviews   = reviews.filter(r => r.articleId === article.id);
    const hasReviews   = artReviews.length > 0;
    const reviewRowId  = `reviews-${article.id}`;

    const tr = document.createElement("tr");
    if (article.id === selectedArticleId) tr.classList.add("selected-row");

    tr.innerHTML = `
      <td>
        ${escapeHtml(article.title)}
        ${hasReviews ? `
          <button class="badge-review-count" onclick="toggleReviews(${article.id})">
            ↺ ${artReviews.length} revisión${artReviews.length > 1 ? "es" : ""}
          </button>` : ""}
      </td>
      <td>${escapeHtml(article.author)}</td>
      <td>${statusBadge(article.status)}</td>
      <td>
        <span class="badge ${article.synced ? "badge-synced" : "badge-pending"}">
          ${article.synced ? "✔ sync" : "⏳ pendiente"}
        </span>
      </td>
      <td>
        <button
          class="btn-select ${article.id === selectedArticleId ? "active" : ""}"
          onclick="selectArticle(${article.id}, '${escapeHtml(article.title)}', '${escapeHtml(article.author)}')">
          Revisar
        </button>
      </td>
    `;
    tbody.appendChild(tr);

    if (hasReviews) {
      const reviewTr = document.createElement("tr");
      reviewTr.id = reviewRowId;
      reviewTr.style.display = "none";
      reviewTr.innerHTML = `
        <td colspan="5" style="padding:0;">
          <div class="reviews-panel">
            ${artReviews.map((r, i) => `
              <div class="review-card">
                <div class="review-card-header">
                  Revisión #${i + 1} —
                  <span class="badge ${r.recommendation === "aceptar" ? "badge-aceptado" : "badge-rechazado"}">
                    ${r.recommendation === "aceptar" ? "✓ Aceptado" : "✗ Rechazado"}
                  </span>
                </div>
                ${r.strengths       ? `<div class="review-field"><span class="review-label">Fortalezas</span><p>${escapeHtml(r.strengths)}</p></div>` : ""}
                ${r.weaknesses      ? `<div class="review-field"><span class="review-label">Debilidades</span><p>${escapeHtml(r.weaknesses)}</p></div>` : ""}
                ${r.sectionComments ? `<div class="review-field"><span class="review-label">Comentarios por sección</span><p>${escapeHtml(r.sectionComments)}</p></div>` : ""}
              </div>
            `).join("")}
          </div>
        </td>
      `;
      tbody.appendChild(reviewTr);
    }
  });
}

function toggleReviews(articleId) {
  const row = document.getElementById(`reviews-${articleId}`);
  if (row) row.style.display = row.style.display === "none" ? "table-row" : "none";
}

// Seleccionar articulo
function selectArticle(id, title, author) {
  selectedArticleId = id;
  document.getElementById("articleId").value              = id;
  document.getElementById("selectedTitle").textContent    = title;
  document.getElementById("selectedAuthor").textContent   = "Autor: " + author;
  document.getElementById("noSelectionMsg").style.display = "none";
  document.getElementById("selectedArticleInfo").classList.add("visible");
  document.getElementById("reviewForm").style.display     = "block";
  renderTable();
  showToast(`"${title}" seleccionado`, "success");
  document.getElementById("reviewForm").scrollIntoView({ behavior: "smooth", block: "start" });
}

function clearSelectedArticle() {
  selectedArticleId = null;
  document.getElementById("articleId").value = "";
  document.getElementById("selectedArticleInfo").classList.remove("visible");
  document.getElementById("noSelectionMsg").style.display = "block";
  document.getElementById("reviewForm").style.display     = "none";
  document.getElementById("reviewForm").reset();
  renderTable();
}

//Formulario de revision
document.getElementById("reviewForm").addEventListener("submit", async function (e) {
  e.preventDefault();

  const articleId      = parseInt(document.getElementById("articleId").value);
  const recommendation = document.getElementById("recommendation").value;

  if (!articleId)      { showToast("Selecciona un artículo primero", "error"); return; }
  if (!recommendation) { showToast("Elige una recomendación final", "error");  return; }

  const review = {
    articleId,
    strengths:       document.getElementById("strengths").value,
    weaknesses:      document.getElementById("weaknesses").value,
    sectionComments: document.getElementById("sectionComments").value,
    recommendation,
    synced: false
  };

  try {
    const reviewId = await new Promise((resolve, reject) => {
      const tx  = db.transaction("reviews", "readwrite");
      const req = tx.objectStore("reviews").add(review);
      req.onsuccess = () => resolve(req.result);
      req.onerror   = () => reject(req.error);
    });
    review.id = reviewId;

    // Actualizar estado del artículo
    const article = await dbGet("articles", articleId);
    if (article) {
      article.status = recommendation === "aceptar" ? "revisado - aceptado" : "revisado - rechazado";
      article.synced = false;
      await dbPut("articles", article);
    }

    await addToQueue("review", review);
    showToast("Revisión guardada offline ✓", "success");
    clearSelectedArticle(); 

  } catch (err) {
    console.error(err);
    showToast("Error al guardar la revisión", "error");
  }
});

function statusBadge(status) {
  const map = {
    "enviado":             "badge-enviado",
    "en revisión":         "badge-revision",
    "revisado - aceptado": "badge-aceptado",
    "revisado - rechazado":"badge-rechazado",
  };
  return `<span class="badge ${map[status] || "badge-enviado"}">${status}</span>`;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

let toastTimer;
function showToast(msg, type = "") {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.className   = "show " + type;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ""; }, 3200);
}