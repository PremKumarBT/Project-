const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

async function seedDatabase() {
    console.log('🌱 Seeding Fake News Detection Database...\n');

    const config = {
        host: process.env.DB_HOST || 'localhost',
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME || 'fake_news_detection',
        port: process.env.DB_PORT || 3306,
        multipleStatements: true
    };

    let connection;

    try {
        console.log('📡 Connecting to database...');
        connection = await mysql.createConnection(config);
        console.log('✅ Connected to database');

        // Read and execute sample data SQL
        const sampleDataPath = path.join(__dirname, '..', 'sql', 'sample_data.sql');
        
        if (!fs.existsSync(sampleDataPath)) {
            throw new Error('sample_data.sql file not found');
        }

        console.log('📄 Loading sample data...');
        const sql = fs.readFileSync(sampleDataPath, 'utf8');
        
        // Execute the sample data SQL
        console.log('⏳ This may take a few moments...');
        await connection.execute(sql);
        console.log('✅ Sample data loaded successfully');

        // Verify data insertion
        console.log('\n🔍 Verifying data insertion...');
        
        const verificationQueries = [
            { name: 'Sources', query: 'SELECT COUNT(*) as count FROM sources' },
            { name: 'Articles', query: 'SELECT COUNT(*) as count FROM articles' },
            { name: 'Verifications', query: 'SELECT COUNT(*) as count FROM verification_logs' },
            { name: 'User Reports', query: 'SELECT COUNT(*) as count FROM user_reports' },
            { name: 'ML Flags', query: 'SELECT COUNT(*) as count FROM article_flags' },
            { name: 'Source Scores', query: 'SELECT COUNT(*) as count FROM source_scores' },
            { name: 'Weekly Rankings', query: 'SELECT COUNT(*) as count FROM weekly_rankings' }
        ];

        console.log('📊 Data Summary:');
        for (const { name, query } of verificationQueries) {
            try {
                const [result] = await connection.execute(query);
                const count = result[0].count;
                console.log(`   ✓ ${name}: ${count.toLocaleString()} records`);
            } catch (error) {
                console.log(`   ❌ ${name}: Error - ${error.message}`);
            }
        }

        // Show some sample statistics
        console.log('\n📈 Sample Statistics:');
        
        try {
            const [credStats] = await connection.execute(`
                SELECT 
                    ROUND(AVG(credibility_score), 3) as avg_score,
                    COUNT(CASE WHEN credibility_score >= 0.7 THEN 1 END) as high_cred,
                    COUNT(CASE WHEN credibility_score < 0.4 THEN 1 END) as low_cred
                FROM source_scores
            `);
            
            const stats = credStats[0];
            console.log(`   📊 Average Credibility Score: ${stats.avg_score}`);
            console.log(`   🟢 High Credibility Sources (≥0.7): ${stats.high_cred}`);
            console.log(`   🔴 Low Credibility Sources (<0.4): ${stats.low_cred}`);
        } catch (error) {
            console.log(`   ❌ Stats Error: ${error.message}`);
        }

        try {
            const [flagStats] = await connection.execute(`
                SELECT COUNT(*) as flagged_count FROM articles WHERE is_flagged = TRUE
            `);
            console.log(`   🚩 Flagged Articles: ${flagStats[0].flagged_count}`);
        } catch (error) {
            console.log(`   ❌ Flag Stats Error: ${error.message}`);
        }

        console.log('\n✨ Database seeding completed successfully!');
        console.log('🚀 Ready to start the application:');
        console.log('   Run: npm start');

    } catch (error) {
        console.error('❌ Database seeding failed:', error.message);
        
        if (error.code === 'ER_NO_SUCH_TABLE') {
            console.error('💡 Make sure to run database setup first: npm run setup-db');
        } else if (error.code === 'ECONNREFUSED') {
            console.error('💡 Make sure MySQL server is running');
        } else if (error.code === 'ER_BAD_DB_ERROR') {
            console.error('💡 Database does not exist. Run setup first: npm run setup-db');
        }
        
        process.exit(1);
    } finally {
        if (connection) {
            await connection.end();
            console.log('📡 Database connection closed');
        }
    }
}

// Run seeding if called directly
if (require.main === module) {
    seedDatabase();
}

module.exports = seedDatabase;