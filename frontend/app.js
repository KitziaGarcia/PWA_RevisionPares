let currentRole = null; 
let currentUserId = null; 
let currentUserName = null; 
let selectedArticleId = null;
let selectedEditorArticleId = null;

window.addEventListener("DOMContentLoaded", () => {
  initDB();
  checkSavedRole();
});

function checkSavedRole() {
  const saved = localStorage.getItem('currentRole');
  const savedUserId = localStorage.getItem('currentUserId');
  const savedUserName = localStorage.getItem('currentUserName');
  
  if (saved) {
    currentRole = saved;
    currentUserId = savedUserId ? parseInt(savedUserId) : null;
    currentUserName = savedUserName;
    showView(saved);
  }
}

function selectRole(role) {
  if (role === 'editor') {
    currentRole = 'editor';
    currentUserId = null;
    currentUserName = 'Editor';
    localStorage.setItem('currentRole', 'editor');
    localStorage.setItem('currentUserName', 'Editor');
    showView('editor');
  } else {
    showUserSelector(role);
  }
}

async function showUserSelector(role) {
  const selector = document.getElementById('userSelector');
  const dropdown = document.getElementById('userSelectorDropdown');
  const label = document.getElementById('userSelectorLabel');
  
  label.textContent = role === 'autor' ? 'Selecciona tu usuario (Autor):' : 'Selecciona tu usuario (Revisor):';
  dropdown.innerHTML = '<option value="">— Seleccionar —</option>';
  dropdown.dataset.role = role;
  
  // Cargar usuarios desde IDB primero
  let users = await dbGetAll('users') || [];
  const filteredUsers = users.filter(u => u.role === role);
  
  if (filteredUsers.length > 0) {
    filteredUsers.forEach(user => {
      const option = document.createElement('option');
      option.value = user.id;
      option.textContent = user.name;
      dropdown.appendChild(option);
    });
  }
  
  selector.classList.add('visible');
}

function confirmUserSelection() {
  const dropdown = document.getElementById('userSelectorDropdown');
  const userId = dropdown.value;
  const role = dropdown.dataset.role;
  
  if (!userId) {
    showToast('Por favor selecciona un usuario', 'error');
    return;
  }
  
  const userName = dropdown.options[dropdown.selectedIndex].text;
  
  currentRole = role;
  currentUserId = parseInt(userId);
  currentUserName = userName;
  
  localStorage.setItem('currentRole', role);
  localStorage.setItem('currentUserId', userId);
  localStorage.setItem('currentUserName', userName);
  
  showView(role);
}

function showView(role) {
  document.getElementById('roleSelectionScreen').style.display = 'none';
  document.getElementById('editorView').classList.remove('active');
  document.getElementById('autorView').classList.remove('active');
  document.getElementById('revisorView').classList.remove('active');
  
  document.getElementById('currentRoleDisplay').style.display = 'block';
  document.getElementById('changeRoleBtn').style.display = 'block';
  
  if (role === 'editor') {
    document.getElementById('currentRoleDisplay').textContent = ' Editor';
    document.getElementById('editorView').classList.add('active');
    loadEditorData();
  } else if (role === 'autor') {
    document.getElementById('currentRoleDisplay').textContent = ` ${currentUserName}`;
    document.getElementById('autorView').classList.add('active');
    loadAutorData();
  } else if (role === 'revisor') {
    document.getElementById('currentRoleDisplay').textContent = ` ${currentUserName}`;
    document.getElementById('revisorView').classList.add('active');
    loadRevisorData();
  }
}

function changeRole() {
  if (!confirm('¿Cambiar de rol? Se perderá la selección actual.')) return;
  
  localStorage.removeItem('currentRole');
  localStorage.removeItem('currentUserId');
  localStorage.removeItem('currentUserName');
  
  currentRole = null;
  currentUserId = null;
  currentUserName = null;
  selectedArticleId = null;
  selectedEditorArticleId = null;
  
  document.getElementById('currentRoleDisplay').style.display = 'none';
  document.getElementById('changeRoleBtn').style.display = 'none';
  document.getElementById('userSelector').classList.remove('visible');
  
  document.getElementById('editorView').classList.remove('active');
  document.getElementById('autorView').classList.remove('active');
  document.getElementById('revisorView').classList.remove('active');
  document.getElementById('roleSelectionScreen').style.display = 'flex';
}

async function loadEditorData() {
  await loadReviewersDropdown();
  await renderEditorTable();
}

async function loadReviewersDropdown() {
  const select = document.getElementById('reviewerSelect');
  select.innerHTML = '<option value="">— Seleccionar —</option>';
  
  const reviewers = await dbGetAll('users') || [];
  reviewers.filter(u => u.role === 'revisor').forEach(r => {
    const option = document.createElement('option');
    option.value = r.id;
    option.textContent = r.name;
    select.appendChild(option);
  });
}

async function renderEditorTable() {
  const articles = await dbGetAll('articles') || [];
  const assignments = await dbGetAll('assignments') || [];
  const reviews = await dbGetAll('reviews') || [];
  const users = await dbGetAll('users') || [];
  
  const search = document.getElementById('editorSearchInput').value.toLowerCase();
  const filter = document.getElementById('editorFilterStatus').value.toLowerCase();
  
  const filtered = articles.filter(a => {
    const matchTitle = a.title.toLowerCase().includes(search);
    const matchStatus = filter === "" || a.status.toLowerCase() === filter;
    return matchTitle && matchStatus;
  });
  
  document.getElementById('editorResultsCount').textContent =
    filtered.length === articles.length
      ? `${articles.length} artículo${articles.length !== 1 ? 's' : ''}`
      : `${filtered.length} de ${articles.length}`;
  
  const tbody = document.getElementById('editorTableBody');
  tbody.innerHTML = '';
  
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty-msg">No hay artículos que coincidan.</td></tr>`;
    return;
  }
  
  filtered.forEach(article => {
    const author = users.find(u => u.id === article.author_id);
    const assignment = assignments.find(a => a.article_id === article.id);
    const reviewer = assignment ? users.find(u => u.id === assignment.reviewer_id) : null;
    const artReviews = reviews.filter(r => r.article_id === article.id);
    
    const tr = document.createElement('tr');
    if (article.id === selectedEditorArticleId) tr.classList.add('selected-row');
    
    tr.innerHTML = `
      <td>
        ${escapeHtml(article.title)}
        ${artReviews.length > 0 ? `
          <button class="badge-review-count" onclick="toggleReviews(${article.id})">
             ${artReviews.length} revisión${artReviews.length > 1 ? 'es' : ''}
          </button>` : ''}
      </td>
      <td>${author ? escapeHtml(author.name) : 'Desconocido'}</td>
      <td>${statusBadge(article.status)}</td>
      <td>${reviewer ? escapeHtml(reviewer.name) : '<span style="color:var(--muted);">Sin asignar</span>'}</td>
      <td>
        <button class="btn-select ${article.id === selectedEditorArticleId ? 'active' : ''}" 
                onclick="selectEditorArticle(${article.id}, '${escapeHtml(article.title)}', '${author ? escapeHtml(author.name) : 'Desconocido'}')">
          Asignar
        </button>
      </td>
    `;
    tbody.appendChild(tr);
    
    // Revisiones expandibles
    if (artReviews.length > 0) {
      const reviewTr = document.createElement('tr');
      reviewTr.id = `reviews-${article.id}`;
      reviewTr.style.display = 'none';
      reviewTr.innerHTML = `
        <td colspan="5" style="padding:0;">
          <div class="reviews-panel">
            ${artReviews.map((r, i) => {
              const reviewerUser = users.find(u => u.id === r.reviewer_id);
              return `
                <div class="review-card">
                  <div class="review-card-header">
                    Revisión #${i + 1} — ${reviewerUser ? escapeHtml(reviewerUser.name) : 'Desconocido'}
                    <span class="badge ${r.recommendation === 'aceptar' ? 'badge-aceptado' : 'badge-rechazado'}">
                      ${r.recommendation === 'aceptar' ? 'OK Aceptado' : ' Rechazado'}
                    </span>
                  </div>
                  ${r.strengths ? `<div class="review-field"><span class="review-label">Fortalezas</span><p>${escapeHtml(r.strengths)}</p></div>` : ''}
                  ${r.weaknesses ? `<div class="review-field"><span class="review-label">Debilidades</span><p>${escapeHtml(r.weaknesses)}</p></div>` : ''}
                  ${r.section_comments ? `<div class="review-field"><span class="review-label">Comentarios</span><p>${escapeHtml(r.section_comments)}</p></div>` : ''}
                </div>
              `;
            }).join('')}
          </div>
        </td>
      `;
      tbody.appendChild(reviewTr);
    }
  });
}

function selectEditorArticle(id, title, author) {
  selectedEditorArticleId = id;
  document.getElementById('editorArticleId').value = id;
  document.getElementById('editorSelectedTitle').textContent = title;
  document.getElementById('editorSelectedAuthor').textContent = 'Autor: ' + author;
  document.getElementById('editorNoSelection').style.display = 'none';
  document.getElementById('editorSelectedArticle').style.display = 'block';
  renderEditorTable();
  showToast(`"${title}" seleccionado`, 'success');
}

function clearEditorSelection() {
  selectedEditorArticleId = null;
  document.getElementById('editorArticleId').value = '';
  document.getElementById('editorNoSelection').style.display = 'block';
  document.getElementById('editorSelectedArticle').style.display = 'none';
  document.getElementById('assignmentForm').reset();
  renderEditorTable();
}

document.getElementById('assignmentForm')?.addEventListener('submit', async function(e) {
  e.preventDefault();
  
  const articleId = parseInt(document.getElementById('editorArticleId').value);
  const reviewerId = parseInt(document.getElementById('reviewerSelect').value);
  
  if (!articleId || !reviewerId) {
    showToast('Selecciona un articulo y un revisor', 'error');
    return;
  }
  
  try {
    // Verificar si ya existe una asignación
    const existingAssignments = await dbGetAll('assignments');
    const existing = existingAssignments.find(a => 
      a.article_id === articleId && a.reviewer_id === reviewerId
    );
    
    if (existing) {
      showToast('Este revisor ya esta asignado a este articulo', 'error');
      return;
    }
    
    // Guardar asignación en IDB primero
    const assignment = {
      article_id: articleId,
      reviewer_id: reviewerId,
      synced: false
    };
    
    const assignmentId = await new Promise((resolve, reject) => {
      const tx = db.transaction('assignments', 'readwrite');
      const req = tx.objectStore('assignments').add(assignment);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    
    assignment.id = assignmentId;
    
    // Actualizar estado del artículo
    const article = await dbGet('articles', articleId);
    if (article) {
      article.status = 'en revision';
      article.synced = false;
      await dbPut('articles', article);
    }
    
    // Agregar a la cola de sincronización
    await addToQueue('assignment', { article_id: articleId, reviewer_id: reviewerId });
    
    showToast('Revisor asignado correctamente', 'success');
    clearEditorSelection();
    
  } catch (err) {
    console.error(err);
    showToast('Error al asignar revisor', 'error');
  }
});

// VISTA DE AUTOR
async function loadAutorData() {
  await renderAutorTable();
}

async function renderAutorTable() {
  const articles = await dbGetAll('articles') || [];
  const reviews = await dbGetAll('reviews') || [];
  const users = await dbGetAll('users') || [];
  const search = document.getElementById('autorSearchInput').value.toLowerCase();
  
  const myArticles = articles.filter(a => a.author_id === currentUserId);
  const filtered = myArticles.filter(a => a.title.toLowerCase().includes(search));
  
  document.getElementById('autorResultsCount').textContent =
    filtered.length === myArticles.length
      ? `${myArticles.length} articulo${myArticles.length !== 1 ? 's' : ''}`
      : `${filtered.length} de ${myArticles.length}`;
  
  const tbody = document.getElementById('autorTableBody');
  tbody.innerHTML = '';
  
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="empty-msg">No tienes articulos enviados.</td></tr>`;
    return;
  }
  
  filtered.forEach(article => {
    const date = article.created_at ? new Date(article.created_at).toLocaleDateString() : '-';
    const artReviews = reviews.filter(r => r.article_id === article.id);
    const hasReviews = artReviews.length > 0;
    
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>
        ${escapeHtml(article.title)}
        ${hasReviews ? `
          <button class="badge-review-count" onclick="toggleReviews(${article.id})">
            ${artReviews.length} revision${artReviews.length > 1 ? 'es' : ''}
          </button>` : ''}
      </td>
      <td>${statusBadge(article.status)}</td>
      <td style="font-size:0.7rem; color:var(--muted);">${date}</td>
      <td>
        <span class="badge ${article.synced ? 'badge-synced' : 'badge-pending'}">
          ${article.synced ? 'sync' : 'pendiente'}
        </span>
      </td>
    `;
    tbody.appendChild(tr);
    
    // Revisiones expandibles
    if (hasReviews) {
      const reviewTr = document.createElement('tr');
      reviewTr.id = `reviews-${article.id}`;
      reviewTr.style.display = 'none';
      reviewTr.innerHTML = `
        <td colspan="4" style="padding:0;">
          <div class="reviews-panel">
            ${artReviews.map((r, i) => {
              const reviewerUser = users.find(u => u.id === r.reviewer_id);
              return `
                <div class="review-card">
                  <div class="review-card-header">
                    Revision #${i + 1} - ${reviewerUser ? escapeHtml(reviewerUser.name) : 'Desconocido'}
                    <span class="badge ${r.recommendation === 'aceptar' ? 'badge-aceptado' : 'badge-rechazado'}">
                      ${r.recommendation === 'aceptar' ? 'Aceptado' : 'Rechazado'}
                    </span>
                  </div>
                  ${r.strengths ? `<div class="review-field"><span class="review-label">Fortalezas</span><p>${escapeHtml(r.strengths)}</p></div>` : ''}
                  ${r.weaknesses ? `<div class="review-field"><span class="review-label">Debilidades</span><p>${escapeHtml(r.weaknesses)}</p></div>` : ''}
                  ${r.section_comments ? `<div class="review-field"><span class="review-label">Comentarios</span><p>${escapeHtml(r.section_comments)}</p></div>` : ''}
                </div>
              `;
            }).join('')}
          </div>
        </td>
      `;
      tbody.appendChild(reviewTr);
    }
  });
}

document.getElementById('uploadForm')?.addEventListener('submit', async function(e) {
  e.preventDefault();
  
  const title = document.getElementById('articleTitle').value.trim();
  const fileInput = document.getElementById('pdfFile');
  const file = fileInput.files[0];
  
  if (!title) {
    showToast('Ingresa un título', 'error');
    return;
  }
  
  if (!file) {
    showToast('Selecciona un archivo PDF', 'error');
    return;
  }
  
  if (file.size > 10 * 1024 * 1024) {
    showToast('El archivo es demasiado grande (máx. 10MB)', 'error');
    return;
  }
  
  try {
    const base64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    
    const article = {
      title,
      author_id: currentUserId,
      pdf_data: base64,
      status: 'enviado',
      synced: false,
      created_at: new Date().toISOString()
    };
    
    const articleId = await new Promise((resolve, reject) => {
      const tx = db.transaction('articles', 'readwrite');
      const req = tx.objectStore('articles').add(article);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    
    article.id = articleId;
    
    await addToQueue('article', article);
    showToast('Artículo guardado offline OK', 'success');
    
    this.reset();
    renderAutorTable();
    
  } catch (err) {
    console.error(err);
    showToast('Error al subir el artículo', 'error');
  }
});

// VISTA DE REVISOR
async function loadRevisorData() {
  await renderRevisorTable();
}

async function renderRevisorTable() {
  const articles = await dbGetAll('articles') || [];
  const assignments = await dbGetAll('assignments') || [];
  const reviews = await dbGetAll('reviews') || [];
  const users = await dbGetAll('users') || [];
  
  const search = document.getElementById('revisorSearchInput').value.toLowerCase();
  const filter = document.getElementById('revisorFilterStatus').value.toLowerCase();
  
  // Filtrar solo artículos asignados a este revisor
  const myAssignments = assignments.filter(a => a.reviewer_id === currentUserId);
  const myArticleIds = myAssignments.map(a => a.article_id);
  const myArticles = articles.filter(a => myArticleIds.includes(a.id));
  
  const filtered = myArticles.filter(a => {
    const matchTitle = a.title.toLowerCase().includes(search);
    const matchStatus = filter === "" || a.status.toLowerCase() === filter;
    return matchTitle && matchStatus;
  });
  
  document.getElementById('revisorResultsCount').textContent =
    filtered.length === myArticles.length
      ? `${myArticles.length} artículo${myArticles.length !== 1 ? 's' : ''}`
      : `${filtered.length} de ${myArticles.length}`;
  
  const tbody = document.getElementById('revisorTableBody');
  tbody.innerHTML = '';
  
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty-msg">No tienes artículos asignados.</td></tr>`;
    return;
  }
  
  filtered.forEach(article => {
    const author = users.find(u => u.id === article.author_id);
    const artReviews = reviews.filter(r => r.article_id === article.id && r.reviewer_id === currentUserId);
    
    const tr = document.createElement('tr');
    if (article.id === selectedArticleId) tr.classList.add('selected-row');
    
    tr.innerHTML = `
      <td>
        ${escapeHtml(article.title)}
        ${artReviews.length > 0 ? `
          <button class="badge-review-count" onclick="toggleReviews(${article.id})">
             ${artReviews.length} revisión${artReviews.length > 1 ? 'es' : ''}
          </button>` : ''}
      </td>
      <td>${author ? escapeHtml(author.name) : 'Desconocido'}</td>
      <td>${statusBadge(article.status)}</td>
      <td>
        <span class="badge ${article.synced ? 'badge-synced' : 'badge-pending'}">
          ${article.synced ? ' sync' : ' pendiente'}
        </span>
      </td>
      <td>
        <button class="btn-select ${article.id === selectedArticleId ? 'active' : ''}"
                onclick="selectArticle(${article.id}, '${escapeHtml(article.title)}', '${author ? escapeHtml(author.name) : 'Desconocido'}')">
          Revisar
        </button>
      </td>
    `;
    tbody.appendChild(tr);
    
    // Revisiones expandibles
    if (artReviews.length > 0) {
      const reviewTr = document.createElement('tr');
      reviewTr.id = `reviews-${article.id}`;
      reviewTr.style.display = 'none';
      reviewTr.innerHTML = `
        <td colspan="5" style="padding:0;">
          <div class="reviews-panel">
            ${artReviews.map((r, i) => `
              <div class="review-card">
                <div class="review-card-header">
                  Revisión #${i + 1}
                  <span class="badge ${r.recommendation === 'aceptar' ? 'badge-aceptado' : 'badge-rechazado'}">
                    ${r.recommendation === 'aceptar' ? 'OK Aceptado' : ' Rechazado'}
                  </span>
                </div>
                ${r.strengths ? `<div class="review-field"><span class="review-label">Fortalezas</span><p>${escapeHtml(r.strengths)}</p></div>` : ''}
                ${r.weaknesses ? `<div class="review-field"><span class="review-label">Debilidades</span><p>${escapeHtml(r.weaknesses)}</p></div>` : ''}
                ${r.section_comments ? `<div class="review-field"><span class="review-label">Comentarios</span><p>${escapeHtml(r.section_comments)}</p></div>` : ''}
              </div>
            `).join('')}
          </div>
        </td>
      `;
      tbody.appendChild(reviewTr);
    }
  });
}

function selectArticle(id, title, author) {
  selectedArticleId = id;
  document.getElementById('reviewArticleId').value = id;
  document.getElementById('selectedTitle').textContent = title;
  document.getElementById('selectedAuthor').textContent = 'Autor: ' + author;
  document.getElementById('revisorNoSelection').style.display = 'none';
  document.getElementById('selectedArticleInfo').classList.add('visible');
  document.getElementById('reviewForm').style.display = 'block';
  
  // Mostrar PDF si existe
  showPdfViewer(id);
  
  renderRevisorTable();
  showToast(`"${title}" seleccionado`, 'success');
  document.getElementById('reviewForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function showPdfViewer(articleId) {
  const pdfViewerContainer = document.getElementById('pdfViewerContainer');
  
  try {
    const article = await dbGet('articles', articleId);
    
    if (article && article.pdf_data) {
      // Crear el visor de PDF
      pdfViewerContainer.innerHTML = `
        <div style="margin-top: 16px; padding: 12px; background: var(--cream); border-radius: 4px; border: 1px solid var(--border);">
          <div style="font-size: 0.6rem; letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted); margin-bottom: 8px;">
             Archivo PDF
          </div>
          <iframe 
            src="data:application/pdf;base64,${article.pdf_data}" 
            style="width: 100%; height: 500px; border: 1px solid var(--border); border-radius: 4px;"
            title="Visor de PDF">
          </iframe>
          <div style="font-size: 0.62rem; color: var(--muted); margin-top: 6px; text-align: center;">
            Si el PDF no se muestra, <a href="data:application/pdf;base64,${article.pdf_data}" download="${article.title}.pdf" style="color: var(--accent); text-decoration: underline;">descárgalo aquí</a>
          </div>
        </div>
      `;
    } else {
      pdfViewerContainer.innerHTML = `
        <div style="margin-top: 16px; padding: 20px; background: var(--cream); border-radius: 4px; border: 1px solid var(--border); text-align: center;">
          <div style="font-size: 0.7rem; color: var(--muted);">
             Este artículo no tiene PDF adjunto
          </div>
        </div>
      `;
    }
  } catch (err) {
    console.error('Error mostrando PDF:', err);
    pdfViewerContainer.innerHTML = '';
  }
}

function clearSelectedArticle() {
  selectedArticleId = null;
  document.getElementById('reviewArticleId').value = '';
  document.getElementById('selectedArticleInfo').classList.remove('visible');
  document.getElementById('revisorNoSelection').style.display = 'block';
  document.getElementById('reviewForm').style.display = 'none';
  document.getElementById('reviewForm').reset();
  
  // Limpiar visor de PDF
  const pdfViewerContainer = document.getElementById('pdfViewerContainer');
  if (pdfViewerContainer) pdfViewerContainer.innerHTML = '';
  
  renderRevisorTable();
}

document.getElementById('reviewForm')?.addEventListener('submit', async function(e) {
  e.preventDefault();
  
  const articleId = parseInt(document.getElementById('reviewArticleId').value);
  const recommendation = document.getElementById('recommendation').value;
  
  if (!articleId) {
    showToast('Selecciona un artículo primero', 'error');
    return;
  }
  if (!recommendation) {
    showToast('Elige una recomendación final', 'error');
    return;
  }
  
  const review = {
    article_id: articleId,
    reviewer_id: currentUserId,
    strengths: document.getElementById('strengths').value,
    weaknesses: document.getElementById('weaknesses').value,
    section_comments: document.getElementById('sectionComments').value,
    recommendation,
    synced: false
  };
  
  try {
    const reviewId = await new Promise((resolve, reject) => {
      const tx = db.transaction('reviews', 'readwrite');
      const req = tx.objectStore('reviews').add(review);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    review.id = reviewId;
    
    // Actualizar estado del artículo
    const article = await dbGet('articles', articleId);
    if (article) {
      article.status = recommendation === 'aceptar' ? 'revisado - aceptado' : 'revisado - rechazado';
      article.synced = false;
      await dbPut('articles', article);
    }
    
    // Usar nombres consistentes para el servidor
    await addToQueue('review', { 
      article_id: articleId, 
      reviewer_id: currentUserId,
      strengths: review.strengths,
      weaknesses: review.weaknesses,
      section_comments: review.section_comments,
      recommendation: review.recommendation
    });
    
    showToast('Revisión guardada offline OK', 'success');
    clearSelectedArticle();
    
  } catch (err) {
    console.error(err);
    showToast('Error al guardar la revisión', 'error');
  }
});

// UTILIDADES COMUNES

function toggleReviews(articleId) {
  const row = document.getElementById(`reviews-${articleId}`);
  if (row) row.style.display = row.style.display === 'none' ? 'table-row' : 'none';
}

function statusBadge(status) {
  const map = {
    'enviado': 'badge-enviado',
    'en revisión': 'badge-revision',
    'revisado - aceptado': 'badge-aceptado',
    'revisado - rechazado': 'badge-rechazado',
  };
  return `<span class="badge ${map[status] || 'badge-enviado'}">${status}</span>`;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

let toastTimer;
function showToast(msg, type = '') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'show ' + type;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; }, 3200);
}