// IndexedDB

let db;

const connection = mysql.createConnection({
  host: "localhost",
  user: "root",
  password: "", 
  database: "revista"
});

function initDB() {
  const request = indexedDB.open("RevistaDB", 5);

  request.onupgradeneeded = function (e) {
    const d = e.target.result;

    if (d.objectStoreNames.contains("articles"))  d.deleteObjectStore("articles");
    if (d.objectStoreNames.contains("reviews"))   d.deleteObjectStore("reviews");
    if (d.objectStoreNames.contains("syncQueue")) d.deleteObjectStore("syncQueue");

    d.createObjectStore("articles",  { keyPath: "id", autoIncrement: true });
    const rev = d.createObjectStore("reviews", { keyPath: "id", autoIncrement: true });
    rev.createIndex("by_articleId", "articleId", { unique: false });
    d.createObjectStore("syncQueue", { keyPath: "id", autoIncrement: true });
  };

  request.onsuccess = function (e) {
    db = e.target.result;
    console.log("IndexedDB lista");
    loadArticles();
  };

  request.onerror = function (e) {
    console.error("Error abriendo IndexedDB:", e.target.error);
  };
}

function dbGetAll(storeName) {
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

function dbGet(storeName, key) {
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

function dbPut(storeName, record) {
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(storeName, "readwrite");
    const req = tx.objectStore(storeName).put(record);
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

function addToQueue(type, data) {
  return new Promise((resolve, reject) => {
    const tx  = db.transaction("syncQueue", "readwrite");
    const req = tx.objectStore("syncQueue").add({ type, data });
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

function removeFromQueue(id) {
  return new Promise((resolve, reject) => {
    const tx  = db.transaction("syncQueue", "readwrite");
    const req = tx.objectStore("syncQueue").delete(id);
    req.onsuccess = () => resolve();
    req.onerror   = () => reject(req.error);
  });
}

// Para el boton de reset
function resetDB() {
  if (!confirm("¿Borrar todos los datos y volver a los artículos de muestra?")) return;
  indexedDB.deleteDatabase("RevistaDB");
  location.reload();
}