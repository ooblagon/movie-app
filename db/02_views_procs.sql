-- 02_views_procs.sql: procedures, triggers and (later) views. Runs after the data is loaded.
-- Uses DELIMITER, so run it with scripts/setup_db.py or the mysql client, not as one statement.

DROP TRIGGER IF EXISTS rating_released_insert;
DROP TRIGGER IF EXISTS rating_released_update;
DROP TRIGGER IF EXISTS movie_pref_released_insert;
DROP TRIGGER IF EXISTS watched_released_insert;
DROP TRIGGER IF EXISTS rating_marks_watched;
DROP TRIGGER IF EXISTS movie_pref_marks_watched;
DROP TRIGGER IF EXISTS watched_leaves_watchlist;
DROP TRIGGER IF EXISTS unwatched_drops_rating;
DROP TRIGGER IF EXISTS watched_taste_insert;
DROP TRIGGER IF EXISTS watched_taste_delete;
DROP PROCEDURE IF EXISTS sp_mark_watched;
DROP PROCEDURE IF EXISTS sp_check_released;
DROP TRIGGER IF EXISTS rating_taste_insert;
DROP TRIGGER IF EXISTS rating_taste_update;
DROP TRIGGER IF EXISTS rating_taste_delete;
DROP TRIGGER IF EXISTS saved_taste_insert;
DROP TRIGGER IF EXISTS saved_taste_delete;
DROP TRIGGER IF EXISTS user_genre_pref_taste_insert;
DROP TRIGGER IF EXISTS user_genre_pref_taste_delete;
DROP TRIGGER IF EXISTS user_country_pref_taste_insert;
DROP TRIGGER IF EXISTS user_country_pref_taste_delete;
DROP TRIGGER IF EXISTS user_movie_pref_taste_insert;
DROP TRIGGER IF EXISTS user_movie_pref_taste_delete;
DROP TRIGGER IF EXISTS user_provider_pref_taste_insert;
DROP TRIGGER IF EXISTS user_provider_pref_taste_delete;
DROP TRIGGER IF EXISTS users_taste_min_rating;
DROP PROCEDURE IF EXISTS sp_touch_taste;

DELIMITER //

-- Rejects a movie that isn't out yet with the given message. A movie with no release date is allowed.
-- SIGNAL SQLSTATE '45000' reaches Python as MySQL error 1644, which the API turns into a 400.
CREATE PROCEDURE sp_check_released(IN p_movie_id INT, IN p_message VARCHAR(128))
BEGIN
    IF (SELECT release_date FROM movie WHERE movie_id = p_movie_id) > CURDATE() THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = p_message;
    END IF;
END //

-- A rating can only be added, or moved to another movie, once that movie is released.
-- INSERT ... ON DUPLICATE KEY UPDATE fires the INSERT trigger first, so upserts are covered too.
CREATE TRIGGER rating_released_insert BEFORE INSERT ON rating
FOR EACH ROW
BEGIN
    CALL sp_check_released(NEW.movie_id, 'Can''t rate a movie that isn''t out yet');
END //

CREATE TRIGGER rating_released_update BEFORE UPDATE ON rating
FOR EACH ROW
BEGIN
    CALL sp_check_released(NEW.movie_id, 'Can''t rate a movie that isn''t out yet');
END //

-- Onboarding picks are movies the user has seen and liked, so they must be out too.
CREATE TRIGGER movie_pref_released_insert BEFORE INSERT ON user_movie_pref
FOR EACH ROW
BEGIN
    CALL sp_check_released(NEW.movie_id, 'Pick movies that are already out');
END //

-- Watched: you can only have seen a released movie.
CREATE TRIGGER watched_released_insert BEFORE INSERT ON watched
FOR EACH ROW
BEGIN
    CALL sp_check_released(NEW.movie_id, 'Can''t mark a movie watched before it''s out');
END //

-- Marks a movie watched; already watched keeps the first watched_at.
CREATE PROCEDURE sp_mark_watched(IN p_user_id INT, IN p_movie_id INT)
BEGIN
    INSERT INTO watched (user_id, movie_id) VALUES (p_user_id, p_movie_id)
    ON DUPLICATE KEY UPDATE watched_at = watched_at;
END //

-- Rating a movie, or loving it during onboarding, means you've seen it.
CREATE TRIGGER rating_marks_watched AFTER INSERT ON rating
FOR EACH ROW CALL sp_mark_watched(NEW.user_id, NEW.movie_id) //

CREATE TRIGGER movie_pref_marks_watched AFTER INSERT ON user_movie_pref
FOR EACH ROW CALL sp_mark_watched(NEW.user_id, NEW.movie_id) //

-- A watched movie comes off the watchlist.
CREATE TRIGGER watched_leaves_watchlist AFTER INSERT ON watched
FOR EACH ROW
BEGIN
    DELETE FROM saved WHERE user_id = NEW.user_id AND movie_id = NEW.movie_id;
END //

-- Un-watching takes the rating (and its review) with it. Deleting only the rating keeps the movie watched.
CREATE TRIGGER unwatched_drops_rating AFTER DELETE ON watched
FOR EACH ROW
BEGIN
    DELETE FROM rating WHERE user_id = OLD.user_id AND movie_id = OLD.movie_id;
END //

-- Taste tracking: anything that changes what the engine sees about a user (ratings, saved and watched movies, preferences,
-- streaming services)
-- stamps users.taste_changed_at, so GET recommendations knows its latest run is out of date. AFTER triggers, so a
-- rejected write changes nothing. Foreign-key cascades don't fire triggers, so deleting a user stays quiet.
CREATE PROCEDURE sp_touch_taste(IN p_user_id INT)
BEGIN
    UPDATE users SET taste_changed_at = now(6) WHERE user_id = p_user_id;
END //

CREATE TRIGGER rating_taste_insert AFTER INSERT ON rating
FOR EACH ROW CALL sp_touch_taste(NEW.user_id) //

CREATE TRIGGER rating_taste_update AFTER UPDATE ON rating
FOR EACH ROW CALL sp_touch_taste(NEW.user_id) //

CREATE TRIGGER rating_taste_delete AFTER DELETE ON rating
FOR EACH ROW CALL sp_touch_taste(OLD.user_id) //

CREATE TRIGGER saved_taste_insert AFTER INSERT ON saved
FOR EACH ROW CALL sp_touch_taste(NEW.user_id) //

CREATE TRIGGER saved_taste_delete AFTER DELETE ON saved
FOR EACH ROW CALL sp_touch_taste(OLD.user_id) //

CREATE TRIGGER user_genre_pref_taste_insert AFTER INSERT ON user_genre_pref
FOR EACH ROW CALL sp_touch_taste(NEW.user_id) //

CREATE TRIGGER user_genre_pref_taste_delete AFTER DELETE ON user_genre_pref
FOR EACH ROW CALL sp_touch_taste(OLD.user_id) //

CREATE TRIGGER user_country_pref_taste_insert AFTER INSERT ON user_country_pref
FOR EACH ROW CALL sp_touch_taste(NEW.user_id) //

CREATE TRIGGER user_country_pref_taste_delete AFTER DELETE ON user_country_pref
FOR EACH ROW CALL sp_touch_taste(OLD.user_id) //

CREATE TRIGGER user_movie_pref_taste_insert AFTER INSERT ON user_movie_pref
FOR EACH ROW CALL sp_touch_taste(NEW.user_id) //

CREATE TRIGGER user_movie_pref_taste_delete AFTER DELETE ON user_movie_pref
FOR EACH ROW CALL sp_touch_taste(OLD.user_id) //

CREATE TRIGGER user_provider_pref_taste_insert AFTER INSERT ON user_provider_pref
FOR EACH ROW CALL sp_touch_taste(NEW.user_id) //

CREATE TRIGGER user_provider_pref_taste_delete AFTER DELETE ON user_provider_pref
FOR EACH ROW CALL sp_touch_taste(OLD.user_id) //

CREATE TRIGGER watched_taste_insert AFTER INSERT ON watched
FOR EACH ROW CALL sp_touch_taste(NEW.user_id) //

CREATE TRIGGER watched_taste_delete AFTER DELETE ON watched
FOR EACH ROW CALL sp_touch_taste(OLD.user_id) //

-- The minimum rating lives on users itself, so a BEFORE UPDATE trigger stamps the same row.
-- <=> is NULL-safe equality: changing NULL to 7.0, or back, counts as a change.
CREATE TRIGGER users_taste_min_rating BEFORE UPDATE ON users
FOR EACH ROW
BEGIN
    IF NOT (NEW.min_rating <=> OLD.min_rating) THEN
        SET NEW.taste_changed_at = now(6);
    END IF;
END //

DELIMITER ;
