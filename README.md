# Fake News Detection & Source Credibility Database System

A comprehensive system for detecting fake news and assessing source credibility using advanced SQL analytics, machine learning flags, user reports, and fact-checking integration.

## Features

- **Source Credibility Scoring**: Multi-factor credibility assessment
- **Automated Flagging**: ML-based detection of suspicious content
- **User Reporting**: Crowd-sourced verification system
- **Fact-Check Integration**: Professional fact-checker results
- **Weekly Rankings**: Automated credibility rankings
- **Real-time Dashboard**: Interactive web interface
- **Advanced Analytics**: SQL-based analytics with CTEs, window functions, and triggers

## Technology Stack

- **Frontend**: HTML5, Tailwind CSS, JavaScript
- **Backend**: Node.js, Express.js
- **Database**: MySQL with advanced SQL features
- **Authentication**: JWT-based auth system

## Database Schema

The system includes 7 main tables:
1. `sources` - News publishers and their metadata
2. `articles` - News articles with content and metadata
3. `verification_logs` - Fact-checker results
4. `user_reports` - User-submitted reports
5. `article_flags` - Automated ML flags
6. `source_scores` - Computed credibility scores
7. `weekly_rankings` - Historical ranking snapshots

## Installation

1. Clone the repository
2. Copy `.env.example` to `.env` and configure your database settings
3. Install dependencies:
   ```bash
   npm install
   ```
4. Set up the database:
   ```bash
   npm run setup-db
   ```
5. Seed sample data:
   ```bash
   npm run seed-data
   ```
6. Start the server:
   ```bash
   npm start
   ```

## Credibility Scoring Algorithm

The credibility score is computed using a weighted formula:

```
credibility_score = 
  0.6 * avg_verdict_score +
  0.2 * (1 - normalized_user_report_rate) +
  0.15 * (1 - recent_flag_rate) +
  0.05 * age_factor
```

## API Endpoints

- `GET /api/sources` - List all sources with scores
- `GET /api/sources/rankings` - Weekly rankings
- `GET /api/articles` - List articles with flags
- `GET /api/articles/flagged` - Flagged articles only
- `GET /api/dashboard/stats` - Dashboard statistics
- `POST /api/reports` - Submit user report
- `POST /api/verify` - Add verification result

## Project Structure

```
├── sql/                    # SQL files
│   ├── schema.sql         # Database schema
│   ├── procedures.sql     # Stored procedures
│   ├── triggers.sql       # Triggers
│   ├── views.sql          # Views
│   └── sample_data.sql    # Sample data
├── public/                # Frontend files
├── routes/                # API routes
├── middleware/            # Custom middleware
├── scripts/               # Setup scripts
└── docs/                  # Documentation
```

## License

MIT License