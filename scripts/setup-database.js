const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

async function setupDatabase() {
    console.log('🔄 Setting up Fake News Detection Database...\n');

    const config = {
        host: process.env.DB_HOST || 'localhost',
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        port: process.env.DB_PORT || 3306,
        multipleStatements: true
    };

    let connection;

    try {
        // Connect to MySQL server
        console.log('📡 Connecting to MySQL server...');
        connection = await mysql.createConnection(config);
        console.log('✅ Connected to MySQL server');

        // Read and execute SQL files in order
        const sqlFiles = [
            'schema.sql',
            'procedures.sql',
            'triggers.sql',
            'views.sql'
        ];

        for (const file of sqlFiles) {
            const filePath = path.join(__dirname, '..', 'sql', file);
            
            if (!fs.existsSync(filePath)) {
                console.log(`⚠️  Warning: ${file} not found, skipping...`);
                continue;
            }

            console.log(`📄 Executing ${file}...`);
            const sql = fs.readFileSync(filePath, 'utf8');
            
            try {
                await connection.execute(sql);
                console.log(`✅ ${file} executed successfully`);
            } catch (error) {
                console.error(`❌ Error executing ${file}:`, error.message);
                throw error;
            }
        }

        // Verify database setup
        console.log('\n🔍 Verifying database setup...');
        const [tables] = await connection.execute('SHOW TABLES FROM fake_news_detection');
        
        console.log('📋 Created tables:');
        tables.forEach(table => {
            const tableName = Object.values(table)[0];
            console.log(`   ✓ ${tableName}`);
        });

        console.log('\n✨ Database setup completed successfully!');
        console.log('📝 Next steps:');
        console.log('   1. Run: npm run seed-data (to add sample data)');
        console.log('   2. Run: npm start (to start the server)');

    } catch (error) {
        console.error('❌ Database setup failed:', error.message);
        
        if (error.code === 'ECONNREFUSED') {
            console.error('💡 Make sure MySQL server is running');
            console.error('💡 Check your database configuration in .env file');
        } else if (error.code === 'ER_ACCESS_DENIED_ERROR') {
            console.error('💡 Check your database credentials in .env file');
        }
        
        process.exit(1);
    } finally {
        if (connection) {
            await connection.end();
            console.log('📡 Database connection closed');
        }
    }
}

// Run setup if called directly
if (require.main === module) {
    setupDatabase();
}

module.exports = setupDatabase;