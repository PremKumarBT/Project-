-- =============================================
-- Sample Data for Fake News Detection System
-- =============================================

USE fake_news_detection;

-- Clear existing data
SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE weekly_rankings;
TRUNCATE TABLE source_scores;
TRUNCATE TABLE article_flags;
TRUNCATE TABLE user_reports;
TRUNCATE TABLE verification_logs;
TRUNCATE TABLE articles;
TRUNCATE TABLE sources;
SET FOREIGN_KEY_CHECKS = 1;

-- =============================================
-- 1. INSERT SOURCES (20 sources)
-- =============================================
INSERT INTO sources (name, domain, country, established_date, declared_leaning) VALUES
-- Reliable Sources
('BBC News', 'bbc.com', 'United Kingdom', '1922-10-18', 'center'),
('Reuters', 'reuters.com', 'United Kingdom', '1851-10-01', 'center'),
('Associated Press', 'apnews.com', 'United States', '1846-05-01', 'center'),
('NPR', 'npr.org', 'United States', '1970-05-03', 'center-left'),
('The Guardian', 'theguardian.com', 'United Kingdom', '1821-05-05', 'center-left'),
('Wall Street Journal', 'wsj.com', 'United States', '1889-07-08', 'center-right'),
('Financial Times', 'ft.com', 'United Kingdom', '1888-01-09', 'center'),
('CNN', 'cnn.com', 'United States', '1980-06-01', 'center-left'),

-- Moderately Reliable
('Fox News', 'foxnews.com', 'United States', '1996-10-07', 'right'),
('MSNBC', 'msnbc.com', 'United States', '1996-07-15', 'left'),
('USA Today', 'usatoday.com', 'United States', '1982-09-15', 'center'),
('TIME', 'time.com', 'United States', '1923-03-03', 'center-left'),

-- Questionable Sources
('Daily Mail', 'dailymail.co.uk', 'United Kingdom', '1896-05-04', 'right'),
('Breitbart', 'breitbart.com', 'United States', '2007-03-01', 'right'),
('InfoWars', 'infowars.com', 'United States', '1999-12-01', 'right'),
('Natural News', 'naturalnews.com', 'United States', '2003-01-01', 'unknown'),

-- Fake/Unreliable Sources
('The Onion', 'theonion.com', 'United States', '1988-08-29', 'unknown'),
('World News Daily Report', 'worldnewsdailyreport.com', 'Canada', '2014-01-01', 'unknown'),
('The Boston Tribune', 'bostontribune.com', 'United States', '2015-01-01', 'unknown'),
('News Examiner', 'newsexaminer.net', 'United States', '2014-01-01', 'unknown');

-- =============================================
-- 2. INSERT ARTICLES (400+ articles)
-- =============================================

-- Helper procedure to generate articles
DELIMITER //
DROP PROCEDURE IF EXISTS generate_sample_articles//
CREATE PROCEDURE generate_sample_articles()
BEGIN
    DECLARE i INT DEFAULT 1;
    DECLARE source_count INT;
    DECLARE current_source_id INT;
    DECLARE article_title VARCHAR(1000);
    DECLARE article_url VARCHAR(2048);
    
    SELECT COUNT(*) INTO source_count FROM sources;
    
    WHILE i <= 500 DO
        SET current_source_id = ((i - 1) % source_count) + 1;
        
        -- Generate varied article titles
        CASE (i % 10)
            WHEN 0 THEN SET article_title = CONCAT('Breaking: Major Political Development ', i);
            WHEN 1 THEN SET article_title = CONCAT('Scientists Discover New Health Benefits ', i);
            WHEN 2 THEN SET article_title = CONCAT('Economic Markets Show Unexpected Trends ', i);
            WHEN 3 THEN SET article_title = CONCAT('Technology Giants Announce Partnership ', i);
            WHEN 4 THEN SET article_title = CONCAT('Climate Change Report Reveals Findings ', i);
            WHEN 5 THEN SET article_title = CONCAT('Celebrity Scandal Rocks Entertainment ', i);
            WHEN 6 THEN SET article_title = CONCAT('Sports Team Achieves Historic Victory ', i);
            WHEN 7 THEN SET article_title = CONCAT('Government Policy Changes Announced ', i);
            WHEN 8 THEN SET article_title = CONCAT('Medical Breakthrough Could Save Lives ', i);
            ELSE SET article_title = CONCAT('Local Community Responds to Crisis ', i);
        END CASE;
        
        SET article_url = CONCAT('https://example.com/article-', i);
        
        INSERT INTO articles (source_id, url, title, body, published_at) VALUES
        (current_source_id, 
         article_url,
         article_title,
         CONCAT('This is the body content for article ', i, '. Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.'),
         DATE_SUB(NOW(), INTERVAL FLOOR(RAND() * 365) DAY) + INTERVAL FLOOR(RAND() * 86400) SECOND);
        
        SET i = i + 1;
    END WHILE;
END//
DELIMITER ;

CALL generate_sample_articles();
DROP PROCEDURE generate_sample_articles;

-- =============================================
-- 3. INSERT VERIFICATION LOGS (100+ entries)
-- =============================================
INSERT INTO verification_logs (article_id, verifier, verdict, confidence, explanation_url, checked_at)
SELECT 
    a.article_id,
    CASE (a.article_id % 4)
        WHEN 0 THEN 'Snopes'
        WHEN 1 THEN 'PolitiFact'
        WHEN 2 THEN 'FactCheck.org'
        ELSE 'Reuters Fact Check'
    END as verifier,
    CASE 
        WHEN s.name IN ('BBC News', 'Reuters', 'Associated Press', 'NPR') THEN
            CASE (a.article_id % 10)
                WHEN 0 THEN 'true'
                WHEN 1 THEN 'true' 
                WHEN 2 THEN 'true'
                WHEN 3 THEN 'inconclusive'
                ELSE 'true'
            END
        WHEN s.name IN ('Daily Mail', 'Breitbart', 'InfoWars') THEN
            CASE (a.article_id % 8)
                WHEN 0 THEN 'false'
                WHEN 1 THEN 'misleading'
                WHEN 2 THEN 'false'
                WHEN 3 THEN 'misleading'
                WHEN 4 THEN 'inconclusive'
                ELSE 'misleading'
            END
        WHEN s.name IN ('The Onion', 'World News Daily Report', 'The Boston Tribune', 'News Examiner') THEN 'false'
        ELSE 
            CASE (a.article_id % 6)
                WHEN 0 THEN 'true'
                WHEN 1 THEN 'true'
                WHEN 2 THEN 'inconclusive'
                WHEN 3 THEN 'misleading'
                ELSE 'true'
            END
    END as verdict,
    CASE 
        WHEN s.name IN ('BBC News', 'Reuters', 'Associated Press') THEN 0.85 + (RAND() * 0.15)
        WHEN s.name IN ('The Onion', 'World News Daily Report') THEN 0.90 + (RAND() * 0.10)
        ELSE 0.70 + (RAND() * 0.25)
    END as confidence,
    CONCAT('https://factcheck.example.com/article-', a.article_id) as explanation_url,
    DATE_SUB(a.published_at, INTERVAL -FLOOR(RAND() * 72) HOUR) as checked_at
FROM articles a
JOIN sources s ON a.source_id = s.source_id
WHERE a.article_id <= 150
ORDER BY RAND()
LIMIT 120;

-- =============================================
-- 4. INSERT USER REPORTS (200+ entries)
-- =============================================
INSERT INTO user_reports (article_id, user_id, reason, severity, created_at)
SELECT 
    a.article_id,
    CONCAT('user_', FLOOR(1 + RAND() * 1000)) as user_id,
    CASE (a.article_id % 6)
        WHEN 0 THEN 'fake_news'
        WHEN 1 THEN 'misleading'
        WHEN 2 THEN 'spam'
        WHEN 3 THEN 'fake_news'
        WHEN 4 THEN 'misleading'
        ELSE 'other'
    END as reason,
    CASE 
        WHEN s.name IN ('The Onion', 'World News Daily Report', 'InfoWars', 'News Examiner') THEN 
            FLOOR(4 + RAND() * 2)  -- High severity (4-5)
        WHEN s.name IN ('Daily Mail', 'Breitbart', 'Natural News') THEN 
            FLOOR(3 + RAND() * 2)  -- Medium-high severity (3-4)
        ELSE 
            FLOOR(1 + RAND() * 3)  -- Low-medium severity (1-3)
    END as severity,
    DATE_SUB(a.published_at, INTERVAL -FLOOR(RAND() * 168) HOUR) as created_at
FROM articles a
JOIN sources s ON a.source_id = s.source_id
WHERE a.article_id <= 200
ORDER BY RAND()
LIMIT 250;

-- =============================================
-- 5. INSERT ARTICLE FLAGS (200+ entries)
-- =============================================
INSERT INTO article_flags (article_id, flag_type, score, flagged_at)
SELECT 
    a.article_id,
    CASE (a.article_id % 6)
        WHEN 0 THEN 'sensationalism'
        WHEN 1 THEN 'ai_generated'
        WHEN 2 THEN 'clickbait'
        WHEN 3 THEN 'bias'
        WHEN 4 THEN 'conspiracy'
        ELSE 'misinformation'
    END as flag_type,
    CASE 
        WHEN s.name IN ('The Onion', 'World News Daily Report', 'InfoWars', 'News Examiner') THEN 
            0.80 + (RAND() * 0.20)  -- High scores (0.8-1.0)
        WHEN s.name IN ('Daily Mail', 'Breitbart', 'Natural News') THEN 
            0.60 + (RAND() * 0.30)  -- Medium-high scores (0.6-0.9)
        WHEN s.name IN ('Fox News', 'MSNBC') THEN 
            0.40 + (RAND() * 0.40)  -- Medium scores (0.4-0.8)
        ELSE 
            0.10 + (RAND() * 0.40)  -- Low scores (0.1-0.5)
    END as score,
    DATE_SUB(a.published_at, INTERVAL -FLOOR(RAND() * 24) HOUR) as flagged_at
FROM articles a
JOIN sources s ON a.source_id = s.source_id
WHERE a.article_id <= 180
ORDER BY RAND()
LIMIT 220;

-- =============================================
-- 6. INITIALIZE SOURCE SCORES
-- =============================================
-- Trigger will automatically create initial scores, but let's ensure all sources have scores
INSERT IGNORE INTO source_scores (source_id, credibility_score) 
SELECT source_id, 0.50 FROM sources;

-- =============================================
-- 7. GENERATE INITIAL WEEKLY RANKINGS
-- =============================================
-- Generate rankings for the past 4 weeks
CALL generate_weekly_rankings(DATE_SUB(CURDATE(), INTERVAL 21 DAY));
CALL generate_weekly_rankings(DATE_SUB(CURDATE(), INTERVAL 14 DAY));
CALL generate_weekly_rankings(DATE_SUB(CURDATE(), INTERVAL 7 DAY));
CALL generate_weekly_rankings(CURDATE());

-- =============================================
-- 8. UPDATE FLAGS BASED ON BUSINESS RULES
-- =============================================
CALL flag_suspicious_articles();

-- =============================================
-- 9. FINAL SCORE COMPUTATION
-- =============================================
CALL recompute_all_scores();

-- =============================================
-- VERIFICATION QUERIES
-- =============================================
-- Display summary statistics
SELECT 'Data Loading Summary' as Info;

SELECT 
    'Sources' as Table_Name, 
    COUNT(*) as Record_Count 
FROM sources

UNION ALL

SELECT 
    'Articles' as Table_Name, 
    COUNT(*) as Record_Count 
FROM articles

UNION ALL

SELECT 
    'Verification Logs' as Table_Name, 
    COUNT(*) as Record_Count 
FROM verification_logs

UNION ALL

SELECT 
    'User Reports' as Table_Name, 
    COUNT(*) as Record_Count 
FROM user_reports

UNION ALL

SELECT 
    'Article Flags' as Table_Name, 
    COUNT(*) as Record_Count 
FROM article_flags

UNION ALL

SELECT 
    'Source Scores' as Table_Name, 
    COUNT(*) as Record_Count 
FROM source_scores

UNION ALL

SELECT 
    'Weekly Rankings' as Table_Name, 
    COUNT(*) as Record_Count 
FROM weekly_rankings;