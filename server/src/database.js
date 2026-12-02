const mysql = require('mysql2');
const crypto = require('crypto');
const { hashPassword, isHashedPassword } = require('./utils/index.js');

const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    charset: 'utf8mb4',
    waitForConnections: true,
    connectionLimit: 10,
});

const promisePool = pool.promise();

exports.query = async (sql, data = []) => {
    const [results] = await promisePool.query(sql, data);
    return results;
};

exports.base = async (sql, data, callback) => {
    const [results] = await promisePool.query(sql, data);
    if (callback) callback(results);
    return results;
};

async function addColumnIfMissing(table, column, definition) {
    const dbName = process.env.DB_NAME || 'online_resume';
    const rows = await exports.query(
        `SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1`,
        [dbName, table, column]
    );
    if (!rows.length) {
        await exports.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
    }
}

let cachedAuthSecret = null;

exports.getAuthSecret = async () => {
    if (cachedAuthSecret) return cachedAuthSecret;
    const rows = await exports.query(
        "SELECT config_value FROM system_config WHERE config_key = 'auth_secret' LIMIT 1"
    );
    if (rows[0]?.config_value) {
        cachedAuthSecret = rows[0].config_value;
        return cachedAuthSecret;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    await exports.query(
        "INSERT IGNORE INTO system_config (config_key, config_value) VALUES ('auth_secret', ?)",
        [generated]
    );
    const check = await exports.query(
        "SELECT config_value FROM system_config WHERE config_key = 'auth_secret' LIMIT 1"
    );
    cachedAuthSecret = check[0]?.config_value || generated;
    return cachedAuthSecret;
};

exports.ensureSchema = async () => {
    await exports.query(`
        CREATE TABLE IF NOT EXISTS system_config (
            config_key VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci PRIMARY KEY,
            config_value VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
    `);

    await exports.query(`
        CREATE TABLE IF NOT EXISTS users (
            id INT AUTO_INCREMENT PRIMARY KEY,
            username VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL UNIQUE,
            display_name VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci DEFAULT '' NOT NULL,
            password VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL,
            role ENUM('super_admin', 'user') DEFAULT 'user' NOT NULL,
            is_active TINYINT(1) DEFAULT 1 NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
    `);

    // Ensure users.password is wide enough for scrypt hashes (160+ chars)
    await exports.query("ALTER TABLE users MODIFY COLUMN password VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL");

    await addColumnIfMissing('main', 'username', "VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL DEFAULT 'default'");
    await addColumnIfMissing('visitors', 'username', "VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL DEFAULT 'default'");
    await addColumnIfMissing('root', 'username', "VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL DEFAULT 'default'");

    // Seed default super_admin if missing
    const existingDefault = await exports.query("SELECT id FROM users WHERE username = 'default' LIMIT 1");
    if (!existingDefault.length) {
        const rootRows = await exports.query("SELECT ADMIN_PASSWD FROM root WHERE username = 'default' LIMIT 1");
        const adminPwd = rootRows[0]?.ADMIN_PASSWD || 'admin';
        await exports.query(
            "INSERT INTO users (username, display_name, password, role, is_active) VALUES ('default', '默认管理员', ?, 'super_admin', 1)",
            [hashPassword(adminPwd)]
        );
    }

    // Auto-upgrade any plaintext passwords in users table to scrypt hashes
    const allUsers = await exports.query('SELECT id, password FROM users');
    for (const u of allUsers) {
        if (u.password && !isHashedPassword(u.password)) {
            await exports.query('UPDATE users SET password = ? WHERE id = ?', [
                hashPassword(u.password),
                u.id,
            ]);
        }
    }

    // Initialize DB-backed auth secret
    await exports.getAuthSecret();
};
