# 🚀 Fake News Detection System - Setup Instructions

## Quick Start Guide

### Prerequisites
- **Node.js 16+** - [Download here](https://nodejs.org/)
- **MySQL 8.0+** - [Download here](https://dev.mysql.com/downloads/mysql/)
- **Git** (optional) - [Download here](https://git-scm.com/)

### 1. Database Setup

**Option A: Using MySQL Workbench (Recommended)**
```sql
-- Create database
CREATE DATABASE fake_news_detection;

-- Create user (optional)
CREATE USER 'fnds_user'@'localhost' IDENTIFIED BY 'your_secure_password';
GRANT ALL PRIVILEGES ON fake_news_detection.* TO 'fnds_user'@'localhost';
FLUSH PRIVILEGES;
```

**Option B: Using Command Line**
```bash
mysql -u root -p
```
```sql
CREATE DATABASE fake_news_detection;
exit;
```

### 2. Project Configuration

1. **Navigate to project directory**
   ```bash
   cd C:\Users\ASUS\OneDrive\Desktop\SQLPROG
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment**
   - Edit the `.env` file
   - Update database credentials:
   ```env
   DB_HOST=localhost
   DB_USER=root
   DB_PASSWORD=your_mysql_password
   DB_NAME=fake_news_detection
   DB_PORT=3306
   ```

### 3. Initialize Database

**Setup database schema:**
```bash
npm run setup-db
```

**Load sample data:**
```bash
npm run seed-data
```

### 4. Start the Application

**Development mode:**
```bash
npm run dev
```

**Production mode:**
```bash
npm start
```

### 5. Access the Dashboard

Open your browser and go to: **http://localhost:3000**

---

## 🔧 Troubleshooting

### Common Issues

**❌ Database Connection Failed**
- Verify MySQL server is running
- Check credentials in `.env` file
- Ensure database `fake_news_detection` exists

**❌ Port 3000 Already in Use**
```bash
# Change port in .env file
PORT=3001
```

**❌ Permission Denied**
- Run as Administrator (Windows)
- Check MySQL user permissions

**❌ Module Not Found**
```bash
# Reinstall dependencies
rm -rf node_modules package-lock.json
npm install
```

### Verification Steps

1. **Check database setup:**
   ```sql
   USE fake_news_detection;
   SHOW TABLES;
   SELECT COUNT(*) FROM sources;
   ```

2. **Test API endpoints:**
   ```bash
   curl http://localhost:3000/api/health
   curl http://localhost:3000/api/sources?limit=5
   ```

3. **Check logs:**
   - Server logs appear in console
   - Check browser console for frontend errors

---

## 📊 Sample Data Overview

After running `npm run seed-data`, you'll have:

- **20 news sources** (reliable to unreliable)
- **500+ articles** with varied content
- **120+ verification logs** from fact-checkers
- **250+ user reports** with different severity levels
- **220+ ML flags** with various scores
- **Weekly rankings** for the past 4 weeks

---

## 🎯 Key Features to Test

### Dashboard
- ✅ System statistics overview
- ✅ Credibility score distribution chart
- ✅ Daily activity trends
- ✅ Top/least credible sources

### Sources Tab
- ✅ Source listing with pagination
- ✅ Country filtering
- ✅ Sorting by credibility/articles
- ✅ Source analytics

### Articles Tab
- ✅ Article listing with search
- ✅ Flagged article filtering
- ✅ Article details with reports/flags
- ✅ Full-text search

### Analytics Tab
- ✅ ML flag effectiveness analysis
- ✅ Country-wise credibility analysis
- ✅ Verification trends

---

## 🔄 API Testing

### Using curl (Command Line)

**Get system stats:**
```bash
curl "http://localhost:3000/api/dashboard/stats"
```

**Get top credible sources:**
```bash
curl "http://localhost:3000/api/sources/credibility/top?limit=5"
```

**Search articles:**
```bash
curl "http://localhost:3000/api/articles/search?q=technology"
```

**Submit a user report:**
```bash
curl -X POST "http://localhost:3000/api/reports" \
  -H "Content-Type: application/json" \
  -d '{
    "article_id": 1,
    "user_id": "test_user",
    "reason": "fake_news",
    "severity": 4
  }'
```

### Using Browser (GET requests)
- http://localhost:3000/api/health
- http://localhost:3000/api/sources?limit=10
- http://localhost:3000/api/articles/flagged/list
- http://localhost:3000/api/dashboard/credibility-distribution

---

## 🛠 Advanced Configuration

### Database Tuning
```sql
-- For better performance with large datasets
SET innodb_buffer_pool_size = 1G;
SET max_connections = 200;
```

### Security Hardening
```env
# Update .env for production
NODE_ENV=production
JWT_SECRET=your_super_secure_random_string_here
RATE_LIMIT_MAX_REQUESTS=50
```

### Custom Domain Setup
```env
# Update for custom domain
DB_HOST=your-database-server.com
PORT=80
```

---

## 📈 Performance Monitoring

### Key Metrics to Watch
- **Response times** < 500ms for most queries
- **Database connections** should not exceed pool limit
- **Memory usage** should remain stable
- **Error rates** should be minimal

### Monitoring Endpoints
- **Health Check:** `GET /api/health`
- **System Stats:** `GET /api/dashboard/stats`

---

## 🚨 Production Deployment

### Environment Setup
1. Use production MySQL server
2. Update `.env` with production values
3. Enable SSL/TLS
4. Set up reverse proxy (nginx)
5. Configure proper logging
6. Set up monitoring

### Security Checklist
- ✅ Change default passwords
- ✅ Enable HTTPS
- ✅ Configure firewall
- ✅ Regular backups
- ✅ Update dependencies
- ✅ Monitor logs

---

## 📞 Support

For issues or questions:
1. Check this troubleshooting guide
2. Review project documentation in `/docs`
3. Check console logs for errors
4. Verify database connectivity

**Happy analyzing! 🔍📊**