const express = require('express');
const { executeQuery } = require('../config/database');
const router = express.Router();

// POST /api/reports - Submit a user report
router.post('/', async (req, res, next) => {
    try {
        const { article_id, user_id, reason, severity } = req.body;

        // Validate input
        if (!article_id || !user_id || !reason || !severity) {
            return res.status(400).json({ 
                error: 'Missing required fields: article_id, user_id, reason, severity' 
            });
        }

        if (severity < 1 || severity > 5) {
            return res.status(400).json({ 
                error: 'Severity must be between 1 and 5' 
            });
        }

        const validReasons = ['fake_news', 'misleading', 'spam', 'hate_speech', 'violence', 'other'];
        if (!validReasons.includes(reason)) {
            return res.status(400).json({ 
                error: `Invalid reason. Must be one of: ${validReasons.join(', ')}` 
            });
        }

        // Check if article exists
        const articleCheckQuery = 'SELECT article_id FROM articles WHERE article_id = ?';
        const articleCheck = await executeQuery(articleCheckQuery, [article_id]);
        
        if (!articleCheck.success || articleCheck.data.length === 0) {
            return res.status(404).json({ error: 'Article not found' });
        }

        // Insert the report
        const insertQuery = `
            INSERT INTO user_reports (article_id, user_id, reason, severity)
            VALUES (?, ?, ?, ?)
        `;

        const result = await executeQuery(insertQuery, [article_id, user_id, reason, severity]);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.status(201).json({
            message: 'Report submitted successfully',
            report_id: result.data.insertId,
            article_id,
            user_id,
            reason,
            severity
        });
    } catch (error) {
        next(error);
    }
});

// GET /api/reports/article/:id - Get reports for a specific article
router.get('/article/:id', async (req, res, next) => {
    try {
        const articleId = parseInt(req.params.id);
        
        if (!articleId || articleId <= 0) {
            return res.status(400).json({ error: 'Invalid article ID' });
        }

        const query = `
            SELECT 
                ur.report_id,
                ur.user_id,
                ur.reason,
                ur.severity,
                ur.created_at,
                a.title as article_title
            FROM user_reports ur
            JOIN articles a ON ur.article_id = a.article_id
            WHERE ur.article_id = ?
            ORDER BY ur.created_at DESC
        `;

        const result = await executeQuery(query, [articleId]);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        // Get report summary
        const summaryQuery = `
            SELECT 
                COUNT(*) as total_reports,
                AVG(severity) as avg_severity,
                COUNT(CASE WHEN severity >= 4 THEN 1 END) as high_severity_reports,
                GROUP_CONCAT(DISTINCT reason) as reported_reasons
            FROM user_reports
            WHERE article_id = ?
        `;

        const summaryResult = await executeQuery(summaryQuery, [articleId]);

        res.json({
            article_id: articleId,
            reports: result.data,
            summary: summaryResult.success ? summaryResult.data[0] : null
        });
    } catch (error) {
        next(error);
    }
});

// GET /api/reports/most-reported - Get most reported articles
router.get('/most-reported', async (req, res, next) => {
    try {
        const limit = parseInt(req.query.limit) || 20;
        const minSeverity = parseInt(req.query.min_severity) || 1;

        const query = `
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
            WHERE ur.severity >= ?
            GROUP BY a.article_id, a.title, s.name, a.is_flagged, ss.credibility_score
            ORDER BY severity_sum DESC, total_reports DESC
            LIMIT ?
        `;

        const result = await executeQuery(query, [minSeverity, limit]);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({ 
            most_reported: result.data,
            filters: {
                min_severity: minSeverity,
                limit
            }
        });
    } catch (error) {
        next(error);
    }
});

// GET /api/reports/user/:userId - Get reports by specific user
router.get('/user/:userId', async (req, res, next) => {
    try {
        const userId = req.params.userId;
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const offset = (page - 1) * limit;

        const query = `
            SELECT 
                ur.report_id,
                ur.article_id,
                a.title as article_title,
                s.name as source_name,
                ur.reason,
                ur.severity,
                ur.created_at,
                a.is_flagged
            FROM user_reports ur
            JOIN articles a ON ur.article_id = a.article_id
            JOIN sources s ON a.source_id = s.source_id
            WHERE ur.user_id = ?
            ORDER BY ur.created_at DESC
            LIMIT ? OFFSET ?
        `;

        const result = await executeQuery(query, [userId, limit, offset]);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        // Get user report statistics
        const statsQuery = `
            SELECT 
                COUNT(*) as total_reports,
                AVG(severity) as avg_severity,
                COUNT(DISTINCT reason) as unique_reasons,
                COUNT(DISTINCT article_id) as unique_articles,
                MIN(created_at) as first_report,
                MAX(created_at) as latest_report
            FROM user_reports
            WHERE user_id = ?
        `;

        const statsResult = await executeQuery(statsQuery, [userId]);

        res.json({
            user_id: userId,
            reports: result.data,
            statistics: statsResult.success ? statsResult.data[0] : null,
            pagination: { page, limit }
        });
    } catch (error) {
        next(error);
    }
});

// GET /api/reports/summary - Get overall reporting summary
router.get('/summary', async (req, res, next) => {
    try {
        const timeframe = parseInt(req.query.days) || 30;

        const query = `
            SELECT 
                ur.reason,
                COUNT(*) as total_reports,
                ROUND(AVG(ur.severity), 2) as avg_severity,
                COUNT(DISTINCT ur.user_id) as unique_reporters,
                COUNT(DISTINCT ur.article_id) as unique_articles,
                COUNT(CASE WHEN a.is_flagged THEN 1 END) as articles_actually_flagged,
                ROUND(COUNT(CASE WHEN a.is_flagged THEN 1 END) * 100.0 / COUNT(DISTINCT ur.article_id), 2) as accuracy_percentage
            FROM user_reports ur
            JOIN articles a ON ur.article_id = a.article_id
            WHERE ur.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
            GROUP BY ur.reason
            ORDER BY total_reports DESC
        `;

        const result = await executeQuery(query, [timeframe]);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        // Get daily report counts
        const dailyQuery = `
            SELECT 
                DATE(created_at) as report_date,
                COUNT(*) as reports_count,
                AVG(severity) as avg_daily_severity
            FROM user_reports
            WHERE created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
            GROUP BY DATE(created_at)
            ORDER BY report_date DESC
        `;

        const dailyResult = await executeQuery(dailyQuery, [timeframe]);

        res.json({
            timeframe_days: timeframe,
            summary_by_reason: result.data,
            daily_reports: dailyResult.success ? dailyResult.data : []
        });
    } catch (error) {
        next(error);
    }
});

// DELETE /api/reports/:id - Delete a report (for moderation)
router.delete('/:id', async (req, res, next) => {
    try {
        const reportId = parseInt(req.params.id);
        
        if (!reportId || reportId <= 0) {
            return res.status(400).json({ error: 'Invalid report ID' });
        }

        // Check if report exists
        const checkQuery = 'SELECT report_id FROM user_reports WHERE report_id = ?';
        const checkResult = await executeQuery(checkQuery, [reportId]);
        
        if (!checkResult.success || checkResult.data.length === 0) {
            return res.status(404).json({ error: 'Report not found' });
        }

        // Delete the report
        const deleteQuery = 'DELETE FROM user_reports WHERE report_id = ?';
        const result = await executeQuery(deleteQuery, [reportId]);
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({
            message: 'Report deleted successfully',
            report_id: reportId
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;