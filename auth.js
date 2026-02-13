const bcrypt = require('bcrypt');
const db = require('./database');

// Middleware to check if user is logged in
function isAuthenticated(req, res, next) {
    if (req.session.userId) {
        return next();
    }
    res.status(401).json({ error: "Unauthorized" });
}

async function registerUser(email, password) {
    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        // For Postgres returning ID, we need RETURNING id
        // The wrapper handles simple cases, but for INSERT returning ID in PG we might need adjustment
        // Let's rely on the query wrapper's attempt to standardize or simple separate logic if needed.
        // Actually, standard SQL INSERT doesn't return ID. SQLite uses this.lastID. PG uses RETURNING.

        const sql = process.env.POSTGRES_URL
            ? "INSERT INTO users (email, password) VALUES (?, ?) RETURNING id"
            : "INSERT INTO users (email, password) VALUES (?, ?)";

        const result = await db.query(sql, [email, hashedPassword]);

        // In PG result.rows[0].id, in SQLite result.lastID
        const userId = result.rows && result.rows.length ? result.rows[0].id : result.lastID;
        return userId;
    } catch (err) {
        if (err.message.includes('UNIQUE constraint') || err.message.includes('unique constraint')) {
            throw new Error('Email already exists');
        }
        throw err;
    }
}

async function loginUser(email, password) {
    const result = await db.query("SELECT * FROM users WHERE email = ?", [email]);
    const user = result.rows[0];

    if (!user) throw new Error('User not found');

    const match = await bcrypt.compare(password, user.password);
    if (match) {
        return user;
    } else {
        throw new Error('Invalid password');
    }
}

module.exports = { isAuthenticated, registerUser, loginUser };
