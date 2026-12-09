# Roma's Pizza Online Ordering & Delivery Scheduling System

BACS 350 – Group Project  
Team: The ScrumBags

## Project Overview

Roma's Pizza is a responsive web application that lets customers browse a pizza menu, customize pizzas, build a cart, choose pickup or delivery, pick a requested time, and submit an order. Customers can check the status of an order afterward. Restaurant staff sign in to a dashboard where they see incoming orders and update each order's status. Orders are stored in MongoDB, so they are still there after the server restarts.

## Team Members

| Name | Scrum Role |
|---|---|
| Eric Quintana | Product Owner |
| David Agbosse | Scrum Master |
| Cade Huggins | Developer |
| Simon Herz | Team Contributor and Tester |

## Features

**Customers**
- Browse the menu (pizzas, sides, drinks) with prices
- Customize pizza size and toppings, with the price updating
- Shopping cart with quantity changes, tax, and delivery fee
- Pickup or delivery, with a delivery address required for delivery
- Choose a date and a requested time slot (past dates and times that have already passed today are not allowed)
- Order confirmation with an order number
- Check order status with the order number and phone number
- Responsive layout for desktop and mobile, including mobile navigation links

**Restaurant staff**
- Staff sign-in (password protected)
- Dashboard showing incoming orders, requested times, and totals
- Change an order's status: Received, Preparing, Ready, Completed, or Cancelled

## Technology Stack

| Technology | Purpose |
|---|---|
| Node.js | Server runtime |
| Express 5 | Backend web server and API |
| MongoDB Atlas and Mongoose | Database and data modeling (orders collection) |
| dotenv | Loads the database connection string from a `.env` file |
| HTML, CSS, JavaScript | Frontend (served from the project folder) |
| GitHub | Version control |

## Project Structure

```
Romas-Pizza-Project/
├── server.js          Express server, Mongoose order model, and API routes
├── index.html         Page markup and JavaScript
├── style.css          Styling (includes mobile rules)
├── package.json
├── .env               Your database connection string (not committed)
├── .env.example       Template for the .env file
└── .gitignore         Keeps .env and node_modules out of GitHub
```

## How to Run

1. Install [Node.js](https://nodejs.org/).
2. Open a terminal in the project folder (the folder that contains `server.js` and `package.json`).
3. Install dependencies:
   ```
   npm install
   ```
4. Create a file named `.env` in the project folder. Copy `.env.example` and fill in the real connection string from MongoDB Atlas:
   ```
   MONGO_URI=mongodb+srv://USERNAME:PASSWORD@YOUR-CLUSTER.mongodb.net/romas-pizza?retryWrites=true&w=majority
   ```
   The database name is `romas-pizza` and orders are saved in the `orders` collection. Ask a teammate for the shared connection string. Never commit the `.env` file.
5. Start the server:
   ```
   npm start
   ```
   The terminal should print `MongoDB connected` and `Roma's Pizza is running at http://localhost:3000`.
6. Open http://localhost:3000 in a browser.

**Staff sign-in:** the default demo password is `roma-staff`. To use a different password, add `STAFF_PASSWORD=yourpassword` to the `.env` file.

**Atlas access:** the cluster's Network Access list must allow the computer running the server (for class use it is open to all addresses).

## API Routes

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/api/menu` | Public | Menu and base prices |
| POST | `/api/orders` | Public | Submit an order |
| GET | `/api/orders/:id/lookup?phone=` | Public | Customer order status |
| POST | `/api/staff/login` | Public | Staff sign-in, returns a token |
| GET | `/api/orders` | Staff | List all orders |
| PATCH | `/api/orders/:id/status` | Staff | Update an order's status |
| GET | `/api/admin/stats` | Staff | Dashboard totals |

Staff routes require the header `x-staff-token`, which the dashboard receives after signing in.

## Server-Side Checks

The server does not trust the browser. When an order is submitted it checks that the required fields are present, that a delivery address is given for delivery, that each menu item and quantity is valid, and that the requested date and time are valid and not in the past. It calculates prices, tax, and the delivery fee itself.

## Current Limitations and Future Work

- Customer registration and login are not built. Customers place orders as guests.
- Staff sign-in uses a single shared demo password.
- Payments are not processed. Checkout represents the payment step only.
- The frontend is plain HTML, CSS, and JavaScript. A React frontend was part of the original MERN plan.
- Possible additions: customer accounts, saved addresses, promotions, and delivery tracking.

## Development Method

The team followed Agile and Scrum practices with a product backlog and Kanban board, and tested the customer and staff workflows before submission.