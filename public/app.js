const $ = id => document.getElementById(id);
const money = n => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const categories = {
  expense: ['Food', 'Travel', 'Bills', 'Shopping', 'Education', 'Other'],
  income: ['Salary', 'Pocket money', 'Freelance', 'Other']
};
let list = [], budget = 0, editId = null, registering = false, pie, bars;

async function api(url, method = 'GET', body) {
  const res = await fetch('/api/' + url, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sessionStorage.token },
    body: body && JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok) {
    if (res.status === 401 && sessionStorage.token) logout();
    alert(data.error);
    throw new Error(data.error);
  }
  return data;
}

function logout() { sessionStorage.clear(); location.reload(); }
$('logout').onclick = logout;

$('switch').onclick = () => {
  registering = !registering;
  $('name').classList.toggle('d-none', !registering);
  $('name').required = registering;
  $('authTitle').textContent = registering ? 'Create account' : 'Log in';
  $('switch').textContent = registering ? 'I already have an account' : 'Create an account';
};

$('authForm').onsubmit = async e => {
  e.preventDefault();
  const data = await api(registering ? 'register' : 'login', 'POST',
    { name: $('name').value, email: $('email').value, password: $('password').value });
  Object.assign(sessionStorage, data);
  start();
};

function setCategories() {
  $('category').replaceChildren(...categories[$('type').value].map(c => new Option(c)));
}
$('type').onchange = setCategories;

function resetForm() {
  editId = null;
  $('txForm').reset();
  setCategories();
  $('date').value = today();
  $('formTitle').textContent = 'Add transaction';
}

$('txForm').onsubmit = async e => {
  e.preventDefault();
  const body = Object.fromEntries(['type', 'title', 'amount', 'category', 'date'].map(k => [k, $(k).value]));
  await api('transactions' + (editId ? '/' + editId : ''), editId ? 'PUT' : 'POST', body);
  $('month').value = body.date.slice(0, 7);
  resetForm();
  load();
};

$('budgetForm').onsubmit = async e => {
  e.preventDefault();
  await api('budget', 'PUT', { budget: Number($('budget').value) });
  load();
};

async function load() {
  const data = await api('data');
  list = data.transactions;
  budget = data.budget;
  $('budget').value = budget || '';
  render();
}

const total = (month, type) => list
  .filter(t => t.date.startsWith(month) && t.type === type)
  .reduce((sum, t) => sum + t.amount, 0);

function render() {
  const month = $('month').value;
  const income = total(month, 'income'), expense = total(month, 'expense');
  $('income').textContent = money(income);
  $('expense').textContent = money(expense);
  $('balance').textContent = money(income - expense);

  const [y, m] = month.split('-').map(Number);
  const daysLeft = new Date(y, m, 0).getDate() - Number(today().slice(8)) + 1;
  $('daily').textContent = budget && month === today().slice(0, 7)
    ? money(Math.max(0, (budget - expense) / daysLeft)) : '-';

  const used = budget ? expense / budget * 100 : 0;
  $('bar').style.width = Math.min(used, 100) + '%';
  $('bar').className = 'progress-bar ' + (used > 100 ? 'bg-danger' : used >= 80 ? 'bg-warning' : 'bg-success');
  $('alert').textContent = !budget ? 'Set a budget to track your limit.'
    : used > 100 ? `Budget exceeded by ${money(expense - budget)}`
    : `${used.toFixed(0)}% of budget used${used >= 80 ? ' - spend carefully' : ''}`;

  drawCharts(month, y, m);
  drawRows();
}

function drawCharts(month, y, m) {
  const byCategory = {};
  list.filter(t => t.type === 'expense' && t.date.startsWith(month))
    .forEach(t => byCategory[t.category] = (byCategory[t.category] || 0) + t.amount);
  pie?.destroy();
  pie = new Chart($('pie'), {
    type: 'doughnut',
    data: { labels: Object.keys(byCategory), datasets: [{ data: Object.values(byCategory) }] }
  });

  const months = [5, 4, 3, 2, 1, 0].map(i => {
    const d = new Date(y, m - 1 - i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  bars?.destroy();
  bars = new Chart($('bars'), {
    type: 'bar',
    data: {
      labels: months,
      datasets: [
        { label: 'Income', data: months.map(x => total(x, 'income')), backgroundColor: '#137a4b' },
        { label: 'Expenses', data: months.map(x => total(x, 'expense')), backgroundColor: '#b23a2f' }
      ]
    }
  });
}

function drawRows() {
  const q = $('search').value.toLowerCase();
  const shown = list.filter(t => t.date.startsWith($('month').value) &&
    (t.title + ' ' + t.category).toLowerCase().includes(q));
  $('rows').replaceChildren(...shown.map(t => {
    const row = document.createElement('tr');
    const sign = t.type === 'income' ? '+' : '-';
    [t.date, t.title, t.category, sign + money(t.amount)].forEach(v => row.insertCell().textContent = v);
    row.cells[3].className = t.type === 'income' ? 'plus' : 'minus';
    const actions = row.insertCell();
    actions.className = 'text-end text-nowrap';
    const button = (label, fn) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.className = 'btn btn-sm btn-link';
      b.onclick = fn;
      actions.append(b);
    };
    button('Edit', () => {
      editId = t._id;
      $('type').value = t.type;
      setCategories();
      ['title', 'amount', 'category', 'date'].forEach(k => $(k).value = t[k]);
      $('formTitle').textContent = 'Edit transaction';
      $('txForm').scrollIntoView();
    });
    button('Delete', async () => {
      if (!confirm(`Delete "${t.title}"?`)) return;
      await api('transactions/' + t._id, 'DELETE');
      load();
    });
    return row;
  }));
  if (!shown.length) $('rows').insertRow().insertCell().textContent = 'No transactions found for this month.';
}

$('month').onchange = render;
$('search').oninput = drawRows;

function start() {
  if (!sessionStorage.token) return;
  $('authView').classList.add('d-none');
  $('dashView').classList.remove('d-none');
  $('logout').classList.remove('d-none');
  $('hello').textContent = 'Hello, ' + sessionStorage.name;
  $('month').value = today().slice(0, 7);
  resetForm();
  load();
}
start();
