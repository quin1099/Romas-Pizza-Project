require('dotenv').config();

const express = require('express');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');

const app = express();
const PORT = 3000;

// Allow the server to receive JSON data.
app.use(express.json());

// Serve website files from the project root folder.
app.use(express.static(__dirname));

// Open main.html when someone visits the website root.
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// =====================================================
// DATABASE: orders are saved in MongoDB using Mongoose.
// =====================================================

const orderSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true },
  customerName: { type: String, required: true },
  phone: { type: String, required: true },
  fulfillment: { type: String, enum: ['Pickup', 'Delivery'], required: true },
  address: { type: String, default: '' },
  date: { type: String, required: true },
  time: { type: String, required: true },
  notes: { type: String, default: '' },
  items: [{
    name: String,
    quantity: Number,
    description: String,
    unitPrice: Number
  }],
  subtotal: Number,
  tax: Number,
  deliveryFee: Number,
  total: Number,
  status: { type: String, default: 'Received' },
  createdAt: { type: Date, default: Date.now }
});

const Order = mongoose.model('Order', orderSchema);

// Staff login (simple demo version).
// The password can be changed with the STAFF_PASSWORD environment variable.
const STAFF_PASSWORD = process.env.STAFF_PASSWORD || 'roma-staff';
const staffTokens = new Set();

// Only let requests through if they include a valid staff token.
function requireStaff(req, res, next) {
  const token = req.get('x-staff-token');

  if (!token || !staffTokens.has(token)) {
    return res.status(401).json({
      error: 'Staff login required.'
    });
  }

  next();
}

// Staff sign in. Returns a token the dashboard uses on later requests.
app.post('/api/staff/login', (req, res) => {
  if (req.body.password !== STAFF_PASSWORD) {
    return res.status(401).json({
      error: 'Incorrect staff password.'
    });
  }

  const token = crypto.randomBytes(24).toString('hex');
  staffTokens.add(token);

  res.json({ token });
});

// Provide the menu and its base prices.
app.get('/api/menu', (req, res) => {
  res.json(MENU);
});

// Menu prices.
const MENU = {
  'Classic Margherita': 12.99,
  'Pepperoni Classic': 14.99,
  'Garden Veggie': 13.99,
  'Garlic Bread': 5.49,
  'House Salad': 6.49,
  'Soft Drink': 2.49
};

// Allowed pizza sizes and extra toppings.
const SIZE_PRICES = {
  Small: 0,
  Medium: 3,
  Large: 5
};

const ALLOWED_TOPPINGS = [
  'Extra cheese',
  'Mushrooms',
  'Olives',
  'Jalapeños',
  'Red onion',
  'Extra pepperoni'
];

// Calculate the price of one item.
function getItemPrice(item) {
  const basePrice = MENU[item.name];

  if (basePrice === undefined) {
    throw new Error(`Invalid menu item: ${item.name}`);
  }

  let price = basePrice;
  const description = item.description || '';

  // Apply a size adjustment if the description contains a size.
  const sizeMatch = description.match(/\b(Small|Medium|Large)\b/i);

  if (sizeMatch) {
    const size = sizeMatch[1];
    const correctSize = Object.keys(SIZE_PRICES).find(
      value => value.toLowerCase() === size.toLowerCase()
    );

    price += SIZE_PRICES[correctSize];
  }

  // Add charges for selected extra toppings.
  for (const topping of ALLOWED_TOPPINGS) {
    if (description.includes(topping)) {
      price += 1;
    }
  }

  return price;
}

// Allowed requested times (must match the choices on the order form).
const TIME_SLOTS = [
  '11:00 AM', '11:30 AM', '12:00 PM', '12:30 PM', '1:00 PM', '1:30 PM',
  '2:00 PM', '2:30 PM', '3:00 PM', '3:30 PM', '4:00 PM', '4:30 PM',
  '5:00 PM', '5:30 PM', '6:00 PM', '6:30 PM', '7:00 PM', '7:30 PM',
  '8:00 PM'
];

// Turn a time like "2:30 PM" into minutes after midnight.
function slotToMinutes(label) {
  const match = /^(\d{1,2}):(\d{2}) (AM|PM)$/.exec(label);
  let hours = Number(match[1]) % 12;

  if (match[3] === 'PM') {
    hours += 12;
  }

  return hours * 60 + Number(match[2]);
}

// Check the requested date and time. Returns an error message, or null if OK.
function checkSchedule(date, time) {
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  // The date must look like YYYY-MM-DD and be a real calendar date.
  const parsed = new Date(`${date}T00:00:00`);
  const realDate =
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    !Number.isNaN(parsed.getTime()) &&
    `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}` === date;

  if (!realDate) {
    return 'Please choose a valid date.';
  }

  if (date < today) {
    return 'Please choose today or a future date.';
  }

  if (!TIME_SLOTS.includes(time)) {
    return 'Please choose one of the available times.';
  }

  // For today's orders, the time must still be in the future.
  if (date === today && slotToMinutes(time) <= now.getHours() * 60 + now.getMinutes()) {
    return 'That time has already passed today. Please choose a later time.';
  }

  return null;
}

// Hide MongoDB's internal fields when sending orders to the website.
const HIDE_INTERNAL = '-_id -__v';

// Create a new customer order.
app.post('/api/orders', async (req, res) => {
  try {
    const {
      customerName,
      phone,
      fulfillment,
      address,
      date,
      time,
      notes,
      items
    } = req.body;

    // Validate required checkout information.
    if (
      !customerName ||
      !phone ||
      !date ||
      !time ||
      !Array.isArray(items) ||
      items.length === 0
    ) {
      return res.status(400).json({
        error: 'Please provide all required order information.'
      });
    }

    if (!['Pickup', 'Delivery'].includes(fulfillment)) {
      return res.status(400).json({
        error: 'Choose pickup or delivery.'
      });
    }

    if (fulfillment === 'Delivery' && !address) {
      return res.status(400).json({
        error: 'A delivery address is required.'
      });
    }

    // Check that the requested date and time are valid.
    const scheduleError = checkSchedule(date, time);

    if (scheduleError) {
      return res.status(400).json({
        error: scheduleError
      });
    }

    // Validate items and calculate the subtotal.
    let subtotal = 0;

    const validatedItems = items.map(item => {
      const quantity = Number(item.quantity);

      if (
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 50
      ) {
        throw new Error('Each item must have a valid quantity.');
      }

      const unitPrice = getItemPrice(item);

      subtotal += unitPrice * quantity;

      return {
        name: item.name,
        quantity,
        description: item.description || '',
        unitPrice
      };
    });

    // Calculate tax and delivery charges.
    const tax = Number((subtotal * 0.08).toFixed(2));
    const deliveryFee = fulfillment === 'Delivery' ? 3 : 0;
    const total = Number(
      (subtotal + tax + deliveryFee).toFixed(2)
    );

    // The next order number is one more than the highest saved number.
    const lastOrder = await Order.findOne().sort({ id: -1 });
    const nextId = lastOrder ? lastOrder.id + 1 : 1;

    // Save the order in MongoDB.
    const saved = await Order.create({
      id: nextId,
      customerName,
      phone,
      fulfillment,
      address: address || '',
      date,
      time,
      notes: notes || '',
      items: validatedItems,
      subtotal: Number(subtotal.toFixed(2)),
      tax,
      deliveryFee,
      total,
      status: 'Received'
    });

    // Return the saved order to the website.
    const order = saved.toObject();
    delete order._id;
    delete order.__v;

    res.status(201).json({
      message: 'Order received successfully.',
      order
    });

  } catch (error) {
    res.status(400).json({
      error: error.message || 'Unable to process the order.'
    });
  }
});

// Let a customer check an order with the order number and phone number.
app.get('/api/orders/:id/lookup', async (req, res) => {
  const order = await Order.findOne({ id: Number(req.params.id) });

  // Compare phone numbers using digits only.
  const digits = value => String(value || '').replace(/\D/g, '');

  if (!order || digits(order.phone) !== digits(req.query.phone)) {
    return res.status(404).json({
      error: 'No order found with that number and phone number.'
    });
  }

  res.json({
    id: order.id,
    status: order.status,
    fulfillment: order.fulfillment,
    date: order.date,
    time: order.time,
    total: order.total
  });
});

// Get all orders for the staff dashboard.
app.get('/api/orders', requireStaff, async (req, res) => {
  const orders = await Order.find().sort({ id: 1 }).select(HIDE_INTERNAL);
  res.json(orders);
});

// Update an order's status.
app.patch('/api/orders/:id/status', requireStaff, async (req, res) => {
  const orderId = Number(req.params.id);
  const { status } = req.body;

  const allowedStatuses = [
    'Received',
    'Preparing',
    'Ready',
    'Completed',
    'Cancelled'
  ];

  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({
      error: 'Invalid order status.'
    });
  }

  const order = await Order.findOneAndUpdate(
    { id: orderId },
    { status },
    { new: true }
  ).select(HIDE_INTERNAL);

  if (!order) {
    return res.status(404).json({
      error: 'Order not found.'
    });
  }

  res.json({
    message: 'Order status updated.',
    order
  });
});

// Provide totals for the staff dashboard.
app.get('/api/admin/stats', requireStaff, async (req, res) => {
  const activeOrders = await Order.find({ status: { $ne: 'Cancelled' } });

  const orderCount = activeOrders.length;

  const itemCount = activeOrders.reduce(
    (total, order) =>
      total + order.items.reduce(
        (count, item) => count + item.quantity,
        0
      ),
    0
  );

  const sales = activeOrders.reduce(
    (total, order) => total + order.total,
    0
  );

  res.json({
    orderCount,
    itemCount,
    sales: Number(sales.toFixed(2))
  });
});

// Connect to MongoDB first, then start the server.
if (!process.env.MONGO_URI) {
  console.error('Missing MONGO_URI. Add it to a .env file in this folder.');
  process.exit(1);
}

mongoose.connect(process.env.MONGO_URI)
  .then(() => {
    console.log('MongoDB connected');

    app.listen(PORT, () => {
      console.log(`Roma's Pizza is running at http://localhost:${PORT}`);
    });
  })
  .catch(error => {
    console.error('Could not connect to MongoDB:', error.message);
    process.exit(1);
  });
