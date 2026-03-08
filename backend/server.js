const express = require("express");
const cors    = require("cors");
const db      = require("./backend-db");

const app = express();
app.use(cors({ origin: "*" }));
app.use(express.json({ limit: "50mb" }));

// Obtener todos los revisores
app.get("/reviewers", (req, res) => {
  db.query("SELECT id, name FROM users WHERE role = 'revisor' ORDER BY name", (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Obtener todos los autores
app.get("/authors", (req, res) => {
  db.query("SELECT id, name FROM users WHERE role = 'autor' ORDER BY name", (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Obtener artículos con información completa
app.get("/articles", (req, res) => {
  const query = `
    SELECT 
      a.id, 
      a.title, 
      a.status, 
      a.pdf_data,
      a.created_at,
      u.id as author_id,
      u.name as author
    FROM articles a
    LEFT JOIN users u ON a.author_id = u.id
    ORDER BY a.id DESC
  `;
  
  db.query(query, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Obtener artículos de un autor específico
app.get("/articles/author/:authorId", (req, res) => {
  const { authorId } = req.params;
  const query = `
    SELECT 
      a.id, 
      a.title, 
      a.status, 
      a.pdf_data,
      a.created_at,
      u.name as author
    FROM articles a
    LEFT JOIN users u ON a.author_id = u.id
    WHERE a.author_id = ?
    ORDER BY a.id DESC
  `;
  
  db.query(query, [authorId], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Obtener artículos asignados a un revisor
app.get("/articles/reviewer/:reviewerId", (req, res) => {
  const { reviewerId } = req.params;
  const query = `
    SELECT 
      a.id, 
      a.title, 
      a.status, 
      a.pdf_data,
      a.created_at,
      u.name as author,
      u.id as author_id
    FROM articles a
    INNER JOIN assignments asn ON a.id = asn.article_id
    LEFT JOIN users u ON a.author_id = u.id
    WHERE asn.reviewer_id = ?
    ORDER BY a.id DESC
  `;
  
  db.query(query, [reviewerId], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Obtener todas las asignaciones
app.get("/assignments", (req, res) => {
  const query = `
    SELECT 
      asn.id,
      asn.article_id,
      asn.reviewer_id,
      a.title as article_title,
      r.name as reviewer_name
    FROM assignments asn
    LEFT JOIN articles a ON asn.article_id = a.id
    LEFT JOIN users r ON asn.reviewer_id = r.id
  `;
  
  db.query(query, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Asignar artículo a revisor
app.post("/assignments", (req, res) => {
  const { article_id, reviewer_id } = req.body;
  
  if (!article_id || !reviewer_id) {
    return res.status(400).json({ error: "article_id y reviewer_id son requeridos" });
  }
  
  // Actualizar estado del artículo a "en revisión"
  db.query("UPDATE articles SET status = 'en revisión' WHERE id = ?", [article_id], (errUpdate) => {
    if (errUpdate) {
      return res.status(500).json({ error: errUpdate.message });
    }
    
    db.query(
      "INSERT INTO assignments (article_id, reviewer_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE assigned_at = CURRENT_TIMESTAMP",
      [article_id, reviewer_id],
      (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "Asignación creada", id: result.insertId });
      }
    );
  });
});

// Eliminar asignación
app.delete("/assignments/:id", (req, res) => {
  const { id } = req.params;
  db.query("DELETE FROM assignments WHERE id = ?", [id], (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ message: "Asignación eliminada" });
  });
});

// Obtener revisiones de un artículo
app.get("/reviews/article/:articleId", (req, res) => {
  const { articleId } = req.params;
  const query = `
    SELECT 
      r.*,
      u.name as reviewer_name
    FROM reviews r
    LEFT JOIN users u ON r.reviewer_id = u.id
    WHERE r.article_id = ?
  `;
  
  db.query(query, [articleId], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Obtener todas las revisiones
app.get("/reviews", (req, res) => {
  const query = `
    SELECT 
      r.*,
      u.name as reviewer_name
    FROM reviews r
    LEFT JOIN users u ON r.reviewer_id = u.id
  `;
  
  db.query(query, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});


// SINCRONIZACIÓN
app.post("/sync", (req, res) => {
  const { type, data } = req.body;

  if (!type || !data) {
    return res.status(400).json({ error: "Payload inválido" });
  }

  // Sincronizar artículo nuevo
  if (type === "article") {
    db.query(
      "INSERT INTO articles (title, author_id, pdf_data, status) VALUES (?, ?, ?, ?)",
      [data.title, data.author_id, data.pdf_data || null, data.status || 'enviado'],
      (err, result) => {
        if (err) {
          console.error("Error insertando artículo:", err.message);
          return res.status(500).json({ error: err.message });
        }
        console.log("Artículo insertado con ID:", result.insertId);
        return res.json({ message: "Artículo sincronizado", serverId: result.insertId });
      }
    );
    return;
  }

  // Sincronizar revisión
  if (type === "review") {
    const newStatus = data.recommendation === "aceptar"
      ? "revisado - aceptado"
      : "revisado - rechazado";

    const articleId = data.articleId || data.article_id;
    const reviewerId = data.reviewerId || data.reviewer_id;

    db.query(
      "INSERT INTO reviews (article_id, reviewer_id, strengths, weaknesses, section_comments, recommendation) VALUES (?, ?, ?, ?, ?, ?)",
      [articleId, reviewerId, data.strengths || "", data.weaknesses || "", data.section_comments || data.sectionComments || "", data.recommendation],
      (err, result) => {
        if (err) {
          console.error("Error insertando revisión:", err.message);
          return res.status(500).json({ error: err.message });
        }

        // Actualizar estado del artículo
        db.query("UPDATE articles SET status = ? WHERE id = ?", [newStatus, articleId], (errUpdate) => {
          if (errUpdate) console.error("Error actualizando estado:", errUpdate.message);
        });

        console.log("Revisión insertada con ID:", result.insertId);
        return res.json({ message: "Revisión sincronizada", serverId: result.insertId });
      }
    );
    return;
  }

  // Sincronizar asignación
  if (type === "assignment") {
    db.query(
      "INSERT INTO assignments (article_id, reviewer_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE assigned_at = CURRENT_TIMESTAMP",
      [data.article_id, data.reviewer_id],
      (err, result) => {
        if (err) {
          console.error("Error insertando asignación:", err.message);
          return res.status(500).json({ error: err.message });
        }
        
        // Actualizar estado del artículo
        db.query("UPDATE articles SET status = 'en revisión' WHERE id = ?", [data.article_id]);
        
        return res.json({ message: "Asignación sincronizada", serverId: result.insertId });
      }
    );
    return;
  }

  res.status(400).json({ error: "Tipo desconocido: " + type });
});

app.listen(3000, () => console.log("Servidor corriendo en http://localhost:3000"));

app.post("/reset-database", (req, res) => {
  console.log("  RESETEANDO BASE DE DATOS...");
  
  // Borrar todas las revisiones
  db.query("DELETE FROM reviews", (err1) => {
    if (err1) {
      console.error("Error borrando reviews:", err1.message);
      return res.status(500).json({ error: err1.message });
    }
    
    // Borrar todas las asignaciones
    db.query("DELETE FROM assignments", (err2) => {
      if (err2) {
        console.error("Error borrando assignments:", err2.message);
        return res.status(500).json({ error: err2.message });
      }
      
      // Borrar TODOS los artículos
      db.query("DELETE FROM articles", (err3) => {
        if (err3) {
          console.error("Error borrando articles:", err3.message);
          return res.status(500).json({ error: err3.message });
        }
        
        // Reinsertar los 4 artículos predeterminados
        const defaultArticles = [
          { id: 1, title: 'Inteligencia Artificial en Educación', author_id: 4, status: 'enviado' },
          { id: 2, title: 'Blockchain y Seguridad en Redes', author_id: 7, status: 'enviado' },
          { id: 3, title: 'Redes Neuronales Aplicadas', author_id: 6, status: 'enviado' },
          { id: 4, title: 'Ingeniería de Software Asistida con IA', author_id: 5, status: 'enviado' }
        ];
        
        let insertedCount = 0;
        
        for (const article of defaultArticles) {
          db.query(
            "INSERT INTO articles (id, title, author_id, status) VALUES (?, ?, ?, ?)",
            [article.id, article.title, article.author_id, article.status],
            (errInsert) => {
              if (errInsert) {
                console.error("Error insertando artículo:", errInsert.message);
              } else {
                insertedCount++;
                console.log(` Artículo ${insertedCount}/4 insertado: ${article.title}`);
              }
              
              if (insertedCount === defaultArticles.length) {
                console.log(" Base de datos reseteada completamente");
                res.json({ 
                  message: "Base de datos reseteada correctamente",
                  articlesInserted: insertedCount
                });
              }
            }
          );
        }
      });
    });
  });
});