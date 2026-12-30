const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const PORT = process.env.PORT || 3000;
const MONGO = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/spendease';
const SECRET = process.env.JWT_SECRET || require('crypto').randomBytes(32).toString('hex');

const User = mongoose.model('User', new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  budget: { type: Number, default: 0, min: 0 }
}, { timestamps: true }));

const Transaction = mongoose.model('Transaction', new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  title: { type: String, required: true, trim: true },
  amount: { type: Number, required: true, min: 0.01 },
  type: { type: String, enum: ['income', 'expense'], required: true },
  category: { type: String, required: true },
  date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }
}, { timestamps: true }));

const app = express();
app.use(express.json());
app.use(express.static('public'));

// sends errors back as JSON instead of crashing the server
const wrap = fn => (req, res) => fn(req, res).catch(e => res.status(400).json({ error: e.message }));
const session = u => ({ token: jwt.sign({ id: u.id }, SECRET, { expiresIn: '1d' }), name: u.name });

app.post('/api/register', wrap(async (req, res) => {
  const { name, email, password } = req.body;
  if (String(password || '').length < 6) throw new Error('Password needs at least 6 characters');
  if (await User.exists({ email: String(email).toLowerCase().trim() })) throw new Error('This email is already registered');
  const user = await User.create({ name, email, password: await bcrypt.hash(String(password), 10) });
  res.status(201).json(session(user));
}));

app.post('/api/login', wrap(async (req, res) => {
  const user = await User.findOne({ email: String(req.body.email).toLowerCase().trim() });
  if (!user || !(await bcrypt.compare(String(req.body.password), user.password)))
    return res.status(401).json({ error: 'Wrong email or password' });
  res.json(session(user));
}));

function auth(req, res, next) {
  try {
    req.userId = jwt.verify((req.headers.authorization || '').split(' ')[1], SECRET).id;
    next();
  } catch {
    res.status(401).json({ error: 'Please log in again' });
  }
}

const fields = ({ title, amount, type, category, date }) => ({ title, amount, type, category, date });

app.get('/api/data', auth, wrap(async (req, res) => {
  const user = await User.findById(req.userId);
  const transactions = await Transaction.find({ userId: req.userId }).sort({ date: -1, createdAt: -1 });
  res.json({ budget: user.budget, transactions });
}));

app.post('/api/transactions', auth, wrap(async (req, res) => {
  res.status(201).json(await Transaction.create({ ...fields(req.body), userId: req.userId }));
}));

app.put('/api/transactions/:id', auth, wrap(async (req, res) => {
  const t = await Transaction.findOneAndUpdate(
    { _id: req.params.id, userId: req.userId }, fields(req.body), { new: true, runValidators: true });
  if (!t) return res.status(404).json({ error: 'Transaction not found' });
  res.json(t);
}));

app.delete('/api/transactions/:id', auth, wrap(async (req, res) => {
  await Transaction.deleteOne({ _id: req.params.id, userId: req.userId });
  res.json({ ok: true });
}));

app.put('/api/budget', auth, wrap(async (req, res) => {
  await User.findByIdAndUpdate(req.userId, { budget: req.body.budget }, { runValidators: true });
  res.json({ ok: true });
}));

mongoose.connect(MONGO)
  .then(() => app.listen(PORT, () => console.log(`SpendEase running at http://localhost:${PORT}`)))
  .catch(e => { console.error('MongoDB connection failed:', e.message); process.exit(1); });
