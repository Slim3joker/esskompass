-- Einmalige Übernahme: Gewicht und Wasser, die Assistenten bisher nur als Tageswert-Zeitreihe gespeichert haben,
-- in den Tagesstand (daily). Keine Doppelzählung: ein vorhandener Wert bleibt, beim Wasser gilt der größere Stand,
-- beim Gewicht die erste Messung des Tages nur, wenn noch keines eingetragen ist.
INSERT INTO `daily`(`user`,`date`,`water`,`weight`)
SELECT r.`user`,r.`date`,
 COALESCE(MIN(10000,CAST(ROUND(SUM(CASE WHEN r.`kind`='wasser' THEN r.`value` END)) AS INTEGER)),0),
 (SELECT w.`value` FROM `readings` w WHERE w.`user`=r.`user` AND w.`date`=r.`date` AND w.`kind`='gewicht' AND w.`value` BETWEEN 30 AND 350 ORDER BY w.`time`,w.`created` DESC,w.`rowid` DESC LIMIT 1)
FROM `readings` r
WHERE (r.`kind`='wasser' AND r.`value`>0) OR (r.`kind`='gewicht' AND r.`value` BETWEEN 30 AND 350)
GROUP BY r.`user`,r.`date`
ON CONFLICT(`user`,`date`) DO UPDATE SET `water`=MAX(`water`,excluded.`water`),`weight`=COALESCE(`weight`,excluded.`weight`);
