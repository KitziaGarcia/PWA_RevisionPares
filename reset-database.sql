USE revista;

-- Borrar todas las revisiones
DELETE FROM reviews;
SELECT '✓ Revisiones borradas' as Estado;

-- Borrar todas las asignaciones
DELETE FROM assignments;
SELECT '✓ Asignaciones borradas' as Estado;

-- Borrar TODOS los artículos (incluyendo predeterminados)
DELETE FROM articles;
SELECT '✓ Artículos borrados' as Estado;

-- Reinsertar los 4 artículos predeterminados LIMPIOS
INSERT INTO articles (id, title, author_id, status) VALUES
  (1, 'Inteligencia Artificial en Educación', 4, 'enviado'),
  (2, 'Blockchain y Seguridad en Redes', 7, 'enviado'),
  (3, 'Redes Neuronales Aplicadas', 6, 'enviado'),
  (4, 'Ingeniería de Software Asistida con IA', 5, 'enviado');
SELECT '✓ Artículos predeterminados insertados' as Estado;

-- Verificación: Mostrar estado final
SELECT '═══════════════════════════════════' as '';
SELECT 'ESTADO FINAL DE LA BASE DE DATOS' as '';
SELECT '═══════════════════════════════════' as '';

SELECT 'Artículos:' as Tabla, COUNT(*) as Total FROM articles;
SELECT id, title, status FROM articles ORDER BY id;

SELECT '' as '';
SELECT 'Asignaciones:' as Tabla, COUNT(*) as Total FROM assignments;

SELECT '' as '';
SELECT 'Revisiones:' as Tabla, COUNT(*) as Total FROM reviews;

SELECT '' as '';
SELECT 'Base de datos reseteada correctamente!' as Resultado;