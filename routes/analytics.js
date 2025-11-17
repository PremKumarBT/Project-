const express = require('express');
const { executeQuery, callProcedure } = require('../config/database');
const router = express.Router();

// POST /api/analytics/recompute-all - Recompute all source scores
router.post('/recompute-all', async (req, res, next) => {
    try {
        const result = await callProcedure('recompute_all_scores');
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({
            message: 'All source scores recomputed successfully',
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        next(error);
    }
});

// POST /api/analytics/generate-rankings - Generate weekly rankings
router.post('/generate-rankings', async (req, res, next) => {
    try {
        const week = req.body.week || new Date().toISOString().split('T')[0];
        
        const result = await callProcedure('generate_weekly_rankings', [week]);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({
            message: 'Weekly rankings generated successfully',
            week,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        next(error);
    }
});

// POST /api/analytics/flag-articles - Run article flagging procedure
router.post('/flag-articles', async (req, res, next) => {
    try {
        const result = await callProcedure('flag_suspicious_articles');
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({
            message: 'Article flagging completed successfully',
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        next(error);
    }
});

// GET /api/analytics/comprehensive/:sourceId - Get comprehensive source analytics
router.get('/comprehensive/:sourceId', async (req, res, next) => {
    try {
        const sourceId = parseInt(req.params.sourceId);
        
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

        res.json({ 
            source_id: sourceId,
            analytics: result.data[0][0] 
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;