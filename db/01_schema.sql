-- 01_schema.sql: tables for the Movie Recommender database

DROP TABLE IF EXISTS recommendation;
DROP TABLE IF EXISTS recommendation_run;
DROP TABLE IF EXISTS saved;
DROP TABLE IF EXISTS watched;
DROP TABLE IF EXISTS user_session;
DROP TABLE IF EXISTS rating;
DROP TABLE IF EXISTS user_provider_pref;
DROP TABLE IF EXISTS user_country_pref;
DROP TABLE IF EXISTS user_movie_pref;
DROP TABLE IF EXISTS user_genre_pref;
DROP TABLE IF EXISTS movie_provider;
DROP TABLE IF EXISTS movie_country;
DROP TABLE IF EXISTS movie_genre;
DROP TABLE IF EXISTS movie;
DROP TABLE IF EXISTS provider;
DROP TABLE IF EXISTS country;
DROP TABLE IF EXISTS genre;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS dataset_meta;

CREATE TABLE users (
    user_id     INT PRIMARY KEY AUTO_INCREMENT,
    username    VARCHAR(30) NOT NULL UNIQUE,
    password_hash  VARCHAR(255) NOT NULL,  -- argon2id string: algorithm, settings, salt and hash
    min_rating  DECIMAL(3,1) CHECK (min_rating BETWEEN 0 AND 10),
    taste_changed_at  DATETIME(6),  -- set by the triggers in 02_views_procs.sql, NULL = never changed
    created_at  DATETIME DEFAULT now()
);

-- One row per login. The token itself is only ever in the client; this keeps its SHA-256 (hex)
CREATE TABLE user_session (
    token_hash  CHAR(64) PRIMARY KEY,
    user_id     INT NOT NULL,
    created_at  DATETIME DEFAULT now(),
    expires_at  DATETIME NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
);

CREATE TABLE genre (
    genre_id  INT PRIMARY KEY,
    name      VARCHAR(30) NOT NULL UNIQUE
);

CREATE TABLE country (
    code  CHAR(2) PRIMARY KEY,
    name  VARCHAR(100) NOT NULL
);

CREATE TABLE dataset_meta (
    name   VARCHAR(50) PRIMARY KEY,
    value  VARCHAR(255) NOT NULL
);

CREATE TABLE movie (
    movie_id           INT PRIMARY KEY,
    title              VARCHAR(255) NOT NULL,
    original_title     VARCHAR(255),
    original_language  VARCHAR(10),
    overview           TEXT,
    release_date       DATE,
    runtime_min        SMALLINT,
    popularity         DECIMAL(10,4) NOT NULL DEFAULT 0,
    vote_average       DECIMAL(5,3) NOT NULL DEFAULT 0,
    vote_count         INT NOT NULL DEFAULT 0,
    poster_path        VARCHAR(255),
    backdrop_path      VARCHAR(255),
    logo_path          VARCHAR(255),
    video_key          VARCHAR(20),
    adult              TINYINT NOT NULL DEFAULT 0,
    imdb_id            VARCHAR(12) UNIQUE,
    imdb_rating        DECIMAL(3,1),
    age_rating         VARCHAR(10),
    awards             VARCHAR(255)
);

CREATE TABLE movie_genre (
    movie_id  INT,
    genre_id  INT,
    PRIMARY KEY (movie_id, genre_id),
    FOREIGN KEY (movie_id) REFERENCES movie (movie_id) ON DELETE CASCADE,
    FOREIGN KEY (genre_id) REFERENCES genre (genre_id) ON DELETE CASCADE
);

CREATE TABLE movie_country (
    movie_id  INT,
    code      CHAR(2),
    PRIMARY KEY (movie_id, code),
    FOREIGN KEY (movie_id) REFERENCES movie (movie_id) ON DELETE CASCADE,
    FOREIGN KEY (code) REFERENCES country (code) ON DELETE CASCADE
);

-- Streaming services (TMDb "watch providers"), e.g. Netflix or Disney Plus. Only services that carry at least one
-- movie in the snapshot are loaded
CREATE TABLE provider (
    provider_id  INT PRIMARY KEY,  -- TMDb's provider id
    name         VARCHAR(100) NOT NULL,
    logo_path    VARCHAR(255)      -- TMDb image path,
);

-- Which movies each service streams in which region, subscription only (TMDb's "flatrate": no rent or buy).
-- The snapshot only has 'US' rows for now; region is part of the key so more regions can be added later
CREATE TABLE movie_provider (
    movie_id     INT,
    provider_id  INT,
    region       CHAR(2),
    PRIMARY KEY (movie_id, provider_id, region),
    INDEX movie_provider_by_provider (provider_id, region),
    FOREIGN KEY (movie_id) REFERENCES movie (movie_id) ON DELETE CASCADE,
    FOREIGN KEY (provider_id) REFERENCES provider (provider_id) ON DELETE CASCADE,
    FOREIGN KEY (region) REFERENCES country (code)
);

CREATE TABLE user_genre_pref (
    user_id   INT,
    genre_id  INT,
    PRIMARY KEY (user_id, genre_id),
    FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE,
    FOREIGN KEY (genre_id) REFERENCES genre (genre_id) ON DELETE CASCADE
);

CREATE TABLE user_country_pref (
    user_id  INT,
    code     CHAR(2),
    PRIMARY KEY (user_id, code),
    FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE,
    FOREIGN KEY (code) REFERENCES country (code) ON DELETE CASCADE
);

-- The streaming services the user subscribes to (onboarding). Recommendations stick to these unless asked not to
CREATE TABLE user_provider_pref (
    user_id      INT,
    provider_id  INT,
    PRIMARY KEY (user_id, provider_id),
    FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE,
    FOREIGN KEY (provider_id) REFERENCES provider (provider_id) ON DELETE CASCADE
);

-- Movies the user picked as ones they like (onboarding): liked, but not rated
CREATE TABLE user_movie_pref (
    user_id   INT,
    movie_id  INT,
    PRIMARY KEY (user_id, movie_id),
    FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE,
    FOREIGN KEY (movie_id) REFERENCES movie (movie_id) ON DELETE CASCADE
);

CREATE TABLE rating (
    user_id     INT,
    movie_id    INT,
    rating      TINYINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    review      VARCHAR(500),
    created_at  DATETIME DEFAULT now(),
    updated_at  DATETIME DEFAULT now() ON UPDATE now(),
    PRIMARY KEY (user_id, movie_id),
    FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE,
    FOREIGN KEY (movie_id) REFERENCES movie (movie_id) ON DELETE CASCADE
);

CREATE TABLE saved (
    user_id   INT,
    movie_id  INT,
    saved_at  DATETIME DEFAULT now(),
    PRIMARY KEY (user_id, movie_id),
    FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE,
    FOREIGN KEY (movie_id) REFERENCES movie (movie_id) ON DELETE CASCADE
);

-- Movies the user has seen, rated or not. The triggers in 02_views_procs.sql keep it in step with ratings,
-- the watchlist (saved) and onboarding picks
CREATE TABLE watched (
    user_id     INT,
    movie_id    INT,
    watched_at  DATETIME DEFAULT now(),
    PRIMARY KEY (user_id, movie_id),
    FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE,
    FOREIGN KEY (movie_id) REFERENCES movie (movie_id) ON DELETE CASCADE
);

CREATE TABLE recommendation_run (
    run_id      INT PRIMARY KEY AUTO_INCREMENT,
    user_id     INT NOT NULL,
    created_at  DATETIME(6) DEFAULT now(6),  -- microseconds, to compare with users.taste_changed_at
    params      TEXT,
    FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
);

-- rank is a reserved word in MySQL 8, so it needs backticks
CREATE TABLE recommendation (
    run_id     INT,
    movie_id   INT,
    `rank`     SMALLINT NOT NULL,
    score      DECIMAL(7,4) NOT NULL,
    taste_no   TINYINT NOT NULL,
    dismissed  TINYINT NOT NULL DEFAULT 0,
    PRIMARY KEY (run_id, movie_id),
    FOREIGN KEY (run_id) REFERENCES recommendation_run (run_id) ON DELETE CASCADE,
    FOREIGN KEY (movie_id) REFERENCES movie (movie_id) ON DELETE CASCADE
);