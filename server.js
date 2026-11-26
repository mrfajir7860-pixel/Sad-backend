const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const Razorpay = require('razorpay');
const axios = require('axios');

const app = express();
app.use(cors());
app.use(express.json());

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET
});

app.get('/', (req, res) => {
  res.json({ status: 'OK' });
});

app.post('/api/create-order', async (req, res) => {
  try {
    const { net, mob, op } = req.body;
    if (!net || !mob || !op) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const order = await razorpay.orders.create({
      amount: Math.round(Number(net) * 100),
      currency: 'INR',
      receipt: `rcpt_${Date.now()}`,
      notes: { mobile: mob, operator: op }
    });

    res.json({
      orderId: order.id,
      amount: order.amount,
      keyId: process.env.RAZORPAY_KEY_ID
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/verify-and-recharge', async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, mob, op, amt } = req.body;
    const signBody = razorpay_order_id + '|' + razorpay_payment_id;
    const expectedSign = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(signBody)
      .digest('hex');

    if (expectedSign !== razorpay_signature) {
      return res.status(400).json({ success: false, message: 'Invalid payment signature' });
    }

    const rechargeUrl = process.env.RECHARGE_API_URL;
    const rechargeToken = process.env.RECHARGE_API_TOKEN;

    if (!rechargeUrl || !rechargeToken) {
      return res.json({
        success: true,
        txnId: razorpay_payment_id,
        message: 'Payment Verified (Test Mode)'
      });
    }

    const apiResponse = await axios.get(rechargeUrl, {
      params: { token: rechargeToken, mobile: mob, operator: op, amount: amt }
    });

    res.json({
      success: true,
      txnId: apiResponse.data?.txnId || razorpay_payment_id,
      providerResponse: apiResponse.data
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
