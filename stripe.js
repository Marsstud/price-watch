const stripe = require('stripe')('sk_test_YOUR_STRIPE_SECRET_KEY'); // Replace with your actual secret key

async function createCheckoutSession(domain) {
    const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: [
            {
                price_data: {
                    currency: 'usd',
                    product_data: {
                        name: 'PriceWatch Pro Subscription',
                    },
                    unit_amount: 1900, // $19.00
                    recurring: {
                        interval: 'month',
                    },
                },
                quantity: 1,
            },
        ],
        mode: 'subscription',
        success_url: `${domain}/?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${domain}/landing.html`,
    });

    return session;
}

module.exports = { createCheckoutSession };
