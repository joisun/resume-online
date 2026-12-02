const database = require('./database.js');
const {
    hashPassword,
    verifyPassword,
    signToken,
    verifyToken,
} = require('./utils/index.js');
const IP2Region = require('ip2region').default;
const crypto = require('crypto');

const RESERVED_USERNAMES = new Set([
    'admin',
    'super',
    'visitors',
    'users',
    'api',
    'default',
]);

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

async function resolveAuthUser(req) {
    const token = req.headers['x-auth-token'];
    if (!token || typeof token !== 'string') return null;
    try {
        const secret = await database.getAuthSecret();
        const parsed = verifyToken(token, secret);
        if (!parsed?.username) return null;
        const rows = await database.query(
            'SELECT id, username, display_name, role, is_active FROM users WHERE username = ? LIMIT 1',
            [parsed.username]
        );
        const user = rows[0];
        if (!user || user.is_active !== 1) return null;
        return user;
    } catch {
        return null;
    }
}

async function requireAuth(req, res) {
    const user = await resolveAuthUser(req);
    if (!user) {
        res.status(401).json({ error: 'UNAUTHORIZED' });
        return null;
    }
    return user;
}

async function requireSuperAdmin(req, res) {
    const user = await requireAuth(req, res);
    if (!user) return null;
    if (user.role !== 'super_admin') {
        res.status(403).json({ error: 'FORBIDDEN' });
        return null;
    }
    return user;
}

function getTargetUsername(req, authUser) {
    const requested = typeof req.query.username === 'string' ? req.query.username.trim() : '';
    if (authUser.role === 'super_admin' && requested) {
        return requested;
    }
    return authUser.username;
}

exports.login = async (req, res) => {
    try {
        const rawUsername = typeof req.body.username === 'string' ? req.body.username.trim() : '';
        const username = rawUsername || 'default';
        const password = typeof req.body.password === 'string' ? req.body.password.trim() : '';

        if (!password) {
            res.status(400).json({ error: 'PASSWORD_REQUIRED' });
            return;
        }

        const rows = await database.query(
            'SELECT id, username, display_name, password, role, is_active FROM users WHERE username = ? LIMIT 1',
            [username]
        );
        const user = rows[0];
        if (!user) {
            res.status(401).json({ error: 'INVALID_CREDENTIALS' });
            return;
        }
        if (user.is_active !== 1) {
            res.status(403).json({ error: 'USER_DISABLED' });
            return;
        }
        if (!verifyPassword(password, user.password)) {
            res.status(401).json({ error: 'INVALID_CREDENTIALS' });
            return;
        }

        const secret = await database.getAuthSecret();
        const token = signToken(
            {
                username: user.username,
                role: user.role,
                exp: Date.now() + TOKEN_TTL_MS,
            },
            secret
        );

        res.json({
            username: user.username,
            display_name: user.display_name,
            role: user.role,
            token,
        });
    } catch (err) {
        console.error('Login error:', err);
        res.status(500).json({ error: 'INTERNAL_ERROR' });
    }
};

exports.changePassword = async (req, res) => {
    const authUser = await requireAuth(req, res);
    if (!authUser) return;
    const targetUsername = getTargetUsername(req, authUser);

    const currentPassword = typeof req.body.currentPassword === 'string' ? req.body.currentPassword.trim() : '';
    const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword.trim() : '';

    if (!newPassword || newPassword.length < 4) {
        res.status(400).json({ error: 'PASSWORD_TOO_SHORT' });
        return;
    }

    // Non-super-admin or self-update requires verifying current password
    if (authUser.role !== 'super_admin' || targetUsername === authUser.username) {
        const rows = await database.query('SELECT password FROM users WHERE username = ? LIMIT 1', [targetUsername]);
        if (!rows.length || !verifyPassword(currentPassword, rows[0].password)) {
            res.status(401).json({ error: 'INVALID_CURRENT_PASSWORD' });
            return;
        }
    }

    await database.query('UPDATE users SET password = ? WHERE username = ?', [
        hashPassword(newPassword),
        targetUsername,
    ]);
    res.json({ ok: true });
};

exports.verifyAccess = async (req, res) => {
    const username = typeof req.body.username === 'string' && req.body.username.trim()
        ? req.body.username.trim()
        : 'default';
    const password = typeof req.body.password === 'string' ? req.body.password.trim() : '';

    const rows = await database.query(
        'SELECT PASSWD FROM root WHERE username = ? LIMIT 1',
        [username]
    );
    const expected = (rows[0]?.PASSWD || '').trim();
    if (expected === '' || password === expected) {
        res.json({ valid: true });
        return;
    }
    res.status(401).json({ valid: false });
};

exports.listUsers = async (req, res) => {
    const admin = await requireSuperAdmin(req, res);
    if (!admin) return;

    const rows = await database.query(`
        SELECT
            u.id,
            u.username,
            u.display_name,
            u.role,
            u.is_active,
            u.created_at,
            u.updated_at,
            (SELECT COUNT(*) FROM visitors v WHERE v.username = u.username) AS visitor_count,
            (SELECT MAX(m.update_time) FROM main m WHERE m.username = u.username) AS last_resume_update
        FROM users u
        ORDER BY (u.role = 'super_admin') DESC, u.created_at ASC
    `);
    res.json(rows);
};

exports.createUser = async (req, res) => {
    const admin = await requireSuperAdmin(req, res);
    if (!admin) return;

    const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
    const displayName = typeof req.body.display_name === 'string' ? req.body.display_name.trim() : '';
    const password = typeof req.body.password === 'string' ? req.body.password.trim() : '';
    const initialContent = typeof req.body.initial_content === 'string' ? req.body.initial_content : '';

    if (!/^[a-zA-Z0-9_-]{2,32}$/.test(username) || RESERVED_USERNAMES.has(username.toLowerCase())) {
        res.status(400).json({ error: 'INVALID_USERNAME' });
        return;
    }
    if (!password) {
        res.status(400).json({ error: 'PASSWORD_REQUIRED' });
        return;
    }

    const existing = await database.query('SELECT id FROM users WHERE username = ? LIMIT 1', [username]);
    if (existing.length) {
        res.status(409).json({ error: 'USERNAME_EXISTS' });
        return;
    }

    await database.query(
        "INSERT INTO users (username, display_name, password, role, is_active) VALUES (?, ?, ?, 'user', 1)",
        [username, displayName || username, hashPassword(password)]
    );

    await database.query(
        `INSERT INTO root (username, ADMIN_PASSWD, PASSWD, PASSINPUTPAGE_BG, PASSWD_INPUT_LABEL, SUCCESS_TITLE, SUCCESS_CONTENT, ERROR_TITLE, ERROR_CONTENT, FONT_FAMILY, FONT_WEIGHT, THEME, DISABLE_TRANSITION, HIDE_ACCESS_PASSWD)
         VALUES (?, '', '', 'circuit-board', '请输入密码', '成功', '密码正确！', '错误！', '请验证密码输入！', 'font-sans', 'font-normal', 'default', 0, 0)`,
        [username]
    );

    if (initialContent) {
        const now = new Date();
        await database.query(
            'INSERT INTO main (username, content, created_time, update_time) VALUES (?, ?, ?, ?)',
            [username, initialContent, now, now]
        );
    }

    res.status(201).json({ username, display_name: displayName || username });
};

exports.updateUser = async (req, res) => {
    const admin = await requireSuperAdmin(req, res);
    if (!admin) return;

    const target = req.params.username;
    const rows = await database.query('SELECT id, username, role FROM users WHERE username = ? LIMIT 1', [target]);
    if (!rows.length) {
        res.status(404).json({ error: 'USER_NOT_FOUND' });
        return;
    }

    const updates = [];
    const params = [];

    if (typeof req.body.display_name === 'string') {
        updates.push('display_name = ?');
        params.push(req.body.display_name.trim());
    }
    if (typeof req.body.is_active === 'boolean' && target !== 'default') {
        updates.push('is_active = ?');
        params.push(req.body.is_active ? 1 : 0);
    }
    if (typeof req.body.password === 'string' && req.body.password.trim() !== '') {
        updates.push('password = ?');
        params.push(hashPassword(req.body.password.trim()));
    }

    if (updates.length) {
        params.push(target);
        await database.query(`UPDATE users SET ${updates.join(', ')} WHERE username = ?`, params);
    }

    res.json({ ok: true });
};

exports.deleteUser = async (req, res) => {
    const admin = await requireSuperAdmin(req, res);
    if (!admin) return;

    const target = req.params.username;
    if (target === 'default') {
        res.status(400).json({ error: 'CANNOT_DELETE_DEFAULT' });
        return;
    }

    await database.query('DELETE FROM main WHERE username = ?', [target]);
    await database.query('DELETE FROM visitors WHERE username = ?', [target]);
    await database.query('DELETE FROM root WHERE username = ?', [target]);
    await database.query('DELETE FROM users WHERE username = ?', [target]);
    res.json({ ok: true });
};

exports.save = async (req, res) => {
    const authUser = await requireAuth(req, res);
    if (!authUser) return;
    const targetUsername = getTargetUsername(req, authUser);

    const sql = 'INSERT INTO main(username, content, created_time, update_time) VALUES(?,?,?,?)';
    const timestamp = new Date();
    const result = await database.query(sql, [targetUsername, req.body.context, timestamp, timestamp]);
    res.send(result);
};

exports.getVisitors = async (req, res) => {
    const authUser = await requireAuth(req, res);
    if (!authUser) return;
    const targetUsername = getTargetUsername(req, authUser);

    const rows = await database.query(
        'SELECT * FROM visitors WHERE username = ? ORDER BY created_time DESC LIMIT 500',
        [targetUsername]
    );
    res.send(rows);
};

exports.updateSettings = async function (req, res) {
    const authUser = await requireAuth(req, res);
    if (!authUser) return;
    const targetUsername = getTargetUsername(req, authUser);

    const timestamp = new Date();
    const {
        PASSWD = '',
        PASSINPUTPAGE_BG,
        PASSWD_INPUT_LABEL,
        SUCCESS_TITLE,
        SUCCESS_CONTENT,
        ERROR_TITLE,
        ERROR_CONTENT,
        FONT_FAMILY,
        FONT_WEIGHT,
        THEME,
        DISABLE_TRANSITION,
        HIDE_ACCESS_PASSWD,
    } = req.body;

    try {
        const existing = await database.query('SELECT username FROM root WHERE username = ? LIMIT 1', [targetUsername]);
        if (!existing.length) {
            await database.query(
                `INSERT INTO root (username, updated_at, ADMIN_PASSWD, PASSWD, PASSINPUTPAGE_BG, PASSWD_INPUT_LABEL, SUCCESS_TITLE, SUCCESS_CONTENT, ERROR_TITLE, ERROR_CONTENT, FONT_FAMILY, FONT_WEIGHT, THEME, DISABLE_TRANSITION, HIDE_ACCESS_PASSWD)
                 VALUES (?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    targetUsername,
                    timestamp,
                    PASSWD,
                    PASSINPUTPAGE_BG,
                    PASSWD_INPUT_LABEL,
                    SUCCESS_TITLE,
                    SUCCESS_CONTENT,
                    ERROR_TITLE,
                    ERROR_CONTENT,
                    FONT_FAMILY,
                    FONT_WEIGHT,
                    THEME,
                    DISABLE_TRANSITION,
                    HIDE_ACCESS_PASSWD,
                ]
            );
        } else {
            await database.query(
                `UPDATE root SET
                    updated_at=?,
                    PASSWD=?,
                    PASSINPUTPAGE_BG=?,
                    PASSWD_INPUT_LABEL=?,
                    SUCCESS_TITLE=?,
                    SUCCESS_CONTENT=?,
                    ERROR_TITLE=?,
                    ERROR_CONTENT=?,
                    FONT_FAMILY=?,
                    FONT_WEIGHT=?,
                    THEME=?,
                    DISABLE_TRANSITION=?,
                    HIDE_ACCESS_PASSWD=?
                 WHERE username=?`,
                [
                    timestamp,
                    PASSWD,
                    PASSINPUTPAGE_BG,
                    PASSWD_INPUT_LABEL,
                    SUCCESS_TITLE,
                    SUCCESS_CONTENT,
                    ERROR_TITLE,
                    ERROR_CONTENT,
                    FONT_FAMILY,
                    FONT_WEIGHT,
                    THEME,
                    DISABLE_TRANSITION,
                    HIDE_ACCESS_PASSWD,
                    targetUsername,
                ]
            );
        }

        res.status(200).end();
    } catch (error) {
        console.error('Update Settings Error:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
};

exports.getSettings = async function (req, res) {
    const username = typeof req.query.username === 'string' && req.query.username.trim()
        ? req.query.username.trim()
        : 'default';

    const userRows = await database.query(
        'SELECT is_active FROM users WHERE username = ? LIMIT 1',
        [username]
    );
    if (!userRows.length || userRows[0].is_active !== 1) {
        res.status(404).json({ error: 'USER_NOT_FOUND' });
        return;
    }

    const rows = await database.query(
        'SELECT PASSWD, PASSINPUTPAGE_BG, PASSWD_INPUT_LABEL, SUCCESS_TITLE, SUCCESS_CONTENT, ERROR_TITLE, ERROR_CONTENT, FONT_FAMILY, FONT_WEIGHT, THEME, DISABLE_TRANSITION, HIDE_ACCESS_PASSWD FROM root WHERE username = ? LIMIT 1',
        [username]
    );
    if (!rows.length) {
        res.send({ hasPassword: false, PASSWD: '' });
        return;
    }
    const row = rows[0];
    const hasPassword = Boolean((row.PASSWD || '').trim());
    res.send({
        ...row,
        hasPassword,
        PASSWD: row.HIDE_ACCESS_PASSWD === 1 ? '' : row.PASSWD || '',
    });
};

exports.getRootSettings = async function (req, res) {
    const authUser = await requireAuth(req, res);
    if (!authUser) return;
    const targetUsername = getTargetUsername(req, authUser);

    const rows = await database.query(
        'SELECT created_at, updated_at, PASSWD, PASSINPUTPAGE_BG, PASSWD_INPUT_LABEL, SUCCESS_TITLE, SUCCESS_CONTENT, ERROR_TITLE, ERROR_CONTENT, FONT_FAMILY, FONT_WEIGHT, THEME, DISABLE_TRANSITION, HIDE_ACCESS_PASSWD FROM root WHERE username = ? LIMIT 1',
        [targetUsername]
    );
    if (!rows.length) {
        res.send({});
        return;
    }
    res.send({
        ...rows[0],
        PASSWD: rows[0].PASSWD || '',
    });
};

exports.userLeaved = async (req, res) => {
    const id = req.query.id;
    if (!id || id === 'null' || id === 'undefined') {
        res.status(200).end();
        return;
    }
    await database.query('UPDATE visitors SET leave_time = ? WHERE id = ?', [new Date(), id]);
    res.status(200).end();
};

exports.get = async (req, res) => {
    const username = typeof req.query.username === 'string' && req.query.username.trim()
        ? req.query.username.trim()
        : 'default';

    const userRows = await database.query(
        'SELECT is_active FROM users WHERE username = ? LIMIT 1',
        [username]
    );
    if (!userRows.length || userRows[0].is_active !== 1) {
        res.status(404).json({ error: 'USER_NOT_FOUND' });
        return;
    }

    const shouldTrack = req.query.track !== '0';
    const existingId = typeof req.query.visitorId === 'string' ? req.query.visitorId.trim() : '';
    let uuid = existingId || crypto.randomUUID();

    if (shouldTrack) {
        try {
            if (existingId) {
                const updated = await database.query(
                    'UPDATE visitors SET leave_time = ? WHERE id = ? AND username = ?',
                    [new Date(), existingId, username]
                );
                if (!updated.affectedRows) {
                    uuid = crypto.randomUUID();
                    const info = getClientInfo(req);
                    if (info) {
                        const { country, province, city, isp, ip } = info;
                        await database.query(
                            'INSERT INTO visitors (username, created_time, country, province, city, isp, ip, id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                            [username, new Date(), country, province, city, isp, ip, uuid]
                        );
                    }
                }
            } else {
                const info = getClientInfo(req);
                if (info) {
                    const { country, province, city, isp, ip } = info;
                    await database.query(
                        'INSERT INTO visitors (username, created_time, country, province, city, isp, ip, id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                        [username, new Date(), country, province, city, isp, ip, uuid]
                    );
                }
            }
        } catch (err) {
            console.error('Visitor track error:', err);
        }
    }

    const rows = await database.query(
        'SELECT content FROM main WHERE username = ? ORDER BY update_time DESC LIMIT 1',
        [username]
    );
    if (!rows.length) {
        res.send({ ...(shouldTrack ? { uuid } : {}) });
        return;
    }
    res.send({ ...rows[0], ...(shouldTrack ? { uuid } : {}) });
};

function getClientIp(req) {
    const forwarded = req.headers['x-forwarded-for'];
    const raw =
        (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0]) ||
        req.headers['x-real-ip'] ||
        req.ip ||
        req.connection?.remoteAddress ||
        req.socket?.remoteAddress ||
        '';
    return String(raw).trim().replace(/^::ffff:/i, '');
}

function getClientInfo(req) {
    try {
        const ip = getClientIp(req);
        const query = new IP2Region();
        const info = query.search(ip);
        if (typeof info === 'object') {
            return { ...info, ip };
        }
        return null;
    } catch (err) {
        console.log('Error in getClientInfo Function:\n', err);
        return null;
    }
}
