# Fake News Detection & Source Credibility Database System
## Complete Project Documentation

### 1. Introduction

The Fake News Detection & Source Credibility Database System is a comprehensive solution designed to assess the credibility of news sources and detect potentially fake or misleading news articles. The system combines automated machine learning flags, crowd-sourced user reports, and professional fact-checking results to compute credibility scores for news sources.

### 2. Problem Statement

In the digital age, misinformation and fake news spread rapidly through various online platforms. Traditional methods of fact-checking are often too slow to keep up with the volume of content being published. This system addresses the need for:

- **Automated Detection**: Real-time flagging of suspicious content
- **Source Credibility Assessment**: Objective scoring of news publishers
- **Crowd-Sourced Verification**: Community-driven reporting system
- **Professional Fact-Checking Integration**: Incorporation of expert verification
- **Trending Analysis**: Identification of viral misinformation

### 3. System Objectives

1. **Credibility Scoring**: Compute objective credibility scores for news sources based on multiple factors
2. **Content Flagging**: Automatically flag suspicious articles using business rules
3. **Trend Analysis**: Track credibility trends over time with weekly rankings
4. **User Engagement**: Enable crowd-sourced reporting and verification
5. **Data Analytics**: Provide comprehensive analytics and reporting capabilities
6. **Real-time Monitoring**: Offer a dashboard for monitoring system metrics

### 4. ER Diagram

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│     SOURCES     │    │    ARTICLES     │    │ VERIFICATION_   │
│                 │    │                 │    │     LOGS        │
│ source_id (PK)  │────│ source_id (FK)  │    │                 │
│ name            │    │ article_id (PK) │────│ article_id (FK) │
│ domain          │    │ url             │    │ verification_id │
│ country         │    │ title           │    │ verifier        │
│ established_date│    │ body            │    │ verdict         │
│ declared_leaning│    │ published_at    │    │ confidence      │
│ created_at      │    │ fetched_at      │    │ checked_at      │
└─────────────────┘    │ headline_hash   │    └─────────────────┘
                       │ is_flagged      │
                       └─────────────────┘
                              │
                    ┌─────────┼─────────┐
                    │                   │
         ┌─────────────────┐   ┌─────────────────┐
         │ USER_REPORTS    │   │ ARTICLE_FLAGS   │
         │                 │   │                 │
         │ report_id (PK)  │   │ flag_id (PK)    │
         │ article_id (FK) │   │ article_id (FK) │
         │ user_id         │   │ flag_type       │
         │ reason          │   │ score           │
         │ severity        │   │ flagged_at      │
         │ created_at      │   └─────────────────┘
         └─────────────────┘

┌─────────────────┐    ┌─────────────────┐
│ SOURCE_SCORES   │    │ WEEKLY_RANKINGS │
│                 │    │                 │
│ source_id (PK)  │    │ ranking_week    │
│ credibility_    │    │ source_id (FK)  │
│   score         │    │ score           │
│ last_updated    │    │ rank_pos        │
└─────────────────┘    └─────────────────┘
```

### 5. Database Schema

#### Core Tables

**sources**: News publishers and their metadata
- Primary Key: `source_id`
- Indexes: `domain`, `country`, `established_date`
- Constraints: Unique domain names

**articles**: News articles with content and metadata  
- Primary Key: `article_id`
- Foreign Key: `source_id` → sources
- Indexes: `published_at`, `is_flagged`, `headline_hash`
- Full-text search on `title` and `body`

**verification_logs**: Professional fact-checker results
- Primary Key: `verification_id`
- Foreign Key: `article_id` → articles
- Constraints: Confidence between 0.00-1.00

**user_reports**: Crowd-sourced reports about articles
- Primary Key: `report_id`  
- Foreign Key: `article_id` → articles
- Constraints: Severity between 1-5

**article_flags**: Automated ML classifier flags
- Primary Key: `flag_id`
- Foreign Key: `article_id` → articles
- Constraints: Score between 0.00-1.00

**source_scores**: Computed credibility scores
- Primary Key: `source_id`
- Foreign Key: `source_id` → sources
- Auto-updated via triggers

**weekly_rankings**: Historical ranking snapshots
- Composite Primary Key: `(ranking_week, source_id)`
- Generated via stored procedures

### 6. Credibility Scoring Logic

The credibility score is computed using a weighted formula that considers multiple factors:

```sql
credibility_score = 
    0.6 * avg_verdict_score +
    0.2 * (1 - normalized_user_report_rate) +
    0.15 * (1 - recent_flag_rate) +
    0.05 * age_factor
```

#### Components:

1. **Verification Accuracy Score (60% weight)**
   - Based on fact-checker verdicts
   - True = 1.0, Inconclusive = 0.5, Misleading = 0.25, False = 0.0
   - Weighted by confidence scores

2. **User Report Penalty (20% weight)**
   - Penalty based on high-severity user reports
   - Normalized by article count and recency

3. **Automated Flag Penalty (15% weight)**
   - Penalty from ML classifier flags
   - Higher penalty for critical flag types

4. **Age Factor (5% weight)**
   - Slight bonus for established sources
   - Capped at 10 years for maximum benefit

### 7. Flagging & Ranking Mechanisms

#### Article Flagging Rules

Articles are automatically flagged (`is_flagged = TRUE`) when:

1. **Fact-checker verdict** is 'false' or 'misleading'
2. **3+ user reports** with severity ≥ 3
3. **High ML scores**: sensationalism/AI-generated > 0.8 OR any flag > 0.9

#### Weekly Ranking System

- Generated every Sunday via scheduled event
- Uses `RANK() OVER (ORDER BY credibility_score DESC)`
- Maintains historical snapshots for trend analysis
- Tracks rank changes and score movements

### 8. Sample Queries & Results

#### Top 10 Most Credible Sources
```sql
SELECT s.name, s.domain, ss.credibility_score
FROM sources s
JOIN source_scores ss ON s.source_id = ss.source_id
ORDER BY ss.credibility_score DESC
LIMIT 10;
```

#### Articles with Conflicting Fact-Checks
```sql
WITH article_verdicts AS (
    SELECT article_id, COUNT(DISTINCT verdict) as unique_verdicts
    FROM verification_logs
    GROUP BY article_id
    HAVING COUNT(DISTINCT verdict) > 1
)
SELECT a.title, s.name, av.unique_verdicts
FROM articles a
JOIN sources s ON a.source_id = s.source_id
JOIN article_verdicts av ON a.article_id = av.article_id;
```

#### Weekly Credibility Trends
```sql
SELECT 
    wr.ranking_week,
    s.name,
    wr.score,
    wr.rank_pos,
    LAG(wr.rank_pos) OVER (PARTITION BY s.source_id ORDER BY wr.ranking_week) as prev_rank
FROM weekly_rankings wr
JOIN sources s ON wr.source_id = s.source_id
WHERE wr.ranking_week >= DATE_SUB(CURDATE(), INTERVAL 30 DAY);
```

## API Documentation

### Endpoints

#### Sources
- `GET /api/sources` - List sources with pagination
- `GET /api/sources/:id` - Get source details
- `GET /api/sources/rankings/weekly` - Weekly rankings
- `GET /api/sources/credibility/top` - Top credible sources
- `POST /api/sources/:id/recompute` - Trigger score recomputation

#### Articles  
- `GET /api/articles` - List articles with filtering
- `GET /api/articles/:id` - Get article details
- `GET /api/articles/flagged/list` - Get flagged articles
- `GET /api/articles/conflicts` - Articles with conflicting verdicts
- `GET /api/articles/search` - Full-text search

#### Dashboard
- `GET /api/dashboard/stats` - System statistics
- `GET /api/dashboard/credibility-distribution` - Score distribution
- `GET /api/dashboard/activity` - Daily activity trends

#### Reports
- `POST /api/reports` - Submit user report
- `GET /api/reports/article/:id` - Get article reports
- `GET /api/reports/most-reported` - Most reported articles

#### Verification
- `POST /api/verification` - Add verification result
- `GET /api/verification/article/:id` - Get verifications
- `GET /api/verification/verifiers` - Verifier statistics

## Installation & Setup

### Prerequisites
- Node.js 16+ 
- MySQL 8.0+
- Git

### Installation Steps

1. **Clone and Setup**
   ```bash
   cd C:\Users\ASUS\OneDrive\Desktop\SQLPROG
   npm install
   ```

2. **Configure Database**
   ```bash
   # Edit .env file with your MySQL credentials
   DB_HOST=localhost
   DB_USER=root
   DB_PASSWORD=123456789
   DB_NAME=fake_news_detection
   ```

3. **Setup Database**
   ```bash
   npm run setup-db
   ```

4. **Seed Sample Data**
   ```bash
   npm run seed-data
   ```

5. **Start Application**
   ```bash
   npm start
   ```

6. **Access Dashboard**
   Open http://localhost:3000 in your browser

### System Requirements

- **RAM**: 4GB minimum, 8GB recommended
- **Storage**: 2GB for application + database
- **Network**: Internet connection for external APIs (optional)

## Features Implemented

✅ Complete SQL schema with 7 tables  
✅ Advanced SQL features (CTEs, window functions, triggers)  
✅ Stored procedures for score computation  
✅ Automatic flagging system  
✅ Weekly ranking generation  
✅ RESTful API with Express.js  
✅ Interactive web dashboard  
✅ Real-time data visualization  
✅ Full-text search capabilities  
✅ Comprehensive analytics  
✅ Sample data generation  
✅ Error handling and validation  
✅ Rate limiting and security  
✅ Responsive design with Tailwind CSS  
✅ Database connection pooling  

## Future Enhancements

- Machine learning integration for automated flagging
- Real-time notifications for high-risk content
- Social media platform integration
- Advanced NLP for content analysis
- Mobile application
- API rate limiting per user
- Advanced user authentication
- Content recommendation system
- Export functionality for reports
- Multi-language support

## License

MIT License - See LICENSE file for details.