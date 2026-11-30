INSERT INTO packages (code, name)
SELECT 'DEMO-01', 'Sample Road Project Package'
WHERE NOT EXISTS (SELECT 1 FROM packages);
