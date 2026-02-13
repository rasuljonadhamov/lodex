const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const paymeController = require('../controllers/paymeController');
const { protect, restrictTo } = require('../middlewares/authMiddleware');

// HR lar uchun to'lovlar
router.post(
  '/create',
  protect,
  restrictTo('employer'),
  paymentController.uploadReceiptMiddleware,
  paymentController.createPayment
);

// Payme (Paycom) orqali to'lovni boshlash
router.post(
  '/payme/initiate',
  protect,
  restrictTo('employer'),
  paymeController.initiatePayment
);

router.get(
  '/my-payments',
  protect,
  restrictTo('employer'),
  paymentController.getMyPayments
);

// Admin route'lar
router.get(
  '/',
  protect,
  restrictTo('admin'),
  paymentController.getAllPayments
);

router.patch(
  '/:id/approve',
  protect,
  restrictTo('admin'),
  paymentController.approvePayment
);

router.patch(
  '/:id/reject',
  protect,
  restrictTo('admin'),
  paymentController.rejectPayment
);

router.patch(
  '/:id/cancel',
  protect,
  restrictTo('admin'),
  paymentController.cancelPayment
);

// Chek olish (admin yoki to'lov egasi)
router.get(
  '/:id/receipt',
  protect,
  paymentController.getReceipt
);

// Payme merchant callback (Basic Auth orqali himoyalangan)
router.post(
  '/payme/merchant',
  require('../middlewares/paymeWebhookAuth'),
  paymeController.handleMerchantCallback
);

module.exports = router;
