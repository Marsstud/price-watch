const nodemailer = require('nodemailer');

// Configure this with your actual email provider
// For now, we'll use a test account from Ethereal.email if no config is provided
async function createTransporter() {
    // Generate test SMTP service account from ethereal.email
    // Only needed if you don't have a real mail account for testing
    let testAccount = await nodemailer.createTestAccount();

    // construct transporter object
    return nodemailer.createTransport({
        host: "smtp.ethereal.email",
        port: 587,
        secure: false, // true for 465, false for other ports
        auth: {
            user: testAccount.user, // generated ethereal user
            pass: testAccount.pass, // generated ethereal password
        },
    });
}

async function sendPriceAlert(productName, oldPrice, newPrice, url) {
    try {
        const transporter = await createTransporter();

        let info = await transporter.sendMail({
            from: '"PriceWatch Bot" <alert@pricewatch.com>', // sender address
            to: "user@example.com", // list of receivers
            subject: `Price Drop Alert: ${productName}`, // Subject line
            text: `Good news! The price of ${productName} has dropped from $${oldPrice} to $${newPrice}.\nCheck it out here: ${url}`, // plain text body
            html: `<b>Good news!</b><br>The price of <strong>${productName}</strong> has dropped from <strike>$${oldPrice}</strike> to <strong>$${newPrice}</strong>.<br><a href="${url}">Check it out here</a>`, // html body
        });

        console.log("Message sent: %s", info.messageId);
        console.log("Preview URL: %s", nodemailer.getTestMessageUrl(info));
    } catch (error) {
        console.error("Error sending email:", error);
    }
}

module.exports = { sendPriceAlert };
