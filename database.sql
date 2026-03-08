CREATE DATABASE IF NOT EXISTS revista
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE revista;

DROP TABLE IF EXISTS reviews;
DROP TABLE IF EXISTS assignments;
DROP TABLE IF EXISTS articles;
DROP TABLE IF EXISTS users;

-- Usuarios (autores y revisores)
CREATE TABLE users (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(255) NOT NULL,
  role       ENUM('autor', 'revisor') NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Artículos
CREATE TABLE articles (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  title      VARCHAR(255) NOT NULL,
  author_id  INT NOT NULL,
  pdf_data   LONGTEXT,  -- Base64 del PDF
  status     VARCHAR(50) NOT NULL DEFAULT 'enviado',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (author_id) REFERENCES users(id)
);

-- Asignaciones (editor asigna artículos a revisores)
CREATE TABLE assignments (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  article_id  INT NOT NULL,
  reviewer_id INT NOT NULL,
  assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (article_id) REFERENCES articles(id),
  FOREIGN KEY (reviewer_id) REFERENCES users(id),
  UNIQUE KEY unique_assignment (article_id, reviewer_id)
);

-- Revisiones
CREATE TABLE reviews (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  article_id       INT NOT NULL,
  reviewer_id      INT NOT NULL,
  strengths        TEXT,
  weaknesses       TEXT,
  section_comments TEXT,
  recommendation   VARCHAR(20) NOT NULL,
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (article_id) REFERENCES articles(id),
  FOREIGN KEY (reviewer_id) REFERENCES users(id)
);

-- Datos de prueba: Revisores
INSERT INTO users (name, role) VALUES 
  ('Daniela Durán', 'revisor'),
  ('Carlos Méndez', 'revisor'),
  ('Ana Martínez', 'revisor');

-- Datos de prueba: Autores
INSERT INTO users (name, role) VALUES 
  ('Kitzia García', 'autor'),
  ('Juan Carlos García', 'autor'),
  ('María García', 'autor'),
  ('Carlos Pérez', 'autor');