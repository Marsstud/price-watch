const axios = require('axios');
const cheerio = require('cheerio');
const db = require('./database');
const emailService = require('./email-service');

async function scrapeProduct(url, selector) {
    try {
        const { data } = await axios.get(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
            }
        });

        const $ = cheerio.load(data);

        // Try to get the price
        let priceText = $(selector).text();

        // Clean up the price string (remove currency symbols, commas, etc.)
        const price = parseFloat(priceText.replace(/[^0-9.]/g, ''));

        if (isNaN(price)) {
            console.error(`Could not parse price from selector '${selector}'. Found text: '${priceText}'`);
            return null; // Don't throw, just return null so we can handle it gracefully
        }

        const title = $('title').text() || 'Unknown Product';

        return { price, title };

    } catch (error) {
        console.error('Scraping error:', error.message);
        return null;
    }
}

async function updateAllProducts() {
    const result = await db.query("SELECT * FROM products");
    const rows = result.rows;

    for (const row of rows) {
        console.log(`Checking ${row.url}...`);
        const data = await scrapeProduct(row.url, row.selector);

        if (data) {
            // Check for price drop
            if (row.current_price && data.price < row.current_price) {
                console.log(`Price drop detected for ${row.name}! $${row.current_price} -> $${data.price}`);
                // Send email alert (fire and forget)
                // In serverless, await this to ensure it sends before function freeze
                await emailService.sendPriceAlert(data.title, row.current_price, data.price, row.url);
            }

            await db.query("UPDATE products SET current_price = ?, name = ?, last_checked = CURRENT_TIMESTAMP WHERE id = ?",
                [data.price, data.title, row.id]);

            await db.query("INSERT INTO price_history (product_id, price) VALUES (?, ?)",
                [row.id, data.price]);

            console.log(`Updated ${row.url}: $${data.price}`);
        }
    }
}

// Export for use in server.js
module.exports = { scrapeProduct, updateAllProducts };
