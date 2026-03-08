// IndexedDB para el cliente

let db;

// Datos de muestra
const SAMPLE_USERS = [
  { id: 1, name: 'Daniela Durán', role: 'revisor' },
  { id: 2, name: 'Carlos Méndez', role: 'revisor' },
  { id: 3, name: 'Ana Martínez', role: 'revisor' },
  { id: 4, name: 'Kitzia García', role: 'autor' },
  { id: 5, name: 'Juan Carlos García', role: 'autor' },
  { id: 6, name: 'María García', role: 'autor' },
  { id: 7, name: 'Carlos Pérez', role: 'autor' }
];

const SAMPLE_ARTICLES = [
  { id: 1, title: 'Inteligencia Artificial en Educación', author_id: 4, status: 'enviado', synced: true },
  { id: 2, title: 'Blockchain y Seguridad en Redes', author_id: 7, status: 'enviado', synced: true },
  { id: 3, title: 'Redes Neuronales Aplicadas', author_id: 6, status: 'enviado', synced: true },
  { id: 4, title: 'Ingeniería de Software Asistida con IA', author_id: 5, status: 'enviado', synced: true },
];

function initDB() {
  const request = indexedDB.open('RevistaDB', 7);

  request.onupgradeneeded = function (e) {
    const d = e.target.result;

    // Eliminar stores antiguos si existen
    if (d.objectStoreNames.contains('articles')) d.deleteObjectStore('articles');
    if (d.objectStoreNames.contains('reviews')) d.deleteObjectStore('reviews');
    if (d.objectStoreNames.contains('syncQueue')) d.deleteObjectStore('syncQueue');
    if (d.objectStoreNames.contains('users')) d.deleteObjectStore('users');
    if (d.objectStoreNames.contains('assignments')) d.deleteObjectStore('assignments');

    // Crear stores nuevos
    const users = d.createObjectStore('users', { keyPath: 'id', autoIncrement: true });
    users.createIndex('by_role', 'role', { unique: false });

    const articles = d.createObjectStore('articles', { keyPath: 'id', autoIncrement: true });
    articles.createIndex('by_author', 'author_id', { unique: false });

    const reviews = d.createObjectStore('reviews', { keyPath: 'id', autoIncrement: true });
    reviews.createIndex('by_article', 'article_id', { unique: false });
    reviews.createIndex('by_reviewer', 'reviewer_id', { unique: false });

    const assignments = d.createObjectStore('assignments', { keyPath: 'id', autoIncrement: true });
    assignments.createIndex('by_article', 'article_id', { unique: false });
    assignments.createIndex('by_reviewer', 'reviewer_id', { unique: false });

    d.createObjectStore('syncQueue', { keyPath: 'id', autoIncrement: true });
  };

  request.onsuccess = function (e) {
    db = e.target.result;
    console.log('IndexedDB lista');
    seedDatabase();
  };

  request.onerror = function (e) {
    console.error('Error abriendo IndexedDB:', e.target.error);
  };
}

// Sembrar datos de muestra solo si la BD está vacía
async function seedDatabase() {
  try {
    const users = await dbGetAll('users');
    
    if (users.length === 0) {
      console.log('Sembrando datos de muestra...');
      
      // Insertar usuarios
      for (const user of SAMPLE_USERS) {
        await dbPut('users', user);
      }
      
      // Insertar artículos
      for (const article of SAMPLE_ARTICLES) {
        await dbPut('articles', article);
      }
      
      console.log('Datos de muestra insertados');
    }
  } catch (err) {
    console.error('Error sembrando datos:', err);
  }
}

function dbGetAll(storeName) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function dbGet(storeName, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function dbPut(storeName, record) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).put(record);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function addToQueue(type, data) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('syncQueue', 'readwrite');
    const req = tx.objectStore('syncQueue').add({ type, data });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function removeFromQueue(id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('syncQueue', 'readwrite');
    const req = tx.objectStore('syncQueue').delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

// Para el botón de reset
async function resetDB() {
  if (!confirm('¿Borrar todos los datos locales Y del servidor, y volver a los datos de muestra?')) return;
  
  try {
    // Intentar resetear el servidor primero
    const SERVER = "http://localhost:3000";
    showToast("Reseteando servidor...", "");
    
    const res = await fetch(`${SERVER}/reset-database`, {
      method: 'POST',
      signal: AbortSignal.timeout(5000)
    });
    
    if (res.ok) {
      showToast("Servidor reseteado OK", "success");
    } else {
      console.warn("No se pudo resetear el servidor (puede estar offline)");
    }
  } catch (err) {
    console.warn("Servidor no disponible, solo reseteando local:", err.message);
  }
  
  // Limpiar localStorage y resetear IndexedDB
  localStorage.clear();
  indexedDB.deleteDatabase('RevistaDB');
  
  // Recargar la página
  setTimeout(() => location.reload(), 500);
}