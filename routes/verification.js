const express = require('express');
const { executeQuery } = require('../config/database');
const router = express.Router();

// POST /api/verification - Add verification result
router.post('/', async (req, res, next) => {
    try {
        const { article_id, verifier, verdict, confidence, explanation_url } = req.body;

        // Validate input
        if (!article_id || !verifier || !verdict || confidence === undefined) {
            return res.status(400).json({ 
                error: 'Missing required fields: article_id, verifier, verdict, confidence' 
            });
        }

        const validVerdicts = ['true', 'false', 'misleading', 'inconclusive'];
        if (!validVerdicts.includes(verdict)) {
            return res.status(400).json({ 
                error: `Invalid verdict. Must be one of: ${validVerdicts.join(', ')}` 
            });
        }

        if (confidence < 0 || confidence > 1) {
            return res.status(400).json({ 
                error: 'Confidence must be between 0.00 and 1.00' 
            });
        }

        // Check if article exists
        const articleCheckQuery = 'SELECT article_id FROM articles WHERE article_id = ?';
        const articleCheck = await executeQuery(articleCheckQuery, [article_id]);
        
        if (!articleCheck.success || articleCheck.data.length === 0) {
            return res.status(404).json({ error: 'Article not found' });
        }

        // Insert verification
        const insertQuery = `
            INSERT INTO verification_logs (article_id, verifier, verdict, confidence, explanation_url)
            VALUES (?, ?, ?, ?, ?)
        `;

        const result = await executeQuery(insertQuery, [
            article_id, verifier, verdict, confidence, explanation_url
        ]);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.status(201).json({
            message: 'Verification added successfully',
            verification_id: result.data.insertId,
            article_id,
            verifier,
            verdict,
            confidence
        });
    } catch (error) {
        next(error);
    }
});

// GET /api/verification/article/:id - Get verifications for an article
router.get('/article/:id', async (req, res, next) => {
    try {
        const articleId = parseInt(req.params.id);
        
        if (!articleId || articleId <= 0) {
            return res.status(400).json({ error: 'Invalid article ID' });
        }

        const query = `
            SELECT 
                vl.*,
                a.title as article_title,
                s.name as source_name
            FROM verification_logs vl
            JOIN articles a ON vl.article_id = a.article_id
            JOIN sources s ON a.source_id = s.source_id
            WHERE vl.article_id = ?
            ORDER BY vl.checked_at DESC
        `;

        const result = await executeQuery(query, [articleId]);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({
            article_id: articleId,
            verifications: result.data
        });
    } catch (error) {
        next(error);
    }
});

// GET /api/verification/verifiers - Get verifier performance stats
router.get('/verifiers', async (req, res, next) => {
    try {
        const query = `
            SELECT 
                vl.verifier,
                COUNT(*) as total_verifications,
                COUNT(DISTINCT vl.article_id) as unique_articles,
                AVG(vl.confidence) as avg_confidence,
                COUNT(CASE WHEN vl.verdict = 'true' THEN 1 END) as true_verdicts,
                COUNT(CASE WHEN vl.verdict = 'false' THEN 1 END) as false_verdicts,
                COUNT(CASE WHEN vl.verdict = 'misleading' THEN 1 END) as misleading_verdicts,
                COUNT(CASE WHEN vl.verdict = 'inconclusive' THEN 1 END) as inconclusive_verdicts,
                ROUND(COUNT(CASE WHEN vl.verdict IN ('false', 'misleading') THEN 1 END) * 100.0 / COUNT(*), 2) as negative_verdict_percentage
            FROM verification_logs vl
            GROUP BY vl.verifier
            ORDER BY total_verifications DESC
        `;

        const result = await executeQuery(query);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({ verifiers: result.data });
    } catch (error) {
        next(error);
    }
});

module.exports = router;