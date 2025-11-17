-- =============================================
-- Stored Procedures for Credibility Scoring
-- =============================================

USE fake_news_detection;

DELIMITER //

-- =============================================
-- PROCEDURE: recompute_score_for_source
-- Recomputes credibility score for a specific source
-- =============================================
DROP PROCEDURE IF EXISTS recompute_score_for_source//
CREATE PROCEDURE recompute_score_for_source(IN p_source_id INT)
BEGIN
    DECLARE v_verdict_score DECIMAL(3,2) DEFAULT 0.50;
    DECLARE v_report_penalty DECIMAL(3,2) DEFAULT 0.00;
    DECLARE v_flag_penalty DECIMAL(3,2) DEFAULT 0.00;
    DECLARE v_age_bonus DECIMAL(3,2) DEFAULT 0.00;
    DECLARE v_final_score DECIMAL(3,2) DEFAULT 0.50;
    DECLARE v_article_count INT DEFAULT 0;
    
    -- Count articles for this source
    SELECT COUNT(*) INTO v_article_count
    FROM articles 
    WHERE source_id = p_source_id;
    
    -- Only calculate if source has articles
    IF v_article_count > 0 THEN
        -- 1. Calculate average verdict score (0.6 weight)
        WITH verdict_scores AS (
            SELECT 
                CASE vl.verdict
                    WHEN 'true' THEN 1.00
                    WHEN 'inconclusive' THEN 0.50
                    WHEN 'misleading' THEN 0.25
                    WHEN 'false' THEN 0.00
                END as score_value,
                vl.confidence
            FROM verification_logs vl
            JOIN articles a ON vl.article_id = a.article_id
            WHERE a.source_id = p_source_id
        )
        SELECT COALESCE(AVG(score_value * confidence), 0.50) INTO v_verdict_score
        FROM verdict_scores;
        
        -- 2. Calculate user report penalty (0.2 weight)
        SELECT 
            LEAST(
                (COUNT(CASE WHEN ur.severity >= 3 THEN 1 END) * 1.0) / GREATEST(v_article_count, 1),
                1.0
            ) INTO v_report_penalty
        FROM user_reports ur
        JOIN articles a ON ur.article_id = a.article_id
        WHERE a.source_id = p_source_id
        AND ur.created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY);
        
        -- 3. Calculate automated flag penalty (0.15 weight)
        SELECT 
            COALESCE(AVG(
                CASE 
                    WHEN af.flag_type IN ('sensationalism', 'ai_generated') AND af.score > 0.8 THEN af.score
                    WHEN af.score > 0.7 THEN af.score * 0.8
                    ELSE af.score * 0.5
                END
            ), 0.0) INTO v_flag_penalty
        FROM article_flags af
        JOIN articles a ON af.article_id = a.article_id
        WHERE a.source_id = p_source_id
        AND af.flagged_at >= DATE_SUB(NOW(), INTERVAL 30 DAY);
        
        -- 4. Calculate age bonus (0.05 weight)
        SELECT 
            LEAST(
                GREATEST(
                    (DATEDIFF(NOW(), s.established_date) / 365.0) / 10.0,
                    0.0
                ),
                1.0
            ) INTO v_age_bonus
        FROM sources s
        WHERE s.source_id = p_source_id
        AND s.established_date IS NOT NULL;
        
        -- 5. Calculate final weighted score
        SET v_final_score = 
            0.6 * v_verdict_score +
            0.2 * (1.0 - v_report_penalty) +
            0.15 * (1.0 - v_flag_penalty) +
            0.05 * v_age_bonus;
        
        -- Ensure score is within bounds
        SET v_final_score = GREATEST(LEAST(v_final_score, 1.00), 0.00);
    END IF;
    
    -- Update source score
    INSERT INTO source_scores (source_id, credibility_score) 
    VALUES (p_source_id, v_final_score)
    ON DUPLICATE KEY UPDATE 
        credibility_score = v_final_score,
        last_updated = CURRENT_TIMESTAMP;
        
END//

-- =============================================
-- PROCEDURE: recompute_all_scores
-- Recomputes credibility scores for all sources
-- =============================================
DROP PROCEDURE IF EXISTS recompute_all_scores//
CREATE PROCEDURE recompute_all_scores()
BEGIN
    DECLARE done INT DEFAULT FALSE;
    DECLARE v_source_id INT;
    DECLARE source_cursor CURSOR FOR SELECT source_id FROM sources;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = TRUE;
    
    OPEN source_cursor;
    
    read_loop: LOOP
        FETCH source_cursor INTO v_source_id;
        IF done THEN
            LEAVE read_loop;
        END IF;
        
        CALL recompute_score_for_source(v_source_id);
    END LOOP;
    
    CLOSE source_cursor;
END//

-- =============================================
-- PROCEDURE: generate_weekly_rankings
-- Generates weekly rankings snapshot
-- =============================================
DROP PROCEDURE IF EXISTS generate_weekly_rankings//
CREATE PROCEDURE generate_weekly_rankings(IN p_week_date DATE)
BEGIN
    -- First recompute all scores
    CALL recompute_all_scores();
    
    -- Clear existing rankings for this week
    DELETE FROM weekly_rankings WHERE ranking_week = p_week_date;
    
    -- Insert new rankings with RANK() window function
    INSERT INTO weekly_rankings (ranking_week, source_id, score, rank_pos)
    SELECT 
        p_week_date,
        ss.source_id,
        ss.credibility_score,
        RANK() OVER (ORDER BY ss.credibility_score DESC) as rank_pos
    FROM source_scores ss
    JOIN sources s ON ss.source_id = s.source_id;
    
END//

-- =============================================
-- PROCEDURE: flag_suspicious_articles
-- Flags articles based on business rules
-- =============================================
DROP PROCEDURE IF EXISTS flag_suspicious_articles//
CREATE PROCEDURE flag_suspicious_articles()
BEGIN
    -- Flag articles with false/misleading verdicts
    UPDATE articles a
    SET is_flagged = TRUE
    WHERE a.article_id IN (
        SELECT DISTINCT vl.article_id
        FROM verification_logs vl
        WHERE vl.verdict IN ('false', 'misleading')
    );
    
    -- Flag articles with 3+ high-severity user reports
    UPDATE articles a
    SET is_flagged = TRUE
    WHERE a.article_id IN (
        SELECT ur.article_id
        FROM user_reports ur
        WHERE ur.severity >= 3
        GROUP BY ur.article_id
        HAVING COUNT(*) >= 3
    );
    
    -- Flag articles with high ML scores
    UPDATE articles a
    SET is_flagged = TRUE
    WHERE a.article_id IN (
        SELECT af.article_id
        FROM article_flags af
        WHERE (af.flag_type IN ('sensationalism', 'ai_generated') AND af.score > 0.8)
           OR af.score > 0.9
    );
    
END//

-- =============================================
-- PROCEDURE: get_source_analytics
-- Get detailed analytics for a specific source
-- =============================================
DROP PROCEDURE IF EXISTS get_source_analytics//
CREATE PROCEDURE get_source_analytics(IN p_source_id INT)
BEGIN
    SELECT 
        s.name as source_name,
        s.domain,
        s.country,
        s.established_date,
        ss.credibility_score,
        COUNT(a.article_id) as total_articles,
        COUNT(CASE WHEN a.is_flagged THEN 1 END) as flagged_articles,
        COUNT(vl.verification_id) as verified_articles,
        AVG(CASE vl.verdict
            WHEN 'true' THEN 1.0
            WHEN 'inconclusive' THEN 0.5
            WHEN 'misleading' THEN 0.25
            WHEN 'false' THEN 0.0
        END) as avg_verdict_score,
        COUNT(ur.report_id) as total_reports,
        AVG(ur.severity) as avg_report_severity,
        COUNT(af.flag_id) as total_flags,
        AVG(af.score) as avg_flag_score
    FROM sources s
    LEFT JOIN source_scores ss ON s.source_id = ss.source_id
    LEFT JOIN articles a ON s.source_id = a.source_id
    LEFT JOIN verification_logs vl ON a.article_id = vl.article_id
    LEFT JOIN user_reports ur ON a.article_id = ur.article_id
    LEFT JOIN article_flags af ON a.article_id = af.article_id
    WHERE s.source_id = p_source_id
    GROUP BY s.source_id, s.name, s.domain, s.country, s.established_date, ss.credibility_score;
END//

DELIMITER ;