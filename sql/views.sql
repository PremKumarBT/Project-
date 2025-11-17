-- =============================================
-- Database Views and Materialized Views
-- =============================================

USE fake_news_detection;

-- =============================================
-- VIEW: Source Summary with Statistics
-- =============================================
CREATE OR REPLACE VIEW v_source_summary AS
SELECT 
    s.source_id,
    s.name as source_name,
    s.domain,
    s.country,
    s.declared_leaning,
    s.established_date,
    DATEDIFF(CURDATE(), s.established_date) / 365.25 as age_years,
    ss.credibility_score,
    ss.last_updated,
    COUNT(a.article_id) as total_articles,
    COUNT(CASE WHEN a.is_flagged THEN 1 END) as flagged_articles,
    ROUND(
        COUNT(CASE WHEN a.is_flagged THEN 1 END) * 100.0 / NULLIF(COUNT(a.article_id), 0), 
        2
    ) as flagged_percentage,
    COUNT(vl.verification_id) as verified_articles,
    COUNT(ur.report_id) as total_reports,
    COUNT(af.flag_id) as total_ml_flags
FROM sources s
LEFT JOIN source_scores ss ON s.source_id = ss.source_id
LEFT JOIN articles a ON s.source_id = a.source_id
LEFT JOIN verification_logs vl ON a.article_id = vl.article_id
LEFT JOIN user_reports ur ON a.article_id = ur.article_id
LEFT JOIN article_flags af ON a.article_id = af.article_id
GROUP BY s.source_id, s.name, s.domain, s.country, s.declared_leaning, 
         s.established_date, ss.credibility_score, ss.last_updated;

-- =============================================
-- VIEW: Article Details with All Flags
-- =============================================
CREATE OR REPLACE VIEW v_article_details AS
SELECT 
    a.article_id,
    a.title,
    a.url,
    s.name as source_name,
    s.domain as source_domain,
    a.published_at,
    a.is_flagged,
    
    -- Verification summary
    COUNT(vl.verification_id) as verification_count,
    GROUP_CONCAT(DISTINCT vl.verdict ORDER BY vl.checked_at DESC) as verdicts,
    AVG(CASE vl.verdict
        WHEN 'true' THEN 1.0
        WHEN 'inconclusive' THEN 0.5
        WHEN 'misleading' THEN 0.25
        WHEN 'false' THEN 0.0
    END) as avg_verdict_score,
    
    -- User report summary
    COUNT(ur.report_id) as report_count,
    AVG(ur.severity) as avg_severity,
    GROUP_CONCAT(DISTINCT ur.reason) as report_reasons,
    
    -- ML flag summary
    COUNT(af.flag_id) as flag_count,
    GROUP_CONCAT(DISTINCT CONCAT(af.flag_type, ':', af.score)) as ml_flags,
    MAX(af.score) as max_flag_score

FROM articles a
JOIN sources s ON a.source_id = s.source_id
LEFT JOIN verification_logs vl ON a.article_id = vl.article_id
LEFT JOIN user_reports ur ON a.article_id = ur.article_id
LEFT JOIN article_flags af ON a.article_id = af.article_id
GROUP BY a.article_id, a.title, a.url, s.name, s.domain, a.published_at, a.is_flagged;

-- =============================================
-- VIEW: Weekly Ranking Trends
-- =============================================
CREATE OR REPLACE VIEW v_ranking_trends AS
WITH weekly_data AS (
    SELECT 
        wr.ranking_week,
        wr.source_id,
        s.name as source_name,
        wr.score,
        wr.rank_pos,
        LAG(wr.rank_pos) OVER (PARTITION BY wr.source_id ORDER BY wr.ranking_week) as prev_rank,
        LAG(wr.score) OVER (PARTITION BY wr.source_id ORDER BY wr.ranking_week) as prev_score
    FROM weekly_rankings wr
    JOIN sources s ON wr.source_id = s.source_id
)
SELECT 
    *,
    CASE 
        WHEN prev_rank IS NULL THEN 'NEW'
        WHEN rank_pos < prev_rank THEN 'UP'
        WHEN rank_pos > prev_rank THEN 'DOWN'
        ELSE 'SAME'
    END as rank_trend,
    COALESCE(prev_rank - rank_pos, 0) as rank_change,
    ROUND(score - COALESCE(prev_score, 0), 3) as score_change
FROM weekly_data;

-- =============================================
-- VIEW: Credibility Distribution
-- =============================================
CREATE OR REPLACE VIEW v_credibility_distribution AS
SELECT 
    CASE 
        WHEN credibility_score >= 0.8 THEN 'Highly Credible (0.8-1.0)'
        WHEN credibility_score >= 0.6 THEN 'Credible (0.6-0.8)'
        WHEN credibility_score >= 0.4 THEN 'Moderate (0.4-0.6)'
        WHEN credibility_score >= 0.2 THEN 'Low Credibility (0.2-0.4)'
        ELSE 'Very Low Credibility (0.0-0.2)'
    END as credibility_tier,
    COUNT(*) as source_count,
    ROUND(COUNT(*) * 100.0 / (SELECT COUNT(*) FROM source_scores), 2) as percentage,
    ROUND(AVG(credibility_score), 3) as avg_score_in_tier
FROM source_scores
GROUP BY credibility_tier
ORDER BY MIN(credibility_score) DESC;

-- =============================================
-- VIEW: Daily Activity Summary
-- =============================================
CREATE OR REPLACE VIEW v_daily_activity AS
SELECT 
    DATE(created_at) as activity_date,
    'article' as activity_type,
    COUNT(*) as count
FROM articles
WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
GROUP BY DATE(created_at)

UNION ALL

SELECT 
    DATE(checked_at) as activity_date,
    'verification' as activity_type,
    COUNT(*) as count
FROM verification_logs
WHERE checked_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
GROUP BY DATE(checked_at)

UNION ALL

SELECT 
    DATE(created_at) as activity_date,
    'user_report' as activity_type,
    COUNT(*) as count
FROM user_reports
WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
GROUP BY DATE(created_at)

UNION ALL

SELECT 
    DATE(flagged_at) as activity_date,
    'ml_flag' as activity_type,
    COUNT(*) as count
FROM article_flags
WHERE flagged_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
GROUP BY DATE(flagged_at)

ORDER BY activity_date DESC, activity_type;

-- =============================================
-- VIEW: Top Flagged Articles
-- =============================================
CREATE OR REPLACE VIEW v_top_flagged_articles AS
SELECT 
    a.article_id,
    a.title,
    s.name as source_name,
    a.published_at,
    
    -- Scoring factors
    COUNT(DISTINCT vl.verification_id) as verification_count,
    COUNT(DISTINCT CASE WHEN vl.verdict IN ('false', 'misleading') THEN vl.verification_id END) as negative_verifications,
    COUNT(DISTINCT ur.report_id) as report_count,
    COUNT(DISTINCT af.flag_id) as ml_flag_count,
    
    -- Risk score calculation
    COALESCE(COUNT(DISTINCT CASE WHEN vl.verdict IN ('false', 'misleading') THEN vl.verification_id END) * 3, 0) +
    COALESCE(COUNT(DISTINCT CASE WHEN ur.severity >= 4 THEN ur.report_id END) * 2, 0) +
    COALESCE(COUNT(DISTINCT CASE WHEN af.score > 0.8 THEN af.flag_id END) * 2, 0) +
    COALESCE(COUNT(DISTINCT ur.report_id), 0) as risk_score

FROM articles a
JOIN sources s ON a.source_id = s.source_id
LEFT JOIN verification_logs vl ON a.article_id = vl.article_id
LEFT JOIN user_reports ur ON a.article_id = ur.article_id
LEFT JOIN article_flags af ON a.article_id = af.article_id
WHERE a.is_flagged = TRUE
GROUP BY a.article_id, a.title, s.name, a.published_at
HAVING risk_score > 0
ORDER BY risk_score DESC, a.published_at DESC;