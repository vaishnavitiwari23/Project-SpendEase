# SpendEase - Personal Expense Tracker

## Run
1. Install Node.js (18 or newer) and MongoDB Community Server, and start MongoDB.
2. In this folder: `npm install`, then `npm start`
3. Open http://localhost:3000

For MongoDB Atlas, set the `MONGO_URI` environment variable to your connection string.
Set `JWT_SECRET` to stay logged in across server restarts.

## Flow
Browser form -> fetch() -> Express API -> Mongoose -> MongoDB -> dashboard and charts reload

## API
| Method | Route | Purpose |
|---|---|---|
| POST | /api/register, /api/login | Account and login |
| GET | /api/data | Budget and transactions |
| POST | /api/transactions | Add |
| PUT / DELETE | /api/transactions/:id | Edit / delete |
| PUT | /api/budget | Set monthly budget |
