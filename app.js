function formatPrice(value) {
  return Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function redirectTo(page) {
  window.location.href = page;
}

async function safeJson(response) {
  const text = await response.text();
  if (!text) {
    if (!response.ok) {
      throw new Error(`Erro ${response.status}: resposta vazia do servidor.`);
    }
    return {};
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`Resposta inválida do servidor: ${text}`);
  }
}

async function handleResponse(response) {
  const json = await safeJson(response);
  if (!response.ok) {
    throw new Error(json.error || 'Erro inesperado do servidor.');
  }
  return json;
}

const api = {
  async login(email, password, role) {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ email, password, role })
    });
    return handleResponse(response);
  },
  async register(name, email, password, role) {
    const response = await fetch('/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ name, email, password, role })
    });
    return handleResponse(response);
  },
  async logout() {
    const response = await fetch('/api/logout', {
      method: 'POST',
      credentials: 'same-origin'
    });
    return handleResponse(response);
  },
  async getSession() {
    const response = await fetch('/api/session', { credentials: 'same-origin' });
    return handleResponse(response);
  },
  async getMenu() {
    const response = await fetch('/api/menu', { credentials: 'same-origin' });
    return handleResponse(response);
  },
  async getOrders() {
    const response = await fetch('/api/orders', { credentials: 'same-origin' });
    return handleResponse(response);
  },
  async checkout(cart) {
    const response = await fetch('/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ cart })
    });
    return handleResponse(response);
  },
  async addMenuItem(name, description, price) {
    const response = await fetch('/api/menu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ name, description, price })
    });
    return handleResponse(response);
  },
  async deleteMenuItem(id) {
    const response = await fetch(`/api/menu/${id}`, {
      method: 'DELETE',
      credentials: 'same-origin'
    });
    return handleResponse(response);
  },
  async getStats() {
    const response = await fetch('/api/stats', { credentials: 'same-origin' });
    return handleResponse(response);
  }
};

async function protectPage(requiredRole) {
  try {
    const session = await api.getSession();
    if (!session.authenticated || session.user.role !== requiredRole) {
      redirectTo('login.html');
      return null;
    }
    return session.user;
  } catch (error) {
    redirectTo('login.html');
    return null;
  }
}

function updateLoginUI(role) {
  const pageTitle = document.getElementById('pageTitle');
  const pageDescription = document.getElementById('pageDescription');
  const loginHint = document.getElementById('loginHint');

  pageTitle.textContent = role === 'dono' ? 'Login do Dono' : 'Login do Cliente';
  pageDescription.textContent = role === 'dono'
    ? 'Acesse o painel do dono e gerencie o cardápio e os pedidos.'
    : 'Acesse o dashboard do cliente para fazer pedidos e ver histórico.';
  loginHint.textContent = role === 'dono'
    ? 'Use dono@pizzaria.com / donopizza ou registre seu próprio e-mail caso não exista um dono.'
    : 'Use seu próprio e-mail para se cadastrar e fazer login como cliente.';
}

async function setupLoginPage() {
  try {
    const session = await api.getSession();
    if (session.authenticated) {
      redirectTo(session.user.role === 'dono' ? 'admin.html' : 'dashboard.html');
      return;
    }
  } catch (error) {
    // continuar na página de login
  }

  const urlParams = new URLSearchParams(window.location.search);
  const roleParam = urlParams.get('role') || 'cliente';
  const roleInputs = document.querySelectorAll('input[name="role"]');
  roleInputs.forEach((input) => {
    if (input.value === roleParam) {
      input.checked = true;
    }
    input.addEventListener('change', () => updateLoginUI(input.value));
  });

  updateLoginUI(roleParam);

  const form = document.getElementById('loginForm');
  const message = document.getElementById('loginMessage');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    message.textContent = '';

    const email = form.email.value.trim().toLowerCase();
    const password = form.password.value.trim();
    const role = form.role.value;

    try {
      const result = await api.login(email, password, role);
      redirectTo(result.user.role === 'dono' ? 'admin.html' : 'dashboard.html');
    } catch (error) {
      message.textContent = error.message;
    }
  });
}

async function setupRegisterPage() {
  const form = document.getElementById('registerForm');
  const message = document.getElementById('registerMessage');
  const roleInputs = document.querySelectorAll('input[name="role"]');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    message.textContent = '';

    const name = document.getElementById('name').value.trim();
    const email = document.getElementById('email').value.trim().toLowerCase();
    const password = document.getElementById('password').value.trim();
    const role = Array.from(roleInputs).find((input) => input.checked)?.value || 'cliente';

    try {
      await api.register(name, email, password, role);
      message.style.color = '#1c7c54';
      message.textContent = 'Cadastro realizado com sucesso! Redirecionando para login...';
      setTimeout(() => redirectTo('login.html'), 1800);
    } catch (error) {
      message.style.color = '#d93735';
      message.textContent = error.message;
    }
  });
}

async function setupDashboardPage() {
  const session = await protectPage('cliente');
  if (!session) return;

  document.getElementById('userName').textContent = session.name;
  document.getElementById('logoutButton').addEventListener('click', logout);

  const menuGrid = document.getElementById('menuGrid');
  const cartArea = document.getElementById('cartArea');
  const historyArea = document.getElementById('historyArea');
  const message = document.getElementById('pageMessage');

  let cart = [];

  function renderCart() {
    if (cart.length === 0) {
      cartArea.innerHTML = '<p>Adicione itens do cardápio para ver aqui.</p>';
      return;
    }

    cartArea.innerHTML = cart
      .map((item) => {
        return `
          <div class="cart-item">
            <div>
              <strong>${item.name}</strong>
              <p>${item.quantity} x ${formatPrice(item.price)}</p>
            </div>
            <button data-remove="${item.id}">Remover</button>
          </div>
        `;
      })
      .join('') + `
      <div style="margin-top:1rem; display:flex; justify-content:space-between; align-items:center; gap:1rem; flex-wrap:wrap;">
        <strong>Total: ${formatPrice(cart.reduce((sum, item) => sum + item.price * item.quantity, 0))}</strong>
        <button class="button" id="checkoutButton">Finalizar pedido</button>
      </div>
    `;

    cartArea.querySelectorAll('[data-remove]').forEach((button) => {
      button.addEventListener('click', () => {
        cart = cart.filter((item) => item.id !== Number(button.dataset.remove));
        renderCart();
      });
    });

    document.getElementById('checkoutButton').addEventListener('click', async () => {
      try {
        await api.checkout(cart);
        cart = [];
        renderCart();
        await renderHistory();
        message.style.color = '#1c7c54';
        message.textContent = 'Pedido realizado com sucesso!';
      } catch (error) {
        message.style.color = '#d93735';
        message.textContent = error.message;
      }
    });
  }

  async function renderHistory() {
    try {
      const result = await api.getOrders();
      const orders = result.orders;
      if (!orders || orders.length === 0) {
        historyArea.innerHTML = '<p>Você ainda não realizou pedidos.</p>';
        return;
      }
      historyArea.innerHTML = orders
        .map((order) => {
          return `
            <div class="order-item">
              <div>
                <strong>Pedido ${order.id}</strong>
                <p>${order.date}</p>
              </div>
              <span>${formatPrice(order.total)}</span>
            </div>
          `;
        })
        .join('');
    } catch (error) {
      historyArea.innerHTML = '<p>Erro ao carregar histórico.</p>';
    }
  }

  try {
    const menuResult = await api.getMenu();
    menuGrid.innerHTML = menuResult.menu
      .map((item) => {
        return `
          <article class="card">
            <h3>${item.name}</h3>
            <p>${item.description}</p>
            <div class="card-footer">
              <span>${formatPrice(item.price)}</span>
              <button class="button button-secondary" data-add="${item.id}">Adicionar</button>
            </div>
          </article>
        `;
      })
      .join('');

    menuGrid.querySelectorAll('[data-add]').forEach((button) => {
      button.addEventListener('click', () => {
        const itemId = Number(button.dataset.add);
        const item = menuResult.menu.find((entry) => entry.id === itemId);
        if (!item) return;
        const existing = cart.find((entry) => entry.id === itemId);
        if (existing) {
          existing.quantity += 1;
        } else {
          cart.push({ ...item, quantity: 1 });
        }
        renderCart();
      });
    });

    renderCart();
    await renderHistory();
  } catch (error) {
    menuGrid.innerHTML = '<p>Erro ao carregar cardápio.</p>';
  }
}

async function setupAdminPage() {
  const session = await protectPage('dono');
  if (!session) return;

  document.getElementById('logoutButton').addEventListener('click', logout);
  const menuTableBody = document.querySelector('#menuTable tbody');
  const menuCount = document.getElementById('menuCount');
  const totalOrders = document.getElementById('totalOrders');
  const totalRevenue = document.getElementById('totalRevenue');
  const recentOrders = document.getElementById('recentOrders');
  const addItemForm = document.getElementById('addItemForm');
  const message = document.getElementById('pageMessage');

  async function loadAdminData() {
    try {
      const [menuResult, ordersResult, statsResult] = await Promise.all([
        api.getMenu(),
        api.getOrders(),
        api.getStats()
      ]);

      menuTableBody.innerHTML = menuResult.menu
        .map((item) => {
          return `
            <tr>
              <td>${item.name}</td>
              <td>${item.description}</td>
              <td>${formatPrice(item.price)}</td>
              <td><button data-delete="${item.id}">Excluir</button></td>
            </tr>
          `;
        })
        .join('');

      menuTableBody.querySelectorAll('[data-delete]').forEach((button) => {
        button.addEventListener('click', async () => {
          try {
            await api.deleteMenuItem(Number(button.dataset.delete));
            await loadAdminData();
          } catch (error) {
            message.style.color = '#d93735';
            message.textContent = error.message;
          }
        });
      });

      menuCount.textContent = statsResult.menuCount;
      totalOrders.textContent = statsResult.totalOrders;
      totalRevenue.textContent = formatPrice(statsResult.totalRevenue);

      if (!ordersResult.orders || ordersResult.orders.length === 0) {
        recentOrders.innerHTML = '<p>Não há pedidos registrados ainda.</p>';
      } else {
        recentOrders.innerHTML = ordersResult.orders
          .slice(0, 5)
          .map((order) => {
            return `
              <div class="order-item">
                <div>
                  <strong>Pedido ${order.id}</strong>
                  <p>${order.date}</p>
                </div>
                <span>${formatPrice(order.total)}</span>
              </div>
            `;
          })
          .join('');
      }
    } catch (error) {
      menuTableBody.innerHTML = '<tr><td colspan="4">Erro ao carregar dados.</td></tr>';
      recentOrders.innerHTML = '<p>Falha ao carregar pedidos.</p>';
    }
  }

  addItemForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    message.textContent = '';

    const name = document.getElementById('itemName').value.trim();
    const description = document.getElementById('itemDescription').value.trim();
    const price = Number(document.getElementById('itemPrice').value);

    try {
      await api.addMenuItem(name, description, price);
      addItemForm.reset();
      await loadAdminData();
    } catch (error) {
      message.style.color = '#d93735';
      message.textContent = error.message;
    }
  });

  await loadAdminData();
}

async function logout() {
  try {
    await api.logout();
  } catch (error) {
    console.warn('Logout falhou:', error.message);
  }
  redirectTo('login.html');
}

const page = window.location.pathname.split('/').pop();
if (page === 'login.html') {
  setupLoginPage();
}
if (page === 'register.html') {
  setupRegisterPage();
}
if (page === 'dashboard.html') {
  setupDashboardPage();
}
if (page === 'admin.html') {
  setupAdminPage();
}
