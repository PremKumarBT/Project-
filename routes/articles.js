const express = require('express');
const { executeQuery } = require('../config/database');
const router = express.Router();

// GET /api/articles - List articles with filtering
router.get('/', async (req, res, next) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const offset = (page - 1) * limit;
        const flaggedOnly = req.query.flagged === 'true';
        const sourceId = req.query.source_id;
        const search = req.query.search;

        let whereClause = '';
        let queryParams = [];

        if (flaggedOnly) {
            whereClause += ' WHERE a.is_flagged = TRUE';
        }

        if (sourceId) {
            whereClause += (whereClause ? ' AND' : ' WHERE') + ' a.source_id = ?';
            queryParams.push(parseInt(sourceId));
        }

        if (search) {
            whereClause += (whereClause ? ' AND' : ' WHERE') + ' (a.title LIKE ? OR a.body LIKE ?)';
            const searchTerm = `%${search}%`;
            queryParams.push(searchTerm, searchTerm);
        }

        const query = `
            SELECT 
                a.article_id,
                a.title,
                a.url,
                a.published_at,
                a.is_flagged,
                s.name as source_name,
                s.domain as source_domain,
                ss.credibility_score as source_credibility,
                COUNT(vl.verification_id) as verification_count,
                COUNT(ur.report_id) as report_count,
                COUNT(af.flag_id) as ml_flag_count,
                MAX(af.score) as max_flag_score
            FROM articles a
            JOIN sources s ON a.source_id = s.source_id
            LEFT JOIN source_scores ss ON s.source_id = ss.source_id
            LEFT JOIN verification_logs vl ON a.article_id = vl.article_id
            LEFT JOIN user_reports ur ON a.article_id = ur.article_id
            LEFT JOIN article_flags af ON a.article_id = af.article_id
            ${whereClause}
            GROUP BY a.article_id, a.title, a.url, a.published_at, a.is_flagged,
                     s.name, s.domain, ss.credibility_score
            ORDER BY a.published_at DESC
            LIMIT ? OFFSET ?
        `;

        queryParams.push(limit, offset);

        const result = await executeQuery(query, queryParams);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        // Get total count for pagination
        const countQuery = `
            SELECT COUNT(DISTINCT a.article_id) as total
            FROM articles a
            JOIN sources s ON a.source_id = s.source_id
            ${whereClause}
        `;
        
        const countResult = await executeQuery(countQuery, queryParams.slice(0, -2));
        const totalArticles = countResult.success ? countResult.data[0].total : 0;

        res.json({
            articles: result.data,
            pagination: {
                page,
                limit,
                total: totalArticles,
                totalPages: Math.ceil(totalArticles / limit)
            }
        });
    } catch (error) {
        next(error);
    }
});

// GET /api/articles/:id - Get specific article details
router.get('/:id', async (req, res, next) => {
    try {
        const articleId = parseInt(req.params.id);
        
        if (!articleId || articleId <= 0) {
            return res.status(400).json({ error: 'Invalid article ID' });
        }

        // Get article details
        const articleQuery = `
            SELECT 
                a.*,
                s.name as source_name,
                s.domain as source_domain,
                s.country as source_country,
                ss.credibility_score as source_credibility
            FROM articles a
            JOIN sources s ON a.source_id = s.source_id
            LEFT JOIN source_scores ss ON s.source_id = ss.source_id
            WHERE a.article_id = ?
        `;

        const articleResult = await executeQuery(articleQuery, [articleId]);
        
        if (!articleResult.success) {
            return res.status(500).json({ error: articleResult.error });
        }

        if (articleResult.data.length === 0) {
            return res.status(404).json({ error: 'Article not found' });
        }

        const article = articleResult.data[0];

        // Get verifications
        const verificationsQuery = `
            SELECT verifier, verdict, confidence, explanation_url, checked_at
            FROM verification_logs
            WHERE article_id = ?
            ORDER BY checked_at DESC
        `;

        const verificationsResult = await executeQuery(verificationsQuery, [articleId]);
        
        // Get user reports
        const reportsQuery = `
            SELECT reason, severity, created_at, user_id
            FROM user_reports
            WHERE article_id = ?
            ORDER BY created_at DESC
        `;

        const reportsResult = await executeQuery(reportsQuery, [articleId]);

        // Get ML flags
        const flagsQuery = `
            SELECT flag_type, score, flagged_at
            FROM article_flags
            WHERE article_id = ?
            ORDER BY score DESC
        `;

        const flagsResult = await executeQuery(flagsQuery, [articleId]);

        res.json({
            article,
            verifications: verificationsResult.success ? verificationsResult.data : [],
            reports: reportsResult.success ? reportsResult.data : [],
            ml_flags: flagsResult.success ? flagsResult.data : []
        });
    } catch (error) {
        next(error);
    }
});

// GET /api/articles/flagged/list - Get flagged articles with risk scores
router.get('/flagged/list', async (req, res, next) => {
    try {
        const limit = parseInt(req.query.limit) || 50;

        const query = `
            SELECT * FROM v_top_flagged_articles
            LIMIT ?
        `;

        const result = await executeQuery(query, [limit]);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({ flagged_articles: result.data });
    } catch (error) {
        next(error);
    }
});

// GET /api/articles/conflicts - Get articles with conflicting fact-checks
router.get('/conflicts', async (req, res, next) => {
    try {
        const query = `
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
                a.url,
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
            LIMIT 25
        `;

        const result = await executeQuery(query);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({ conflicting_articles: result.data });
    } catch (error) {
        next(error);
    }
});

// GET /api/articles/search - Full-text search
router.get('/search', async (req, res, next) => {
    try {
        const searchTerm = req.query.q;
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const offset = (page - 1) * limit;

        if (!searchTerm || searchTerm.trim().length === 0) {
            return res.status(400).json({ error: 'Search term is required' });
        }

        const query = `
            SELECT 
                a.article_id,
                a.title,
                a.url,
                a.published_at,
                a.is_flagged,
                s.name as source_name,
                s.domain as source_domain,
                ss.credibility_score as source_credibility,
                MATCH(a.title, a.body) AGAINST(? IN NATURAL LANGUAGE MODE) as relevance_score
            FROM articles a
            JOIN sources s ON a.source_id = s.source_id
            LEFT JOIN source_scores ss ON s.source_id = ss.source_id
            WHERE MATCH(a.title, a.body) AGAINST(? IN NATURAL LANGUAGE MODE)
            ORDER BY relevance_score DESC, a.published_at DESC
            LIMIT ? OFFSET ?
        `;

        const result = await executeQuery(query, [searchTerm, searchTerm, limit, offset]);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({
            search_term: searchTerm,
            articles: result.data,
            pagination: {
                page,
                limit,
                total: result.data.length // Approximate for full-text search
            }
        });
    } catch (error) {
        next(error);
    }
});

// GET /api/articles/trending - Get trending/most reported articles
router.get('/trending', async (req, res, next) => {
    try {
        const timeframe = req.query.timeframe || '7'; // days
        const limit = parseInt(req.query.limit) || 20;

        const query = `
            SELECT 
                a.article_id,
                a.title,
                a.url,
                s.name as source_name,
                a.published_at,
                a.is_flagged,
                COUNT(ur.report_id) as recent_reports,
                COUNT(vl.verification_id) as recent_verifications,
                COUNT(af.flag_id) as recent_flags,
                ss.credibility_score as source_credibility
            FROM articles a
            JOIN sources s ON a.source_id = s.source_id
            LEFT JOIN source_scores ss ON s.source_id = ss.source_id
            LEFT JOIN user_reports ur ON a.article_id = ur.article_id 
                AND ur.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
            LEFT JOIN verification_logs vl ON a.article_id = vl.article_id 
                AND vl.checked_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
            LEFT JOIN article_flags af ON a.article_id = af.article_id 
                AND af.flagged_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
            WHERE a.published_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
            GROUP BY a.article_id, a.title, a.url, s.name, a.published_at, a.is_flagged, ss.credibility_score
            HAVING (recent_reports + recent_verifications + recent_flags) > 0
            ORDER BY (recent_reports * 3 + recent_verifications * 2 + recent_flags) DESC
            LIMIT ?
        `;

        const result = await executeQuery(query, [timeframe, timeframe, timeframe, timeframe, limit]);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({
            timeframe_days: parseInt(timeframe),
            trending_articles: result.data
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;