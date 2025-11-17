-- =============================================
-- Dashboard Queries for Fake News Detection System
-- 15+ Essential Analytics Queries
-- =============================================

USE fake_news_detection;

-- =============================================
-- 1. TOP 10 MOST CREDIBLE SOURCES
-- =============================================
SELECT 
    s.name as source_name,
    s.domain,
    s.country,
    ss.credibility_score,
    COUNT(a.article_id) as total_articles,
    COUNT(CASE WHEN a.is_flagged THEN 1 END) as flagged_articles,
    ROUND(
        COUNT(CASE WHEN a.is_flagged THEN 1 END) * 100.0 / NULLIF(COUNT(a.article_id), 0), 
        2
    ) as flagged_percentage
FROM sources s
JOIN source_scores ss ON s.source_id = ss.source_id
LEFT JOIN articles a ON s.source_id = a.source_id
GROUP BY s.source_id, s.name, s.domain, s.country, ss.credibility_score
ORDER BY ss.credibility_score DESC
LIMIT 10;

-- =============================================
-- 2. TOP 10 LEAST CREDIBLE SOURCES
-- =============================================
SELECT 
    s.name as source_name,
    s.domain,
    s.country,
    ss.credibility_score,
    COUNT(a.article_id) as total_articles,
    COUNT(CASE WHEN a.is_flagged THEN 1 END) as flagged_articles,
    ROUND(
        COUNT(CASE WHEN a.is_flagged THEN 1 END) * 100.0 / NULLIF(COUNT(a.article_id), 0), 
        2
    ) as flagged_percentage
FROM sources s
JOIN source_scores ss ON s.source_id = ss.source_id
LEFT JOIN articles a ON s.source_id = a.source_id
GROUP BY s.source_id, s.name, s.domain, s.country, ss.credibility_score
ORDER BY ss.credibility_score ASC
LIMIT 10;

-- =============================================
-- 3. FLAGGED ARTICLES LIST WITH DETAILS
-- =============================================
SELECT 
    a.article_id,
    a.title,
    s.name as source_name,
    a.published_at,
    a.url,
    COUNT(vl.verification_id) as verifications,
    COUNT(CASE WHEN vl.verdict IN ('false', 'misleading') THEN 1 END) as negative_verifications,
    COUNT(ur.report_id) as user_reports,
    AVG(ur.severity) as avg_report_severity,
    COUNT(af.flag_id) as ml_flags,
    MAX(af.score) as highest_flag_score
FROM articles a
JOIN sources s ON a.source_id = s.source_id
LEFT JOIN verification_logs vl ON a.article_id = vl.article_id
LEFT JOIN user_reports ur ON a.article_id = ur.article_id
LEFT JOIN article_flags af ON a.article_id = af.article_id
WHERE a.is_flagged = TRUE
GROUP BY a.article_id, a.title, s.name, a.published_at, a.url
ORDER BY a.published_at DESC
LIMIT 50;

-- =============================================
-- 4. ARTICLES WITH CONFLICTING FACT-CHECKS
-- =============================================
WITH article_verdicts AS (
    SELECT 
        vl.article_id,
        COUNT(DISTINCT vl.verdict) as unique_verdicts,
        GROUP_CONCAT(DISTINCT vl.verdict ORDER BY vl.verdict) as all_verdicts,
        COUNT(vl.verification_id) as total_verifications
    FROM verification_logs vl
    GROUP BY vl.article_id
    HAVING COUNT(DISTINCT vl.verdict) > 1
)
SELECT 
    a.article_id,
    a.title,
    s.name as source_name,
    a.published_at,
    av.all_verdicts,
    av.unique_verdicts,
    av.total_verifications,
    ss.credibility_score
FROM articles a
JOIN sources s ON a.source_id = s.source_id
JOIN source_scores ss ON s.source_id = ss.source_id
JOIN article_verdicts av ON a.article_id = av.article_id
ORDER BY av.unique_verdicts DESC, av.total_verifications DESC
LIMIT 25;

-- =============================================
-- 5. VERIFICATION SCORE HISTORY FOR SOURCES
-- =============================================
SELECT 
    s.name as source_name,
    DATE(vl.checked_at) as check_date,
    COUNT(*) as verifications_today,
    AVG(CASE vl.verdict
        WHEN 'true' THEN 1.0
        WHEN 'inconclusive' THEN 0.5
        WHEN 'misleading' THEN 0.25
        WHEN 'false' THEN 0.0
    END) as daily_verdict_score,
    AVG(vl.confidence) as avg_confidence
FROM verification_logs vl
JOIN articles a ON vl.article_id = a.article_id
JOIN sources s ON a.source_id = s.source_id
WHERE vl.checked_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
GROUP BY s.source_id, s.name, DATE(vl.checked_at)
ORDER BY s.name, check_date DESC;

-- =============================================
-- 6. WEEKLY TRENDS OF CREDIBILITY SCORES
-- =============================================
SELECT 
    wr.ranking_week,
    s.name as source_name,
    wr.score,
    wr.rank_pos,
    LAG(wr.score) OVER (PARTITION BY s.source_id ORDER BY wr.ranking_week) as prev_score,
    LAG(wr.rank_pos) OVER (PARTITION BY s.source_id ORDER BY wr.ranking_week) as prev_rank,
    wr.score - LAG(wr.score) OVER (PARTITION BY s.source_id ORDER BY wr.ranking_week) as score_change,
    LAG(wr.rank_pos) OVER (PARTITION BY s.source_id ORDER BY wr.ranking_week) - wr.rank_pos as rank_improvement
FROM weekly_rankings wr
JOIN sources s ON wr.source_id = s.source_id
WHERE wr.ranking_week >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
ORDER BY wr.ranking_week DESC, wr.rank_pos ASC;

-- =============================================
-- 7. MOST REPORTED ARTICLES (SEVERITY-BASED)
-- =============================================
SELECT 
    a.article_id,
    a.title,
    s.name as source_name,
    COUNT(ur.report_id) as total_reports,
    AVG(ur.severity) as avg_severity,
    SUM(ur.severity) as severity_sum,
    GROUP_CONCAT(DISTINCT ur.reason) as report_reasons,
    a.is_flagged,
    ss.credibility_score
FROM articles a
JOIN sources s ON a.source_id = s.source_id
JOIN source_scores ss ON s.source_id = ss.source_id
JOIN user_reports ur ON a.article_id = ur.article_id
GROUP BY a.article_id, a.title, s.name, a.is_flagged, ss.credibility_score
ORDER BY severity_sum DESC, total_reports DESC
LIMIT 20;

-- =============================================
-- 8. HIGH-PENALTY ML-FLAGGED ARTICLES
-- =============================================
SELECT 
    a.article_id,
    a.title,
    s.name as source_name,
    af.flag_type,
    af.score as flag_score,
    af.flagged_at,
    a.is_flagged,
    ss.credibility_score,
    CASE 
        WHEN af.flag_type IN ('sensationalism', 'ai_generated') AND af.score > 0.8 THEN 'HIGH RISK'
        WHEN af.score > 0.9 THEN 'VERY HIGH RISK'
        WHEN af.score > 0.7 THEN 'MEDIUM RISK'
        ELSE 'LOW RISK'
    END as risk_level
FROM article_flags af
JOIN articles a ON af.article_id = a.article_id
JOIN sources s ON a.source_id = s.source_id
JOIN source_scores ss ON s.source_id = ss.source_id
WHERE af.score > 0.7
ORDER BY af.score DESC, af.flagged_at DESC
LIMIT 30;

-- =============================================
-- 9. SOURCE CREDIBILITY BY COUNTRY
-- =============================================
SELECT 
    s.country,
    COUNT(*) as total_sources,
    ROUND(AVG(ss.credibility_score), 3) as avg_credibility,
    COUNT(CASE WHEN ss.credibility_score >= 0.7 THEN 1 END) as high_credibility_sources,
    COUNT(CASE WHEN ss.credibility_score < 0.4 THEN 1 END) as low_credibility_sources,
    ROUND(
        COUNT(CASE WHEN ss.credibility_score >= 0.7 THEN 1 END) * 100.0 / COUNT(*), 
        2
    ) as high_credibility_percentage
FROM sources s
JOIN source_scores ss ON s.source_id = ss.source_id
WHERE s.country IS NOT NULL
GROUP BY s.country
ORDER BY avg_credibility DESC;

-- =============================================
-- 10. DAILY ACTIVITY TRENDS
-- =============================================
SELECT 
    activity_date,
    SUM(CASE WHEN activity_type = 'article' THEN count ELSE 0 END) as articles_published,
    SUM(CASE WHEN activity_type = 'verification' THEN count ELSE 0 END) as verifications_done,
    SUM(CASE WHEN activity_type = 'user_report' THEN count ELSE 0 END) as reports_submitted,
    SUM(CASE WHEN activity_type = 'ml_flag' THEN count ELSE 0 END) as ml_flags_created,
    SUM(count) as total_activity
FROM v_daily_activity
WHERE activity_date >= DATE_SUB(CURDATE(), INTERVAL 14 DAY)
GROUP BY activity_date
ORDER BY activity_date DESC;

-- =============================================
-- 11. FACT-CHECKER PERFORMANCE COMPARISON
-- =============================================
SELECT 
    vl.verifier,
    COUNT(*) as total_verifications,
    COUNT(DISTINCT vl.article_id) as unique_articles,
    AVG(vl.confidence) as avg_confidence,
    COUNT(CASE WHEN vl.verdict = 'true' THEN 1 END) as true_verdicts,
    COUNT(CASE WHEN vl.verdict = 'false' THEN 1 END) as false_verdicts,
    COUNT(CASE WHEN vl.verdict = 'misleading' THEN 1 END) as misleading_verdicts,
    COUNT(CASE WHEN vl.verdict = 'inconclusive' THEN 1 END) as inconclusive_verdicts,
    ROUND(
        COUNT(CASE WHEN vl.verdict IN ('false', 'misleading') THEN 1 END) * 100.0 / COUNT(*), 
        2
    ) as negative_verdict_percentage
FROM verification_logs vl
GROUP BY vl.verifier
ORDER BY total_verifications DESC;

-- =============================================
-- 12. ARTICLES BY PUBLICATION RECENCY AND FLAG STATUS
-- =============================================
SELECT 
    CASE 
        WHEN a.published_at >= DATE_SUB(NOW(), INTERVAL 1 DAY) THEN 'Last 24 hours'
        WHEN a.published_at >= DATE_SUB(NOW(), INTERVAL 7 DAY) THEN 'Last week'
        WHEN a.published_at >= DATE_SUB(NOW(), INTERVAL 30 DAY) THEN 'Last month'
        WHEN a.published_at >= DATE_SUB(NOW(), INTERVAL 90 DAY) THEN 'Last 3 months'
        ELSE 'Older'
    END as time_period,
    COUNT(*) as total_articles,
    COUNT(CASE WHEN a.is_flagged THEN 1 END) as flagged_articles,
    ROUND(
        COUNT(CASE WHEN a.is_flagged THEN 1 END) * 100.0 / COUNT(*), 
        2
    ) as flagged_percentage
FROM articles a
GROUP BY time_period
ORDER BY MIN(a.published_at) DESC;

-- =============================================
-- 13. SOURCE LEANING vs CREDIBILITY ANALYSIS
-- =============================================
SELECT 
    s.declared_leaning,
    COUNT(*) as source_count,
    ROUND(AVG(ss.credibility_score), 3) as avg_credibility,
    MIN(ss.credibility_score) as min_credibility,
    MAX(ss.credibility_score) as max_credibility,
    ROUND(STDDEV(ss.credibility_score), 3) as credibility_stddev
FROM sources s
JOIN source_scores ss ON s.source_id = ss.source_id
GROUP BY s.declared_leaning
ORDER BY avg_credibility DESC;

-- =============================================
-- 14. ML FLAG TYPE DISTRIBUTION AND EFFECTIVENESS
-- =============================================
SELECT 
    af.flag_type,
    COUNT(*) as total_flags,
    ROUND(AVG(af.score), 3) as avg_score,
    COUNT(CASE WHEN af.score > 0.8 THEN 1 END) as high_confidence_flags,
    COUNT(CASE WHEN a.is_flagged THEN 1 END) as articles_actually_flagged,
    ROUND(
        COUNT(CASE WHEN a.is_flagged THEN 1 END) * 100.0 / COUNT(*), 
        2
    ) as effectiveness_percentage
FROM article_flags af
JOIN articles a ON af.article_id = a.article_id
GROUP BY af.flag_type
ORDER BY effectiveness_percentage DESC;

-- =============================================
-- 15. USER REPORTING PATTERNS
-- =============================================
SELECT 
    ur.reason,
    COUNT(*) as total_reports,
    ROUND(AVG(ur.severity), 2) as avg_severity,
    COUNT(DISTINCT ur.user_id) as unique_reporters,
    COUNT(DISTINCT ur.article_id) as unique_articles,
    COUNT(CASE WHEN a.is_flagged THEN 1 END) as articles_actually_flagged,
    ROUND(
        COUNT(CASE WHEN a.is_flagged THEN 1 END) * 100.0 / COUNT(DISTINCT ur.article_id), 
        2
    ) as accuracy_percentage
FROM user_reports ur
JOIN articles a ON ur.article_id = a.article_id
GROUP BY ur.reason
ORDER BY total_reports DESC;

-- =============================================
-- 16. COMPREHENSIVE SOURCE ANALYTICS
-- =============================================
SELECT 
    s.source_id,
    s.name as source_name,
    s.domain,
    s.country,
    s.declared_leaning,
    ss.credibility_score,
    
    -- Article statistics
    COUNT(DISTINCT a.article_id) as total_articles,
    COUNT(CASE WHEN a.is_flagged THEN 1 END) as flagged_articles,
    
    -- Verification statistics
    COUNT(DISTINCT vl.verification_id) as total_verifications,
    AVG(CASE vl.verdict
        WHEN 'true' THEN 1.0
        WHEN 'inconclusive' THEN 0.5
        WHEN 'misleading' THEN 0.25
        WHEN 'false' THEN 0.0
    END) as avg_verdict_score,
    
    -- User report statistics
    COUNT(DISTINCT ur.report_id) as total_reports,
    AVG(ur.severity) as avg_report_severity,
    
    -- ML flag statistics
    COUNT(DISTINCT af.flag_id) as total_ml_flags,
    AVG(af.score) as avg_flag_score,
    
    -- Rankings
    (SELECT rank_pos FROM weekly_rankings wr 
     WHERE wr.source_id = s.source_id 
     ORDER BY wr.ranking_week DESC LIMIT 1) as current_rank

FROM sources s
LEFT JOIN source_scores ss ON s.source_id = ss.source_id
LEFT JOIN articles a ON s.source_id = a.source_id
LEFT JOIN verification_logs vl ON a.article_id = vl.article_id
LEFT JOIN user_reports ur ON a.article_id = ur.article_id
LEFT JOIN article_flags af ON a.article_id = af.article_id
GROUP BY s.source_id, s.name, s.domain, s.country, s.declared_leaning, ss.credibility_score
ORDER BY ss.credibility_score DESC;