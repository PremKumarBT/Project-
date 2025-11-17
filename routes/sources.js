const express = require('express');
const { executeQuery, callProcedure } = require('../config/database');
const router = express.Router();

// GET /api/sources - List all sources with pagination
router.get('/', async (req, res, next) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const offset = (page - 1) * limit;
        const sortBy = req.query.sortBy || 'credibility_score';
        const sortOrder = req.query.sortOrder === 'asc' ? 'ASC' : 'DESC';
        const country = req.query.country;
        const leaning = req.query.leaning;

        let whereClause = '';
        let queryParams = [];

        if (country) {
            whereClause += ' WHERE s.country = ?';
            queryParams.push(country);
        }

        if (leaning) {
            whereClause += (whereClause ? ' AND' : ' WHERE') + ' s.declared_leaning = ?';
            queryParams.push(leaning);
        }

        const query = `
            SELECT 
                s.source_id,
                s.name,
                s.domain,
                s.country,
                s.declared_leaning,
                s.established_date,
                s.created_at,
                ss.credibility_score,
                ss.last_updated,
                COUNT(a.article_id) as total_articles,
                COUNT(CASE WHEN a.is_flagged THEN 1 END) as flagged_articles
            FROM sources s
            LEFT JOIN source_scores ss ON s.source_id = ss.source_id
            LEFT JOIN articles a ON s.source_id = a.source_id
            ${whereClause}
            GROUP BY s.source_id, s.name, s.domain, s.country, s.declared_leaning, 
                     s.established_date, s.created_at, ss.credibility_score, ss.last_updated
            ORDER BY ${sortBy} ${sortOrder}
            LIMIT ? OFFSET ?
        `;

        queryParams.push(limit, offset);

        const result = await executeQuery(query, queryParams);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        // Get total count for pagination
        const countQuery = `
            SELECT COUNT(DISTINCT s.source_id) as total
            FROM sources s
            ${whereClause}
        `;
        
        const countResult = await executeQuery(countQuery, queryParams.slice(0, -2));
        const totalSources = countResult.success ? countResult.data[0].total : 0;

        res.json({
            sources: result.data,
            pagination: {
                page,
                limit,
                total: totalSources,
                totalPages: Math.ceil(totalSources / limit)
            }
        });
    } catch (error) {
        next(error);
    }
});

// GET /api/sources/:id - Get specific source details
router.get('/:id', async (req, res, next) => {
    try {
        const sourceId = parseInt(req.params.id);
        
        if (!sourceId || sourceId <= 0) {
            return res.status(400).json({ error: 'Invalid source ID' });
        }

        const result = await callProcedure('get_source_analytics', [sourceId]);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        if (result.data[0].length === 0) {
            return res.status(404).json({ error: 'Source not found' });
        }

        res.json({ source: result.data[0][0] });
    } catch (error) {
        next(error);
    }
});

// GET /api/sources/rankings/weekly - Get weekly rankings
router.get('/rankings/weekly', async (req, res, next) => {
    try {
        const week = req.query.week || new Date().toISOString().split('T')[0];
        const limit = parseInt(req.query.limit) || 50;

        const query = `
            SELECT 
                wr.ranking_week,
                wr.rank_pos,
                wr.score,
                s.source_id,
                s.name,
                s.domain,
                s.country,
                s.declared_leaning,
                LAG(wr.rank_pos) OVER (PARTITION BY s.source_id ORDER BY wr.ranking_week) as prev_rank,
                LAG(wr.score) OVER (PARTITION BY s.source_id ORDER BY wr.ranking_week) as prev_score
            FROM weekly_rankings wr
            JOIN sources s ON wr.source_id = s.source_id
            WHERE wr.ranking_week = ?
            ORDER BY wr.rank_pos ASC
            LIMIT ?
        `;

        const result = await executeQuery(query, [week, limit]);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({
            week,
            rankings: result.data.map(row => ({
                ...row,
                rank_change: row.prev_rank ? row.prev_rank - row.rank_pos : null,
                score_change: row.prev_score ? (row.score - row.prev_score).toFixed(3) : null
            }))
        });
    } catch (error) {
        next(error);
    }
});

// GET /api/sources/credibility/top - Get top credible sources
router.get('/credibility/top', async (req, res, next) => {
    try {
        const limit = parseInt(req.query.limit) || 10;

        const query = `
            SELECT 
                s.source_id,
                s.name,
                s.domain,
                s.country,
                s.declared_leaning,
                ss.credibility_score,
                COUNT(a.article_id) as total_articles,
                COUNT(CASE WHEN a.is_flagged THEN 1 END) as flagged_articles,
                ROUND(COUNT(CASE WHEN a.is_flagged THEN 1 END) * 100.0 / NULLIF(COUNT(a.article_id), 0), 2) as flagged_percentage
            FROM sources s
            JOIN source_scores ss ON s.source_id = ss.source_id
            LEFT JOIN articles a ON s.source_id = a.source_id
            GROUP BY s.source_id, s.name, s.domain, s.country, s.declared_leaning, ss.credibility_score
            ORDER BY ss.credibility_score DESC
            LIMIT ?
        `;

        const result = await executeQuery(query, [limit]);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({ sources: result.data });
    } catch (error) {
        next(error);
    }
});

// GET /api/sources/credibility/bottom - Get least credible sources
router.get('/credibility/bottom', async (req, res, next) => {
    try {
        const limit = parseInt(req.query.limit) || 10;

        const query = `
            SELECT 
                s.source_id,
                s.name,
                s.domain,
                s.country,
                s.declared_leaning,
                ss.credibility_score,
                COUNT(a.article_id) as total_articles,
                COUNT(CASE WHEN a.is_flagged THEN 1 END) as flagged_articles,
                ROUND(COUNT(CASE WHEN a.is_flagged THEN 1 END) * 100.0 / NULLIF(COUNT(a.article_id), 0), 2) as flagged_percentage
            FROM sources s
            JOIN source_scores ss ON s.source_id = ss.source_id
            LEFT JOIN articles a ON s.source_id = a.source_id
            GROUP BY s.source_id, s.name, s.domain, s.country, s.declared_leaning, ss.credibility_score
            ORDER BY ss.credibility_score ASC
            LIMIT ?
        `;

        const result = await executeQuery(query, [limit]);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({ sources: result.data });
    } catch (error) {
        next(error);
    }
});

// POST /api/sources/:id/recompute - Trigger score recomputation
router.post('/:id/recompute', async (req, res, next) => {
    try {
        const sourceId = parseInt(req.params.id);
        
        if (!sourceId || sourceId <= 0) {
            return res.status(400).json({ error: 'Invalid source ID' });
        }

        const result = await callProcedure('recompute_score_for_source', [sourceId]);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        // Get updated score
        const scoreQuery = `
            SELECT credibility_score, last_updated 
            FROM source_scores 
            WHERE source_id = ?
        `;
        
        const scoreResult = await executeQuery(scoreQuery, [sourceId]);
        
        if (scoreResult.success && scoreResult.data.length > 0) {
            res.json({
                message: 'Score recomputed successfully',
                source_id: sourceId,
                new_score: scoreResult.data[0].credibility_score,
                updated_at: scoreResult.data[0].last_updated
            });
        } else {
            res.json({
                message: 'Score recomputed successfully',
                source_id: sourceId
            });
        }
    } catch (error) {
        next(error);
    }
});

// GET /api/sources/countries - Get available countries
router.get('/countries/list', async (req, res, next) => {
    try {
        const query = `
            SELECT DISTINCT country, COUNT(*) as source_count
            FROM sources 
            WHERE country IS NOT NULL 
            GROUP BY country 
            ORDER BY source_count DESC, country ASC
        `;

        const result = await executeQuery(query);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({ countries: result.data });
    } catch (error) {
        next(error);
    }
});

module.exports = router;