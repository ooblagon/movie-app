-- 02_views_procs.sql: procedures, triggers and (later) views. Runs after the data is loaded.
-- Uses DELIMITER, so run it with scripts/setup_db.py or the mysql client, not as one statement.

DROP TRIGGER IF EXISTS rating_released_insert;
DROP TRIGGER IF EXISTS rating_released_update;
DROP PROCEDURE IF EXISTS sp_check_released;

DELIMITER //

-- Rejects a movie that isn't out yet. A movie with no release date is allowed.
-- SIGNAL SQLSTATE '45000' reaches Python as MySQL error 1644, which the API turns into a 400.
CREATE PROCEDURE sp_check_released(IN p_movie_id INT)
BEGIN
    IF (SELECT release_date FROM movie WHERE movie_id = p_movie_id) > CURDATE() THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Can''t rate a movie that isn''t out yet';
    END IF;
END //

-- A rating can only be added, or moved to another movie, once that movie is released.
-- INSERT ... ON DUPLICATE KEY UPDATE fires the INSERT trigger first, so upserts are covered too.
CREATE TRIGGER rating_released_insert BEFORE INSERT ON rating
FOR EACH ROW
BEGIN
    CALL sp_check_released(NEW.movie_id);
END //

CREATE TRIGGER rating_released_update BEFORE UPDATE ON rating
FOR EACH ROW
BEGIN
    CALL sp_check_released(NEW.movie_id);
END //

DELIMITER ;
