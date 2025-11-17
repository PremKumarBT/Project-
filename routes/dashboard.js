const express = require('express');
const { executeQuery } = require('../config/database');
const router = express.Router();

// GET /api/dashboard/stats - Get dashboard statistics
router.get('/stats', async (req, res, next) => {
    try {
        // Get overall statistics
        const statsQueries = [
            'SELECT COUNT(*) as total_sources FROM sources',
            'SELECT COUNT(*) as total_articles FROM articles',
            'SELECT COUNT(*) as flagged_articles FROM articles WHERE is_flagged = TRUE',
            'SELECT COUNT(*) as total_verifications FROM verification_logs',
            'SELECT COUNT(*) as total_reports FROM user_reports',
            'SELECT COUNT(*) as total_flags FROM article_flags',
            'SELECT AVG(credibility_score) as avg_credibility FROM source_scores',
            `SELECT COUNT(*) as high_credibility_sources FROM source_scores WHERE credibility_score >= 0.7`,
            `SELECT COUNT(*) as low_credibility_sources FROM source_scores WHERE credibility_score < 0.4`
        ];

        const results = await Promise.all(
            statsQueries.map(query => executeQuery(query))
        );

        // Check if all queries succeeded
        const allSuccess = results.every(result => result.success);
        if (!allSuccess) {
            return res.status(500).json({ error: 'Failed to fetch statistics' });
        }

        const stats = {
            total_sources: results[0].data[0].total_sources,
            total_articles: results[1].data[0].total_articles,
            flagged_articles: results[2].data[0].flagged_articles,
            total_verifications: results[3].data[0].total_verifications,
            total_reports: results[4].data[0].total_reports,
            total_flags: results[5].data[0].total_flags,
            avg_credibility: parseFloat(results[6].data[0].avg_credibility || 0).toFixed(3),
            high_credibility_sources: results[7].data[0].high_credibility_sources,
            low_credibility_sources: results[8].data[0].low_credibility_sources,
            flagged_percentage: results[1].data[0].total_articles > 0 
                ? ((results[2].data[0].flagged_articles / results[1].data[0].total_articles) * 100).toFixed(2)
                : 0
        };

        res.json({ statistics: stats });
    } catch (error) {
        next(error);
    }
});

// GET /api/dashboard/credibility-distribution - Get credibility score distribution
router.get('/credibility-distribution', async (req, res, next) => {
    try {
        const query = `SELECT * FROM v_credibility_distribution ORDER BY MIN(credibility_score) DESC`;

        const result = await executeQuery(query);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({ distribution: result.data });
    } catch (error) {
        next(error);
    }
});

// GET /api/dashboard/activity - Get daily activity summary
router.get('/activity', async (req, res, next) => {
    try {
        const days = parseInt(req.query.days) || 14;

        const query = `
            SELECT 
                activity_date,
                SUM(CASE WHEN activity_type = 'article' THEN count ELSE 0 END) as articles_published,
                SUM(CASE WHEN activity_type = 'verification' THEN count ELSE 0 END) as verifications_done,
                SUM(CASE WHEN activity_type = 'user_report' THEN count ELSE 0 END) as reports_submitted,
                SUM(CASE WHEN activity_type = 'ml_flag' THEN count ELSE 0 END) as ml_flags_created,
                SUM(count) as total_activity
            FROM v_daily_activity
            WHERE activity_date >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
            GROUP BY activity_date
            ORDER BY activity_date DESC
        `;

        const result = await executeQuery(query, [days]);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({
            timeframe_days: days,
            activity: result.data
        });
    } catch (error) {
        next(error);
    }
});

// GET /api/dashboard/top-sources - Get top performing sources
router.get('/top-sources', async (req, res, next) => {
    try {
        const type = req.query.type || 'credible'; // 'credible' or 'flagged'
        const limit = parseInt(req.query.limit) || 10;

        let query;
        if (type === 'credible') {
            query = `
                SELECT 
                    s.name,
                    s.domain,
                    s.country,
                    ss.credibility_score,
                    COUNT(a.article_id) as total_articles,
                    COUNT(CASE WHEN a.is_flagged THEN 1 END) as flagged_articles
                FROM sources s
                JOIN source_scores ss ON s.source_id = ss.source_id
                LEFT JOIN articles a ON s.source_id = a.source_id
                GROUP BY s.source_id, s.name, s.domain, s.country, ss.credibility_score
                ORDER BY ss.credibility_score DESC
                LIMIT ?
            `;
        } else {
            query = `
                SELECT 
                    s.name,
                    s.domain,
                    s.country,
                    ss.credibility_score,
                    COUNT(a.article_id) as total_articles,
                    COUNT(CASE WHEN a.is_flagged THEN 1 END) as flagged_articles,
                    ROUND(COUNT(CASE WHEN a.is_flagged THEN 1 END) * 100.0 / NULLIF(COUNT(a.article_id), 0), 2) as flagged_percentage
                FROM sources s
                JOIN source_scores ss ON s.source_id = ss.source_id
                LEFT JOIN articles a ON s.source_id = a.source_id
                GROUP BY s.source_id, s.name, s.domain, s.country, ss.credibility_score
                HAVING total_articles > 0
                ORDER BY flagged_percentage DESC, flagged_articles DESC
                LIMIT ?
            `;
        }

        const result = await executeQuery(query, [limit]);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({
            type,
            sources: result.data
        });
    } catch (error) {
        next(error);
    }
});

// GET /api/dashboard/verification-trends - Get verification trends
router.get('/verification-trends', async (req, res, next) => {
    try {
        const days = parseInt(req.query.days) || 30;

        const query = `
            SELECT 
                DATE(vl.checked_at) as check_date,
                COUNT(*) as total_verifications,
                COUNT(CASE WHEN vl.verdict = 'true' THEN 1 END) as true_verdicts,
                COUNT(CASE WHEN vl.verdict = 'false' THEN 1 END) as false_verdicts,
                COUNT(CASE WHEN vl.verdict = 'misleading' THEN 1 END) as misleading_verdicts,
                COUNT(CASE WHEN vl.verdict = 'inconclusive' THEN 1 END) as inconclusive_verdicts,
                AVG(vl.confidence) as avg_confidence
            FROM verification_logs vl
            WHERE vl.checked_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
            GROUP BY DATE(vl.checked_at)
            ORDER BY check_date DESC
        `;

        const result = await executeQuery(query, [days]);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({
            timeframe_days: days,
            verification_trends: result.data
        });
    } catch (error) {
        next(error);
    }
});

// GET /api/dashboard/country-analysis - Get country-wise source analysis
router.get('/country-analysis', async (req, res, next) => {
    try {
        const query = `
            SELECT 
                s.country,
                COUNT(*) as total_sources,
                ROUND(AVG(ss.credibility_score), 3) as avg_credibility,
                COUNT(CASE WHEN ss.credibility_score >= 0.7 THEN 1 END) as high_credibility_sources,
                COUNT(CASE WHEN ss.credibility_score < 0.4 THEN 1 END) as low_credibility_sources,
                COUNT(a.article_id) as total_articles,
                COUNT(CASE WHEN a.is_flagged THEN 1 END) as flagged_articles
            FROM sources s
            JOIN source_scores ss ON s.source_id = ss.source_id
            LEFT JOIN articles a ON s.source_id = a.source_id
            WHERE s.country IS NOT NULL
            GROUP BY s.country
            ORDER BY avg_credibility DESC, total_sources DESC
        `;

        const result = await executeQuery(query);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({ country_analysis: result.data });
    } catch (error) {
        next(error);
    }
});

// GET /api/dashboard/ml-flag-analysis - Get ML flag effectiveness analysis
router.get('/ml-flag-analysis', async (req, res, next) => {
    try {
        const query = `
            SELECT 
                af.flag_type,
                COUNT(*) as total_flags,
                ROUND(AVG(af.score), 3) as avg_score,
                COUNT(CASE WHEN af.score > 0.8 THEN 1 END) as high_confidence_flags,
                COUNT(CASE WHEN a.is_flagged THEN 1 END) as articles_actually_flagged,
                ROUND(COUNT(CASE WHEN a.is_flagged THEN 1 END) * 100.0 / COUNT(*), 2) as effectiveness_percentage
            FROM article_flags af
            JOIN articles a ON af.article_id = a.article_id
            GROUP BY af.flag_type
            ORDER BY effectiveness_percentage DESC
        `;

        const result = await executeQuery(query);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({ ml_flag_analysis: result.data });
    } catch (error) {
        next(error);
    }
});

// GET /api/dashboard/recent-activity - Get recent activity across all types
router.get('/recent-activity', async (req, res, next) => {
    try {
        const limit = parseInt(req.query.limit) || 20;

        const query = `
            (
                SELECT 'article' as type, a.title as description, s.name as source, a.fetched_at as timestamp
                FROM articles a 
                JOIN sources s ON a.source_id = s.source_id
                ORDER BY a.fetched_at DESC 
                LIMIT ?
            )
            UNION ALL
            (
                SELECT 'verification' as type, 
                       CONCAT('Verified as ', vl.verdict, ' by ', vl.verifier) as description,
                       s.name as source,
                       vl.checked_at as timestamp
                FROM verification_logs vl
                JOIN articles a ON vl.article_id = a.article_id
                JOIN sources s ON a.source_id = s.source_id
                ORDER BY vl.checked_at DESC
                LIMIT ?
            )
            UNION ALL
            (
                SELECT 'report' as type,
                       CONCAT('Reported for ', ur.reason, ' (severity: ', ur.severity, ')') as description,
                       s.name as source,
                       ur.created_at as timestamp
                FROM user_reports ur
                JOIN articles a ON ur.article_id = a.article_id
                JOIN sources s ON a.source_id = s.source_id
                ORDER BY ur.created_at DESC
                LIMIT ?
            )
            ORDER BY timestamp DESC
            LIMIT ?
        `;

        const result = await executeQuery(query, [limit, limit, limit, limit]);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({ recent_activity: result.data });
    } catch (error) {
        next(error);
    }
});

module.exports = router;