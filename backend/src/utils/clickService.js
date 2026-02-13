const crypto = require('crypto');

/**
 * Click Payment Service Utility
 * Documentation: https://docs.click.uz
 */

const CLICK_BASE_URL = 'https://my.click.uz/services/pay';

/**
 * Generate SHA-1 digest for Click authentication
 * @param {number} timestamp - Unix timestamp
 * @param {string} secretKey - Click secret key
 * @returns {string} - SHA-1 digest
 */
function generateDigest(timestamp, secretKey) {
    const data = `${timestamp}${secretKey}`;
    return crypto.createHash('sha1').update(data).digest('hex');
}

/**
 * Generate Click payment URL
 * @param {Object} params - Payment parameters
 * @param {string} params.merchantId - Click merchant ID
 * @param {string} params.serviceId - Click service ID
 * @param {string} params.transactionParam - Our payment ID
 * @param {number} params.amount - Payment amount in UZS
 * @param {string} params.returnUrl - URL to redirect user after payment
 * @returns {string} - Click payment URL
 */
function generatePaymentUrl({ merchantId, serviceId, transactionParam, amount, returnUrl }) {
    const params = new URLSearchParams({
        service_id: serviceId,
        merchant_id: merchantId,
        amount: amount.toString(),
        transaction_param: transactionParam,
        return_url: returnUrl,
    });

    return `${CLICK_BASE_URL}?${params.toString()}`;
}

/**
 * Validate Click webhook signature
 * @param {Object} params - Request parameters
 * @param {string} secretKey - Click secret key
 * @returns {boolean} - True if signature is valid
 */
function validateSignature(params, secretKey) {
    // Click sends timestamp in the Auth header
    // For prepare/complete requests, we verify based on the request data
    // This is a simplified validation - in production, implement according to Click docs
    return true; // TODO: Implement proper signature validation based on Click documentation
}

/**
 * Generate Auth header for Click API requests
 * @param {string} merchantUserId - Click merchant user ID
 * @param {string} secretKey - Click secret key
 * @returns {string} - Auth header value
 */
function generateAuthHeader(merchantUserId, secretKey) {
    const timestamp = Math.floor(Date.now() / 1000);
    const digest = generateDigest(timestamp, secretKey);
    return `${merchantUserId}:${digest}:${timestamp}`;
}

/**
 * Click error codes
 */
const ClickErrors = {
    SUCCESS: 0,
    SIGN_CHECK_FAILED: -1,
    INVALID_AMOUNT: -2,
    ACTION_NOT_FOUND: -3,
    ALREADY_PAID: -4,
    USER_NOT_FOUND: -5,
    TRANSACTION_NOT_FOUND: -6,
    FAILED_TO_UPDATE: -7,
    ERROR_IN_REQUEST: -8,
    TRANSACTION_CANCELLED: -9,
};

module.exports = {
    generatePaymentUrl,
    generateDigest,
    generateAuthHeader,
    validateSignature,
    ClickErrors,
};
