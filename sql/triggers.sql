-- =============================================
-- Database Triggers for Automatic Score Updates
-- =============================================

USE fake_news_detection;

DELIMITER //

-- =============================================
-- TRIGGER: After verification log insert
-- Automatically recompute source score when new verification is added
-- =============================================
DROP TRIGGER IF EXISTS tr_verification_insert//
CREATE TRIGGER tr_verification_insert
AFTER INSERT ON verification_logs
FOR EACH ROW
BEGIN
    DECLARE v_source_id INT;
    
    -- Get source_id for the article
    SELECT source_id INTO v_source_id 
    FROM articles 
    WHERE article_id = NEW.article_id;
    
    -- Recompute score for the source
    CALL recompute_score_for_source(v_source_id);
    
    -- Flag article if verdict is false or misleading
    IF NEW.verdict IN ('false', 'misleading') THEN
        UPDATE articles 
        SET is_flagged = TRUE 
        WHERE article_id = NEW.article_id;
    END IF;
END//

-- =============================================
-- TRIGGER: After user report insert
-- Automatically recompute source score and flag articles with multiple reports
-- =============================================
DROP TRIGGER IF EXISTS tr_user_report_insert//
CREATE TRIGGER tr_user_report_insert
AFTER INSERT ON user_reports
FOR EACH ROW
BEGIN
    DECLARE v_source_id INT;
    DECLARE v_report_count INT;
    
    -- Get source_id for the article
    SELECT source_id INTO v_source_id 
    FROM articles 
    WHERE article_id = NEW.article_id;
    
    -- Count high-severity reports for this article
    SELECT COUNT(*) INTO v_report_count
    FROM user_reports
    WHERE article_id = NEW.article_id AND severity >= 3;
    
    -- Flag article if it has 3+ high-severity reports
    IF v_report_count >= 3 THEN
        UPDATE articles 
        SET is_flagged = TRUE 
        WHERE article_id = NEW.article_id;
    END IF;
    
    -- Recompute score for the source
    CALL recompute_score_for_source(v_source_id);
END//

-- =============================================
-- TRIGGER: After article flag insert
-- Automatically recompute source score and flag high-score articles
-- =============================================
DROP TRIGGER IF EXISTS tr_article_flag_insert//
CREATE TRIGGER tr_article_flag_insert
AFTER INSERT ON article_flags
FOR EACH ROW
BEGIN
    DECLARE v_source_id INT;
    
    -- Get source_id for the article
    SELECT source_id INTO v_source_id 
    FROM articles 
    WHERE article_id = NEW.article_id;
    
    -- Flag article if high score for critical flag types
    IF (NEW.flag_type IN ('sensationalism', 'ai_generated') AND NEW.score > 0.8)
       OR NEW.score > 0.9 THEN
        UPDATE articles 
        SET is_flagged = TRUE 
        WHERE article_id = NEW.article_id;
    END IF;
    
    -- Recompute score for the source
    CALL recompute_score_for_source(v_source_id);
END//

-- =============================================
-- TRIGGER: Before article insert
-- Generate headline hash automatically
-- =============================================
DROP TRIGGER IF EXISTS tr_article_insert//
CREATE TRIGGER tr_article_insert
BEFORE INSERT ON articles
FOR EACH ROW
BEGIN
    -- Generate headline hash using MD5 of title
    SET NEW.headline_hash = MD5(LOWER(TRIM(NEW.title)));
END//

-- =============================================
-- TRIGGER: Update source score timestamp
-- Update last_updated when score changes
-- =============================================
DROP TRIGGER IF EXISTS tr_source_score_update//
CREATE TRIGGER tr_source_score_update
BEFORE UPDATE ON source_scores
FOR EACH ROW
BEGIN
    SET NEW.last_updated = CURRENT_TIMESTAMP;
END//

-- =============================================
-- TRIGGER: Weekly ranking auto-generation
-- Automatically generate rankings on Sunday
-- =============================================
DROP EVENT IF EXISTS ev_weekly_rankings//
CREATE EVENT ev_weekly_rankings
ON SCHEDULE EVERY 1 WEEK
STARTS DATE_ADD(DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY), INTERVAL 6 DAY)
DO
BEGIN
    CALL generate_weekly_rankings(CURDATE());
END//

-- =============================================
-- TRIGGER: Daily article flagging
-- Run flagging procedure daily
-- =============================================
DROP EVENT IF EXISTS ev_daily_flagging//
CREATE EVENT ev_daily_flagging
ON SCHEDULE EVERY 1 DAY
STARTS CURDATE() + INTERVAL 1 DAY
DO
BEGIN
    CALL flag_suspicious_articles();
END//

DELIMITER ;

-- Enable event scheduler (if not already enabled)
SET GLOBAL event_scheduler = ON;