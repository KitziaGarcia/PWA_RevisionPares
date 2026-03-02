const express = require("express");
const cors    = require("cors");
const db      = require("./db");

const app = express();
app.use(cors({ origin: "*" }));
app.use(express.json({ limit: "50mb" }));

// POST /sync 
app.post("/sync", (req, res) => {
  const { type, data } = req.body;

  if (!type || !data) {
    return res.status(400).json({ error: "Payload inválido" });
  }

  // Articulo
  if (type === "article") {
    db.query(
      "INSERT INTO articles (title, author, status) VALUES (?, ?, ?)",
      [data.title, data.author, data.status],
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

  // Revision
  if (type === "review") {
    const newStatus = data.recommendation === "aceptar"
      ? "revisado - aceptado"
      : "revisado - rechazado";

    const title  = data.articleTitle  || "Sin título";
    const author = data.articleAuthor || "Desconocido";

    // Insertar artículo si no existe 
    db.query(
      "INSERT IGNORE INTO articles (title, author, status) VALUES (?, ?, ?)",
      [title, author, "enviado"],
      (errInsert) => {
        if (errInsert) {
          console.error("Error asegurando artículo:", errInsert.message);
          return res.status(500).json({ error: errInsert.message });
        }

        // Obtener el ID del artículo 
        db.query(
          "SELECT id FROM articles WHERE title = ? AND author = ? LIMIT 1",
          [title, author],
          (errSelect, rows) => {
            if (errSelect || !rows || rows.length === 0) {
              console.error("No se encontró el artículo:", title, author);
              return res.status(500).json({ error: "No se pudo encontrar el artículo en BD" });
            }

            const mysqlArticleId = rows[0].id;

            // Insertar la revisión
            db.query(
              "INSERT INTO reviews (article_id, strengths, weaknesses, section_comments, recommendation) VALUES (?, ?, ?, ?, ?)",
              [mysqlArticleId, data.strengths || "", data.weaknesses || "", data.sectionComments || "", data.recommendation],
              (errReview, resultReview) => {
                if (errReview) {
                  console.error("Error insertando revisión:", errReview.message);
                  return res.status(500).json({ error: errReview.message });
                }

                // Actualizar estado del artículo
                db.query("UPDATE articles SET status = ? WHERE id = ?", [newStatus, mysqlArticleId]);

                console.log("Revisión insertada con ID:", resultReview.insertId);
                return res.json({ message: "Revisión sincronizada", serverId: resultReview.insertId });
              }
            );
          }
        );
      }
    );
    return;
  }

  res.status(400).json({ error: "Tipo desconocido: " + type });
});

// Get artículos para el tablero
app.get("/articles", (req, res) => {
  db.query("SELECT id, title, author, status FROM articles ORDER BY id DESC", (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.listen(3000, () => console.log("Servidor corriendo en http://localhost:3000"));