const Payment = require('../models/Payment');
const Tariff = require('../models/Tariff');
const User = require('../models/User');
const { createErrorResponse } = require('../utils/errorMessages');

// Payme constants
const PAYME_MERCHANT_ID = process.env.PAYME_MERCHANT_ID;
const PAYME_KEY = process.env.PAYME_KEY;
const PAYME_CHECKOUT_URL = process.env.PAYME_CHECKOUT_URL || 'https://checkout.paycom.uz';

const PAYME_ERRORS = {
  UNAUTHORIZED: {
    code: -32504,
    message: {
      uz: 'Autentifikatsiya xatosi',
      ru: 'Ошибка аутентификации',
      en: 'Authentication failed',
    },
  },
  METHOD_NOT_FOUND: {
    code: -32601,
    message: {
      uz: 'Usul topilmadi',
      ru: 'Метод не найден',
      en: 'Method not found',
    },
  },
  TRANSACTION_NOT_FOUND: {
    code: -31003,
    message: {
      uz: 'Transaksiya topilmadi',
      ru: 'Транзакция не найдена',
      en: 'Transaction not found',
    },
  },
  ORDER_NOT_FOUND: {
    code: -31050,
    message: {
      uz: 'Buyurtma topilmadi',
      ru: 'Заказ не найден',
      en: 'Order not found',
    },
  },
  ORDER_PAYED: {
    code: -31051,
    message: {
      uz: 'Buyurtma allaqachon toʻlangan',
      ru: 'Заказ уже оплачен',
      en: 'Order already paid',
    },
  },
  AMOUNT_MISMATCH: {
    code: -31001,
    message: {
      uz: 'Toʻlov summasi notoʻgʻri',
      ru: 'Неверная сумма платежа',
      en: 'Incorrect amount',
    },
  },
};

function jsonRpcError(res, id, err, data) {
  const errorObj = typeof err === 'object' ? err : PAYME_ERRORS[err] || PAYME_ERRORS.ORDER_NOT_FOUND;
  return res.json({
    id: id || null,
    error: {
      code: errorObj.code,
      message: errorObj.message,
      data,
    },
  });
}

function requirePaymeAuth(req) {
  const header = req.headers['authorization'] || '';
  if (!header.startsWith('Basic ')) return false;
  const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
  const [login, password] = decoded.split(':');
  if (login !== 'Paycom') return false;
  return password === PAYME_KEY;
}

function toTiyin(amount) {
  return Math.round(Number(amount) * 100);
}

// Employer initiates Payme payment, returns checkout URL
exports.initiatePayment = async (req, res) => {
  try {
    const { tariffId } = req.body;
    if (!tariffId) {
      return res.status(400).json(createErrorResponse(req, 'PAYMENT_TARIFF_ID_REQUIRED', 400));
    }

    if (!PAYME_MERCHANT_ID || !PAYME_KEY) {
      return res.status(500).json({ success: false, message: 'Payme konfiguratsiyasi to\'liq emas' });
    }

    const tariff = await Tariff.findById(tariffId);
    if (!tariff || !tariff.isActive) {
      return res.status(404).json(createErrorResponse(req, 'PAYMENT_TARIFF_NOT_FOUND', 404));
    }

    const payment = await Payment.create({
      userId: req.user._id,
      tariffId: tariff._id,
      amount: tariff.price,
      interviews: tariff.interviews,
      provider: 'payme',
      status: 'Pending',
    });

    const payload = Buffer.from(JSON.stringify({
      merchant_id: PAYME_MERCHANT_ID,
      amount: toTiyin(tariff.price),
      account: { payment_id: payment._id.toString() },
    })).toString('base64');

    const payUrl = `${PAYME_CHECKOUT_URL}/${payload}`;

    return res.status(201).json({
      success: true,
      data: {
        paymentId: payment._id,
        payUrl,
        amount: payment.amount,
        interviews: payment.interviews,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Payme merchant API handler
exports.handleMerchantCallback = async (req, res) => {
  const { id, method, params } = req.body || {};

  if (!requirePaymeAuth(req)) {
    return jsonRpcError(res, id, PAYME_ERRORS.UNAUTHORIZED);
  }

  try {
    switch (method) {
      case 'CheckPerformTransaction':
        return handleCheckPerform(req, res, id, params);
      case 'CreateTransaction':
        return handleCreate(req, res, id, params);
      case 'PerformTransaction':
        return handlePerform(req, res, id, params);
      case 'CancelTransaction':
        return handleCancel(req, res, id, params);
      case 'CheckTransaction':
        return handleCheck(req, res, id, params);
      case 'GetStatement':
        return handleStatement(req, res, id, params);
      default:
        return jsonRpcError(res, id, PAYME_ERRORS.METHOD_NOT_FOUND);
    }
  } catch (error) {
    return res.json({ id, error: { code: -32400, message: { en: error.message } } });
  }
};

async function findPaymentFromAccount(account) {
  if (!account || !account.payment_id) return null;
  return Payment.findById(account.payment_id).populate('userId');
}

async function handleCheckPerform(req, res, id, params) {
  const payment = await findPaymentFromAccount(params.account);
  if (!payment) return jsonRpcError(res, id, PAYME_ERRORS.ORDER_NOT_FOUND, 'payment_id');

  if (payment.status === 'Approved') return jsonRpcError(res, id, PAYME_ERRORS.ORDER_PAYED, 'payment_id');

  if (params.amount !== toTiyin(payment.amount)) {
    return jsonRpcError(res, id, PAYME_ERRORS.AMOUNT_MISMATCH, 'amount');
  }

  return res.json({ id, result: { allow: true } });
}

async function handleCreate(req, res, id, params) {
  const payment = await findPaymentFromAccount(params.account);
  if (!payment) return jsonRpcError(res, id, PAYME_ERRORS.ORDER_NOT_FOUND, 'payment_id');

  if (params.amount !== toTiyin(payment.amount)) {
    return jsonRpcError(res, id, PAYME_ERRORS.AMOUNT_MISMATCH, 'amount');
  }

  // Already tied to another Payme transaction
  if (payment.paymeTransactionId && payment.paymeTransactionId !== params.id) {
    return jsonRpcError(res, id, PAYME_ERRORS.ORDER_PAYED, 'transaction');
  }

  // If already performed, return existing state
  if (payment.paymeState === 2) {
    return res.json({ id, result: serializeTransaction(payment) });
  }

  payment.paymeTransactionId = params.id;
  payment.paymeCreateTime = params.time;
  payment.paymeState = 1; // created
  payment.paymeAccount = params.account;
  await payment.save();

  return res.json({ id, result: serializeTransaction(payment) });
}

async function handlePerform(req, res, id, params) {
  const payment = await Payment.findOne({ paymeTransactionId: params.id }).populate('userId');
  if (!payment) return jsonRpcError(res, id, PAYME_ERRORS.TRANSACTION_NOT_FOUND, 'transaction');

  if (payment.paymeState === 2) {
    return res.json({ id, result: serializeTransaction(payment) });
  }

  payment.paymeState = 2;
  payment.paymePerformTime = params.time;
  payment.status = 'Approved';
  payment.approvedAt = new Date();
  await payment.save();

  if (payment.userId) {
    payment.userId.interviews = (payment.userId.interviews || 0) + payment.interviews;
    await payment.userId.save();
  }

  return res.json({ id, result: serializeTransaction(payment) });
}

async function handleCancel(req, res, id, params) {
  const payment = await Payment.findOne({ paymeTransactionId: params.id }).populate('userId');
  if (!payment) return jsonRpcError(res, id, PAYME_ERRORS.TRANSACTION_NOT_FOUND, 'transaction');

  // If already cancelled
  if (payment.paymeState === -1) return res.json({ id, result: serializeTransaction(payment) });

  payment.paymeState = -1;
  payment.paymeCancelTime = params.time;
  payment.paymeReason = params.reason;
  payment.status = 'Cancelled';

  // If interviews were added before and now cancelled, rollback
  if (payment.approvedAt && payment.userId) {
    payment.userId.interviews = Math.max(0, (payment.userId.interviews || 0) - payment.interviews);
    await payment.userId.save();
  }

  await payment.save();

  return res.json({ id, result: serializeTransaction(payment) });
}

async function handleCheck(req, res, id, params) {
  const payment = await Payment.findOne({ paymeTransactionId: params.id });
  if (!payment) return jsonRpcError(res, id, PAYME_ERRORS.TRANSACTION_NOT_FOUND, 'transaction');

  return res.json({ id, result: serializeTransaction(payment) });
}

async function handleStatement(req, res, id, params) {
  const from = params.from || 0;
  const to = params.to || Date.now();
  const payments = await Payment.find({
    paymeTransactionId: { $ne: null },
    paymeCreateTime: { $gte: from, $lte: to },
  });

  return res.json({
    id,
    result: payments.map(p => serializeTransaction(p)),
  });
}

function serializeTransaction(payment) {
  return {
    transaction: payment._id.toString(),
    create_time: payment.paymeCreateTime || payment.createdAt?.getTime(),
    perform_time: payment.paymePerformTime || 0,
    cancel_time: payment.paymeCancelTime || 0,
    state: payment.paymeState ?? 1,
    reason: payment.paymeReason || null,
    receivers: null,
  };
}
