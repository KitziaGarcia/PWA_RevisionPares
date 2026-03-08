const SERVER = "http://localhost:3000";

//  Estado de conexión 
function updateSyncStatus() {
  const el = document.getElementById("syncStatus");
  if (!el) return;
  
  if (navigator.onLine) {
    el.textContent = "* online";
    el.className   = "online";
  } else {
    el.textContent = "* offline";
    el.className   = "offline";
  }
}

// Detectar cambios de conectividad
window.addEventListener("online",  () => {
  updateSyncStatus();
  showToast("Conexión restaurada OK", "success");
});

window.addEventListener("offline", () => {
  updateSyncStatus();
  showToast("Sin conexión - modo offline", "error");
});

// Actualizar estado al cargar
document.addEventListener("DOMContentLoaded", updateSyncStatus);

// Verificar conectividad periódicamente
setInterval(updateSyncStatus, 5000);

//  Sincronización manual 
async function syncData() {
  // Verificar que el servidor está corriendo
  try {
    await fetch(`${SERVER}/articles`, { method: "GET", signal: AbortSignal.timeout(2000) });
  } catch {
    showToast("No se puede conectar al servidor — asegúrate de que está corriendo", "error");
    return;
  }

  // Paso 1: PRIMERO subir cambios pendientes al servidor
  await uploadToServer();

  // Paso 2: LUEGO descargar datos del servidor
  await downloadFromServer();
  
  // Refrescar vista
  refreshCurrentView();
}

//  Descargar datos del servidor 
async function downloadFromServer() {
  try {
    showToast("Descargando datos del servidor...", "");
    
    // Descargar usuarios
    const usersRes = await fetch(`${SERVER}/authors`);
    const reviewersRes = await fetch(`${SERVER}/reviewers`);
    
    if (usersRes.ok && reviewersRes.ok) {
      const authors = await usersRes.json();
      const reviewers = await reviewersRes.json();
      
      // Combinar y actualizar usuarios
      const allUsers = [
        ...authors.map(a => ({ ...a, role: 'autor' })),
        ...reviewers.map(r => ({ ...r, role: 'revisor' }))
      ];
      
      for (const user of allUsers) {
        const existing = await dbGet('users', user.id);
        if (!existing) {
          await dbPut('users', user);
        }
      }
    }
    
    // Descargar artículos - evitar duplicados
    const articlesRes = await fetch(`${SERVER}/articles`);
    if (articlesRes.ok) {
      const serverArticles = await articlesRes.json();
      const localArticles = await dbGetAll('articles');
      
      for (const serverArticle of serverArticles) {
        // Buscar por ID O por título+autor (para evitar duplicados)
        const localArticle = localArticles.find(a => 
          a.id === serverArticle.id || 
          (a.title === serverArticle.title && a.author_id === serverArticle.author_id)
        );
        
        if (!localArticle) {
          // No existe localmente, agregarlo
          serverArticle.synced = true;
          await dbPut('articles', serverArticle);
        } else {
          // Ya existe localmente
          if (localArticle.id !== serverArticle.id) {
            // Tiene ID diferente (cliente vs servidor)
            // Borrar el viejo y agregar el del servidor
            const tx = db.transaction('articles', 'readwrite');
            await tx.objectStore('articles').delete(localArticle.id);
            serverArticle.synced = true;
            await dbPut('articles', serverArticle);
          } else if (localArticle.synced !== false) {
            // Mismo ID y está sincronizado, solo actualizar
            serverArticle.synced = true;
            await dbPut('articles', serverArticle);
          }
          // Si synced === false, no tocar (tiene cambios pendientes)
        }
      }
    }
    
    // Descargar asignaciones - sin borrar las pendientes
    const assignmentsRes = await fetch(`${SERVER}/assignments`);
    if (assignmentsRes.ok) {
      const serverAssignments = await assignmentsRes.json();
      const localAssignments = await dbGetAll('assignments');
      
      for (const serverAssignment of serverAssignments) {
        // Buscar por ID O por article_id + reviewer_id
        const localAssignment = localAssignments.find(a => 
          a.id === serverAssignment.id ||
          (a.article_id === serverAssignment.article_id && 
           a.reviewer_id === serverAssignment.reviewer_id)
        );
        
        if (!localAssignment) {
          // No existe, agregarla
          await dbPut('assignments', { 
            id: serverAssignment.id,
            article_id: serverAssignment.article_id, 
            reviewer_id: serverAssignment.reviewer_id,
            synced: true 
          });
        } else {
          // Ya existe
          if (localAssignment.id !== serverAssignment.id) {
            // ID diferente, borrar viejo y agregar nuevo
            const tx = db.transaction('assignments', 'readwrite');
            await tx.objectStore('assignments').delete(localAssignment.id);
            await dbPut('assignments', { 
              id: serverAssignment.id,
              article_id: serverAssignment.article_id, 
              reviewer_id: serverAssignment.reviewer_id,
              synced: true 
            });
          } else if (localAssignment.synced !== false) {
            // Mismo ID y sincronizado, actualizar
            await dbPut('assignments', { 
              id: serverAssignment.id,
              article_id: serverAssignment.article_id, 
              reviewer_id: serverAssignment.reviewer_id,
              synced: true 
            });
          }
          // Si synced === false, no tocar
        }
      }
    }
    
    // Descargar revisiones - evitar duplicados
    const reviewsRes = await fetch(`${SERVER}/reviews`);
    if (reviewsRes && reviewsRes.ok) {
      const serverReviews = await reviewsRes.json();
      const localReviews = await dbGetAll('reviews');
      
      for (const serverReview of serverReviews) {
        // Buscar por ID O por article_id + reviewer_id + recommendation
        const localReview = localReviews.find(r => 
          r.id === serverReview.id || 
          (r.article_id === serverReview.article_id && 
           r.reviewer_id === serverReview.reviewer_id &&
           r.recommendation === serverReview.recommendation)
        );
        
        if (!localReview) {
          // No existe, agregarla
          serverReview.synced = true;
          await dbPut('reviews', serverReview);
        } else {
          // Ya existe
          if (localReview.id !== serverReview.id) {
            // ID diferente, borrar viejo y agregar nuevo
            const tx = db.transaction('reviews', 'readwrite');
            await tx.objectStore('reviews').delete(localReview.id);
            serverReview.synced = true;
            await dbPut('reviews', serverReview);
          } else if (localReview.synced !== false) {
            // Mismo ID y sincronizado, actualizar
            serverReview.synced = true;
            await dbPut('reviews', serverReview);
          }
          // Si synced === false, no tocar
        }
      }
    }
    
  } catch (err) {
    console.error("Error descargando del servidor:", err);
  }
}

//  Subir cambios al servidor 
async function uploadToServer() {
  let queue;
  try {
    queue = await dbGetAll("syncQueue");
  } catch (err) {
    showToast("Error leyendo la cola de sync", "error");
    return;
  }

  if (queue.length === 0) {
    showToast("Todo sincronizado OK", "success");
    refreshCurrentView();
    return;
  }

  let synced = 0;
  let failed = 0;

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
      console.log("Sync exitoso:", item.type, body);

      // Marcar como sincronizado en IDB
      if (item.type === "article" && item.data.id) {
        await markArticleSynced(item.data.id);
      }
      if (item.type === "review") {
        if (item.data.id) {
          await markReviewSynced(item.data.id, item.data.article_id);
        }
        // NO actualizar el artículo aquí - el servidor ya lo hizo
        // Y lo bajaremos correctamente en downloadFromServer
      }
      if (item.type === "assignment" && item.data.article_id) {
        await markAssignmentSynced(item.data.article_id, item.data.reviewer_id);
      }

      await removeFromQueue(item.id);
      synced++;

    } catch (err) {
      console.warn("No se pudo sincronizar item", item.id, err.message);
      failed++;
    }
  }

  if (failed === 0) {
    showToast(`Sincronización completa: ${synced} elemento(s) OK`, "success");
  } else {
    showToast(`Sincronizados: ${synced} — Fallidos: ${failed}`, "error");
  }
}

//  Marcar elementos como sincronizados 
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

async function markAssignmentSynced(articleId, reviewerId) {
  try {
    const assignments = await dbGetAll("assignments");
    const assignment = assignments.find(a => 
      a.article_id === articleId && a.reviewer_id === reviewerId
    );
    if (assignment) {
      assignment.synced = true;
      await dbPut("assignments", assignment);
    }
  } catch (err) {
    console.warn("markAssignmentSynced error:", err);
  }
}

//  Refrescar la vista actual 
function refreshCurrentView() {
  if (currentRole === 'editor') {
    renderEditorTable();
  } else if (currentRole === 'autor') {
    renderAutorTable();
  } else if (currentRole === 'revisor') {
    renderRevisorTable();
  }
}