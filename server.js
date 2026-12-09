const express = require('express');
const path = require('path');

const app = express();
const PORT = 3000;

// Allow the server to receive JSON data.
app.use(express.json());

// Serve your website files from the public folder.
app.use(express.static(path.join(__dirname, 'public')));

// Open main.html when someone visits the website.
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'main.html'));
});

// Store orders in memory for this demo.
let orders = [];
let nextOrderId = 1;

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

// Create a new customer order.
app.post('/api/orders', (req, res) => {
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

    // Save the order.
    const order = {
      id: nextOrderId++,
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
      status: 'Received',
      createdAt: new Date().toISOString()
    };

    orders.push(order);

    // Return the saved order to the website.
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

// Get all orders for the staff dashboard.
app.get('/api/orders', (req, res) => {
  res.json(orders);
});

// Update an order's status.
app.patch('/api/orders/:id/status', (req, res) => {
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

  const order = orders.find(item => item.id === orderId);

  if (!order) {
    return res.status(404).json({
      error: 'Order not found.'
    });
  }

  order.status = status;

  res.json({
    message: 'Order status updated.',
    order
  });
});

// Provide totals for the staff dashboard.
app.get('/api/admin/stats', (req, res) => {
  const activeOrders = orders.filter(
    order => order.status !== 'Cancelled'
  );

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

// Start the server.
app.listen(PORT, () => {
  console.log(`Roma's Pizza is running at http://localhost:${PORT}`);
});
