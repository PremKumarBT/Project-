-- =============================================
-- Fake News Detection & Source Credibility Database Schema
-- =============================================

-- Create database if not exists
CREATE DATABASE IF NOT EXISTS fake_news_detection;
USE fake_news_detection;

-- Drop tables if they exist (for clean setup)
DROP TABLE IF EXISTS weekly_rankings;
DROP TABLE IF EXISTS source_scores;
DROP TABLE IF EXISTS article_flags;
DROP TABLE IF EXISTS user_reports;
DROP TABLE IF EXISTS verification_logs;
DROP TABLE IF EXISTS articles;
DROP TABLE IF EXISTS sources;

-- =============================================
-- 1. SOURCES TABLE
-- =============================================
CREATE TABLE sources (
    source_id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(255) NOT NULL UNIQUE,
    domain VARCHAR(255) NOT NULL UNIQUE,
    country VARCHAR(100),
    established_date DATE,
    declared_leaning ENUM('left', 'center-left', 'center', 'center-right', 'right', 'unknown') DEFAULT 'unknown',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_sources_domain (domain),
    INDEX idx_sources_country (country),
    INDEX idx_sources_established (established_date)
);

-- =============================================
-- 2. ARTICLES TABLE
-- =============================================
CREATE TABLE articles (
    article_id INT PRIMARY KEY AUTO_INCREMENT,
    source_id INT NOT NULL,
    url VARCHAR(2048) NOT NULL UNIQUE,
    title VARCHAR(1000) NOT NULL,
    body TEXT,
    published_at TIMESTAMP,
    fetched_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    headline_hash VARCHAR(64) NOT NULL,
    is_flagged BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (source_id) REFERENCES sources(source_id) ON DELETE CASCADE,
    INDEX idx_articles_source (source_id),
    INDEX idx_articles_published (published_at),
    INDEX idx_articles_flagged (is_flagged),
    INDEX idx_articles_headline_hash (headline_hash),
    FULLTEXT(title, body)
);

-- =============================================
-- 3. VERIFICATION_LOGS TABLE
-- =============================================
CREATE TABLE verification_logs (
    verification_id INT PRIMARY KEY AUTO_INCREMENT,
    article_id INT NOT NULL,
    verifier VARCHAR(255) NOT NULL,
    verdict ENUM('true', 'false', 'misleading', 'inconclusive') NOT NULL,
    confidence DECIMAL(3,2) NOT NULL CHECK (confidence >= 0.00 AND confidence <= 1.00),
    explanation_url VARCHAR(2048),
    checked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (article_id) REFERENCES articles(article_id) ON DELETE CASCADE,
    INDEX idx_verification_article (article_id),
    INDEX idx_verification_verdict (verdict),
    INDEX idx_verification_confidence (confidence),
    INDEX idx_verification_checked (checked_at)
);

-- =============================================
-- 4. USER_REPORTS TABLE
-- =============================================
CREATE TABLE user_reports (
    report_id INT PRIMARY KEY AUTO_INCREMENT,
    article_id INT NOT NULL,
    user_id VARCHAR(255) NOT NULL,
    reason ENUM('fake_news', 'misleading', 'spam', 'hate_speech', 'violence', 'other') NOT NULL,
    severity INT NOT NULL CHECK (severity >= 1 AND severity <= 5),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (article_id) REFERENCES articles(article_id) ON DELETE CASCADE,
    INDEX idx_reports_article (article_id),
    INDEX idx_reports_severity (severity),
    INDEX idx_reports_created (created_at),
    INDEX idx_reports_user (user_id)
);

-- =============================================
-- 5. ARTICLE_FLAGS TABLE
-- =============================================
CREATE TABLE article_flags (
    flag_id INT PRIMARY KEY AUTO_INCREMENT,
    article_id INT NOT NULL,
    flag_type ENUM('sensationalism', 'ai_generated', 'clickbait', 'bias', 'conspiracy', 'misinformation') NOT NULL,
    score DECIMAL(3,2) NOT NULL CHECK (score >= 0.00 AND score <= 1.00),
    flagged_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (article_id) REFERENCES articles(article_id) ON DELETE CASCADE,
    INDEX idx_flags_article (article_id),
    INDEX idx_flags_type (flag_type),
    INDEX idx_flags_score (score),
    INDEX idx_flags_flagged (flagged_at)
);

-- =============================================
-- 6. SOURCE_SCORES TABLE
-- =============================================
CREATE TABLE source_scores (
    source_id INT PRIMARY KEY,
    credibility_score DECIMAL(3,2) NOT NULL DEFAULT 0.50 CHECK (credibility_score >= 0.00 AND credibility_score <= 1.00),
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (source_id) REFERENCES sources(source_id) ON DELETE CASCADE,
    INDEX idx_scores_credibility (credibility_score),
    INDEX idx_scores_updated (last_updated)
);

-- =============================================
-- 7. WEEKLY_RANKINGS TABLE
-- =============================================
CREATE TABLE weekly_rankings (
    ranking_week DATE NOT NULL,
    source_id INT NOT NULL,
    score DECIMAL(3,2) NOT NULL,
    rank_pos INT NOT NULL,
    PRIMARY KEY (ranking_week, source_id),
    FOREIGN KEY (source_id) REFERENCES sources(source_id) ON DELETE CASCADE,
    INDEX idx_rankings_week (ranking_week),
    INDEX idx_rankings_rank (rank_pos),
    INDEX idx_rankings_score (score)
);

-- =============================================
-- INITIAL SOURCE_SCORES SETUP
-- =============================================
-- Trigger to auto-insert into source_scores when source is created
DELIMITER //
CREATE TRIGGER tr_source_insert_score
AFTER INSERT ON sources
FOR EACH ROW
BEGIN
    INSERT INTO source_scores (source_id, credibility_score) 
    VALUES (NEW.source_id, 0.50);
END//
DELIMITER ;

-- =============================================
-- PERFORMANCE INDEXES
-- =============================================
-- Composite indexes for common query patterns
CREATE INDEX idx_articles_source_published ON articles(source_id, published_at);
CREATE INDEX idx_verification_article_verdict ON verification_logs(article_id, verdict);
CREATE INDEX idx_reports_article_severity ON user_reports(article_id, severity);
CREATE INDEX idx_flags_article_type_score ON article_flags(article_id, flag_type, score);

-- =============================================
-- SCHEMA VALIDATION
-- =============================================
-- Show created tables
SHOW TABLES;