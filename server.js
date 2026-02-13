const express = require('express');
const bodyParser = require('body-parser');
const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);
const path = require('path');
const db = require('./database');
const { scrapeProduct, updateAllProducts } = require('./scraper');
const { isAuthenticated, registerUser, loginUser } = require('./auth');
const { createCheckoutSession } = require('./stripe');

const app = express();
const PORT = 3000;

app.use(bodyParser.json());
app.use(express.static('public'));

// Stripe Checkout API
app.post('/api/checkout', isAuthenticated, async (req, res) => {
    try {
        const domain = `${req.protocol}://${req.get('host')}`;
        const session = await createCheckoutSession(domain);
        res.json({ url: session.url });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Session Setup
app.use(session({
    store: new SQLiteStore({ db: 'sessions.db', dir: __dirname }),
    secret: 'your_secret_key_change_this_in_prod',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 7 * 24 * 60 * 60 * 1000 } // 1 week
}));

// Auth Routes
app.post('/api/register', async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) return res.status(400).json({ error: "Email and password required" });

        const userId = await registerUser(email, password);
        req.session.userId = userId;
        res.json({ message: "Registered successfully" });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await loginUser(email, password);
        req.session.userId = user.id;
        res.json({ message: "Logged in successfully" });
    } catch (err) {
        res.status(401).json({ error: err.message });
    }
});

app.post('/api/logout', (req, res) => {
    req.session.destroy();
    res.json({ message: "Logged out" });
});

// Middleware to protect dashboard
app.get('/', (req, res, next) => {
    if (!req.session.userId) {
        return res.redirect('/login.html');
    }
    next();
});

// Protect API routes
app.use('/api/products', isAuthenticated);
app.use('/api/refresh', isAuthenticated);

// API: Get all products
app.get('/api/products', async (req, res) => {
    try {
        const result = await db.query("SELECT * FROM products WHERE user_id = ?", [req.session.userId]);
        res.json({
            message: "success",
            data: result.rows
        });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// API: Add a new product
app.post('/api/products', async (req, res) => {
    const { url, selector } = req.body;

    if (!url || !selector) {
        return res.status(400).json({ error: "URL and Selector are required" });
    }

    // Initial scrape to get name and first price
    const data = await scrapeProduct(url, selector);

    if (!data) {
        return res.status(500).json({ error: "Failed to scrape initial data. Check selector." });
    }

    // Handle PG RETURNING vs SQLite lastID
    const sql = process.env.POSTGRES_URL
        ? "INSERT INTO products (url, selector, name, current_price, user_id) VALUES ($1, $2, $3, $4, $5) RETURNING id"
        : "INSERT INTO products (url, selector, name, current_price, user_id) VALUES (?, ?, ?, ?, ?)";

    const params = [url, selector, data.title, data.price, req.session.userId];

    try {
        const result = await db.query(sql, params);
        const newId = result.rows && result.rows.length ? result.rows[0].id : result.lastID;

        // Also add to history
        await db.query("INSERT INTO price_history (product_id, price) VALUES (?, ?)", [newId, data.price]);

        res.json({
            message: "success",
            data: { id: newId, ...data }
        });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// API: Force refresh
app.post('/api/refresh', async (req, res) => {
    console.log("Forcing update...");
    // We shouldn't await this if we want immediate response, but for testing let's await
    // Actually updateAllProducts is async but doesn't return a promise that resolves when done in the current implementation
    // let's just trigger it
    updateAllProducts(); // This should ideally be updated to filter by user_id or run for all products
    res.json({ message: "Refresh triggered" });
});

// API: Delete product
app.delete('/api/products/:id', async (req, res) => {
    try {
        await db.query("DELETE FROM products WHERE id = ? AND user_id = ?", [req.params.id, req.session.userId]);
        res.json({ message: "deleted" });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// API: Vercel Cron (Secured by CRON_SECRET if desired, or just internal)
app.get('/api/cron', async (req, res) => {
    console.log("Running scheduled update...");
    // In Vercel, this request needs to finish before timeout (usually 10s on hobby, can be longer)
    // For many products, this might timeout. For MVP it's fine.
    await updateAllProducts();
    res.json({ message: "Update completed" });
});

// Start scheduler ONLY if NOT in Vercel (local dev)
if (!process.env.VERCEL) {
    setInterval(updateAllProducts, 1000 * 60 * 60);
}

// Export app for Verce (serverless)
module.exports = app;

// Only listen if run directly (local dev)
if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Server running on http://localhost:${PORT}`);
    });
}
